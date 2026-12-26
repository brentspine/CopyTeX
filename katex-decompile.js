/*
 * Reconstructs LaTeX from KaTeX's rendered HTML.
 *
 * Used when a page renders KaTeX with `output: 'html'` (e.g. LeetCode), which
 * drops the MathML <annotation> that normally holds the original source.
 * The result is a best-effort reconstruction that renders the same, not
 * necessarily the exact source the author typed.
 *
 * Supports both the classic class names (base, strut, sizing, accent, ...) and
 * the `katex-` prefixed names introduced in KaTeX 0.19.
 */
(function (root) {
    'use strict';

    const SYMBOLS = {
        // Greek
        'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ϵ': '\\epsilon',
        'ε': '\\varepsilon', 'ζ': '\\zeta', 'η': '\\eta', 'θ': '\\theta', 'ϑ': '\\vartheta',
        'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi',
        'π': '\\pi', 'ϖ': '\\varpi', 'ρ': '\\rho', 'ϱ': '\\varrho', 'σ': '\\sigma',
        'ς': '\\varsigma', 'τ': '\\tau', 'υ': '\\upsilon', 'ϕ': '\\phi', 'φ': '\\varphi',
        'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega',
        'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi',
        'Π': '\\Pi', 'Σ': '\\Sigma', 'Υ': '\\Upsilon', 'Φ': '\\Phi', 'Ψ': '\\Psi', 'Ω': '\\Omega',
        // Binary operators
        '−': '-', '×': '\\times', '÷': '\\div', '⋅': '\\cdot', '·': '\\cdot', '∘': '\\circ',
        '∗': '\\ast', '±': '\\pm', '∓': '\\mp', '⊕': '\\oplus', '⊖': '\\ominus', '⊗': '\\otimes',
        '⊙': '\\odot', '∪': '\\cup', '∩': '\\cap', '∧': '\\wedge', '∨': '\\vee',
        '∖': '\\setminus', '⋆': '\\star', '†': '\\dagger', '‡': '\\ddagger', '⊎': '\\uplus',
        '⊓': '\\sqcap', '⊔': '\\sqcup', '≀': '\\wr', '◃': '\\triangleleft', '▹': '\\triangleright',
        // Relations
        '≤': '\\le', '≥': '\\ge', '≠': '\\ne', '≈': '\\approx', '≡': '\\equiv', '∼': '\\sim',
        '≃': '\\simeq', '≅': '\\cong', '∝': '\\propto', '≪': '\\ll', '≫': '\\gg',
        '⩽': '\\leqslant', '⩾': '\\geqslant', '≺': '\\prec', '≻': '\\succ', '⪯': '\\preceq',
        '⪰': '\\succeq', '∈': '\\in', '∉': '\\notin', '∋': '\\ni', '⊂': '\\subset',
        '⊃': '\\supset', '⊆': '\\subseteq', '⊇': '\\supseteq', '⊊': '\\subsetneq',
        '⊋': '\\supsetneq', '⊥': '\\perp', '⊢': '\\vdash', '⊣': '\\dashv', '⊨': '\\models',
        '≍': '\\asymp', '≐': '\\doteq', '⋈': '\\bowtie', '≔': ':=', '≜': '\\triangleq',
        '→': '\\to', '←': '\\leftarrow', '↔': '\\leftrightarrow', '⇒': '\\Rightarrow',
        '⇐': '\\Leftarrow', '⇔': '\\Leftrightarrow', '⟶': '\\longrightarrow',
        '⟵': '\\longleftarrow', '⟷': '\\longleftrightarrow', '⟹': '\\Longrightarrow',
        '⟸': '\\Longleftarrow', '⟺': '\\Longleftrightarrow', '↦': '\\mapsto',
        '⟼': '\\longmapsto', '↑': '\\uparrow', '↓': '\\downarrow', '⇑': '\\Uparrow',
        '⇓': '\\Downarrow', '↗': '\\nearrow', '↘': '\\searrow', '↪': '\\hookrightarrow',
        '↩': '\\hookleftarrow', '⇀': '\\rightharpoonup', '⇌': '\\rightleftharpoons',
        '\uE020': '\\not', // KaTeX's \not glyph (private use area)
        // Ordinary symbols
        '∀': '\\forall', '∃': '\\exists', '∄': '\\nexists', '¬': '\\neg', '∂': '\\partial',
        '∇': '\\nabla', '∞': '\\infty', '∅': '\\emptyset', '∠': '\\angle', '△': '\\triangle',
        '…': '\\ldots', '⋯': '\\cdots', '⋮': '\\vdots', '⋱': '\\ddots', '′': '\\prime',
        'ℓ': '\\ell', 'ℏ': '\\hbar', '℘': '\\wp', 'ℜ': '\\Re', 'ℑ': '\\Im', 'ℵ': '\\aleph',
        'ı': '\\imath', 'ȷ': '\\jmath', '⊤': '\\top', '∴': '\\therefore', '∵': '\\because',
        '□': '\\square', '■': '\\blacksquare', '◊': '\\Diamond', '♣': '\\clubsuit',
        '♢': '\\diamondsuit', '♡': '\\heartsuit', '♠': '\\spadesuit', '♭': '\\flat',
        '♮': '\\natural', '♯': '\\sharp', '✓': '\\checkmark', '°': '^\\circ', '√': '\\surd',
        '⟨': '\\langle', '⟩': '\\rangle', '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil',
        '⌉': '\\rceil', '∣': '|', '∥': '\\|', '‖': '\\|',
        // Large operators
        '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint',
        '∭': '\\iiint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap', '⨁': '\\bigoplus',
        '⨂': '\\bigotimes', '⨀': '\\bigodot', '⨄': '\\biguplus', '⋁': '\\bigvee',
        '⋀': '\\bigwedge', '⨆': '\\bigsqcup',
        // ASCII characters that need escaping
        '{': '\\{', '}': '\\}', '#': '\\#', '%': '\\%', '&': '\\&', '$': '\\$', '_': '\\_',
        '\\': '\\backslash'
    };

    // Same glyph, different command depending on the atom it sits in
    const REL_SYMBOLS = { '∣': '\\mid', '∥': '\\parallel', '‖': '\\parallel' };

    const OPERATOR_NAMES = new Set([
        'arccos', 'arcsin', 'arctan', 'arg', 'cos', 'cosh', 'cot', 'coth', 'csc', 'deg', 'det',
        'dim', 'exp', 'gcd', 'hom', 'inf', 'ker', 'lg', 'lim', 'liminf', 'limsup', 'ln', 'log',
        'max', 'min', 'Pr', 'sec', 'sin', 'sinh', 'sup', 'tan', 'tanh', 'argmax', 'argmin',
        'csch', 'sech', 'arctg', 'tg', 'ctg', 'sh', 'ch', 'th', 'cotg', 'cth', 'arcctg'
    ]);

    const FONTS = {
        mathcal: '\\mathcal', mathscr: '\\mathscr', mathfrak: '\\mathfrak', mathbb: '\\mathbb',
        mathbf: '\\mathbf', boldsymbol: '\\boldsymbol', mathrm: '\\mathrm', mathsf: '\\mathsf',
        mathtt: '\\mathtt', mathit: '\\mathit', mathboldsf: '\\mathbf', mathitsf: '\\mathsf'
    };

    const ACCENTS = {
        '^': '\\hat', 'ˆ': '\\hat', 'ˉ': '\\bar', '¯': '\\bar', '~': '\\tilde', '˜': '\\tilde',
        '˙': '\\dot', '¨': '\\ddot', 'ˇ': '\\check', '˘': '\\breve', 'ˊ': '\\acute', '´': '\\acute',
        'ˋ': '\\grave', '`': '\\grave', '˚': '\\mathring', '⃗': '\\vec'
    };

    const DELIMS = {
        '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '|', '∣': '|',
        '∥': '\\|', '‖': '\\|', '⟨': '\\langle', '⟩': '\\rangle', '⌊': '\\lfloor',
        '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil', '/': '/', '\\': '\\backslash',
        '↑': '\\uparrow', '↓': '\\downarrow', '⟦': '[\\![', '⟧': ']\\!]'
    };

    const ATOMS = ['mord', 'mbin', 'mrel', 'mopen', 'mclose', 'mpunct', 'mop', 'minner'];
    const SPACING_NEIGHBOURS = ['mbin', 'mrel', 'mop', 'mpunct', 'minner'];

    const SKIP = [
        'strut', 'pstrut', 'vlist-s', 'nulldelimiter', 'frac-line', 'katex-mathml', 'tag',
        'overline-line', 'underline-line', 'hide-tail', 'fix', 'mathml'
    ];

    const NAMED_SPACES = [
        [0.1667, '\\,'], [0.2222, '\\:'], [0.2778, '\\;'], [-0.1667, '\\!'],
        [1, '\\quad'], [2, '\\qquad'], [0.5, '\\enspace']
    ];

    // --- helpers -------------------------------------------------------------

    // KaTeX 0.19 prefixes many internal classes with `katex-`
    function has(el, name) {
        return !!el.classList && (el.classList.contains(name) || el.classList.contains('katex-' + name));
    }

    function isEl(n) { return n && n.nodeType === 1; }

    function elChildren(el) { return Array.prototype.filter.call(el.childNodes, isEl); }

    function atomOf(el, fallback) {
        for (const a of ATOMS) if (el.classList.contains(a)) return a;
        return fallback;
    }

    function join(parts) {
        let out = '';
        for (const p of parts) {
            if (!p) continue;
            // `\alpha x` must not become `\alphax`
            if (/\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(p)) out += ' ';
            out += p;
        }
        return out;
    }

    function wrap(s) {
        return /^[A-Za-z0-9]$/.test(s) ? s : '{' + s + '}';
    }

    function cleanText(s) {
        return s.replace(/[\u200b\u2061-\u2064]/g, '');
    }

    // Rows of a KaTeX vlist, each with its baseline position (positive = up).
    // KaTeX positions each row with `top: -(pstrut + baselineShift)`.
    function rowsOf(el) {
        const vt = elChildren(el).find(c => c.classList.contains('vlist-t'));
        if (!vt) return [];
        const vr = elChildren(vt).find(c => c.classList.contains('vlist-r'));
        const vl = vr && elChildren(vr).find(c => c.classList.contains('vlist'));
        if (!vl) return [];
        return elChildren(vl)
            .map(r => {
                const ps = elChildren(r).find(c => c.classList.contains('pstrut'));
                if (!ps) return null;
                const top = parseFloat(r.style.top) || 0;
                const ph = parseFloat(ps.style.height) || 0;
                return {
                    el: r,
                    pos: -top - ph,
                    content: Array.prototype.filter.call(r.childNodes, c => c !== ps)
                };
            })
            .filter(Boolean);
    }

    function rowLatex(row, ctx) {
        return join(row.content.map(c => walk(c, ctx)));
    }

    // A plain `.mord` wrapping other elements is a braced group `{...}` in the source
    function isGroup(el) {
        if (!isEl(el)) return false;
        const cls = Array.prototype.filter.call(el.classList, c => c !== 'mtight');
        if (cls.length !== 1 || cls[0] !== 'mord') return false;
        const kids = elChildren(el);
        return kids.length > 0 && !kids.some(k => k.classList.contains('mfrac'));
    }

    // Script content, braced when the source had a group (`x^{n}`) or needs one
    function script(row, ctx) {
        const s = rowLatex(row, ctx);
        let first = row.content.find(isEl);
        while (first && has(first, 'sizing') && elChildren(first).length === 1) first = elChildren(first)[0];
        const grouped = row.content.filter(isEl).length === 1 && isGroup(first);
        return grouped ? '{' + s + '}' : wrap(s);
    }

    // --- constructs ----------------------------------------------------------

    function supsub(el, ctx) {
        const rows = rowsOf(el).sort((a, b) => a.pos - b.pos);
        let sub = null, sup = null;
        if (rows.length >= 2) {
            sub = rows[0];
            sup = rows[rows.length - 1];
        } else if (rows.length === 1) {
            if (rows[0].pos > 0) sup = rows[0];
            else sub = rows[0];
        }
        let out = '';
        if (sub) out += '_' + script(sub, ctx);
        if (sup) {
            const s = rowLatex(sup, ctx);
            out += /^(?:\\prime\s*)+$/.test(s)
                ? "'".repeat((s.match(/\\prime/g) || []).length)
                : '^' + script(sup, ctx);
        }
        return out;
    }

    function frac(el, ctx) {
        const rows = rowsOf(el);
        const line = rows.find(r => r.content.some(c => isEl(c) && c.classList.contains('frac-line')));
        const parts = rows.filter(r => r !== line).sort((a, b) => b.pos - a.pos);
        if (parts.length < 2) return join(parts.map(r => rowLatex(r, ctx)));
        const num = rowLatex(parts[0], ctx);
        const den = rowLatex(parts[parts.length - 1], ctx);
        return { hasLine: !!line, num, den };
    }

    // A `.mord` holding [mopen, mfrac, mclose]: \frac, \binom, \genfrac-like
    function genfrac(el, kids, ctx) {
        const f = frac(kids[1], ctx);
        if (typeof f === 'string') return f;
        const open = delimOf(kids[0]);
        const close = delimOf(kids[2]);
        if (!f.hasLine && open === '(' && close === ')') return '\\binom{' + f.num + '}{' + f.den + '}';
        const body = f.hasLine
            ? '\\frac{' + f.num + '}{' + f.den + '}'
            : '{' + f.num + ' \\atop ' + f.den + '}';
        if (open === '.' && close === '.') return body;
        return '\\left' + open + body + '\\right' + close;
    }

    function sqrt(el, ctx) {
        const idxEl = elChildren(el).find(c => has(c, 'root'));
        const rows = rowsOf(el);
        const bodyRow = rows.find(r => r.el.classList.contains('svg-align')) || rows[0];
        const body = bodyRow ? rowLatex(bodyRow, ctx) : '';
        const idx = idxEl ? walk(idxEl, ctx) : '';
        return '\\sqrt' + (idx ? '[' + idx + ']' : '') + '{' + body + '}';
    }

    function accent(el, ctx) {
        const rows = rowsOf(el);
        const accRow = rows.find(r => r.content.some(c => isEl(c) && c.classList.contains('accent-body')));
        let cmd = null;
        let baseRows;
        if (accRow) {
            const accEl = accRow.content.find(c => isEl(c) && c.classList.contains('accent-body'));
            const ch = cleanText(accEl.textContent).trim();
            cmd = ACCENTS[ch] || (accEl.querySelector('svg') ? '\\vec' : null);
            baseRows = rows.filter(r => r !== accRow);
        } else {
            // Stretchy accents (\widehat, \overrightarrow, ...) are drawn as SVG
            const svgRow = rows.find(r => r.content.some(c => isEl(c) && c.querySelector && c.querySelector('svg')));
            cmd = svgRow ? '\\widehat' : null;
            baseRows = rows.filter(r => r !== svgRow);
        }
        const base = join(baseRows.map(r => rowLatex(r, ctx)));
        return cmd ? cmd + '{' + base + '}' : base;
    }

    function lined(el, cmd, lineClass, ctx) {
        const rows = rowsOf(el).filter(r => !r.content.some(c => isEl(c) && c.classList.contains(lineClass)));
        return cmd + '{' + join(rows.map(r => rowLatex(r, ctx))) + '}';
    }

    function opLimits(el, ctx) {
        const rows = rowsOf(el);
        if (!rows.length) return children(el, ctx);
        // The operator itself sits closest to the baseline
        const opRow = rows.reduce((a, b) => (Math.abs(b.pos) < Math.abs(a.pos) ? b : a));
        let base = rowLatex(opRow, ctx);
        // Symbols like \sum only take limits in inline math when forced
        if (opRow.el.querySelector('.small-op')) base += '\\limits';
        const below = rows.filter(r => r.pos < opRow.pos).sort((a, b) => b.pos - a.pos);
        const above = rows.filter(r => r.pos > opRow.pos).sort((a, b) => a.pos - b.pos);
        let out = base;
        if (below.length) out += '_' + script(below[0], ctx);
        if (above.length) out += '^' + script(above[0], ctx);
        return out;
    }

    function op(el, ctx) {
        let scripts = '';
        const parts = [];
        for (const k of el.childNodes) {
            if (isEl(k) && k.classList.contains('msupsub')) scripts += supsub(k, ctx);
            else parts.push(k);
        }
        const txt = cleanText(parts.map(p => p.textContent).join('')).trim();
        let base;
        if (/^[A-Za-z]+$/.test(txt)) {
            base = OPERATOR_NAMES.has(txt) ? '\\' + txt : '\\operatorname{' + txt + '}';
        } else if (parts.length === 1 && parts[0].nodeType === 3) {
            base = mapText(parts[0].nodeValue, 'mop');
        } else {
            base = join(parts.map(p => walk(p, ctx)));
        }
        return join([base, scripts]);
    }

    function delimOf(el) {
        if (!el || el.classList.contains('nulldelimiter')) return '.';
        const t = cleanText(el.textContent).trim();
        if (!t) return el.querySelector('svg') ? '|' : '.';
        if (DELIMS[t]) return DELIMS[t];
        // Tall delimiters are assembled from pieces
        if (/[⎛⎜⎝]/.test(t)) return '(';
        if (/[⎞⎟⎠]/.test(t)) return ')';
        if (/[⎡⎢⎣]/.test(t)) return '[';
        if (/[⎤⎥⎦]/.test(t)) return ']';
        if (/[⎧⎨⎩]/.test(t)) return '\\{';
        if (/[⎫⎬⎭]/.test(t)) return '\\}';
        if (DELIMS[t[0]]) return DELIMS[t[0]];
        return t[0];
    }

    function table(el, ctx, env) {
        const cols = [];
        const aligns = [];
        let hasSep = false;
        for (const c of elChildren(el)) {
            const m = Array.prototype.find.call(c.classList, x => x.startsWith('col-align-'));
            if (m) {
                aligns.push(m.slice('col-align-'.length));
                cols.push(rowsOf(c));
            } else if (c.classList.contains('arraycolsep')) {
                hasSep = true;
            }
        }
        // Rows are matched across columns by their vertical position
        const keys = [];
        cols.forEach(col => col.forEach(r => {
            r.key = Math.round(r.pos * 20) / 20;
            if (!keys.includes(r.key)) keys.push(r.key);
        }));
        keys.sort((a, b) => b - a);
        const grid = keys.map(() => aligns.map(() => ''));
        cols.forEach((col, ci) => col.forEach(r => {
            grid[keys.indexOf(r.key)][ci] = rowLatex(r, ctx);
        }));

        const isAligned = !hasSep && aligns.length > 1 && aligns.every((a, i) => a === (i % 2 ? 'l' : 'r'));
        if (!env) {
            if (isAligned) env = 'aligned';
            else if (aligns.every(a => a === 'c')) env = 'matrix';
            else env = 'array';
        }
        const cellSep = env === 'aligned' ? ' &' : ' & ';
        const body = grid.map(row => row.join(cellSep).replace(/\s+$/, '')).join(' \\\\ ');
        const spec = env === 'array' ? '{' + aligns.join('') + '}' : '';
        return '\\begin{' + env + '}' + spec + ' ' + body + ' \\end{' + env + '}';
    }

    function findTable(el) {
        let cur = el;
        while (cur) {
            if (cur.classList.contains('mtable')) return cur;
            const kids = elChildren(cur);
            if (kids.length !== 1) return null;
            cur = kids[0];
        }
        return null;
    }

    const MATRIX_ENVS = {
        '(|)': 'pmatrix', '[|]': 'bmatrix', '|||': 'vmatrix', '\\|||\\|': 'Vmatrix', '\\{|\\}': 'Bmatrix'
    };

    function inner(el, ctx) {
        const kids = elChildren(el);
        const first = kids[0], last = kids[kids.length - 1];
        if (kids.length < 2 || !first.classList.contains('mopen') || !last.classList.contains('mclose')) {
            return children(el, ctx);
        }
        const open = delimOf(first);
        const close = delimOf(last);
        const mid = kids.slice(1, -1);
        if (mid.length === 1) {
            const t = findTable(mid[0]);
            if (t) {
                const env = MATRIX_ENVS[open + '|' + close];
                if (env) return table(t, ctx, env);
                if (open === '\\{' && close === '.') return table(t, ctx, 'cases');
            }
        }
        const body = join(mid.map(m => walk(m, ctx)));
        return '\\left' + open + body + '\\right' + close;
    }

    function text(el) {
        let cmd = '\\text';
        if (el.querySelector('.textbf')) cmd = '\\textbf';
        else if (el.querySelector('.textit')) cmd = '\\textit';
        else if (el.querySelector('.texttt')) cmd = '\\texttt';
        else if (el.querySelector('.textsf')) cmd = '\\textsf';
        const t = cleanText(el.textContent).replace(/\u00a0/g, ' ');
        return cmd + '{' + t + '}';
    }

    function space(el) {
        if (el.classList.contains('newline')) return ' \\\\ ';
        const t = el.textContent;
        if (/[\u00a0 ]/.test(t)) return '\\ ';
        const em = parseFloat(el.style.marginRight || el.style.width);
        if (!em) return '';
        // KaTeX inserts its own glue around operators and relations: drop it.
        // It adds one glue per gap, so in a run of spaces next to such an atom
        // only the one touching the atom is glue; the rest were written.
        const neighbour = dir => {
            let n = el[dir];
            while (n && n.classList.contains('mspace')) n = n[dir];
            return n;
        };
        const qualifies = n => n && SPACING_NEIGHBOURS.some(c => n.classList.contains(c));
        const prev = neighbour('previousElementSibling'), next = neighbour('nextElementSibling');
        // \bmod brings its own spacing besides the glue: drop the whole run
        const isMod = n => n && n.classList.contains('mbin') && cleanText(n.textContent) === 'mod';
        const auto = isMod(prev) || isMod(next)
            || (qualifies(next) && el.nextElementSibling === next)
            || (qualifies(prev) && el.previousElementSibling === prev);
        if (auto && Math.abs(em) < 0.3) return '';
        for (const [v, cmd] of NAMED_SPACES) if (Math.abs(em - v) < 0.005) return cmd;
        return '\\hspace{' + Math.round(em * 1000) / 1000 + 'em}';
    }

    function mapText(str, atom) {
        const parts = [];
        for (const ch of cleanText(str)) {
            if (ch === '\u00a0') { parts.push('\\ '); continue; }
            if (atom === 'mrel' && REL_SYMBOLS[ch]) { parts.push(REL_SYMBOLS[ch]); continue; }
            parts.push(SYMBOLS[ch] || ch);
        }
        return join(parts);
    }

    function children(el, ctx) {
        const parts = [];
        for (const k of el.childNodes) {
            if (isEl(k) && k.classList.contains('msupsub') && parts.length && isGroup(k.previousElementSibling)) {
                parts[parts.length - 1] = '{' + parts[parts.length - 1] + '}';
            }
            parts.push(walk(k, ctx));
        }
        return join(parts);
    }

    // \not is drawn as a zero-width overlay (rlap before, or llap after, the symbol)
    function isNotOverlay(el) {
        return isEl(el) && has(el, 'vbox') && !!el.querySelector('.rlap, .llap, .katex-rlap, .katex-llap');
    }

    function walk(node, ctx) {
        if (node.nodeType === 3) return mapText(node.nodeValue, ctx.atom);
        if (!isEl(node)) return '';
        const el = node;
        if (el.tagName.toLowerCase() === 'svg') return '';
        if (SKIP.some(c => has(el, c))) return '';

        const cl = el.classList;
        const sub = { atom: atomOf(el, ctx.atom) };

        if (cl.contains('msupsub')) return supsub(el, sub);
        if (cl.contains('mfrac')) {
            const f = frac(el, sub);
            return typeof f === 'string' ? f : '\\frac{' + f.num + '}{' + f.den + '}';
        }
        const kids = elChildren(el);
        if (kids.length === 3 && kids[1].classList.contains('mfrac') &&
            kids[0].classList.contains('mopen') && kids[2].classList.contains('mclose')) {
            return genfrac(el, kids, sub);
        }
        if (has(el, 'sqrt')) return sqrt(el, sub);
        if (has(el, 'accent')) return accent(el, sub);
        if (has(el, 'overline')) return lined(el, '\\overline', 'overline-line', sub);
        if (has(el, 'underline')) return lined(el, '\\underline', 'underline-line', sub);
        if (cl.contains('op-limits')) return opLimits(el, sub);
        if (cl.contains('mop')) return op(el, sub);
        if (cl.contains('mtable')) return table(el, sub);
        if (cl.contains('minner')) return inner(el, sub);
        if (cl.contains('mord') && cl.contains('text')) return text(el);
        if (cl.contains('mspace')) return space(el);
        if (cl.contains('mbin') && cleanText(el.textContent) === 'mod') return '\\bmod';
        if (isNotOverlay(el)) return '\\not';
        if (cl.contains('mrel') && kids.some(isNotOverlay)) {
            const rest = kids.filter(k => !isNotOverlay(k));
            return join(['\\not'].concat(rest.map(k => walk(k, sub))));
        }

        const content = children(el, sub);
        for (const c of cl) {
            if (FONTS[c] && content) return FONTS[c] + '{' + content + '}';
        }
        return content;
    }

    function tidy(s) {
        let prev;
        // \mathrm{ab}\mathrm{c} -> \mathrm{abc}
        do {
            prev = s;
            s = s.replace(/(\\math[a-z]+|\\boldsymbol)\{([^{}]*)\}\1\{/g, '$1{$2');
        } while (s !== prev);
        s = s.replace(/\\not ?=/g, '\\neq').replace(/\\not ?\\in(?![a-zA-Z])/g, '\\notin')
            .replace(/\\; ?\\Longrightarrow ?\\;/g, '\\implies').replace(/\\; ?\\Longleftarrow ?\\;/g, '\\impliedby')
            .replace(/\\; ?\\Longleftrightarrow ?\\;/g, '\\iff')
            .replace(/(\\neq|\\notin|\\implies|\\impliedby|\\iff)(?=[a-zA-Z])/g, '$1 ');
        return s.replace(/[ \t\n]+/g, ' ').replace(/\\ $/, '').trim();
    }

    function katexToLatex(katexEl) {
        if (!katexEl) return null;
        const html = katexEl.classList.contains('katex-html')
            ? katexEl
            : elChildren(katexEl).find(c => c.classList.contains('katex-html'));
        if (!html) return null;
        try {
            const out = tidy(children(html, { atom: null }));
            return out || null;
        } catch (e) {
            return null;
        }
    }

    root.CopyTeXKatex = { toLatex: katexToLatex };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.CopyTeXKatex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
