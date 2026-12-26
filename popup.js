'use strict';

const DEFAULTS = {
    features: { katex: true, mathjax: true },
    listMode: 'blacklist',
    blacklist: [],
    whitelist: []
};

let cfg = structuredClone(DEFAULTS);
let currentHost = null;

// Same matching as content.js
function domainMatches(pattern, hostname) {
    if (pattern.startsWith('*.')) {
        const base = pattern.slice(2);
        return hostname === base || hostname.endsWith('.' + base);
    }
    return hostname === pattern;
}

function load() {
    return new Promise(r => chrome.storage.local.get('copytex', d => {
        if (d.copytex) {
            cfg = {
                ...DEFAULTS,
                ...d.copytex,
                features: { ...DEFAULTS.features, ...(d.copytex.features || {}) }
            };
        }
        r();
    }));
}

function save() {
    return new Promise(r => chrome.storage.local.set({ copytex: cfg }, r));
}

function activeList() {
    return cfg.listMode === 'blacklist' ? cfg.blacklist : cfg.whitelist;
}

function setActiveList(list) {
    if (cfg.listMode === 'blacklist') cfg.blacklist = list;
    else cfg.whitelist = list;
}

function renderMode() {
    const isBL = cfg.listMode === 'blacklist';
    document.getElementById('mode-pill').classList.toggle('whitelist', !isBL);
    document.getElementById('opt-blacklist').classList.toggle('active', isBL);
    document.getElementById('opt-whitelist').classList.toggle('active', !isBL);
    document.getElementById('opt-blacklist').setAttribute('aria-pressed', String(isBL));
    document.getElementById('opt-whitelist').setAttribute('aria-pressed', String(!isBL));
    document.getElementById('mode-desc').textContent = isBL
        ? 'Extension runs everywhere except the listed domains.'
        : 'Extension runs only on the listed domains.';
    document.getElementById('list-title').textContent = isBL ? 'Blocked on:' : 'Enabled on:';
}

function renderList() {
    renderSite();
    const list = activeList();
    const container = document.getElementById('domain-list');
    const empty = document.getElementById('empty-state');

    container.innerHTML = '';

    if (!list.length) {
        container.style.display = 'none';
        empty.textContent = cfg.listMode === 'blacklist'
            ? 'No blocked sites - extension runs everywhere.'
            : 'No sites added - extension is disabled everywhere.';
        empty.style.display = 'block';
        return;
    }

    container.style.display = 'block';
    empty.style.display = 'none';

    list.forEach((domain, i) => {
        const item = document.createElement('div');
        item.className = 'domain-item';

        const name = document.createElement('span');
        name.className = 'domain-name';
        name.textContent = domain;

        const btn = document.createElement('button');
        btn.className = 'remove-btn';
        btn.type = 'button';
        btn.title = 'Remove';
        btn.setAttribute('aria-label', `Remove ${domain}`);
        btn.textContent = '×';
        btn.addEventListener('click', async () => {
            setActiveList(activeList().filter((_, j) => j !== i));
            await save();
            renderList();
        });

        item.appendChild(name);
        item.appendChild(btn);
        container.appendChild(item);
    });
}

function isValidDomain(val) {
    const s = val.replace(/^\*\./, '');
    return /^[a-zA-Z0-9]([a-zA-Z0-9\-.]*[a-zA-Z0-9])?$/.test(s) && s.includes('.');
}

function initAddForm() {
    const addBtn   = document.getElementById('add-btn');
    const addForm  = document.getElementById('add-form');
    const cancelBtn = document.getElementById('cancel-add');
    const input    = document.getElementById('domain-input');
    const subQ     = document.getElementById('subdomain-q');
    const preview  = document.getElementById('domain-preview');
    const btnSub   = document.getElementById('btn-subdomains');
    const btnExact = document.getElementById('btn-exact');

    function showSubdomainQ(domain) {
        const base = domain.replace(/^\*\./, '');
        preview.textContent = base;
        btnSub.textContent = `*.${base}`;
        btnExact.textContent = base;
        subQ.style.display = 'block';
    }

    function hideForm() {
        addForm.style.display = 'none';
        addBtn.style.display = 'block';
        input.value = '';
        subQ.style.display = 'none';
    }

    async function addDomain(pattern) {
        const list = activeList();
        if (!list.includes(pattern)) {
            list.push(pattern);
            setActiveList(list);
            await save();
            renderList();
        }
        hideForm();
    }

    addBtn.addEventListener('click', () => {
        addForm.style.display = 'block';
        addBtn.style.display = 'none';
        input.focus();
        chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
            if (!tabs[0]?.url) return;
            try {
                const host = new URL(tabs[0].url).hostname;
                if (host) { input.value = host; showSubdomainQ(host); }
            } catch {}
        });
    });

    cancelBtn.addEventListener('click', hideForm);

    input.addEventListener('keydown', e => { if (e.key === 'Escape') hideForm(); });

    input.addEventListener('input', () => {
        const val = input.value.trim();
        if (val && isValidDomain(val)) showSubdomainQ(val);
        else subQ.style.display = 'none';
    });

    btnSub.addEventListener('click', () => {
        const base = input.value.trim().replace(/^\*\./, '');
        if (base) addDomain(`*.${base}`);
    });

    btnExact.addEventListener('click', () => {
        const base = input.value.trim().replace(/^\*\./, '');
        if (base) addDomain(base);
    });
}

// "This site": one switch for the current tab's host, on top of the lists below
function renderSite() {
    if (!currentHost) return;
    const list = activeList();
    const matching = list.filter(p => domainMatches(p, currentHost));
    const isBL = cfg.listMode === 'blacklist';
    const enabled = isBL ? matching.length === 0 : matching.length > 0;

    document.getElementById('site-enabled').checked = enabled;

    // Turning a site on in blacklist mode, or off in whitelist mode, removes every
    // rule that matches it: say so when that includes a rule for other sites too
    const broader = matching.filter(p => p !== currentHost);
    const hint = document.getElementById('site-hint');
    if (broader.length) {
        hint.textContent = isBL
            ? `Blocked by ${broader.join(', ')}. Turning it on removes that rule.`
            : `Enabled by ${broader.join(', ')}. Turning it off removes that rule.`;
    } else {
        hint.textContent = '';
    }
}

async function setSiteEnabled(enabled) {
    const isBL = cfg.listMode === 'blacklist';
    const list = activeList();
    const add = isBL ? !enabled : enabled;
    if (add) {
        if (!list.some(p => domainMatches(p, currentHost))) setActiveList([...list, currentHost]);
    } else {
        setActiveList(list.filter(p => !domainMatches(p, currentHost)));
    }
    await save();
    renderList();
}

function initSite() {
    return new Promise(r => chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        try {
            const url = new URL(tabs[0]?.url);
            // Content scripts only run on web pages
            if (url.protocol === 'http:' || url.protocol === 'https:') currentHost = url.hostname || null;
        } catch {}
        if (currentHost) {
            document.getElementById('site-host').textContent = currentHost;
            document.getElementById('site-section').style.display = 'block';
            document.getElementById('site-enabled').addEventListener('change', e => setSiteEnabled(e.target.checked));
        }
        r();
    }));
}

function loadStats() {
    return new Promise(r => chrome.storage.local.get('copytex_stats', d => r(d.copytex_stats || null)));
}

function fmtNum(n) { return (n || 0).toLocaleString(); }

function renderStats(stats) {
    const empty    = document.getElementById('stats-empty');
    const overview = document.getElementById('stats-overview');
    const byType   = document.getElementById('stats-by-type');
    const bySite   = document.getElementById('stats-by-site');

    const reset    = document.getElementById('stats-reset');

    if (!stats || !stats.totalCount) {
        reset.style.display = 'none';
        empty.style.display = 'block';
        overview.style.display = 'none';
        byType.style.display = 'none';
        bySite.style.display = 'none';
        return;
    }

    reset.style.display = 'inline';
    empty.style.display = 'none';
    overview.style.display = 'flex';
    document.getElementById('stat-total-count').textContent = fmtNum(stats.totalCount);
    document.getElementById('stat-total-chars').textContent = fmtNum(stats.totalChars);

    const typeEntries = Object.entries(stats.byType || {}).sort((a, b) => b[1] - a[1]);
    if (typeEntries.length >= 2) {
        byType.innerHTML = '';
        byType.style.display = 'block';
        typeEntries.forEach(([type, count]) => {
            const row = document.createElement('div');
            row.className = 'stat-type-row';
            const name = document.createElement('span');
            name.className = 'stat-type-name';
            name.textContent = type;
            const val = document.createElement('span');
            val.className = 'stat-type-count';
            val.textContent = fmtNum(count);
            row.appendChild(name);
            row.appendChild(val);
            byType.appendChild(row);
        });
    } else {
        byType.style.display = 'none';
    }

    const sites = Object.entries(stats.bySite || {}).sort((a, b) => b[1].count - a[1].count);
    if (sites.length) {
        bySite.innerHTML = '';
        bySite.style.display = 'block';
        const title = document.createElement('div');
        title.className = 'stats-site-title';
        title.textContent = 'By site';
        bySite.appendChild(title);
        const list = document.createElement('div');
        list.className = 'stats-site-list';
        sites.forEach(([host, data]) => {
            const row = document.createElement('div');
            row.className = 'stats-site-row';
            const name = document.createElement('span');
            name.className = 'stats-site-name';
            name.textContent = host;
            const count = document.createElement('span');
            count.className = 'stats-site-count';
            count.textContent = fmtNum(data.count);
            const chars = document.createElement('span');
            chars.className = 'stats-site-chars';
            chars.textContent = fmtNum(data.chars) + ' ch';
            row.appendChild(name);
            row.appendChild(count);
            row.appendChild(chars);
            list.appendChild(row);
        });
        bySite.appendChild(list);
    } else {
        bySite.style.display = 'none';
    }
}

// Two clicks to reset: confirm() is unreliable in extension popups
function initStatsReset() {
    const btn = document.getElementById('stats-reset');
    let timer = null;
    const disarm = () => {
        clearTimeout(timer);
        timer = null;
        btn.classList.remove('confirm');
        btn.textContent = 'Reset';
    };
    btn.addEventListener('click', () => {
        if (!timer) {
            btn.classList.add('confirm');
            btn.textContent = 'Click again to reset';
            timer = setTimeout(disarm, 3000);
            return;
        }
        disarm();
        chrome.storage.local.remove('copytex_stats', () => renderStats(null));
    });
}

async function init() {
    await load();
    await initSite();

    document.getElementById('feature-katex').checked = cfg.features.katex;
    document.getElementById('feature-mathjax').checked = cfg.features.mathjax;

    renderMode();
    renderList();
    initAddForm();

    renderStats(await loadStats());
    initStatsReset();

    document.getElementById('feature-katex').addEventListener('change', async e => {
        cfg.features.katex = e.target.checked;
        await save();
    });

    document.getElementById('feature-mathjax').addEventListener('change', async e => {
        cfg.features.mathjax = e.target.checked;
        await save();
    });

    ['blacklist', 'whitelist'].forEach(mode => {
        document.getElementById(`opt-${mode}`).addEventListener('click', async () => {
            if (cfg.listMode === mode) return;
            cfg.listMode = mode;
            await save();
            renderMode();
            renderList();
        });
    });
}

init();
