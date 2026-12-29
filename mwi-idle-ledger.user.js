// ==UserScript==
// @name         [银河奶牛] 挂机流水
// @namespace    mwi-idle-ledger
// @version      0.1.12
// @homepageURL  https://github.com/Sophophobia/MWIMods
// @updateURL    https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-idle-ledger.user.js
// @downloadURL  https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-idle-ledger.user.js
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
  const relevant = new Set(['init_client_data', 'init_character_data', 'action_completed', 'actions_updated', 'battle_updated', 'labyrinth_updated', 'skills_updated', 'items_updated', 'loot_opened', 'market_listings_updated', 'action_type_consumable_slots_updated', 'action_type_drink_slots_updated', 'drink_slots_updated', 'consumable_buffs_updated']);
  let clientData = null, rawClient = null, market = null, marketAt = 0;
  let current = null, activeSocket = null, status = '等待角色数据，请在安装后刷新游戏。';
  let dbPromise, panel, kind = 'actions', range = 'all', renderVersion = 0;
  let customStart = '', customEnd = '';
  let storageFailed = false;
  const pending = new Set();
  const nameCache = new Map();
  const expandedSessions = new Set();
  const spriteAssets=new Map(), actionIcons=new Map();
  let iconDiscoveryStarted=false, iconRefreshTimer=null;
  let gameI18n=null, zhNames={}, translationLoading=false, translationChecked=false;
  const isChinese=value=>typeof value==='string'&&/[一-龥]/.test(value);
  function chineseUI(){
    let lang='';
    try{lang=localStorage.getItem('i18nextLng')||'';}catch{}
    lang=(lang||gameI18n?.resolvedLanguage||gameI18n?.language||document.documentElement?.lang||navigator.language||'en').toLowerCase();
    return lang.startsWith('zh');
  }
  const locale=()=>chineseUI()?'zh-CN':'en-US';
  const englishUI={
  "等待角色数据，请在安装后刷新游戏。": "Waiting for character data. Refresh the game after installation.",
  "未获得完整库存基线，等待重新登录。": "Inventory snapshot unavailable. Waiting for login.",
  "连接已断开，断线期间无法实时记录。": "Disconnected. Activity cannot be recorded while offline.",
  "监听启动失败，请刷新或检查脚本冲突。": "Listener failed. Refresh or check for script conflicts.",
  "安装并刷新后自动记录；切换查看范围不会影响记录。流水保存在本浏览器，不自动删除。经验、迷宫进度和茶水仅记录服务器可确认的数据；旧记录不补算。": "Records automatically after installation and refresh. Filters do not interrupt recording. History stays in this browser. Only observed XP, labyrinth progress and drinks are recorded; missing history cannot be reconstructed.",
  "仅显示本浏览器为当前角色记录的成交，按收到服务器消息的时间排列；不含未成交挂单。估算金额不一定等于实际支付或到账金额。": "Shows fills recorded in this browser for the current character, ordered by message receipt time. Unfilled listings are excluded. Estimated amounts may differ from actual payments or proceeds.",
  "成交额优先使用卖单待领取金币正增量，否则按订单单价估算；买单可能以更优价格成交。挂单未成交、领取和退款不重复算成交。": "Sale proceeds use observed increases in unclaimed coins when available; otherwise amounts are estimated from listing prices. Buy orders may fill at better prices. Unfilled listings, claims and refunds are not counted as fills.",
  "记录金币钱包的实际净变化。可能包括市场预付款、领取、退款、商店及挂机金币；同批变化是线索，不一定证明因果；旧记录没有保留余额及物品明细。": "Tracks actual wallet changes, including listing deposits, claims, refunds, shop purchases and activity coins. Changes in the same message are clues, not proof of cause. Older records may lack balances and item details.",
  "未记录房间进度（旧记录无法补录）。": "No room progress recorded (older history cannot be reconstructed).",
  "尚未获得角色数据，请刷新游戏后重试。": "Character data unavailable. Refresh the game and try again.",
  "查看当前商品、当前强化等级的个人买卖记录": "View your trade history for this item and enhancement level",
  "尚未找到此行动的原生图标": "Native action icon unavailable",
  "开始时间必须早于结束时间。": "Start time must precede end time.",
  "当前查看范围没有挂机流水。": "No activity recorded in this time range.",
  "市场成交与钱包变化不重复计入挂机净值。": "Market fills and wallet changes are not added to activity net value.",
  "部分物品缺价，合计不完整": "Some prices are missing; total is incomplete",
  "市场价格尚未加载": "Market prices not loaded",
  "按当前市场快照估值：": "Valued at current market snapshot: ",
  "按市场快照估算": "Estimated using market snapshot",
  "项缺价，合计不完整": "items without prices; total incomplete",
  "（时间、金额吻合；非因果确认）": " (matching time and amount; cause not confirmed)",
  "标记清理（未观察到进入）": "Marked cleared (entry not observed)",
  "开始观察（此前进度未知）": "Observation started (prior progress unknown)",
  "进行中 · 起点估算": "In progress · estimated start",
  "按已记录消息估算": "Estimated from recorded messages",
  "迷宫状态结束": "Labyrinth state ended",
  "持续记录中": "Recording",
  "写入失败：": "Write failed: ",
  "浏览器存储异常": "Browser storage error",
  "读取失败：": "Read failed: ",
  "导出失败：": "Export failed: ",
  "存储异常": "Storage error",
  "个人成交历史": "Trade History",
  "挂机流水": "Idle Ledger",
  "挂机时间线": "Activity Timeline",
  "市场交易": "Market Trades",
  "金币流水": "Coin Ledger",
  "总览": "Overview",
  "刷新": "Refresh",
  "导出 JSON": "Export JSON",
  "全部流水": "All history",
  "最近24小时": "Last 24 hours",
  "最近1小时": "Last hour",
  "最近8小时": "Last 8 hours",
  "最近7天": "Last 7 days",
  "最近30天": "Last 30 days",
  "次数为服务器确认的累计计数增量；*为仅有完成事件数的记录，+?为部分次数未确认。": "Counts are server-confirmed counter deltas; * indicates event-only records and +? indicates partially unconfirmed counts.",
  "自定义时间范围": "Custom range",
  "开始时间": "Start",
  "结束时间": "End",
  "请选择有效的起止时间。": "Choose valid start and end times.",
  "已记录行动完成事件数（可能不含额外完成次数）": "Recorded action completion events (may exclude additional completions)",
  "暂无行动完成次数记录": "No recorded action completion events",
  "服务器确认的行动次数": "Server-confirmed action count",
  "未确认次数的完成事件": "Completion events without confirmed counts",
  "读取记录中…": "Loading history…",
  "加载中…": "Loading…",
  "买入记录": "Buy History",
  "卖出记录": "Sell History",
  "暂无此商品的买入记录。": "No buy history for this item.",
  "暂无此商品的卖出记录。": "No sell history for this item.",
  "上次买入订单单价": "Last buy order price",
  "上次卖出订单单价": "Last sell order price",
  "平均到账单价": "Avg. proceeds per unit",
  "平均购买单价": "Avg. purchase price",
  "累计买入数量": "Total bought",
  "累计卖出数量": "Total sold",
  "总到账": "Total proceeds",
  "总支出": "Total spent",
  "挂机产值（估算）": "Activity value (est.)",
  "挂机消耗（估算）": "Activity costs (est.)",
  "挂机净值（估算）": "Activity net (est.)",
  "市场买入（成交估算）": "Market buys (est.)",
  "市场卖出（含估算）": "Market sales (incl. est.)",
  "钱包金币变化": "Wallet change",
  "获得经验": "XP gained",
  "迷宫探索明细": "Labyrinth details",
  "楼层 / 房间": "Floor / Room",
  "探索迷宫": "Explore Labyrinth",
  "生活技能": "Skilling",
  "下层入口": "Descend",
  "未知层": "Unknown floor",
  "进入该层": "Entered floor",
  "已清理": "Cleared",
  "进入 ×": "Entries ×",
  "失败 ×": "Failures ×",
  "推荐 Lv.": "Recommended Lv.",
  "宝藏": "Treasure",
  "起点": "Start",
  "房间": "Room",
  "迷宫": "Labyrinth",
  "战斗": "Combat",
  "收获": "Gains",
  "消耗 / 支出": "Costs / Spending",
  "支出金额": "Amount spent",
  "到账金额": "Proceeds",
  "支出": "Costs",
  "净值": "Net",
  "经验": "XP",
  "技能": "Skill",
  "物品": "Item",
  "获得": "Gained",
  "消耗估算": "Est. cost",
  "产值估算": "Est. value",
  "消耗": "Used",
  "缺价": "No price",
  "无记录": "No records",
  "饮品 ×": "Drinks ×",
  "进行中": "In progress",
  "已结束": "Ended",
  "同批变化 / 线索": "Related changes / clues",
  "金币变化": "Coin change",
  "变动后余额": "Balance after",
  "市场买入（匹配）": "Market buy (matched)",
  "来源未确认": "Unconfirmed source",
  "未记录其他变化": "No related changes recorded",
  "匹配买入：": "Matched buy: ",
  "待领取金币减少 ": " · Unclaimed coins decreased ",
  "成交增加 ": "Filled +",
  "新观察到的": "newly observed ",
  "同批": "Same-message ",
  "卖单": "Sell listing",
  "买单": "Buy listing",
  "订单": "Order",
  "待领取金币增量": "Increase in unclaimed coins",
  "成交数量": "Quantity",
  "订单单价": "Order price",
  "收到时间": "Received at",
  "金额": "Amount",
  "依据": "Basis",
  "类型": "Type",
  "买入": "Buy",
  "卖出": "Sell",
  "（含估算）": " (incl. est.)",
  "（估算）": " (est.)",
  "估算": "Estimated",
  "时间": "Time",
  "内容": "Activity",
  "结果": "Result",
  "来源": "Source",
  "库存变化": "Inventory change",
  "市场订单更新": "Market listing update",
  "行动完成": "Action completed",
  "开箱": "Loot opened",
  "饮品消耗": "Drink consumption",
  "行动队列更新": "Action queue update",
  "消耗品加成更新": "Consumable buff update",
  "消耗品栏更新": "Consumable slot update",
  "饮品栏更新": "Drink slot update",
  "未归属经验": "Unattributed XP",
  "部分经验按迷宫进行时间归属，服务器未明确标明具体来源。": "Some XP is attributed by the labyrinth session time; the server did not explicitly identify its source.",
  "总经验（未提供技能明细）": "Total XP (no skill breakdown)",
  "未识别行动": "Unknown activity",
  "冰霜巫师":"Ice Sorcerer",
  "绛红奶牛":"Crimson Cow",
  "神圣奶酪":"Holy Cheese",
  "奶牛":"Cow",
  "切换行动": "Action switched",
  "行动结束": "Action ended",
  "重新连接": "Reconnected",
  "断线": "Disconnected",
  " 条记录": " records",
  " 至 ": " to ",
  "；": "; ",
  "。": ". "
};
  const uiPattern=new RegExp(Object.keys(englishUI).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,ch=>'\\'+ch)).join('|'),'g');
  const ui=value=>chineseUI()?String(value):String(value).replace(uiPattern,k=>englishUI[k]);
  const knownNames={
    'Milking':'挤奶','Foraging':'采摘','Woodcutting':'伐木','Cheesesmithing':'奶酪锻造','Crafting':'制作','Tailoring':'缝纫','Cooking':'烹饪','Brewing':'冲泡','Alchemy':'炼金','Enhancing':'强化','Stamina':'耐力','Intelligence':'智力','Attack':'攻击','Defense':'防御','Melee':'近战','Ranged':'远程','Magic':'魔法','Explore':'探索迷宫',
    'Ice Sorcerer':'冰霜巫师','Cow':'奶牛','Crimson Cow':'绛红奶牛','Holy Cheese':'神圣奶酪',
    'items_updated':'库存变化','market_listings_updated':'市场订单更新','action_completed':'行动完成',
    'loot_opened':'开箱','battle_updated':'战斗','drink_consumption':'饮品消耗',
    'actions_updated':'行动队列更新','consumable_buffs_updated':'消耗品加成更新',
    'action_type_consumable_slots_updated':'消耗品栏更新','action_type_drink_slots_updated':'饮品栏更新',
    'drink_slots_updated':'饮品栏更新'
  };

  // currentCount is cumulative for one character action id, not the quantity of this completion.
  function actionCounterValue(a){
    const v=num(a?.currentCount);
    return Number.isSafeInteger(v)&&v>=0?v:null;
  }
  class ActionCounters {
    constructor(actions){
      this.byId=new Map();
      for(const a of actions||[])this.observeQueue(a);
    }
    remember(id,entry){
      this.byId.delete(id);this.byId.set(id,entry);
      if(this.byId.size>512)this.byId.delete(this.byId.keys().next().value);
    }
    observeQueue(a){
      if(a?.id==null||!a.actionHrid)return;
      const id=String(a.id),old=this.byId.get(id),count=actionCounterValue(a);
      // Snapshot/queue messages establish a baseline only. Existing progress is advanced
      // exclusively by completion messages, so an earlier queue update cannot eat a completion.
      if(!old||old.action!==a.actionHrid||(old.done&&a.isDone===false&&count===0)){
        this.remember(id,{action:a.actionHrid,count,done:a.isDone===true});
      }
    }
    complete(a,fallbackId){
      if(a?.id==null||!a.actionHrid){
        // Without a reliable action identity, avoid crediting its later cumulative delta twice.
        if(fallbackId!=null){
          const id=String(fallbackId),old=this.byId.get(id);
          if(old)this.remember(id,{...old,count:null});
        }
        return null;
      }
      const id=String(a.id),old=this.byId.get(id),count=actionCounterValue(a);
      const before=old?.action===a.actionHrid?old.count:null;
      const delta=before!=null&&count!=null&&count>=before?count-before:null;
      this.remember(id,{action:a.actionHrid,count,done:a.isDone===true||Boolean(old?.done&&old.action===a.actionHrid)});
      return delta;
    }
  }

  // 使用服务器发来的最终数量，而不是把最终数量误当作本次获得数量。
  class LedgerState {
    constructor(msg) {
      this.character = String(msg.character?.id ?? msg.characterId ?? '');
      this.inventory = new Map();
      this.orders = new Map();
      this.queue = new Map((msg.characterActions || []).filter(a => a?.id != null && !a.isDone).map(a=>[String(a.id),a]));
      this.actionCounters = new ActionCounters([...this.queue.values()]);
      this.run = null;
      this.recentRuns = new Map();
      this.labyrinth = labyrinthSnapshot(msg.labyrinth);
      this.xp = new Map((msg.characterSkills||[]).filter(x=>x?.skillHrid&&num(x.experience)!=null).map(x=>[x.skillHrid,num(x.experience)]));
      this.drinkSlots = msg.actionTypeDrinkSlotsMap || {};
      this.drinkSlotsAt = Date.now();
      this.drinkPending = [];
      this.drinkSignals = [];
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
        if (after !== before) {const first=out.get(key)?.before??before;out.set(key,{key,q:after-first,before:first,after});}
      }
      return [...out.values()].filter(c=>c.q!==0);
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
  function loadTranslationAssets() {
    if(translationLoading||translationChecked||gameI18n)return;
    const sources=[...(document.scripts||[])].map(x=>x.src).filter(u=>u&&u.startsWith(location.origin+'/')&&u.split('?')[0].endsWith('.js'));
    if(!sources.length)return;
    const signature=sources.join('|');
    try {
      const cached=JSON.parse(localStorage.getItem('mwi_idle_ledger_zh_names_v1')||'null');
      if(cached?.signature===signature&&cached.map){Object.assign(zhNames,cached.map);translationChecked=true;return;}
    }catch{}
    translationLoading=true;
    (async()=>{
      const map={};
      for(const url of sources)try {
        const r=await fetch(url);if(!r.ok)continue;
        const src=await r.text(),re=/"(\/(?:items|actions|monsters|combat_monsters|action_types|skills)\/[a-z0-9_\/]+)"\s*:\s*"((?:[^"\\]|\\.){1,180}?)"/g;let m;
        while((m=re.exec(src))) {
          let v;try{v=JSON.parse('"'+m[2]+'"');}catch{continue;}
          if(isChinese(v)&&(!map[m[1]]||v.length<map[m[1]].length))map[m[1]]=v;
        }
      }catch{}
      Object.assign(zhNames,map);translationChecked=true;translationLoading=false;
      if(Object.keys(map).length)try{localStorage.setItem('mwi_idle_ledger_zh_names_v1',JSON.stringify({signature,map}));}catch{}
      if(panel)render();
    })();
  }
  function prepareTranslations() {
    try {
      const saved=JSON.parse(localStorage.getItem('mwi_action_estimate_zh_names_v2')||'null');
      if(saved?.map)zhNames={...saved.map,...zhNames};
    }catch{}
    if(gameI18n)return;
    try {
      const el=document.querySelector('[class^="GamePage"]')||document.getElementById('root');
      const root=document.getElementById('root'), stack=[];
      const k=el&&Object.getOwnPropertyNames(el).find(x=>x.startsWith('__reactFiber$')||x.startsWith('__reactContainer$'));
      if(k)for(let f=el[k];f;f=f.return)stack.push(f);
      const rootFiber=root?._reactRootContainer?.current||root?._reactRootContainer?._internalRoot?.current;
      if(rootFiber)stack.push(rootFiber);
      const visited=new Set();
      for(let n=0;stack.length&&n<5000;n++) {
        const f=stack.pop();if(!f||visited.has(f))continue;visited.add(f);
        const options=[f.memoizedProps?.i18n,f.memoizedProps?.value?.i18n,f.stateNode?.props?.i18n];
        gameI18n=options.find(x=>typeof x?.t==='function')||null;if(gameI18n)return;
        if(f.child)stack.push(f.child);if(f.sibling)stack.push(f.sibling);
      }
    }catch{}
    loadTranslationAssets();
  }
  function translationFor(id) {
    const tail=id.split('/').pop();
    let keys=[];
    if(id.startsWith('/items/'))keys=[['itemNames',id]];
    else if(id.startsWith('/monsters/')||id.startsWith('/combat_monsters/'))keys=[['monsterNames',id]];
    else if(id.startsWith('/skills/'))keys=[['skillNames',id]];
    else if(id.startsWith('/actions/'))keys=[['actionNames',id],['monsterNames','/monsters/'+tail],['monsterNames','/combat_monsters/'+tail],['itemNames','/items/'+tail]];
    for(const [ns,key] of keys) {
      if(gameI18n)for(const lng of [undefined,'zh','zh-CN']) {
        try{const value=gameI18n.t(ns+'.'+key,lng?{lng}:{});if(isChinese(value))return value;}catch{}
      }
      if(isChinese(zhNames[key]))return zhNames[key];
    }
    return null;
  }
  function getName(h) {
    const [id, enhancement] = splitKey(h);
    const original=clientData?.itemDetailMap?.[id]?.name||clientData?.actionDetailMap?.[id]?.name||clientData?.combatMonsterDetailMap?.[id]?.name||clientData?.skillDetailMap?.[id]?.name;
    const tail=id.split('/').pop()?.replace(/_/g,' ');
    const normalized=tail?.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
    let name;
    if(chineseUI())name=translationFor(id)||nameCache.get(id)||knownNames[original]||knownNames[id]||knownNames[normalized]||original||tail;
    else if(id.startsWith('/')) {
      const ns=id.startsWith('/items/')?'itemNames':id.startsWith('/skills/')?'skillNames':id.startsWith('/actions/')?'actionNames':'monsterNames';
      let translated;
      try{const k=ns+'.'+id,v=gameI18n?.t(k,{lng:'en'});if(v&&v!==k&&!isChinese(v))translated=v;}catch{}
      name=translated||(!isChinese(original)&&original)||normalized;
      if(id==='/actions/labyrinth/explore')name='Explore Labyrinth';
    } else name=isChinese(id)?ui(id):id.includes('_')?ui(knownNames[id]||id):id;
    return (name||h)+(Number(enhancement)?' +'+enhancement:'');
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

  function scheduleIconRefresh() {
    if(!panel||iconRefreshTimer!=null)return;
    iconRefreshTimer=setTimeout(()=>{iconRefreshTimer=null;if(panel)render();},200);
  }
  function rememberSprite(href,readFile=true) {
    if(!href)return null;
    let u;try{u=new URL(href,location.origin);}catch{return null;}
    if(u.origin!==location.origin)return null;
    const match=u.pathname.match(/\/([a-z_]+)_sprite(?:[.-][a-z0-9_-]+)?\.svg$/i);
    if(!match)return null;
    const fragment=u.hash.slice(1);u.hash='';
    const path=u.pathname+u.search,type=match[1].toLowerCase();
    if(!['actions','items','monsters','combat_monsters','skills','misc'].includes(type))return null;
    let info=spriteAssets.get(path);
    if(!info){info={type,ids:new Set(),loading:false,checked:false};spriteAssets.set(path,info);}
    if(fragment)info.ids.add(fragment);
    if(readFile&&!info.loading&&!info.checked) {
      info.loading=true;
      (async()=>{
        try {
          const r=await fetch(path);
          if(r.ok) {
            const xml=new DOMParser().parseFromString(await r.text(),'image/svg+xml');
            for(const el of xml.querySelectorAll('[id]'))info.ids.add(el.getAttribute('id'));
          }
        }catch{}finally{info.loading=false;info.checked=true;scheduleIconRefresh();}
      })();
    }
    return fragment?path+'#'+fragment:null;
  }
  function prepareIcons() {
    if(!document.body)return;
    for(const use of document.querySelectorAll('use')){
      if(use.closest('#mwi-idle-ledger-panel'))continue;
      rememberSprite(use.getAttribute('href')||use.getAttribute('xlink:href'));
    }
    for(const tile of document.querySelectorAll('[class*="SkillAction_skillAction"]')){
      const use=tile.querySelector('use');
      const href=rememberSprite(use?.getAttribute('href')||use?.getAttribute('xlink:href'));
      if(!href)continue;
      const id=href.split('#').pop();
      const matches=Object.keys(clientData?.actionDetailMap||{}).filter(h=>h.endsWith('/'+id));
      if(matches.length===1)actionIcons.set(matches[0],href);
    }
    try{for(const entry of performance.getEntriesByType('resource'))rememberSprite(entry.name);}catch{}
    if(iconDiscoveryStarted)return;
    const scripts=[...(document.scripts||[])].map(x=>x.src).filter(src=>src&&src.startsWith(location.origin+'/')&&src.split('?')[0].endsWith('.js'));
    if(!scripts.length)return;
    iconDiscoveryStarted=true;
    // 尚未访问历史行动的页面也能找到原生图标：从游戏自己的静态资源声明读取 sprite 路径。
    (async()=>{
      for(const url of scripts)try {
        const r=await fetch(url);if(!r.ok)continue;
        const src=await r.text(),re=/(?:\/static\/media\/)?(?:actions|items|monsters|combat_monsters|skills|misc)_sprite(?:[.-][a-z0-9_-]+)?\.svg/gi;
        for(const match of new Set(src.match(re)||[]))rememberSprite(match.startsWith('/')?match:'/static/media/'+match);
      }catch{}
    })();
  }
  function spriteMatch(types,ids) {
    for(const type of types)for(const id of ids)for(const [path,info] of spriteAssets)
      if(info.type===type&&info.ids.has(id))return path+'#'+id;
    return null;
  }
  function actionIconHref(action) {
    if(actionIcons.has(action))return actionIcons.get(action);
    const detail=clientData?.actionDetailMap?.[action];
    const type=(detail?.type||'').split('/').pop()||(action.startsWith('/actions/')?action.split('/')[2]:'');
    const id=action.split('/').pop();
    const possible=[id,detail?.iconHrid?.split('/').pop()].filter(Boolean);
    const outputs=[...(detail?.outputItems||[]),...(detail?.dropTable||[])].map(o=>o.itemHrid?.split('/').pop()).filter(Boolean);
    const preferred=type==='combat'||type==='labyrinth'?['monsters','combat_monsters','actions']:['actions','items','monsters','combat_monsters'];
    return spriteMatch(preferred,possible)||spriteMatch(['items'],outputs)||spriteMatch(['skills'],[type])||null;
  }
  function actionIcon(action) {
    const href=actionIconHref(action);
    return href?'<svg class="session-icon" aria-hidden="true" focusable="false"><use href="'+esc(href)+'"></use></svg>':'<span class="session-icon session-icon-fallback" title="尚未找到此行动的原生图标" aria-hidden="true">◇</span>';
  }
  function frontAction(state) {
    return [...state.queue.values()].sort((a,b)=>
      Number(Boolean(b.partyID))-Number(Boolean(a.partyID)) ||
      (num(a.ordinal)||0)-(num(b.ordinal)||0))[0] || null;
  }
  function endRun(state, time, reason) {
    const run = state?.run;
    if (!run) return;
    persist({ character:state.character, time, type:'action_boundary', boundary:'end', action:run.action, runId:run.runId, actionId:run.actionId, reason });
    state.recentRuns.set(run.actionId,{...run,ended:time});
    if (state.recentRuns.size>20) state.recentRuns.delete(state.recentRuns.keys().next().value);
    state.run=null;
  }
  function startRun(state, action, time) {
    if (!action?.actionHrid) return null;
    const actionId=String(action.id ?? action.actionHrid);
    if (state.run?.actionId===actionId && state.run.action===action.actionHrid) return state.run;
    endRun(state,time,'切换行动');
    const run={action:action.actionHrid,actionId,runId:state.character+':'+time+':'+actionId+':'+Math.random().toString(36).slice(2,8)};
    state.run=run;
    persist({character:state.character,time,type:'action_boundary',boundary:'start',...run});
    return run;
  }
  function syncQueue(state,time) {
    const action=frontAction(state);
    if (action) startRun(state,action,time); else endRun(state,time,'行动结束');
  }
  function updateQueue(state, updates, time) {
    if (!Array.isArray(updates)) return;
    for (const a of updates) {
      if (a?.id==null) continue;
      const key=String(a.id);
      // A previously unseen already-finished row is not a safe starting baseline.
      if(a.isDone!==true)state.actionCounters.observeQueue({...state.queue.get(key),...a});
      if (a.isDone===true) state.queue.delete(key);
      else if (a.isDone===false) state.queue.set(key,{...state.queue.get(key),...a});
    }
    syncQueue(state,time);
  }
  function runForCompletion(state, action, time) {
    if (!action?.actionHrid) return state.run;
    const id=String(action.id ?? action.actionHrid);
    if (state.run?.actionId===id && state.run.action===action.actionHrid) return state.run;
    const recent=state.recentRuns.get(id);
    if (recent && recent.action===action.actionHrid && time-recent.ended<10000) return recent;
    if (!state.run || !state.queue.has(state.run.actionId)) return startRun(state,action,time);
    return null; // 延迟/并行消息不能把其他正在进行的行动错误结束。
  }
  const DRINK_WINDOW=20000;
  const DRINK_EVENTS=new Set(['action_type_consumable_slots_updated','action_type_drink_slots_updated','drink_slots_updated','consumable_buffs_updated']);
  function runType(run) {
    if(!run?.action)return null;
    return clientData?.actionDetailMap?.[run.action]?.type ||
      (run.action.startsWith('/actions/') ? '/action_types/'+run.action.split('/')[2] : null);
  }
  function assignedDrinks(state, run=state.run) {
    return new Set((state.drinkSlots[runType(run)]||[]).filter(s=>s?.itemHrid).map(s=>s.itemHrid+'::0'));
  }
  function expireDrinks(state,time) {
    state.drinkPending=state.drinkPending.filter(p=>time-p.time<=DRINK_WINDOW);
    state.drinkSignals=state.drinkSignals.filter(p=>time-p.time<=DRINK_WINDOW);
  }
  function recordDrink(state,p) {
    if(!p.run)return;
    persist({character:state.character,time:p.time,type:'action',action:p.run.action,actionId:p.run.actionId,runId:p.run.runId,
      changes:[{...p.change,drink:true}],source:'drink_consumption'});
  }
  function matchDrinks(state,time) {
    expireDrinks(state,time);
    for(let i=0;i<state.drinkPending.length;) {
      const p=state.drinkPending[i];
      const j=state.drinkSignals.findIndex(s=>s.key===p.change.key&&s.runId===p.run.runId&&Math.abs(s.time-p.time)<=DRINK_WINDOW);
      if(j<0){i++;continue;}
      state.drinkSignals.splice(j,1);state.drinkPending.splice(i,1);recordDrink(state,p);
    }
  }
  function updateDrinkSlots(state,next,time) {
    if(!next||typeof next!=='object')return;
    const type=runType(state.run);
    if(type) {
      const old=state.drinkSlots[type]||[], fresh=next[type]||[];
      for(const slot of fresh) {
        if(!slot?.itemHrid||slot.isActive!==true)continue;
        const prev=old.find(x=>x?.itemHrid===slot.itemHrid), duration=num(slot.duration);
        const before=num(prev?.duration);
        // Duration 是服务器报告的剩余纳秒数。只有激活或计时器确实重新充满才作为消耗线索。
        const expected=before==null?null:Math.max(0,before-(time-state.drinkSlotsAt)*1e6);
        const refreshed=prev?.isActive!==true || (duration!=null&&expected!=null&&duration-expected>3e9);
        if(refreshed)state.drinkSignals.push({key:slot.itemHrid+'::0',runId:state.run.runId,time});
      }
    }
    state.drinkSlots=next;state.drinkSlotsAt=time;
    matchDrinks(state,time);
  }
  function trackSeparateDrinks(state,msg,changes,time) {
    if(!state.run)return;
    const assigned=assignedDrinks(state);
    expireDrinks(state,time);
    // 市场成交/挂单的物品变化不能算作茶水；市场消息可以作废尚待确认的扣减。
    if(msg.type==='market_listings_updated') {
      const keys=new Set((msg.endMarketListings||[]).filter(x=>x?.itemHrid).map(itemKey));
      state.drinkPending=state.drinkPending.filter(p=>!keys.has(p.change.key));
      return;
    }
    const negatives=changes.filter(c=>c.q<0&&assigned.has(c.key));
    if(DRINK_EVENTS.has(msg.type)) {
      for(const c of negatives) {
        recordDrink(state,{run:state.run,time,change:c});
        state.drinkSignals=state.drinkSignals.filter(x=>!(x.key===c.key&&x.runId===state.run.runId));
      }
    } else if(msg.type==='items_updated'&&changes.length&&changes.every(c=>c.q===-1&&assigned.has(c.key))) {
      // 单独的库存更新须与该饮品的激活/续杯事件吻合才归入挂机，避免误算卖出。
      for(const c of negatives)state.drinkPending.push({run:state.run,time,change:c});
    }
    matchDrinks(state,time);
  }
  const LAB_ACTION='/actions/labyrinth/explore';
  function isLabAction(h){return typeof h==='string'&&h.startsWith('/actions/labyrinth/');}
  function labyrinthSnapshot(lab) {
    if(!lab||!Array.isArray(lab.roomData))return null;
    return {floor:num(lab.currentFloor),active:lab.roomData.some(row=>Array.isArray(row)&&row.some(Boolean)),
      rooms:lab.roomData.map(row=>Array.isArray(row)?row.map(r=>r?{
        roomType:r.roomType||null,skillHrid:r.skillHrid||null,monsterHrid:r.monsterHrid||null,
        recommendedLevel:num(r.recommendedLevel),entryCount:num(r.entryCount),failCount:num(r.failCount),isCleared:typeof r.isCleared==='boolean'?r.isCleared:null
      }:null):[])};
  }
  function labEvents(before,after) {
    if(!after)return [];
    const out=[];
    if(!before) {
      if(after.active&&after.floor!=null)out.push({kind:'observed',floor:after.floor});
      return out;
    }
    if(before.active&&!after.active){out.push({kind:'exit',floor:before.floor});return out;}
    if(!after.active)return out;
    if(!before.active||(before.floor!=null&&after.floor!=null&&before.floor!==after.floor)){
      if(after.floor!=null)out.push({kind:'floor',floor:after.floor});
      return out;
    }
    for(let y=0;y<after.rooms.length;y++)for(let x=0;x<after.rooms[y].length;x++){
      const next=after.rooms[y][x],old=before.rooms[y]?.[x];if(!next||!old)continue;
      const meta={floor:after.floor??before.floor,x,y,roomType:next.roomType||old.roomType,
        skillHrid:next.skillHrid||old.skillHrid,monsterHrid:next.monsterHrid||old.monsterHrid,
        level:next.recommendedLevel??old.recommendedLevel};
      const entered=old.entryCount!=null&&next.entryCount!=null?Math.max(0,next.entryCount-old.entryCount):0;
      const failed=old.failCount!=null&&next.failCount!=null?Math.max(0,next.failCount-old.failCount):0;
      const cleared=old.isCleared===false&&next.isCleared===true;
      if(entered||failed||cleared)out.push({kind:'room',...meta,entered,failed,cleared,
        confirmedEntry:(old.entryCount??0)>0||(next.entryCount??0)>0});
    }
    return out;
  }
  function trackLabyrinth(state,lab,time) {
    const after=labyrinthSnapshot(lab);if(!after)return;
    const previous=state.labyrinth,events=labEvents(previous,after);
    if(previous?.active&&after.active&&previous.floor===after.floor) {
      for(let y=0;y<after.rooms.length;y++)for(let x=0;x<after.rooms[y].length;x++){
        const next=after.rooms[y][x],old=previous.rooms[y]?.[x];
        if(next&&old)for(const k of Object.keys(next))if(next[k]==null)next[k]=old[k];
      }
    }
    state.labyrinth=after;
    const run=isLabAction(state.run?.action)?state.run:null;
    for(const event of events)persist({character:state.character,time,type:'labyrinth_event',
      action:run?.action||LAB_ACTION,runId:run?.runId||null,event});
  }
  function xpDelta(state,skills){
    const result=[];
    if(!Array.isArray(skills))return result;
    for(const x of skills){
      const key=x?.skillHrid,after=num(x?.experience);
      if(!key||after==null)continue;
      const before=state.xp.get(key);state.xp.set(key,after);
      if(before!=null&&after>before)result.push({key,q:after-before});
    }
    return result;
  }
  function ingest(msg, socket) {
    if (!msg || (!relevant.has(msg.type) && !Array.isArray(msg.endCharacterItems) && !Array.isArray(msg.endCharacterSkills))) return;
    if (msg.type === 'init_client_data') { setData(msg); return; }
    if (msg.type === 'init_character_data') {
      const state = new LedgerState(msg);
      if (!state.character || !state.inventoryReady) { status = '未获得完整库存基线，等待重新登录。'; return; }
      if (current?.run) endRun(current,Date.now(),'重新连接');
      current = state; activeSocket = socket;
      if (!pref(state.character, 'first')) savePref(state.character, 'first', Date.now());
      syncQueue(state,Date.now());
      status = '持续记录中'; refreshData(); return;
    }
    if (!current || socket !== activeSocket) return;
    const base = { character: current.character, time: Date.now() };
    const xp=xpDelta(current,msg.endCharacterSkills);
    if(msg.type==='labyrinth_updated'&&msg.labyrinth)trackLabyrinth(current,msg.labyrinth,base.time);
    if (msg.type==='actions_updated') { updateQueue(current,msg.endCharacterActions,base.time); }
    const changes = current.changes(msg.endCharacterItems);
    if(msg.actionTypeDrinkSlotsMap)updateDrinkSlots(current,msg.actionTypeDrinkSlotsMap,base.time);
    const orderDetails=[];
    if(msg.type==='market_listings_updated'){
      for(const o of msg.endMarketListings||[]){
        const prev=current.orders.get(String(o.id)),next={...prev,...o};
        if(next.itemHrid)orderDetails.push({key:itemKey(next),sell:next.isSell,quantity:num(next.quantity),filled:num(next.filledQuantity),previousFilled:num(prev?.filledQuantity),price:num(next.price),isNew:!prev,unclaimed:num(next.unclaimedCoinCount),previousUnclaimed:num(prev?.unclaimedCoinCount)});
      }
      for(const fill of current.fills(msg.endMarketListings))persist({...base,type:'trade',...fill});
    }
    if (msg.type === 'action_completed' || ((changes.length||xp.length) && (msg.type === 'battle_updated' || msg.type === 'loot_opened' || msg.type==='labyrinth_updated'||msg.type==='labyrinth_room_progress'))) {
      const completed=msg.endCharacterAction;
      const run=msg.type==='action_completed' ? runForCompletion(current,completed,base.time)
        : ['battle_updated','labyrinth_updated','labyrinth_room_progress'].includes(msg.type) && /\/actions\/(combat|labyrinth)\//.test(current.run?.action||'') ? current.run : null;
      const action=completed?.actionHrid || msg.actionHrid || run?.action || (msg.type==='battle_updated'?'战斗':msg.type==='loot_opened'?'开箱':'未识别行动');
      // 行动完成事件里的饮品扣减已经包含在库存增量中，不再额外记一笔。
      if(run) {
        const assigned=assignedDrinks(current,run);
        for(const c of changes) if(c.q<0&&assigned.has(c.key)) {
          current.drinkSignals=current.drinkSignals.filter(x=>!(x.key===c.key&&x.runId===run.runId));
        }
      }
      const actionCount=msg.type==='action_completed'?current.actionCounters.complete(completed,run?.actionId??current.run?.actionId):null;
      if(changes.length||xp.length||msg.type==='action_completed')persist({ ...base, type:'action', action, actionId:completed?.id ?? run?.actionId ?? null, runId:run?.runId ?? null, changes, xp, source:msg.type, ...(msg.type==='action_completed'?{completionEvents:1,actionCount}:{}) });
      if (msg.type==='action_completed' && completed?.isDone===true && completed.id!=null) {
        const id=String(completed.id);
        current.queue.delete(id);
        if (current.run?.actionId===id) { endRun(current,base.time,'行动完成'); syncQueue(current,base.time); }
      }
    } else {
      if(xp.length){
        // A standalone skill update can arrive during a labyrinth room, separately from item and combat updates.
        // Attribute only with a matching active maze, and preserve the tentative provenance.
        const maze=isLabAction(current.run?.action)?current.run:null;
        const explicit=maze&&(msg.actionHrid===maze.action||(!msg.actionHrid&&/^labyrinth_/.test(msg.type)));
        const inferred=maze&&!explicit&&/^(character_)?skills?_updated$/.test(msg.type)&&!msg.actionHrid;
        const owner=explicit||inferred?maze:null;
        persist({...base,type:'action',action:owner?.action||'未归属经验',actionId:owner?.actionId??null,runId:owner?.runId??null,changes:[],xp,source:msg.type,...(inferred?{xpAttribution:'labyrinth_time'}:{})});
      }
      // 金币钱包变化与市场成交是两个视角：不与成交额相加，避免重复统计挂单、领取、退款。
      trackSeparateDrinks(current,msg,changes,base.time);
      const coin = changes.find(c => c.key === COIN + '::0');
      if (coin) persist({ ...base, type:'wallet',delta:coin.q,before:coin.before,after:coin.after,source:msg.type,changes:changes.filter(c=>c.key!==COIN+'::0'),orderDetails });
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
        ws.addEventListener('close', () => { if (ws === activeSocket) { endRun(current,Date.now(),'断线'); activeSocket = null; status = '连接已断开，断线期间无法实时记录。'; } });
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
  function buildTimeline(rows, liveRunId, until) {
    const groups=[], byRun=new Map(), orphanXp=[]; let lastLegacy=null;
    const newGroup=(r,key)=>({key,action:r.action,start:r.time,end:r.time,hasStart:false,hasEnd:false,live:false,count:0,completionEvents:0,confirmedEvents:0,confirmedCount:0,unknownCountEvents:0,inferredXp:false,items:new Map(),xp:new Map(),labyrinth:[]});
    const ordered=rows.slice().sort((a,b)=>a.time-b.time||(a.id||0)-(b.id||0));
    // Re-evaluate legacy orphan XP only within a uniquely observed labyrinth interval.
    for (const r of ordered) {
      if (r.type!=='action' && r.type!=='action_boundary') continue;
      if(r.type==='action'&&r.action==='未归属经验'&&!r.runId&&r.xp?.length&&!r.changes?.length){
        orphanXp.push(r);continue;
      }
      let g;
      if (r.runId) {
        lastLegacy=null;
        g=byRun.get(r.runId);
        if (!g) { g=newGroup(r,r.runId); byRun.set(r.runId,g); groups.push(g); }
      } else {
        // 兼容旧版本仅记录行动名称的历史数据；按连续行动、编号及长间隔拆分。
        const id=r.actionId==null?'':String(r.actionId);
        if (!lastLegacy || lastLegacy.action!==r.action || lastLegacy.actionId!==id || r.time-lastLegacy.end>30*60000) {
          lastLegacy=newGroup(r,'legacy:'+r.time+':'+groups.length);lastLegacy.actionId=id;groups.push(lastLegacy);
        }
        g=lastLegacy;
      }
      g.start=Math.min(g.start,r.time);g.end=Math.max(g.end,r.time);
      if (r.type==='action_boundary') {
        if(r.boundary==='start')g.hasStart=true;
        if(r.boundary==='end')g.hasEnd=true;
        continue;
      }
      g.count++;
      if(r.xpAttribution==='labyrinth_time')g.inferredXp=true;
      // Old rows have no counter delta; never substitute one event for one actual action.
      if(r.source==='action_completed'){
        g.completionEvents+=1;
        if(Number.isSafeInteger(r.actionCount)&&r.actionCount>=0){
          g.confirmedCount+=r.actionCount;g.confirmedEvents+=1;
        }else g.unknownCountEvents+=1;
      }
      for(const x of r.xp||[])g.xp.set(x.key,(g.xp.get(x.key)||0)+x.q);
      for (const c of r.changes||[]) {
        const v=g.items.get(c.key)||{gain:0,used:0};
        if(c.q>0)v.gain+=c.q;else {v.used-=c.q;if(c.drink)v.drink=(v.drink||0)-c.q;}
        g.items.set(c.key,v);
      }
    }
    for(const g of groups) if(g.key===liveRunId&&!g.hasEnd){g.live=true;g.end=Math.max(g.end,until);}
    for(const r of rows.filter(r=>r.type==='labyrinth_event')){
      let g=r.runId?byRun.get(r.runId):null;
      if(!g){
        const eligible=groups.filter(g=>isLabAction(g.action)&&r.time>=g.start-5000&&r.time<=g.end+5000);
        if(eligible.length===1)g=eligible[0];
      }
      if(!g){g=newGroup(r,'lab:'+r.time+':'+groups.length);groups.push(g);}
      g.labyrinth.push({...r.event,time:r.time});g.start=Math.min(g.start,r.time);g.end=Math.max(g.end,r.time);
    }
    // Do not assign orphan XP merely because there is a maze nearby. Require a unique overlapping run,
    // a recorded start, and a recorded end or live status; do not alter the stored history.
    for(const r of orphanXp){
      const candidates=groups.filter(g=>g.action!=='未归属经验'&&(g.key===liveRunId||g.hasStart||g.hasEnd||g.count))
        .filter(g=>r.time>=g.start&&r.time<=g.end);
      const maze=candidates.length===1&&isLabAction(candidates[0].action)&&candidates[0].hasStart&&(candidates[0].hasEnd||candidates[0].live)?candidates[0]:null;
      // Newer unknown sources stay unattributed unless they are standalone skill updates.
      const owner=(!r.source||/^(character_)?skills?_updated$/.test(r.source))?maze:null;
      if(owner){
        owner.inferredXp=true;
        for(const x of r.xp)owner.xp.set(x.key,(owner.xp.get(x.key)||0)+x.q);
      }else{
        const g=newGroup(r,'xp:'+r.time+':'+(r.id??groups.length));
        g.count=1;for(const x of r.xp)g.xp.set(x.key,(g.xp.get(x.key)||0)+x.q);groups.push(g);
      }
    }
    // 合并因刷新/更新插件而切开的连续相同行动。不同活动或明显的间隔必须保留；
    // 炼金和强化的通用行动标识可能对应不同物品，不按名字合并。
    const merged=[];
    for(const g of groups.sort((a,b)=>a.start-b.start)) {
      const prev=merged[merged.length-1];
      if(prev&&prev.action===g.action&&g.start-prev.end<=2*60000&&
        !/\/actions\/(alchemy|enhancing)\//.test(g.action)) {
        prev.end=Math.max(prev.end,g.end);
        prev.hasEnd=g.hasEnd;prev.live=prev.live||g.live;prev.count+=g.count;prev.completionEvents+=g.completionEvents;prev.confirmedCount+=g.confirmedCount;prev.confirmedEvents+=g.confirmedEvents;prev.unknownCountEvents+=g.unknownCountEvents;prev.inferredXp=prev.inferredXp||g.inferredXp;prev.labyrinth.push(...g.labyrinth);for(const [k,q] of g.xp)prev.xp.set(k,(prev.xp.get(k)||0)+q);
        for(const [key,v] of g.items) {
          const total=prev.items.get(key)||{gain:0,used:0};
          total.gain+=v.gain;total.used+=v.used;total.drink=(total.drink||0)+(v.drink||0);
          prev.items.set(key,total);
        }
      }else merged.push(g);
    }
    return merged.filter(g=>g.labyrinth.length||g.xp.size||[...g.items.values()].some(v=>v.gain>0||v.used>0)).reverse();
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
  const fmt = x => x == null ? '—' : Math.abs(x) >= 1e9 ? (x/1e9).toFixed(2)+'B' : Math.abs(x) >= 1e6 ? (x/1e6).toFixed(2)+'M' : Math.abs(x) >= 1e3 ? (x/1e3).toFixed(2)+'K' : Math.round(x).toLocaleString(locale());
  const exactNum = n => Number(n || 0).toLocaleString(locale());
  const date = t => new Date(t).toLocaleString(locale(),{hour12:false});
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  function localDateInput(ms) {
    const d=new Date(ms);
    return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  function dates() {
    const now=Date.now();
    if (range === 'custom') {
      // Local wall-clock input; include the entire selected end minute.
      return [customStart?new Date(customStart).getTime():NaN, customEnd?new Date(customEnd).getTime()+59999:NaN];
    }
    if (range === 'all') return [Number(pref(current?.character, 'first', now)), now];
    return [now - Number(range) * HOUR, now];
  }
  function rangeError(start,end) {
    if(!Number.isFinite(start)||!Number.isFinite(end))return '请选择有效的起止时间。';
    if(start>end)return '开始时间必须早于结束时间。';
    return '';
  }
  function syncCustomRange(){
    if(!panel)return;
    const box=panel.querySelector('.ledger-custom-range');
    box.hidden=range!=='custom';
    box.querySelector('[data-role=custom-start]').value=customStart;
    box.querySelector('[data-role=custom-end]').value=customEnd;
  }
  const table = (heads, rows) => `<table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  let itemSort={key:'total',dir:-1};
  function itemTable(items) {
    const rows = [...items].map(([k,v]) => { const p = valuation(new Map([[k,v]])); return { k,v,p }; });
    const columns=[['name','物品'],['gain','获得'],['used','消耗'],['value','产值估算'],['cost','消耗估算']];
    const value=r=>({name:getName(r.k),gain:r.v.gain,used:r.v.used,value:r.v.gain&&quote(r.k,true)==null?null:r.p.gain,cost:r.v.used&&quote(r.k,false)==null?null:r.p.used,total:r.p.gain+r.p.used})[itemSort.key];
    rows.sort((a,b)=>{const x=value(a),y=value(b);return x==null?(y==null?0:1):y==null?-1:itemSort.dir*(typeof x==='string'?x.localeCompare(y,locale()):x-y)||getName(a.k).localeCompare(getName(b.k),locale());});
    let headerIndex=0;
    return table(columns.map(c=>c[1]), rows.map(({k,v,p})=>[esc(getName(k)),`<span class="positive">${exactNum(v.gain)}</span>`,`<span class="negative">${exactNum(v.used)}</span>`,v.gain && quote(k,true)==null?'缺价':fmt(p.gain),v.used && quote(k,false)==null?'缺价':fmt(p.used)])).replace(/<th>[^<]*<\/th>/g,(_,i)=>{const col=columns[headerIndex++];return '<th aria-sort="'+(itemSort.key===col[0]?(itemSort.dir===1?'ascending':'descending'):'none')+'"><button class="ledger-sort" data-sort="'+col[0]+'">'+col[1]+' '+(itemSort.key===col[0]?(itemSort.dir===1?'▲':'▼'):'↕')+'</button></th>';});
  }
  const metric = (label,value,cls='')=>`<div class="metric"><small>${label}</small><strong class="${cls}">${value}</strong></div>`;
  const shortTime=t=>new Date(t).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',hour12:false});
  const dayText=t=>new Date(t).toLocaleDateString(locale(),{month:'2-digit',day:'2-digit'});
  function timeRange(a,b) {
    const first=dayText(a),last=dayText(b);
    return first+' '+shortTime(a)+'–'+(first===last?'':last+' ')+shortTime(b);
  }
  function elapsed(a,b) {
    let m=Math.max(0,Math.floor((b-a)/60000));if(!chineseUI())return m>=60?Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':''):m+'m';return m>=60?Math.floor(m/60)+'小时'+(m%60?m%60+'分':''):m+'分钟';
  }
  function sideList(items,gain) {
    const qty=gain?'gain':'used';
    const rows=[...items].filter(([,v])=>v[qty]>0).map(([key,v])=>({key,quantity:v[qty],price:quote(key,gain),drink:!gain&&v.drink}))
      .sort((a,b)=>(b.price||0)*b.quantity-(a.price||0)*a.quantity);
    return rows.length?rows.map(r=>'<div class="ledger-item"><span>'+esc(getName(r.key))+(r.drink?' <small>饮品 ×'+exactNum(r.drink)+'</small>':'')+'</span><b class="'+(gain?'positive':'negative')+'">'+(gain?'+':'−')+exactNum(r.quantity)+'</b><small>'+(r.price==null?'缺价':'≈ '+fmt(r.quantity*r.price))+'</small></div>').join(''):'<div class="ledger-note">无记录</div>';
  }
  function isAggregateXp(key){
    const id=String(key).split('::')[0],tail=id.split('/').pop().toLowerCase();
    const name=String(clientData?.skillDetailMap?.[id]?.name||getName(id)).trim().toLowerCase();
    return /^(total|total[_ -]level|total[_ -]experience|total[_ -]xp)$/.test(tail)||/^(total level|total experience|total xp|总等级|总经验|總等級|總經驗)$/.test(name);
  }
  function xpBreakdown(g){
    const all=[...g.xp],individual=all.filter(([k])=>!isAggregateXp(k));
    if(individual.length)return individual;
    // If only the aggregate was received, preserve that amount once, without inventing a skill breakdown.
    return all.length?[[null,Math.max(...all.map(([,q])=>q))]]:[];
  }
  const xpTotal=g=>xpBreakdown(g).reduce((sum,[,q])=>sum+q,0);
  function extraDetails(g) {
    let html='';
    if(g.xp.size)html+='<div class="session-extra"><h4>获得经验</h4>'+table(['技能','经验'],xpBreakdown(g).map(([k,q])=>[esc(k==null?'总经验（未提供技能明细）':getName(k)),'<span class="positive">+'+exactNum(q)+'</span>']))+(g.inferredXp?'<p class="ledger-note">部分经验按迷宫进行时间归属，服务器未明确标明具体来源。</p>':'')+'</div>';
    if(!g.labyrinth.length)return html+(isLabAction(g.action)?'<div class="session-extra ledger-note">未记录房间进度（旧记录无法补录）。</div>':'');
    const types={combat:'战斗',skilling:'生活技能',treasure:'宝藏',start:'起点',descend:'下层入口'};
    html+='<div class="session-extra"><h4>迷宫探索明细</h4>'+table(['时间','楼层 / 房间','内容','结果'],g.labyrinth.slice().sort((a,b)=>a.time-b.time).map(e=>{
      const floor=e.floor==null?'未知层':chineseUI()?'第 '+e.floor+' 层':'Floor '+e.floor;
      const room=e.kind==='room'?(chineseUI()?' · '+(e.y+1)+'行'+(e.x+1)+'列':' · R'+(e.y+1)+' C'+(e.x+1)):'';
      const type=e.roomType?.split('/').pop();
      const content=e.kind==='room'?[(types[type]||type||'房间'),e.monsterHrid?getName(e.monsterHrid):e.skillHrid?getName(e.skillHrid):'',e.level!=null?'推荐 Lv.'+e.level:''].filter(Boolean).join(' · '):'迷宫';
      const result=e.kind==='room'?[e.entered?'进入 ×'+e.entered:'',e.failed?'失败 ×'+e.failed:'',e.cleared?(e.confirmedEntry?'已清理':'标记清理（未观察到进入）'):''].filter(Boolean).join(' · '):e.kind==='floor'?'进入该层':e.kind==='exit'?'迷宫状态结束':'开始观察（此前进度未知）';
      return [esc(shortTime(e.time)),esc(floor+room),esc(content),esc(result)];
    }))+'</div>';
    return html;
  }
  function sessionActionCount(g){
    if(g.confirmedEvents){
      return {count:'×'+exactNum(g.confirmedCount)+(g.unknownCountEvents?'+?':''),
        hint:'服务器确认的行动次数: '+exactNum(g.confirmedCount)+(g.unknownCountEvents?'；未确认次数的完成事件: '+exactNum(g.unknownCountEvents):'')};
    }
    if(g.completionEvents)return {count:'×'+exactNum(g.completionEvents)+'*',
      hint:'已记录行动完成事件数（可能不含额外完成次数）: '+exactNum(g.completionEvents)};
    return {count:'—',hint:'暂无行动完成次数记录'};
  }
  function timelineCards(groups) {
    if(!groups.length)return '当前查看范围没有挂机流水。';
    return groups.map(g=>{
      const v=valuation(g.items);
      const hint=g.live?(g.hasStart?'进行中':'进行中 · 起点估算'):g.hasStart&&g.hasEnd?'已结束':'按已记录消息估算';
      const name=esc(getName(g.action)), time=esc(timeRange(g.start,g.end)), duration=esc(elapsed(g.start,g.end));
      const key=esc(g.key), isOpen=expandedSessions.has(g.key);
      const {count,hint:countHint}=sessionActionCount(g);
      return '<details class="ledger-session" data-session-key="'+key+'"'+(isOpen?' open':'')+'><summary class="session-header"><span class="session-main">'+actionIcon(g.action)+'<strong title="'+name+'">'+name+'</strong><span class="session-count" title="'+esc(countHint)+'">'+count+'</span><span class="session-time" title="'+time+' · '+duration+' · '+hint+'">'+time+' · '+duration+' · '+hint+'</span></span><span class="session-totals"><span><small>经验</small> <b title="'+esc(exactNum(xpTotal(g)))+'" class="xp">'+(g.xp.size?fmt(xpTotal(g)):'—')+'</b></span><span><small>收获</small> <b class="positive">'+fmt(v.gain)+'</b></span><span><small>支出</small> <b class="negative">'+fmt(v.used)+'</b></span><span><small title="'+(v.missing?'部分物品缺价，合计不完整':'按市场快照估算')+'">净值'+(v.missing?'*':'')+'</small> <b class="'+(v.gain-v.used>=0?'positive':'negative')+'">'+signed(v.gain-v.used)+'</b></span></span></summary><div class="session-cols"><div><h4 class="positive">收获</h4>'+sideList(g.items,true)+'</div><div><h4 class="negative">消耗 / 支出</h4>'+sideList(g.items,false)+'</div></div>'+extraDetails(g)+'</details>';
    }).join('');
  }
  // Only link a uniquely matching recorded buy fill and wallet debit; never infer a confirmed cause.
  function matchWalletBuys(rows){
    const buys=new Map(),debits=new Map(),matched=new Map();
    for(const r of rows){
      if(r.type==='trade'&&!r.sell&&r.amount>0){if(!buys.has(r.amount))buys.set(r.amount,[]);buys.get(r.amount).push(r);}
      if(r.type==='wallet'&&r.delta<0&&['items_updated','market_listings_updated'].includes(r.source)){const a=-r.delta;if(!debits.has(a))debits.set(a,[]);debits.get(a).push(r);}
    }
    const near=(a,b)=>Math.abs(a.time-b.time)<=3000;
    for(const [amount,ws] of debits){
      const ts=buys.get(amount)||[];
      for(const w of ws){const candidates=ts.filter(t=>near(w,t));if(candidates.length===1&&ws.filter(x=>near(x,candidates[0])).length===1)matched.set(w,candidates[0]);}
    }
    return matched;
  }
  function walletDetail(r,trade){
    const parts=[];
    for(const c of r.changes||[])if(c.key!==COIN+'::0')parts.push(esc(getName(c.key))+' '+esc(c.q>0?'+'+exactNum(c.q):'−'+exactNum(-c.q)));
    for(const o of r.orderDetails||[]){
      const side=o.sell===true?'卖单':o.sell===false?'买单':'订单';
      const fill=o.filled!=null&&o.previousFilled!=null&&o.filled>o.previousFilled?' · 成交增加 '+exactNum(o.filled-o.previousFilled):'';
      const claim=o.unclaimed!=null&&o.previousUnclaimed!=null&&o.unclaimed<o.previousUnclaimed?' · 待领取金币减少 '+exactNum(o.previousUnclaimed-o.unclaimed):'';
      parts.push('同批'+(o.isNew?'新观察到的':'')+side+'：'+esc(getName(o.key))+(o.price!=null?' @ '+exactNum(o.price):'')+fill+claim);
    }
    if(trade)parts.push('匹配买入：'+esc(getName(trade.key))+' × '+exactNum(trade.quantity)+' @ '+exactNum(trade.price)+'（时间、金额吻合；非因果确认）');
    return parts.join('；')||'未记录其他变化';
  }
  async function render() {
    if (!panel) return;
    const marker = ++renderVersion, body = panel.querySelector('.ledger-body'), meta = panel.querySelector('.ledger-meta');
    if (!current) { body.textContent = ui(status); return; }
    refreshData(); learnVisibleNames(); prepareTranslations(); prepareIcons();
    const [start,end] = dates(); const error=rangeError(start,end); const exportButton=panel.querySelector('[data-act=export]'); exportButton.disabled=!!error; if(error){meta.textContent=ui(status);body.textContent=ui(error);return;}
    let rows; try { rows = await query(current.character,start,end); } catch(e) { body.textContent=ui('读取失败：')+e.message; return; }
    if (!panel || marker !== renderVersion) return;
    const s = summarize(rows), v = valuation(s.items);
    meta.textContent = ui(`${storageFailed ? '⚠ 存储异常 · ' : ''}${status} · ${date(start)} 至 ${date(end)} · ${rows.length} 条记录`);
    if (kind === 'summary') {
      body.innerHTML=ui(`<div class="metrics">${metric('挂机产值（估算）',fmt(v.gain),'positive')}${metric('挂机消耗（估算）',fmt(v.used),'negative')}${metric('挂机净值（估算）',signed(v.gain-v.used))}${metric('市场买入（成交估算）',fmt(s.bought),'negative')}${metric('市场卖出（含估算）',fmt(s.sold),'positive')}${metric('钱包金币变化',signed(s.wallet))}</div><p class="ledger-note">${marketAt ? '按当前市场快照估值：'+esc(date(marketAt)) : '市场价格尚未加载'}${v.missing ? ` · ${v.missing} 项缺价，合计不完整` : ''}。市场成交与钱包变化不重复计入挂机净值。</p>${itemTable(s.items)}`);
    } else if (kind === 'actions') {
      const scroll=body.scrollTop;
      body.querySelectorAll('details[data-session-key]').forEach(d=>{if(d.open)expandedSessions.add(d.dataset.sessionKey);else expandedSessions.delete(d.dataset.sessionKey);});
      body.innerHTML=ui(timelineCards(buildTimeline(rows,end>=Date.now()-1000?current.run?.runId:null,Math.min(end,Date.now()))));
      body.scrollTop=scroll;
    } else if (kind === 'trades') {
      body.innerHTML=ui(`<p class="ledger-note">成交额优先使用卖单待领取金币正增量，否则按订单单价估算；买单可能以更优价格成交。挂单未成交、领取和退款不重复算成交。</p>`+table(['收到时间','类型','物品','成交数量','订单单价','金额','依据'],s.trades.slice().reverse().map(r=>[esc(date(r.time)),r.sell?'<span class="positive">卖出</span>':'<span class="negative">买入</span>',esc(getName(r.key)),exactNum(r.quantity),exactNum(r.price),exactNum(r.amount),r.exact?'待领取金币增量':'估算'])));
    } else {
      const matchedBuys=matchWalletBuys(rows);
      const flows=rows.flatMap(r=>r.type==='wallet'?[r]:r.type==='action'?r.changes.filter(c=>c.key===COIN+'::0').map(c=>({...r,delta:c.q,before:c.before,after:c.after,source:r.action})):[]).reverse();
      body.innerHTML=ui('<p class="ledger-note">记录金币钱包的实际净变化。可能包括市场预付款、领取、退款、商店及挂机金币；同批变化是线索，不一定证明因果；旧记录没有保留余额及物品明细。</p>'+table(['时间','金币变化','变动后余额','来源','同批变化 / 线索'],flows.map(r=>[esc(date(r.time)),`<span title="${r.before!=null?esc(exactNum(r.before)+' → '+exactNum(r.after)):''}" class="${r.delta>0?'positive':'negative'}">${signed(r.delta)}</span>`,r.after!=null?exactNum(r.after):'—',esc(matchedBuys.has(r)?'市场买入（匹配）':r.source==='items_updated'?'来源未确认':getName(r.source)),walletDetail(r,matchedBuys.get(r))])));
    }
  }
  // Personal history is a read-only view of the same ledger database.
  let historyPanel=null,historyToken=0;
  function marketIdentity(root){
    const currentItem=root.querySelector('[class*="MarketplacePanel_currentItem"]');
    if(!currentItem)return null;
    const preferred=[...currentItem.querySelectorAll('[class*="Item_itemContainer"] use')];
    const icons=(preferred.length?preferred:[...currentItem.querySelectorAll('use')]).filter(u=>{
      const href=u.getAttribute('href')||u.getAttribute('xlink:href')||'';
      return /items_sprite[^#]*#[a-z0-9_]+$/i.test(href);
    });
    if(!icons.length)return null;
    const ids=new Set(icons.map(u=>('/items/'+(u.getAttribute('href')||u.getAttribute('xlink:href')).split('#').pop())));
    if(ids.size!==1)return null;
    const itemHrid=[...ids][0];
    const levelNode=currentItem.querySelector('[class*="Item_enhancementLevel"]');
    const levelText=levelNode?.textContent?.match(/\d+/)?.[0];
    if(levelNode&&!levelText)return null;
    const level=levelText?Number(levelText):0;
    if(!Number.isSafeInteger(level)||level<0)return null;
    const label=icons[0].closest('svg')?.getAttribute('aria-label');
    if(isChinese(label)&&label.length<70&&!/\+\d+/.test(label))nameCache.set(itemHrid,label);
    return {key:itemHrid+'::'+level,element:currentItem};
  }
  function historyStats(trades,sell){
    const selected=trades.filter(r=>r.sell===sell).sort((a,b)=>b.time-a.time);
    const quantity=selected.reduce((a,r)=>a+r.quantity,0),amount=selected.reduce((a,r)=>a+r.amount,0);
    return {selected,quantity,amount,avg:quantity?amount/quantity:null,estimated:selected.some(r=>!r.exact),latest:selected[0]||null};
  }
  function closeHistory(){historyToken++;historyPanel?.remove();historyPanel=null;}
  async function openMarketHistory(key){
    closeHistory();const token=++historyToken;
    const character=current?.character;
    historyPanel=document.createElement('div');historyPanel.id='mwi-ledger-market-history';historyPanel.lang=locale();
    historyPanel.innerHTML=ui('<section class="history-dialog" role="dialog" aria-modal="true" aria-label="个人成交历史"><header><b>'+esc(getName(key))+' · 个人成交历史</b><button type="button" data-close>×</button></header><nav><button type="button" data-side="buy" class="selected">买入记录</button><button type="button" data-side="sell">卖出记录</button></nav><div class="history-content">读取记录中…</div><footer>仅显示本浏览器为当前角色记录的成交，按收到服务器消息的时间排列；不含未成交挂单。估算金额不一定等于实际支付或到账金额。</footer></section>');
    const dialog=historyPanel;document.body.append(dialog);
    dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('[data-close]'))closeHistory();});
    const body=dialog.querySelector('.history-content');
    if(!character){body.textContent=ui('尚未获得角色数据，请刷新游戏后重试。');return;}
    let rows;
    try{rows=(await query(character,0,Date.now())).filter(r=>r.type==='trade'&&r.key===key);}catch(e){if(historyPanel===dialog)body.textContent='读取失败：'+e.message;return;}
    if(token!==historyToken||historyPanel!==dialog)return;
    let sell=false;
    function show(){
      const stats=historyStats(rows,sell),verb=sell?'卖出':'买入';
      dialog.querySelectorAll('[data-side]').forEach(b=>b.classList.toggle('selected',(b.dataset.side==='sell')===sell));
      if(!stats.selected.length){body.textContent=ui('暂无此商品的'+verb+'记录。');return;}
      const latest=stats.latest,amountLabel=sell?'总到账':'总支出';
      body.innerHTML=ui('<div class="history-metrics">'+metric('上次'+verb+'订单单价',exactNum(latest.price),'')+
        metric((sell?'平均到账单价':'平均购买单价')+(stats.estimated?'（估算）':''),stats.avg.toLocaleString(locale(),{maximumFractionDigits:2}),'')+
        metric('累计'+verb+'数量',exactNum(stats.quantity),'')+
        metric(amountLabel+(stats.estimated?'（含估算）':''),exactNum(stats.amount),sell?'positive':'negative')+
        '</div>'+table(['收到时间','成交数量','订单单价',sell?'到账金额':'支出金额','依据'],stats.selected.map(r=>[esc(date(r.time)),exactNum(r.quantity),exactNum(r.price),'<b class="'+(sell?'positive':'negative')+'">'+exactNum(r.amount)+'</b>',r.exact?'待领取金币增量':'估算'])));
    }
    dialog.addEventListener('click',e=>{const side=e.target.closest('[data-side]');if(side){sell=side.dataset.side==='sell';show();}});
    show();
  }
  function mountMarketHistory(){
    const marketPanels=[...document.querySelectorAll('[class*="MarketplacePanel_marketplacePanel"]')].filter(el=>el.getClientRects().length);
    for(const root of marketPanels){
      const identity=marketIdentity(root);
      const existing=root.querySelector('.mwi-ledger-history-button');
      if(!identity){existing?.remove();continue;}
      const info=identity.element.closest('[class*="MarketplacePanel_infoContainer"]');
      const listings=info?.parentElement;
      const listingButtons=listings?.querySelector('[class*="MarketplacePanel_newListingButtonsContainer"]');
      if(!info||!listingButtons||!listingButtons.getClientRects().length){existing?.remove();continue;}
      if(existing&&existing.parentNode===info){if(existing.textContent!==ui('个人成交历史'))existing.textContent=ui('个人成交历史');existing.title=ui('查看当前商品、当前强化等级的个人买卖记录');continue;}
      existing?.remove();
      const b=document.createElement('button');b.type='button';b.className='mwi-ledger-history-button';b.textContent=ui('个人成交历史');
      b.title=ui('查看当前商品、当前强化等级的个人买卖记录');
      b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const now=marketIdentity(root);if(now)openMarketHistory(now.key);});
      // The native info grid has a free right-hand column above the buy listing.
      info.append(b);
    }
  }
  async function exportRows() {
    if (!current) return; const [start,end] = dates(); if (rangeError(start,end)) return;
    const rows=await query(current.character,start,end);
    const blob=new Blob([JSON.stringify({ character:current.character,start,end,rows },null,2)],{type:'application/json'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`MWI-${chineseUI()?'挂机流水':'Idle-Ledger'}-${new Date().toISOString().slice(0,10)}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function close() { panel?.remove(); panel=null; renderVersion++; }
  function open() {
    if (panel) { close(); return; }
    panel=document.createElement('div'); panel.id='mwi-idle-ledger-panel';panel.lang=locale();
    panel.innerHTML=ui(`<div class="ledger-dialog" role="dialog" aria-label="挂机流水"><header><b>挂机流水</b><button data-act="refresh">刷新</button><button data-act="export">导出 JSON</button><button data-act="close">×</button></header><div class="ledger-toolbar"><select data-role="range"><option value="all">全部流水</option><option value="24">最近24小时</option><option value="1">最近1小时</option><option value="8">最近8小时</option><option value="168">最近7天</option><option value="720">最近30天</option><option value="custom">自定义时间范围</option></select><span class="ledger-custom-range" hidden><label>开始时间 <input type="datetime-local" data-role="custom-start" step="60"></label><span aria-hidden="true">–</span><label>结束时间 <input type="datetime-local" data-role="custom-end" step="60"></label></span></div><div class="ledger-meta"></div><nav><button data-kind="summary">总览</button><button data-kind="actions">挂机时间线</button><button data-kind="trades">市场交易</button><button data-kind="wallet">金币流水</button></nav><div class="ledger-body">加载中…</div><footer>安装并刷新后自动记录；切换查看范围不会影响记录。流水保存在本浏览器，不自动删除。经验、迷宫进度和茶水仅记录服务器可确认的数据；旧记录不补算。次数为服务器确认的累计计数增量；*为仅有完成事件数的记录，+?为部分次数未确认。</footer></div>`);
    document.body.append(panel); panel.querySelector('[data-role=range]').value=range; syncCustomRange();
    function tabs(){panel.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('selected', b.dataset.kind===kind));} tabs();
    panel.addEventListener('click',e=>{
      if(e.target===panel){close();return;} const b=e.target.closest('button'); if(!b)return;
      if(b.dataset.sort){const key=b.dataset.sort;itemSort={key,dir:itemSort.key===key?-itemSort.dir:key==='name'?1:-1};render();return;}
      if(b.dataset.kind){kind=b.dataset.kind;tabs();render();return;}
      if(b.dataset.act==='close'){close();return;}
      if(b.dataset.act==='refresh'){refreshMarket().finally(render);return;}
      if(b.dataset.act==='export'){exportRows().catch(e=>{if(panel)panel.querySelector('.ledger-meta').textContent=ui('导出失败：')+e.message;});return;}
    });
    panel.addEventListener('toggle',e=>{
      const d=e.target;if(!d?.dataset?.sessionKey)return;
      if(d.open)expandedSessions.add(d.dataset.sessionKey);else expandedSessions.delete(d.dataset.sessionKey);
    },true);
    panel.addEventListener('change',e=>{
      const role=e.target.dataset.role;
      if(role==='range'){
        if(e.target.value==='custom'&&(!customStart||!customEnd)){
          const [a,b]=dates();
          customStart=localDateInput(Number.isFinite(a)&&a>0?a:Date.now()-24*HOUR);
          customEnd=localDateInput(Number.isFinite(b)?b:Date.now());
        }
        range=e.target.value;syncCustomRange();render();
      }else if(role==='custom-start'||role==='custom-end'){
        if(role==='custom-start')customStart=e.target.value;else customEnd=e.target.value;
        render();
      }
    });
    render(); refreshMarket().then(render);
  }
  function mount() {
    if(!document.body || document.getElementById('mwi-idle-ledger-button'))return;
    const style=document.createElement('style');style.textContent=`#mwi-idle-ledger-button{position:fixed;right:0;top:58%;z-index:9998;writing-mode:vertical-rl;padding:9px 4px;background:#232749;color:#8dddc6;border:1px solid #6ab3a3;border-right:0;border-radius:6px 0 0 6px;cursor:pointer;font:13px system-ui}#mwi-idle-ledger-panel{position:fixed;inset:0;z-index:100000;background:#0009;display:grid;place-items:center;color:#e7ebf6;font:13px system-ui}#mwi-idle-ledger-panel .ledger-dialog{width:min(990px,95vw);max-height:88vh;display:flex;flex-direction:column;border:1px solid #46516e;border-radius:10px;background:#1c213b;overflow:hidden;box-shadow:0 14px 50px #0009}#mwi-idle-ledger-panel header,#mwi-idle-ledger-panel nav,#mwi-idle-ledger-panel .ledger-toolbar{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid #333b57;flex-wrap:wrap}#mwi-idle-ledger-panel .ledger-custom-range{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}#mwi-idle-ledger-panel .ledger-custom-range label{display:flex;align-items:center;gap:5px;color:#abb9d4;font-size:12px}#mwi-idle-ledger-panel .ledger-custom-range input{color-scheme:dark;max-width:100%;min-width:0;font-variant-numeric:tabular-nums}#mwi-idle-ledger-panel button:disabled{opacity:.5;cursor:not-allowed}#mwi-idle-ledger-panel header b{font-size:17px;flex:1}#mwi-idle-ledger-panel button,#mwi-idle-ledger-panel select,#mwi-idle-ledger-panel input{font:inherit;color:#dae2f5;background:#303959;border:1px solid #536181;border-radius:4px;padding:5px 9px}#mwi-idle-ledger-panel button{cursor:pointer}#mwi-idle-ledger-panel .selected{background:#477e72;color:#fff}#mwi-idle-ledger-panel .ledger-meta,#mwi-idle-ledger-panel footer{font-size:11px;color:#a5afc9;padding:7px 14px}#mwi-idle-ledger-panel .ledger-body{overflow:auto;padding:12px 14px;min-height:150px}#mwi-idle-ledger-panel .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#mwi-idle-ledger-panel .metric{background:#262e49;padding:10px;border-radius:6px;display:grid;gap:6px}#mwi-idle-ledger-panel small,#mwi-idle-ledger-panel .ledger-note{color:#abb9d4}#mwi-idle-ledger-panel strong{font-size:20px}#mwi-idle-ledger-panel .positive{color:#8ee2b9}#mwi-idle-ledger-panel .negative{color:#f2a5a5}#mwi-idle-ledger-panel table{border-collapse:collapse;width:100%;font-size:12px}#mwi-idle-ledger-panel th,#mwi-idle-ledger-panel td{text-align:left;padding:7px;border-bottom:1px solid #323b55}#mwi-idle-ledger-panel th{color:#aebbd5;position:sticky;top:0;background:#242b44}#mwi-idle-ledger-panel summary{cursor:pointer;padding:12px 6px;border-bottom:1px solid #323b55}#mwi-idle-ledger-panel footer{border-top:1px solid #333b57}#mwi-idle-ledger-panel .ledger-session{border:1px solid #39445f;border-radius:6px;margin-bottom:5px;background:#202741}#mwi-idle-ledger-panel .session-header{display:grid;grid-template-columns:12px minmax(240px,1fr) 398px;align-items:center;column-gap:8px;padding:7px 10px;white-space:nowrap;list-style:none;border:0;overflow-x:auto;min-width:0;scrollbar-width:thin}#mwi-idle-ledger-panel .session-header::-webkit-details-marker{display:none}#mwi-idle-ledger-panel .session-header::before{content:'▸';color:#a5afc9;text-align:center}#mwi-idle-ledger-panel .ledger-session[open]>.session-header::before{content:'▾'}#mwi-idle-ledger-panel .ledger-session[open]>.session-header{border-bottom:1px solid #37425a}#mwi-idle-ledger-panel .session-main{display:grid;grid-template-columns:22px 94px 54px minmax(0,1fr);align-items:center;gap:7px;min-width:0}#mwi-idle-ledger-panel .session-icon{display:block;width:22px;height:22px;flex:none}#mwi-idle-ledger-panel .session-icon-fallback{display:grid;place-items:center;color:#8da6c9;background:#303b58;border-radius:4px;font-size:14px}#mwi-idle-ledger-panel .session-main strong{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mwi-idle-ledger-panel .session-count{font-size:11px;color:#c7d5ff;white-space:nowrap;text-align:right;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}#mwi-idle-ledger-panel .session-time{font-size:11px;color:#abb9d4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#mwi-idle-ledger-panel .session-totals{display:grid;grid-template-columns:80px 96px 96px 102px;gap:8px;align-items:center;justify-content:end;font-variant-numeric:tabular-nums}#mwi-idle-ledger-panel .session-totals>span{display:grid;grid-template-columns:31px minmax(0,1fr);align-items:baseline;gap:4px}#mwi-idle-ledger-panel .session-totals small{font-size:10px;text-align:left}#mwi-idle-ledger-panel .session-totals b{font-size:13px;text-align:right;white-space:nowrap}#mwi-idle-ledger-panel .session-cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:4px 10px 10px}#mwi-idle-ledger-panel .session-cols h4{font-size:12px;margin:9px 0 6px}#mwi-idle-ledger-panel .ledger-item{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(40px,auto);gap:6px;align-items:center;padding:4px 0;border-bottom:1px solid #313b53;font-size:12px}#mwi-idle-ledger-panel .ledger-item small{text-align:right}#mwi-idle-ledger-panel .session-extra{padding:4px 10px 10px}#mwi-idle-ledger-panel .session-extra h4{margin:5px 0;font-size:12px;color:#c7d5ff}#mwi-idle-ledger-panel .xp{color:#b8b7ff}#mwi-idle-ledger-panel button.ledger-sort{border:0;background:none;padding:0;width:100%;text-align:left;color:inherit;font-size:12px}#mwi-idle-ledger-panel[lang=en-US] .session-main{grid-template-columns:22px 112px 54px minmax(0,1fr)}#mwi-idle-ledger-panel[lang=en-US] .session-totals>span{grid-template-columns:35px minmax(0,1fr)}#mwi-idle-ledger-panel [hidden]{display:none!important}@media(max-width:600px){#mwi-idle-ledger-panel .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
    style.textContent+=` .mwi-ledger-history-button{grid-row:2;grid-column:3;justify-self:end;align-self:end;margin:0 0 4px;padding:4px 8px;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;border:1px solid #637299;border-radius:4px;background:#303959;color:#dce5fa;font:12px system-ui;cursor:pointer;white-space:nowrap} .mwi-ledger-history-button:hover{background:#425275} #mwi-ledger-market-history{position:fixed;inset:0;z-index:100001;background:#0009;display:grid;place-items:center;color:#e7ebf6;font:13px system-ui}#mwi-ledger-market-history .history-dialog{width:min(780px,94vw);max-height:86vh;display:flex;flex-direction:column;background:#1c213b;border:1px solid #46516e;border-radius:9px;overflow:hidden;box-shadow:0 14px 50px #0009}#mwi-ledger-market-history header,#mwi-ledger-market-history nav{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #333b57}#mwi-ledger-market-history header b{flex:1;font-size:16px}#mwi-ledger-market-history button{font:inherit;padding:5px 9px;color:#dae2f5;background:#303959;border:1px solid #536181;border-radius:4px;cursor:pointer}#mwi-ledger-market-history button.selected{background:#477e72;color:white}#mwi-ledger-market-history .history-content{padding:12px 14px;overflow:auto;min-height:64px}#mwi-ledger-market-history .history-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-bottom:12px}#mwi-ledger-market-history .metric{background:#262e49;padding:9px;border-radius:5px;display:grid;gap:6px}#mwi-ledger-market-history .metric small,#mwi-ledger-market-history footer{color:#abb9d4}#mwi-ledger-market-history .metric strong{font-size:17px;font-variant-numeric:tabular-nums}#mwi-ledger-market-history table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}#mwi-ledger-market-history th,#mwi-ledger-market-history td{text-align:right;padding:8px;border-bottom:1px solid #333b57;white-space:nowrap}#mwi-ledger-market-history th:first-child,#mwi-ledger-market-history td:first-child{text-align:left}#mwi-ledger-market-history th{color:#abb9d4;background:#242b44;position:sticky;top:0}#mwi-ledger-market-history .positive{color:#8ee2b9}#mwi-ledger-market-history .negative{color:#f2a5a5}#mwi-ledger-market-history footer{padding:9px 14px;border-top:1px solid #333b57;font-size:11px}@media(max-width:570px){#mwi-ledger-market-history .history-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
    document.head?.append(style);const b=document.createElement('button');b.id='mwi-idle-ledger-button';b.textContent=ui('挂机流水');b.onclick=open;document.body.append(b);
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(historyPanel)closeHistory();else if(panel)close();}});
  setInterval(()=>{mount();if(panel)render();},15000);
  let lastLocale=null;
  setInterval(()=>{
    const lang=locale();
    if(lastLocale!==lang){
      const b=document.getElementById('mwi-idle-ledger-button');if(b)b.textContent=ui('挂机流水');
      if(lastLocale!==null){if(panel){close();open();}if(historyPanel)closeHistory();}
      lastLocale=lang;
    }
    mountMarketHistory();
  },750);
  setInterval(refreshMarket,30*60000); refreshMarket();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
