// MathJax 4 puts the LaTeX on its output in data-latex attributes. Render with
// real MathJax and check the content script copies it.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

// Installed under their real names: MathJax's font packages import @mathjax/src.
const MATHJAX = ['@mathjax/src'];

async function loadRenderer(pkg) {
    const { mathjax } = await import(`${pkg}/js/mathjax.js`);
    const { TeX } = await import(`${pkg}/js/input/tex.js`);
    const { CHTML } = await import(`${pkg}/js/output/chtml.js`);
    const { liteAdaptor } = await import(`${pkg}/js/adaptors/liteAdaptor.js`);
    const { RegisterHTMLHandler } = await import(`${pkg}/js/handlers/html.js`);
    await import(`${pkg}/js/input/tex/base/BaseConfiguration.js`);
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const doc = mathjax.document('', {
        InputJax: new TeX({ packages: ['base'] }),
        OutputJax: new CHTML({ fontURL: 'about:blank' }),
    });
    return { version: mathjax.version, render: (src, display = false) => adaptor.outerHTML(doc.convert(src, { display })) };
}

for (const pkg of MATHJAX) {
    describe(`MathJax (${pkg})`, () => {
        let mj;
        before(async () => { mj = await loadRenderer(pkg); });

        test('clicking the formula copies its LaTeX', async t => {
            t.diagnostic(`MathJax ${mj.version}`);
            const page = loadPage(`<p>${mj.render('\\frac{a}{b} + x^2')}</p>`);
            page.click(page.document.querySelector('mjx-container'));
            await page.settle();
            assert.equal(page.clipboard, '\\frac{a}{b} + x^2');
            assert.deepEqual(page.toasts(), ['Copied!']);
        });

        test('display formulas work too', async () => {
            const page = loadPage(mj.render('\\sum_{i=1}^n i', true));
            page.click(page.document.querySelector('mjx-container'));
            await page.settle();
            assert.equal(page.clipboard, '\\sum_{i=1}^n i');
        });

        test('clicking inside the formula is left to MathJax (sub-expression selection)', async () => {
            const page = loadPage(mj.render('\\frac{a}{b}'));
            page.click(page.document.querySelector('mjx-mfrac'));
            await page.settle();
            assert.equal(page.clipboard, null);
        });

        test('copying a selection replaces formulas with their LaTeX', () => {
            const page = loadPage(`<p id="p">Area ${mj.render('\\pi r^2')} here</p>`);
            const { data, prevented } = page.copySelection(page.document.getElementById('p'));
            assert.ok(prevented);
            assert.equal(data['text/plain'], 'Area \\pi r^2 here');
        });

        test('copies the sub-expression MathJax has selected', () => {
            const page = loadPage(`<p id="p">${mj.render('\\frac{a}{b} + c')}</p>`);
            page.document.querySelector('mjx-mfrac').classList.add('mjx-selected');
            page.window.getSelection().removeAllRanges();
            const data = {};
            const event = new page.window.Event('copy', { bubbles: true, cancelable: true });
            event.clipboardData = { setData: (type, value) => { data[type] = value; } };
            page.document.dispatchEvent(event);
            assert.equal(data['text/plain'], '\\frac{a}{b}');
        });

        test('does nothing when MathJax is turned off', async () => {
            const page = loadPage(mj.render('x'), { config: { features: { mathjax: false } } });
            page.click(page.document.querySelector('mjx-container'));
            await page.settle();
            assert.equal(page.clipboard, null);
        });
    });
}
