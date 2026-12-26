// The popup: the "This site" switch, resetting stats and keyboard access.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const HTML = readFileSync(new URL('../popup.html', import.meta.url), 'utf8').replace(/<script[^>]*><\/script>/, '');
const SCRIPT = readFileSync(new URL('../popup.js', import.meta.url), 'utf8');

async function openPopup({ config, stats, tabUrl = 'https://leetcode.com/problems/x/' } = {}) {
    const dom = new JSDOM(HTML, { runScripts: 'outside-only' });
    const w = dom.window;
    const store = {};
    if (config) store.copytex = config;
    if (stats) store.copytex_stats = stats;
    w.chrome = {
        storage: {
            local: {
                get: (key, cb) => cb(key in store ? { [key]: structuredClone(store[key]) } : {}),
                set: (obj, cb) => { Object.assign(store, structuredClone(obj)); cb?.(); },
                remove: (key, cb) => { delete store[key]; cb?.(); },
            },
        },
        tabs: { query: (_, cb) => cb([{ url: tabUrl }]) },
    };
    w.structuredClone = structuredClone; // browsers have it, jsdom does not
    w.eval(SCRIPT);
    const settle = () => new Promise(r => setTimeout(r, 0));
    await settle();
    const $ = id => w.document.getElementById(id);
    const toggleSite = async () => { $('site-enabled').click(); await settle(); };
    return { w, store, $, settle, toggleSite };
}

describe('"This site" switch', () => {
    test('shows the current host, on by default', async () => {
        const { $ } = await openPopup();
        assert.equal($('site-section').style.display, 'block');
        assert.equal($('site-host').textContent, 'leetcode.com');
        assert.equal($('site-enabled').checked, true);
    });

    test('is hidden on pages content scripts cannot run on', async () => {
        const { $ } = await openPopup({ tabUrl: 'chrome://extensions/' });
        assert.equal($('site-section').style.display, 'none');
    });

    test('in blacklist mode, turning it off blocks the host and turning it on unblocks it', async () => {
        const { $, store, toggleSite } = await openPopup();
        await toggleSite();
        assert.deepEqual(store.copytex.blacklist, ['leetcode.com']);
        assert.match($('domain-list').textContent, /leetcode\.com/);
        await toggleSite();
        assert.deepEqual(store.copytex.blacklist, []);
        assert.equal($('site-enabled').checked, true);
    });

    test('says when turning it on removes a wildcard rule', async () => {
        const { $, store, toggleSite } = await openPopup({ config: { blacklist: ['*.leetcode.com', 'other.org'] } });
        assert.equal($('site-enabled').checked, false);
        assert.match($('site-hint').textContent, /Blocked by \*\.leetcode\.com/);
        await toggleSite();
        assert.deepEqual(store.copytex.blacklist, ['other.org']);
        assert.equal($('site-hint').textContent, '');
    });

    test('in whitelist mode, turning it on adds the host', async () => {
        const { $, store, toggleSite } = await openPopup({ config: { listMode: 'whitelist' } });
        assert.equal($('site-enabled').checked, false);
        await toggleSite();
        assert.deepEqual(store.copytex.whitelist, ['leetcode.com']);
        await toggleSite();
        assert.deepEqual(store.copytex.whitelist, []);
    });

    test('follows a change of mode and the domain list', async () => {
        const { $, settle } = await openPopup({ config: { blacklist: ['leetcode.com'] } });
        assert.equal($('site-enabled').checked, false);
        $('opt-whitelist').click();
        await settle();
        assert.equal($('site-enabled').checked, false);
        $('opt-blacklist').click();
        await settle();
        $('domain-list').querySelector('.remove-btn').click();
        await settle();
        assert.equal($('site-enabled').checked, true);
    });
});

describe('resetting stats', () => {
    const stats = { totalCount: 3, totalChars: 30, byType: { katex: 3 }, bySite: { 'a.com': { count: 3, chars: 30 } } };

    test('hidden when there are no stats', async () => {
        const { $ } = await openPopup();
        assert.equal($('stats-reset').style.display, 'none');
    });

    test('takes two clicks, then clears the stats', async () => {
        const { $, store, settle } = await openPopup({ stats });
        $('stats-reset').click();
        await settle();
        assert.ok(store.copytex_stats, 'first click only asks to confirm');
        assert.match($('stats-reset').textContent, /again/);
        $('stats-reset').click();
        await settle();
        assert.equal(store.copytex_stats, undefined);
        assert.equal($('stats-empty').style.display, 'block');
        assert.equal($('stats-reset').style.display, 'none');
    });
});

describe('keyboard access', () => {
    test('mode options are buttons that report which one is pressed', async () => {
        const { $, settle } = await openPopup();
        assert.equal($('opt-blacklist').tagName, 'BUTTON');
        assert.equal($('opt-blacklist').getAttribute('aria-pressed'), 'true');
        $('opt-whitelist').click();
        await settle();
        assert.equal($('opt-whitelist').getAttribute('aria-pressed'), 'true');
        assert.equal($('opt-blacklist').getAttribute('aria-pressed'), 'false');
    });

    test('every switch has a label', async () => {
        const { w } = await openPopup();
        for (const input of w.document.querySelectorAll('input[type="checkbox"]')) {
            assert.ok(input.closest('label')?.textContent.trim(), `#${input.id} has no label`);
        }
    });

    test('remove buttons name the domain', async () => {
        const { $ } = await openPopup({ config: { blacklist: ['a.com'] } });
        assert.equal($('domain-list').querySelector('.remove-btn').getAttribute('aria-label'), 'Remove a.com');
    });
});
