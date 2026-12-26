// Pages that render KaTeX with output: 'html' (LeetCode) carry no LaTeX source,
// so katex-decompile.js rebuilds it from the rendered HTML. That HTML is KaTeX
// internals, not a stable API, so check every supported KaTeX version: render a
// formula, rebuild the LaTeX, render that again and require identical HTML.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { katexVersions, decompiler, parse, firstKatex } from './helpers.mjs';

const CASES = [
    // scripts and primes
    'x^2', 'x_i^2', "f'(x)", "f''(x)", 'a_{ij}', 'x_{i}', 'x^{n-1}', '{ab}^2', '10^9 + 7', '2^{31} - 1', 'e^{i\\pi} + 1 = 0',
    // fractions, roots, binomials
    '\\frac{a}{b}', '\\frac{1}{1+\\frac{1}{x}}', '\\sqrt{x}', '\\sqrt[3]{x+1}', '\\sqrt{\\frac{a}{b}}', '\\binom{n}{k}',
    // big operators and limits
    '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', '\\int_0^1 f(x)\\,dx', '\\lim_{x \\to 0} \\frac{\\sin x}{x}',
    '\\sum\\limits_{i} a_i', '\\prod_{k=1}^n k', '\\max_{1 \\le i \\le n} a_i', '\\log_2 n',
    // fonts and named operators
    '\\mathcal{O}(N)', 'O(n \\log n)', '\\Theta(n^2)', '\\mathcal{L} = \\mathfrak{g}', '\\mathbb{R}^n', '\\mathbf{x}^T A \\mathbf{x}',
    '\\operatorname{dp}[i][j] = \\min(a, b)',
    // accents and lines
    '\\hat{y} = \\vec{v} \\cdot \\bar{x}', '\\dot{x} \\ddot{y}', '\\tilde{x}', '\\widehat{xy}', '\\overline{AB}', '\\underline{x}',
    // delimiters
    '\\left( \\frac{a}{b} \\right)^2', '\\left\\lceil \\frac{n}{k} \\right\\rceil', '\\left[ 0, \\infty \\right)',
    '\\{1, 2, 3\\}', '\\{x \\mid x > 0\\}', '|x| \\mid y', '\\lfloor n/2 \\rfloor', '\\langle u, v \\rangle',
    // environments
    '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}',
    'f(x) = \\begin{cases} 1 & x > 0 \\\\ 0 & \\text{otherwise} \\end{cases}',
    '\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}',
    // relations, symbols, text, spacing
    '\\alpha + \\beta \\le \\gamma', 'x \\leq y \\geq z', 'x \\neq y', 'x \\notin A', 'p \\implies q', 'p \\iff q', 'p \\impliedby q', 'a \\bmod b', 'a \\; b \\, c \\! d', 'a \\;= b',
    '\\forall x \\exists y', 'n!', '\\#S', 'a, b; c', '\\cdots \\ldots', '\\text{if } x \\in S', 'a \\quad b \\qquad c',
];

// Formulas whose rebuilt LaTeX renders almost, but not exactly, the same.
// Reported as todo so they show up without failing the run.
// Add an entry here, with the reason, instead of deleting a failing case.
const KNOWN = {};

const versions = katexVersions();

test('at least one KaTeX version is installed', () => {
    assert.ok(versions.length > 0, 'run npm install');
});

for (const { name, version, katex } of versions) {
    for (const displayMode of [false, true]) {
        describe(`KaTeX ${version} (${name}), ${displayMode ? 'display' : 'inline'}`, () => {
            const opts = { output: 'html', displayMode, throwOnError: false };
            for (const src of CASES) {
                test(src, { todo: KNOWN[src] }, () => {
                    const html = katex.renderToString(src, opts);
                    const rebuilt = decompiler.toLatex(firstKatex(parse(html)));
                    assert.ok(rebuilt, 'nothing was rebuilt');
                    assert.equal(katex.renderToString(rebuilt, opts), html, `rebuilt as: ${rebuilt}`);
                });
            }
        });
    }
}
