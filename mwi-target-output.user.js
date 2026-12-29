// ==UserScript==
// @name         [银河奶牛] 目标产出预估
// @name:en      [MWI] Target Output Estimate
// @namespace    https://github.com/Sophophobia/MWIMods/target-output
// @author       Sophophobia
// @version      0.1.3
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
        { labels: ['产出', 'Output', 'Outputs'], random: false, kind:'main' },
        { labels: ['精华', 'Essence'], random: true, kind:'essence' },
        { labels: ['稀有', 'Rare', 'Rare Drops'], random: true, kind:'rare' }
    ];
    const states = new WeakMap();
    const preferredItems = new Map();
    const zh = {
        title: '目标产出', amount: '数量', amountLabel: '目标新增数量', per: '平均每次', actions: '次',
        hint: '按概率期望估算，不保证实际产量；输入数量即可填入原生次数框。',
        fail: '未填入', failTip: '无法填入，请手动输入建议次数。', raw:'原始产量及加成（已与面板核对）', rounded:'面板舍入值估算（未获得匹配的原始数据）'
    };
    const en = {
        title: 'Target', amount: 'Qty', amountLabel: 'Amount to gain', per: 'Expected per action',
        actions: 'actions', hint: 'Expected value only; editing the target fills the original count field.',
        fail: 'Not filled', failTip: 'Could not fill; enter the suggested count manually.', raw:'Raw yields and buffs (matched to panel)', rounded:'Rounded panel estimate (matching raw data unavailable)'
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
    function roundingHalf(s){
        const decimals=(String(s).match(/\.(\d+)/)||[])[1]?.length||0;
        return 0.5*Math.pow(10,-decimals);
    }
    function amountTolerance(s){
        const v=clean(s).match(/^([\d,.]+)(?:\s*[-–~]\s*([\d,.]+))?$/);
        return v?(v[2]?(roundingHalf(v[1])+roundingHalf(v[2]))/2:roundingHalf(v[1])):0;
    }
    function readDrop(section, u, random,kind) {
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
            const prob=clean(suffix).match(/([\d,.]+)\s*%/);
            found = { id, name: label, amount, p, kind, amountTolerance:amountTolerance(prefix), pTolerance:prob?roundingHalf(prob[1])/100:0, href: u.getAttribute('href') || u.getAttribute('xlink:href') || '' };
        }
        return found;
    }
    function aggregate(rows) {
        const map = new Map();
        for (const r of rows) {
            if (!r) continue;
            const item = map.get(r.id) || { id: r.id, name: r.name, href: r.href, expected: 0, parts: [] };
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
                const drop = readDrop(v, u, kind.random,kind.kind);
                if (drop) rows.push(drop);
                else incomplete.add(itemId(u));
            }
        }
        // Never silently omit one source of an item that has multiple drop rows.
        const items=aggregate(rows).filter(x=>!incomplete.has(x.id));
        let model=null;
        try{model=window.__mwiActionEstimate?.getPanelOutputModel?.(panel);}catch{}
        return applyRawModel(items,model);
    }
    function applyRawModel(items,model){
        if(!Array.isArray(model?.parts))return items;
        return items.map(item=>{
            const raw=model.parts.filter(p=>p.h==='/items/'+item.id);
            if(raw.length!==item.parts.length)return item;
            const match=(part,raw)=>part.kind===raw.kind&&Number.isFinite(raw.amount)&&Number.isFinite(raw.p)&&
                Math.abs(part.amount-raw.amount)<=part.amountTolerance+1e-8&&Math.abs(part.p-raw.p)<=part.pTolerance+1e-8;
            const used=new Set();
            // Only use raw precision if every visible drop row has a matching source and compatible rounding.
            const parts=[];
            for(const part of item.parts){
                const i=raw.findIndex((r,j)=>!used.has(j)&&match(part,r));
                if(i<0)return item;
                used.add(i);parts.push({...part,amount:raw[i].amount,p:raw[i].p});
            }
            const expected=parts.reduce((sum,p)=>sum+p.amount*p.p,0);
            return expected>0&&Number.isFinite(expected)?{...item,parts,expected,raw:true}:item;
        });
    }
    window.__mwiTargetOutput={getPanelYield:(panel,item)=>{
        const result=readItems(panel).find(x=>'/items/'+x.id===item);return result?{expected:result.expected,raw:!!result.raw}:null;
    }};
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
    function placement(panel, count) {
        // Quick count/time controls are supplied by another userscript; gracefully
        // fall back below the native action controls when it is not installed.
        const quick = panel.querySelector('#quickInputCountButtons');
        return quick || panel.querySelector('[class*="SkillActionDetail_actionContainer"]') || getNativeRow(count);
    }
    function itemIcon(it) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', '18');
        svg.setAttribute('height', '18');
        svg.setAttribute('aria-hidden', 'true');
        svg.style.display = 'block';
        const use = document.createElementNS(ns, 'use');
        use.setAttribute('href', it.href);
        use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', it.href);
        use.setAttribute('width', '100%');
        use.setAttribute('height', '100%');
        svg.append(use);
        return svg;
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
            flex: '0 0 auto', width: '100%', minWidth: '0', minHeight: '24px', gridColumn:'1 / -1',
            boxSizing: 'border-box', margin: '0', padding: '2px 0',
            fontSize: '11px', lineHeight: '1.2', color: 'inherit'
        });
        box.className = ROOT;
        const title = el('span', '', {fontWeight:'500', whiteSpace:'nowrap', flex:'0 0 auto', color:'#ffa500'});
        const choices = el('div', '', {display:'flex', flex:'0 1 auto', flexWrap:'wrap', alignItems:'center', gap:'3px', minWidth:'0'});
        choices.setAttribute('role','radiogroup');
        const target = el('input', '', {...control, flex:'0 0 68px', width:'68px', height:'24px', textAlign:'right'});
        target.type = 'text'; target.inputMode = 'numeric'; target.autocomplete = 'off';
        const detail = el('span', '', {
            flex:'0 1 auto', minWidth:'0', maxWidth:'38%', textAlign:'left', whiteSpace:'nowrap',
            overflow:'hidden', textOverflow:'ellipsis', fontVariantNumeric:'tabular-nums', color:'#e9c477'
        });
        detail.setAttribute('aria-live', 'polite');
        box.append(title, choices, target, detail);
        const state = {box, title, choices, selected:'', buttons:new Map(), choiceSig:'', target, detail, items:[], lang:en, sig:'', action:'',
            failed:false, applied:null, serial:0, pending:false};
        function apply(e, id) {
            if (!e.isTrusted) return;
            state.failed = false;
            state.applied = null;
            const serial = ++state.serial;
            state.pending = false;
            if (id && state.items.some(x=>x.id===id)) {
                state.selected = id;
                preferredItems.set(state.action, id);
            }
            const now = readItems(panel).find(x => x.id === state.selected);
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
        state.choose = (e,id) => {
            if (!e.isTrusted || !state.items.some(x=>x.id===id)) return;
            if (state.selected !== id) apply(e,id);
        };
        choices.addEventListener('keydown', e => {
            if (!e.isTrusted || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
            const ids = state.items.map(x=>x.id);
            if (!ids.length) return;
            const i = Math.max(0, ids.indexOf(state.selected));
            const j = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1
                : (i + (['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1) + ids.length) % ids.length;
            e.preventDefault(); state.choose(e, ids[j]); state.buttons.get(ids[j])?.focus();
        });
        for (const name of ['keydown','keyup']) box.addEventListener(name, e => {
            if (e.key === 'Enter' && e.target === target) { e.preventDefault(); target.blur(); }
            e.stopPropagation();
        });
        return state;
    }
    function readTarget(value) {
        const raw = String(value).trim();
        if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)) return NaN;
        return Number(raw.replace(/,/g,''));
    }
    function renderChoices(s) {
        const sig = JSON.stringify(s.items.map(x=>[x.id,x.name,x.href]));
        if (s.choiceSig !== sig) {
            s.choiceSig = sig; s.buttons.clear();
            s.choices.replaceChildren(...s.items.map(it=>{
                const b = el('button','', {
                    display:'grid', placeItems:'center', flex:'0 0 24px', width:'24px', height:'24px',
                    boxSizing:'border-box', padding:'2px', border:'1px solid #495573',
                    borderRadius:'4px', background:'#292f49', color:'#e5e8f6', cursor:'pointer'
                });
                b.type='button'; b.setAttribute('role','radio'); b.setAttribute('aria-label',it.name);
                b.append(it.href ? itemIcon(it) : document.createTextNode(it.name.slice(0,1)));
                b.addEventListener('click', e=>{e.stopPropagation();s.choose(e,it.id);});
                s.buttons.set(it.id,b);
                return b;
            }));
        }
        for (const it of s.items) {
            const b=s.buttons.get(it.id);
            const selected=it.id===s.selected;
            b.setAttribute('aria-checked',String(selected)); b.tabIndex=selected?0:-1;
            b.style.borderColor=selected?'#f5b84b':'#495573';
            b.style.background=selected?'#484b75':'#292f49';
            b.style.boxShadow=selected?'inset 0 0 0 1px #f5b84b':'none';
            b.title=it.name+' · '+s.lang.per+' '+Number(it.expected.toPrecision(9))+'\n'+(it.raw?s.lang.raw:s.lang.rounded);
        }
    }
    function renderResult(s) {
        renderChoices(s);
        const tr = s.lang;
        const x = s.items.find(x => x.id === s.selected);
        const n = x && estimate(readTarget(s.target.value), x.expected);
        const formula = x ? x.parts.map(p => p.amount + ' × ' + Number((p.p * 100).toPrecision(7)) + '%').join(' + ') : '';
        s.detail.textContent = n ? '≈ ' + n.toLocaleString() + ' ' + tr.actions : '—';
        s.detail.title = (x ? tr.per + ' ' + Number(x.expected.toPrecision(9)) + ' (' + formula + ')\n' + (x.raw?tr.raw:tr.rounded)+'\n' : '')
            + (n ? n.toLocaleString() + ' ' + tr.actions + '\n' : '') + (s.failed ? tr.failTip + '\n' : '') + tr.hint;
        s.detail.style.color = s.failed ? '#f0a5a5' : '#e9c477';
        if (s.failed) s.detail.textContent += ' !';
        s.box.title = tr.hint;
    }
    function update(panel) {
        const count = getCount(panel);
        const items = count ? readItems(panel) : [];
        const row = count && placement(panel,count);
        let s = states.get(panel);
        if (!row || !items.length) { s?.box.remove(); return; }
        if (!s) { s = makeState(panel); states.set(panel, s); }
        const nativeTitle = clean(panel.querySelector('[class*="SkillActionDetail_name"]')?.textContent);
        const lang = valueOf(panel, ['产出']) ? zh : en;
        const sig = JSON.stringify([nativeTitle, lang === zh, items]);
        if (s.sig !== sig) {
            const previous = s.action === nativeTitle ? s.selected : preferredItems.get(nativeTitle);
            if (s.action !== nativeTitle) {
                s.target.value = ''; s.failed = false; s.applied = null; s.pending = false; ++s.serial;
            }
            s.action = nativeTitle; s.sig = sig; s.items = items; s.lang = lang;
            s.title.textContent = lang.title;
            s.target.placeholder = lang.amount; s.target.setAttribute('aria-label', lang.amountLabel);
            s.choices.setAttribute('aria-label', lang.title);
            // Default to the remembered choice, or the first visible output.
            if (items.some(it => it.id === previous)) s.selected = previous;
            else {
                if (s.selected && s.selected !== items[0].id) {
                    s.target.value=''; s.applied=null; s.failed=false; s.pending=false; ++s.serial;
                }
                s.selected = items[0].id;
            }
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
