// The content scripts as the browser runs them: click to copy, selection copy,
// settings and the toasts the user sees.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { katexVersions, loadPage } from './helpers.mjs';

const leetcode = readFileSync(new URL('./fixtures/leetcode-inline.html', import.meta.url), 'utf8');
const { katex } = katexVersions().at(-1);
// KaTeX's default output, as on ChatGPT: HTML plus MathML with the source in an annotation
const withAnnotation = src => katex.renderToString(src);

describe('clicking a KaTeX formula', () => {
    test('copies the annotation when there is one', async () => {
        const page = loadPage(`<p>${withAnnotation('\\frac{a}{b}')}</p>`);
        page.click(page.document.querySelector('.katex .mord'));
        await page.settle();
        assert.equal(page.clipboard, '\\frac{a}{b}');
        assert.deepEqual(page.toasts(), ['Copied!']);
    });

    test('rebuilds the LaTeX when there is no annotation (LeetCode)', async () => {
        const page = loadPage(leetcode);
        page.click(page.document.querySelector('.mathnormal'));
        await page.settle();
        assert.equal(page.clipboard, '\\mathcal{O}(N)');
        assert.deepEqual(page.toasts(), ['Copied! (reconstructed from rendered formula)']);
    });

    test('records usage stats', async () => {
        const page = loadPage(`<p>${withAnnotation('x^2')}</p>`);
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        const stats = page.store.copytex_stats;
        assert.equal(stats.totalCount, 1);
        assert.equal(stats.totalChars, 3);
        assert.deepEqual(stats.byType, { katex: 1 });
        assert.deepEqual(stats.bySite, { 'example.com': { count: 1, chars: 3 } });
    });

    test('works for formulas added after the page loaded', async () => {
        const page = loadPage('<div id="chat"></div>');
        page.document.getElementById('chat').innerHTML = withAnnotation('a+b');
        page.click(page.document.querySelector('.katex .mord'));
        await page.settle();
        assert.equal(page.clipboard, 'a+b');
    });

    test('ignores clicks outside formulas', async () => {
        const page = loadPage(`<p id="text">text</p>${leetcode}`);
        page.click(page.document.getElementById('text'));
        await page.settle();
        assert.equal(page.clipboard, null);
        assert.deepEqual(page.toasts(), []);
    });
});

describe('settings', () => {
    test('marks the enabled features on <html> for the pointer cursor', () => {
        assert.equal(loadPage('').document.documentElement.dataset.copytex, 'katex mathjax');
        const page = loadPage('', { config: { features: { katex: false } } });
        assert.equal(page.document.documentElement.dataset.copytex, 'mathjax');
    });

    test('does nothing when KaTeX is turned off', async () => {
        const page = loadPage(leetcode, { config: { features: { katex: false } } });
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, null);
    });

    test('does nothing on a blacklisted site', async () => {
        const page = loadPage(leetcode, { url: 'https://leetcode.com/problems/x/', config: { blacklist: ['*.leetcode.com'] } });
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, null);
        assert.equal(page.document.documentElement.dataset.copytex, undefined);
    });

    test('in whitelist mode, runs only on listed sites', async () => {
        const config = { listMode: 'whitelist', whitelist: ['leetcode.com'] };
        const listed = loadPage(leetcode, { url: 'https://leetcode.com/', config });
        listed.click(listed.document.querySelector('.katex'));
        const other = loadPage(leetcode, { url: 'https://example.com/', config });
        other.click(other.document.querySelector('.katex'));
        await listed.settle();
        assert.equal(listed.clipboard, '\\mathcal{O}(N)');
        assert.equal(other.clipboard, null);
    });

    test('changes from the popup apply without reloading the page', async () => {
        const page = loadPage(leetcode);
        page.saveConfig({ features: { katex: false } });
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, null);
        assert.equal(page.document.documentElement.dataset.copytex, 'mathjax');

        page.saveConfig({ features: { katex: true } });
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, '\\mathcal{O}(N)');
    });

    test('blocking the current site turns the page off right away, and unblocking turns it back on', async () => {
        const page = loadPage(leetcode, { url: 'https://leetcode.com/' });
        page.saveConfig({ blacklist: ['leetcode.com'] });
        assert.equal(page.document.documentElement.dataset.copytex, undefined);
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, null);
        assert.ok(!page.copySelection(page.document.querySelector('p')).prevented);

        page.saveConfig({ blacklist: [] });
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, '\\mathcal{O}(N)');
    });

    test('a page that starts blocked turns on when unblocked', async () => {
        const page = loadPage(leetcode, { url: 'https://leetcode.com/', config: { blacklist: ['leetcode.com'] } });
        page.saveConfig({ blacklist: [] });
        assert.equal(page.document.documentElement.dataset.copytex, 'katex mathjax');
        page.click(page.document.querySelector('.katex'));
        await page.settle();
        assert.equal(page.clipboard, '\\mathcal{O}(N)');
    });
});

describe('copying a selection', () => {
    test('replaces KaTeX formulas with their LaTeX', () => {
        const page = loadPage(`<p id="p">Let ${withAnnotation('x^2')} be ${withAnnotation('\\sqrt{y}')}.</p>`);
        const { data, prevented } = page.copySelection(page.document.getElementById('p'));
        assert.ok(prevented);
        assert.equal(data['text/plain'], 'Let x^2 be \\sqrt{y}.');
    });

    test('also rebuilds formulas without an annotation', () => {
        const page = loadPage(leetcode);
        const { data } = page.copySelection(page.document.querySelector('p'));
        assert.equal(data['text/plain'], 'The algorithm should run in \\mathcal{O}(N) time.');
    });

    test('leaves plain text selections alone', () => {
        const page = loadPage('<p id="p">just text</p>');
        const { data, prevented } = page.copySelection(page.document.getElementById('p'));
        assert.ok(!prevented);
        assert.deepEqual(data, {});
    });
});
