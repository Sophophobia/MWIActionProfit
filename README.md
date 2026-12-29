# MWIMods

[English](#english) | [简体中文](#中文)

## English

A collection of Tampermonkey userscripts for Milky Way Idle: plan activities, compare expected profits, and review actual idle activity and personal market transactions.

The mods can be installed independently or used together. They display information, record local history, and offer user-triggered quantity entry without automating gameplay.

### Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Click the installation link for the desired mod in the table below and confirm installation in Tampermonkey.
3. Refresh the game page. Tampermonkey can check for updates automatically, or you can select **Check for updates** manually.

| Mod | Purpose | Install |
| :--- | :--- | :--- |
| Action Estimate | Projected levels, XP, output value, and profit rankings | [Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-action-estimate.user.js) · [Source](mwi-action-estimate.user.js) |
| Idle Ledger | Actual gains, consumption, XP, and market trades | [Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-idle-ledger.user.js) · [Source](mwi-idle-ledger.user.js) |
| Target Output Estimate | Calculate action count for a target output | [Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-target-output.user.js) · [Source](mwi-target-output.user.js) |

> The repository was renamed from MWIActionProfit to MWIMods. If automatic updates fail, use the new install links above to update the existing scripts without uninstalling them first. Script identifiers are unchanged.

### 1. Action Estimate

Estimate the expected returns of different activities in the action details and profit rankings to decide what to do next and how many times.

#### Action panel

- Projected skill level and XP gained after completing the specified actions.
- Expected total output value, net profit after direct material costs, hourly output value, and hourly profit.
- Supports unlimited actions: activities without material costs display hourly returns; activities with material costs use the number of actions possible with available materials.
- Rare drops and essences are calculated using expected values, not guaranteed quantities.

#### Profit ranking

Click the **Profit Ranking** button on the right side of the game.

- Compare hourly output value, profit, and XP for gathering and production actions, using native action icons (or the primary output icon when unavailable).
- Filter by eligible actions, skill, and action category.
- Click any data column header to sort in ascending or descending order. The active sorting column is highlighted.
- Choose valuation by instant sale to buy orders or by sell order prices; the market snapshot time is displayed.
- Supports both Chinese and English game interfaces.

#### Target output ranking

Switch to **Target Output Ranking** in the Profit Ranking window. Click the item picker to browse icons by game item category and resource/equipment subcategory, or search across categories. Available items follow the skill, action category, and level eligibility filters. Select an item and enter the quantity you want to gain.

- Compare direct outputs, essences, and rare drop sources across the eight gathering and production skills, sorted by expected hourly output by default.
- View expected output per action, hourly output, required actions, estimated time, profit, and XP. All data columns support ascending and descending sorting by clicking their headers. Estimated time is automatically formatted in months (30 days each), days, hours, or minutes; hover to see the full estimate in hours and minutes.
- Click an action name to attempt to navigate to its native skill page, category, and action details. The action count is filled only after the action and target item are verified; the player must manually start or queue it. If verification fails, the count remains unchanged.
- Eligibility is based only on skill level, not other unlock requirements or material availability. Expected probabilistic outputs are not guaranteed.

#### Calculation notes

- Estimates are based on available game data, equipment, tea, and house bonuses.
- By default, outputs are valued at buy order prices and inputs at sell order prices. A 4% market tax is deducted from outputs; only direct material costs are deducted from profit.
- If no buy order exists, the output is valued at zero and flagged. If no sell order exists, the buy order price may be used as an estimate.
- Market data comes from periodically published game price snapshots and does not guarantee live execution prices. Drink consumption costs are not deducted from Action Estimate profits.
- Actual results may vary with drops, market prices, liquidity, and game updates.

### 2. Idle Ledger

After installation and refreshing the game, observed server updates are recorded automatically while online. No manual start or end is needed. Click the **Idle Ledger** button on the right side of the game to review your history.

The interface automatically follows the game's Chinese or English language setting.

#### Activity timeline

- Group consecutive actions into sessions, displaying action icons, start and end times, duration, and status.
- Each session is collapsible and displays action count, XP, gains, expenses, and estimated net value on one line. Action counts use the increase in the server's cumulative counter (`currentCount`) for the same queued action, including extra completions reflected in that counter. `*` indicates event-only counts, `+?` indicates partially unconfirmed action counts, and — indicates unavailable data. Missing historical counts are not reconstructed.
- Expand a session to view actual item gains and losses, confirmed drink consumption, and XP by skill. Aggregate total-level XP is not counted twice. Standalone skill XP received during a labyrinth session may be attributed to that session and clearly marked as inferred.
- Labyrinth records can show observed floors, rooms, monsters or skills, entry and failure counts, and clear status. Unobserved details are not inferred.

#### Overview

- Summarize idle output value, consumption costs, net value, market purchases and sales, and wallet coin changes.
- Sort the item table in ascending or descending order by name, quantity gained, quantity consumed, estimated output value, or estimated consumption value.
- View all history, the last 1 / 8 / 24 hours or 7 / 30 days, or a custom local date and time range (including the end minute). Filters apply to all four tabs and JSON exports without interrupting background recording.

#### Market trades & personal history

- Record observed purchases and sales, transaction times, items, quantities, order unit prices, and the basis for transaction amounts.
- Click **Trade History** above **New Buy Listing** on the right side of a market item page to review personal trades for the selected item and enhancement level.
- Separate purchase and sale histories display the latest order price, average unit price, cumulative quantity, total spending or proceeds, and whether amounts are estimated.
- Unfilled listings are not counted as trades. Market fills and wallet changes are shown separately and are not counted twice in idle net value.

#### Coin ledger

- Record actual net changes to wallet coins, including the resulting balance and related item or order changes when available.
- Market purchases with uniquely matching times and amounts are labeled as possible matches. Unconfirmed sources are not presented as certain.

#### Data & limitations

- History is stored per character in the current browser's IndexedDB. Character records are not uploaded or automatically deleted; JSON export is supported.
- Only data observed while the script is running is recorded. Unobserved offline, disconnected, pre-install history, and fields missing from older versions cannot be reconstructed.
- Action times may be estimated from recorded timestamps. Item valuations use the current market snapshot; missing prices and estimated transaction amounts are flagged. Historical valuations may change as market prices change.
- Some XP and labyrinth details depend on the actual server messages received. New features may require adaptation after game updates.

### 3. Target Output Estimate

In supported gathering and production action details, select one target output using its item icon below the quick duration and count controls (when present), and enter the amount you want **to gain**, not the desired total inventory.

- Prefer the original, unrounded yields and bonuses from the updated Action Estimate script, verifying them against the action panel before calculating at full precision. If that script is unavailable or the data cannot be matched, use the rounded panel values and label the estimate accordingly. Ordinary outputs, essences, and rare drop sources of the same item are combined.
- Divide the target quantity by the expected yield per action and round up to obtain the recommended action count.
- Enter the target quantity to update the native action count field directly, then manually start or queue the action. The primary output is selected by default. The last selected item for each action is remembered within the current page session, but target quantities are not restored.
- For example, if Eternal Milk has a regular output of 1.5 × 10% and a rare drop of 1 × 6.1715%, gaining 900 additional milk requires approximately 4,251 actions.
- The interface follows the action panel's Chinese or English language. Only parseable output panels are supported. The script does not automatically start, stop, or queue actions, or send gameplay requests.
- Falling back to displayed panel values may introduce rounding errors. Expected values do not guarantee actual drops.

### License

[MIT](LICENSE)

[Back to top](#mwimods)

---

## 中文

银河奶牛放置（Milky Way Idle）的 Tampermonkey 用户脚本合集，帮助玩家规划行动、比较收益，并回顾实际挂机与市场交易记录。

三个 Mod 相互独立，可以按需安装，也可以同时使用。它们提供信息展示、本地记录，以及由玩家手动确认的次数填入，不会自动执行游戏行动。

### 安装

1. 安装浏览器扩展 [Tampermonkey](https://www.tampermonkey.net/)。
2. 点击下表所需 Mod 的安装链接，在 Tampermonkey 中确认安装。
3. 刷新游戏页面。之后可以通过 Tampermonkey 自动检查更新，或手动点击「检查更新」。

| Mod | 用途 | 安装 |
| :--- | :--- | :--- |
| 行动预估 | 行动前的等级、经验、产值与收益排行 | [安装](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-action-estimate.user.js) · [源码](mwi-action-estimate.user.js) |
| 挂机流水 | 行动后的实际收获、消耗、经验与市场交易 | [安装](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-idle-ledger.user.js) · [源码](mwi-idle-ledger.user.js) |
| 目标产出预估 | 按期望产量反算行动次数 | [安装](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-target-output.user.js) · [源码](mwi-target-output.user.js) |

> 原仓库 MWIActionProfit 已更名为 MWIMods。已经安装的用户若无法自动更新，请通过上方新链接更新原脚本，无需先卸载。脚本标识保持不变。

### 1. 行动预估

在行动详情和收益排行榜中，估算不同活动的预期收益，帮助决定接下来挂什么、做多少次。

#### 行动详情

- 预计完成后技能等级、获得的经验。
- 预期产出总价、扣除直接原料成本后的收益、每小时产值及收益。
- 支持无限次数：无材料消耗的行动显示每小时收益；有材料消耗的行动按现有材料可执行的次数估算。
- 稀有掉落、精华按期望值计算，不代表保证产出。

#### 收益排行

点击游戏页面右侧的「收益排行」按钮。

- 比较采集与生产行动的每小时产值、利润和经验，使用原生行动图标（找不到时使用单个主要产物图标）。
- 筛选可执行行动、技能及其分类。
- 点击任意数据列表头按升序或降序排序，当前排序列高亮显示。
- 可选择直接卖给买单或按卖单价格估算；显示市场快照时间。
- 兼容中文和英文游戏界面。

#### 目标产出排行

在收益排行窗口切换到「目标产出排行」，点击目标物品选择器，按游戏物品分类和资源/装备子分类浏览图标，也可跨分类搜索。可选物品随技能、行动分类及等级范围筛选。选择物品后填写希望新增的数量。

- 比较八种采集与生产技能的直接产出、精华和稀有掉落来源，默认按每小时预期产量排序。
- 显示每次期望产量、每小时产量、所需次数、预计时间、利润与经验；所有数据列支持点击表头升序或降序。预计时间自动显示月（按30天）、天、小时或分钟，悬停查看按小时和分钟显示的完整估计。
- 点击行动名称，尝试定位到原生技能页、类别及行动详情；确认行动与目标物品后填入次数，玩家自行点击开始或入队。不确认时保持次数不变。
- 行动资格仅按等级判断，未检查其他解锁条件或材料充足性。概率产量不是保证。

#### 计算说明

- 根据当前可读取的游戏数据、装备、茶及房屋加成估算。
- 默认按买单出售、卖单购买原料，按 4% 市场税计算产出；只扣除直接原料成本。
- 没有对应买单时按 0 估值并提示；没有卖单时可能使用买单作为估价。
- 市场数据为游戏定时发布的价格快照，不是实时成交保证；茶水消耗未从行动预估利润扣除。
- 预估结果可能随实际掉落、市场价格、流动性及游戏版本而变化。

### 2. 挂机流水

安装并刷新游戏后，自动记录在线期间收到的服务器变化。不需要手动开始或结束记录。点击游戏页面右侧「挂机流水」查看。

界面跟随游戏语言自动切换中文或英文。

#### 挂机时间线

- 按连续行动分段，显示行动图标、开始与结束时间、时长及状态。
- 每段行动可折叠，单行显示行动次数、经验、收获、支出及净值估算。行动次数按同一队列行动的服务器累计计数（currentCount）增量记录，包括计数中的效率额外结算。* 表示只有完成事件数，+? 表示部分实际次数未确认；旧记录不补算，没有依据时显示 —。
- 展开查看实际物品增减、可确认的茶水消耗以及各项技能经验。总等级汇总经验不重复计入；迷宫期间单独收到的技能经验可按行动时段归属，并明确标记推定来源。
- 迷宫记录可展示收到的楼层、房间、怪物或技能、进入及失败次数、清理状态；无法观察到的细节不推测。

#### 总览

- 汇总挂机产值、消耗、净值，以及市场买卖和钱包金币变化。
- 物品表支持按名称、获得数量、消耗数量、产值估算及消耗估算升降序排列。
- 支持查看全部流水、最近 1 / 8 / 24 小时、7 / 30 天，或自定义本地日期及时间范围（包含结束分钟）；筛选同时适用于四个标签页和 JSON 导出，不影响后台记录。

#### 市场交易与个人成交历史

- 记录已观察到的买入、卖出、交易时间、物品、数量、订单单价及成交金额依据。
- 在市场商品页面右侧「新购买挂牌」上方点击「个人成交历史」，按当前商品及强化等级查看自己的历史买卖。
- 买入与卖出分别展示最近订单价、平均单价、累计数量、总支出或到账金额，并标记估算。
- 未成交挂单不计作成交；市场成交和钱包变化分开展示，不重复计入挂机净值。

#### 金币流水

- 记录钱包金币实际净变化，能够获取时展示变动后余额、同批物品和订单变化。
- 时间与金额唯一吻合的市场买入会标注为匹配线索；不能确认的来源不强行归因。

#### 数据与限制

- 流水按角色存储在当前浏览器的 IndexedDB 中，不上传角色记录，不自动删除；支持导出 JSON。
- 仅记录脚本运行期间观察到的数据，离线、断线、安装前未采集的数据及旧版缺失字段无法补录。
- 行动时间可能按记录时间估算；物品估值使用当前市场快照，缺价和估算成交额会标注。历史估值可能随市场价格变化。
- 部分经验或迷宫细节取决于实际收到的消息；新功能在游戏更新后可能需要适配。

### 3. 目标产出预估

在支持的采集与生产行动详情中，在时长和次数快捷按钮下方（若存在）通过物品图标单选目标产物，并输入希望**新增**的数量（不是目标库存）。

- 优先使用新版行动预估提供的原始产量及加成，与行动面板逐项核对后计算完整精度；若未安装行动预估或无法匹配原始数据，则回退到面板舍入值并标记。普通、精华与稀有掉落来源合并计算。
- 目标数量 ÷ 每次期望产量，向上取整，得到建议行动次数。
- 直接输入目标数量即可同步更新游戏原有的次数输入框，再由玩家自行点击开始或加入队列。默认选中主要产物，同一页面会话内记住每个行动上次选择的产物；不自动恢复数量。
- 例如永恒牛奶显示普通产出 1.5 × 10%、稀有掉落 1 × 6.1715% 时，目标新增 900 个约需要 4,251 次。
- 中文 / 英文界面随行动面板语言切换。仅支持可解析的产出面板；不自动开始、停止、排队或发送游戏请求。
- 回退到面板显示值时可能存在四舍五入误差；期望值不是实际掉落保证。

### 许可证

[MIT](LICENSE)

[返回顶部](#mwimods)
