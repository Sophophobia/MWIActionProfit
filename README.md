# MWIMods

银河奶牛放置（Milky Way Idle）的 Tampermonkey 用户脚本合集，帮助玩家规划行动、比较收益，并回顾实际挂机与市场交易记录。

A collection of Tampermonkey userscripts for Milky Way Idle: plan activities, compare expected profits, and review actual idle activity and personal market transactions.

三个 Mod 相互独立，可以按需安装，也可以同时使用。它们提供信息展示、本地记录，以及由玩家手动确认的次数填入，不会自动执行游戏行动。

The mods can be installed independently or used together. They display information, record local history, and offer user-triggered quantity entry without automating gameplay.

## 安装 / Installation

1. 安装浏览器扩展 [Tampermonkey](https://www.tampermonkey.net/)。
2. 点击下表所需 Mod 的安装链接，在 Tampermonkey 中确认安装。
3. 刷新游戏页面。之后可以通过 Tampermonkey 自动检查更新，或手动点击「检查更新」。

Install Tampermonkey, select a mod below, confirm installation, and refresh the game.

| Mod | 用途 / Purpose | 安装 / Install |
| :--- | :--- | :--- |
| 行动预估 / Action Estimate | 行动前的等级、经验、产值与收益排行 / Forecasts and profit rankings | [安装 / Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-action-estimate.user.js) · [源码 / Source](mwi-action-estimate.user.js) |
| 挂机流水 / Idle Ledger | 行动后的实际收获、消耗、经验与市场交易 / Actual activity, XP, and market history | [安装 / Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-idle-ledger.user.js) · [源码 / Source](mwi-idle-ledger.user.js) |
| 目标产出预估 / Target Output Estimate | 按期望产量反算行动次数 / Calculate action count for a target output | [安装 / Install](https://raw.githubusercontent.com/Sophophobia/MWIMods/main/mwi-target-output.user.js) · [源码 / Source](mwi-target-output.user.js) |

> 原仓库 MWIActionProfit 已更名为 MWIMods。已经安装的用户若无法自动更新，请通过上方新链接更新原脚本，无需先卸载。脚本标识保持不变。
>
> The repository was renamed from MWIActionProfit to MWIMods. If automatic updates fail, use the new install links to update the existing scripts without uninstalling them first.

## 1. 行动预估 / Action Estimate

在行动详情和收益排行榜中，估算不同活动的预期收益，帮助决定接下来挂什么、做多少次。

### 行动详情 / Action panel

- 预计完成后技能等级、获得的经验。
- 预期产出总价、扣除直接原料成本后的收益、每小时产值及收益。
- 支持无限次数：无材料消耗的行动显示每小时收益；有材料消耗的行动按现有材料可执行的次数估算。
- 稀有掉落、精华按期望值计算，不代表保证产出。

Shows projected levels, XP, gross value, net value after direct inputs, and hourly estimates. Unlimited actions either show hourly returns or use available materials, and random drops are valued by expectation.

### 收益排行 / Profit ranking

点击游戏页面右侧的「收益排行」按钮。

- 比较采集与生产行动的每小时产值、利润和经验，使用原生行动图标（找不到时使用单个主要产物图标）。
- 筛选可执行行动、技能及其分类。
- 点击任意数据列表头按升序或降序排序，当前排序列高亮显示。
- 可选择直接卖给买单或按卖单价格估算；显示市场快照时间。
- 兼容中文和英文游戏界面。

Compare hourly value, profit, and XP; filter by skill, category, and eligibility; select bid or ask valuation. Click any data column header to sort ascending or descending. The interface supports Chinese and English.

### 目标产出排行 / Target output ranking

在收益排行窗口切换到「目标产出排行」，点击目标物品选择器，按游戏物品分类和资源/装备子分类浏览图标，也可跨分类搜索。可选物品随技能、行动分类及等级范围筛选。选择物品后填写希望新增的数量。

- 比较八种采集与生产技能的直接产出、精华和稀有掉落来源，默认按每小时预期产量排序。
- 显示每次期望产量、每小时产量、所需次数、预计时间、利润与经验；所有数据列支持点击表头升序或降序。预计时间自动显示月（按30天）、天、小时或分钟，悬停查看按小时和分钟显示的完整估计。
- 点击行动名称，尝试定位到原生技能页、类别及行动详情；确认行动与目标物品后填入次数，玩家自行点击开始或入队。不确认时保持次数不变。
- 行动资格仅按等级判断，未检查其他解锁条件或材料充足性。概率产量不是保证。

Switch to Target Output Ranking, browse the icon picker by game item category and resource/equipment subgroup (or search across categories), select an item and enter the amount to gain. Available items follow the skill, action category and eligibility filters. Compare expected output per action/hour, required actions, time, profit and XP across the eight skilling professions. All data column headers support ascending/descending sorting. Duration is formatted in months (30 days), days, hours or minutes, with an hours/minutes tooltip. Clicking an action attempts to open its native detail and fill its count only after verifying the action and output. You must start or queue it manually. Eligibility checks the skill level only.

### 计算说明 / Calculation notes

- 根据当前可读取的游戏数据、装备、茶及房屋加成估算。
- 默认按买单出售、卖单购买原料，按 4% 市场税计算产出；只扣除直接原料成本。
- 没有对应买单时按 0 估值并提示；没有卖单时可能使用买单作为估价。
- 市场数据为游戏定时发布的价格快照，不是实时成交保证；茶水消耗未从行动预估利润扣除。
- 预估结果可能随实际掉落、市场价格、流动性及游戏版本而变化。

Uses available game data and market snapshots, with a 4% market tax and direct input costs. Drink costs are excluded from these forecasts; actual results can differ.

## 2. 挂机流水 / Idle Ledger

安装并刷新游戏后，自动记录在线期间收到的服务器变化。不需要手动开始或结束记录。点击游戏页面右侧「挂机流水」查看。

Automatically records observed server updates while online. Open the Idle Ledger button on the right side of the game to review your history.

界面跟随游戏语言自动切换中文或英文。 / The interface follows the game's Chinese or English language setting.

### 挂机时间线 / Activity timeline

- 按连续行动分段，显示行动图标、开始与结束时间、时长及状态。
- 每段行动可折叠，单行显示行动次数、经验、收获、支出及净值估算。行动次数按同一队列行动的服务器累计计数（currentCount）增量记录，包括计数中的效率额外结算。* 表示只有完成事件数，+? 表示部分实际次数未确认；旧记录不补算，没有依据时显示 —。
- 展开查看实际物品增减、可确认的茶水消耗以及各项技能经验。总等级汇总经验不重复计入；迷宫期间单独收到的技能经验可按行动时段归属，并明确标记推定来源。
- 迷宫记录可展示收到的楼层、房间、怪物或技能、进入及失败次数、清理状态；无法观察到的细节不推测。

An expandable session timeline shows action icons, time ranges, durations, server-confirmed action counter deltas (including extra completions reflected in the counter; * for event-only history, +? for partially unknown counts), item gains and costs, observed drink consumption and skill XP. Labyrinth details are shown when corresponding server data is observed. Standalone XP can be attributed to an observed labyrinth session and is marked as inferred; aggregate XP does not double-count skill XP.

### 总览 / Overview

- 汇总挂机产值、消耗、净值，以及市场买卖和钱包金币变化。
- 物品表支持按名称、获得数量、消耗数量、产值估算及消耗估算升降序排列。
- 支持查看全部流水、最近 1 / 8 / 24 小时、7 / 30 天，或自定义本地日期及时间范围（包含结束分钟）；筛选同时适用于四个标签页和 JSON 导出，不影响后台记录。

Review item totals and estimated values, sort all five item columns, and filter all four tabs and JSON exports by a preset or custom local date/time range without interrupting recording.

### 市场交易与个人成交历史 / Market trades & personal history

- 记录已观察到的买入、卖出、交易时间、物品、数量、订单单价及成交金额依据。
- 在市场商品页面右侧「新购买挂牌」上方点击「个人成交历史」，按当前商品及强化等级查看自己的历史买卖。
- 买入与卖出分别展示最近订单价、平均单价、累计数量、总支出或到账金额，并标记估算。
- 未成交挂单不计作成交；市场成交和钱包变化分开展示，不重复计入挂机净值。

Use the Trade History button above New Buy Listing to review recorded fills for the selected item and enhancement level, with separate buy/sell history, order prices, average prices, quantities and amounts.

### 金币流水 / Coin ledger

- 记录钱包金币实际净变化，能够获取时展示变动后余额、同批物品和订单变化。
- 时间与金额唯一吻合的市场买入会标注为匹配线索；不能确认的来源不强行归因。

Tracks wallet changes independently, with related inventory and order context; possible market matches are identified without presenting inference as certainty.

### 数据与限制 / Data & limitations

- 流水按角色存储在当前浏览器的 IndexedDB 中，不上传角色记录，不自动删除；支持导出 JSON。
- 仅记录脚本运行期间观察到的数据，离线、断线、安装前未采集的数据及旧版缺失字段无法补录。
- 行动时间可能按记录时间估算；物品估值使用当前市场快照，缺价和估算成交额会标注。历史估值可能随市场价格变化。
- 部分经验或迷宫细节取决于实际收到的消息；新功能在游戏更新后可能需要适配。

Records are stored locally per character and can be exported as JSON. Unobserved offline or pre-install history cannot be reconstructed. Prices and incomplete transaction data are estimates; some features depend on the game’s updates.

## 3. 目标产出预估 / Target Output Estimate

在支持的采集与生产行动详情中，在时长和次数快捷按钮下方（若存在）通过物品图标单选目标产物，并输入希望**新增**的数量（不是目标库存）。

- 优先使用新版行动预估提供的原始产量及加成，与行动面板逐项核对后计算完整精度；若未安装行动预估或无法匹配原始数据，则回退到面板舍入值并标记。普通、精华与稀有掉落来源合并计算。
- 目标数量 ÷ 每次期望产量，向上取整，得到建议行动次数。
- 直接输入目标数量即可同步更新游戏原有的次数输入框，再由玩家自行点击开始或加入队列。默认选中主要产物，同一页面会话内记住每个行动上次选择的产物；不自动恢复数量。
- 例如永恒牛奶显示普通产出 1.5 × 10%、稀有掉落 1 × 6.1715% 时，目标新增 900 个约需要 4,251 次。
- 中文 / 英文界面随行动面板语言切换。仅支持可解析的产出面板；不自动开始、停止、排队或发送游戏请求。
- 回退到面板显示值时可能存在四舍五入误差；期望值不是实际掉落保证。

Select one output using its item icon below the quick duration/count controls (when present), and enter the amount **to gain**, not the desired total inventory. The calculator uses matching unrounded yield data from the updated Action Estimate script when available (otherwise it labels the rounded panel estimate), combines the drop sources of the same item, divides the target by expected yield per action, and rounds up. Typing the target amount updates only the native quantity field; start or queue the action manually. The last selected output per action is remembered for the current page session, but quantities are not restored. Random drops may differ from the expected amount. No gameplay requests are sent by the script.

## 许可证 / License

[MIT](LICENSE)
