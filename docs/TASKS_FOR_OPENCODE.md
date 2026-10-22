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
| 1.1 | `scripts/fetch/ddbc-time.ts` 从 GitHub `DILA-edu/Authority-Databases`（authority_time/SQL/authority_time_chinese.sql）取 DDBC 時間規範資料庫，MySQL→SQLite，导出 t_era/t_emperor/t_dynasty/t_month（56,327 行）；按 DATA §5.1 **正月锚点**生成 EraYear；应用 `overrides.yaml`（补秦王政二十六年、大顺永昌、大西大顺，去重太初/元封，西辽延庆 claims，1644 南明行）；`scripts/build/eras.ts` → `public/data/eras/eras.json`（EraSpan + MonthRow 压缩：月以 `startJdn` 差分编码）+ `LICENSE.md`（CC BY-SA 3.0，署名法鼓文理学院） |
| 1.2 | `data-src/eras/pre-qin.yaml`（约 1,200 行）：前 841–前 477 周王 + 十二诸侯；前 476–前 221 周王 + 七国（`confidence: medium` + 《竹书纪年》系统 claims）；前 1600–前 841 商、西周王年（断代工程，`approx: true` + 争议 claims），数值见 DATA §5.1 |
| 1.3 | `src/lib/era/`：`getYearLabels`、`parseTraditional`、`parseYearInput`、`formatYear`、`toAstro/fromAstro`（DATA §5.3）；`tests/fixtures/era-expect.json` 覆盖 DATA §5.4 全部用例 + 每个朝代至少 1 例（≥ 80 例），每例附来源 |
| 1.4 | 底图：Natural Earth 海岸线/湖泊/河流 + 今省界（自建 PMTiles `base.pmtiles`），宣纸配色（DESIGN §13） |
| 1.5 | 政权（`Regime` 含多维 `labels`，DATA §4）与带 `vf/vt` 的疆域 piece；商、西周、春秋、战国政权与都城/封国点（`data-src/regimes/*.yaml`，置信度、claims 必填处必填）。v1 切片表（git `4f0f363`）只作参考，逐条按 DATA §4 已知错误修正 |
| 1.5b | `validate/territory.ts`：前 841–1911 逐年（更早每 10 年）断言“出现的政权必存续；存续且有领土的政权必出现或显示缺数据” |
| 1.6 | `TimelineDock`：朝代色带（非线性刻度，前 1600–前 841 压缩 8%）、并存政权流图、拖柄、播放（关键帧自动停顿）、年份徽章（双纪年 + 并立政权折叠）、年份/年号输入框 |
| 1.7 | zustand `AppState`（DESIGN §3.2）+ URL 同步（§3.9）；`t` 接受年号字符串 |
| 1.8 | 「看时期」模式最小版：右侧时期概览（并立政权及其纪年、都城） |
**验收**：
- 🤖 `era.test.ts` 全部通过（DATA §5.4 全表：1582、627、626、955 七方、1644、220 三号、1127 五号、-104 去重、-221、-220、-841、-842、-722、-140 追记、1911、建元多解、解析与天文纪年换算）。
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
| 2.1 | `scripts/fetch/tgaz-dump.ts`：下载 TGAZ 2018 MySQL dump（Dataverse doi:10.7910/DVN/H3OB28，锁 sha256）→ SQLite；`tgaz-api.ts`：对六城等关键记录从 `https://chgis.hudci.org/tgaz/placename/json/hvd_<id>` 增量刷新并取 `source note`（JSON 含控制字符需宽松解析；≤ 2 req/s；缓存）|
| 2.2 | `scripts/fetch/cbdb.ts`：**锁定不晚于单机版（CBDB_BJ_20260602）的历史快照**（如 HF `history/CBDB_20250520`）+ sha256，导出 `ADDR_CODES`、`ADDR_BELONGS_DATA`（本版无 ADDR_PLACE 表）；过滤明代巡抚/总督/兵备道等非正式层；补 TGAZ 缺口（如宋金开封府）与先秦封国/县邑点 |
| 2.3 | `scripts/build/units.ts → clusters.ts → assign.ts`：生成 `UnitVersion`/`UnitChange`/`LineageCluster`/`CountyYearSegment`（DATA §3.2–3.3），合并 1820/1911 断面，`preceded by` 反向索引，begin/end rule 与 censoredEnd，断链补洞（`data-src/patches/*.yaml`，每条带出处），输出覆盖率热力图与复核清单 |
| 2.4 | 今政区：geoBoundaries CHN ADM2（PDDL，积木）+ modood 区划代码/民政部 2024 名称 → `place` 实体与今政区树；`place-crosswalk.csv`；OSM admin_level=6 仅入 `osm` 包作参考层（DATA §3.4） |
| 2.5 | `scripts/build/blocks.ts`：县积木 dissolve（DATA §3.4），在 y ∈ 所有变动年份上增量计算，输出带 `vf/vt/fid/vid/level` 的 GeoJSONSeq → tippecanoe → `admin/units.pmtiles` |
| 2.6 | 地图：按 `t` 过滤（`setFilter`）、LOD（DESIGN §4.1）、hover/selected `feature-state`、单击上卷/Alt 下钻、重叠要素选择、标注规则与古今名并列 |
| 2.7 | `lookup.worker`：点 → 各层级单元（按 t），实体 id → 谱系/上级链/变动列表/同名异地 |
| 2.8 | `EntityPanel` + 页签框架；组件：`NowCard`、`NameLineageSwimlane`、`ParentStairs`、`ShapeFilmstrip`、`ChangeEventList`、`HomonymPanel`、`SourceList` |
| 2.9 | 搜索（古今名、繁简、实体类型前缀；结果按名称+时期+今地分组）；今政区树；“锁定地区” |
| 2.10 | 数据校验：谱系无环；版本区间不重叠于同一 lineage 同一通名；父版本区间覆盖子版本对应区间；每个 unit 有 ≥1 source |
**验收**（测试地：杭州、南京、开封、扬州、成都、绍兴）：
- 🤖 `units.test.ts`：`lineage('place:cn-330102', level='county')` 名称序列包含按序的 钱唐(-222–13) → 泉亭(14–22) → 钱唐(23–620) → 钱塘(621–1911)；州府序列含 会稽郡、吴郡、杭州、余杭郡、临安府(1129–1277)、杭州路、杭州府。
- 🤖 南京：上元县 761 起、江宁县 917 起并存；建业(212)→建邺(282)→建康(313) 序列存在。
- 🤖 开封：浚仪县 → 祥符县 1009 的 `rename` 事件存在；开封县（-112–446）的治所不在今开封市区（治所迁移提示存在）；开封县 758–1287 的上级链经补洞后非空（来源含 CBDB 或 patch）。
- 🤖 同名异地：搜索“应天府”“临安府”“东京”“越州”“山阴县”“广陵县”各返回 ≥ 2 组且今地不同。
- 🤖 `coverage.ts` 报告：东南七省（浙闽粤赣湘皖苏）现代县 × 年 中 `seat|within` 占比 ≥ 80%（MVP 区域门槛）；全国结果写入报告不设门槛。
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
| 3.1 | 河流/湖泊/海岸线分期（DATA §6 关键帧：黄河 7 帧、淮河 3 帧含 1851 入江、7 湖泊、5 岸段）：航点法手工数字化（`data-src/water/*.geojson`，每条附 waypoints 与来源），1495–1855 沿“废黄河”、1855 后用现代河道；现代水系用 Natural Earth + HydroSHEDS 简化衍生 |
| 3.2 | 运河/渠/堰（DATA §6 年表，带 `status` 区间）：现代段取 OSM relation 1112801/14416255/19773466（`osm` 包）；古段（汴河、永济渠、会通河/济州河、胶莱运河等）独立手绘入 `core`，**不贴 OSM 描线**（否则须归 ODbL） |
| 3.3 | 专题引擎：YAML → JSON；章节 choreography（camera、show、dim、animate:grow/flow/pulse/morph/march、numbers、charts）；scrollytelling + 播放；“自由探索/回到叙事” |
| 3.4 | 专题：“大运河两千五百年”“黄河改道与淮河” |
| 3.4b | 学习层（DESIGN §18）：Lesson/QuizItem schema；五种题型；本地进度/收藏/笔记（IndexedDB）与导入导出；分享图 PNG（含二维码与署名）；第 1 门完整课 + 测验 |
| 3.5 | 对比模式：卷帘、并排、幽灵、政区差异（`diff.worker`，基于谱系）、差异清单（可导出 CSV）、古今透视镜 |
**验收**：
- 🤖 `/?m=story&story=grand-canal&ch=4` 打开后 `t=605`，地图中 `work:tongji-qu` 处于高亮状态。
- 🤖 大运河专题 ≥ 10 章，每章 `t`、`camera`、`sources` 齐全（schema 校验）。
- 🤖 `t=1127` 与 `t=1129` 黄河河道要素 id 不同；`t=1856` 黄河入渤海；`t=1852` 淮河主流经高邮湖入江。
- 🤖 每条河道/湖泊/岸线要素有 ≥ 3 个带来源的 waypoints。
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
| 4.3 | 关隘 ≥ 30 个（DATA §7 首批清单），Wikidata 初值 + **全部人工核对**（修复昆仑关、大庾岭；函谷/阳平/玉门拆 versions），每个含 cameraPreset、profileLine + annotations、whyHere ≥ 2、battles；太行八陉、蜀道为线状通道；`validate/passes.ts` 坐标省份告警 |
| 4.4 | 长城分期段（OSM 墙体几何 + greatwallarchive 点 2 km 缓冲赋 `dynastyGuess` 并人工复核，全部在 `osm` 包；OSM 稀疏的战国/秦/汉/北朝/金段手工连线入 `core`）：战国各国、秦、汉（含河西、居延烽燧）、北魏/北齐/北周/隋、金界壕、明（九边） |
| 4.5 | 军事单元（九边十一镇、明卫 375（许可确认后）、唐方镇约 50、汉唐都护府、屯田/牧监点）与战役（Wikidata ~150 + 手工 30；chinawarfare 仅内部校对；11 个带 steps 与 logistics 的战役：长平、巨鹿、垓下、赤壁、淝水、安史之乱、靖康、襄阳、土木堡、萨尔浒、山海关） |
| 4.6 | 路网：明代驿路驿站（Dataverse SB8ZTM，许可核对后）为首个骨干网；运河/水路由 `Work.status` 生成边（多段 `valid`）；唐宋清手工；离线越野边（`offroad.py`）；断面 汉/唐/宋/元/明/清；速度用分朝代程限表（DATA §8，唐据《唐六典》卷三，其他朝代须有出处，无出处不得上线）；结果标“模型估计”；`route.worker`（Dijkstra/A* + 坡度代价兜底）；路线表单与结果面板；跨时代比较 |
| 4.7 | 专题：“长城”“关中四塞与太行八陉”“蜀道”“安史之乱→藩镇→江淮命脉” |
**验收**：
- 🤖 `/?sel=pass:jianmen&p=60&terrain=1` 加载后 `map.getTerrain()` 非空，剖面图最高点与最低点差 ≥ 300 m；潼关预设剖面北端 < 450 m、南端 > 1,000 m。
- 🤖 主 DEM 源被阻断时 3 s 内切换到回退源。
- 🤖 模拟低端设备（`hardwareConcurrency=2`）时 3D 按钮禁用且显示晕渲。
- 🤖 路由验收（research B §7.5）：
  - A1 `开封→杭州, 1100, grain-barge`：经汴河—淮河—楚州—邗沟—扬州—京口—江南运河，总长 1,200–1,300 km。
  - A2 `开封→杭州, 1400`：不含汴河边，**不含会通河边**。
  - A3 `北京→杭州, 1300`：含通惠河与会通河边。
  - A4 `北京→杭州, 1400`：会通河 1391–1411 淤塞 → 不含会通河，选海运或绕行，天数 > A3 与 A5。
  - A5/A6 `北京→杭州, 1500 / 1700`：1700 路径含泇河或中河，黄河段长度 < 1500 路径。
  - A7 `北京→杭州, 1870`：张秋段截断 → 含 `sea` 边。
  - B1 `长安→成都, 750, official`：经大散关或褒斜道之一、金牛道、剑门关节点；B2 封锁剑门关后经阴平道，`confidence: low` 且天数更长。
  - C1 `洛阳→长安, 756`：封锁潼关后经武关或蒲津。
- 🤖 路线计算 p95 ≤ 300 ms（20 组随机起终点）。
- 🤖 选中任一长城段 → 面板含 builder、builtFrom、context（对峙政权）、remains 字段（无数据显示“未知”）。
- 👁 剑门关、潼关、居庸关 3D 截图。

## M5 经济、物价、环境与图表坞（约 2 周）
| # | 任务 |
|---|------|
| 5.1 | 序列（DATA §9–10，统一 `Observation` 外壳）：P0 先做 元海运 47 年、汉书地理志 103 郡国户口 + 铁官/盐官/工官点、唐宋明清漕运原文数据点、明清府级面板（仅属性）、REACHES、Ge 2013、Bai–Kung、Maddison、GPIH 米价/工资（许可确认前仅派生值）、度量衡表；P1 新唐书天宝/元丰九域志/宋史崇宁/元史户口解析、清史稿财政 8 帧、市舶司/榷场/盐场点 |
| 5.2 | `ChartDock`：时间轴对齐、缺数据留白、悬停广播、钉住序列 |
| 5.3 | 分析视图：地区时序、南北对比、因果链（专题内） |
| 5.4 | 漕运流图、户口密度分级设色、盐区/市舶司/榷场图层 |
| 5.5 | 物价卡与换算器（DATA §9.5：米价/工资/白银/GDP 份额四法、`modern-anchors.yaml`、UnitConv、ExchangeRate）；`price.test.ts` 以五个算例为期望区间 |
| 5.6 | 专题：“漕运：帝国的生命线”“经济重心南移” |
**验收**：
- 🤖 `price.test.ts`：五个算例（725 文、熙宁两、万历两、1760 两、1900 两）各方法区间与 DATA §9.5 期望重叠 ≥ 80%；所有结果 `lo<hi`，无单一数字字段；熙宁工资法返回 null。
- 🤖 `cnnum` 汉字数字解析：“千二百二十三萬三千六十二” = 12,233,062。
- 🤖 户口断面之间不插值：`t=1000` 显示的户口图层角标为最近断面年份。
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
