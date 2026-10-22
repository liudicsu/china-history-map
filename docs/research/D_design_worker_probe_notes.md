# D. 设计/集成者的数据探针笔记（2026-10-22，Asia/Shanghai）
> 由设计主线在第二轮早期实测所得；A/B/C 报告如有更详细内容以其为准。原始缓存：/workspace/probe/

## 1. TGAZ（https://chgis.hudci.org/tgaz/）实测
- 规范记录 JSON：`/tgaz/placename/json/{hvd_id}`；字段：spellings（繁/简/拼音）、feature_type、temporal.begin/end（**闭区间**，如 621~1911）、spatial.lat/lng + present_location（"今浙江杭州市"）、historical_context.{part of[]（带起止年的上级链）, subordinate units[], **preceded by[]**}、**source note（HTML 沿革考证，引正史地理志、元和志、舆地纪胜、嘉庆一统志，含页码）**、license "CC BY-NC 4.0"。JSON 内含控制字符，需 `strict=False` 解析。
- 检索 `/tgaz/placename?n=前缀&yr=&ftyp=&p=&fmt=json` —— 必须带 n；CORS `*`。
- 无 "succeeded by" 字段：向后链接需反查（建立 preceded_by 逆索引）。
- 1820/1911 时间断面记录是独立 id（hvd_579、hvd_1234、hvd_12xxxx），present 文本不同，需与时间序列合并去重。
- 时间范围 -222 ~ 1911；1912 以后（如钱塘+仁和→杭县）不在库内，需人工补。

### 实测谱系（县级，按 preceded by 回溯）
- 杭州：钱唐县 -222~13（会稽郡）→ 泉亭县 14~22（王莽）→ 钱唐县 23~620（会稽郡 23~128 → 吴郡 129~548 → 吴州 549 → 吴郡 550~586 → 钱塘郡 587~588 → 杭州 589~606 → 余杭郡 607~620）→ 钱塘县 621~1911（杭州 621~741 → 余杭郡 742~757 → 杭州 758~1128 → 临安府 1129~1277 → 杭州路 1278~1365 → 杭州府 1366~1911）。source note 详述“唐以国号改唐为塘”及县治四迁。
- 南京：秣陵县 -210~-129（鄣郡）→ 秣陵侯国 -128~-115 → 秣陵县 -114~13 → 宣亭县 14~29 → 秣陵县 30~211 → 建业县 212~279 → 建邺县 282~312 → 建康县 313~588（丹阳郡/丹阳尹）；另线 临江县 280 → 江宁县 281~589 → 江宁 590~619 → 归化县 620~624 → 金陵县 625 → 白下县 626~634 → 江宁县 635~760 → 上元县 761~1355（润州→升州→金陵府→江宁府→升州→江宁府→建康府→建康路→集庆路）→ 上元县 1357~1911（应天府→江宁府）；江宁县 917~1911 同上级链。
- 开封：大梁县 -225~-138；启封县 -221~-197 → 启封国 -196~-180 → 开封国（侯国）-179~-113 → 开封县 -112~446（避景帝讳改启为开）；浚仪县 -137~493、526~605、606~616、617~1008 → 祥符县 1009~1911（大中祥符二年改）。开封县故城在今朱仙镇东南（异地同名！）。
- 扬州：广陵县 -223~13 → 安定县 14~22 → 广陵县 23~220、280~597 → 邗江县 598~604 → 江阳县 605~618、644~936 → 广陵县 937~1071；江都县 285~606（治长江沙洲上，今扬州西南）→ 607~1358 → 1361~1911。
- 成都：成都县 -314~1911（单条记录跨 2200 年）；蜀县 643~757 → 华阳县 758~1669、1727~1911（1669–1727 并入成都县，空档即“省并”事件）。
- 绍兴：山阴县 -222~588、621~624、686~766、772~811、815~1911（多次省入会稽县又复置，空档=合并事件）；会稽县 589~1911（preceded by 山阴县）。CBDB 另有 山陰縣 @ 山西应州/大同府（112.94,39.44）→ **同名异地**典型。

结论：TGAZ 足以给出**治所点 + 县级/州级名称 + 上级链 + 前身**的完整谱系（-222~1911），并附可引用的考证文本；但**没有县界面**，也缺 1912 后衔接与部分合并/析置的“去向”。

## 2. CHGIS V6 Dataverse（https://dataverse.harvard.edu/dataverse/chgis_v6）
- 数据集：Time Series County **Points**（Q9VOF5，仅点）、Time Series Prefecture Points（WW1PD6）、Time Series Prefecture **Polygons**（I0Q7SM，31 MB，前 222–1911；1350 年前有缺口）、1820 Layers（ST5KKM：cnty_pts、pref_pgn、prov_pgn、coded_rvr_lin、lks_pgn、twn_pts）、1911 Layers（HHVVHX：**cnty_pgn 8.7 MB**、pref_pgn、prov_pgn…）、Ming Courier Routes & Stations（SB8ZTM）。
- Dataverse 元数据多处标 “CC0 1.0”，但随附 README/EULA：仅限非商业学术与教育；**禁止“整层”公开再分发与网络下载式分发**，允许在作品中使用“部分”（portions）并引用。→ 视为 EULA 约束，**不得把 V6 整层放进公开仓库**；需向 chgis@fas.harvard.edu 申请书面许可（开放问题）。
- Hartwell China Historical GIS（doi:10.7910/DVN/29302，Dataverse 标 CC0，README 称受 CHGIS V5 EULA 约束，仅非商业学术）：742、1080、1200、1280、1391 五个年份的县/府/全国三级面，方法正是“以 1990 年代县界为积木的 co-location”。字段 CODE 与 H_* 为历史隶属层级。→ 方法上印证我们的“现代县积木”路线；数据使用同样需许可。

## 3. CBDB（https://cbdb.hsites.harvard.edu/）
- SQLite：cbdb_20261017（HuggingFace cbdb/cbdb-sqlite），许可：**当前单机版范围内数据 CC BY-NC-SA 4.0**；超出单机版的新数据为 NC-ND 且禁止公开查询服务 → 只用单机版。
- ADDR_CODES 30,160 条（15,558 有坐标，10,998 有 CHGIS_PT_ID 对照），ADDR_BELONGS_DATA 37,180 条隶属（带起止年）。唐、宋、元、明、清覆盖最好；示例：江都 618–907 隶属 江都郡/兖州/邗州/扬州/广陵郡 分段；山陰 同名异地（绍兴 vs 应州）。
- NIAN_HAO 682 条（年粒度，无月份）：西汉建元起，含十六国、五代十国、辽夏金、南明、大西、大顺。查询：627→贞观；955→后周显德/后蜀广政/南汉乾和/南唐保大/辽应历（吴越行后周年号，北汉此年仍用乾祐，需补）；1644→崇祯/顺治/弘光/大西大顺/大顺永昌。-221 无（先秦无年号）。

## 4. 年号 / 纪年
- **DDBC 时间规范资料库**（https://authority.dila.edu.tw/time/，下载 authority_time_chinese.2012-02.zip，**CC BY-SA 3.0**）：932 个年号/帝王纪年段，387 帝王，102 朝代（含五代十国诸国、南明、西夏、辽金），**t_month 条目（本笔记初测记为 18,027；A 报告用 GitHub 完整 SQL 实测为 56,327，以 A 为准；每月首尾 JDN、干支、闰月）**→ 可精确到月处理年中改元。最早月表始于秦始皇二十七年（JDN 1641025）。
- Wikidata “Chinese era name”（Q845538）实例仅 75 条 → 不作主源。
- GitHub：rosemori/ChineseEraConverter（无许可证；但其 sources.csv 揭示可用来源：DDBC 2012-02、教育部《重编国语辞典》年号索引、史记十二诸侯年表/六国年表（ctext 原典公版）、夏商周断代工程、国标草案《日历体系代码 第2部分：中国》）→ 只借来源清单，不用其数据。6tail/lunar-javascript、tyme4ts（MIT）：干支/农历计算可用，但不含历史年号。
- 许可组合：DDBC（BY-SA 3.0）不能并入 NC-SA 数据库 → 作为**独立数据文件**单独以 CC BY-SA 3.0（或 4.0）发布；CBDB 年号用于交叉核对。

## 5. 其他
- DEM：AWS Terrain Tiles（terrarium PNG，CORS *，0.12 s）；**Mapterhorn**（tiles.mapterhorn.com/{z}/{x}/{y}.webp，terrarium 编码 512px，CORS *，PMTiles 可按 bbox 抽取；源 Copernicus GLO-30，可复制分发，须署名 “© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA”）。
- OSM 长城：北京附近 bbox 1,026 条 way，821 条 historic=citywalls，779 条 historic:civilization=imperial_chinese，**无 start_date/朝代标签** → 几何可用（ODbL，须署名且派生数据库 ODbL），分期归属需人工。
- Wikidata 战役（位于中国/中华民国）340 个，148 有坐标，326 有日期 → 仅可作种子。
- ORBIS v2：节点/边表 CC BY 3.0（purl.stanford.edu/mn425tz9757），代码 MIT（emeeks/orbis_stanford）；边含 km、成本、天数、类型 → 路网模型直接借鉴。
- 明代驿站驿路：CHGIS V6 Ming Courier Routes & Stations（基于杨正泰《明代驿站考》+1903 邮政图，Dataverse 标 CC0，但同属 CHGIS EULA 体系 → 同样需许可/仅本地）；CCTS 明代驿站驿路 WMTS（仅浏览）。
- 价格：IISH Historical Prices and Wages（hdl:10622/VY7UY3，**CC BY-SA 4.0**，含 GPIH 中国米价 961–1910、清代工价等）；清代粮价资料库（中研院近史所，需账号，未见再分发许可 → 仅引用汇总/需申请）。
- 灾害/气候：REACHES（NOAA NCEI 镜像，1368–1911，旱/涝/蝗/饥荒编码，美国政府公开）。
- 交互参照：今昔マップ（2/4 屏同步、新旧地形图切换、点击取高程、测距、图幅来源年份显示）；allhistory 全历史地图需登录（未能实测）；Mapbox storytelling 模板（按章节 config 驱动镜头与图层透明度）。
STATUS: DONE
