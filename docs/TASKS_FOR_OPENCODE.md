# 实施任务清单（给 opencode）v2

> 依据：[`DESIGN.md`](DESIGN.md)（产品/交互/架构）、[`DATA.md`](DATA.md)（数据/许可/模型）、[`research/`](research/)。
> 规则：按里程碑顺序执行；每个任务完成后运行 `npm run check`（类型检查 + lint + 单元测试 + 数据校验）；每个里程碑结束时所有“验收”条目必须可由命令或 Playwright 脚本自动验证（标 🤖），少数需人工审阅（标 👁，附截图到 PR）。
> 分支：每个里程碑一个 PR（`m1-time` 等），合并到 `main` 后由 GitHub Actions 部署 Pages。
> 不要做：账号系统、1912 年后政区演变、把 `data-private/` 内任何数据写入 `public/`、在 M-C 通过前面向公众推广站点。
> **开工前置条件**：DESIGN §21 的 Q1（合规路线）、Q8（MVP 纵切片时段）、Q9（许可取舍）已由用户拍板；`schema/` 已冻结（任务 0.6）。
> **范围策略：先纵切片后横扩**。M1–M5 的数据任务先只在 MVP 时段（建议 907–1279 或 220–589）内做深做透（五个模式 + 1 门课 + 县级沿革 + 3 个关隘 + 1 条路线 + 1 组经济序列），通过 M-C 后再按朝代横向扩展（M7+）。表中“≥ N 个”数量指全量目标；MVP 时取其中落在纵切片时段内的部分。
> **工作量**：每个里程碑分“工程”与“内容”两部分估算；内容以条目计（县版本数、关隘数、引文数），并写明人工抽检比例（≥ 10%）。

---

## M0 工程骨架与门禁（约 1–2 天）
| # | 任务 | 产出 |
|---|------|------|
| 0.1 | Vite + React + TS strict 脚手架；ESLint/Prettier；Vitest；Playwright；路径别名 `@/` | `package.json` scripts：`dev/build/test/e2e/check/data:*` |
| 0.2 | 目录：`src/{app,map,panels,timeline,charts,modes,lib,workers,store}`、`scripts/{fetch,build,validate}`、`data-src/`（手工数据 YAML）、`data-raw/`、`data-private/`（均 gitignore）、`public/data/<pkg>/` | — |
| 0.3 | GitHub Actions：`check` + `build` + Pages 部署；Lighthouse CI（仅报告） | `.github/workflows/*.yml` |
| 0.4 | `scripts/validate/licenses.ts`：读取每个 `public/data/<pkg>/SOURCES.json`，检查来源许可与包许可兼容（DATA.md §1 表），检查无 `data-private` 来源 | 门禁 |
| 0.5 | `LICENSE`（MIT，注明数据另行许可）、`docs/DATA_LICENSES.md`（由 SOURCES.json 生成）、`public/data/ATTRIBUTION.md` | — |
| 0.6 | 冻结 `schema/`：TS 类型、JSON Schema、枚举表、`ids.registry.json`（DATA §0）；`docs/adr/0001-schema.md` | 合同 |
| 0.7 | 内容门禁脚本：`validate/quotes.ts`（引文逐字匹配公版原典，繁简归一）、`validate/numbers.ts`（数字必有 locator 与 method）、`validate/style-lint.ts`（敏感词/禁用词表，DESIGN §17 C7）、`validate/review.ts`（`review.json` 覆盖率） | 门禁 |
| 0.8 | 预览部署：`noindex`、“开发预览，非正式出版地图”横幅；PMTiles 不进 git（CI 生成/下载后随 Pages 产物发布）；Playwright 项目含 Chromium + WebKit | — |
**验收**：🤖 `npm run check` 通过；🤖 构建产物 `index.html` 含 `noindex` 与预览横幅；🤖 故意在 YAML 写入“抵御外族”时 style-lint 失败；🤖 故意写一条原典中不存在的 `quote` 时 quotes.ts 失败；🤖 故意在 `public/data/core/SOURCES.json` 加入 `{"id":"chgis-v6","license":"CHGIS-EULA"}` 时 `licenses.ts` 失败；🤖 Pages 部署后首页 200。

## M1 时间系统 + 底图 + 政权疆域（约 1 周）
| # | 任务 |
|---|------|
| 1.1 | `scripts/fetch/ddbc-time.ts` 下载 DDBC 時間規範資料庫（authority_time_chinese.2012-02.zip），解析 SQL → `data-raw/ddbc/*.json`；`scripts/build/eras.ts` → `public/data/eras/eras.json`（EraSpan + MonthRow 压缩：月以 `startJdn` 差分编码）+ `LICENSE.md`（CC BY-SA 3.0，署名法鼓文理学院） |
| 1.2 | `data-src/eras/pre-qin.yaml`：前 841–前 221 周王与主要诸侯纪年（据《史记》十二诸侯年表、六国年表，公版）；前 1600–前 841 商、西周王年（夏商周断代工程，`approx: true`） |
| 1.3 | `src/lib/era/`：`eraLabelsForYear`、`ganzhiOfYear`、`parseYearInput`、`formatYear`（DATA.md §5.2）；`tests/fixtures/era-expect.json` 覆盖 DATA.md §5.3 全部用例 + 每个朝代至少 1 例（≥ 80 例） |
| 1.4 | 底图：Natural Earth 海岸线/湖泊/河流 + 今省界（自建 PMTiles `base.pmtiles`），宣纸配色（DESIGN §13） |
| 1.5 | 政权（`Regime` 含多维 `labels`，DATA §4）与带 `vf/vt` 的疆域 piece；商、西周、春秋、战国政权与都城/封国点（`data-src/regimes/*.yaml`，置信度、claims 必填处必填）。v1 切片表（git `4f0f363`）只作参考，逐条按 DATA §4 已知错误修正 |
| 1.5b | `validate/territory.ts`：前 841–1911 逐年（更早每 10 年）断言“出现的政权必存续；存续且有领土的政权必出现或显示缺数据” |
| 1.6 | `TimelineDock`：朝代色带（非线性刻度，前 1600–前 841 压缩 8%）、并存政权流图、拖柄、播放（关键帧自动停顿）、年份徽章（双纪年 + 并立政权折叠）、年份/年号输入框 |
| 1.7 | zustand `AppState`（DESIGN §3.2）+ URL 同步（§3.9）；`t` 接受年号字符串 |
| 1.8 | 「看时期」模式最小版：右侧时期概览（并立政权及其纪年、都城） |
**验收**：
- 🤖 `era.test.ts` 全部通过（含 1582、627、626、955、1644、-221、-841、-842、-722、-140、1、解析用例）。
- 🤖 E2E：打开 `/?t=万历十年` → URL 规范化为 `t=1582`，徽章文本含“1582”“万历十年”“壬午”。
- 🤖 E2E：`/?t=955` 徽章含“显德二年”，展开后含“保大十三年”“应历五年”“广政十八年”。
- 🤖 E2E：`/?t=-1300` 徽章含“约”；`/?t=-841` 不含“约”。
- 🤖 拖柄 `aria-valuetext` 含公元与年号。
- 🤖 播放 ×1（e2e 中关闭关键帧停顿 `?nopause=1`）时 10 秒内 t 增加 180–220。
- 🤖 `territory.ts` 通过；`/?t=1700` 新疆北部不显示为清、`/?t=1900` 台湾不显示为清（措辞“日本侵占台湾时期”）、`/?t=270` 无蜀汉。
- 🤖 `/?t=-120` 年号旁有“追记”角标。
- 👁 截图：-1046、-260、221、955、1582 五个年份疆域。

## M2 政区单元与「查地方」（约 2 周）—— 核心
| # | 任务 |
|---|------|
| 2.1 | `scripts/fetch/tgaz.ts`：按 CJK 首字前缀遍历 `/tgaz/placename?n=` 收集 hvd id，再抓 `/placename/json/{id}`（strict=False 等价处理控制字符；限速 ≤ 2 req/s；断点续抓；缓存 `data-raw/tgaz/`）|
| 2.2 | `scripts/fetch/cbdb.ts`：下载 CBDB SQLite（单机版），导出 `ADDR_CODES`、`ADDR_BELONGS_DATA`、`ADDR_PLACE_DATA`（若有）至 JSON；仅用于补充 TGAZ 缺失的隶属与唐宋元明清地名 |
| 2.3 | `scripts/build/units.ts`：生成 `UnitVersion`/`UnitChange`（DATA.md §3.1），合并 1820/1911 断面重复，建 `preceded by` 反向索引，推断 merge/restore，输出人工复核清单 `data-raw/review/units-gaps.csv` |
| 2.4 | 今政区：geoBoundaries CHN ADM2（或 research A 推荐源）+ 中文名对照 → `place` 实体与今政区树 |
| 2.5 | `scripts/build/blocks.ts`：县积木分配（DATA.md §3.3），在 y ∈ 所有变动年份上增量计算，输出带 `vf/vt/fid/vid/level` 的 GeoJSONSeq → tippecanoe → `admin/units.pmtiles` |
| 2.6 | 地图：按 `t` 过滤（`setFilter`）、LOD（DESIGN §4.1）、hover/selected `feature-state`、单击上卷/Alt 下钻、重叠要素选择、标注规则与古今名并列 |
| 2.7 | `lookup.worker`：点 → 各层级单元（按 t），实体 id → 谱系/上级链/变动列表/同名异地 |
| 2.8 | `EntityPanel` + 页签框架；组件：`NowCard`、`NameLineageSwimlane`、`ParentStairs`、`ShapeFilmstrip`、`ChangeEventList`、`HomonymPanel`、`SourceList` |
| 2.9 | 搜索（古今名、繁简、实体类型前缀；结果按名称+时期+今地分组）；今政区树；“锁定地区” |
| 2.10 | 数据校验：谱系无环；版本区间不重叠于同一 lineage 同一通名；父版本区间覆盖子版本对应区间；每个 unit 有 ≥1 source |
**验收**（测试地：杭州、南京、开封、扬州、成都、绍兴）：
- 🤖 `units.test.ts`：`lineage('place:cn-330102', level='county')` 名称序列包含按序的 钱唐(-222–13) → 泉亭(14–22) → 钱唐(23–620) → 钱塘(621–1911)；州府序列含 会稽郡、吴郡、杭州、余杭郡、临安府(1129–1277)、杭州路、杭州府。
- 🤖 南京：上元县 761 起、江宁县 917 起并存；建业(212)→建邺(282)→建康(313) 序列存在。
- 🤖 开封：浚仪县 → 祥符县 1009 的 `rename` 事件存在；开封县（-112–446）的治所不在今开封市区（同名异地/治所迁移提示存在）。
- 🤖 扬州：广陵/江都/江阳 并存期正确；成都：华阳县 1669–1727 缺口被识别为 `merge`/`restore`。
- 🤖 绍兴：山阴县在 589–620 有缺口且同锚会稽县存续；`HomonymPanel('山阴县')` 含山西山阴。
- 🤖 E2E S1：搜索“杭州”→ 选中 → 沿革泳道出现 ≥ 4 个县名块；拖动泳道竖线到 1200，地图标注出现“临安府”。
- 🤖 E2E：在县级 LOD 点击任意县 → 选择卡 ≤ 100 ms 出现；再次单击 → 选中其上级州府。
- 🤖 E2E S5：今政区树“浙江省/绍兴市/越城区”→ 隶属阶梯图有 ≥ 3 层。
- 🤖 `units.pmtiles` ≤ 120 MB；任一瓦片 ≤ 500 KB（`pmtiles verify` + 自写脚本）。
- 🤖 拖动时间轴（Playwright + `performance` 记录）桌面平均帧时长 ≤ 20 ms。
- 👁 六个测试地在 -200、600、1000、1400、1800 的县级截图。

## M3 水系·运河 + 专题引擎 + 对比（约 2 周）
| # | 任务 |
|---|------|
| 3.1 | 河流/湖泊/海岸线分期数据（DATA §6，research B 推荐源；手绘部分在 `data-src/water/*.geojson` + yaml 元数据，置信度必填） |
| 3.2 | 运河/渠/堰：邗沟、鸿沟、灵渠、郑国渠、都江堰、白渠、通济渠、永济渠、江南河、汴河、济州河、会通河、通惠河、清江浦、中河等（几何：OSM 现存河段 ODbL + 手绘古段） |
| 3.3 | 专题引擎：YAML → JSON；章节 choreography（camera、show、dim、animate:grow/flow/pulse/morph/march、numbers、charts）；scrollytelling + 播放；“自由探索/回到叙事” |
| 3.4 | 专题：“大运河两千五百年”“黄河改道与淮河” |
| 3.4b | 学习层（DESIGN §18）：Lesson/QuizItem schema；五种题型；本地进度/收藏/笔记（IndexedDB）与导入导出；分享图 PNG（含二维码与署名）；第 1 门完整课 + 测验 |
| 3.5 | 对比模式：卷帘、并排、幽灵、政区差异（`diff.worker`，基于谱系）、差异清单（可导出 CSV）、古今透视镜 |
**验收**：
- 🤖 `/?m=story&story=grand-canal&ch=4` 打开后 `t=605`，地图中 `work:tongji-qu` 处于高亮状态。
- 🤖 大运河专题 ≥ 10 章，每章 `t`、`camera`、`sources` 齐全（schema 校验）。
- 🤖 `t=1127` 与 `t=1129` 黄河河道要素 id 不同；`t=1856` 黄河入渤海。
- 🤖 `diff(955,1111, level='county', bbox=开封府)` 结果含 `浚仪县→祥符县 rename`；E2E 打开对比·政区差异后清单计数 > 0 且点击清单项地图飞到对应县。
- 🤖 卷帘拖柄键盘可操作（←/→ 改变 5%）。
- 👁 `prefers-reduced-motion` 下专题无飞行动画。
- 🤖 第 1 门课每章有 ≥ 1 题；`pick-on-map` 题点中目标实体判为正确、偏离 > 判定半径判为错误；刷新后进度保留；导出 JSON 再导入后笔记一致。
- 🤖 专题所有 `quote` 通过 quotes.ts；所有叙事文本带 `review.status`，未审定显示“AI 辅助撰写 · 未审定”。

## M4 3D 地形·关隘·长城·军事·路线（约 2–3 周）
| # | 任务 |
|---|------|
| 4.1 | 3D：raster-dem（Mapterhorn 默认 / AWS 备选 / 自建同源备选，可配置）、hillshade、夸张滑杆、自动降级（DESIGN §10）；署名 Copernicus；境内高程精度处理（DESIGN §17 C4：剖面读数取整 20 m、标“示意”） |
| 4.2 | `ElevationProfile` 与剖面工具（DEM 采样：terrarium 解码，worker 内取瓦片像素）|
| 4.3 | 关隘 ≥ 16 个（山海关、居庸关、紫荆关、倒马关、雁门关、娘子关、函谷关、潼关、武关、大散关、剑门关、阳平关、嘉峪关、玉门关、阳关、虎牢关、偏关、宁武关），每个含 cameraPreset、profileLine、whyHere ≥ 2、battles |
| 4.4 | 长城分期段（OSM ODbL 几何 + 手工分期属性 + research B 来源）：战国各国、秦、汉（含河西、居延烽燧）、北魏/北齐/北周/隋、金界壕、明（九边） |
| 4.5 | 军事单元（九边重镇、卫所样本、唐藩镇、汉唐都护府）与战役（≥ 60 场，带坐标与年份，≥ 10 场带行军路径） |
| 4.6 | 路网：断面 汉/唐/宋/元/明/清；速度用分朝代程限表（DATA §8，唐据《唐六典》卷三，其他朝代须有出处，无出处不得上线）；结果标“模型估计”；`route.worker`（Dijkstra/A* + 坡度代价兜底）；路线表单与结果面板；跨时代比较 |
| 4.7 | 专题：“长城”“关中四塞与太行八陉”“蜀道”“安史之乱→藩镇→江淮命脉” |
**验收**：
- 🤖 `/?sel=pass:jianmen&p=60&terrain=1` 加载后 `map.getTerrain()` 非空，剖面图最高点与最低点差 ≥ 300 m。
- 🤖 模拟低端设备（`hardwareConcurrency=2`）时 3D 按钮禁用且显示晕渲。
- 🤖 `route('开封','杭州',1100,'official')` 返回分段含 `canal` 且总天数区间下限 ∈ [10, 30]；`route(...,1300)` 与 1100 路径不同。
- 🤖 路线计算 p95 ≤ 300 ms（20 组随机起终点）。
- 🤖 选中任一长城段 → 面板含 builder、builtFrom、context（对峙政权）、remains 字段（无数据显示“未知”）。
- 👁 剑门关、潼关、居庸关 3D 截图。

## M5 经济、物价、环境与图表坞（约 2 周）
| # | 任务 |
|---|------|
| 5.1 | 序列：户口（汉书地理志、续汉书、晋书、隋书、新旧唐书、元和志、宋会要、元史、明清实录/会典等可公开整理数，research C）、漕运量、Maddison 人均 GDP、IISH/GPIH 米价与工资、REACHES 灾害、温度重建 |
| 5.2 | `ChartDock`：时间轴对齐、缺数据留白、悬停广播、钉住序列 |
| 5.3 | 分析视图：地区时序、南北对比、因果链（专题内） |
| 5.4 | 漕运流图、户口密度分级设色、盐区/市舶司/榷场图层 |
| 5.5 | 物价卡与换算器（DATA §9）；单位换算表（历代尺、升、斤、亩）；`price.test.ts` |
| 5.6 | 专题：“漕运：帝国的生命线”“经济重心南移” |
**验收**：
- 🤖 `convert({y:735, region:'guanzhong', amount:13, currency:'文', good:'rice', per:'斗'})` 返回 ≥ 1 种方法、每种方法 `lo<hi`，且无单一数字字段。
- 🤖 某方法缺输入时该方法结果为 `null`，UI 显示“无可靠数据”。
- 🤖 ChartDock 在序列缺年份处不连线（SVG path 有 ≥ 2 段）。
- 🤖 选中“扬州”且图表坞打开时至少显示 1 条该地序列，或显示“该地暂无序列数据”。

## M6 移动端、引导、无障碍、性能、离线（约 1 周）
| # | 任务 |
|---|------|
| 6.1 | 移动端布局（DESIGN §14）：底部三段抽屉、精简时间轴、模式下拉 |
| 6.2 | 引导 4 步 + 每模式空状态“试试看”深链（S1–S10） |
| 6.3 | 快捷键（DESIGN §3.9）与帮助浮层（`?`） |
| 6.4 | Service Worker、PMTiles LRU 缓存、离线降级 |
| 6.5 | axe-core、Lighthouse、性能预算（DESIGN §15.4） |
**验收**：
- 🤖 Playwright iPhone 13 视口：S1 流程可完成；底部抽屉三段高度可切换。
- 🤖 axe-core：0 个 serious/critical。
- 🤖 首屏 JS ≤ 400 KB gzip（`vite build` 报告）。
- 🤖 断网刷新后应用壳与年号可用、3D 自动降级。
- 🤖 S1–S10 深链接全部可打开且无 console error。
- 🤖 课堂演示模式 `?present=1`：PageDown 翻章；字号 ≥ 20px。
- 🤖 每个地图视图都有表格替代视图入口。

## M-C 合规与正式发布门禁（任何面向公众的发布之前；路线取决于 DESIGN §21 Q1/Q2）
| # | 任务 |
|---|------|
| C.1 | 现代底图合规：默认不画国界；中国全图范围带南海诸岛附图、钓鱼岛/赤尾屿可见；maxBounds 南界 ≤ 3.5°N；移除第三方现状标注 |
| C.2 | 敏感区域（台湾、南海、新疆、西藏、东北）历史疆界审校清单逐切片签核；STYLE_GUIDE 定稿 |
| C.3 | 按 Q1 选定路线：送审材料准备（与有资质单位合作）/ 境外站点限定 / 仅私有演示；页脚审图号位与 2 年到期提醒 |
| C.4 | 托管：自有域名；按 Q2 境内备案 + 国内 CDN/OSS 或 DNS 分线路；所有运行时资源同源；R2/OSS 配置 CORS + Range |
| C.5 | 静态摘要页 + sitemap + OG 图（SEO 与微信分享） |
| C.6 | 史实抽检：每里程碑随机抽 ≥ 10% 条目人工核对 |
**验收**：🤖 C.1 CI 断言全部通过；👁 C.2 清单 100% 签核；👁 国内三网拨测首页与首屏数据成功率 ≥ 95%；👁 史实抽检通过率 ≥ 95%；🤖 style-lint 0 命中；👁 微信内置浏览器、iOS Safari、一款国产浏览器真机走通 S1。

## M7+ 横向扩展
按朝代逐段扩展纵切片之外的数据（每段重复 M2–M5 的数据任务与内容审校），并落地 DESIGN §20 扩展维度（制度时间带、对外关系连线、海防海禁、人口迁徙、晚清条约口岸与割地）。每扩一段都须重新通过 M-C 的 C.2 与 C.6。
