// HTML saved from real sites, which use their own KaTeX versions and settings.
// When a site breaks, save the formula's HTML in test/fixtures and add it here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decompiler, parse } from './helpers.mjs';

const FIXTURES = [
    { file: 'leetcode-inline.html', expected: ['\\mathcal{O}(N)'] },
];

for (const { file, expected } of FIXTURES) {
    test(file, () => {
        const doc = parse(readFileSync(new URL('./fixtures/' + file, import.meta.url), 'utf8'));
        const found = [...doc.querySelectorAll('.katex')].map(el => decompiler.toLatex(el));
        assert.deepEqual(found, expected);
    });
}
