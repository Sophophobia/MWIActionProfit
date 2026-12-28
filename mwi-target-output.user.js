// ==UserScript==
// @name         [银河奶牛] 目标产出预估
// @name:en      [MWI] Target Output Estimate
// @namespace    https://github.com/Sophophobia/MWIMods/target-output
// @author       Sophophobia
// @version      0.1.0
// @description  按当前行动面板的产量与掉落概率，反算目标产出所需次数；仅手动填入次数，不执行游戏操作。
// @description:en Estimate action count from displayed drop amounts and rates; fill count on demand, never start or stop actions.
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
    const zh = {
        title: '目标产出', amount: '新增数量', fill: '填入次数', per: '平均每次', actions: '次',
        hint: '按概率期望估算，不保证实际产量。', done: '已填入次数，请自行开始或加入队列。',
        fail: '无法填入，请手动输入显示的次数。', invalid: '请输入有效的目标数量。'
    };
    const en = {
        title: 'Target output', amount: 'Amount to gain', fill: 'Fill count', per: 'Expected per action',
        actions: 'actions', hint: 'Expected value only; actual drops may vary.',
        done: 'Count filled. Start or queue it yourself.', fail: 'Could not fill; enter the count manually.',
        invalid: 'Enter a valid target amount.'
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
        // Only the original editable quantity field is changed, on an explicit click.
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
        const box = el('div', '', {
            gridColumn: '1 / -1', flex: '0 0 100%', width: '100%', boxSizing: 'border-box', margin: '5px 0',
            padding: '6px 7px', border: '1px solid #3b4358', borderRadius: '4px',
            background: 'rgba(75,90,135,.10)', fontSize: '12px', color: 'inherit'
        });
        box.className = ROOT;
        const row = el('div', '', {display:'flex', alignItems:'center', gap:'5px', flexWrap:'wrap'});
        const title = el('span', '', {fontWeight:'600', whiteSpace:'nowrap'});
        const select = el('select', '', {...control, flex:'1 1 100px', maxWidth:'100%'});
        const target = el('input', '', {...control, width:'75px'});
        target.type = 'number'; target.min = '1'; target.step = '1'; target.inputMode = 'numeric';
        const button = el('button', '', {...control, background:'#4457a7', cursor:'pointer', whiteSpace:'nowrap'});
        button.type = 'button';
        const detail = el('div', '', {marginTop:'4px', fontVariantNumeric:'tabular-nums', color:'#e9c477'});
        const hint = el('div', '', {marginTop:'3px', opacity:'.76', fontSize:'11px'});
        row.append(title, select, target, button); box.append(row, detail, hint);
        const state = {box, title, select, target, button, detail, hint, items:[], lang:en, sig:'', action:'', message:''};
        const update = () => {
            state.message = '';
            renderResult(state);
        };
        target.addEventListener('input', update);
        select.addEventListener('change', update);
        for (const name of ['keydown','keyup']) box.addEventListener(name, e => e.stopPropagation());
        button.addEventListener('click', e => {
            e.preventDefault(); e.stopPropagation();
            if (!e.isTrusted) return;
            const now = readItems(panel).find(x => x.id === select.value);
            const n = now && estimate(Number(target.value), now.expected);
            if (!n) { state.message = state.lang.invalid; renderResult(state); return; }
            const input = getCount(panel);
            state.message = fillCount(input, n) ? state.lang.done : state.lang.fail;
            renderResult(state);
            if (input) setTimeout(() => {
                if (input.isConnected && Number(input.value.replace(/,/g,'')) !== n) {
                    state.message = state.lang.fail; renderResult(state);
                }
            }, 100);
        });
        return state;
    }
    function renderResult(s) {
        const tr = s.lang;
        const x = s.items.find(x => x.id === s.select.value);
        const n = x && estimate(Number(s.target.value), x.expected);
        s.button.disabled = !n;
        s.button.style.opacity = n ? '1' : '.5';
        s.detail.textContent = x ? tr.per + ' ' + Number(x.expected.toPrecision(6)) +
            (n ? ' · ≈ ' + n.toLocaleString() + ' ' + tr.actions : '') : '';
        s.detail.title = x ? x.parts.map(p => p.amount + ' × ' + Number((p.p * 100).toPrecision(7)) + '%').join(' + ') : '';
        s.hint.textContent = s.message || tr.hint;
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
            const previous = s.action === nativeTitle ? s.select.value : '';
            if (s.action !== nativeTitle) { s.target.value = ''; s.message = ''; }
            s.action = nativeTitle; s.sig = sig; s.items = items; s.lang = lang;
            s.title.textContent = lang.title; s.button.textContent = lang.fill;
            s.target.placeholder = lang.amount; s.target.setAttribute('aria-label', lang.amount);
            s.select.setAttribute('aria-label', lang.title);
            s.select.replaceChildren(...items.map(it => {
                const opt = el('option', it.name); opt.value = it.id; return opt;
            }));
            // Default to the previous choice, or the first visible output.
            if (items.some(it => it.id === previous)) s.select.value = previous;
            renderResult(s);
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
