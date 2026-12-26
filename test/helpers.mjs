import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const decompiler = require('../katex-decompile.js');

// Every installed package named katex-* is tested: the pinned versions in
// package.json, plus katex-latest when CI installs it for the scheduled check.
// KATEX_ONLY=katex-latest (comma-separated names) limits the run to those packages.
export function katexVersions() {
    const names = Object.keys(pkg.devDependencies).filter(n => n.startsWith('katex-'));
    if (!names.includes('katex-latest')) names.push('katex-latest');
    const only = process.env.KATEX_ONLY?.split(',').map(s => s.trim());
    const out = [];
    for (const name of names) {
        if (only && !only.includes(name)) continue;
        let katex;
        try { katex = require(name); } catch { continue; }
        out.push({ name, version: katex.version, katex });
    }
    return out;
}

export function firstKatex(doc) {
    return doc.querySelector('.katex');
}

export function parse(html) {
    return new JSDOM(html).window.document;
}

const SCRIPTS = ['katex-decompile.js', 'content.js'].map(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'));

/**
 * Load the content scripts into a fresh jsdom page, the way the browser does.
 * Returns the window plus what the scripts wrote to the clipboard, storage and toasts.
 */
export function loadPage(bodyHtml, { config, url = 'https://example.com/' } = {}) {
    const dom = new JSDOM(`<!DOCTYPE html><html><body>${bodyHtml}</body></html>`, { url, runScripts: 'outside-only' });
    const w = dom.window;
    const store = config ? { copytex: config } : {};
    const result = { window: w, document: w.document, clipboard: null, store };
    const changeListeners = [];

    const set = obj => {
        const changes = {};
        for (const [key, newValue] of Object.entries(obj)) {
            changes[key] = { oldValue: structuredClone(store[key]), newValue: structuredClone(newValue) };
        }
        Object.assign(store, structuredClone(obj));
        for (const listener of changeListeners) listener(changes, 'local');
    };

    w.chrome = {
        storage: {
            local: {
                get: (key, cb) => cb(key in store ? { [key]: structuredClone(store[key]) } : {}),
                set,
            },
            onChanged: { addListener: fn => changeListeners.push(fn) },
        },
    };
    Object.defineProperty(w.navigator, 'clipboard', {
        value: { writeText: text => { result.clipboard = text; return Promise.resolve(); } },
    });

    for (const src of SCRIPTS) w.eval(src);

    result.toasts = () => [...w.document.body.children]
        .filter(el => el.style.position === 'fixed')
        .map(el => el.textContent);
    result.click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    /** Save new settings, as the popup does in another context. */
    result.saveConfig = cfg => set({ copytex: cfg });
    result.settle = () => new Promise(r => setTimeout(r, 0));

    /** Select the contents of el and fire a copy event; returns what was put on the clipboard. */
    result.copySelection = el => {
        const range = w.document.createRange();
        range.selectNodeContents(el);
        const sel = w.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const data = {};
        const event = new w.Event('copy', { bubbles: true, cancelable: true });
        event.clipboardData = { setData: (type, value) => { data[type] = value; } };
        w.document.dispatchEvent(event);
        return { data, prevented: event.defaultPrevented };
    };
    return result;
}
