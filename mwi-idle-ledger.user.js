// ==UserScript==
// @name         [银河奶牛] 挂机流水
// @namespace    mwi-idle-ledger
// @version      0.1.1
// @homepageURL  https://github.com/Sophophobia/MWIActionProfit
// @updateURL    https://raw.githubusercontent.com/Sophophobia/MWIActionProfit/main/mwi-idle-ledger.user.js
// @downloadURL  https://raw.githubusercontent.com/Sophophobia/MWIActionProfit/main/mwi-idle-ledger.user.js
// @license      MIT
// @description  记录实际库存变化、挂机产出与消耗、市场成交和金币流水，按时间查询及导出。
// @match        https://www.milkywayidle.com/*
// @match        https://www.milkywayidlecn.com/*
// @match        https://test.milkywayidle.com/*
// @match        https://test.milkywayidlecn.com/*
// @require      https://cdnjs.cloudflare.com/ajax/libs/lz-string/1.5.0/lz-string.min.js
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const COIN = '/items/coin';
  const INV = '/item_locations/inventory';
  const HOUR = 3600000;
  const DB_NAME = 'mwi-idle-ledger-v1';
  const num = v => v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null;
  const itemKey = i => `${i.itemHrid}::${num(i.enhancementLevel) || 0}`;
  const splitKey = k => k.split('::');
  const tax = h => h === '/items/bag_of_10_cowbells' ? .18 : .04;
  const relevant = new Set(['init_client_data', 'init_character_data', 'action_completed', 'battle_updated', 'items_updated', 'loot_opened', 'market_listings_updated']);
  let clientData = null, rawClient = null, market = null, marketAt = 0;
  let current = null, activeSocket = null, status = '等待角色数据，请在安装后刷新游戏。';
  let dbPromise, panel, kind = 'summary', range = 'all', renderVersion = 0;
  let storageFailed = false;
  const pending = new Set();
  const nameCache = new Map();

  // 使用服务器发来的最终数量，而不是把最终数量误当作本次获得数量。
  class LedgerState {
    constructor(msg) {
      this.character = String(msg.character?.id ?? msg.characterId ?? '');
      this.inventory = new Map();
      this.orders = new Map();
      this.inventoryReady = Array.isArray(msg.characterItems);
      this.ordersReady = Array.isArray(msg.myMarketListings);
      for (const i of msg.characterItems || []) this.seedItem(i);
      for (const o of msg.myMarketListings || []) if (o?.id != null) this.orders.set(String(o.id), { ...o });
    }
    seedItem(i) {
      if (!i?.itemHrid || num(i.count) == null) return;
      if (i.characterID != null && String(i.characterID) !== this.character) return;
      if (i.itemLocationHrid && i.itemLocationHrid !== INV) return;
      this.inventory.set(itemKey(i), num(i.count));
    }
    changes(items) {
      const out = new Map();
      if (!this.inventoryReady || !Array.isArray(items)) return [];
      for (const i of items) {
        if (!i?.itemHrid || num(i.count) == null) continue;
        if (i.characterID != null && String(i.characterID) !== this.character) continue;
        if (i.itemLocationHrid && i.itemLocationHrid !== INV) continue;
        const key = itemKey(i), after = num(i.count), before = this.inventory.get(key) || 0;
        this.inventory.set(key, after);
        if (after !== before) out.set(key, (out.get(key) || 0) + after - before);
      }
      return [...out].filter(([, q]) => q !== 0).map(([key, q]) => ({ key, q }));
    }
    fills(listings) {
      if (!Array.isArray(listings)) return [];
      const rows = [];
      for (const update of listings) {
        if (update?.id == null) continue;
        const id = String(update.id), prev = this.orders.get(id), order = { ...prev, ...update };
        this.orders.set(id, order);
        if (!this.ordersReady || !order.itemHrid || typeof order.isSell !== 'boolean') continue;
        const filled = num(order.filledQuantity), before = num(prev?.filledQuantity) || 0;
        if (filled == null || filled <= before) continue; // 重复更新、领取、取消均不重复记为成交。
        const quantity = filled - before, price = num(order.price), sell = order.isSell;
        if (price == null || price < 0) continue;
        // 卖单待领取金币的实际增量（正值）优先；否则只能用挂单价格估算。
        const unclaimed = num(order.unclaimedCoinCount), prevUnclaimed = num(prev?.unclaimedCoinCount) || 0;
        const received = unclaimed == null ? null : unclaimed - prevUnclaimed;
        const exact = sell && received != null && received > 0;
        const amount = exact ? received : quantity * (sell ? Math.floor(price * (1 - tax(order.itemHrid))) : price);
        rows.push({ orderId: id, key: itemKey(order), sell, quantity, price, amount, exact, filled });
      }
      // 若启动快照没提供挂单，首批增量只能充当基线，不能推断过去的交易。
      this.ordersReady = true;
      return rows;
    }
  }

  function connectDB() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        const events = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        events.createIndex('characterTime', ['character', 'time']);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return dbPromise;
  }
  function persist(row) {
    const p = connectDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction('events', 'readwrite');
      tx.objectStore('events').add(row);
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    })).catch(e => { storageFailed = true; status = '写入失败：' + (e?.message || '浏览器存储异常'); console.warn('[挂机流水]', e); });
    pending.add(p); p.finally(() => pending.delete(p));
  }
  async function query(character, start, end) {
    await Promise.all([...pending]);
    const db = await connectDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('events', 'readonly');
      const r = tx.objectStore('events').index('characterTime').getAll(IDBKeyRange.bound([character, start], [character, end]));
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  }
  const prefKey = (character, k) => `mwi_idle_ledger_${character}_${k}`;
  function pref(character, k, fallback = null) { try { return localStorage.getItem(prefKey(character, k)) ?? fallback; } catch { return fallback; } }
  function savePref(character, k, value) { try { localStorage.setItem(prefKey(character, k), String(value)); } catch { storageFailed = true; } }

  function setData(data) { if (data?.itemDetailMap) clientData = data; }
  function refreshData() {
    try {
      const raw = localStorage.getItem('initClientData'); if (!raw || raw === rawClient) return;
      let data; try { data = JSON.parse(raw); } catch { data = JSON.parse(LZString.decompressFromUTF16(raw)); }
      if (data?.itemDetailMap) { rawClient = raw; setData(data); }
    } catch { /* 静态数据暂未就绪；仍然记录实际数量。 */ }
  }
  async function refreshMarket() {
    try {
      const r = await fetch(location.origin + '/game_data/marketplace.json', { cache: 'no-store' });
      const j = await r.json(); if (!j?.marketData) return;
      market = j.marketData; marketAt = j.timestamp ? Number(j.timestamp) * 1000 : Date.now();
    } catch { /* 没有价格时只显示数量，不能按 0 假装有报价。 */ }
  }
  function quote(key, gain) {
    const [h, e] = splitKey(key); if (h === COIN) return 1;
    const p = market?.[h]?.[e]; const value = num(gain ? p?.b : p?.a);
    return value != null && value > 0 ? (gain ? Math.floor(value * (1 - tax(h))) : value) : null;
  }
  function getName(h) {
    const [id, enhancement] = splitKey(h);
    const name = nameCache.get(id) || clientData?.itemDetailMap?.[id]?.name || clientData?.actionDetailMap?.[id]?.name || id.split('/').pop()?.replace(/_/g, ' ');
    return (name || h) + (Number(enhancement) ? ` +${enhancement}` : '');
  }
  function learnVisibleNames() {
    if (!document.body) return;
    for (const u of document.querySelectorAll('use')) {
      const href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (!href.includes('items_sprite') || !href.includes('#')) continue;
      const svg = u.closest('svg'); const candidate = svg?.getAttribute('aria-label') || svg?.parentElement?.getAttribute('aria-label') || svg?.querySelector('title')?.textContent;
      if (candidate && candidate.length < 70 && /[\u4e00-\u9fff]/.test(candidate)) nameCache.set('/items/' + href.split('#').pop(), candidate);
    }
    for (const tile of document.querySelectorAll('[class*="SkillAction_skillAction"]')) {
      const title = tile.querySelector('[class*="SkillAction_name"]')?.textContent?.trim(), href = tile.querySelector('use')?.getAttribute('href') || '';
      if (!title || !href.includes('#')) continue;
      const id = href.split('#').pop();
      const matches = Object.keys(clientData?.actionDetailMap || {}).filter(h => h.endsWith('/' + id));
      if (matches.length === 1) nameCache.set(matches[0], title);
    }
  }

  function ingest(msg, socket) {
    if (!msg || !relevant.has(msg.type)) return;
    if (msg.type === 'init_client_data') { setData(msg); return; }
    if (msg.type === 'init_character_data') {
      const state = new LedgerState(msg);
      if (!state.character || !state.inventoryReady) { status = '未获得完整库存基线，等待重新登录。'; return; }
      current = state; activeSocket = socket;
      if (!pref(state.character, 'first')) savePref(state.character, 'first', Date.now());
      status = '持续记录中'; refreshData(); return;
    }
    if (!current || socket !== activeSocket) return;
    const base = { character: current.character, time: Date.now() };
    const changes = current.changes(msg.endCharacterItems);
    if (msg.type === 'market_listings_updated') for (const fill of current.fills(msg.endMarketListings)) persist({ ...base, type: 'trade', ...fill });
    if (changes.length && (msg.type === 'action_completed' || msg.type === 'battle_updated' || msg.type === 'loot_opened')) {
      const action = msg.endCharacterAction?.actionHrid || msg.actionHrid || (msg.type === 'battle_updated' ? '战斗' : msg.type === 'loot_opened' ? '开箱' : '未识别行动');
      persist({ ...base, type: 'action', action, changes });
    } else {
      // 金币钱包变化与市场成交是两个视角：不与成交额相加，避免重复统计挂单、领取、退款。
      const coin = changes.find(c => c.key === COIN + '::0');
      if (coin) persist({ ...base, type: 'wallet', delta: coin.q, source: msg.type });
    }
  }

  // 被动接收游戏服务器消息，不发送指令，也不修改游戏行动、市场或账号。
  function isGameSocket(url) {
    try { const u = new URL(url, location.href); return u.protocol === 'wss:' && /^api(?:-test)?\.milkywayidle(?:cn)?\.com$/i.test(u.hostname) && u.pathname.startsWith('/ws'); }
    catch { return false; }
  }
  try {
    const Original = window.WebSocket;
    window.WebSocket = new Proxy(Original, { construct(target, args, newTarget) {
      const ws = Reflect.construct(target, args, newTarget);
      if (isGameSocket(ws.url)) {
        ws.addEventListener('message', event => {
          try { const data = event.data; if (typeof data === 'string' && data[0] === '{') ingest(JSON.parse(data), ws); }
          catch (e) { console.warn('[挂机流水] 消息处理失败', e); }
        });
        ws.addEventListener('close', () => { if (ws === activeSocket) { activeSocket = null; status = '连接已断开，断线期间无法实时记录。'; } });
      }
      return ws;
    } });
  } catch (e) { status = '监听启动失败，请刷新或检查脚本冲突。'; }

  function summarize(rows) {
    const items = new Map(), actions = new Map(), trades = [];
    let bought = 0, sold = 0, estimated = 0, wallet = 0;
    for (const r of rows) {
      if (r.type === 'trade') { trades.push(r); if (r.sell) sold += r.amount; else bought += r.amount; if (!r.exact) estimated++; continue; }
      if (r.type === 'wallet') { wallet += r.delta; continue; }
      if (r.type !== 'action') continue;
      const a = actions.get(r.action) || { count: 0, items: new Map() }; a.count++; actions.set(r.action, a);
      for (const c of r.changes) {
        if (c.key === COIN + '::0') wallet += c.q;
        for (const m of [items, a.items]) {
          const total = m.get(c.key) || { gain: 0, used: 0 };
          if (c.q > 0) total.gain += c.q; else total.used -= c.q;
          m.set(c.key, total);
        }
      }
    }
    return { items, actions, trades, bought, sold, estimated, wallet };
  }
  function valuation(items) {
    let gain = 0, used = 0, missing = 0;
    for (const [k, v] of items) {
      const bid = quote(k, true), ask = quote(k, false);
      if (v.gain) { if (bid == null) missing++; else gain += v.gain * bid; }
      if (v.used) { if (ask == null) missing++; else used += v.used * ask; }
    }
    return { gain, used, missing };
  }
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = x => x == null ? '—' : Math.abs(x) >= 1e9 ? (x/1e9).toFixed(2)+'B' : Math.abs(x) >= 1e6 ? (x/1e6).toFixed(2)+'M' : Math.abs(x) >= 1e3 ? (x/1e3).toFixed(2)+'K' : Math.round(x).toLocaleString();
  const exactNum = n => Number(n || 0).toLocaleString();
  const date = t => new Date(t).toLocaleString();
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  function dates() {
    const now = Date.now();
    if (range === 'all') return [Number(pref(current.character, 'first', 0)), now];
    return [now - Number(range) * HOUR, now];
  }
  const table = (heads, rows) => `<table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  function itemTable(items) {
    const rows = [...items].map(([k,v]) => { const p = valuation(new Map([[k,v]])); return { k,v,p }; }).sort((a,b)=>b.p.gain+b.p.used-a.p.gain-a.p.used);
    return table(['物品','获得','消耗','产值估算','消耗估算'], rows.map(({k,v,p})=>[esc(getName(k)),`<span class="positive">${exactNum(v.gain)}</span>`,`<span class="negative">${exactNum(v.used)}</span>`,v.gain && quote(k,true)==null?'缺价':fmt(p.gain),v.used && quote(k,false)==null?'缺价':fmt(p.used)]));
  }
  const metric = (label,value,cls='')=>`<div class="metric"><small>${label}</small><strong class="${cls}">${value}</strong></div>`;
  async function render() {
    if (!panel) return;
    const marker = ++renderVersion, body = panel.querySelector('.ledger-body'), meta = panel.querySelector('.ledger-meta');
    if (!current) { body.textContent = status; return; }
    refreshData(); learnVisibleNames();
    const [start,end] = dates(); if (start > end) { body.textContent='开始时间必须早于结束时间。'; return; }
    let rows; try { rows = await query(current.character,start,end); } catch(e) { body.textContent='读取失败：'+e.message; return; }
    if (!panel || marker !== renderVersion) return;
    const s = summarize(rows), v = valuation(s.items);
    meta.textContent = `${storageFailed ? '⚠ 存储异常 · ' : ''}${status} · ${date(start)} 至 ${date(end)} · ${rows.length} 条记录`;
    if (kind === 'summary') {
      body.innerHTML = `<div class="metrics">${metric('挂机产值（估算）',fmt(v.gain),'positive')}${metric('挂机消耗（估算）',fmt(v.used),'negative')}${metric('挂机净值（估算）',signed(v.gain-v.used))}${metric('市场买入（成交估算）',fmt(s.bought),'negative')}${metric('市场卖出（含估算）',fmt(s.sold),'positive')}${metric('钱包金币变化',signed(s.wallet))}</div><p class="ledger-note">${marketAt ? '按当前市场快照估值：'+esc(date(marketAt)) : '市场价格尚未加载'}${v.missing ? ` · ${v.missing} 项缺价，合计不完整` : ''}。市场成交与钱包变化不重复计入挂机净值。</p>${itemTable(s.items)}`;
    } else if (kind === 'actions') {
      body.innerHTML = [...s.actions].map(([name,a])=>{const p=valuation(a.items);return `<details><summary>${esc(getName(name))} · ${a.count} 次库存更新 · 净值 ${signed(p.gain-p.used)}${p.missing?'（部分缺价）':''}</summary>${itemTable(a.items)}</details>`;}).join('') || '当前时间段没有挂机记录。';
    } else if (kind === 'trades') {
      body.innerHTML = `<p class="ledger-note">成交额优先使用卖单待领取金币正增量，否则按订单单价估算；买单可能以更优价格成交。挂单未成交、领取和退款不重复算成交。</p>`+table(['收到时间','类型','物品','成交数量','订单单价','金额','依据'],s.trades.slice().reverse().map(r=>[esc(date(r.time)),r.sell?'<span class="positive">卖出</span>':'<span class="negative">买入</span>',esc(getName(r.key)),exactNum(r.quantity),exactNum(r.price),exactNum(r.amount),r.exact?'待领取金币增量':'估算']));
    } else {
      const flows=rows.flatMap(r=>r.type==='wallet'?[{time:r.time,delta:r.delta,source:r.source}]:r.type==='action'?r.changes.filter(c=>c.key===COIN+'::0').map(c=>({time:r.time,delta:c.q,source:r.action})):[]).reverse();
      body.innerHTML='<p class="ledger-note">记录金币钱包的实际净变化。可能包括市场预付款、领取、退款、商店及挂机金币；非明确来源不归类为花费或利润。</p>'+table(['时间','金币变化','来源'],flows.map(r=>[esc(date(r.time)),`<span class="${r.delta>0?'positive':'negative'}">${signed(r.delta)}</span>`,esc(getName(r.source))]));
    }
  }
  async function exportRows() {
    if (!current) return; const [start,end] = dates(); if (start>end) return;
    const rows=await query(current.character,start,end);
    const blob=new Blob([JSON.stringify({ character:current.character,start,end,rows },null,2)],{type:'application/json'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`MWI-挂机流水-${new Date().toISOString().slice(0,10)}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function close() { panel?.remove(); panel=null; renderVersion++; }
  function open() {
    if (panel) { close(); return; }
    panel=document.createElement('div'); panel.id='mwi-idle-ledger-panel';
    panel.innerHTML=`<div class="ledger-dialog" role="dialog" aria-label="挂机流水"><header><b>挂机流水</b><button data-act="refresh">刷新</button><button data-act="export">导出 JSON</button><button data-act="close">×</button></header><div class="ledger-toolbar"><select data-role="range"><option value="all">全部流水</option><option value="24">最近24小时</option><option value="1">最近1小时</option><option value="8">最近8小时</option><option value="168">最近7天</option><option value="720">最近30天</option></select></div><div class="ledger-meta"></div><nav><button data-kind="summary">总览</button><button data-kind="actions">挂机明细</button><button data-kind="trades">市场交易</button><button data-kind="wallet">金币流水</button></nav><div class="ledger-body">加载中…</div><footer>安装并刷新后自动记录；切换查看范围不会影响记录。流水保存在本浏览器，不自动删除。</footer></div>`;
    document.body.append(panel); panel.querySelector('[data-role=range]').value=range;
    function tabs(){panel.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('selected', b.dataset.kind===kind));} tabs();
    panel.addEventListener('click',e=>{
      if(e.target===panel){close();return;} const b=e.target.closest('button'); if(!b)return;
      if(b.dataset.kind){kind=b.dataset.kind;tabs();render();return;}
      if(b.dataset.act==='close'){close();return;}
      if(b.dataset.act==='refresh'){refreshMarket().finally(render);return;}
      if(b.dataset.act==='export'){exportRows().catch(e=>{if(panel)panel.querySelector('.ledger-meta').textContent='导出失败：'+e.message;});return;}
    });
    panel.addEventListener('change',e=>{if(e.target.dataset.role==='range'){range=e.target.value;render();}});
    render(); refreshMarket().then(render);
  }
  function mount() {
    if(!document.body || document.getElementById('mwi-idle-ledger-button'))return;
    const style=document.createElement('style');style.textContent=`#mwi-idle-ledger-button{position:fixed;right:0;top:58%;z-index:9998;writing-mode:vertical-rl;padding:9px 4px;background:#232749;color:#8dddc6;border:1px solid #6ab3a3;border-right:0;border-radius:6px 0 0 6px;cursor:pointer;font:13px system-ui}#mwi-idle-ledger-panel{position:fixed;inset:0;z-index:100000;background:#0009;display:grid;place-items:center;color:#e7ebf6;font:13px system-ui}#mwi-idle-ledger-panel .ledger-dialog{width:min(870px,95vw);max-height:88vh;display:flex;flex-direction:column;border:1px solid #46516e;border-radius:10px;background:#1c213b;overflow:hidden;box-shadow:0 14px 50px #0009}#mwi-idle-ledger-panel header,#mwi-idle-ledger-panel nav,#mwi-idle-ledger-panel .ledger-toolbar{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid #333b57;flex-wrap:wrap}#mwi-idle-ledger-panel header b{font-size:17px;flex:1}#mwi-idle-ledger-panel button,#mwi-idle-ledger-panel select,#mwi-idle-ledger-panel input{font:inherit;color:#dae2f5;background:#303959;border:1px solid #536181;border-radius:4px;padding:5px 9px}#mwi-idle-ledger-panel button{cursor:pointer}#mwi-idle-ledger-panel .selected{background:#477e72;color:#fff}#mwi-idle-ledger-panel .ledger-meta,#mwi-idle-ledger-panel footer{font-size:11px;color:#a5afc9;padding:7px 14px}#mwi-idle-ledger-panel .ledger-body{overflow:auto;padding:12px 14px;min-height:150px}#mwi-idle-ledger-panel .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#mwi-idle-ledger-panel .metric{background:#262e49;padding:10px;border-radius:6px;display:grid;gap:6px}#mwi-idle-ledger-panel small,#mwi-idle-ledger-panel .ledger-note{color:#abb9d4}#mwi-idle-ledger-panel strong{font-size:20px}#mwi-idle-ledger-panel .positive{color:#8ee2b9}#mwi-idle-ledger-panel .negative{color:#f2a5a5}#mwi-idle-ledger-panel table{border-collapse:collapse;width:100%;font-size:12px}#mwi-idle-ledger-panel th,#mwi-idle-ledger-panel td{text-align:left;padding:7px;border-bottom:1px solid #323b55}#mwi-idle-ledger-panel th{color:#aebbd5;position:sticky;top:0;background:#242b44}#mwi-idle-ledger-panel summary{cursor:pointer;padding:12px 6px;border-bottom:1px solid #323b55}#mwi-idle-ledger-panel footer{border-top:1px solid #333b57}#mwi-idle-ledger-panel [hidden]{display:none!important}@media(max-width:600px){#mwi-idle-ledger-panel .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
    document.head?.append(style);const b=document.createElement('button');b.id='mwi-idle-ledger-button';b.textContent='挂机流水';b.onclick=open;document.body.append(b);
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel)close();});
  setInterval(()=>{mount();if(panel)render();},15000);
  setInterval(refreshMarket,30*60000); refreshMarket();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
