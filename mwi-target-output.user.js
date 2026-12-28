// ==UserScript==
// @name         [银河奶牛] 目标产出预估
// @name:en      [MWI] Target Output Estimate
// @namespace    https://github.com/Sophophobia/MWIMods/target-output
// @author       Sophophobia
// @version      0.1.1
// @description  按当前行动面板的产量与掉落概率，反算目标产出所需次数；输入目标数量时同步填入次数，不执行游戏操作。
// @description:en Estimate action count from displayed drop amounts and rates; fill count when the user edits the target, never start or stop actions.
// @homepageURL  https://github.com/Sophophobia/MWIMods
// @updateURL    https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-target-output.user.js
// @downloadURL  https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-target-output.user.js
// @match        https://www.milkywayidle.com/*
// @match        https://www.milkywayidlecn.com/*
// @match        https://test.milkywayidle.com/*
// @match        https://test.milkywayidlecn.com/*
// @grant        none
// @run-at       document-idle
// @license      MIT
// ==/UserScript==

(() => {
    'use strict';
    const PANEL = '[class*="SkillActionDetail_skillActionDetail"]';
    const COUNT = '[class*="maxActionCountInput"] input';
    const ROOT = 'mwi-target-output';
    const sections = [
        { labels: ['产出', 'Output', 'Outputs'], random: false },
        { labels: ['精华', 'Essence'], random: true },
        { labels: ['稀有', 'Rare', 'Rare Drops'], random: true }
    ];
    const states = new WeakMap();
    const preferredItems = new Map();
    const zh = {
        title: '目标产出', amount: '数量', amountLabel: '目标新增数量', per: '平均每次', actions: '次',
        hint: '按概率期望估算，不保证实际产量；输入数量即可填入原生次数框。',
        fail: '未填入', failTip: '无法填入，请手动输入建议次数。'
    };
    const en = {
        title: 'Target', amount: 'Qty', amountLabel: 'Amount to gain', per: 'Expected per action',
        actions: 'actions', hint: 'Expected value only; editing the target fills the original count field.',
        fail: 'Not filled', failTip: 'Could not fill; enter the suggested count manually.'
    };
    const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
    const itemId = u => {
        const h = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        return h.includes('items_sprite') ? h.split('#')[1] || '' : '';
    };
    const icons = e => [...e.querySelectorAll('use')].filter(u => itemId(u));
    function valueOf(panel, labels) {
        const label = [...panel.querySelectorAll('[class*="SkillActionDetail_label"]')]
            .find(e => labels.some(s => s.toLowerCase() === clean(e.textContent).toLowerCase()));
        if (!label) return null;
        const v = label.nextElementSibling || label.parentElement?.nextElementSibling;
        return v && v.matches('[class*="SkillActionDetail_value"]') ? v : null;
    }
    const num = s => Number(String(s).replace(/,/g, ''));
    function parseAmount(s) {
        const m = clean(s).match(/^([\d,.]+)(?:\s*[-–~]\s*([\d,.]+))?$/);
        if (!m) return null;
        const n = m[2] ? (num(m[1]) + num(m[2])) / 2 : num(m[1]);
        return Number.isFinite(n) && n > 0 ? n : null;
    }
    function parseChance(s, random) {
        const m = clean(s).match(/(?:~|≈)?\s*([\d,.]+)\s*%/);
        if (!m) return random || /%/.test(s) ? null : 1;
        const p = num(m[1]) / 100;
        return Number.isFinite(p) && p > 0 && p <= 1 ? p : null;
    }
    function beforeAfter(row, svg) {
        const before = document.createRange(), after = document.createRange();
        before.selectNodeContents(row); before.setEndBefore(svg);
        after.selectNodeContents(row); after.setStartAfter(svg);
        return [clean(before.toString()), clean(after.toString())];
    }
    function readDrop(section, u, random) {
        const svg = u.closest('svg');
        if (!svg) return null;
        const id = itemId(u);
        const name = clean(svg.getAttribute('aria-label') || svg.querySelector('title')?.textContent);
        let found = null;
        // Ascend only within the output section, never across more than one item.
        // Prefer the outermost valid row so a probability next to the item is included.
        for (let row = svg.parentElement; row && section.contains(row); row = row.parentElement) {
            if (icons(row).length !== 1) break;
            const [prefix, suffix] = beforeAfter(row, svg);
            const amount = parseAmount(prefix);
            if (amount == null) continue;
            const p = parseChance(suffix, random);
            if (p == null) continue;
            const textName = clean(suffix.replace(/(?:~|≈)?\s*[\d,.]+\s*%/g, ''));
            // The visible item label is preferred over the sprite identifier.
            const label = name && !/^icon$/i.test(name) ? name : textName || id.replace(/_/g, ' ');
            found = { id, name: label, amount, p };
        }
        return found;
    }
    function aggregate(rows) {
        const map = new Map();
        for (const r of rows) {
            if (!r) continue;
            const item = map.get(r.id) || { id: r.id, name: r.name, expected: 0, parts: [] };
            item.expected += r.amount * r.p;
            item.parts.push(r);
            map.set(r.id, item);
        }
        return [...map.values()].filter(r => r.expected > 0);
    }
    function readItems(panel) {
        const rows = [], incomplete = new Set();
        for (const kind of sections) {
            const v = valueOf(panel, kind.labels);
            if (!v) continue;
            for (const u of icons(v)) {
                const drop = readDrop(v, u, kind.random);
                if (drop) rows.push(drop);
                else incomplete.add(itemId(u));
            }
        }
        // Never silently omit one source of an item that has multiple drop rows.
        return aggregate(rows).filter(x => !incomplete.has(x.id));
    }
    function estimate(target, expected) {
        const n = Math.ceil(target / expected);
        return Number.isSafeInteger(target) && target > 0 && Number.isSafeInteger(n) && n > 0 ? n : null;
    }
    function getCount(panel) {
        // Never fall back to an arbitrary input (e.g. chat, market or another mod).
        const inputs = [...panel.querySelectorAll(COUNT)].filter(e => !e.closest('.' + ROOT));
        return inputs.length === 1 && !inputs[0].disabled && !inputs[0].readOnly ? inputs[0] : null;
    }
    function getNativeRow(count) {
        const container = count.closest('[class*="maxActionCountInput"]');
        if (!container) return null;
        // The native count usually lives in a labeled info row. Insert outside the
        // count's own control group so the existing inputs/buttons are untouched.
        const info = container.closest('[class*="SkillActionDetail_info"]');
        return info && info.querySelectorAll('input').length === 1 ? info : container;
    }
    function fillCount(input, n) {
        if (!input?.isConnected || !Number.isSafeInteger(n) || n <= 0) return false;
        if (input.hasAttribute('max') && n > Number(input.getAttribute('max'))) return false;
        if (input.hasAttribute('min') && n < Number(input.getAttribute('min'))) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        if (!setter) return false;
        // Only the original editable quantity field is changed, on a trusted user input/change.
        // No WebSocket/network requests, no queue/start/stop clicks.
        setter.call(input, String(n));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    }
    function el(tag, text, style) {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (style) Object.assign(node.style, style);
        return node;
    }
    const control = {
        font: 'inherit', color: '#e5e8f6', background: '#292f49', border: '1px solid #495573',
        borderRadius: '3px', padding: '3px 5px', minWidth: '0', boxSizing: 'border-box'
    };
    function makeState(panel) {
        // The native actionContainer is flex-direction: column. A 100% flex-basis
        // here refers to HEIGHT, not width, and pushes the buttons out of their row.
        const box = el('div', '', {
            display: 'flex', alignItems: 'center', gap: '5px',
            flex: '0 0 auto', width: '100%', minWidth: '0', minHeight: '24px',
            boxSizing: 'border-box', margin: '0', padding: '2px 0',
            fontSize: '12px', lineHeight: '1.2', color: 'inherit'
        });
        box.className = ROOT;
        const title = el('span', '', {fontWeight:'500', whiteSpace:'nowrap', flex:'0 0 auto', opacity:'.9'});
        const select = el('select', '', {...control, flex:'1 1 0', width:'0', height:'24px', maxWidth:'100%'});
        const target = el('input', '', {...control, flex:'0 0 76px', width:'76px', height:'24px', textAlign:'right'});
        target.type = 'text'; target.inputMode = 'numeric'; target.autocomplete = 'off';
        const detail = el('span', '', {
            flex:'0 1 auto', minWidth:'60px', maxWidth:'38%', textAlign:'right', whiteSpace:'nowrap',
            overflow:'hidden', textOverflow:'ellipsis', fontVariantNumeric:'tabular-nums', color:'#e9c477'
        });
        detail.setAttribute('aria-live', 'polite');
        box.append(title, select, target, detail);
        const state = {box, title, select, target, detail, items:[], lang:en, sig:'', action:'',
            failed:false, applied:null, serial:0, pending:false};
        function apply(e) {
            if (!e.isTrusted) return;
            state.failed = false;
            state.applied = null;
            const serial = ++state.serial;
            state.pending = false;
            if (e.target === select) preferredItems.set(state.action, select.value);
            const now = readItems(panel).find(x => x.id === select.value);
            const n = now && estimate(readTarget(target.value), now.expected);
            if (n) {
                const input = getCount(panel);
                if (input && Number(input.value.replace(/,/g,'')) === n) {
                    state.applied = n;
                } else {
                    state.pending = true;
                    if (fillCount(input, n)) {
                        state.applied = n;
                        setTimeout(() => {
                            if (state.serial !== serial) return;
                            state.pending = false;
                            const current = getCount(panel);
                            if (current && Number(current.value.replace(/,/g,'')) === n) {
                                state.applied = n;
                            } else {
                                state.failed = true;
                                state.applied = null;
                            }
                            renderResult(state);
                        }, 120);
                    } else {
                        state.pending = false;
                        state.failed = true;
                    }
                }
            }
            renderResult(state);
        }
        target.addEventListener('input', apply);
        select.addEventListener('change', apply);
        for (const name of ['keydown','keyup']) box.addEventListener(name, e => {
            if (e.key === 'Enter') { e.preventDefault(); target.blur(); }
            e.stopPropagation();
        });
        return state;
    }
    function readTarget(value) {
        const raw = String(value).trim();
        if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)) return NaN;
        return Number(raw.replace(/,/g,''));
    }
    function renderResult(s) {
        const tr = s.lang;
        const x = s.items.find(x => x.id === s.select.value);
        const n = x && estimate(readTarget(s.target.value), x.expected);
        const formula = x ? x.parts.map(p => p.amount + ' × ' + Number((p.p * 100).toPrecision(7)) + '%').join(' + ') : '';
        s.detail.textContent = n ? '≈ ' + n.toLocaleString() + ' ' + tr.actions : '—';
        s.detail.title = (x ? tr.per + ' ' + Number(x.expected.toPrecision(6)) + ' (' + formula + ')\n' : '')
            + (n ? n.toLocaleString() + ' ' + tr.actions + '\n' : '') + (s.failed ? tr.failTip + '\n' : '') + tr.hint;
        s.detail.style.color = s.failed ? '#f0a5a5' : '#e9c477';
        if (s.failed) s.detail.textContent += ' !';
        s.box.title = tr.hint;
    }
    function update(panel) {
        const count = getCount(panel);
        const items = count ? readItems(panel) : [];
        const row = count && getNativeRow(count);
        let s = states.get(panel);
        if (!row || !items.length) { s?.box.remove(); return; }
        if (!s) { s = makeState(panel); states.set(panel, s); }
        const nativeTitle = clean(panel.querySelector('[class*="SkillActionDetail_name"]')?.textContent);
        const lang = valueOf(panel, ['产出']) ? zh : en;
        const sig = JSON.stringify([nativeTitle, lang === zh, items]);
        if (s.sig !== sig) {
            const previous = s.action === nativeTitle ? s.select.value : preferredItems.get(nativeTitle);
            if (s.action !== nativeTitle) {
                s.target.value = ''; s.failed = false; s.applied = null; s.pending = false; ++s.serial;
            }
            s.action = nativeTitle; s.sig = sig; s.items = items; s.lang = lang;
            s.title.textContent = lang.title;
            s.target.placeholder = lang.amount; s.target.setAttribute('aria-label', lang.amountLabel);
            s.select.setAttribute('aria-label', lang.title);
            s.select.replaceChildren(...items.map(it => {
                const opt = el('option', it.name); opt.value = it.id; return opt;
            }));
            // Default to the previous choice, or the first visible output.
            if (items.some(it => it.id === previous)) s.select.value = previous;
            renderResult(s);
        }
        // Native count remains authoritative. If the user changes it with the
        // original field or quick-count buttons, clear the stale target rather
        // than writing over their choice. Polling itself never fills a count.
        if (!s.pending && s.applied !== null && Number(count.value.replace(/,/g,'')) !== s.applied) {
            s.applied = null; s.target.value = ''; s.failed = false; renderResult(s);
        }
        if (s.box.parentElement !== row.parentElement || s.box.previousElementSibling !== row) {
            row.insertAdjacentElement('afterend', s.box);
        }
    }
    function tick() {
        document.querySelectorAll(PANEL).forEach(panel => {
            try { update(panel); } catch (e) { states.get(panel)?.box.remove(); }
        });
    }
    setInterval(tick, 500);
    tick();
})();
