// Checks the newest release of each supported library on its own, then records
// the result in test/compat.json and in the "Last tested with …" line of README.md.
// The scheduled CI job runs it after installing the newest versions:
//
//   npm install --no-save katex-latest@npm:katex@latest @mathjax/src@latest
//   node scripts/compat.mjs [--issues]
//
// --issues opens a GitHub issue (with gh) when a library's newest release fails,
// and closes it again once a newer release passes.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STATE_FILE = join(ROOT, 'test', 'compat.json');
const README = join(ROOT, 'README.md');

// To support another library: install its newest version in the CI job, then add
// an entry here with the test files that cover it.
export const LIBRARIES = [
    {
        id: 'katex', name: 'KaTeX', package: 'katex-latest',
        tests: ['test/katex-roundtrip.test.mjs', 'test/content.test.mjs'],
        env: { KATEX_ONLY: 'katex-latest' },
    },
    {
        id: 'mathjax', name: 'MathJax', package: '@mathjax/src',
        tests: ['test/mathjax.test.mjs'],
    },
];

/** Record one library's result. A failure keeps the last version that passed and the first that failed. */
export function updateState(state, lib, version, passed, date) {
    const prev = state[lib.id] ?? {};
    const entry = passed
        ? { lastPassed: version, failingSince: null }
        : { lastPassed: prev.lastPassed ?? null, failingSince: prev.failingSince ?? version };
    return { ...state, [lib.id]: entry, tested: date };
}

/** "Last tested with KaTeX 0.19.2 (not working with 0.20.0+) and MathJax 4.1.3 on 2026-12-26" */
export function describeState(state, libraries = LIBRARIES) {
    const parts = libraries.filter(l => state[l.id]).map(l => {
        const { lastPassed, failingSince } = state[l.id];
        let text = lastPassed ? `${l.name} ${lastPassed}` : l.name;
        if (failingSince) text += ` (not working with ${failingSince}+)`;
        return text;
    });
    const list = parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
    return `Last tested with ${list} on ${state.tested}`;
}

/** Replace the text between <!-- compat --> and <!-- /compat --> in the README. */
export function updateReadme(text, line) {
    const re = /(<!-- compat -->)[\s\S]*?(<!-- \/compat -->)/;
    if (!re.test(text)) throw new Error('README.md has no <!-- compat --> … <!-- /compat --> markers');
    return text.replace(re, (_, start, end) => start + line + end);
}

/** The "failing tests" summary of the spec reporter, or the end of the output. */
export function failures(output, max = 50000) {
    const at = output.lastIndexOf('failing tests:');
    const text = at >= 0 ? output.slice(at) : output.slice(-max);
    return text.length > max ? text.slice(0, max) + '\n…' : text;
}

function installedVersion(lib) {
    const file = join(ROOT, 'node_modules', lib.package, 'package.json');
    if (!existsSync(file)) throw new Error(`${lib.package} is not installed (see the top of scripts/compat.mjs)`);
    return JSON.parse(readFileSync(file, 'utf8')).version;
}

function runTests(lib) {
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...lib.tests], {
        cwd: ROOT, env: { ...process.env, ...lib.env }, encoding: 'utf8', maxBuffer: 64 << 20,
    });
    return { passed: r.status === 0, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function gh(args, input) {
    const r = spawnSync('gh', args, { cwd: ROOT, encoding: 'utf8', input });
    if (r.status !== 0) throw new Error((r.stderr || r.error?.message || 'gh failed').trim());
    return r.stdout;
}

function runUrl() {
    const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id } = process.env;
    return server && repo && id ? `${server}/${repo}/actions/runs/${id}` : null;
}

function details(result) {
    const url = runUrl();
    return [
        url ? `Run: ${url}` : '',
        '',
        '<details><summary>Failing tests</summary>',
        '',
        '````',
        failures(result.output),
        '````',
        '',
        '</details>',
    ].join('\n');
}

/** One open issue per library: create it on the first failure, comment on new failing versions, close it on a pass. */
function reportIssue(result, state) {
    const { lib, version, passed } = result;
    const prefix = `Compatibility: ${lib.name} `;
    const open = JSON.parse(gh(['issue', 'list', '--state', 'open', '--search', `"${prefix.trim()}" in:title`,
        '--json', 'number,title', '--limit', '50'])).filter(i => i.title.startsWith(prefix));

    if (passed) {
        for (const issue of open) {
            gh(['issue', 'close', String(issue.number), '--comment', `${lib.name} ${version} passes the tests again.`]);
        }
        return;
    }
    const lastPassed = state[lib.id].lastPassed;
    if (open.length === 0) {
        const body = `The scheduled check found that **${lib.name} ${version}**, the newest release, fails CopyTeX's tests.`
            + (lastPassed ? ` The last version that passed is ${lastPassed}.` : '')
            + `\n\nThe README now says it is not working with ${state[lib.id].failingSince}+. `
            + `This issue is closed automatically once a newer release passes.\n\n${details(result)}`;
        gh(['issue', 'create', '--title', `${prefix}${version} fails the tests`, '--body-file', '-'], body);
        return;
    }
    const issue = open[0];
    const seen = gh(['issue', 'view', String(issue.number), '--json', 'title,comments', '--jq', '[.title, .comments[].body] | join("\\n")']);
    if (!seen.includes(`${lib.name} ${version} `)) {
        gh(['issue', 'comment', String(issue.number), '--body-file', '-'], `${lib.name} ${version} fails as well.\n\n${details(result)}`);
    }
}

function main() {
    const withIssues = process.argv.includes('--issues');
    const date = new Date().toISOString().slice(0, 10);
    let state = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : {};

    const results = [];
    for (const lib of LIBRARIES) {
        const version = installedVersion(lib);
        const result = { lib, version, ...runTests(lib) };
        console.log(`${lib.name} ${version}: ${result.passed ? 'passed' : 'FAILED'}`);
        if (!result.passed) console.log(failures(result.output));
        state = updateState(state, lib, version, result.passed, date);
        results.push(result);
    }

    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
    const line = describeState(state);
    writeFileSync(README, updateReadme(readFileSync(README, 'utf8'), line));
    console.log(line);

    if (withIssues) {
        for (const result of results) {
            try { reportIssue(result, state); }
            catch (e) { console.log(`::warning::Could not update the issue for ${result.lib.name}: ${e.message}`); }
        }
    }

    const failed = results.filter(r => !r.passed);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `failed=${failed.length > 0}\n`);
    for (const r of failed) console.log(`::error::${r.lib.name} ${r.version} fails the tests`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
