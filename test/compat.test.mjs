// The bookkeeping behind the "Last tested with …" line in the README.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateState, describeState, updateReadme, failures, LIBRARIES } from '../scripts/compat.mjs';

const [katex, mathjax] = LIBRARIES;
const date = '2026-12-26';

test('a pass records the version', () => {
    let s = updateState({}, katex, '0.19.2', true, date);
    s = updateState(s, mathjax, '4.1.3', true, date);
    assert.equal(describeState(s), 'Last tested with KaTeX 0.19.2 and MathJax 4.1.3 on 2026-12-26');
});

test('a failure keeps the last version that passed and the first that failed', () => {
    let s = updateState({}, katex, '0.19.2', true, date);
    s = updateState(s, mathjax, '4.1.3', true, date);
    s = updateState(s, katex, '0.20.0', false, '2026-12-28');
    s = updateState(s, katex, '0.20.1', false, '2026-12-31');
    assert.deepEqual(s.katex, { lastPassed: '0.19.2', failingSince: '0.20.0' });
    assert.equal(describeState(s), 'Last tested with KaTeX 0.19.2 (not working with 0.20.0+) and MathJax 4.1.3 on 2026-12-31');
});

test('a later pass clears the failure', () => {
    let s = updateState({}, katex, '0.19.2', true, date);
    s = updateState(s, katex, '0.20.0', false, date);
    s = updateState(s, katex, '0.20.1', true, date);
    assert.deepEqual(s.katex, { lastPassed: '0.20.1', failingSince: null });
});

test('a library that never passed is listed without a version', () => {
    const s = updateState({}, katex, '0.20.0', false, date);
    assert.equal(describeState(s), 'Last tested with KaTeX (not working with 0.20.0+) on 2026-12-26');
});

test('three or more libraries are listed with commas', () => {
    const libs = [...LIBRARIES, { id: 'x', name: 'X' }];
    let s = {};
    for (const l of libs) s = updateState(s, l, '1.0', true, date);
    assert.equal(describeState(s, libs), 'Last tested with KaTeX 1.0, MathJax 1.0 and X 1.0 on 2026-12-26');
});

test('only the text between the README markers changes', () => {
    const readme = '# T\n[![b](u)](l) <!-- compat -->old<!-- /compat -->\nrest $1\n';
    assert.equal(updateReadme(readme, 'new $& text'), '# T\n[![b](u)](l) <!-- compat -->new $& text<!-- /compat -->\nrest $1\n');
    assert.throws(() => updateReadme('# T\n', 'x'), /markers/);
});

test('the failure summary starts at the failing tests', () => {
    assert.equal(failures('lots of passing\n✖ failing tests:\n\nboom'), 'failing tests:\n\nboom');
    assert.equal(failures('abcdef', 3), 'def');
});
