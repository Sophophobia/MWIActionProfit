// ==UserScript==
// @name         [银河奶牛]行动预估：完成后等级 / 产出总价 / 每小时收益
// @namespace    https://github.com/Sophophobia/MWIActionProfit
// @author       Sophophobia
// @homepageURL  https://github.com/Sophophobia/MWIMods
// @updateURL    https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-action-estimate.user.js
// @downloadURL  https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-action-estimate.user.js
// @version      0.2.20
// @description  在行动详情面板里显示做完后技能等级、产出总价和每小时入账；另有全部行动的每小时收益排行
// @match        https://www.milkywayidle.com/*
// @match        https://www.milkywayidlecn.com/*
// @match        https://test.milkywayidle.com/*
// @match        https://test.milkywayidlecn.com/*
// @icon         https://www.milkywayidle.com/favicon.svg
// @require      https://cdnjs.cloudflare.com/ajax/libs/lz-string/1.5.0/lz-string.min.js
// @grant        none
// @run-at       document-start
// @license      MIT
// ==/UserScript==

(function () {
    'use strict';

    /* ================= 配置 ================= */
    const CONFIG = {
        sellSide: 'bid',          // 产出按什么价卖：'bid' = 直接卖给买单（保守）；'ask' = 挂单价（乐观）
        buySide: 'ask',           // 原料按什么价买：'ask' = 直接从卖单买
        marketTax: 0.04,          // 市场税 4%
        includeEssence: true,     // 精华计入收益
        includeRare: true,        // 稀有掉落按期望值计入收益
        marketCacheMinutes: 30,   // 市场价缓存时间
        color: '#f0a020',
    };

    const LOG = (...a) => console.log('[行动预估]', ...a);

    /* ================= 语言：跟游戏设置走，没有就跟浏览器/系统 ================= */
    const I18N = {
        zh: {
            waitData: '等待游戏数据…',
            noAction: '没识别出是哪个行动',
            noDuration: '读不到行动时间',
            levelAfter: (a, b) => `${a} → ${b}`,
            levelUp: n => `+${n}级`,
            totalXp: x => `总经验：+${x}`,
            xpSuffix: x => ` · +${x} 经验`,
            valueBoth: (v, n) => `总价 <b>${v}</b> · 扣原料 <b>${n}</b>`,
            noSkillExp: x => `总经验：+${x}（还没拿到当前经验，刷新一下页面）`,
            unlimited: '无限次数：只显示每小时收益',
            noMaterials: '现有材料一次都不够做',
            autoCount: (n, h) => `用完材料：<b>${n}</b> 次 · ${h}`,
            marketLoading: '市场价加载中…',
            totalValue: v => `总价 <b>${v}</b>（税后）`,
            netValue: v => `扣原料后：<b>${v}</b>（原料按卖单价买入）`,
            perHour: v => `每小时 <b>${v}</b>`,
            perHourBoth: (v, n) => `每小时 <b>${v}</b> · 扣原料 <b>${n}</b>`,
            gross: (g, c, tax) => `毛收入 ${g}${c ? `，原料 -${c}` : ''}，已扣 ${tax}% 税`,
            priceNote: bid => `卖价按${bid ? '买单价' : '卖单价'}计算，稀有掉落按期望值`,
            rankBtn: '📊 收益排行',
            rankTitle: '今日收益排行（每小时）',
            rankCan: '我能做的',
            rankAll: '全部',
            rankAllSkills: '全部技能',
            rankAllCats: '全部分类',
            rankSortValue: '按产值（不扣原料）',
            rankSortNet: '按利润（扣原料）',
            rankSortXp: '按经验',
            rankRefresh: '刷新',
            rankCols: ['#', '行动', '技能', '产值/h（不扣原料）', '利润/h（扣原料）', '经验/h'],
            rankNoBid: '无买单',
            rankNoAsk: '无卖单',
            rankNoBidTip: '市场上现在没人挂收购单，做出来没法立刻卖掉，只能自己挂卖单等人买，所以按 0 算',
            rankNoAskTip: '市场上现在没人挂卖单，按买单价算',
            rankSellBid: '卖价：直接卖给买单',
            rankSellAsk: '卖价：自己挂卖单',
            rankSellTip: '直接卖给买单：马上到账，价格偏低；自己挂卖单：按当前最低卖单价算，价格高但要等人买',
            rankPriceTime: t => `市场价时间：${t}`,
            rankNoMarket: '市场价还没加载好，稍等再点刷新',
            rankNoData: '游戏数据还没加载好',
            rankNoLevel: '（还没拿到技能等级，"我能做的"暂时显示全部）',
            rankNote: '按你当前的装备、茶和房屋加成估算。卖价看上面的选项，原料按卖单价买，已扣 4% 税；没扣茶的消耗；冷门物品成交量可能很小。',
            rankEmpty: '没有符合条件的行动',
            rankProfitMode: '收益排行', rankTargetMode: '目标产出排行', rankSearch: '搜索产物', rankChoose: '选择目标物品',
            rankQuantity: '目标新增数量', rankRate: '按产量/小时', rankTargetCols: ['#','行动','技能','期望产量/次','产量/小时','所需次数','预计耗时','利润/h','经验/h'],
            rankTargetNote: '基于当前可读取的装备、茶和房屋加成估算；只比较采集和生产行动的直接产出（含精华、稀有），不保证随机掉落。可执行仅按等级判断，未检查材料及其他解锁条件。',
            rankTargetPick: '先选择目标物品，即可比较获取速度。', rankOpenAction: '查看行动详情（当前页面有对应行动时）', rankGoSkill: '已切换技能页，请选择对应行动。',
        },
        en: {
            waitData: 'Waiting for game data…',
            noAction: 'Could not identify this action',
            noDuration: 'Could not read action duration',
            levelAfter: (a, b) => `${a} → ${b}`,
            levelUp: n => `+${n} lv`,
            totalXp: x => `Total XP: +${x}`,
            xpSuffix: x => ` · +${x} XP`,
            valueBoth: (v, n) => `Value <b>${v}</b> · net <b>${n}</b>`,
            noSkillExp: x => `Total XP: +${x} (current XP not loaded yet, try refreshing)`,
            unlimited: 'Unlimited: showing hourly income only',
            noMaterials: 'Not enough materials for even one action',
            autoCount: (n, h) => `All materials: <b>${n}</b> · ${h}`,
            marketLoading: 'Loading market prices…',
            totalValue: v => `Value <b>${v}</b> (after tax)`,
            netValue: v => `Minus inputs: <b>${v}</b> (inputs bought at ask)`,
            perHour: v => `Per hour <b>${v}</b>`,
            perHourBoth: (v, n) => `Per hour <b>${v}</b> · net <b>${n}</b>`,
            gross: (g, c, tax) => `Gross ${g}${c ? `, inputs -${c}` : ''}, ${tax}% tax deducted`,
            priceNote: bid => `Sold at ${bid ? 'bid' : 'ask'} price; rare drops counted as expected value`,
            rankBtn: '📊 Profit ranking',
            rankTitle: "Today's profit ranking (per hour)",
            rankCan: 'I can do',
            rankAll: 'All',
            rankAllSkills: 'All skills',
            rankAllCats: 'All categories',
            rankSortValue: 'By value (gross)',
            rankSortNet: 'By profit (minus inputs)',
            rankSortXp: 'By XP',
            rankRefresh: 'Refresh',
            rankCols: ['#', 'Action', 'Skill', 'Value/h (gross)', 'Profit/h (net)', 'XP/h'],
            rankNoBid: 'no buy orders',
            rankNoAsk: 'no sell orders',
            rankNoBidTip: 'Nobody has a buy order up right now, so you cannot sell instantly; counted as 0',
            rankNoAskTip: 'Nobody has a sell order up right now; using the buy order price',
            rankSellBid: 'Sell: instantly to buy orders',
            rankSellAsk: 'Sell: list at lowest ask',
            rankSellTip: 'Instant sell to buy orders is lower but immediate; listing at the lowest ask is higher but you wait for a buyer',
            rankPriceTime: t => `Market prices as of ${t}`,
            rankNoMarket: 'Market prices not loaded yet, try Refresh in a moment',
            rankNoData: 'Game data not loaded yet',
            rankNoLevel: ' (skill levels not loaded yet, "I can do" shows everything for now)',
            rankNote: 'Estimated with your current equipment, tea and house buffs. Sell price per the option above, inputs bought at ask, 4% tax deducted. Tea consumption not included. Niche items may have low trade volume.',
            rankEmpty: 'No actions match',
            rankProfitMode: 'Profit ranking', rankTargetMode: 'Target output ranking', rankSearch: 'Search outputs', rankChoose: 'Choose target item',
            rankQuantity: 'Amount to gain', rankRate: 'By output/hour', rankTargetCols: ['#','Action','Skill','Expected/action','Output/h','Actions needed','Time needed','Profit/h','XP/h'],
            rankTargetNote: 'Estimates use available current equipment, tea and house buffs. Direct skilling outputs, essence and rare drops only; random drops are not guaranteed. Eligibility is based on skill level, not materials or other unlocks.',
            rankTargetPick: 'Choose a target item to compare acquisition rates.', rankOpenAction: 'View action details when available on the current page', rankGoSkill: 'Skill page opened; select the action there.',
        },
    };
    function getLang() {
        let l = '';
        try { l = localStorage.getItem('i18nextLng') || ''; } catch (e) { /* 忽略 */ }
        l = (l || document.documentElement.lang || navigator.language || 'en').toLowerCase();
        return l.startsWith('zh') ? 'zh' : 'en';
    }
    const T = () => I18N[getLang()];

    /* ================= 1. 监听 WebSocket，拿技能经验和各类加成 =================
       和 MWITools 一样，劫持 MessageEvent.data 的 getter，游戏读消息时顺便解析一份 */
    const charData = { skills: {}, buffs: {}, src: {}, inv: {}, invVer: 0, invFull: false };
    window.__mwiActionEstimate = { charData };  // 调试用：控制台里可以看脚本记下的数据
    const seenEvents = new WeakSet();

    let myCharId = null;
    function ingest(msg) {
        if (!msg || typeof msg !== 'object') return;
        // 接收游戏最新的静态数据，不在启动时永久锁定旧缓存。
        if (msg.type === 'init_client_data' && msg.actionDetailMap) {
            // 先记住此刻旧缓存的内容；等游戏写入新缓存时才重新读取。
            try { clientDataRaw = localStorage.getItem('initClientData'); } catch (e) { /* 忽略 */ }
            setClientData(msg);
        }
        if (msg.type === 'init_character_data' && msg.character?.id != null) myCharId = msg.character.id;
        // 只认自己角色的技能数据：队伍、公会、查看别人资料时，消息里也可能带别人的技能
        const okType = !msg.type || msg.type === 'init_character_data' || msg.type === 'action_completed'
            || /skill/i.test(msg.type);
        const arr = okType ? (msg.characterSkills || msg.endCharacterSkills) : null;
        if (Array.isArray(arr)) {
            for (const s of arr) {
                if (!s || !s.skillHrid || typeof s.experience !== 'number') continue;
                if (myCharId != null && s.characterID != null && s.characterID !== myCharId) continue;
                charData.skills[s.skillHrid] = s.experience;
                charData.src[s.skillHrid] = { type: msg.type || '?', level: s.level, cid: s.characterID, t: Date.now() };
            }
        }
        // 背包：初始化时是完整列表，之后的消息只带变化的物品（带的是新的数量）
        const items = msg.characterItems || msg.endCharacterItems;
        if (Array.isArray(items)) {
            if (msg.characterItems && msg.type === 'init_character_data') { charData.inv = {}; charData.invFull = true; }
            for (const it of items) {
                if (!it || !it.itemHrid || (it.enhancementLevel || 0) !== 0) continue;
                if (it.itemLocationHrid && it.itemLocationHrid !== '/item_locations/inventory') continue;
                if (myCharId != null && it.characterID != null && it.characterID !== myCharId) continue;
                charData.inv[it.itemHrid] = it.count || 0;
            }
            charData.invVer++;
        }
        // communityActionTypeBuffsMap / houseActionTypeBuffsMap / consumableActionTypeBuffsMap / equipmentActionTypeBuffsMap ...
        for (const k of Object.keys(msg)) {
            if (k.endsWith('ActionTypeBuffsMap') && msg[k]) charData.buffs[k] = msg[k];
        }
    }

    try {
        const desc = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data');
        const origGet = desc.get;
        desc.get = function () {
            const data = origGet.call(this);
            try {
                if (!seenEvents.has(this) && this.currentTarget instanceof WebSocket
                    && typeof data === 'string' && data.charCodeAt(0) === 123 /* { */) {
                    seenEvents.add(this);
                    ingest(JSON.parse(data));
                }
            } catch (e) { /* 忽略 */ }
            return data;
        };
        Object.defineProperty(MessageEvent.prototype, 'data', desc);
    } catch (e) {
        LOG('WebSocket 监听失败，改用 React 状态', e);
    }

    /* ================= 2. React 状态兜底（和你给的参考脚本同一个办法） ================= */
    function getGameState() {
        try {
            const el = document.querySelector('[class^="GamePage"]');
            if (!el) return null;
            for (const k of Reflect.ownKeys(el)) {
                if (typeof k === 'string' && k.startsWith('__reactFiber$')) {
                    const st = el[k]?.return?.stateNode?.state;
                    if (st) return st;
                }
            }
        } catch (e) { /* 忽略 */ }
        return null;
    }

    function syncFromState() {
        const st = getGameState();
        if (!st) return;
        if (Object.keys(charData.skills).length === 0) {
            const sk = st.characterSkills || st.characterSkillMap;
            if (Array.isArray(sk)) sk.forEach(s => s?.skillHrid && (charData.skills[s.skillHrid] = s.experience));
            else if (sk instanceof Map) sk.forEach((v, k) => (charData.skills[k] = v?.experience ?? v));
            else if (sk && typeof sk === 'object') Object.entries(sk).forEach(([k, v]) => (charData.skills[k] = v?.experience ?? v));
        }
        for (const k of Object.keys(st)) {
            if (k.endsWith('ActionTypeBuffsMap') && st[k] && !charData.buffs[k]) charData.buffs[k] = st[k];
        }
    }

    /* ================= 3. 游戏静态数据（行动、物品、经验表） ================= */
    let clientData = null, clientDataRaw = null, clientDataCheckedAt = 0, clientDataVersion = 0;
    function setClientData(data) {
        if (!data?.actionDetailMap || !Object.keys(data.actionDetailMap).length) return false;
        clientData = data;
        clientDataVersion++;
        return true;
    }
    function getClientData(force = false) {
        // document-start 时 localStorage 可能还是上一版本。定期核对原始数据，
        // 只有内容变化才重新解析；服务器的新数据到来后也会使旧渲染失效。
        const now = Date.now();
        if (!force && now - clientDataCheckedAt < 1000) return clientData;
        clientDataCheckedAt = now;
        let raw;
        try { raw = localStorage.getItem('initClientData'); } catch (e) { return clientData; }
        if (!raw || raw === clientDataRaw) return clientData;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (e) {
            try { parsed = JSON.parse(LZString.decompressFromUTF16(raw)); } catch (e2) { /* 忽略 */ }
        }
        if (setClientData(parsed)) clientDataRaw = raw;
        return clientData;
    }

    /* ================= 4. 市场价 ================= */
    const MARKET_KEY = 'mwi_action_estimate_market';
    let market = null;
    let marketLoading = false;
    let marketTime = 0;

    function loadMarket() {
        if (marketLoading) return;
        try {
            const c = JSON.parse(localStorage.getItem(MARKET_KEY) || 'null');
            if (c && Date.now() - c.ts < CONFIG.marketCacheMinutes * 60e3) { market = c.data; marketTime = c.mts || c.ts; return; }
            if (c && !market) { market = c.data; marketTime = c.mts || c.ts; } // 先用旧的，后台刷新
        } catch (e) { /* 忽略 */ }
        marketLoading = true;
        fetch(location.origin + '/game_data/marketplace.json', { cache: 'no-store' })
            .then(r => r.json())
            .then(j => {
                if (j && j.marketData) {
                    market = j.marketData;
                    marketTime = j.timestamp ? j.timestamp * 1000 : Date.now();
                    localStorage.setItem(MARKET_KEY, JSON.stringify({ ts: Date.now(), mts: marketTime, data: market }));
                }
            })
            .catch(e => LOG('市场价获取失败', e))
            .finally(() => { marketLoading = false; });
    }

    function price(hrid, side) {
        if (hrid === '/items/coin') return 1;
        const e = market?.[hrid]?.['0'];
        if (!e) return 0;
        const pick = s => (s === 'bid' ? e.b : e.a);
        let p = pick(side);
        if (p == null || p < 0) {
            // 卖：没有买单就卖不掉，算 0（以前会退回用卖单价，冷门物品会被挂得离谱的卖单价撑得很高）
            if (side === 'bid') return 0;
            p = pick('bid');
        }
        return p > 0 ? p : 0;
    }

    /* ================= 名字缓存：从游戏界面上学中文名，排行里用 ================= */
    const NAME_KEY = 'mwi_action_estimate_names';
    let nameCache = { a: {}, i: {} };
    try { nameCache = Object.assign(nameCache, JSON.parse(localStorage.getItem(NAME_KEY) || '{}')); } catch (e) { /* 忽略 */ }
    let nameDirty = false;
    function learnName(kind, hrid, name) {
        if (getLang() !== 'zh' || !hrid || !name || nameCache[kind][hrid] === name) return;
        if (!/[\u4e00-\u9fa5]/.test(name)) return;
        nameCache[kind][hrid] = name;
        nameDirty = true;
    }
    function saveNames() {
        if (!nameDirty) return;
        nameDirty = false;
        try { localStorage.setItem(NAME_KEY, JSON.stringify(nameCache)); } catch (e) { /* 忽略 */ }
    }
    // 游戏行动格里的 sprite 标识比中文翻译和面板产物更稳定。
    const spriteHref = u => u?.getAttribute('href') || u?.getAttribute('xlink:href') || '';
    const normalizedName = s => String(s || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    function activeSkillType() {
        const href = spriteHref(document.querySelector('[class*="NavigationBar_active"] use'));
        return href.includes('skills_sprite') && href.includes('#')
            ? '/action_types/' + href.split('#').pop() : null;
    }
    function tileActions(tile, cd, type) {
        const href = spriteHref(tile.querySelector('use'));
        if (!href.includes('#') || !/(?:actions|items)_sprite/.test(href)) return [];
        const id = href.split('#').pop();
        return Object.values(cd.actionDetailMap).filter(a =>
            a.hrid?.endsWith('/' + id) && (!type || a.type === type));
    }
    const rankActionIcons=new Map(), rankSprites=new Map();
    function harvestTiles(cd) {
        if (!cd?.actionDetailMap) return;
        const type = activeSkillType();
        document.querySelectorAll('[class*="SkillAction_skillAction"]').forEach(tile => {
            const name = tile.querySelector('[class*="SkillAction_name"]')?.textContent?.trim();
            if (!name) return;
            const candidates = tileActions(tile, cd, type);
            if (candidates.length === 1) {
                const href=spriteHref(tile.querySelector('use'));
                if(href)rankActionIcons.set(candidates[0].hrid,href);
                if(getLang()==='zh')learnName('a', candidates[0].hrid, name);
            }
        });
    }

    function hasBid(hrid) {
        if (hrid === '/items/coin') return true;
        const b = market?.[hrid]?.['0']?.b;
        return b != null && b > 0;
    }

    /* ================= 游戏自己的翻译：名字跟着游戏语言走 ================= */
    /* 游戏的中文翻译打包在某个 static/js/*.chunk.js 里，形如 "/items/giant_pouch":"巨大袋子"
       直接下载这个文件，把 "/items/..."、"/actions/..."、"/action_types/..." 的中文名提取出来，缓存到本地 */
    const ZH_KEY = 'mwi_action_estimate_zh_names_v2';
    let zhNames = null, zhLoading = false, zhFailedAt = 0;
    function loadZhNames() {
        if (zhNames || zhLoading || Date.now() - zhFailedAt < 60e3) return;
        const srcs = [...document.scripts].map(x => x.src).filter(u => u && u.startsWith(location.origin) && /\.js(\?|$)/.test(u));
        if (!srcs.length) return;
        try {
            const c = JSON.parse(localStorage.getItem(ZH_KEY) || 'null');
            if (c && srcs.includes(c.src) && c.map) { zhNames = c.map; return; }
        } catch (e) { /* 忽略 */ }
        zhLoading = true;
        (async () => {
            // 先试 main 以外的 chunk（翻译不在 main 里），最后才试 main
            srcs.sort((x, y) => /main\./.test(x) - /main\./.test(y));
            for (const src of srcs) {
                let txt;
                try { txt = await (await fetch(src)).text(); } catch (e) { continue; }
                const map = {}, len = {};
                const re = /"(\/(?:items|actions|action_types|action_categories)\/[a-z0-9_\/]+)":"((?:[^"\\]|\\.){1,200}?)"/g;
                let m;
                while ((m = re.exec(txt))) {
                    let v;
                    try { v = JSON.parse('"' + m[2] + '"'); } catch (e) { continue; }
                    if (!/[一-龥]/.test(v)) continue;
                    // 同一个 key 可能同时出现在"名字表"和"描述表"里，名字更短，取最短的
                    if (!(m[1] in map) || v.length < len[m[1]]) { map[m[1]] = v; len[m[1]] = v.length; }
                }
                if (Object.keys(map).length > 50) {
                    zhNames = map;
                    LOG('读到游戏中文名', Object.keys(map).length, '个，来自', src);
                    setTimeout(() => { try { renderRank(); } catch (e) { /* 忽略 */ } }, 0);
                    try { localStorage.setItem(ZH_KEY, JSON.stringify({ src, map })); } catch (e) { /* 忽略 */ }
                    break;
                }
            }
            if (!zhNames) { zhFailedAt = Date.now(); LOG('没找到游戏的中文翻译文件'); }
        })().finally(() => { zhLoading = false; });
    }
    function trFlat() {
        if (getLang() !== 'zh') return null;
        loadZhNames();
        return zhNames;
    }
    const trItem = h => trFlat()?.[h] || (getLang() === 'zh' ? nameCache.i[h] : null) || null;
    const trAction = h => trFlat()?.[h] || (getLang() === 'zh' ? nameCache.a[h] : null) || null;
    const trType = h => trFlat()?.[h] || null;

    /* ================= 5. 计算 ================= */
    function buffSum(actionTypeHrid, typeHrid) {
        let s = 0;
        for (const map of Object.values(charData.buffs)) {
            const arr = map?.[actionTypeHrid];
            if (!Array.isArray(arr)) continue;
            for (const b of arr) if (b && b.typeHrid === typeHrid) s += b.flatBoost || 0;
        }
        return s;
    }

    /* 左边导航栏上显示的技能等级和进度，比如 "挤奶 0.20% 90"
       用它来核对脚本记下的经验，对不上就以导航栏为准 */
    function readNavSkills() {
        const out = {};
        // 每个技能一行：展开时是 "挤奶0.20%90"，收起时是 "Milking90"，有加成时末尾是 "+3"
        document.querySelectorAll('[class*="NavigationBar_navigationLink"]').forEach(link => {
            const u = link.querySelector('use');
            const href = u ? (u.getAttribute('href') || u.getAttribute('xlink:href') || '') : '';
            if (!href.includes('skills_sprite')) return;
            const id = href.slice(href.lastIndexOf('#') + 1);
            const m = (link.textContent || '').trim().match(/(?:([\d.]+)\s*%)?\s*(\d+)(?:\s*\+\s*\d+)?\s*$/);
            if (id && m) out['/skills/' + id] = { pct: m[1] != null ? parseFloat(m[1]) / 100 : null, lv: parseInt(m[2], 10) };
        });
        return out;
    }
    window.__mwiActionEstimate.readNavSkills = readNavSkills;
    const mismatchLogged = {};
    let navCache = { t: 0, v: {} };
    function skillExp(skillHrid, table) {
        if (Date.now() - navCache.t > 1000) navCache = { t: Date.now(), v: readNavSkills() };
        const nav = navCache.v[skillHrid];
        const exp = charData.skills[skillHrid];
        if (!nav || !table || table[nav.lv] == null) return exp;
        if (exp != null && levelFromExp(exp, table).lv === nav.lv) return exp; // 一致，用精确值
        if (exp != null && !mismatchLogged[skillHrid]) {
            mismatchLogged[skillHrid] = true;
            LOG('等级对不上，改用导航栏', skillHrid, '脚本记的经验', exp, '→ Lv', levelFromExp(exp, table).lv, '导航栏 Lv', nav.lv, '来源', charData.src[skillHrid]);
        }
        const lo = table[nav.lv], hi = table[nav.lv + 1] ?? lo;
        return lo + (nav.pct ?? 0) * (hi - lo);
    }

    function levelFromExp(exp, table) {
        let lv = 1;
        for (let i = 1; i < table.length; i++) { if (table[i] <= exp) lv = i; else break; }
        const cur = table[lv], next = table[lv + 1];
        const pct = next != null ? (exp - cur) / (next - cur) : 1;
        return { lv, pct };
    }

    // 从面板读一行的值，比如 "持续时间" -> "11.43s"
    function readRow(panel, labels) {
        for (const el of panel.querySelectorAll('div, span')) {
            if (el.children.length) continue;
            const t = el.textContent.trim();
            if (labels.includes(t)) {
                const v = el.nextElementSibling || el.parentElement?.nextElementSibling;
                if (v) return v.textContent.trim();
            }
        }
        return null;
    }

    // "需要" 那一栏里只看以 "Lv." 开头的那一小段文字，免得和后面的材料数量连在一起
    function readReqLevel(panel) {
        for (const el of panel.querySelectorAll('div, span')) {
            if (el.children.length || !['需要', 'Requires'].includes(el.textContent.trim())) continue;
            const v = el.nextElementSibling || el.parentElement?.nextElementSibling;
            if (!v) break;
            // 找第一个以 "Lv." 开头的文字节点（只看这一段文字本身）
            const w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT);
            let n, txt = '';
            while ((n = w.nextNode())) { if (/^\s*Lv\./i.test(n.textContent)) { txt = n.textContent; break; } }
            const m = txt.match(/Lv\.?\s*(\d+)/i);
            return m ? parseInt(m[1], 10) : NaN;
        }
        return NaN;
    }

    function parseDuration(text) {
        if (!text) return null;
        let sec = 0, ok = false;
        const re = /([\d.]+)\s*(h|m|s)/gi;
        let m;
        while ((m = re.exec(text))) {
            ok = true;
            const n = parseFloat(m[1]);
            sec += m[2].toLowerCase() === 'h' ? n * 3600 : m[2].toLowerCase() === 'm' ? n * 60 : n;
        }
        return ok && sec > 0 ? sec : null;
    }

    function parsePercent(text) {
        if (!text) return null;
        const m = text.match(/([+-]?[\d.]+)\s*%/);
        return m ? parseFloat(m[1]) / 100 : null;
    }

    function findActionHrid(panel, cd) {
        const isAct = v => typeof v === 'string' && !!cd.actionDetailMap[v];

        // 0. 先按面板标题对行动名（游戏中文名或英文名），对上就不用猜了
        const title = panel.querySelector('[class*="SkillActionDetail_name"]')?.textContent?.trim();
        const activeType = activeSkillType();
        const activeSkill = activeType?.split('/').pop();
        const reqLv = readReqLevel(panel);
        const inScope = a => !activeType || a.type === activeType;
        const unique = candidates => {
            const matches = candidates.filter(a => inScope(a) &&
                (!Number.isFinite(reqLv) || a.levelRequirement?.level == null || a.levelRequirement.level === reqLv));
            return matches.length === 1 ? matches[0].hrid : null;
        };
        if (title) {
            const name = normalizedName(title);
            // 先用当前技能页行动格的实际标识：即使新版中文名还没提取，
            // 或者多个行动有相同的主要产物，也能找到准确的行动。
            const matchingTiles = [...document.querySelectorAll('[class*="SkillAction_skillAction"]')]
                .filter(tile => normalizedName(tile.querySelector('[class*="SkillAction_name"]')?.textContent) === name);
            const tileMatches = new Set(matchingTiles.flatMap(tile => tileActions(tile, cd, activeType).map(a => a.hrid)));
            const byTile = unique([...tileMatches].map(h => cd.actionDetailMap[h]));
            if (byTile) return byTile;
            const byName = unique(Object.values(cd.actionDetailMap).filter(a =>
                normalizedName(a.name) === name || normalizedName(nameCache.a[a.hrid]) === name ||
                normalizedName(trAction(a.hrid)) === name));
            if (byName) return byName;
            // 专用行动图标存在但当前数据没有相应行动时，不猜成旧行动。
            if (matchingTiles.some(tile => spriteHref(tile.querySelector('use')).includes('actions_sprite')) &&
                tileMatches.size === 0) return null;
        }

        // 面板里出现的物品图标，比如 #holy_milk -> /items/holy_milk
        // 只看游戏自己的部分：别的 mod 加进来的东西（比如"本次生产摘要"里加工茶产出的奶酪）不算
        const icons = new Set();
        panel.querySelectorAll('use').forEach(u => {
            if (u.closest('[class*="mwi-"], .mwi-action-estimate')) return;
            const h = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
            const i = h.lastIndexOf('#');
            if (i >= 0 && h.includes('items_sprite')) icons.add('/items/' + h.slice(i + 1));
        });

        // 给每个行动打分：产出必须都在面板上，原料也要对得上，等级要求一致加分
        const score = a => {
            const outs = [...(a.outputItems || []), ...(a.dropTable || [])].map(x => x.itemHrid);
            if (!inScope(a) || (Number.isFinite(reqLv) && a.levelRequirement?.level != null && a.levelRequirement.level !== reqLv)) return -1;
            if (!outs.length || !outs.some(h => icons.has(h))) return -1;
            // 新行动可能有条件掉落，面板不一定显示完整掉落表。
            if (!outs.every(h => icons.has(h)) && !propCands.has(a.hrid)) return -1;
            const ins = (a.inputItems || []).map(x => x.itemHrid);
            if (!ins.every(h => icons.has(h))) return -1;
            let sc = outs.length * 2 + ins.length + (a.upgradeItemHrid && icons.has(a.upgradeItemHrid) ? 1 : 0);
            if (reqLv) sc += a.levelRequirement?.level === reqLv ? 5 : -5;
            if (activeSkill && a.type === '/action_types/' + activeSkill) sc += 3;
            return sc;
        };

        // React props 里出现的 /actions/xxx 只当"候选"，必须和面板图标对得上才算
        // （之前直接用第一个找到的，会拿到正在进行的别的行动）
        const propCands = new Set();
        const scan = (obj, depth) => {
            if (!obj || typeof obj !== 'object' || depth > 2 || obj.$$typeof || obj instanceof Node) return;
            let entries;
            try { entries = obj instanceof Map ? [...obj.entries()] : Object.entries(obj); } catch (e) { return; }
            if (entries.length > 300) return;
            for (const [k, v] of entries) {
                if (k === 'children' || (typeof k === 'string' && k.startsWith('_'))) continue;
                if (isAct(v)) propCands.add(v);
                else if (v && typeof v === 'object') scan(v, depth + 1);
            }
        };
        const key = Object.keys(panel).find(k => k.startsWith('__reactFiber$'));
        let f = key ? panel[key] : null;
        for (let i = 0; f && i < 40; i++, f = f.return) scan(f.memoizedProps, 0);

        function bestMatch(actions) {
            let bestScore = 0, winners = [];
            for (const a of actions) {
                const sc = score(a);
                if (sc > bestScore) { bestScore = sc; winners = [a.hrid]; }
                else if (sc === bestScore && sc > 0) winners.push(a.hrid);
            }
            return winners.length === 1 ? winners[0] : null;
        }
        const best = bestMatch([...propCands].map(h => cd.actionDetailMap[h])) ||
            bestMatch(Object.values(cd.actionDetailMap));
        if (best) return best;

        LOG('识别失败，面板图标：', [...icons], '需要等级：', reqLv, 'props 候选：', [...propCands]);
        return null;
    }

    function parseNum(t) {
        const m = String(t).replace(/,/g, '').trim().match(/^([\d.]+)\s*([KMB])?$/i);
        if (!m) return null;
        return parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1);
    }
    // 面板"需要"那几行：  拥有数 / 每次消耗  [物品图标]
    function panelOwned(panel) {
        const out = {};
        panel.querySelectorAll('div, span').forEach(el => {
            if (el.children.length || el.closest('[class*="mwi-"], .mwi-action-estimate')) return;
            const m = el.textContent.trim().match(/^([\d.,]+\s*[KMB]?)\s*\/\s*[\d.,]+\s*[KMB]?$/i);
            if (!m) return;
            let row = el.parentElement;
            for (let i = 0; row && i < 3; i++, row = row.parentElement) {
                const u = row.querySelector('use');
                if (!u) continue;
                const h = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
                const n = parseNum(m[1]);
                if (n != null) out['/items/' + h.slice(h.lastIndexOf('#') + 1)] = n;
                break;
            }
        });
        return out;
    }

    // One raw-data calculation for the estimate panel, target ranking and target quantity script.
    function expectedParts(act, respectConfig=false) {
        const type=act.type, result=[];
        const gathering=buffSum(type,'/buff_types/gathering'), gourmet=buffSum(type,'/buff_types/gourmet');
        const essFind=buffSum(type,'/buff_types/essence_find'), rareFind=buffSum(type,'/buff_types/rare_find');
        const add=(h,kind,amount,p)=>{
            if(h&&Number.isFinite(amount)&&amount>0&&Number.isFinite(p)&&p>0)
                result.push({h,kind,amount,p});
        };
        for(const o of act.outputItems||[])add(o.itemHrid,'main',o.count*(1+gourmet),1);
        for(const d of act.dropTable||[])add(d.itemHrid,'main',(d.minCount+d.maxCount)/2*(1+gathering),d.dropRate);
        if(!respectConfig||CONFIG.includeEssence)for(const d of act.essenceDropTable||[])add(d.itemHrid,'essence',(d.minCount+d.maxCount)/2,d.dropRate*(1+essFind));
        if(!respectConfig||CONFIG.includeRare)for(const d of act.rareDropTable||[])add(d.itemHrid,'rare',(d.minCount+d.maxCount)/2,d.dropRate*(1+rareFind));
        return result;
    }
    function expectedOutputs(act,respectConfig=false){
        const result=Object.create(null);
        for(const p of expectedParts(act,respectConfig))result[p.h]=(result[p.h]||0)+p.amount*p.p;
        return result;
    }
    const panelYieldCache=new WeakMap();
    // Optional read-only integration. The target script verifies the raw output against the visible panel
    // before using it; when this script is absent it can still use displayed values.
    window.__mwiActionEstimate.getPanelOutputModel = panel => {
        const cd=getClientData(); if(!cd?.actionDetailMap||!panel?.isConnected)return null;
        syncFromState();
        const title=panel.querySelector('[class*="SkillActionDetail_name"]')?.textContent?.trim();
        const old=panelYieldCache.get(panel),type=activeSkillType();
        let hrid=old&&old.title===title&&old.type===type&&old.version===clientDataVersion?old.hrid:findActionHrid(panel,cd);
        if(!hrid)return null;
        panelYieldCache.set(panel,{title,type,version:clientDataVersion,hrid});
        const act=cd.actionDetailMap[hrid];
        return act?{hrid,parts:expectedParts(act)}:null;
    };

    function compute(panel, count) {
        const cd = getClientData();
        if (!cd?.actionDetailMap) return { err: T().waitData };
        const hrid = findActionHrid(panel, cd);
        const act = hrid && cd.actionDetailMap[hrid];
        if (!act) return { err: T().noAction };

        const type = act.type;
        const skillHrid = act.experienceGain?.skillHrid;
        const table = cd.levelExperienceTable;
        const curExp = skillExp(skillHrid, table);
        const curLv = curExp != null && table ? levelFromExp(curExp, table).lv : null;

        // 时间：优先读面板上显示的，读不到再估算
        let dur = parseDuration(readRow(panel, ['持续时间', '行动时间', 'Duration']));
        if (!dur) dur = (act.baseTimeCost || 0) / 1e9 / (1 + buffSum(type, '/buff_types/action_speed'));
        let eff = parsePercent(readRow(panel, ['当前效率', '效率', 'Efficiency']));
        if (eff == null) {
            const lvBonus = curLv != null ? Math.max(0, curLv - (act.levelRequirement?.level || 0)) * 0.01 : 0;
            eff = lvBonus + buffSum(type, '/buff_types/efficiency');
        }
        if (!dur) return { err: T().noDuration };

        const actionsPerHour = 3600 / dur * (1 + eff);
        const xpPer = (act.experienceGain?.value || 0) * (1 + buffSum(type, '/buff_types/wisdom'));

        // 每次行动的期望产出与消耗
        const outs = expectedOutputs(act, true);
        const artisan = buffSum(type, '/buff_types/artisan');

        const ins = {};
        (act.inputItems || []).forEach(i => (ins[i.itemHrid] = (ins[i.itemHrid] || 0) + i.count * (1 - artisan)));
        if (act.upgradeItemHrid) ins[act.upgradeItemHrid] = (ins[act.upgradeItemHrid] || 0) + 1;

        let grossPer = 0, costPer = 0;
        const lines = [];
        const shown = {};
        panel.querySelectorAll('use').forEach(u => {
            const href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
            const i = href.lastIndexOf('#');
            const t = u.closest('svg')?.parentElement?.textContent?.trim();
            if (i >= 0 && t && t.length <= 20 && !/^[\d.~%\s-]+$/.test(t)) shown['/items/' + href.slice(i + 1)] = t;
        });
        Object.entries(shown).forEach(([h, n]) => learnName('i', h, n));
        const itemName = h => trItem(h) || shown[h] || cd.itemDetailMap?.[h]?.name || h.replace('/items/', '');
        for (const [h, n] of Object.entries(outs)) {
            const v = n * price(h, CONFIG.sellSide);
            grossPer += v;
            lines.push({ h, n, v, name: itemName(h) });
        }
        for (const [h, n] of Object.entries(ins)) costPer += n * price(h, CONFIG.buySide);

        const netPer = grossPer * (1 - CONFIG.marketTax) - costPer;
        const valuePer = grossPer * (1 - CONFIG.marketTax);

        // 次数是无限、但要消耗材料：按把现有材料用完来算
        let auto = null;
        if (!count && Object.keys(ins).length) {
            const dom = panelOwned(panel);
            let max = Infinity, missing = false;
            for (const [h, per] of Object.entries(ins)) {
                const owned = charData.inv[h] != null ? charData.inv[h] : (dom[h] != null ? dom[h] : (charData.invFull ? 0 : null));
                if (owned == null) { missing = true; break; }
                if (per > 0) max = Math.min(max, owned / per);
            }
            if (!missing && isFinite(max)) {
                count = Math.floor(max);
                auto = { count };
            }
        }
        const res = {
            hrid,
            hasMarket: !!market,
            perHour: netPer * actionsPerHour,
            valuePerHour: valuePer * actionsPerHour,
            grossPerHour: grossPer * actionsPerHour,
            costPerHour: costPer * actionsPerHour,
            lines,
            hasInputs: Object.keys(ins).length > 0,
            auto,
        };

        if (count) {
            res.count = count;
            res.hours = count / actionsPerHour;
            res.totalXp = xpPer * count;
            res.gross = grossPer * count;
            res.net = netPer * count;
            res.value = valuePer * count;
            res.cost = costPer * count;
            res.lines = lines.map(l => ({ ...l, n: l.n * count, v: l.v * count }));
            if (curExp != null && table) {
                res.before = levelFromExp(curExp, table);
                res.after = levelFromExp(curExp + res.totalXp, table);
            }
        }
        return res;
    }

    /* ================= 6. 显示 ================= */
    function fmt(n) {
        const a = Math.abs(n);
        if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
        if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
        if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
        return n.toFixed(a < 10 ? 2 : 0);
    }
    const pct = p => (p * 100).toFixed(1) + '%';
    const fmt0 = n => n >= 1e4 ? fmt(n) : String(Math.round(n));
    function fmtHours(h) {
        if (!isFinite(h)) return '∞';
        const m = Math.round(h * 60);
        return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
    }

    function getCountInput(panel) {
        return panel.querySelector('[class*="maxActionCountInput"] input') || panel.querySelector('input');
    }

    function readCount(input) {
        const v = (input?.value || '').replace(/,/g, '').trim();
        if (!v || v.includes('∞')) return null; // 无限
        const n = parseFloat(v);
        return n > 0 && isFinite(n) ? n : null;
    }

    // 找到"耗时 xxx"那段文字（别的 mod 加的）
    function findTimeEl(panel, box) {
        for (const el of panel.querySelectorAll('div, span')) {
            if (el.children.length || box.contains(el)) continue;
            if (!/^(耗时|Time)/.test(el.textContent.trim())) continue;
            // 往上爬到整个"耗时 xxx"的外层，但不能包住输入框
            let t = el;
            while (t.parentElement && !t.parentElement.querySelector('input')
                && /^(耗时|Time)/.test(t.parentElement.textContent.trim())) t = t.parentElement;
            return t;
        }
        return null;
    }

    // 找某个标签文字本身（比如"持续时间"）
    function findLabel(panel, labels, box) {
        for (const el of panel.querySelectorAll('div, span')) {
            if (el.children.length || box.contains(el)) continue;
            if (labels.includes(el.textContent.trim())) return el;
        }
        return null;
    }

    // 放在"持续时间"到"采集"之间那一段，右边的空白处
    // 不依赖面板的行结构：只看这段高度里，左边的文字/图标最右到哪
    function placeBeside(panel, box, input) {
        const label = findLabel(panel, ['持续时间', '行动时间', 'Duration'], box);
        if (!label || !input) return false;

        if (getComputedStyle(panel).position === 'static') panel.style.position = 'relative';
        if (box.parentElement !== panel) panel.appendChild(box);

        const top = label.getBoundingClientRect().top;
        const bottom = input.getBoundingClientRect().top - 2;
        if (bottom <= top) return false;

        let right = label.getBoundingClientRect().right;
        const inBand = rc => rc.height > 0 && (rc.top + rc.bottom) / 2 > top && (rc.top + rc.bottom) / 2 < bottom;
        const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
            if (!n.textContent.trim() || box.contains(n)) continue;
            const r = document.createRange();
            r.selectNodeContents(n);
            const rc = r.getBoundingClientRect();
            if (inBand(rc)) right = Math.max(right, rc.right);
        }
        panel.querySelectorAll('svg, img').forEach(el => {
            if (box.contains(el)) return;
            const rc = el.getBoundingClientRect();
            if (inBand(rc)) right = Math.max(right, rc.right);
        });

        const pr = panel.getBoundingClientRect();
        Object.assign(box.style, {
            position: 'absolute',
            top: (top - pr.top + panel.scrollTop) + 'px',
            left: (right - pr.left + 20) + 'px',
            right: '14px',
            margin: '0', flexBasis: '', zIndex: '1', textAlign: 'left',
        });
        return true;
    }

    // 放不到右边空白处时：放在"耗时"后面；再不行就放在采集那一行下面
    function ensureBox(panel, input) {
        let box = panel.querySelector('.mwi-action-estimate');
        if (!box) {
            box = document.createElement('div');
            box.className = 'mwi-action-estimate';
            box.style.cssText = `font-size:12px;line-height:1.5;color:${CONFIG.color};padding:2px 8px;border-left:2px solid ${CONFIG.color};box-sizing:border-box;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
        }
        if (!panel.dataset.mwiInline && placeBeside(panel, box, input)) return box;
        // 放不下时：放到面板最底部，不会被按钮挡住
        Object.assign(box.style, { position: '', top: '', left: '', right: '', zIndex: '', textAlign: 'left', flexBasis: '', margin: '8px 0 2px' });
        if (box.parentElement !== panel || panel.lastElementChild !== box) panel.appendChild(box);
        return box;
    }

    // 先试右边空白（12px → 11px），都放不下再放到面板底部
    function fitBox(panel, box, input) {
        const overflow = () => box.style.position === 'absolute'
            && (box.getBoundingClientRect().bottom > input.getBoundingClientRect().top - 2 || box.scrollWidth > box.clientWidth + 1);
        delete panel.dataset.mwiInline;
        box.style.fontSize = '12px';
        ensureBox(panel, input);
        if (!overflow()) return;
        box.style.fontSize = '11px';
        if (!overflow()) return;
        box.style.fontSize = '12px';
        panel.dataset.mwiInline = '1';
        ensureBox(panel, input);
    }

    const lastSig = new WeakMap();

    function render(panel) {
        const input = getCountInput(panel);
        if (!input) return;
        const count = readCount(input);
        const box = ensureBox(panel, input);
        const name = panel.querySelector('[class*="SkillActionDetail_name"]')?.textContent || '';
        getClientData();
        const sig = [getLang(), name, count, clientDataVersion, marketTime, !!zhNames,
            JSON.stringify(charData.skills), JSON.stringify(charData.buffs), charData.invVer].join('|');
        if (lastSig.get(panel) === sig && box.innerHTML) return;
        lastSig.set(panel, sig);

        const r = compute(panel, count);
        if (r.err) {
            box.textContent = r.err;
            // 数据可能刚好在游戏更新、切换角色或翻译加载中，稍后重新识别。
            setTimeout(() => { if (lastSig.get(panel) === sig) lastSig.delete(panel); }, 2000);
            return;
        }
        learnName('a', r.hrid, name.trim());

        const t = T();
        const html = [];
        const cnt = count || (r.auto && r.auto.count);
        if (r.auto) html.push(r.auto.count > 0 ? t.autoCount(fmt0(r.auto.count), fmtHours(r.hours)) : t.noMaterials);
        if (cnt) {
            if (r.before && r.after) {
                const up = r.after.lv - r.before.lv;
                const a = `Lv.${r.before.lv}`;
                const b = `<b>Lv.${r.after.lv}</b> (${pct(r.after.pct)})`;
                html.push(t.levelAfter(a, b) + (up > 0 ? ` <b>${t.levelUp(up)}</b>` : '') + t.xpSuffix(fmt(r.totalXp)));
            } else {
                html.push(t.noSkillExp(fmt(r.totalXp)));
            }
        } else if (!r.auto) {
            html.push(t.unlimited);
        }

        const link = ` <a class="mwi-rank-open" title="${esc(t.rankBtn)}" style="color:#7ab8ff;cursor:pointer;text-decoration:none;">📊</a>`;
        if (!r.hasMarket) {
            html.push(t.marketLoading + link);
        } else {
            if (cnt) html.push(r.hasInputs ? t.valueBoth(fmt(r.value), fmt(r.net)) : t.totalValue(fmt(r.value)));
            html.push((r.hasInputs ? t.perHourBoth(fmt(r.valuePerHour), fmt(r.perHour)) : t.perHour(fmt(r.valuePerHour))) + link);
        }
        box.innerHTML = html.join('<br>');
        fitBox(panel, box, input);

        // 鼠标悬停看明细
        box.title = r.lines
            .sort((a, b) => b.v - a.v)
            .map(l => `${l.name}  ×${l.n < 10 ? l.n.toFixed(3) : fmt(l.n)}  ≈ ${fmt(l.v)}`)
            .join('\n')
            + (cnt && r.hasMarket ? '\n\n' + t.gross(fmt(r.gross), r.hasInputs ? fmt(r.cost) : '', CONFIG.marketTax * 100) : '')
            + '\n\n' + t.priceNote(CONFIG.sellSide === 'bid');
    }

    /* ================= 8. 收益排行 ================= */
    const RANK_SKILLS = ['milking', 'foraging', 'woodcutting', 'cheesesmithing', 'crafting', 'tailoring', 'cooking', 'brewing'];
    const SKILL_ZH = { milking: '挤奶', foraging: '采摘', woodcutting: '伐木', cheesesmithing: '奶酪锻造', crafting: '制作', tailoring: '缝纫', cooking: '烹饪', brewing: '冲泡' };
    const RANK_PREF_KEY = 'mwi_action_estimate_rank_pref';
    let rankPref = { scope: 'can', skill: '', cat: '', sort: 'value', sell: 'bid', mode:'profit', target:'', quantity:'', targetSort:'rate', sortDir:'desc', targetSortDir:'desc', targetCategory:'', targetGroup:'' };
    try { rankPref = Object.assign(rankPref, JSON.parse(localStorage.getItem(RANK_PREF_KEY) || '{}')); } catch (e) { /* 忽略 */ }
    const saveRankPref = () => { try { localStorage.setItem(RANK_PREF_KEY, JSON.stringify(rankPref)); } catch (e) { /* 忽略 */ } };

    const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function skillLabel(cd, type) {
        const key = type.replace('/action_types/', '');
        const tr = trType(type);
        if (tr) return tr;
        if (getLang() === 'zh' && SKILL_ZH[key]) return SKILL_ZH[key];
        return cd.actionTypeDetailMap?.[type]?.name || key;
    }

    // 对所有采集/生产行动，按当前加成算每小时收益
    function catLabel(cd, hrid) {
        return trFlat()?.[hrid] || cd.actionCategoryDetailMap?.[hrid]?.name || hrid.split('/').pop().replace(/_/g, ' ');
    }
    // 某个技能下的分类（材料、脚部、手部……），按游戏里的顺序
    function catsOfSkill(cd, skillKey) {
        const set = new Set();
        for (const a of Object.values(cd.actionDetailMap)) {
            if (a.type === '/action_types/' + skillKey && a.category) set.add(a.category);
        }
        const idx = h => cd.actionCategoryDetailMap?.[h]?.sortIndex ?? 999;
        return [...set].sort((x, y) => idx(x) - idx(y));
    }

    function rankRows(cd, sellSide) {
        const table = cd.levelExperienceTable;
        const rows = [];
        for (const act of Object.values(cd.actionDetailMap)) {
            const key = (act.type || '').replace('/action_types/', '');
            if (!RANK_SKILLS.includes(key)) continue;
            const mainOuts = [...(act.outputItems || []), ...(act.dropTable || [])];
            if (!mainOuts.length || !act.baseTimeCost) continue;

            const type = act.type;
            const exp = skillExp(act.experienceGain?.skillHrid, table);
            const lv = exp != null && table ? levelFromExp(exp, table).lv : null;
            const req = act.levelRequirement?.level || 1;

            const dur = act.baseTimeCost / 1e9 / (1 + buffSum(type, '/buff_types/action_speed'));
            const eff = (lv != null ? Math.max(0, lv - req) * 0.01 : 0) + buffSum(type, '/buff_types/efficiency');
            const aph = 3600 / dur * (1 + eff);

            const artisan = buffSum(type, '/buff_types/artisan');
            const outputs=expectedOutputs(act);
            const valued=expectedOutputs(act,true);
            let gross=Object.entries(valued).reduce((sum,[h,q])=>sum+q*price(h,sellSide),0), cost=0;
            (act.inputItems || []).forEach(i => (cost += i.count * (1 - artisan) * price(i.itemHrid, CONFIG.buySide)));
            if (act.upgradeItemHrid) cost += price(act.upgradeItemHrid, CONFIG.buySide);

            const value = gross * (1 - CONFIG.marketTax);
            const iconItem = mainOuts[0].itemHrid;
            rows.push({
                hrid: act.hrid,
                name: trAction(act.hrid) || trItem(iconItem) || (getLang() === 'zh' ? (nameCache.a[act.hrid] || nameCache.i[iconItem]) : null) || act.name,
                noBid: sellSide === 'bid' && mainOuts.every(o => !hasBid(o.itemHrid)),
                noAsk: sellSide === 'ask' && mainOuts.every(o => !(market?.[o.itemHrid]?.['0']?.a > 0)),
                iconItem, outputs, aph,
                skillKey: key,
                cat: act.category || '',
                skill: skillLabel(cd, type),
                req, lv,
                can: lv == null ? null : lv >= req,
                hasInputs: !!((act.inputItems || []).length || act.upgradeItemHrid),
                value: value * aph,
                net: (value - cost) * aph,
                xp: (act.experienceGain?.value || 0) * (1 + buffSum(type, '/buff_types/wisdom')) * aph,
            });
        }
        return rows;
    }

    function registerRankSprite(href){
        if(!href)return;
        let url;try{url=new URL(href,location.origin);}catch{return;}
        if(url.origin!==location.origin)return;
        const m=url.pathname.match(/\/(actions|items)_sprite(?:[.-][a-z0-9_-]+)?\.svg$/i);
        if(!m)return;
        const id=url.hash.slice(1);url.hash='';
        const path=url.pathname+url.search;
        let rec=rankSprites.get(path);
        if(!rec){
            rec={type:m[1],ids:new Set()};rankSprites.set(path,rec);
            fetch(path).then(r=>r.ok?r.text():null).then(raw=>{
                if(!raw)return;
                const doc=new DOMParser().parseFromString(raw,'image/svg+xml');
                doc.querySelectorAll('[id]').forEach(e=>rec.ids.add(e.id));
                if(document.getElementById('mwi-rank-modal'))renderRank();
            }).catch(()=>{});
        }
        if(id)rec.ids.add(id);
    }
    let rankSpriteScan=false;
    function prepareRankIcons(){
        for(const u of document.querySelectorAll('use'))if(!u.closest('#mwi-rank-modal'))registerRankSprite(spriteHref(u));
        try{for(const e of performance.getEntriesByType('resource'))registerRankSprite(e.name);}catch{}
        if(!rankSpriteScan&&!Array.from(rankSprites.values()).some(x=>x.type==='actions')){
            rankSpriteScan=true;
            for(const script of document.scripts){
                if(!script.src?.startsWith(location.origin+'/'))continue;
                fetch(script.src).then(r=>r.ok?r.text():'').then(raw=>{
                    for(const name of new Set(raw.match(/(?:\/static\/media\/)?actions_sprite(?:[.-][a-z0-9_-]+)?\.svg/gi)||[]))
                        registerRankSprite(name.startsWith('/')?name:'/static/media/'+name);
                }).catch(()=>{});
            }
        }
    }
    function rankIconHref(row,cd){
        const learned=rankActionIcons.get(row.hrid);if(learned)return learned;
        const act=cd.actionDetailMap[row.hrid],ids=[row.hrid.split('/').pop(),act?.iconHrid?.split('/').pop()].filter(Boolean);
        for(const [path,rec] of rankSprites)if(rec.type==='actions')for(const id of ids)if(rec.ids.has(id))return path+'#'+id;
        const out=row.iconItem?.split('/').pop();
        for(const [path,rec] of rankSprites)if(rec.type==='items'&&rec.ids.has(out))return path+'#'+out;
        return '';
    }
    const rankItemName=(cd,h)=>trItem(h)||(getLang()==='zh'?nameCache.i[h]:null)||cd.itemDetailMap?.[h]?.name||h.split('/').pop();
    // Market-style picker: use the game's item categories and equipment slots.
    const RANK_ITEM_CATS={
        currency:['货币','Currency'],resource:['资源','Resources'],equipment:['装备','Equipment'],
        food:['食物','Food'],drink:['饮料','Drinks'],ability_book:['技能书','Ability books'],
        loot:['战利品','Loot'],scroll:['卷轴','Scrolls'],dungeon:['迷宫','Dungeon'],other:['其他','Other']
    };
    const RANK_ITEM_GROUPS={
        milk:['牛奶','Milk'],cheese:['奶酪','Cheese'],essence:['精华','Essence'],wood:['原木 / 木板','Wood'],
        textile:['纤维 / 皮革 / 布料','Textiles'],tea_leaf:['茶叶','Tea leaves'],coffee_bean:['咖啡豆','Coffee beans'],
        fruit:['水果 / 采摘物','Fruit / Forage'],stone:['石料 / 宝石','Stone / Gems'],
        tea:['茶','Tea'],coffee:['咖啡','Coffee'],other:['其他','Other'],
        head:['头部','Head'],body:['身体','Body'],legs:['腿部','Legs'],feet:['脚部','Feet'],hands:['手部','Hands'],
        main_hand:['主手','Main hand'],off_hand:['副手','Off hand'],two_hand:['双手','Two-hand'],ring:['戒指','Ring'],
        earrings:['耳环','Earrings'],neck:['项链','Neck'],pouch:['袋子','Pouch'],back:['背部','Back'],waist:['腰带','Waist'],tool:['工具','Tools']
    };
    const rankLastId=h=>String(h||'').split('/').pop();
    const rankLocalized=(map,key)=>map[key]?.[getLang()==='zh'?0:1];
    function rankItemCategory(cd,h){
        const cat=cd.itemDetailMap?.[h]?.categoryHrid;
        return typeof cat==='string'&&cat?cat:'/item_categories/other';
    }
    function rankItemCategoryName(cd,cat){
        return trFlat()?.[cat]||rankLocalized(RANK_ITEM_CATS,rankLastId(cat))||cd.itemCategoryDetailMap?.[cat]?.name||rankLastId(cat).replace(/_/g,' ');
    }
    function rankItemGroup(cd,h,cat){
        const item=cd.itemDetailMap?.[h],key=rankLastId(h),category=rankLastId(cat);
        if(category==='equipment'){
            const slot=rankLastId(item?.equipmentDetail?.type);
            return slot.endsWith('_tool')?'tool':slot||'other';
        }
        if(category==='drink')return /(?:^|_)tea$/.test(key)?'tea':/(?:^|_)coffee$/.test(key)?'coffee':'other';
        if(category!=='resource')return '';
        if(/(?:^|_)essence$/.test(key))return 'essence';
        if(/(?:^|_)milk$/.test(key))return 'milk';
        if(/(?:^|_)cheese$/.test(key))return 'cheese';
        if(/(?:^|_)(?:log|lumber|branch)$/.test(key))return 'wood';
        if(/(?:^|_)(?:fiber|fabric|hide|leather|cotton|silk|fur|fluff|wool|linen)$/.test(key))return 'textile';
        if(/(?:^|_)tea_leaf$/.test(key))return 'tea_leaf';
        if(/(?:^|_)coffee_bean$/.test(key))return 'coffee_bean';
        if(/(?:berry|apple|orange|plum|peach|grape|banana|cherry|mushroom|fruit|pear)$/.test(key))return 'fruit';
        if(/(?:stone|gem|meteorite|ore|crystal|amber|amethyst|ruby|sapphire|emerald|diamond|topaz)$/.test(key))return 'stone';
        return 'other';
    }
    function rankItemGroupName(cd,key){
        const id='/equipment_types/'+key;
        return rankLocalized(RANK_ITEM_GROUPS,key)||trFlat()?.[id]||cd.equipmentTypeDetailMap?.[id]?.name||key.replace(/_/g,' ');
    }
    function rankItemIcon(h,size=24){
        const id=rankLastId(h);
        for(const [path,rec] of rankSprites)if(rec.type==='items'&&rec.ids.has(id))
            return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" style="flex:none;vertical-align:middle;"><use href="'+esc(path+'#'+id)+'"></use></svg>';
        return '<span aria-hidden="true" style="width:'+size+'px;height:'+size+'px;display:inline-grid;place-items:center;flex:none;color:#8085a9;">◇</span>';
    }
    function rankTargetEntries(rows,cd){
        return [...new Set(rows.flatMap(r=>Object.keys(r.outputs).filter(h=>r.outputs[h]>0)))].map(h=>{
            const cat=rankItemCategory(cd,h);
            return {h,name:rankItemName(cd,h),cat,group:rankItemGroup(cd,h,cat)};
        }).sort((a,b)=>(cd.itemDetailMap?.[a.h]?.sortIndex??Number.MAX_SAFE_INTEGER)-(cd.itemDetailMap?.[b.h]?.sortIndex??Number.MAX_SAFE_INTEGER)||a.name.localeCompare(b.name,getLang()==='zh'?'zh-CN':'en'));
    }
    function rankTargetOptions(modal,rows,cd){
        const zh=getLang()==='zh',search=modal.querySelector('.mwi-rank-search').value.trim().toLowerCase();
        const select=modal.querySelector('.mwi-rank-target'),panel=modal.querySelector('.mwi-rank-picker');
        const entries=rankTargetEntries(rows,cd);
        const setHtml=(el,html)=>{if(el.dataset.html!==html){el.innerHTML=html;el.dataset.html=html;}};
        setHtml(select,(rankPref.target?rankItemIcon(rankPref.target)+'<span>'+esc(rankItemName(cd,rankPref.target))+'</span>':'<span>'+esc(T().rankChoose)+'</span>')+'<span style="margin-left:auto;">'+(modal.dataset.pickerOpen==='1'?'▴':'▾')+'</span>');
        select.setAttribute('aria-expanded',String(modal.dataset.pickerOpen==='1'));
        panel.style.display=modal.dataset.pickerOpen==='1'?'flex':'none';
        if(panel.style.display==='none')return;
        const categories=[...new Set(entries.map(e=>e.cat))].sort((a,b)=>(cd.itemCategoryDetailMap?.[a]?.sortIndex??999)-(cd.itemCategoryDetailMap?.[b]?.sortIndex??999)||rankItemCategoryName(cd,a).localeCompare(rankItemCategoryName(cd,b)));
        if(!categories.includes(rankPref.targetCategory)){
            const selected=entries.find(e=>e.h===rankPref.target);
            rankPref.targetCategory=selected?.cat||categories.find(c=>rankLastId(c)==='resource')||categories[0]||'';
            rankPref.targetGroup='';
        }
        const tab=(attr,key,label,active)=>'<button type="button" '+attr+'="'+esc(key)+'" aria-pressed="'+active+'" style="cursor:pointer;font:inherit;font-size:12px;border:1px solid '+(active?CONFIG.color:'#42486d')+';border-radius:4px;padding:4px 9px;background:'+(active?CONFIG.color:'#2a2e52')+';color:'+(active?'#181a33':'#ddd')+';">'+esc(label)+'</button>';
        setHtml(panel.querySelector('.mwi-rank-item-cats'),categories.map(c=>tab('data-item-cat',c,rankItemCategoryName(cd,c),!search&&c===rankPref.targetCategory)).join(''));
        const inCat=entries.filter(e=>e.cat===rankPref.targetCategory);
        const groups=[...new Set(inCat.map(e=>e.group).filter(Boolean))].sort((a,b)=>a==='other'?1:b==='other'?-1:rankItemGroupName(cd,a).localeCompare(rankItemGroupName(cd,b),zh?'zh-CN':'en'));
        if(!groups.includes(rankPref.targetGroup))rankPref.targetGroup='';
        const groupEl=panel.querySelector('.mwi-rank-item-groups');
        groupEl.style.display=!search&&groups.length>1?'flex':'none';
        setHtml(groupEl,tab('data-item-group','',zh?'全部':'All',!rankPref.targetGroup)+groups.map(g=>tab('data-item-group',g,rankItemGroupName(cd,g),g===rankPref.targetGroup)).join(''));
        const matches=search?entries.filter(e=>e.name.toLowerCase().includes(search)||e.h.toLowerCase().includes(search)):inCat.filter(e=>!rankPref.targetGroup||e.group===rankPref.targetGroup);
        const grid=panel.querySelector('.mwi-rank-item-grid');
        setHtml(grid,matches.length?matches.map(e=>'<button type="button" data-target-item="'+esc(e.h)+'" title="'+esc(e.name)+'" aria-pressed="'+(e.h===rankPref.target)+'" style="display:flex;align-items:center;gap:5px;min-width:0;padding:5px 6px;cursor:pointer;text-align:left;font:inherit;font-size:12px;color:#ddd;background:'+(e.h===rankPref.target?'#49415a':'#252944')+';border:1px solid '+(e.h===rankPref.target?CONFIG.color:'#353a5b')+';border-radius:4px;">'+rankItemIcon(e.h)+'<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+esc(e.name)+'</span></button>').join(''):'<span style="color:#aab0c8;padding:6px;grid-column:1/-1;">'+(zh?'没有符合条件的物品':'No matching items')+'</span>');
        panel.querySelector('.mwi-rank-item-count').textContent=(search?(zh?'搜索结果：':'Results: '):'')+matches.length+(zh?' 种物品':' items');
    }
    function rankQty(raw){const text=String(raw).trim();if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text))return null;const n=Number(text.replace(/,/g,''));return Number.isSafeInteger(n)&&n>0?n:null;}
    function rankCount(q,per){const n=Math.ceil(q/per);return q&&per>0&&Number.isSafeInteger(n)&&n>0?n:null;}
    function fmtYield(n){return Number.isFinite(n)&&n>0?n.toLocaleString(undefined,{maximumSignificantDigits:5}):'—';}
    // The rank number is derived from the current ordering; all data columns are sortable.
    const rankSortKeys=target=>target?[null,'name','skill','per','rate','count','hours','net','xp']:[null,'name','skill','value','net','xp'];
    const rankDefaultDir=key=>['name','skill','count','hours'].includes(key)?'asc':'desc';
    function rankSortState(target){
        const key=target?'targetSort':'sort',dir=target?'targetSortDir':'sortDir';
        const selected=rankSortKeys(target).includes(rankPref[key])&&rankPref[key]?rankPref[key]:target?'rate':'value';
        return {key,dir,selected,direction:rankPref[dir]==='asc'||rankPref[dir]==='desc'?rankPref[dir]:rankDefaultDir(selected)};
    }
    function rankSortRows(rows,key,direction,marketAvailable,locale){
        const compareText=(a,b)=>String(a??'').localeCompare(String(b??''),locale,{numeric:true,sensitivity:'base'});
        const missing=v=>v==null||(typeof v==='number'&&!Number.isFinite(v));
        const sign=direction==='asc'?1:-1;
        return rows.sort((a,b)=>{
            let cmp=0;
            if(key==='name')cmp=compareText(a.name,b.name);
            else if(key==='skill')cmp=compareText(a.skill,b.skill)||(a.req-b.req);
            else {
                const av=key==='net'&&!marketAvailable?null:a[key],bv=key==='net'&&!marketAvailable?null:b[key];
                // Missing data remains at the bottom in both directions.
                if(missing(av)!==missing(bv))return missing(av)?1:-1;
                if(!missing(av))cmp=av-bv;
            }
            return sign*cmp||compareText(a.name,b.name)||compareText(a.hrid,b.hrid);
        });
    }
    // Calendar-independent estimate: one month is 30 days, not a calendar date.
    function rankFormatDuration(h,zh=getLang()==='zh'){
        if(!Number.isFinite(h)||h<0)return '—';
        const total=Math.round(h*60);
        if(h>0&&total===0)return zh?'不足1分钟':'<1m';
        const months=Math.floor(total/43200),days=Math.floor(total/1440)%30,hours=Math.floor(total/60)%24,mins=total%60;
        const unit=(n,cn,en)=>n+(zh?cn:en);
        if(months)return [unit(months,'个月','mo'),days?unit(days,'天','d'):'',hours?unit(hours,'小时','h'):''].filter(Boolean).join(' ');
        if(days)return [unit(days,'天','d'),hours?unit(hours,'小时','h'):''].filter(Boolean).join(' ');
        if(hours)return [unit(hours,'小时','h'),mins?unit(mins,'分钟','m'):''].filter(Boolean).join(' ');
        return unit(mins,'分钟','m');
    }
    function renderRank() {
        const modal=document.getElementById('mwi-rank-modal');if(!modal)return;
        const t=T(),body=modal.querySelector('.mwi-rank-body'),meta=modal.querySelector('.mwi-rank-meta'),cd=getClientData();
        const targetMode=rankPref.mode==='target';
        modal.querySelector('.mwi-rank-dialog').style.width=targetMode?'min(1080px,96vw)':'min(760px,94vw)';
        modal.querySelector('.mwi-rank-dialog').setAttribute('aria-label',targetMode?t.rankTargetMode:t.rankTitle);
        modal.querySelector('.mwi-rank-note').textContent=targetMode?t.rankTargetNote:t.rankNote;
        modal.querySelector('.mwi-rank-target-controls').style.display=targetMode?'flex':'none';
        modal.querySelectorAll('.mwi-rank-mode-tab').forEach(b=>{
            const active=b.dataset.mode===rankPref.mode;
            b.style.color=active?CONFIG.color:'#a5aac5';
            b.style.borderBottomColor=active?CONFIG.color:'transparent';
            b.setAttribute('aria-pressed',String(active));
        });
        modal.querySelectorAll('[data-scope]').forEach(b=>{b.style.background=b.dataset.scope===rankPref.scope?CONFIG.color:'#3a3f63';b.style.color=b.dataset.scope===rankPref.scope?'#111':'#ddd';});
        if(!cd?.actionDetailMap){body.textContent=t.rankNoData;return;}
        if(!market&&!targetMode){body.textContent=t.rankNoMarket;loadMarket();return;}
        harvestTiles(cd);prepareRankIcons();
        modal.querySelector('.mwi-rank-skill').value=rankPref.skill;
        const catSel=modal.querySelector('.mwi-rank-cat'),cats=rankPref.skill?catsOfSkill(cd,rankPref.skill):[];
        if(cats.length>1){
            if(rankPref.cat&&!cats.includes(rankPref.cat))rankPref.cat='';
            const html='<option value="">'+esc(t.rankAllCats)+'</option>'+cats.map(c=>'<option value="'+esc(c)+'">'+esc(catLabel(cd,c))+'</option>').join('');
            if(catSel.dataset.html!==html){catSel.innerHTML=html;catSel.dataset.html=html;}
            catSel.value=rankPref.cat;catSel.style.display='';
        }else{catSel.style.display='none';rankPref.cat='';}
        modal.querySelector('.mwi-rank-sell').value=rankPref.sell;
        let rows=rankRows(cd,rankPref.sell);
        const noLevel=rows.every(r=>r.can==null);
        if(rankPref.scope==='can'&&!noLevel)rows=rows.filter(r=>r.can);
        if(rankPref.skill)rows=rows.filter(r=>r.skillKey===rankPref.skill);
        if(rankPref.skill&&rankPref.cat)rows=rows.filter(r=>r.cat===rankPref.cat);
        if(targetMode)rankTargetOptions(modal,rows,cd);
        const timeStr=marketTime?new Date(marketTime).toLocaleString():'-';
        meta.textContent=t.rankPriceTime(timeStr)+(rankPref.scope==='can'&&noLevel?t.rankNoLevel:'');
        if(targetMode&&!rankPref.target){body.textContent=t.rankTargetPick;return;}
        const quantity=rankQty(rankPref.quantity);
        if(targetMode){
            rows=rows.filter(r=>r.outputs[rankPref.target]>0&&r.aph>0).map(r=>{
                const per=r.outputs[rankPref.target],count=rankCount(quantity,per);
                return {...r,per,rate:per*r.aph,count,hours:count==null?null:count/r.aph};
            });
        }
        const sorting=rankSortState(targetMode);
        rankSortRows(rows,sorting.selected,sorting.direction,!!market,getLang()==='zh'?'zh-CN':'en');
        if(!rows.length){body.textContent=t.rankEmpty;return;}
        const cols=targetMode?t.rankTargetCols:t.rankCols;
        const keys=rankSortKeys(targetMode),sortCol=keys.indexOf(sorting.selected);
        const th=cols.map((c,i)=>{
            const key=keys[i],active=key===sorting.selected,align=i>=3?'right':'left';
            const base='<th scope="col" style="text-align:'+align+';white-space:nowrap;padding:6px 8px;position:sticky;top:0;background:#1f2240;z-index:1;"';
            if(!key)return base+'>'+esc(c)+'</th>';
            const arrow=active?(sorting.direction==='asc'?'▲':'▼'):'↕';
            const hint=getLang()==='zh'?'点击排序':'Click to sort';
            return base+' aria-sort="'+(active?(sorting.direction==='asc'?'ascending':'descending'):'none')+'"><button type="button" data-rank-sort="'+key+'" title="'+hint+'" style="background:none;border:0;padding:0;cursor:pointer;font:inherit;color:'+(active?CONFIG.color:'inherit')+';white-space:nowrap;text-align:'+align+';">'+esc(c)+' <span aria-hidden="true" style="font-size:10px;color:'+(active?CONFIG.color:'#8589a7')+';">'+arrow+'</span></button></th>';
        }).join('');
        const td=(v,i,extra='')=>'<td style="padding:4px 8px;text-align:'+(i>=3?'right':'left')+';white-space:nowrap;'+(i===sortCol?'color:'+CONFIG.color+';font-weight:bold;':'')+extra+'">'+v+'</td>';
        const trs=rows.map((r,idx)=>{
            const href=rankIconHref(r,cd);
            const icon=href?'<svg width="20" height="20" style="vertical-align:middle;margin-right:4px;"><use href="'+esc(href)+'"></use></svg>':'';
            const name=targetMode?'<button type="button" data-action="'+esc(r.hrid)+'" style="background:none;border:0;color:inherit;cursor:pointer;text-align:left;font:inherit;padding:0;" title="'+esc(t.rankOpenAction)+'">'+icon+esc(r.name)+'</button>':icon+esc(r.name);
            const lvTxt='Lv.'+r.req+(r.lv!=null?' <span style="color:#888">('+r.lv+')</span>':'');
            const warn=!targetMode&&(r.noBid||r.noAsk)?' <span style="color:#e06060;font-size:11px;" title="'+esc(r.noBid?t.rankNoBidTip:t.rankNoAskTip)+'">'+esc(r.noBid?t.rankNoBid:t.rankNoAsk)+'</span>':'';
            const common=td(idx+1,0,'color:#888;')+td(name+warn,1)+td(esc(r.skill)+' '+lvTxt,2);
            const rest=targetMode?td(fmtYield(r.per),3)+td(fmtYield(r.rate),4)+td(r.count?r.count.toLocaleString():'—',5)+td(r.hours!=null?'<span title="'+esc(fmtHours(r.hours)+(r.hours>=720?(getLang()==='zh'?'（1个月按30天）':' (30 days per month)') : ''))+'">'+esc(rankFormatDuration(r.hours))+'</span>':'—',6)+td(market?fmt(r.net):'—',7)+td(fmt(r.xp),8):td(fmt(r.value),3)+td(r.hasInputs?fmt(r.net):'<span style="color:#666">=</span>',4)+td(fmt(r.xp),5);
            return '<tr style="'+(r.can===false?'opacity:.45;':'')+'border-top:1px solid #2c3050;">'+common+rest+'</tr>';
        }).join('');
        body.innerHTML='<table style="width:100%;border-collapse:collapse;font-size:12px;color:#ddd;font-family:inherit;"><thead><tr>'+th+'</tr></thead><tbody>'+trs+'</tbody></table>';
    }

    // One explicit user click opens a navigation/detail panel and fills only its count.
    // Never call a start/queue/stop control, never send a game request.
    let rankNavBusy=false;
    const rankPanels=()=>[...document.querySelectorAll('[class*="SkillActionDetail_skillActionDetail"]')].filter(p=>p.getClientRects().length);
    const waitRank=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function waitRankFor(get,ms=1500){
        for(let elapsed=0;elapsed<=ms;elapsed+=75){const value=get();if(value)return value;await waitRank(75);}
        return null;
    }
    function rankNotice(message){
        const n=document.createElement('div');n.textContent=message;n.style.cssText='position:fixed;z-index:100001;bottom:24px;left:50%;transform:translateX(-50%);padding:9px 15px;background:#303959;color:#f0d49a;border:1px solid #7a6b44;border-radius:6px;font:13px system-ui;max-width:90vw;pointer-events:none';
        document.body.append(n);setTimeout(()=>n.remove(),4500);
    }
    function rankFillNative(panel,count){
        const list=[...panel.querySelectorAll('[class*="maxActionCountInput"] input')].filter(e=>!e.disabled&&!e.readOnly);
        if(list.length!==1||!Number.isSafeInteger(count)||count<=0)return false;
        const input=list[0],setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
        if(!setter||(input.hasAttribute('max')&&count>Number(input.max))||(input.hasAttribute('min')&&count<Number(input.min)))return false;
        setter.call(input,String(count));input.dispatchEvent(new Event('input',{bubbles:true}));return true;
    }
    async function openRankedAction(hrid,item,quantity){
        if(rankNavBusy)return;rankNavBusy=true;
        const zh=getLang()==='zh',note=(cn,en)=>rankNotice(zh?cn:en);
        try{
            const cd=getClientData(),act=cd?.actionDetailMap?.[hrid];if(!act)return;
            const type=act.type,skill=type.split('/').pop();
            const matchingPanel=()=>rankPanels().find(p=>findActionHrid(p,cd)===hrid);
            let panel=matchingPanel();
            if(!panel){
                // If another action detail is open, close only its explicit native close control.
                const open=rankPanels();
                if(open.length){
                    const p=open[0],close=[...p.querySelectorAll('[aria-label="Close"],[aria-label="关闭"],[class*="closeButton"],[class*="CloseButton"],[class*="closeIcon"]')].find(e=>e.getClientRects().length);
                    if(close){const control=close.closest('button')||close;if(typeof control.click==='function')control.click();else control.dispatchEvent(new MouseEvent('click',{bubbles:true}));await waitRankFor(()=>!rankPanels().length,800);}
                    if(rankPanels().length){note('请关闭当前行动窗口后重试。','Close the current action window and try again.');return;}
                }
                const tile=()=>[...document.querySelectorAll('[class*="SkillAction_skillAction"]')].filter(e=>e.getClientRects().length&&tileActions(e,cd,type).some(x=>x.hrid===hrid));
                let tiles=tile();
                if(tiles.length!==1){
                    const links=[...document.querySelectorAll('[class*="NavigationBar_navigationLink"]')].filter(e=>{
                        const href=spriteHref(e.querySelector('use'));return href.includes('skills_sprite')&&href.split('#').pop()===skill;
                    });
                    if(links.length!==1){note('找不到对应技能页，请手动打开。','Skill page not found; open it manually.');return;}
                    links[0].click();
                    await waitRankFor(()=>activeSkillType()===type||tile().length===1);
                    tiles=tile();
                }
                if(tiles.length!==1&&act.category){
                    const cat=normalizedName(catLabel(cd,act.category));
                    // Only select a uniquely named category tab in the main skill pane, never an action button.
                    const tabs=[...document.querySelectorAll('[role="tab"],[class*="Tab_tab"],[class*="Tabs_tab"]')].filter(e=>e.getClientRects().length&&normalizedName(e.textContent)===cat&&!e.closest('[class*="Inventory"],[class*="Chat"],[class*="SkillActionDetail"]'));
                    if(tabs.length===1){tabs[0].click();await waitRankFor(()=>tile().length===1);tiles=tile();}
                }
                if(tiles.length!==1){note('已打开对应技能页；找不到唯一行动，请手动选择。','Skill page opened; select the action manually.');return;}
                tiles[0].click();panel=await waitRankFor(matchingPanel);
            }
            if(!panel){note('无法确认行动窗口，未填入次数。','Could not verify the action panel; count unchanged.');return;}
            if(!quantity)return;
            const model=window.__mwiActionEstimate.getPanelOutputModel(panel);
            if(!model||model.hrid!==hrid){note('无法确认产出，未填入次数。','Could not verify output; count unchanged.');return;}
            // Verify that the target item is actually visible in the native output details.
            const visible=[...panel.querySelectorAll('use')].some(u=>!u.closest('[class*="mwi-"]')&&spriteHref(u).includes('items_sprite')&&'/items/'+spriteHref(u).split('#').pop()===item);
            const verified=window.__mwiTargetOutput?.getPanelYield?.(panel,item);
            const per=verified?.expected??model.parts.filter(p=>p.h===item).reduce((sum,p)=>sum+p.amount*p.p,0),count=rankCount(quantity,per);
            if(!visible||!count||!rankFillNative(panel,count)){note('无法确认目标产出或次数，未填入。','Could not verify target output or count; count unchanged.');return;}
            await waitRank(120);
            const input=panel.querySelector('[class*="maxActionCountInput"] input');
            if(Number(input?.value?.replace(/,/g,''))!==count)note('游戏未接受次数，请手动输入 '+count.toLocaleString()+' 次。','Game did not accept the count; enter '+count.toLocaleString()+' manually.');
        }catch(e){note('无法打开行动，请手动选择。','Could not open the action; select it manually.');}
        finally{rankNavBusy=false;}
    }

    function openRank() {
        const t = T();
        let modal = document.getElementById('mwi-rank-modal');
        if (modal) modal.remove();
        const cd = getClientData();
        modal = document.createElement('div');
        modal.id = 'mwi-rank-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;';
        const skillOpts = [`<option value="">${t.rankAllSkills}</option>`]
            .concat(RANK_SKILLS.map(k => `<option value="${k}">${esc(cd ? skillLabel(cd, '/action_types/' + k) : k)}</option>`)).join('');
        const btn = 'border:none;border-radius:4px;padding:4px 10px;cursor:pointer;font-size:12px;';
        const sel = 'background:#2a2e52;color:#ddd;border:1px solid #444a7a;border-radius:4px;padding:3px 6px;font-size:12px;';
        const tab = 'appearance:none;background:transparent;border:none;border-bottom:2px solid transparent;border-radius:0;padding:12px 9px 10px;margin:0;cursor:pointer;font-family:inherit;font-size:15px;font-weight:700;line-height:1.3;white-space:nowrap;color:#a5aac5;';
        modal.innerHTML = `
            <div class="mwi-rank-dialog" role="dialog" aria-label="${esc(t.rankTitle)}" style="width:min(760px,94vw);max-height:84vh;display:flex;flex-direction:column;background:#181a33;color:#ddd;border:1px solid #444a7a;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.6);text-align:left;">
                <div style="display:flex;align-items:center;gap:8px;padding:0 14px 0 5px;border-bottom:1px solid #2c3050;flex-wrap:wrap;">
                    <div role="group" aria-label="${esc(getLang()==='zh'?'排行页面':'Ranking view')}" style="display:flex;align-items:stretch;gap:8px;flex:1 1 auto;min-width:0;flex-wrap:wrap;">
                        <button type="button" class="mwi-rank-mode-tab" data-mode="profit" aria-pressed="false" style="${tab}">${esc(t.rankProfitMode)}</button>
                        <button type="button" class="mwi-rank-mode-tab" data-mode="target" aria-pressed="false" style="${tab}">${esc(t.rankTargetMode)}</button>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;margin-left:auto;padding:6px 0;">
                        <button class="mwi-rank-refresh" style="${btn}background:#3a3f63;color:#ddd;">${t.rankRefresh}</button>
                        <button class="mwi-rank-close" style="${btn}background:transparent;color:#ddd;font-size:18px;padding:0 6px;">✕</button>
                    </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px;">
                    <button data-scope="can" style="${btn}">${t.rankCan}</button>
                    <button data-scope="all" style="${btn}">${t.rankAll}</button>
                    <select class="mwi-rank-skill" style="${sel}">${skillOpts}</select>
                    <select class="mwi-rank-cat" style="${sel}display:none;"></select>
                    <select class="mwi-rank-sell" style="${sel}" title="${esc(t.rankSellTip)}">
                        <option value="bid">${t.rankSellBid}</option>
                        <option value="ask">${t.rankSellAsk}</option>
                    </select>
                    <span class="mwi-rank-meta" style="color:#888;font-size:11px;"></span>
                </div>
                <div class="mwi-rank-target-controls" style="display:none;gap:8px;align-items:center;flex-wrap:wrap;padding:0 14px 8px;">
                    <button type="button" class="mwi-rank-target" aria-label="${esc(t.rankChoose)}" aria-expanded="false" style="${sel}display:flex;align-items:center;gap:6px;min-width:205px;max-width:100%;min-height:32px;cursor:pointer;"></button>
                    <input class="mwi-rank-quantity" placeholder="${esc(t.rankQuantity)}" aria-label="${esc(t.rankQuantity)}" inputmode="numeric" style="${sel}width:125px;min-height:24px;">
                    <div class="mwi-rank-picker" style="display:none;flex-direction:column;gap:7px;width:100%;min-width:0;padding:9px;box-sizing:border-box;border:1px solid #393e61;border-radius:6px;background:#1f2240;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                            <input class="mwi-rank-search" placeholder="${esc(t.rankSearch)}" aria-label="${esc(t.rankSearch)}" style="${sel}width:180px;">
                            <span class="mwi-rank-item-count" style="color:#a0a5ba;font-size:11px;"></span>
                        </div>
                        <div class="mwi-rank-item-cats" style="display:flex;flex-wrap:wrap;gap:4px;"></div>
                        <div class="mwi-rank-item-groups" style="display:flex;flex-wrap:wrap;gap:4px;"></div>
                        <div class="mwi-rank-item-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:5px;max-height:min(220px,30vh);overflow:auto;overscroll-behavior:contain;"></div>
                    </div>
                </div>
                <div class="mwi-rank-body" style="overflow:auto;flex:1;padding:0 6px;"></div>
                <div class="mwi-rank-note" style="padding:8px 14px;color:#888;font-size:11px;border-top:1px solid #2c3050;">${t.rankNote}</div>
            </div>`;
        document.body.appendChild(modal);
        modal.dataset.pickerOpen=rankPref.target?'0':'1';
        modal.querySelector('.mwi-rank-quantity').value=rankPref.quantity||'';
        modal.addEventListener('input',e=>{
            if(e.target.matches('.mwi-rank-search,.mwi-rank-quantity')){
                if(e.target.matches('.mwi-rank-quantity'))rankPref.quantity=e.target.value;
                renderRank();saveRankPref();
            }
        });
        modal.addEventListener('click', e => {
            if (e.target === modal || e.target.closest('.mwi-rank-close')) { modal.remove(); return; }
            const mode=e.target.closest('[data-mode]');
            if(mode){if(rankPref.mode!==mode.dataset.mode){rankPref.mode=mode.dataset.mode;if(rankPref.mode==='target'){rankPref.skill='';rankPref.cat='';modal.dataset.pickerOpen=rankPref.target?'0':'1';}}saveRankPref();renderRank();return;}
            if(e.target.closest('.mwi-rank-target')){modal.dataset.pickerOpen=modal.dataset.pickerOpen==='1'?'0':'1';renderRank();return;}
            const itemCat=e.target.closest('[data-item-cat]');
            if(itemCat){rankPref.targetCategory=itemCat.dataset.itemCat;rankPref.targetGroup='';modal.querySelector('.mwi-rank-search').value='';renderRank();modal.querySelector('.mwi-rank-item-grid').scrollTop=0;saveRankPref();return;}
            const itemGroup=e.target.closest('[data-item-group]');
            if(itemGroup){rankPref.targetGroup=itemGroup.dataset.itemGroup;renderRank();modal.querySelector('.mwi-rank-item-grid').scrollTop=0;saveRankPref();return;}
            const targetItem=e.target.closest('[data-target-item]');
            if(targetItem){rankPref.target=targetItem.dataset.targetItem;modal.querySelector('.mwi-rank-search').value='';modal.dataset.pickerOpen='0';saveRankPref();renderRank();return;}
            const sortBtn=e.target.closest('button[data-rank-sort]');
            if(sortBtn){
                const key=sortBtn.dataset.rankSort,target=rankPref.mode==='target',state=rankSortState(target);
                if(!rankSortKeys(target).includes(key))return;
                rankPref[state.key]=key;
                rankPref[state.dir]=state.selected===key?(state.direction==='asc'?'desc':'asc'):rankDefaultDir(key);
                const restoreFocus=document.activeElement===sortBtn;
                saveRankPref();renderRank();
                if(restoreFocus)modal.querySelector('[data-rank-sort="'+key+'"]')?.focus({preventScroll:true});
                return;
            }
            const action=e.target.closest('button[data-action]');
            if(action&&e.isTrusted){const hrid=action.dataset.action;const item=rankPref.target;const qty=rankQty(rankPref.quantity);modal.remove();openRankedAction(hrid,item,qty);return;}
            const sc = e.target.closest('[data-scope]');
            if (sc) { rankPref.scope = sc.dataset.scope; saveRankPref(); renderRank(); return; }
            if (e.target.closest('.mwi-rank-refresh')) {
                try { localStorage.removeItem(MARKET_KEY); } catch (err) { /* 忽略 */ }
                syncFromState();
                loadMarket();
                setTimeout(renderRank, 1500);
                renderRank();
            }
        });
        modal.addEventListener('change', e => {
            if (e.target.matches('.mwi-rank-skill')) { rankPref.skill = e.target.value; rankPref.cat = ''; }
            if (e.target.matches('.mwi-rank-cat')) rankPref.cat = e.target.value;
            if (e.target.matches('.mwi-rank-sell')) rankPref.sell = e.target.value;
            saveRankPref();
            renderRank();
        });
        syncFromState();
        renderRank();
    }

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') document.getElementById('mwi-rank-modal')?.remove();
    });
    document.addEventListener('click', e => {
        if (e.target.closest?.('.mwi-rank-open')) { e.preventDefault(); e.stopPropagation(); openRank(); }
    }, true);

    // 页面右侧常驻的小按钮，不用打开行动面板也能看
    function ensureFloatBtn() {
        if (!document.body) return;
        let b = document.getElementById('mwi-rank-float');
        const label = T().rankBtn;
        if (!b) {
            b = document.createElement('div');
            b.id = 'mwi-rank-float';
            b.className = 'mwi-rank-open';
            b.style.cssText = `position:fixed;right:0;top:46%;z-index:9999;writing-mode:vertical-rl;padding:8px 4px;font-size:12px;cursor:pointer;background:rgba(40,44,80,.85);color:${CONFIG.color};border:1px solid ${CONFIG.color};border-right:none;border-radius:6px 0 0 6px;user-select:none;`;
            document.body.appendChild(b);
        }
        if (b.textContent !== label) b.textContent = label;
    }

    /* ================= 7. 主循环 ================= */
    function tick() {
        ensureFloatBtn();
        try { harvestTiles(getClientData()); } catch (e) { /* 忽略 */ }
        saveNames();
        const panels = document.querySelectorAll('[class*="SkillActionDetail_skillActionDetail"]');
        if (!panels.length) return;
        syncFromState();
        if (!market || Date.now() % (CONFIG.marketCacheMinutes * 60e3) < 600) loadMarket();
        panels.forEach(p => { try { render(p); } catch (e) { LOG('渲染出错', e); } });
    }

    // 输入框一变就立刻刷新
    document.addEventListener('input', e => {
        const p = e.target.closest?.('[class*="SkillActionDetail_skillActionDetail"]');
        if (p) { lastSig.delete(p); render(p); }
    }, true);
    document.addEventListener('click', e => {
        const p = e.target.closest?.('[class*="SkillActionDetail_skillActionDetail"]');
        if (p) setTimeout(() => { lastSig.delete(p); render(p); }, 50);
    }, true);

    loadMarket();
    setInterval(tick, 500);
})();
