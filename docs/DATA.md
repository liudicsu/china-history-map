# 舆图千年 · 数据文档（来源 · 许可 · 模型 · 流水线）

> v2.3（2026-10-22，已整合调研 A/B/C、两轮查漏评审〔处理见 research/GAP_RESOLUTION.md〕与用户决定 D1–D8，见 DESIGN §21）。时间轴与疆域层构建范围现为 **907–1368**（`MVP_RANGE` 半开区间 [907, 1369)）；原设计纵切片为 907–1279。纪年表除外（全量导入）。与 [`DESIGN.md`](DESIGN.md) 配套。调研原文见 [`docs/research/`](research/README.md)。
> **年份约定**：存储与 API 一律用**历史纪年整数**，公元前为负，**无 0 年**（前 1 年之后是 1 年）。只有在两个地方转换为天文纪年（`astro = y < 0 ? y + 1 : y`）：① 干支公式；② 与 Wikidata RDF/SPARQL（`-0206` = 前 207 年）、DDBC JDN 换算交互时。区间一律 **[validFrom, validTo)** 半开（TGAZ 闭区间 `end` 入库时 +1）。单元测试必须覆盖这两处换算。
> 本文所有“✅ 实测”均有调研记录；“⚠️ 待核”的数字与许可入库前必须回到原文/原站核对；“⛔”为历史标注，2026-10-24 起许可不再阻断构建（ADR 0006）；2026-12-05 所有者决定公开部署，见 §1 补记。

## 目录

0. ID 规则
1. 数据包与许可分层（含来源总表、ODbL 兼容决定、现代底图与国界）
2. 实体通用字段（来源、置信度、多说、日期）
3. 政区单元：来源实测、版本、谱系、现代县积木与逐年归属
4. 政权与疆域
5. 纪年：DDBC 月表、先秦表、查询规格、单元测试
6. 水系、湖泊、海岸线、运河水利
7. 长城、关隘、军事
8. 路网与路线规划
9. 经济：漕运、户口、财政贸易、物价货币、度量衡
10. 环境与冲击
11. 地名搜索（古今名、同名异地）
12. 构建流水线、体量与校验
13. 待办许可函与开放问题

---

## 0. ID 规则（冻结合同）

- `place:cn-<GB/T 2260 六位代码>`（今政区，代码来自 modood/Administrative-divisions-of-China，WTFPL）；`unit:hvd_<n>`（TGAZ 记录）或 `unit:x-<slug>`（自建补充）；`regime:<pinyin-slug>`；`cluster:<slug>`（谱系簇）；其余 `{type}:<pinyin-slug>`。
- 开工前在 `schema/`（TS 类型 + JSON Schema + 枚举表 + `ids.registry.json`）冻结；改动走 ADR（`docs/adr/`）；CI 检查唯一性与引用完整性。各 agent 只写自己目录，合并时跑全量校验。

## 1. 数据包与许可分层

代码 MIT。站点整体是**汇编作品**（collection），数据按来源许可**分包发布**，只在**运行时叠加**，不在源数据层合并（OSM 与 CC NC/SA 数据、**任何 NC（含纯 BY-NC）与任何 SA** 均不可合并改编；构建期把一个包的派生值写进另一个包也算合并，见 §1.2“构建期派生值”）。用户已决定接受多许可并存（D6），CBDB 与 OSM 均可使用；兼容规则见 §1.2。

**个人本地使用（2026-10-24，ADR 0006）**：当时本仓库按仅供用户个人本地使用、不分发处理，并移除 GitHub Pages 部署。版权/许可不再阻断谭其骧《中国历史地图集》（谭图）、CHGIS、TGAZ、Cliopatria、historical-basemaps 等来源用于几何或属性。来源、`tracedFrom`、置信度等学术溯源要求继续保留。

**后续覆盖（2026-12-05）**：所有者已决定公开仓库，并将学习地图部署到 https://liudicsu.github.io/china-history-map/（必须带尾斜）。公开站点含谭图 / CHGIS 等相关构建产物；所有者已知晓并接受不送审的残余风险。许可不再阻断构建、溯源要求继续保留；不能据此宣称上游授权已清。CHGIS V6 原包 zip 仍不得提交进 git。详见 ADR 0006 后续覆盖。

| 数据包（`public/data/<pkg>/`）  | 内容                                                                                                                                                                                                                                           | 主要来源                                                                                                                                                                                                                                                                                                                                       | 发布许可                                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `core`                          | 政权表、手绘疆域 piece、都城/遗址点、专题、课程与测验、色板、关隘、战役、自录史籍数字（户口、漕运、财政）、自绘河道/湖泊/海岸/古运河、**现代底图（国界/省界/南海诸岛/断续线，§1.3）**                                                          | 自建（据公版原典）、Natural Earth 5.1.1 含 CHN 视角（PD）、geoBoundaries CHN ADM2 dissolve 的国界与省界（PDDL）、Wikidata（CC0）、Maddison（CC BY 4.0）、REACHES/Ge 2013（NOAA PD）、Bai–Kung、明清府级面板（CC0，仅属性）、Zenodo 疫病/旱涝（CC BY 4.0）、greatwallarchive 子集（CC BY 4.0）、明代驿路驿站/茶马古道（Dataverse CC0 ⚠️见 §13） | **CC BY-NC 4.0**                                                                                                                          |
| `admin`                         | 政区单元版本、谱系、变动事件、治所点、`county_year_segment`、由 ADM2 积木 dissolve 的历史政区面、由政区面 dissolve 的疆域 piece                                                                                                                | TGAZ（API 记录 CC BY-NC 4.0；dump 坐标虽标 Dataverse CC0，按 API 从严视同 BY-NC，**只进 admin / econ-nc**，2026-10-22 决定）、CBDB 单机版范围（CC BY-NC-SA 4.0）、geoBoundaries CHN ADM2（ODC-PDDL 1.0，2017，2,391 块）                                                                                                                       | **CC BY-NC-SA 4.0**                                                                                                                       |
| `eras`                          | 年号/帝王纪年、月表；构建期算出的事件 JDN/公历日期（`event-dates.json`，见 §2）                                                                                                                                                                | DDBC 時間規範資料庫（GitHub 副本 CC BY-SA 3.0 Unported；官网下载页 CC BY-SA 2.5 TW）+ 公版史籍年表（自录）                                                                                                                                                                                                                                     | **CC BY-SA 4.0**（2026-10-22 决定：3.0 与 2.5 的改编均可以更高版本 BY-SA 发布，§13 L11 已关闭；独立文件；CBDB NIAN_HAO 只作校验，不并入） |
| `osm`                           | OSM 长城墙体、京杭运河/灵渠/通惠河等现代运河线、现代水体（MVP 用于太湖、洪泽湖岸参照）、`wall_osm_map.csv`（OSM way id ↔ 本站 `wall:*` id），及写入同一文件的分期属性（`dynastyGuess`、`builtFrom` 等，只来自本站自录或 CC BY/CC0 来源）       | OpenStreetMap（ODbL 1.0；Geofabrik china-latest.osm.pbf + osmium 抽取，不依赖 Overpass）、greatwallarchive（CC BY 4.0，可并入 ODbL）                                                                                                                                                                                                           | **ODbL 1.0** + 抽取脚本与日期。**不含 OSM 行政边界**（§1.2 第 5 条）                                                                      |
| `econ-sa`                       | 依赖 BY-SA 来源的价格/工资序列（IISH HPW 派生）                                                                                                                                                                                                | IISH（CC BY-SA 4.0，D 笔记实测）；自录部分随之 BY-SA                                                                                                                                                                                                                                                                                           | **CC BY-SA 4.0**                                                                                                                          |
| `econ-nc`                       | 依赖 NC 来源的统计：CBDB 进士/人物地理、明代乡试举人（CC BY-NC 4.0）、书院（CC BY-NC-SA 4.0）；GPIH 转录序列（许可未声明 ⚠️，门禁类别 `CITATION-ONLY`：只进本包、只发布派生十年/朝代聚合值并附引用；§13 L5 原 release 阻断已按 ADR 0006 取消） | —                                                                                                                                                                                                                                                                                                                                              | **CC BY-NC-SA 4.0**                                                                                                                       |
| `dem`                           | 同源 DEM 兜底（`dem-cn-z7.pmtiles`、`dem-mvp-z10.pmtiles`，从 Mapterhorn `planet.pmtiles` 截取，只含高程，不与其他数据合并）                                                                                                                   | Copernicus GLO-30（Copernicus DEM 许可，门禁类别 `COPERNICUS-DEM`）经 Mapterhorn                                                                                                                                                                                                                                                               | **沿用 Copernicus DEM 许可 + 署名**（独立包，2026-10-22 决定；不放 core）                                                                 |
| 运行时外部                      | DEM（Mapterhorn，Copernicus GLO-30 署名；回退 AWS Terrain Tiles）                                                                                                                                                                              | —                                                                                                                                                                                                                                                                                                                                              | 运行时署名                                                                                                                                |
| **本地参考（`data-private/`）** | CHGIS V6 各层（含时序府面、1911 县面、1820 层）、Hartwell、CHGIS V4 1820 水系、明清府级面板所附 `pref_1820_polygon`、chinawarfare、清代粮价资料库原始记录、CBDB 周更版超单机版部分                                                             | EULA / 未开放                                                                                                                                                                                                                                                                                                                                  | 可按需用于个人本地构建、几何与校验；本仓库不分发（ADR 0006）                                                                              |

**许可记录**（`validate/licenses.ts`，完整矩阵见 §1.2）：每个产物文件记录其来源集合；2026-10-24 个人本地政策（ADR 0006）起，许可类别只用于署名与报告，**不再据此拒绝数据**；`data-private`、CHGIS、ODbL、GPL、ND、未知许可等均可用于个人本地构建。仍保留：① 每个来源对象必须有非空 `id` 与 `license`；② 每个包 `LICENSE.md` 首行 SPDX 标识必须等于该包发布许可；③ 维基百科正文、二手汇编整表（梁方仲、彭信威、丘光明等，只可引个别数字并注页码）不得入库；④ 每个数字有 `locator`。

**门禁实现（2026-10-22 复审定稿，替换 PR #1 只查 `SOURCES.json` 的做法）**：

1. 包目录内有任何数据文件而缺 `SOURCES.json` → 失败；`LICENSE.md` 首行 SPDX 标识必须等于该包发布许可（`PACKAGE_LICENSE`）。
2. 扫描包内**所有** JSON/GeoJSON 实体的 `sources[]`（含嵌套 `source`、`parents[].source`、`claims[].sources`），取并集；并集必须 ⊆ `SOURCES.json` 登记的来源，且并集逐条按矩阵检查（不是只查自报清单）。
3. 每个 `.pmtiles`（及其他二进制产物）必须有同名旁注 `<name>.sources.json`（由构建脚本写出，列该文件的来源集合），门禁同样按矩阵检查；缺旁注即失败。
4. 归类：先按 id 前缀（`tgaz*`、`cbdb*`、`ddbc*`、`chgis*`、`osm*`/`openstreetmap*`），再按 license 字符串（先用正则抽出许可族与版本号，如 `CC BY-SA 2.5 TW` → BY-SA 2.5，不再误归 4.0）；`chgis*` → `CHGIS`（仅 `core`/`admin`，个人本地），其 `LicenseRef-CHGIS-EULA`/Academic Use Only 不按 PRIVATE 处理；含 `ND` → `FORBIDDEN`；GPL、`Academic Use Only`（大小写、空格、括号任意）、EULA、未声明、无法识别等只作分类与报告，不再拒绝（ADR 0006）；
5. 每条规则（含正例 TGAZ+CBDB 进 admin、GPIH 进 econ-nc、Copernicus 进 dem）都配夹具。
6. **构建隔离**：`scripts/build/` 中写 `core`/`admin` 的模块不得 import `eras`/`osm` 的产物或其构建模块（静态 import 图检查，同在 `licenses.ts`）；`data:build` 可按需读取 `data-private/`（仅个人本地使用，ADR 0006），构建脚本 import 图允许引用 `data-private`。

### 1.2 许可兼容矩阵与 ODbL 决定（D6，2026-10-22）

**能否把 A 包内容与 B 包内容写进同一个数据文件（= 合并改编）**：

| 合并到 →                                | core（BY-NC 4.0） | admin（BY-NC-SA 4.0） | eras（BY-SA 4.0）   | econ-sa（BY-SA 4.0） | econ-nc（BY-NC-SA 4.0） | osm（ODbL 1.0） |
| --------------------------------------- | ----------------- | --------------------- | ------------------- | -------------------- | ----------------------- | --------------- |
| PD / CC0 / PDDL / WTFPL 来源            | ✅                | ✅                    | ✅                  | ✅                   | ✅                      | ✅              |
| CC BY 4.0 来源                          | ✅                | ✅                    | ✅（以 BY-SA 发布） | ✅                   | ✅                      | ✅（署名随附）  |
| core 内容                               | —                 | ✅（结果为 BY-NC-SA） | ❌（NC）            | ❌                   | ✅                      | ❌              |
| admin 内容（TGAZ BY-NC、CBDB BY-NC-SA） | ❌                | —                     | ❌                  | ❌                   | ✅                      | ❌              |
| eras 内容（DDBC 派生，BY-SA 4.0）       | ❌                | ❌                    | —                   | ✅（同为 BY-SA 4.0） | ❌                      | ❌              |
| osm 内容（ODbL）                        | ❌                | ❌                    | ❌                  | ❌                   | ❌                      | —               |

**第三方来源逐行规则**（2026-10-22 决定，补齐上表只列“包内容”而未列第三方 NC/SA 来源的缺口；与 PR #1 `licenses.ts` 的解读一致，其中“TGAZ 按 id 前缀从严”“ND/未知许可”按类别记录，2026-10-24 起不再拒绝）。门禁先按**来源 id 前缀**归类（`tgaz*`、`cbdb*`、`ddbc*`、`chgis*`、`osm*`/`openstreetmap*`，不看 license 字符串），其余按 license 字符串归类；下表仅作来源记录与署名参考：

| 来源（门禁类别）                                                                 | core（BY-NC 4.0） | admin（BY-NC-SA 4.0） | eras（BY-SA 4.0） | econ-sa（BY-SA 4.0） | econ-nc（BY-NC-SA 4.0）              | osm（ODbL 1.0） | dem（Copernicus） |
| -------------------------------------------------------------------------------- | ----------------- | --------------------- | ----------------- | -------------------- | ------------------------------------ | --------------- | ----------------- |
| TGAZ（CHGIS 地名志 API 与 dump，`tgaz*`，CC BY-NC 4.0 从严）                     | ❌                | ✅                    | ❌                | ❌                   | ✅                                   | ❌              | ❌                |
| CBDB 单机版快照（`cbdb*`，CC BY-NC-SA 4.0）                                      | ❌                | ✅                    | ❌                | ❌                   | ✅                                   | ❌              | ❌                |
| DDBC 時間規範資料庫（`ddbc*`，CC BY-SA 3.0 Unported / 2.5 TW）                   | ❌                | ❌                    | ✅（以 4.0 发布） | ✅（以 4.0 发布）    | ❌                                   | ❌              | ❌                |
| 其他第三方 CC BY-NC（2.5/3.0/4.0，如 OWTRAD、明代乡试举人）                      | ✅                | ✅                    | ❌                | ❌                   | ✅                                   | ❌              | ❌                |
| 其他第三方 CC BY-NC-SA（如书院数据）                                             | ❌                | ✅                    | ❌                | ❌                   | ✅                                   | ❌              | ❌                |
| 其他第三方 CC BY-SA 2.5 / 3.0                                                    | ❌                | ❌                    | ✅（以 4.0 发布） | ✅（以 4.0 发布）    | ❌                                   | ❌              | ❌                |
| 其他第三方 CC BY-SA 4.0（如 IISH HPW、邢义田蒙古长城）                           | ❌                | ❌                    | ✅                | ✅                   | ❌                                   | ❌              | ❌                |
| GPIH（许可未声明，`CITATION-ONLY`：只发布派生十年/朝代聚合值并附引用）           | ❌                | ❌                    | ❌                | ❌                   | ✅（§13 L5 关闭前 release 构建失败） | ❌              | ❌                |
| Copernicus DEM（GLO-30，经 Mapterhorn，`COPERNICUS-DEM`）                        | ❌                | ❌                    | ❌                | ❌                   | ❌                                   | ❌              | ✅                |
| OSM（ODbL 1.0，含 `tracedFrom: osm`）                                            | ❌                | ❌                    | ❌                | ❌                   | ❌                                   | ✅（独立成包）  | ❌                |
| CHGIS V4/V6 图层（`chgis*`）、其他 `data-private` 来源（仅个人本地）             | ✅                | ✅                    | ✅                | ✅                   | ✅                                   | ✅              | ✅                |
| 含 ND 条款（CC BY-ND、BY-NC-ND）、GPL、未声明或无法识别的许可（GPIH 例外见上行） | ❌                | ❌                    | ❌                | ❌                   | ❌                                   | ❌              | ❌                |

要点：① NC 与 NC-SA 只进 `admin`、`econ-nc`（BY-NC 另可进 `core`）；② BY-SA（2.5/3.0/4.0）只进 `eras` 与 `econ-sa`，两包均以 BY-SA 4.0 发布；③ 因此 **任何 NC（含纯 BY-NC）与任何 SA 永不同包**，`econ-nc` 与 `econ-sa` 各自独立；④ ODbL 自成 `osm` 包，不与任何 CC NC/SA 同包；⑤ ND/GPL/未知许可不再阻断个人本地使用；⑥ 门禁对许可只分类记录，不猜（GPIH 以 `CITATION-ONLY` 显式登记）；⑦ Copernicus DEM 自成 `dem` 包。**2026-10-24 起本矩阵仅作来源记录与署名参考，不再是拒绝数据的门禁（ADR 0006）。**

> 说明：以上兼容性结论（含 DDBC 3.0/2.5 → 4.0、BY-NC + BY-NC-SA → BY-NC-SA 4.0、运行时汇编不构成改编）是复审方与规划方对 CC/ODbL 许可文本的解读，**未经律师确认，不构成法律意见**。依据：https://creativecommons.org/share-your-work/licensing-considerations/compatible-licenses/ ；https://creativecommons.org/faq/#can-i-combine-material-under-different-creative-commons-licenses-in-my-work ；https://github.com/DILA-edu/Authority-Databases/blob/master/COPYING.rst ；https://authority.dila.edu.tw/docs/open_content/download.php 。

**运行时叠加**（多个包作为独立图层/独立 JSON 同屏显示）始终允许：这是汇编（collection；BY-SA 3.0 §1(a)(b)、§4(b) 与 CC 4.0 同样区分汇编与改编），各包保留自己的许可；地图画面与截图属 ODbL 所称的 **Produced Work**，可使用任意许可，但必须附 OSM 署名。

**构建期派生值 = 合并**（2026-10-22 决定）：构建期把一个包的数据算出的值写进另一个许可的发布文件，按矩阵处理，`eras`/`admin` 的派生值**不得写进 `core`**。具体：

1. **JDN/公历换算**：`core` 只存原始农历纪年（据公版原典自录）与历史纪年整数 `y`；用 DDBC 月表算出的 JDN/公历日期要么在运行时由 `src/lib/era/` 读 `eras` 包计算，要么写进 `eras` 包独立的 `event-dates.json`（以实体 id 为键，运行时连接）。`core` 中出现的 `jdn`/`startJdn`/`endJdn` 只能是人工录入、且 `sources` 中写明非 DDBC 的日期依据（原典日期 + 公版历表），构建脚本不得生成。
2. **手绘疆域截止年**（原 §4 “由 build/regimes.ts 写入 core 的 vf/vt”）：改为运行时处理——`admin` 包输出 `hand-piece-clip.json`（某年某区已有 dissolve piece 的列表），客户端据此隐藏或裁剪手绘 piece；`core` 手绘 piece 的 `vf/vt` 只按政权兴亡与手绘依据填写。
3. **预渲染页面**（DESIGN H3 静态摘要页）：年号以独立元素或 `data-*` 属性嵌入，不与 NC 叙事拼成同一段文本；页脚列出 `eras` 署名。
4. 门禁见上文“门禁实现”第 6 条（import 图检查）。

**ODbL 决定**（复议了 v2 “OSM 只作参考”的结论）：

1. **使用 OSM**，但只用于本站自己画不出、且与中国标准画法无关的**现代实体几何**：长城墙体（≈3,888 km）、现代运河航道（京杭大运河 relation 1112801、灵渠 14416255、通惠河 19773466）、现代水体。这些全部在 `osm` 包，以 ODbL 1.0 发布，附抽取日期与 `scripts/fetch/osm.ts`。
2. **加到 OSM 几何上的属性**（分期、修筑政权、今存状况）只要与 OSM 几何写在同一文件，就是派生数据库，随之 ODbL。所以这些属性**只能来自**本站自录或 CC0/CC BY 来源；**不得**写入 TGAZ、CBDB、DDBC 派生值（NC/SA 冲突）。
3. **叙事与引文**（长城段的详情、战役、来源说明）放 `core`，以本站 `wall:*` id 为键；`osm` 包里只放 `wall_osm_map.csv`（OSM way id ↔ `wall:*` id）。两包在客户端按 id 连接，属运行时叠加。
4. **描摹即派生**：任何参照 OSM 描线得到的几何都归 `osm` 包。`core` 中手绘几何必须在 `SourceRef` 写明描摹底图（Natural Earth、HydroSHEDS 派生、公版古旧地图、本站 DEM 晕渲，或谭其骧《中国历史地图集》/CHGIS 的**个人本地使用**记录），`validate/licenses.ts` 拒绝 `tracedFrom: osm` 出现在非 `osm` 包。谭图/CHGIS 仅限个人本地使用，不得公开再分发；来源与 confidence 仍须逐条记录（2026-10-24 政策）。
5. **不使用 OSM 行政边界**（admin_level 2/4/6）：OSM 按实际控制线绘制，在藏南、阿克赛钦等处与标准地图画法冲突（D1）；现代县积木与今政区已有 ADM2（PDDL，源自国家测绘地理信息局 2017）与 modood/民政部名称（§1.3、§3.4），不需要 OSM。这同时避免了“积木为 ODbL → 历史政区面全部 ODbL → 与 TGAZ/CBDB 的 NC 冲突”的问题。
   5′. **同类同区不混源**（OSMF Collective Database Guideline）：同一时期、同一区域的同一类要素（如金界壕墙体）要么全部来自 OSM，要么全部不来自 OSM。OSM 缺失的段如需补画，**补画几何也放进 `osm` 包**（ODbL，与 NC 不冲突），不放 `core`。不同类型要素（墙体线 vs 堡寨点 vs 塘泊水面）可以分属不同包。`validate/licenses.ts` 检查：同一 `period` + 同一 1° 网格内的 `WallSegment.geomRef.pkg` 必须唯一。
6. **地理编码**：用 OSM 查找坐标或核对位置（不复制其几何与属性）按 OSMF 地理编码指南不构成派生数据库；只在内部 QA 中做，不入发布产物。
   6′. **ODbL 4.6 公开派生库**：“关于数据”页提供 `osm` 包完整下载（`public/data/osm/osm-package.zip`：GeoJSON/PMTiles + `wall_osm_map.csv` + `SOURCES.json`）与抽取脚本 `scripts/fetch/osm.ts`、`scripts/build/walls.ts` 的固定版本链接及 Geofabrik 抽取日期。
7. **署名**：地图右下角署名控件按当前可见图层动态列出来源；有 `osm` 图层时显示“© OpenStreetMap contributors（ODbL）”；“关于数据”页逐包列许可与来源（由各包 `SOURCES.json` 生成）。

**CBDB 决定**：CBDB 单机版快照（CC BY-NC-SA 4.0）用于 `admin`（地名、隶属补洞）与 `econ-nc`（进士、人物地理）；超出单机版发布范围的周更内容不用；NIAN_HAO 只作 `eras` 的校验（不合并，BY-SA 与 NC-SA 冲突）。

### 1.3 现代底图与国界（标准画法，D1）——2026-10-22 实测，复审后修订

**原则：中国国界只取一个源；邻国用中国面裁剪；小岛一律自建。**

| 要素                                 | 来源与处理                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 实测 / 备注                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 中国陆地国界与省界（**唯一国界源**） | geoBoundaries **CHN ADM2**（PDDL，来源字段为“National Administration of Surveying, Mapping and Geoinformation of China, Revolutionary GIS”，2017，2,391 单元）dissolve 为省、国                                                                                                                                                                                                                                                                                                                                                                                                                                                            | ✅ 台湾（20 个县市单元）、藏南、阿克赛钦、香港、澳门均在内；❌ 简化版缺南海诸岛与钓鱼岛（由下行自建补）。上游授权存疑，所有者已接受风险（§13 L10）                                                                                                                                                                                          |
| 邻国面                               | NE 5.1.1 `ne_10m_admin_0_countries_chn`（PD）**减去**中国面；陆地接边处的缝隙（NE 与 ADM2 边界不重合处，实测藏南方框内约 0.13–0.15 平方度）按“最近邻国面”分配（Voronoi），使中国面与邻国面无缝无叠；**国界线只从中国面边界生成**                                                                                                                                                                                                                                                                                                                                                                                                           | 复审实测：Pasighat 一点在 ADM2 属中国、在 NE 属印度 → 以 ADM2 为准                                                                                                                                                                                                                                                                          |
| 岛屿（**全部自建**）                 | `data-src/basemap/islands.yaml`：点 + 由基点连成的小面。钓鱼岛、黄尾屿、南小岛、赤尾屿：《中华人民共和国政府关于钓鱼岛及其附属岛屿领海基线的声明》（2012-09-10，外交部网站），如钓鱼岛 1 北纬 25°44.1′ 东经 123°27.5′、赤尾屿 北纬 25°55.3′ 东经 124°33.7′；黄岩岛：《中华人民共和国政府关于黄岩岛领海基线的声明》（2024-11-10），15 个基点，如黄岩岛 1 北纬 15°08.1′ 东经 117°50.9′；西沙群岛：1996 年领海基线声明（基点表入库时核对）；永兴岛、曾母暗沙及南沙岛礁：标准名称与坐标以民政部/自然资源部公布的标准地名文件为准，**每个坐标必须附具体文件出处**；找不到出处的标 `verified: false`（界面与文档写“未核实”），**不得凭记忆填写** | 基线岛面仍全部自建，不用 NE 岛面替代（复审实测：钓鱼岛点距 NE 岛面约 5 km（本轮按 ISLAND_ASSERT_POINTS 钓鱼岛点实测到最近 NE 岛面 3,986 m）、永兴岛约 0.003°，NE 无赤尾屿）；NE 岛面仅用于代表点（`pointSource`）与岛屿陆地并入（见下）。NE 的 `Scarborough Reef` 要素 SOVEREIGNT 实为“Scarborough Reef”，其 CHN 视角部件用于黄岩岛陆地并入 |
| 南海断续线                           | 第 1–9 段入 `data-src/basemap/dash9.geojson`（按 GS(2023)2767号 南海诸岛附图配准读取，GS(2020)4628号 核对，`reviewed: true`，§bm3a；原取 NE 5.1.1）；第 10 段（台湾以东）入 `data-src/basemap/dash10.geojson`，`method: 'hand-drawn'`；2026-10-24 按标准地图 GS(2023)2767号 配准读取端点 `[122.808, 24.596] → [122.639, 23.538]`、`reviewed: true`（`docs/review/basemap.md` §dash10）                                                                                                                                                                                                                                                     | 第 1–9 段（约 ±15 km；逐段 `confidence`：第 1 段 `low`，与主图读数差约 39 km，待大比例尺图源复核）、第 10 段（约 ±10 km）已签核；`reviewed: false`、或已审却无几何/无 `tracedFrom`/无 review 记录时发布构建失败                                                                                                                             |
| 港澳                                 | 来自 ADM2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 画特别行政区界线型                                                                                                                                                                                                                                                                                                                          |
| 南海诸岛附图                         | 同上数据另起一个 MapLibre 实例（固定范围约 105–125°E、3–25°N）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 触发：视口覆盖中国陆地外包框 ≥ 60%（DESIGN §17 C2）                                                                                                                                                                                                                                                                                         |
| 线型（国界/未定国界）                | 按标准地图样图逐段设置 `kind`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | ✅ 已对照 GS(2023)2767号、GS(2020)4628号逐段核对：仅中塔帕米尔段为未定国界（`data-src/basemap/border-linetypes.yaml`，docs/review/basemap.md §bm4）                                                                                                                                                                                         |
| 中印三段国界几何（BM-7）             | 藏南东段（97.07°E → 95.34°E）、加勒万、楚玛尔三段按 GS(2023)2767号 配准读取国界线（GS(2020)4628号 核对），入 `data-src/basemap/border-geometry.geojson`（`source: bzdt-gs2023-2767`，`reviewed: true`，`replaces` 为被替换的原 ADM2 国界顶点链）；构建把新线与原线之间的区域在中国面与邻国面之间改归属，`border` 图层对应要素带 `geometrySegment`/`geometrySource`/`geometryReview`；release 门禁要求与读数偏离 ≤ 0.05 km（`docs/review/basemap.md` §bm7）                                                                                                                                                                                 |
| 中印边界一带地名点（BM-7 地名）      | 藏南：民政部《关于增补藏南地区公开使用地名的公告》第一至六批（2017/2021/2023/2024/2025/2026，112 条，96 条有公布经纬度）原文转录，第一、二、五、六批附件表为图片，人工转录逐格复核；加勒万河谷、楚玛尔：显示点（Wikidata 原点在国界外且距线 < 13.10 km 者移到我方一侧，原因写入数据）。入 `data-src/basemap/border-names.yaml`；外国用名点（德祖、罗营等）不入数据；release 门禁 `checkBorderNames` 要求各点在中国面内 ≥ 1 km 且藏南框中国面面积不变（`docs/review/basemap.md` §bm7-names）                                                                                                                                                |

**基点表**（2026-10-22 决定，M1 开工前完成）：`data-src/basemap/baselines.yaml` 与 `islands.yaml` 分开，**按政府领海基线声明原文逐点转录**：2012 年钓鱼岛及其附属岛屿声明、2024 年黄岩岛声明、1996 年西沙群岛声明（复审记录的点数为钓鱼岛 12、赤尾屿 5、黄岩岛 15、西沙 28，录入时以原文为准复核）。每条附声明标题、外交部 URL、原文页面 sha256 与原文度分写法；不得从地图或记忆取值。来源优先级：领海基线声明 → 民政部/自然资源部标准地名文件；都没有 → `verified: false`。

**断言规则**（`scripts/validate/basemap.ts`）：陆地点（台北、达旺 91.86/27.59、阿克赛钦 79.5/35.3）须在中国面内（“达旺”为我国通用汉语名，民政部第一至六批无对应该地的标准名，见 `docs/review/basemap.md` §bm7-names）；**岛屿断言不再“yaml 与自己比”**：`islands.yaml` 的每个岛面必须包含 `baselines.yaml` 中属于它的全部基点（容差 50 m），且各声明的基点数与原文一致；永兴岛、曾母暗沙等无基线声明的点，只有 `verified: true`（附出处）时才断言位置，否则只断言“要素存在并标未核实”；中国面 ∩ 邻国面面积 = 0；陆地接边缝隙 = 0。**岛屿可渲染门**：`islands.yaml` 中每个非 `none` 条目必须在 `island_point` 层有且仅有一个同 id 的 Point 且坐标与 `point` 一致（1e-6°），或其代表点落在 `land` 内，否则报“既无 island_point 要素也无 land 覆盖其代表点”；`island_point` 层每个要素须为 Point、id 只能属于带 `point` 的条目且不得重复、坐标须与 yaml 一致（1e-6°）。`pointKind: ne-land` 的代表点必须落在 `land` 内，陆地点断言另含普陀山（CN-ZJ）。

**岛屿代表点与 NE 岛屿陆地并入**：`islands.yaml` 的 baseline-polygon 与 point 条目都带 `point`（代表点）、`pointKind`（`ne-land` 取 NE 陆地面、`ne-reef` 取 NE 礁线）与 `pointSource`（Natural Earth 5.1.1 要素编号、面积与推导方式）；坐标只来自 `baselines.yaml` 或 Natural Earth 推导，禁止凭记忆填写。构建把每个带 `point` 的条目写成 `island_point` 图层（`{ id, name_zh, province, kind }`），tippecanoe 以 `--drop-rate=1` 保证低缩放不丢点。NE 岛屿陆地并入在 `selectMinorIslandParts` 之后：候选为 `ne_10m_minor_islands` 全部岛面，以及 `ne_10m_admin_0_countries_chn` 中 `ADM0_A3 ∈ {CHN, SCR}` 且与基线岛面相交的部件；先减去现有陆地并按 1000 m² 丢弃碎片（部件 ≥50% 已是陆地则整块跳过），再依次按基线岛面相交（归该岛条目省份）、九段线闭合面内（CN-HI）、距中国省面 ≤100 km 且距邻国 ≥12 海里（22.224 km）且更近省面（归最近省）判定；距邻国不足 12 海里者不并入，只在 sidecar `neIslands.recorded` 记录。并入块属性 `gap: 'ne-island'`，随 ADM2 陆地进入 `land`、`province`、`country`。

构建：`scripts/build/basemap.ts` → `public/data/core/basemap.pmtiles`（图层 `country`、`land`、`province`、`sar`、`dash`、`scs_islands`、`island_point`、`coast`）；校验：`scripts/validate/basemap.ts`（DESIGN §17 C2 点位断言）。展示层 `land` = 国家面去掉领海基线围成的海域（只含 ADM2 陆地与 NE 岛屿/缝隙面），仅供陆地填色；`country`/`province` 仍含基线岛面以满足 C3 代表点门；基线不得作为陆地填色。

### 1.1 来源总表（实测结论）

| 领域     | 来源                                                                                                                                                                                                                                                                                                                                                               | 实测                                                                                                                                     | 许可                                                                                                   | 用法                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 地名沿革 | TGAZ API `https://chgis.hudci.org/tgaz/`（旧 maps.cga.harvard.edu 已 404；复旦镜像 tgaz.fudan.edu.cn 慢）                                                                                                                                                                                                                                                          | CORS `*`；单条 0.3–1 s，一县全链 30–100 请求 → 离线构建                                                                                  | 记录内 `"license":"CC BY-NC 4.0"`                                                                      | “查看原始记录”外链 + 增量刷新                                                                                                                                                                           |
| 地名沿革 | TGAZ 2018 MySQL dump（doi:10.7910/DVN/H3OB28）                                                                                                                                                                                                                                                                                                                     | 82,117 地名 / 83,400 part_of / 10,231 prec_by / 245,042 拼写；SQL→SQLite 9.6 s                                                           | Dataverse CC0，按 API 的 CC BY-NC 4.0 从严                                                             | **主构建源**                                                                                                                                                                                            |
| 地名补充 | CBDB（HF `cbdb/cbdb-sqlite`）                                                                                                                                                                                                                                                                                                                                      | ADDR_CODES 30,160（坐标 15,558，CHGIS_PT_ID 10,998）；ADDR_BELONGS_DATA 37,180；唐 5,513 县，600 年前仅 5 条；含西周封国、春秋战国县邑点 | 单机版（CBDB_BJ_20260602）范围内 CC BY-NC-SA 4.0；超出部分不对外发布；本仓库仅个人本地使用（ADR 0006） | **锁定历史快照**（如 `history/CBDB_20250520`）+ sha256；补宋金开封府等                                                                                                                                  |
| 历史面   | CHGIS V6 时序府面 3,830、1911 县面 1,986、1820 府/省面；Hartwell 741/1080/1200/1290/1391/1900                                                                                                                                                                                                                                                                      | 1300 年前府面只覆盖东南（2 CE 现代县仅 28% 落入，955 年 38%；豫陕川滇甘为 0）                                                            | EULA（个人本地；不得再分发）                                                                           | `core` 疆域骨架（`tracedFrom: chgis`）或内部 QA                                                                                                                                                         |
| 现代县   | geoBoundaries ADM2（2,391，拼音名，PDDL，来源国家测绘地理信息局 2017）/ ADM3（2,864，ODbL）/ OSM admin_level=6（≈2,850，ODbL）/ modood 区划代码（WTFPL）                                                                                                                                                                                                           | ADM2 含台湾、藏南、阿克赛钦、港澳（§1.3 实测）                                                                                           | 见左                                                                                                   | 积木 = ADM2；中文名与代码 = modood + 民政部；**ADM3 与 OSM 行政边界均不用**（§1.2 第 5 条）                                                                                                             |
| 纪年     | DDBC（GitHub DILA-edu/Authority-Databases）                                                                                                                                                                                                                                                                                                                        | t_era 932 / t_emperor 387 / t_dynasty 102 / **t_month 56,327**（朔日 JD、闰月、干支），覆盖前 220 年十月–1912                            | CC BY-SA 3.0（COPYING；下载页写 2.5 TW）                                                               | 主源                                                                                                                                                                                                    |
| 纪年校验 | CBDB NIAN_HAO 682 / DYNASTIES 85；Wikidata 年号 981 项（有起始时间仅 306）                                                                                                                                                                                                                                                                                         | 年粒度                                                                                                                                   | NC-SA / CC0                                                                                            | 校验、QID 链接                                                                                                                                                                                          |
| 不用     | 6tail/lunar-javascript、tyme4ts（MIT，无历史年号，天文外推历法）；CHGIS china_chron（GPL，有错）；aourednik/historical-basemaps（GPL-3.0，质量存疑，个人本地可用但须 `tracedFrom: historical-basemaps` 如实记录；）；jiangshan-map（许可链不清）；中研院两千年中西历（无许可，仅人工核对）                                                                         | —                                                                                                                                        | —                                                                                                      | 仅参考/核对                                                                                                                                                                                             |
| DEM      | Mapterhorn `tiles.mapterhorn.com/{z}/{x}/{y}.webp`（terrarium 512px，CORS `*`，0.11 s）；AWS `s3.amazonaws.com/elevation-tiles-prod/terrarium/`（256px，2017 后不更新；区域化端点 403 勿用）                                                                                                                                                                       | 中国本部 97–125E/20–43N 抽取：z0–8 100 MB、z0–9 331 MB、z0–10 1.1 GB                                                                     | Copernicus 署名；代码 BSD-3                                                                            | 主源 + 回退 + Pages 同源兜底（全境 z0–7 + MVP 关隘走廊 z8–10，两文件各 < 100 MB；从 Mapterhorn `planet.pmtiles` 用 `pmtiles extract` 截取，https://mapterhorn.com/data-access/ ）；所有源 `maxzoom: 10` |
| 水系     | Natural Earth 10m rivers（PD，无大运河）；HydroSHEDS v2（CC BY 4.0，请勿整体再分发原格式）；OSM 水系（ODbL）；Zenodo 黄河三角洲岸线 1980–2020（CC BY 4.0）、黄河中下游千年耕地栅格 1000–1999（CC BY 4.0）                                                                                                                                                          | **历代黄河/湖泊/海岸线无开放矢量**（CCTS 需账号；地球系统科学数据中心需申请）                                                            | 见左                                                                                                   | 手工数字化（航点 + 置信度）                                                                                                                                                                             |
| 运河     | OSM relation 1112801 京杭大运河（170 way ≈1,972 km，现代航道）、14416255 灵渠（10.8 km，不完整）、19773466 通惠河；Wikidata 运河 161 项仅 3 项有建造年份                                                                                                                                                                                                           | —                                                                                                                                        | ODbL / CC0                                                                                             | 现代线作明清段 proxy；古段与年份自建                                                                                                                                                                    |
| 长城     | OSM 墙体 6,172 way ≈3,888 km（官方总长 21,196 km 的 18%），几乎无朝代；greatwallarchive 1,500 点（明 838、金 457、汉 88、战国 86…；CC BY 4.0，源自 2012 资源调查）；邢义田蒙古长城（Zenodo，CC BY-SA 4.0）；Adl3rAi 明长城 GeoJSON（MIT 但来源不明 ⚠️，不入库）；国家文物局认定数据不开放                                                                          | —                                                                                                                                        | 见左                                                                                                   | OSM 几何 + greatwallarchive 点 2 km 缓冲赋朝代初值 + 人工复核                                                                                                                                           |
| 关隘     | Wikidata（76 名查询 34 命中、25 有坐标；**错误**：昆仑关→青海昆仑山口、大庾岭→西安；函谷/阳平/玉门同名多址）                                                                                                                                                                                                                                                       | —                                                                                                                                        | CC0                                                                                                    | 只作 QID 与初值，全部人工核对并拆“时代版本”                                                                                                                                                             |
| 战役     | Wikidata：1912 前带坐标、在中国范围内约 120–160 条；chinawarfare 3,735 条（源自《中国历代战争年表》+ CHGIS 编码，非商业且衍生受限；个人本地可用，ADR 0006）；Dincecco & Wang 面板（许可待查）                                                                                                                                                                      | —                                                                                                                                        | —                                                                                                      | Wikidata + 自核坐标；chinawarfare 仅内部校对                                                                                                                                                            |
| 驻防     | 明卫 375 条（Dataverse 5RUXK8，beg_yr 1364–1542；页标 CC0 vs README “Academic Use Only (GPL)” ⚠️）                                                                                                                                                                                                                                                                 | —                                                                                                                                        | ⚠️                                                                                                     | 非商业署名使用并去函确认                                                                                                                                                                                |
| 路网     | 明代驿站 1,000 点 + 驿路 1,043 段 ≈31,960 km（Dataverse SB8ZTM，杨正泰《明代驿站考》+1903 邮政舆图）；茶马古道（VJHPVK）；ORBIS（CC BY 3.0，代码 MIT）；OWTRAD（CC BY-NC 2.5）；Frachetti PastPart（CC BY 4.0）；明清交通网络数据库、天下通衢、严耕望（非开放，仅引用）                                                                                            | —                                                                                                                                        | 见左                                                                                                   | 明代骨干网直接导入；唐宋清手工                                                                                                                                                                          |
| 经济     | Maddison 2023（CC BY 4.0，中国 138 行）；GPIH 中国米价 961–1910 / 工资 1807–1925 / Allen 等 1738–1925（许可未声明 ⚠️）；IISH HPW（CC BY-SA 4.0；C 未连通）；清代粮价资料库（⛔需注册）；正史食货志/地理志（维基文库，公版）；明代乡试举人 27,148 行（CC BY-NC 4.0）；书院 2,957（CC BY-NC-SA 4.0）；HYDE 3.3（CC BY 4.0 ⚠️）；Skinner 大区/ChinaW（许可需联系 ⚠️） | 已结构化：Maddison 中国、《汉书·地理志》103 郡国户口、元海运 1283–1329 逐年 47 点、彭信威→GPIH 十年米价（`/workspace/research/C_data/`） | 见左                                                                                                   | 见 §9                                                                                                                                                                                                   |
| 环境     | REACHES v3.1（148,133 条，1368–1911，NOAA PD）；Ge 2013 两千年十年温度（PD）；Bai & Kung 2011（前 220–1839，206 个十年，CC0）；明清府级面板 268 府×544 年（CC0）；Zenodo 疫病 4,681 条 + 旱涝等级 1470–1911（CC BY 4.0）                                                                                                                                           | —                                                                                                                                        | 见左                                                                                                   | 见 §10                                                                                                                                                                                                  |

## 2. 实体通用字段

```ts
type Year = number;                 // 历史纪年，无 0 年
type Confidence = 'high' | 'medium' | 'low' | 'none';   // none = 显式“暂无数据”
// 与调研 A 的 A–E 分级映射：A→high；B→medium；C（空间推断/拼合）→low + method:'algorithmic'；D（手绘/争议）→low + method:'hand-drawn'；E→none
interface SourceRef {
  id: string;                       // 'tgaz', 'cbdb', 'ddbc-time', 'osm', 'hanshu-dili', ...
  locator?: string;                 // 记录 id / 书名·卷·页 / URL（数字与引文必填）
  quote?: string;                   // ≤ 200 字原文（须能在公版原典逐字找到）
  kind?: 'primary' | 'secondary-compilation' | 'dataset' | 'estimate';
  license: string;                  // SPDX 风格
  version?: string; sha256?: string;
}
interface EntityBase {
  id: string; type: EntityType;
  name: string; nameTrad?: string;
  altNames?: { name: string; kind: 'alias'|'formal'|'colloquial'|'foreign'|'self'; from?: Year; to?: Year }[];
  validFrom?: Year; validTo?: Year;
  approxStart?: boolean; approxEnd?: boolean; censoredEnd?: boolean;  // censoredEnd：数据截止（如 TGAZ 1911），非实际废止
  present?: string; presentPlaceIds?: string[];
  confidence: Confidence;
  method?: 'recorded' | 'estimated' | 'modern-reconstruction' | 'algorithmic' | 'hand-drawn';
  sources: SourceRef[];
  claims?: Claim[]; preferredClaimId?: string;                       // 多说并列（DESIGN §19）
  aiGenerated: true;                                                  // D7：全部内容 AI 生成，schema 强制
  review?: { status: 'ai-draft' | 'ai-verified' | 'owner-spot-checked'; verifier?: string; date?: string; evidence?: { sourceId: string; excerptSha256: string }[] };
  wikidata?: string; tags?: string[];
}
interface Claim { id: string; field: string; value: unknown; sources: SourceRef[]; school: 'intl-consensus' | 'cn-mainstream' | 'cn-official' | 'alt' | 'source'; note?: string }   // 口径见 DESIGN §19.1、ADR 0007（各时期以中国权威资料为准，非中国观点只作 claim）；source = 原始来源值（更高优先来源替换/裁切前的上游原值，如谭图优先裁切/降级前的 CHGIS 面，须写 note，TR-34）；cn-mainstream/cn-official 须引 cnAuthority 来源；1912 后首选说须为 cn-official
interface HistDate { jdn?: number; y: Year; lunar?: { eraId: string; yearNo: number; month: number; leap?: boolean; day?: number }; precision: 'year'|'month'|'day'|'approx' }
// 事件日期：core 只存原始农历 + y（自录）；JDN 由运行时读 eras 计算或取自 eras/event-dates.json（§1.2 构建期派生值）；人工录入的 jdn 须在 sources 写明非 DDBC 依据；公历显示：1582-10-15 前用（先天）儒略历，之后格里历；年末事件可能跨入下一公历年（如隆武二年十二月=1647 年 1 月），必须按 JDN 计算
```

## 3. 政区单元

### 3.1 TGAZ / CBDB 实测要点（详见 research/A §1）

- 规范记录字段：`spellings`、`feature_type`、`temporal{begin, begin rule, end, end rule}`、`spatial{lat,lng, present_location[]}`、`historical_context{part of[], subordinate units[], preceded by[]}`、`source note`（HTML 长篇沿革考证，含史源页码——即使结构化上级缺失，叙述性沿革仍在，可抽取后人工核对）。分面搜索 POLYGON 记录的坐标无效；API 不返回多边形。
- 六城实测（A §1.1.3）：杭州、南京、绍兴上级链 100% 覆盖并可上溯到政权；**缺陷**：开封县 758–1287 无上级（TGAZ 无北宋开封府、金南京开封府；CBDB 有 1053–1119、1140–1234 段）；成都县 1236–1370 无上级；扬州 397–588 无上级；dump 中 2,065/12,752 个县实例无任何 part_of；政权节点切分怪异（东汉×3、明×2、西晋年代错）；秦郡始于 -222 而秦政权记录始于 -221。
- 同名异地实测：应天府（北宋商丘 1006–1129 / 明南京）、临安府（南宋杭州 / 明清云南建水）、东京（开封 / 辽阳）、越州（绍兴 / 南朝至唐广西浦北）、山阴县（绍兴 / 山西）、广陵县（扬州 / 蔚州河北）。
- 时间密度：V6 县级治所点全国覆盖（-221: 345，2: 1,142，742: 1,495，1100: 1,252，1911: 1,545）——**点比面完整得多，方案以“点 + 现代县积木”为主**。

### 3.2 版本模型

一个“单元版本” = 名称、通名、层级、上级、治所在一段时间内都不变；任何一项变化产生新版本，版本间以**变动事件**连接。

```ts
interface UnitVersion extends EntityBase {
  type: 'unit';
  tgazId?: string; cbdbAddrId?: number; clusterId: string;
  level: 'regime-direct' | 'r1' | 'r2' | 'county' | 'sub';
  generic: string;                  // 县/州/郡/府/路/道/省/军/监/厅/卫/都护府/侯国/羁縻…
  regimeId: string;
  parents: { id: string; from: Year; to: Year; confidence: Confidence; source: SourceRef }[];
  seat?: { lng: number; lat: number; confidence: Confidence; presentLocation?: string };
  geomRef?: { pkg: 'admin'; fid: number; method: 'county-blocks'|'voronoi-split'|'digitized'|'none'; confidence: Confidence };
}
interface UnitChange {
  id: string; date: HistDate;
  kind: 'create'|'rename'|'reparent'|'split'|'merge'|'abolish'|'restore'|'relocate-seat'|'upgrade'|'downgrade'|'regime-change';
  from: string[]; to: string[]; note?: string /* ≤60 字，例“避唐国号改唐为塘” */; sources: SourceRef[];
}
interface LineageCluster { id: string; displayName: string; members: string[]; modernPlaceIds: string[] }   // 约 9,000 个
// 现代县 × 年 归属（调研 A §1.4 的核心表），以 ADM2 的 2,391 个积木为单位；MVP 907–1279 约 2,391 × 6 ≈ 1.4 万段
interface CountyYearSegment {
  placeId: string; vf: Year; vt: Year;
  units: { unitId: string; areaShare: number }[];              // 附郭多县（钱塘/仁和、上元/江宁、山阴/会稽）全部列出
  relation: 'seat' | 'within' | 'inferred' | 'regime-only';
  parentChain: string[]; regimeId: string; confidence: Confidence;
}
```

### 3.3 谱系与逐年归属算法

1. **规范化**：TGAZ 同地多实例（同名不同年代、同坐标）通过 `preceded by` + “坐标 ≤500 m 且时间相接”聚成 `LineageCluster`（泉亭→钱唐→钱塘）；CBDB 经 `CHGIS_PT_ID` 并入，无 PT_ID 的按（繁体名、通名、时间重叠、坐标 ≤5 km）匹配并降级置信度；1820/1911 断面记录去重；建 `preceded by` 反向索引得“去向”；`begin rule/end rule` → `approxStart/approxEnd`；`end=1911` → `censoredEnd`。
2. **点落区**：治所点 → 现代县（STRtree）；解析 `present_location.text` 与现代县名模糊匹配，不一致标 `needs_review`。
3. **逐年归属**（每个现代县 m、每年 y）：(a) m 内有活跃治所 → `seat`；(b) 否则按 TGAZ/CBDB 的隶属链与同府兄弟县推断 → `within`（可参考 CHGIS 面辅助判断归属；本仓库仅个人本地使用，ADR 0006）；(c) 否则同年活跃治所在政权/府约束下的 Voronoi 与 m 求交 → `inferred`；(d) 边疆/非郡县制 → 挂政权/部族 `regime-only`。
4. **上溯**：按 part_of 上溯到政权；断链用：同府兄弟县上级、CBDB belongs_to、`source note` 抽取、人工补洞 YAML（`data-src/patches/*.yaml`，每条带出处，如“开封县 907–1287 → 开封府（后梁/后晋/后汉/后周/北宋/金）”据 TGAZ 注文与《宋史·地理志》）。
5. **压缩**：相同（单元、上级链、政权）的连续年合并为 segment；相邻 segment 差分生成 `UnitChange`。
6. **覆盖率**（调研 A 实测，口径为 ADM3 的 2,864 单元，**须在 M2 按 ADM2 的 2,391 重算**）：2,864 中 1,843 曾有 CHGIS 县治点，加 CBDB 后 2,041；约 820 个从未有县治（市辖区拆分、边疆、旗、海岛）→ 约一半“县×年”只能靠 within/inferred。QA 报告输出“现代县 × 年”置信度热力图；补洞优先级：两京与都城所在县 → 宋金北方府州 → 南北朝两淮 → 元四川。
7. **MVP 顺序**：先跑东南七省（链与面都完整），再处理北方。

### 3.4 几何：现代县积木（county blocks）

1. **积木 = geoBoundaries CHN ADM2（PDDL，2017，2,391 块）**。理由：PDDL 无 SA，dissolve 出的历史政区面可放入 `admin`（NC-SA）；其来源为国家测绘地理信息局，台湾、藏南、阿克赛钦的处理与标准画法一致（§1.3）。OSM admin_level=6 虽更新、有中文名，但为 ODbL 且按实际控制线绘制，**不用**（§1.2 第 5 条）。积木与今政区名称通过 modood 代码 + 名称建对照表 `place-crosswalk.csv`（对接民政部 2024 年底 2,846 个县级单元名称）。界面注明“今界为 2017 年近似，名称为 2024 年”。
2. 每个变动年份断点，按 §3.3 归属把积木 dissolve 为历史县面；一块积木被两个历史县瓜分时用两治所 Voronoi 切割（`voronoi-split`）。
3. 县面 → 州府面 → 一级面 → 政权疆域 piece 逐级 dissolve；海岸线用 Natural Earth 裁剪；Voronoi 不跨政权。
4. 置信度：seat/within 推得的县面边界 `low + algorithmic`（治所点可为 high）；UI 县级显示“县界为算法近似”。
5. CHGIS 面可用于个人本地疆域骨架：按 `tracedFrom: chgis` 生成 `core` territory piece（记录 SYS_ID 等 locator），不再强制只做事后比对；CHGIS 原始层仍不得再分发。发布产物生成后仍可计算与 CHGIS 面的 IoU，输出 `reports/chgis-compare.html`（不进 `public/`），IoU < 0.6 的单元进人工复核清单。

## 4. 政权与疆域

**不再使用 v1 的“年份快照 + 最近有效版本”**（会出现 1683–1758 准噶尔故地画成清、1895–1911 台湾画成清、263–280 仍显示蜀汉、190–220 空档等错误；v1 切片表在 git `4f0f363:docs/DESIGN.md §16.1`，仅作参考）。

```ts
interface Regime extends EntityBase { type: 'regime'; start: Year; end: Year; startJdn?: number; endJdn?: number;   // 不满一年的政权必填 JDN（人工录入，sources 写明非 DDBC 的日期依据；不得由构建期查 DDBC 生成，§1.2）；显示区间为闭区间 [start, end]（半开写法 [start, end+1)）
  subYear?: boolean;               // start===end 时为 true，地图加“本年内存续约 n 个月”角标（DESIGN §5.3）
  endBeyondCoverage?: boolean;      // 在 v1 覆盖上限 1911 之后仍存续：end 取 1911，不得同时给 endJdn/approxEnd/censoredEnd；其余政权 end 一律记实际终年
  beginEvent: string; endEvent: string;
  capitals: { settlementId: string; from: Year; to: Year }[];
  labels: { polity: 'dynasty'|'feudal-state'|'kingdom'|'khanate'|'tribal-confederation'|'local-regime'|'fanzhen'|'warlord'|'rebel'|'jimi'|'tusi';
            economy: 'agrarian'|'pastoral'|'forest-fishing'|'oasis'|'plateau';
            region: 'zhongyuan'|'jiangnan'|'lingnan'|'sichuan'|'mobei'|'xiyu'|'qingzang'|'dongbei'|'yungui'|'overseas' };
  legitimacyTags?: ('zhengtong-tongjian'|'zhengtong-shiji'|'concurrent')[];   // 只用于“主纪年”选择策略，不进入着色
  nominalAllegiance?: { regimeId: string; from: Year; to: Year; kind: 'vassal'|'follows-era'|'titular' }[];   // 藩镇/割据的名义归属
  colorKey: string; selfName?: string | { name: string; from: Year; to: Year }[]; exonyms?: { name: string; by: string }[];
  tgazRegimeIds?: string[]; cbdbDy?: number; ddbcDynastyId?: string }
// 可辨识联合（v3.3：在 PR #1 联合类型基础上补来源、审核与年内日期字段；改动走 docs/adr/0002，并重新 schema:gen）
interface TerritoryPieceBase {
  id: string; regimeId: string; vf: Year; vt: Year;
  startJdn?: number; endJdn?: number;   // 不满一年的政权/片段；人工录入并附非 DDBC 日期依据（§1.2 构建期派生值）
  subYear?: boolean;                    // vf===vt 时为 true；显示区间为闭区间 [vf, vt]（半开写法 [vf, vt+1)）
  confidence: Confidence;
  method: 'hand-drawn' | 'algorithmic';
  sources: SourceRef[];                 // 参与 licenses / refs 门禁
  aiGenerated: true;
  review?: EntityBase['review'];
}
type TerritoryPiece =
  | (TerritoryPieceBase & { source: 'hand-drawn'; method: 'hand-drawn'; geomRef: { pkg: 'core'; fid: number };
      // sources[0].tracedFrom 必填，限定 'naturalearth' | 'hydrosheds' | 'pd-historic-map' | 'dem-hillshade' | 'tan-atlas' | 'chgis' | 'cliopatria' | 'historical-basemaps'（ADR 0006）
    })
  | (TerritoryPieceBase & { source: 'units-dissolve'; method: 'algorithmic'; geomRef: { pkg: 'admin'; fid: number } });
// 记录与几何同包存放：hand-drawn → core/territory-hand.json + core/territory-hand.pmtiles；units-dissolve → admin/territory-units.json + admin/territory-units.pmtiles（记录由 admin 数据派生，必须在 admin）。两层只在运行时叠加，不合并成一个几何；
// 某年某区一旦有 dissolve piece，手绘 piece 在运行时按 admin/hand-piece-clip.json 隐藏或裁剪（§1.2 构建期派生值第 2 条）；build/regimes.ts 不得读 admin 产物、不得据此改写 core 的 vf/vt
```

- **疆域 = 政区面 dissolve ∪ 手绘 piece**：农耕王朝区域由 `CountyYearSegment.regimeId` 自动生成；争夺区/前线人工判读“某现代县某年属某政权”（只记录事实；参考或描摹《中国历史地图集》线条均可，仅个人本地使用，须在 `sources[].tracedFrom` 记为 `tan-atlas`）；边疆/游牧政权（匈奴、鲜卑、柔然、突厥、回鹘、吐蕃、契丹早期、蒙古）用少量控制点手绘低精度面，渲染为半透明晕渲、无硬边界。
- **商/西周不画“疆域”**：只画都邑点（Wikidata 实测：殷墟 114.3186,36.1225；郑州商城 113.6831,34.7453；丰镐 108.7136,34.2050；周原 107.8414,34.4900；盘龙城；成周需手填洛阳）、封国点（CBDB `State` 类：西周封国含蔡等分条迁徙）+ 影响范围晕圈，并明示“商周无明确疆界概念”。春秋战国县邑点来自 CBDB `County` 505 条（315 有坐标）。
- 政权表约 250 条（含先秦诸国、十六国、五代十国及岐/晋/燕/清源/武平、边疆政权、南明、大顺、大西、吴周、明郑）；TGAZ 仅 81 个政权节点，缺商周诸国、匈奴、鲜卑、柔然、突厥、回鹘、吐蕃、南诏、大理、渤海、高昌、于阗、西辽、北元、南明、大顺、大西等，需自建。五代十国起止年（以“建国/称帝/改元”何者为界）写入 `beginEvent`。
- **必须有疆域版本的年份**：由所有政权 start/end 自动生成，另加调研 A §2.3 的 70 个关键年（必选约 45 个：约前 1300、约前 1046、前 841、前 679、前 403、前 260、前 221、前 195、2、140、262、280、316、376、420、439、560、589、669、742、763、907、923、943、955、979、1038、1127、1142、1219、1234、1279、1368、1582、1644、1683、1759、1820、1911 等），CI 断言覆盖。

### 4.1 政权收录口径（D4）与 MVP 政权表（907–1279）

**收录口径**：满足任一条即收录为 `regime`：(a) 称帝、称王或建元；(b) 唐后期至五代的**藩镇**：节度使对其辖区（≥ 1 州）实际自治 ≥ 1 年，即使名义上奉某朝正朔（`polity: 'fanzhen'` + `nominalAllegiance`）；(c) **地方割据势力**：实际控制 ≥ 1 州 ≥ 1 年、见于正史或《资治通鉴》《续资治通鉴长编》（`polity: 'warlord'`）；(d) 起事政权：建号或控制 ≥ 1 州（`'rebel'`）。羁縻府州、土司不作独立政权，作为政区类型。周边国家（高丽、日本等，`labels.region: overseas`）收录为政权、灰色系、只画其与本区交界附近的示意范围；「周边（灰）」分组与 `region: overseas` 一一对应（`validate/regimes.ts` 门禁）。**喀喇汗按中国历史上的少数民族政权归「西北」组、用西域色系（`region: xiyu`），不入周边灰色系**（牵头方 2026-10-25 决定，称与谭图第六册一致；ADR 0007，审计 B4）。交阯/安南（自称大瞿越/大越）目前归「藩镇/割据」组、岭南色系（`region: lingnan`），见下表。

**地图表达**：疆域按**实际控制者**着色；有名义归属的，边缘加名义宗主色细描边，图层开关“按实际控制 / 按名义归属”（默认实际控制）。纪年徽章中藩镇显示其所奉年号（`followsEraOf`）。

**MVP 政权表**（`data-src/regimes/907-1279.yaml`）。年份为通行说，起止口径写进 `beginEvent/endEvent`，有分歧的列 `claims`。“核”列：✅ 本次已对照所列出处；◐ 只对照了二手资料，入库前须核原典；⚠️ 未核实。

| 组                  | 政权                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 年份                                                           | 出处（入库时须补卷页）                                         | 核                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 五代                | 后梁、后唐、后晋、后汉、后周                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 907–923、923–936、936–947、947–951、951–960                    | 《旧五代史》《新五代史》各本纪                                 | ◐（复审确认与通行说一致）                                                            |
| 十国                | 吴                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 902/919 起（封吴王 / 杨隆演建国改元，claims）–937              | 《新五代史·吴世家》《十国春秋》                                | ◐                                                                                    |
| 十国                | 南唐 937–975；吴越 907/923 起（封王 / 建国，claims）–978；楚 907/927 起（claims）–951；南汉 917–971；前蜀 907–925；后蜀 934–965；荆南（南平）924（受封南平王）–963；北汉 951–979                                                                                                                                                                                                                                                                                                                                                                              | 同上                                                           | 《新五代史》世家、《十国春秋》                                 | ◐                                                                                    |
| 十国                | 闽 909（封闽王）/933（王延钧称帝）–945；**殷（王延政）943–945，单列** `regime:yin-min`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 943 年二月称帝建元天德；945 年改国号闽、迁福州后不久为南唐所灭 | 《资治通鉴》卷二八三—二八五、《十国春秋·闽》                   | ◐                                                                                    |
| 藩镇/割据           | 晋（李克用、李存勖）895（乾宁二年进爵晋王）–923（923 称帝即后唐）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 同左                                                           | 《旧五代史·唐书·武皇纪、庄宗纪》                               | ◐                                                                                    |
| 藩镇/割据           | 岐（李茂贞）901（天复元年进爵岐王）–924；桀燕（刘守光）911–913；卢龙（刘仁恭、刘守光）895–911；成德（王镕，赵）883（王镕知留后；王氏 821 起世镇，claims）–921；义武（王处直）900–929（921 王都自掌定州，claims）；清海军（刘隐、刘岩）901–917（917 称帝即南汉）；虔州（卢光稠 → 卢延昌 → 黎球 → 李彦图 → 谭全播）885（卢光稠陷虔州）–918（918 年十一月吴军破城）                                                                                                                                                                                              | 同左                                                           | 《资治通鉴》卷二六三—二七〇、《九国志》、《十国春秋》卷八      | 虔州 ◐（据检索摘要所引《资治通鉴》卷二七〇、《十国春秋》卷八；原典未逐字核）；其余 ◐ |
| 藩镇/割据           | 定难军（夏州拓跋/李氏）881（赐夏州号定难军）–1038（1038 李元昊称帝即西夏）；朔方（韩逊等）约 907（据有确年原典未载）–929；归义军（张氏 → 曹氏）851（张义潮摄沙州、归唐）–909、914–1036（曹议金 914 起；1036 前后入西夏，claims）；**西汉金山国 → 西汉敦煌国（张承奉）909 秋–914（五至十月间），单列**；清源军（留从效、陈洪进）949–978；武平军（周行逢等）950–963                                                                                                                                                                                             | 同左                                                           | 敦煌文书研究（社科院历史所文章，见 GAP_REVIEW_2 S3）；《宋史》 | ◐                                                                                    |
| 藩镇/割据           | 静海军（曲氏、杨廷艺、皎公羡）907–938（939 吴权称王、937 新五代史，claims；南汉名义归属从新五代史起于 930，《全书》923 入 claims）；**交州吴氏（吴权）939–965；十二使君 965（966 南吴亡，claims）–968（新五代史 965，claims）**；交阯/安南（宋史称交阯，淳熙元年〔1174〕进封安南国王、次年赐安南国印，此后称安南；自称大瞿越 968–1054、大越 1054 起，作别名）968–约 1400（黎季犛杀陈氏宗族自立、国号大虞，《明史·安南传》）                                                                                                                                   | 同左                                                           | 《大越史记全书》（公版）；《宋史·交阯传》                      | ⚠️（交州吴氏、十二使君年份未逐条核对）                                               |
| 东北                | **渤海** 约 698（圣历中大祚荣自立为振国王；713 册渤海郡王，claims）–926（926 年正月为契丹所灭）；**东丹** 926–936/952/982（实亡与名亡多说，claims）；**兴辽（大延琳）** 1029 年八月–1030 年八月，年号天庆；**大渤海/大元（高永昌）** 1116 年正月–五月，年号隆基（《契丹国志》作“称大渤海皇帝，改元应顺”，年号异文 claims），`subYear`；**东辽（耶律留哥）** 1213 年三月–约 1230（薛阇移镇广宁、行都元帅府事；1269 至元六年并广宁于东京，claims），年号元统（《元史》；官印作“天统”之说原典未见）；后辽（耶律厮不等）1216–1219；**东夏（蒲鲜万奴）** 1215–1233 | 同左                                                           | 《辽史》《金史》《元史·耶律留哥传》；出土官印研究              | ◐（兴辽、大渤海、东辽只对照了检索摘要）                                              |
| 契丹/辽             | 契丹/辽 907/916（阿保机即位 / 称帝建元，claims）–1125；**北辽（耶律淳、萧德妃）1122–1123**，年号建福、德兴（DDBC 有“北遼”）；**奚（萧干）1123 年正月–八月**，年号天复，`subYear`；西辽 1124/1132（claims）–1218                                                                                                                                                                                                                                                                                                                                               | 同左                                                           | 《辽史》；DDBC t_dynasty                                       | ◐                                                                                    |
| 宋金                | 北宋 960–1127；南宋 1127–1279；金 1115–1234；刘豫齐 1130–1137（年号阜昌）；张邦昌楚 1127 年三月–四月，`subYear`；**吴曦“蜀”1207 年正月–二月（约 41 天）**，`subYear`                                                                                                                                                                                                                                                                                                                                                                                          | 同左                                                           | 《宋史》《金史》；《建炎以来朝野杂记》乙集卷十八               | ◐                                                                                    |
| 西北                | 西夏 1038–1227；唃厮啰政权（约 1008/1032–1104，claims）；凉州六谷部（约 990 年代–1015，claims）；甘州回鹘（约 907–1028）；高昌回鹘 866–1209；喀喇汗（约 840–约 1212，始年从《中国大百科全书》第三版，ADR 0007；西喀喇汗亡于花剌子模；1211 东喀喇汗亡于屈出律，claims；终年冻结原典无载）；于阗（约 907–约 1006）；古格 约 10 世纪（占位 950）–1630（二手研究，`confidence: low`，页码待核）                                                                                                                                                                   | 同左                                                           | 《宋史·吐蕃传》《宋史·外国传》                                 | ⚠️                                                                                   |
| 云南                | **大长和（郑买嗣）902–928、大天兴（赵善政）928–929、大义宁（杨干贞）929–937**；大理 937–1094；**大中国（高升泰）1094–1096**（年号上治 1095–1096）；大理（后理）1096–1254                                                                                                                                                                                                                                                                                                                                                                                      | 同左                                                           | 《南诏野史》（维基文库有）、《中国大百科全书》“大理”条         | ◐                                                                                    |
| 漠北                | 克烈、乃蛮、塔塔儿、蔑儿乞、汪古等部（`polity: 'tribal-confederation'`，约 1100–1206，`approx`，低精度示意面）；大蒙古国 → 元：**同一政权 `regime:mongol-yuan`**，`selfName` 1206 起“大蒙古国（Yeke Mongγol Ulus）”、1271 起“大元”                                                                                                                                                                                                                                                                                                                            | 同左                                                           | 《元史》《元朝秘史》；CHC 第 6 卷                              | ⚠️（部族起止年为约数）                                                               |
| 西北诸汗（1260 后） | 察合台汗国、窝阔台系（海都）是否在 1260–1279 从 `mongol-yuan` 拆出：**未决**；MVP 暂按“西域部分标 `contested`、列 claims（名义统一 vs 实际独立）”处理                                                                                                                                                                                                                                                                                                                                                                                                         | —                                                              | CHC 第 6 卷                                                    | ⚠️ 未核实，需定口径                                                                  |
| 起事                | 王小波—李顺 993–995（李顺建号“大蜀”，年号应运，claims）；**王则 1047 年十一月–1048 年闰正月**（称东平郡王，国号安阳，年号得圣/德圣 claims，约 65–66 日），`subYear` 跨年处理为 1047–1048；侬智高 大历国 1041、大南国 1052（年号启历）；方腊 1120–1121（年号永乐）；钟相—杨幺 1130–1135（钟相称楚王，年号天载）                                                                                                                                                                                                                                                | 同左                                                           | 《续资治通鉴长编》卷一六一—一六二（王则）；《宋史》            | 王则 ◐（已对照《长编》检索文本与《宋史纪事本末》卷三十二；未对照点校本卷页）；其余 ◐ |
| 周边（灰）          | 高丽 918–1392；日本 约 670–1911（`endBeyondCoverage`：至 v1 覆盖上限仍存续）；交阯/安南见「藩镇/割据」行                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 同左                                                           | —                                                              | ◐                                                                                    |

**口径自检**（`validate/regimes.ts`，2026-10-23 与门禁同步）：

- ① DDBC `t_dynasty` 中凡与 MVP_RANGE 相交的政权（经 `data-raw/ddbc/time.sqlite` 的 emperor→era→month 求 JDN 跨度；MVP_RANGE 按儒略历 907-01-01 至 1369-01-01，JDN 2052340–2221086）必须三选一：被某政权的 `ddbcDynastyId` 收录；或在 `data-src/regimes/excluded.yaml` 写明**永不收录**的理由（`{ddbcDynastyId, name, reason}`）；或在 `data-src/regimes/pending.yaml` 登记**暂缓收录**（`{ddbcDynastyId, reason, plannedPr}`，plannedPr 为计划收录它的 PR）。excluded / pending 每条须且只能给出 `ddbcDynastyId` 或 `regimeId` 之一：DDBC 政权用 `ddbcDynastyId`，DDBC 无对应的政权用 `regimeId`。另报 ERROR：excluded 或 pending 中的 ddbcDynastyId 不是 DDBC 政权；同一 id 同时在 pending 与 excluded；pending 中的 id 已被政权收录（应删除）；pending 中的 id 不与 MVP_RANGE 相交；政权的 `ddbcDynastyId` 不在 DDBC 中；同一 id 既被收录又列入 excluded。excluded 中的 id 不与 MVP_RANGE 相交只报 WARN。
- ② `start === end` ⇒ 必须有整数 `startJdn/endJdn` 且 `subYear: true`。此约束是**单向**的：`subYear: true` 的政权允许 `start ≠ end`（不满一年但跨公历年，如王则 1047 年十一月–1048 年闰正月，记作 1047–1048、`subYear: true`）。另要求 `start ≤ end`、`startJdn ≤ endJdn`，且给出的 `startJdn` 落在 `start` 年、`endJdn` 落在 `end` 年的公历年内（1582 年前按儒略历，之后按格里历）；给出的 startJdn/endJdn 必须是整数。
- ③ 每个政权 ≥ 1 条 `sources`。
- ④ nominalAllegiance 若出现必须是数组；`nominalAllegiance` 每段 `from ≤ to` 且落在存续期 `[start, end]` 内，`regimeId` 必须存在且不指向自身。**`labels.polity === 'fanzhen'` 的政权必须提供非空 `nominalAllegiance`（ERROR）**。
- ⑤ `data-src/regimes/data-table.yaml` 逐条列出 DATA §4.1 MVP 政权表（`{regimeId, name, group, ddbcDynastyId?}`，`regimeId` 不得重复）。每条必须四选一：已有同名 `regime`；按 `regimeId` 列入 excluded.yaml；按 `regimeId` 列入 pending.yaml；或有 `ddbcDynastyId` 且该 id 按 `ddbcDynastyId` 列入 pending.yaml。否则报 ERROR（`DATA §4.1 表中的 regime:x（名称）未收录，也未列入 excluded.yaml 或 pending.yaml`）。另报 ERROR：pending 中的 `regimeId` 已被政权收录（应从 pending.yaml 删除）；pending 或 excluded 中的 `regimeId` 不在表中；同一 `regimeId` 同时在 pending 与 excluded；excluded 中的 `regimeId` 已被政权收录。有效的 pending `regimeId` 条目只报 WARN（注明计划 PR）。文件不存在时跳过此项检查。

**WARN 期规则**：

- ① 的“未收录”在政权表为空时报 WARN（逐条 + 汇总一条），政权表有任一条目后即为 ERROR；缺 `time.sqlite` 时 ① 报 WARN 并跳过（CI 的 test job 无 sqlite，data job 有并由 gates 测试强制）；data job 的 accept:m1:vitest 步骤设 `REQUIRE_DDBC_SQLITE=1`，此时缺 sqlite 则 `@m1 DDBC sqlite` 仓库状态测试失败（未设 REQUIRE_DDBC_SQLITE 且缺 sqlite 时——本地或 CI 的 test/accept job——该测试显式 skip；本地有 sqlite 时照常运行）。
- 列入 pending.yaml 的政权无论政权表是否为空都只报 WARN（注明计划 PR）。**pending.yaml 必须在 M1 验收前清空**：`npm run accept:m1` 断言其为空；任何 Pages 部署构建（`pages.yml` 对 `preview-*` 标签设 `BUILD_KIND=preview`、对 `v*` 标签设 `BUILD_KIND=release`）中，pending 非空即 ERROR，构建失败。
- 疆域覆盖（下条 T3）在疆域层完全为空（0 个 piece 且 0 条 missing 标记）时报 WARN（政权表为空时无可报项，不出汇总 WARN），疆域层出现任一条记录后即为 ERROR；`accept:m1` 以严格模式（`strictCoverage`）要求疆域层非空且覆盖检查以 ERROR 模式通过（PR10 落地前为 `it.todo`）。release/preview 构建（BUILD_KIND=release/preview，由 pages.yml 对 v*/preview-* 标签设置）中 data:validate 的 territory 校验自动启用 strictCoverage：T3 为 ERROR；政权表非空而疆域层完全为空即 ERROR（exit 1）；政权表为空时不报。普通/开发构建（未设 BUILD_KIND）保持上述 WARN 期。因此 PR8 录入政权后、PR10 录入疆域前，preview-* 标签构建会被阻断——这是预期行为。

- `validate/territory.ts` 对 907–1368 **逐年**断言硬约束（DESIGN §5.3），显示区间一律为闭区间 `[start, end]`（半开实现为 `[start, end+1)`；piece 用 `vf/vt`，missing 标记用 `from/to`，同此规则）：T1 piece 的 `regimeId` 必须存在；T2 piece 只能在其政权存续的年份显示（闭区间 `[start, end]`）；T3 每个存续中的政权每一年都必须有 piece，或在 `data-src/regimes/territory/missing.yaml` 标 missing；T4 missing 标记的政权必须存在、区间在存续期内；T5 同一政权同一年既有 piece 又标 missing 报 WARN，release 构建（BUILD_KIND=release）下为 ERROR；T6 不同政权不得共用同一几何（同一 `geomRef` 或同一几何内容）；piece 字段不全或 `vf > vt` 报 ERROR；piece 的 geometry 为空报 ERROR（暂无几何须用 missing 标记）。T2/T4 均只在 907–1368 内逐年检查（区间先截到 MVP_RANGE）。
- **missing.yaml**：冻结 schema 没有“缺数据”的表示，故另设非实体文件 `data-src/regimes/territory/missing.yaml`，每条 `{regimeId, from, to, note?}`，表示该政权在该区间存续但暂无疆域几何（地图只画都城点、不画面）；当前假定每个政权都有领土（没有 hasTerritory 字段）。
- **places.yaml**：地名实体底座，一地一 id（`settlement:*`），名称按时间分段并逐段记 sources；`capitals.yaml` 的 `settlementId` 必须指向地点 id 或别名。两个地点坐标距离 < 0.01° 或名称完全相同即报 ERROR，除非 `distinctFrom` 写明非空理由。TR-3 已合并 Kaifeng/Nanjing/Hangzhou；M2 再以 admin 治所点替换坐标。
- **谭图 / CHGIS**：2026-10-24 起解除 territory 侧的「禁止谭图」文本/来源 id 门禁；`tracedFrom` 可记 `tan-atlas` / `chgis`，但仅限个人本地使用，不得公开再分发。`source`、`confidence` 字段继续必填。
- **同政权同年重叠与 CHGIS 裁切（TR-10 / TR-28）**：T7 同一政权、`[vf, vt]` 相交的两个 piece 相交面积须 ≤ `PIECE_OVERLAP_TOLERANCE_DEG2` = 1e-9 deg²（EPSG:4326 平面面积），否则 ERROR。北宋 CHGIS piece 由 `npm run territory:clip-chgis-by-tan`（`scripts/build/territory-clip-chgis-by-tan.ts`）减去同政权谭图 piece 并集：优先 `[vf,vt]` 相交；若 CHGIS 为 `CLIP_NEIGHBOR_CHGIS_YEARS`（默认 1000/1040/1080/1100/1126）中的单年片，则亦用同政权谭图（现为 1111）裁切——**邻年近似**，见 `docs/review/chgis-clip-neighbor-years.md`。被借的 1111 谭图面（北宋 / 辽 / 西夏）由构建另出 `borrow` 图层显示，标「邻年近似、借 1111 谭图」，不改 vf / vt。TR-56 落到五个离散关键年；TR-57 起借图也可落到 `data-src/regimes/territory/borrow-windows.yaml` 登记的年段（现为 1101–1110，TR-58 加 1112–1119；辽只到 1114；TR-59 加北宋腹地 979–1099；TR-60 加北宋、西夏 1120–1125，燕山府路不画；TR-60 B 加北宋 960–978，按《宋史·地理一》入宋年逐面显示；TR-61 加南宋 1127–1141，跨政权借 1111 北宋面，`donorRegimeId` 规则只借入境年表里南宋白名单 155 面，标「近似、借 1111 谭图北宋面（南宋存地）」；TR-62 加南宋 1142–1160 绍兴和议窗，第二条同标注跨政权规则，同表白名单再加 1142 起的 28 面，共 183 面；TR-63 加金 1142–1160，第三条跨政权规则，只借入境年表里金白名单 119 面（每面引《金史·地理志》卷24–26 该府州条，1142 起），标「近似、借 1111 谭图北宋面（金地）」，与南宋白名单不相交；TR-64 隆兴和议后 1165–1205（窗 [1165, 1206)）南宋、金各加一条跨政权规则，沿用各自白名单、不加入境行，1161–1164 战时与 1206 开禧北伐起仍缺；TR-65 嘉定和议后南宋 1209–1216（窗 [1209, 1217)）、金 1209–1210（窗 [1209, 1211)）再各加一条跨政权规则，同样沿用白名单，1206–1208 两边仍缺，南宋 1217 宋金再战、金 1211 蒙古来侵起仍缺；TR-66 西夏 1127–1204 借本政权 1111 谭图面（单面核心地带，同政权规则，此后所得西安州、定边军、府州等不画），1205 蒙古攻夏起仍缺；TR-68 南宋 1225–1233（窗 [1225, 1234)，金正大元年「更不南伐」后至端平入洛前）再加一条跨政权规则，沿用南宋白名单，首次用入境年表 `to`：24 面在窗内按出年逐面退出（光州、楚州 1225，关外四州与沔州、兴元府 1227，泰州 1230，利州路诸州、果州与金房均 1231，德安府、随州 1233），南宋 1217–1224 与 1234 起仍缺；跨政权借图窗内被借政权不得另有本政权 piece，release 为 ERROR）。晚入宋的沿边府州及宋初统一进程中入宋的诸国故地按 `data-src/regimes/territory/borrow-entry-years.yaml`（入宋年表，《宋史·地理志》置年 / 收复年，依据页须已冻结）整面在入宋年之前不借；TR-62B 起每行可选出年 `to`（另带冻结出处 `toCite`），显示为半开 [from, to)，即 to 那一年起整面不借，`to` 须晚于 `from`（同政权行还须晚于 tanYear，跨政权行须晚于该政权借图首年），未设 `to` 的行行为不变。关键年与年段共用此表（门禁 `checkBorrowEntryYears`），其余中间年仍缺数据（`scripts/lib/territory-borrow.ts`）。减前将谭图并集外扩 `CLIP_EPS_DEG` = 1e-6°，坐标舍入到 7 位小数。外扩在 CHGIS 与谭图共享边界留下约 1e-6°（约 0.1 m）的缝，**已获牵头方批准（2026-10-25）**：该缝远小于谭图 gcp RMS（百米至千米级）与渲染分辨率，换来舍入后零重叠与脚本幂等；谭图几何不改。不裁 `pieces-chgis-wudai.geojson`。被本脚本裁过的 CHGIS piece 须在 properties 写 `clippedByTanYear`（谭图墨线年，现为 1111）；门禁缺或错 → ERROR（TR-29）。
- **谭图 piece 溯源门禁**：T8 所有 piece 的 `geomRef`（`pkg` + `fid`）全局唯一，重复即 ERROR（不论是否同一政权）。T9 `sources[0].tracedFrom: tan-atlas` 的 piece `confidence` 须为 `low`；如要升级为 `medium`/`high`，须在 `confidenceReview` 写明 `docs/review/` 下已存在的签核文件（相对路径，可带 `#锚点`，拒绝绝对路径与 `..` 段），否则 ERROR；写了 `confidenceReview` 的 low piece 同样校验路径。T10 每块谭图 piece 的 `locator` 须有 `gcpFile=data-src/regimes/territory/upstream/tan-atlas/ad<年>-<名>-gcp.json`，该 sidecar 须存在、JSON 可解析、结构合法（`layer`/`atlas`/`georef` 非空串，`zoom` 整数，`gcp_count` ≥ 1，`rms_m` ≥ 0，`residuals` 非空且每项含 `from`/`to` 经纬度、`snap_m` ≥ 0、`snapped` 布尔），并与 locator 一致（`gcp` = `gcp_count` = snapped 残差数，`rms_m` = locator 值且与 snapped 残差 RMS 相差 ≤ 0.05 m，`z` = `zoom`，`ccts-wmts` = `layer`），否则 ERROR。ikcest 谭图配准栅格（TR-31/TR-32）：locator 用 `ikcest-tan-raster=<图号>`（如 `m050a`）代替 `ccts-wmts`，两者不得并存；`gcpFile` 须为 `upstream/tan-atlas/ikcest-<图号>-<名>-gcp.json`；sidecar 另须 `basemap: ikcest-tan-raster`、`map_id` = locator 图号 = 文件名图号、`layer` = `mp` + 图号后 4 位、`page_url` = `https://ikcest-drr.data.ac.cn/map/<图号>`、`service`/`license` 非空串、`retrieved` 为 `YYYY-MM-DD`、`offset_km` 含 ≥ 0 的 `mean`/`rms`/`max`（校正前对已知治所偏差）、`correction.method` ∈ none/translation/similarity/affine、`sheet_year` = `{label, year 整数, verified 布尔}`，且 `gcp_count` ≥ 4（约 3 km 底图偏差须以 ≥ 4 个已知治所局部校正），否则 ERROR。一份 sidecar 可服务同幅多块 piece（如 m051b 南京道 + 西京道，`pieces[]` 逐块列出）；`residuals[]` 的参考点用 `sys_id`（CHGIS 府州点）或 `wikidata`（遗址坐标）标注；图上读不到年代注记时 `sheet_year.verified: false` 并在 `label` 写明推断依据（辽 1111，TR-34；西夏 1111，TR-35）；用到图幅附图时附图须单独配准，未用则在 sidecar `inset.used: false` 写明（m0538「兴庆府附近」，TR-35）。**piece claims**（TR-32）：主值 piece 可带 `claims[]`（`Claim`），`field` 目前只允许 `geometry`，`value` = `{file, pieceId}`；`file` 须为 `data-src/regimes/territory/upstream/` 下不含 `..` 的 `.geojson`（加载器不把 upstream/ 当 piece），所指面须存在、为 Polygon/MultiPolygon、`claimOf` 回指主值 piece 且不带 `geomRef`（claim 不占 fid）；claim `id` 在 piece 内唯一、`sources` 非空；claim 文件中带 `claimOf` 的面必须被所指 piece 引用，否则 ERROR。 **运行时 fid**（TR-33）：构建时 piece 图层与索引的 fid 直接取 `geomRef.fid`（须 `pkg: core`、正整数），不再按 id 排序重新分配；运行时 fid ≠ 存储 fid、fid 重复或缺少合法 `geomRef` 时构建失败。**跨政权重叠**（TR-33 / TR-36）：同年段不同政权 piece 两两相交 > 1 km² 即 ERROR，范围含四组：五代南方（吴、南唐、吴越、闽、殷、清源、楚、南汉、前蜀、后蜀、荆南，907–979）、川峡 1111、**五代北方**（共同年份落在 907–979 的其余任意两政权，TR-36）、**辽宋夏金**（任一方属辽 / 西夏 / 北宋 / 金，年段相交即查，不限年份与地域，TR-36）。已知旧重叠列入 `KNOWN_CROSS_REGIME_OVERLAPS` 棘轮（只许减不许增）：> 10 km² 的须裁掉，1–10 km² 的才可入表，`maxKm2` = 当前实测值向上取整（数据测试锁定 `maxKm2 = ceil(实测)`，重叠变小即须同步调小）；现只有 907 吴/吴越 33.8 km²（上限 34，TR-33 遗留）。**谭图优先裁切**（TR-33）：CHGIS 面与谭图面跨政权重叠时，用谭图面裁 CHGIS（`territory-clip-cross-regime`，配置 `CROSS_REGIME_CLIPS`），裁前几何以 `<id>-preclip` claim 面保存（`clippedBy` 标裁切面，claim `school: source` 且 note 写明来源与裁切理由），可重复运行。TR-36 追加：谭图辽五道（fid 84–88）裁 CHGIS 北宋 1111（fid 19，裁前面在 `upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson`；须在 `territory:clip-chgis-by-tan` 之后跑）；两边同为 CHGIS 时按史实 / CHGIS 原面归属裁较不权威一方并在 note 写理由（义武 920 裁成德 920）。北方重叠全量清单见 OPEN_ISSUES TR-36。TR-37：北宋 CHGIS 1000–1126 六个年片都按 `CROSS_REGIME_CLIPS` 裁（1100 / 1126 同样用辽 1111 五道面裁去易州 / 蔚州 / 应州一带；1126 裁后留空待金，不得画成辽，`checkSong1126NotLiao` 门禁：1126 年有效的辽 piece 覆盖该地 > 1 km² 即 ERROR），同政权谭图北宋面（`sameRegimeTanFile`）也记入裁前面 `clippedBy`；谭图北宋面有增改时只许跑 `npm run territory:reclip-chgis`（删旧裁前 claim → `clip-chgis-by-tan` → `clip-cross-regime`），门禁 `checkCrossRegimeClipClaims`（TR-43 改口径）对 `CROSS_REGIME_CLIPS` 的每个被裁 piece，用与裁切同一 helper `clipSourceByTanUnion` 从裁前原始几何按当前谭图面重算一遍，守恒比对一律用精确球面积分 `exactSphericalAreaKm2`（∮ sinφ dλ 逐边求和，R = 6371008.8 m，对切分严格可加；turf.area 每边梯形近似在裁切插点后不可加，曾留约 −0.2 km² 残差），且取**舍入前**几何的面积；两条守恒 ERROR（容差 `RECLIP_AREA_TOLERANCE_KM2` = 0.5 km²）：①「`<id>`: 当前面积 X km² 与按当前谭图面重裁的 Y km² 不符（裁切次序错或未重裁）」——已写出的当前几何不是 helper 对当前谭图面的舍入输出，即谭图面改了却没重裁、或只跑了其中一步 / 次序颠倒；②「裁前面积 − 当前面积 = D km²，与应减去的 R km² 不符」——裁前 claim 几何的精确面积减未舍入裁后面积，与裁前 ∩ 外扩谭图并集的应减面积不守恒，即裁前 claim 与当前面不是同一次裁切的前后两端（claim 过期或几何被另行改动）；另有两条保护断言防止口径本身失真：外扩增量（外扩 `CLIP_EPS_DEG` 后应减面积比未外扩多出的部分）≤ `CLIP_BUFFER_GROWTH_MAX_KM2` = 5 km²，舍入漂移（舍入后与舍入前裁后面积之差绝对值）≤ `CLIP_ROUNDING_DRIFT_MAX_KM2` = 0.5 km²，超出即 ERROR；turf.area 只用于展示与 claim note：note 的「重叠部分约 X km²」按 turf（裁前 ∩ 未外扩谭图并集）记，与重算值相差 > max(0.1, 1e-4 相对) 报「claim 已过期」，不参与守恒比对。北宋 1111 陕西 / 河东谭图面（ikcest m0525 / m0526 / m051b，fid 92–137）见 OPEN_ISSUES TR-37。TR-38：谭图面拼装按 ADR 0007 RMS 低者优先，新门禁 `checkTanAssemblyPriority` 读 sidecar `trace.per_piece_km2`（`subtracted_km2` 让出对象 RMS 须 ≤ 本面、`clips_km2` 对象 RMS 须 > 本面、`supersedes_retired_km2` 所列 fid 不得恢复），否则 ERROR；川峡批京兆府 fid 22 已退役（裁前几何为京兆府 fid 111 的 claim，fid 22 不复用）；西夏 m0538（fid 91）被北宋 1111 陕西 / 府丰谭图面裁（`CROSS_REGIME_CLIPS` `tanIdPattern`，裁前面在 `upstream/tan-atlas/claims/pieces-tan-western-xia-claims.geojson`）；用邻年谭图面裁 CHGIS 的裁前 claim note 须含「邻年近似，借 1111 谭图」；麟州北缘按治所 Voronoi 估分（待裁），见 OPEN_ISSUES TR-38。 TR-39：北宋 1111 河东路其余 21 州军（fid 138–158）取自 CCTS ad1111 z12（瓦片坐标网原生参考，sidecar `ad1111-<名>-gcp.json` 的 `rms_m` 为顶点→墨线贴合残差，非配准误差），按 ADR 0007 优先于 ikcest 陕西 / 府丰面（让出面积记 sidecar `per_piece_km2`，TR-39 前几何留 `-pre-tr39` claim）；辽西京道 fid 86 被河东面反裁（`CROSS_REGIME_CLIPS` `SONG_1111_HEDONG_CCTS_PATTERN`，裁前面在 `upstream/tan-atlas/claims/pieces-tan-liao-claims.geojson`）；麟府北段按 CCTS 州界复核；新门禁 `checkNorth1111SeamGaps`：100–116°E、34.5–42.5°N 内北宋 / 辽 / 西夏 1111 谭图面并集 2 km 闭运算缝 > 1 km²、平均宽 ≥ 200 m 且贴 ≥ 2 块谭图面即 ERROR，见 OPEN_ISSUES TR-39。 TR-40（ADR 0007 第 7 条，2026-10-27 牵头方裁定）：谭图面组装**先比底图层级、后比同层级 RMS**——CCTS z12 州界 > ikcest z9 > ikcest z7（同类 zoom 高者优先），不同层级的 RMS 不互比（CCTS `rms_m` 是顶点→墨线贴合，ikcest 是治所 LOO 配准）；`checkTanAssemblyPriority` 据 locator 的 `ccts-wmts` / `ikcest-tan-raster` 与 `z` 定层级；同幅明确州界优先于 RMS / 估分，据此改划的面积记 `per_piece_km2.<面>.boundary_ruled_km2` 并须有含 `ccts-wmts=` 的 `boundary_ruled_by`（麟府北段 34.89 km² 由 fid 92 改归 fid 137，改划前几何留 `-pre-tr40` claim）；新门禁 `checkCctsVertexProvenance`：每份 CCTS sidecar 须有 `vertex_method`（`hand-placed` / `program-generated`），`program-generated` 的须有合法 `spot_check`（`method`/`date`/`sampled`/`passed`/`max_px`/`result`）且通过，否则 ERROR，北宋 1111 河北西路 17 + 东路 17 州军（fid 159–192，sidecar `ad1111-hb-<名>-gcp.json`，`vertex_method: program-generated`）取自 CCTS ad1111 z12，层级高于 ikcest，府州·丰州 fid 137 让出部分留 `-pre-tr40-hb` claim；辽南京道 fid 85 被河北面反裁（`SONG_1111_HEBEI_CCTS_PATTERN`），西京道 fid 86 的反裁模式扩为河东 + 河北（`SONG_1111_HEDONG_HEBEI_CCTS_PATTERN`）；见 OPEN_ISSUES TR-40。 TR-41：`checkNorth1111SeamGaps` 窗口东扩到 123°E，116°E 以东的闭运算缝只计与 `data-build/basemap/land.geojson` 相交的陆地部分（陆地层缺失时整块照计），阈值不变；北宋 1111 京东西路 9 州军与开封府 z12 部分（fid 193–202，sidecar `ad1111-jd-<名>-gcp.json`，`vertex_method: program-generated`）取自 CCTS ad1111 z12，细单元只在同一粗单元内合并；开封府 CCTS z11 面 fid 23 按层级让出重叠处，改前几何留 `-pre-tr41-jd` claim；北宋 1111 京西北路 9 州军与开封府西部 z12（fid 203–212，sidecar `ad1111-jx-<名>-gcp.json`）同法取自 CCTS z12，河南府 CCTS z11 面 fid 21 整块落在其内而退役（原几何为河南府 fid 203 的 `-retired-tr41-jx` claim，fid 21 不复用），开封府 fid 23 与 ikcest 陕州 / 虢州让出部分留 `-pre-tr41-jx` claim；北宋 1111 京东东路 9 州军（fid 213–221，sidecar `ad1111-jdd-<名>-gcp.json`）同法取自 CCTS z12，潍州 CHGIS 无治所点、仅凭注记判名；北宋 1111 京西南路 9 州军（fid 222–230，sidecar `ad1111-jxn-<名>-gcp.json`）同法取自 CCTS z12，唐州 CHGIS 无 1111 治所点、仅凭注记判名，ikcest z9 虢州 / 京兆府 / 商州让出部分留 `-pre-tr41-jxn` claim，川峡手置面（达州 / 洋州·兴道 / 大宁监 / 夔州）在京西南路界墨处的接缝按 TR-39 先例并入（改前几何同留 `-pre-tr41-jxn` claim，sidecar 记 `tr41_jxn_seam_fill`）；接缝门禁 116°E 以东的海面 = 底图海 ∪ 谭图 CCTS z12 海（胶州湾裁定）：海面层 `upstream/tan-atlas/ccts-ad1111-z12-sea.json` 由 `scripts/tools/ccts-sea-mask.py` 从已抓 z12 瓦片的透明白底生成（metadata 记判海方法、连通规则、瓦片清单与 sha256），门禁只许把陆地改作海、只在已抓瓦片范围内生效、须与底图海相连，`kind` ≠ `sea`、超出瓦片范围、内陆不相连块均 ERROR，无白名单；见 OPEN_ISSUES TR-41。

## 5. 纪年

### 5.1 来源与规则（详见 research/A §3）

- **DDBC 月表为主**（前 220 年十月 → 1912），实测 955 年七方全中（含吴越“显德二年·奉后周正朔”、北汉“乾祐八年”）；220 年“建安二十五年（正月–二月）/延康元年（三月–十月）/黄初元年（十月–十二月）”年中改元带月份。
- **锚点规则：农历年号年 ↔ 其“正月（非闰）朔日”所在公元年**；无正月者用首月。**不可用“该年第一个月”**：秦—汉初岁首十月（颛顼历），会把秦王政二十七年错配到前 221 年。
- **子正/丑正例外（14 处，lead 决定 2026-10-22）**：王莽行丑正、武周行周正（子正）、唐肃宗元年以建子月为岁首，这几段的正月起于前一儒略年，按上条规则会与 DDBC 年干支相差一年。处理办法是年份取与年干支相合的相邻年，月级 JDN 按实际历法不改；每处在 `data-src/eras/claims.yaml` 有引《资治通鉴》（维基文库锁定 revid、quotes 门禁逐字核对）的 claim，并在 `src/lib/era/era.test.ts` 单独断言：
  - 王莽：天凤三年 = 16，天凤六年 = 19。
  - 武周：载初元年 = 690；天授二年 = 691，天授三年 = 692；长寿二年 = 693，长寿三年 = 694；证圣元年 = 695；天册万岁二年 = 696；万岁通天二年 = 697；圣历元年 = 698，圣历二年 = 699，圣历三年 = 700。
  - 唐肃宗：去年号后以建子月为岁首的一年（壬寅）= 762，建子月始于 761 年 12 月。DDBC 记作第 2 年；PR3 依《新唐书·肃宗纪》「稱元年」用 renumber-year 并入元年，显示标签为“肃宗元年”。
  - 其余年份不受影响。
- **`data-src/eras/claims.yaml` 结构**：每条 claim 的 `field` 仅允许 `y` / `start` / `end` / `label`。非 `y` 类 claim 的 `value` 必须为非空字符串，且必须提供 `note` 说明异说。claim 的 `source.id` 可以是书目 id（`bibliography.yaml`）或数据集 id（`scripts/validate/datasets.json`）；若为数据集 id，其 `license` 必须与数据集注册表一致，否则校验失败。
- **DDBC 已知缺陷与覆写表**（`data-src/eras/overrides.yaml`）：缺前 221 年及更早（秦王政二十六年需手补）；缺大顺“永昌”、大西“大顺”（据《明史》《明季北略》等公版原典补，CBDB NIAN_HAO 只作比对，不复制）；前 104 年元封七年（十月–四月）与太初元年（五月–十二月）并存，按月分段，不去重（元封七年见《汉书·律历志》《史记·历书》，lead 决定）；西辽延庆起年存疑（1124/1132 多说）；1644 南明行以五月壬寅（1644-06-19，福王即皇帝位）分段，此前显示“崇祯十七年（福王监国）”、此后“崇祯十七年（弘光帝）”，弘光元年 = 1645，含六月、闰六月，隆武元年自七月初一庚戌（1645-08-21）起（lead 决定 2026-10-23）；DDBC 用庙号（宣统为“恭宗”），UI 显示“宣统帝”等通称。覆写按 name-era → drop-months → patch-month → renumber-year → add-months → 建表 → patch-era/add-era/follow-eras → claims 的顺序应用，后执行的操作针对先前操作产生的年份编号。add-months 若目标年无行但上一年有行，可按上一年年干支顺推下一年干支新开年份，且新开年份的月份须在上一年末月之后。patch-month 另支持可选字段 `set.month`（整数 1–12）与 `set.leap`（布尔值），与既有字段同样要求 was/set 两列同键、was 值等于该月行当前值后覆写，且 month/leap 变化时按 `monthName(month, leap)` 重算月名（monthNameTrad，闰月作“閏X”）；取值/类型错误报 `patch-month month 须为 1–12 的整数`、`patch-month leap 须为布尔值`。patch-era 以 `set.regimeId` 移动纪年时，若其他纪年（tables.eras）仍指向同一帝王（rulerId）且其 regimeId 不同于新政权，则克隆该帝王为 `${旧rulerId}@${新regimeId}`（同名、同 nameTrad/altNames/ddbcEmperorId、regimeId 即新政权）并仅让本纪年指向克隆，无人共用时仍整体移动帝王，两个纪年先后移入同一政权时共用同一克隆，`set.rulerName` 作用于克隆。add-era 另支持可选字段 `era.followsEraOf`（apply 时须指向已存在的纪年 id，否则报错 `add-era followsEraOf 指向不存在的纪年：<id>`，存在则进 explicitFollows）、`era.retroactive` 与 `era.approx`（布尔值，复制到 EraSpan）及 `years[].labelSuffix`（非空字符串，以全角括号附在纪年标签后，如崇祯十七年＋福王监国 → 崇祯十七年（福王监国），并按（eraId, ordinal）在 recomputeEraYearLabels 后重新附加）。add-era 的 `yearsAuto`：大理、大长和、刘豫齐等仅有起讫年的政权，可用 `yearsAuto` 代替 `years`，按另一政权（`calendarRegime`，可为字符串或字符串数组；为数组时逐年取列表中含该年各政权该年范围之并集）年表的年份边界展开 `firstY..lastY`（跳过 0 年，`ordinal` 从 `firstOrdinal`（默认 1）顺推），`firstDay`/`lastDay` 可把首尾年裁剪到年中（裁剪月取该政权月表中含该日的月）。follow-eras 为无自有年号的政权（如楚、荆南）按年份生成奉中原正朔的纪年，不新增月行，也不参与连续性检查。
- **政权 id 与存续期门禁**（ADR 0004 修订）：纪年引用的 `regimeId` 必须登记在 `data-src/eras/regime-ids.yaml`（PR #16 政权 id 快照；`regime:ddbc-N`、`noCounterpart` 与 `pendingAttribution` 除外），否则构建报错。快照可用 `ddbcDynastyId` 或 `ddbcDynastyIds`（多 id 并入同一政权，如蒙古+元）。快照条目可带 `lifespanFrom`（`pr16`/`pr9`）、`start`/`end`（年，须同时给出）及可选 `startJdn`/`endJdn`；构建时逐条检查纪年不得早于政权起始、不得晚于政权终止（有 JDN 按 JDN 比，否则按年含端点比），违者报 `纪年超出政权存续期`。PR #16 合并后改读政权表本身（TODO）。
- **待归属政权**（lead 决定 2026-10-23）：纪年已知但政权表尚无对应政权的，登记在快照 `pendingAttribution`（id 须以 `regime:pending-` 开头，必须给出 `openIssue`（docs/OPEN_ISSUES.md 标题）与 `reason`），不设存续期，也不是 allow 豁免。现有一条：`regime:pending-northern-yuan`（北元，RG-24），承接洪武元年八月庚午（儒略历 1368-09-14）徐达入元都以后的至正年份；元（`regime:mongol-yuan`）快照照抄政权表作 1206–1368（表无 JDN，门禁按年）；`ddbcDynastyIds: [89, 122]` 把 DDBC「蒙古」并入本条（见 excluded.yaml），构建输出不得再出现 `regime:ddbc-122`。`selfName` 分段：1206–1271 大蒙古国、1271–1368 大元。至元以 `era:ddbc-616` 为 canonical（1264–1294），`era:ddbc-1508` 为 alias。挂在元下的 1368 年以后纪年会被存续期门禁拒绝。
- **claims 指向本地纪年**：`data-src/eras/claims.yaml` 的 `target` 可写 `{ ddbcEraId, yearNo }`（DDBC 纪年）或 `{ eraId: 'era:local-<slug>', yearNo }`（add-era 等生成的本地纪年），二者须且仅须给出其一；本地纪年不存在或该年不存在时报错。
- **DDBC 转换**：DDBC 提供的是 MySQL dump，用 `mysql2sqlite`（dumblob/mysql2sqlite，awk 脚本，MIT，锁 commit）转 SQLite；`setup-tools.sh --check` 检查 awk 与脚本 sha256。
- **MVP 年号缺口（复审实测 DDBC 中文表）**：DDBC 有五代、部分十国、两宋、辽、北辽、金、西夏、西辽、蒙古、元；**没有**大理及大长和/大天兴/大义宁/大中国、刘豫齐（阜昌）、东夏（天泰、大同）、大渤海（隆基）、兴辽（天庆）、东辽（元统）、奚（天复）及各起事政权年号。补法：`overrides.yaml` 逐条录入，出处限公版原典（《宋史》《辽史》《金史》《元史》《续资治通鉴长编》《建炎以来系年要录》《南诏野史》《十国春秋》等）或本站自行整理的事实条目；**CBDB 只作比对，不得复制**。殷的“天德”在 DDBC 挂在“閩”下 → 覆写为殷。
- **奉正朔规则**：楚（南楚）、荆南（南平）在 DDBC 无自有年号 → `followsEraOf` 指向其所奉中原王朝（按年份变化，列 claims）；吴越、清源军、武平军、藩镇同理。无纪年资料的政权显示“无纪年资料”，不编造。
- **先秦表**（**M7 实施，MVP 不做**；不含五帝、夏，D2）（`data-src/eras/pre-qin.yaml`，约 1,200 行，手工）：前 841–前 477 周王 + 十二诸侯（《史记·十二诸侯年表》）；前 476–前 221 周王 + 七国（《六国年表》，`confidence: medium`，以 `claims` 并列《竹书纪年》系统修正说，如魏惠王、齐威宣王）；秦王政元年 = 前 246、二十六年 = 前 221；前 841 以前用夏商周断代工程（2000 简本）：商约前 1600–前 1046、盘庚迁殷约前 1300、武丁约前 1250–前 1192、帝辛约前 1075–前 1046；西周 武王前 1046–前 1043、成王前 1042–前 1021、康王前 1020–前 996、昭王前 995–前 977、穆王前 976–前 922、共王前 922–前 900、懿王前 899–前 892、孝王前 891–前 886、夷王前 885–前 878、厉王前 877–前 841，全部 `approx: true` 并附争议 claims。世系依《史记》（附卜辞订正），年代依断代工程。
- 建元至元鼎（前 140–前 111）年号 `retroactive: true`（“追记”角标）；元封（前 110 起，含前 104 元封七年）与太初 `retroactive: false`（lead 决定 2026-10-23，主值依原典：《史记·封禅书》“有司言元宜以天瑞命，不宜以一二數”在前，《汉书·武帝纪》元封元年诏“其以十月為元封元年”，元封为当时所定；辛德勇《建元与改元》以元封亦为追记，两说并存，列为 claim，见 OPEN_ISSUES）。不使用汉式年号或无纪年资料的政权显示“某王某年 / 自有纪年 / 无纪年资料”；奉他国正朔用 `followsEraOf`（吴越、荆南、明郑奉永历至 1683、郑成功仍用隆武三年）。

### 5.2 数据模型

```ts
interface Ruler { id: string; regimeId: string; title: string /* 周宣王/唐太宗/秦王政/宣统帝 */; templeName?: string; personalName?: string; reign: [HistDate, HistDate]; ddbcEmperorId?: number; wikidata?: string }
interface EraSpan {
  id: string; regimeId: string; rulerId: string;
  kind: 'nianhao' | 'regnal' | 'gonghe' | 'pre-qin-regnal';
  name: string;                     // '贞观' / '秦王政' / '共和'
  startJdn: number; endJdn: number; // DDBC 月表聚合；先秦为推算值
  startYear: Year; startMonth?: number; startLeap?: boolean; endYear: Year; endMonth?: number;
  firstYearNumber: number; approx?: boolean; retroactive?: boolean; followsEraOf?: string;
  confidence: Confidence; note?: string; sources: SourceRef[];
}
interface EraYear {                 // 预计算，约 9,000 行（先秦十二诸侯并列时每年 13–14 行）
  y: Year; eraId: string; ordinal: number; label: string;  // (1582, 万历, 10, '万历十年')
  firstMonth: number; lastMonth: number; monthsLabel?: string; // '五月–十二月'
  startJdn: number; endJdn: number; primary: boolean; displayOrder: number;
}
interface MonthRow { eraId: string; yearNo: number; month: number; leap: boolean; firstJdn: number; lastJdn: number; ganzhiDay1?: string; startFrom?: number }  // 约 5.6 万行，按需加载（月首非初一时为月内日序，如 27 表示该行从二十七日起）
```

体积：era + era_year JSON gzip ≈ 150–300 KB；月表 gzip ≈ 1.5 MB（懒加载）。

### 5.3 查询函数规格（`src/lib/era/`）

```ts
interface YearLabel {
  y: Year; yLabel: string;                 // '前221年' / '1582年'（设置可切换“公元前221年 / BC 221”）
  ganzhi: string;                          // 干 = '甲乙丙丁戊己庚辛壬癸'[(astro-4) mod 10]，支 = '子丑寅卯辰巳午未申酉戌亥'[(astro-4) mod 12]
  approx: boolean;                         // y < -841 时为 true
  entries: { regimeId: string; regime: string; ruler?: string; era: string | null; ordinal: number; label: string;
             months?: string; startDate?: string; endDate?: string; primary: boolean; followsEraOf?: string;
             retroactive?: boolean; confidence: Confidence; source: string }[];
}
getYearLabels(y: Year, opts?: { focusRegimeId?: string; includeFeudal?: boolean; policy?: 'tongjian'|'shiji'|'all' }): YearLabel;
parseTraditional(s: string): { y: Year; era: EraRef }[];   // 同名年号多解
parseYearInput(s: string): { y: Year; candidates?: EraRef[] } | { error: string };  // 接受 1582 / 前221 / -221 / 万历十年 / 后周显德二年 / 共和元年 / 鲁隐公元年 / 秦王政二十六年
formatYear(y: Year, style?: 'cn'|'bc'): string;
```

规则：年中改元返回多条（旧年号“正月–X月”，新年号“Y月–十二月”），`primary` 默认取新年号（可配置）；分裂时期 `primary` 按 policy 与焦点政权；排序：焦点政权 > policy 主政权 > 面积大者。

### 5.4 必须通过的单元测试（`src/lib/era/era.test.ts` + `tests/fixtures/era-expect.json`，每条附来源）

| 输入                                                                     | 期望                                                                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `1582`                                                                   | 含“万历十年”；干支 壬午                                                                                                                                                              |
| `627`                                                                    | primary = 贞观元年；不含“武德九年”（其十二月止于 627-01-22）                                                                                                                         |
| `626`                                                                    | 含“武德九年”                                                                                                                                                                         |
| `955`                                                                    | 含 显德二年(后周)、保大十三年(南唐)、广政十八年(后蜀)、乾和十三年(南汉)、乾祐八年(北汉)、应历五年(辽)、显德二年(吴越·奉后周正朔)；干支 乙卯                                          |
| `1644`                                                                   | 含 崇祯十七年、顺治元年、永昌元年(大顺)、大顺元年(大西，十一月起)；南明行以五月壬寅分段：“崇祯十七年（福王监国）”（至五月）、“崇祯十七年（弘光帝）”（五月–十二月），不出现“弘光元年” |
| `220`                                                                    | 含 建安二十五年(正月–二月)、延康元年(三月–十月)、黄初元年(十月–十二月)                                                                                                               |
| `1127`                                                                   | 含 靖康二年、建炎元年、天会五年、元德九年、正德元年                                                                                                                                  |
| `-104`                                                                   | 含 元封七年(十月–四月)、太初元年(五月–十二月)，各一条（lead 决定 7：元封七年属实，按月分段）                                                                                         |
| `-221`                                                                   | primary = 秦王政二十六年（注“是岁称始皇帝”）；`yLabel` = 前221年；干支 庚辰；不出现周                                                                                                |
| `-220`                                                                   | 含“始皇帝二十七年”                                                                                                                                                                   |
| `-841`                                                                   | primary = 共和元年；approx = false；干支 庚申                                                                                                                                        |
| `-842`                                                                   | approx = true（周厉王三十六年，约）                                                                                                                                                  |
| `-722`                                                                   | 周平王四十九年；`includeFeudal` 时含 鲁隐公元年                                                                                                                                      |
| `-140`                                                                   | 汉 建元元年，retroactive = true                                                                                                                                                      |
| `-104`/`-103`                                                            | 太初元年/二年，retroactive = false                                                                                                                                                   |
| `1911`                                                                   | entries[0].label = 宣统三年；ruler 显示“宣统帝”                                                                                                                                      |
| `parseTraditional('建元元年')`                                           | 多解，至少含 -140（西汉）、315、343、365、479 年对应项（以历史纪年计）                                                                                                               |
| `parseYearInput('万历十年')` / `('贞观三年')` / `('前221')` / `('-221')` | 1582 / 629 / -221 / -221                                                                                                                                                             |
| `formatYear(-1)`、`formatYear(1)`                                        | “前1年”“1年”相邻，无 0 年                                                                                                                                                            |
| 天文纪年换算                                                             | `toAstro(-221) = -220`，`fromAstro(-0206) = -207`                                                                                                                                    |

## 6. 水系、湖泊、海岸线、运河水利（详见 research/B §1–2）

```ts
interface WaterPhase extends EntityBase {
  type: 'water'; kind: 'river'|'lake'|'coast'; systemId: string /* 'yellow-river' */; phase: string;
  vf: Year; vt: Year; method: 'waypoints'|'traced-from-raster'|'modern-proxy';
  waypoints: { name: string; lng: number; lat: number; confidence: Confidence; source?: SourceRef }[];   // 供审校
  geomRef: { pkg: 'core'|'osm'; fid: number };
}
interface Work extends EntityBase {   // 运河、渠、堰、海塘、栈道、闸坝枢纽
  type: 'work'; kind: 'canal'|'irrigation'|'weir'|'seawall'|'plank-road'|'dike'|'hub';
  builtBy?: string; built?: HistDate; lengthKm?: { min: number; max: number }; laborers?: { min: number; max: number };
  status: { from: Year; to: Year; state: 'open'|'silted'|'seasonal'|'blocked-by-yellow-river'|'abandoned' }[];  // 直接喂给路网
  events: string[];
}
```

**黄河关键帧**：前 602 以前禹河（low）→ 前 602 宿胥口徙（medium，传统说，claims 并列）→ 11 魏郡元城决、69 王景治河（medium–high）→ 1048 商胡北流、1060 二股河东流（medium）→ 1128 杜充决河南流夺泗入淮（多股，medium）→ 1194 阳武决 → 1494/1495 刘大夏筑太行堤断北流、全河夺淮 → 1495–1855 明清故道（high，今“废黄河”）→ 1855 铜瓦厢北徙夺大清河（high）。**淮河**：1128–1855 失独立入海口；**1851 三河口决、淮河入江**（关键帧，常被忽略）。
**湖泊**：云梦泽（前 300/200/600/1100，low–medium，claims：谭其骧说）、彭蠡→鄱阳（前 100/600/1100/1600）、洞庭（200/1000/1600/1825/1900；1860/1870/1873 四口分流后萎缩）、太湖水系（1000/1400/1600，“黄浦夺淞”）、巨野泽→梁山泊（前 300/1000/1120/1300）、南四湖（1500/1600/1800）、洪泽湖（1500/1580/1680 泗州城沉没/1855）。
**海岸线**：长江三角洲（前 200/700/1100/1600/1900；冈身、崇明出水）、苏北（1000 范公堤/1128/1500/1700/1855/1900）、渤海湾（前 600/0/1100/1900，贝壳堤代理）、黄河三角洲（1855/1900，Zenodo 岸线校准终端）、珠江三角洲（1000/1400/1700/1900）。
**运河年表**：邗沟 前 486、菏水 前 482、鸿沟 前 360/前 339、都江堰 约前 256–251、郑国渠 前 246（白渠 前 95，渠首历代上移）、灵渠 前 219–约前 214（825、868 修治）、漕渠 前 129、曹魏白沟/平虏渠/泉州渠 204–206、破岗渎 245、山阳渎 587、通济渠 605、永济渠 608、江南河 610、北宋汴河四河 960–1127、胶莱运河 1280–1282（约 1291 废）、济州河 1283、会通河 1289（1391 淤、1411 宋礼重开、南旺分水）、通惠河 1293、清江浦 1415（同年罢海运）、泇河 1604、中河 1686–1688、清口枢纽、1826 试行海运、1855 张秋截断、1901 漕粮改折、1904/1905 裁漕督（年份待核）。
**工作量**：黄河 7 帧 × ~40 航点 + 淮河 3 帧 + 7 湖泊 × 4–5 帧 + 5 岸段 × 5 帧 ≈ 2–3 人周（另加审校）。渲染：high 实线、medium 长虚线、low 点线、schematic 半透明宽带；点击显示航点与依据。

## 7. 长城、关隘、军事（详见 research/B §3、§4、§6）

```ts
interface WallSegment extends EntityBase {
  type: 'wall'; builder: string; builtFrom: Year; builtTo?: Year; period: 'warring-states'|'qin'|'han'|'northern-dynasties'|'sui'|'jin-jiehao'|'ming'|string;
  context?: string[];   // 对峙政权（中性表述）
  lengthKm?: number; remains?: 'well-preserved'|'partial'|'ruins'|'traces'|'none'|'unknown';
  structure?: 'rammed-earth'|'stone'|'brick'|'trench'|'mountain-barrier'|'river-barrier'|'beacon-line';
  dynastyGuess?: { regime: string; method: 'gwa-buffer-2km'; reviewed: boolean };
  geomRef: { pkg: 'osm'|'core'; fid: number };   // 同一 period + 同一区域只能有一个 pkg（§1.2 第 5′ 条）
}
interface WallStructure extends EntityBase { type: 'wall-structure'; typeCode: string /* 2012 调查编码，如 352101 敌台、352102 马面、353201 烽火台 */; segmentId?: string }
interface Pass extends EntityBase {
  type: 'pass'; kind: 'pass'|'xing'|'ford'|'fort'|'corridor';
  versions: { from: Year; to: Year; lng: number; lat: number; note?: string }[];   // 函谷（秦关灵宝/汉关新安，前 114 东移）、阳平（汉勉县/明清宁强）、玉门（汉小方盘城/唐瓜州）必须拆分
  cameraPreset: { center: [number,number]; zoom: number; pitch: number; bearing: number };
  profileLine: [number, number][];
  annotations: { at: number /* 剖面位置 0–1 */; text: string }[];
  whyHere: { kind: 'height-diff'|'corridor-width'|'only-route'|'river-crossing'; at: [number,number]; label: string }[];
  battles: string[];
}
interface MilUnit extends EntityBase { type: 'mil'; kind: 'zhen'|'lu'|'wei'|'suo'|'bao'|'fanzhen'|'duhufu'|'garrison'|'tuntian'|'horse-pasture'; troops?: { y: Year; lo: number; hi: number; source: SourceRef }[] }
interface Campaign extends EntityBase {
  type: 'event'; kind: 'battle'|'campaign'|'siege'; date: HistDate | [HistDate, HistDate];
  sides: { regime: string; commander?: string; strength?: { lo: number; hi: number; source: SourceRef } }[];
  steps: { t: HistDate; side: number; action: string; from?: string; to?: string; routeRef?: string[]; geom?: GeoJSON.Geometry; confidence: Confidence; source: SourceRef }[];
  logistics?: { supplyLine?: GeoJSON.LineString; note: string };   // 补给线/漕运依赖为一等公民
  outcome?: string;
}
```

- **关隘首批**（坐标已由 Wikidata 取初值，**全部人工核对**）：山海关、九门口、居庸关、八达岭、紫荆关、倒马关（无坐标）、雁门关、宁武关（无）、偏关（无）、娘子关、井陉（无）、黄崖关、喜峰口、古北口（无）、函谷关（拆两版）、潼关、武关、萧关（同名异地）、大散关、阳平关（拆两版）、剑门关、葭萌关（无）、虎牢关、嘉峪关（勿混嘉峪关市）、玉门关（拆两版）、阳关、铁门关、昆仑关（Wikidata 错配，手工约 108.62,23.13）、镇南关、仙霞关、武胜关、梅关/大庾岭（Wikidata 坐标错为西安）、天井关（无）。太行八陉、蜀道（陈仓/褒斜/傥骆/子午/金牛/米仓/荔枝/祁山道）为**线状通道**，手工线要素。自动规则：坐标落在错误省份即告警。
- **实测剖面**（AWS terrarium z12；**因 DEM 最高用 z10，M4 开工前须用 z10 重测并替换本参照**，重测前验收容差 ±15%）：潼关 北→南 黄河滩 ~370 m → 塬面 ~550 m → 秦岭 1,150 m+；居庸关 西→东 关沟谷底 ~270 m、两侧 600–680 m；剑门关 北→南 山脊 ~1,090 m 断崖、南侧 ~630 m。作为 M4 验收参照。
- **明九边**：辽东、蓟州、宣府、大同、山西、延绥、宁夏、固原、甘肃 + 昌平、真保（九边十一镇）；层级 镇城 → 路城 → 卫/所城 → 堡 → 关/口 → 敌台/墩台/烽火台；墙体分 人工墙体/山险墙/山险/河险/壕堑；官方：明长城 8,851.8 km（2009），历代合计 21,196.18 km（2012）。
- **战役**：Wikidata ~150 条 + 手工补 30 条关键战役（萨尔浒、宁远、郾城、高平、香积寺、澶渊、好水川、三川口、马陵、崖山、鄱阳湖、靖难、松锦…）；首批 11 个带步骤的战役：长平、巨鹿、垓下、赤壁、淝水、安史之乱、靖康、襄阳、土木堡、萨尔浒、山海关/一片石。
- **其他**：唐方镇表（约 50 镇，据《新唐书·方镇表》手工）、汉河西/居延屯田与烽燧（greatwallarchive 汉代点 88）、曹魏屯田、明卫所屯田、唐陇右牧监/宋群牧司/明苑马寺/清牧厂点、视域栅格（30 关城离线 `gdal_viewshed`，每个 50–150 KB）。

## 8. 路网与路线规划（详见 research/B §7）

```ts
interface RouteNode { id: string; name: string; wikidata?: string;
  versions: { from: Year; to: Year; lng: number; lat: number; kind: 'city'|'station'|'pass'|'port'|'ferry'|'lock'|'granary'; polity?: string }[]; dwellH?: number }
interface RouteEdge {
  id: string; a: string; b: string;
  mode: 'road'|'post'|'river-down'|'river-up'|'canal'|'sea'|'portage'|'ferry'|'mountain-trail'|'offroad';
  valid: [Year, Year][];            // 多段有效期，如会通河 [[1289,1391],[1411,1855]]
  lengthKm: number; climbM?: number; geomRef?: string;
  season?: { closedMonths?: number[]; slowMonths?: Record<number, number> };   // 会通河/通惠河 11–2 月冰封；黄河 7–9 月汛期；海路按季风方向
  cost?: { grainPerTKm?: number; toll?: number };
  confidence: Confidence; sources: SourceRef[];
}
// 速度表：分朝代“程限”+出处，单位为当时里/日，经 UnitConv（里制年表 li_to_km）换算；结果一律标“模型估计（平均旅行者）”
type SpeedRule = { era: [Year, Year]; mode: string; traveler: 'official'|'courier'|'merchant'|'grain-barge'|'army'; load?: 'heavy'|'empty'; li: [number, number]; source: SourceRef };
```

- **速度来源**：唐《唐六典》卷三：马日 70 里、步及驴 50 里、车 30 里；重舟溯河 30/江 40/余水 45 里，空舟溯河 40/江 50/余水 60，顺流 河 150/江 100/余水 70（唐里约 0.53–0.56 km，待核）；军队“三十里为一舍”，急行 50–100 里；驿递紧急“日驰三百/五百里”、宋金字牌急脚递日行五百里、清“六百里加急”（courier 单列）；山地用 Tobler `v = 6·exp(−3.5·|tanθ+0.05|)` km/h 以 `climbM/lengthKm` 修正。宋、元、明、清一般旅行程限须补出处，**无出处不得上线**。
- **宋代速度表**（MVP 路由依赖）：出处**未定**（TR-171 / TASKS 4.0 已检索）。候选：《庆元条法事类》中的程限条文（`wikisource-books.yaml` `noText: true`，只能注卷页，不作引文；条文内容未核实）、《宋刑统》所引唐令（同样 noText）、《宋会要辑稿》方域、职官门中的递铺与纲运日程（本库 `data-raw/wikisource/` 尚未冻结该书）。**不得**用《唐六典》等非宋程限充数。TR-171 在已冻结公版正文中未核到可上线的一般里/日规则，故 `data-src/routes/speed-song.yaml` 现为 `rules: []`；路由验收只断言路径与过境点，不断言天数；界面天数显示“暂无可靠程限数据”（见 `docs/OPEN_ISSUES.md`、`src/routes/speed.ts`）。
- **骨干网**：明代驿路驿站（1,000 点 / 1,043 段）直接导入；运河与水路按 §6 `status` 生成边；唐（严耕望考证，仅引用后手工）、宋、清手工补；丝路 OWTRAD（NC）；海路约 40 港口节点 + 季风季节边；茶马古道（CC0）。
- **越野兜底**：离线把 DEM 重采样到 1 km，Tobler + 水体/沼泽惩罚 + 按年湖泊掩膜生成成本面，为每个无网节点连到最近 3 个网节点生成 `offroad` 边（`confidence: low`）；**在线不做栅格寻路**。
- **规模**：每个时间切片 < 5,000 边，Worker 内 Dijkstra < 10 ms；A* 启发式 = 大圆距离 / 最大速度；`comlink` 包装；边表按世纪分片。多目标权重（时间/成本/风险）用滑块。支持“移除节点”（ORBIS Remove）：如封锁剑门关。

**过境规则**（`data-src/routes/border-rules.yaml`）：`{ id, regimes: [A, B], valid: [Year, Year], crossings: nodeId[], modes?, source }`。启用时，`route.worker` 在边两端所属政权（按 `CountyYearSegment.regimeId`）不同且不在 `crossings` 时把该边代价设为 ∞；结果分段表标出过界点与依据。MVP 只录宋辽（澶渊之盟后，雄州白沟驿一线，⚠️ 入库前核对）与宋金（1142–1234，盱眙—泗州，据范成大《揽辔录》等使金行记）两条，均须有出处。

## 9. 经济（详见 research/C）

### 9.1 通用观测外壳（所有序列、点值共用）

```ts
interface Observation {
  dataset: string; entity?: { type: string; id: string };
  time: { y: Year; precision: 'year'|'decade'|'reign'|'range'; range?: [Year, Year] };
  value: { raw: number; unit: string; kind?: 'shipped'|'arrived'|'quota'|'registered'|'estimate' };
  valueMetric?: { lo: number; hi: number; unit: string; method: string };   // 经 UnitConv 换算，区间
  definition?: 'hu'|'kou'|'ding'|'nankou'|'zhuhu'|'kehu'|'registered'|'scholar-estimate';
  coverage?: string;                 // 统计覆盖疆域说明
  source: SourceRef & { kind: 'primary'|'secondary-compilation'|'estimate' };
  confidence: Confidence; redistributable: boolean;
}
```

时间游标规则：年度序列取当年值，缺年显示最近值并标“数据年份”；断面数据（户口）**不插值**；十年/朝代平均在区间内高亮。

### 9.2 漕运

- 分朝代线路与节点（秦汉关东—三门峡—渭/漕渠—太仓；隋通济/山阳渎/江南河/永济渠 + 含嘉/洛口/回洛/黎阳仓；唐裴耀卿、韦坚、**刘晏分段转运四段四仓**；北宋四河 + 转般仓；南宋总领所；元海运三航线 + 河运；明四水次仓、淮安漕督；清分省正兑/改兑与 1826 海运、1855 断航）。
- **已核对数据点**（✅）：汉初“岁不过数十万石”、元封“六百万石”、宣帝“四百万斛”；唐开元 734–737 三年 700 万、天宝二年 400 万、刘晏岁 110 万；北宋太平兴国初 400 万、981 年分河 550 万（汴河米 300 万＋菽 100 万…）、995 汴河 580 万、1007 定额 600 万、大中祥符初 700 万；**元海运 1283–1329 逐年 47 点（起运/实到，可算损耗率）**；明宣德分仓、正统初 450 万、成化八年定 400 万（南粮 3,244,400 / 北粮 755,600）、万历三十年仅 138 万余；清顺治二年额 400 万分省。⚠️ 待核：宣德最高 674 万、洛口仓窖数、1904/1905 裁漕督年份。
- **流向图规格**：宽度 ∝ √(公吨)（避免大值压扁小值），图例同时给原始石数与公吨；颜色按方式；虚线 = 线形示意；粒子速度 ∝ 史载行程天数倒数、密度 ∝ 运量；元海运在途画“漏失粒子”；刘晏四段在节点仓“换装”动画；联动图：京师供粮序列、元海运起运/实到/损耗率、清分省正兑堆叠条。

### 9.3 人口/户口

- 正史断面：汉元始二年（103 郡国，✅已解析：郡国合计户 12,358,250、口 57,671,372；志末总数 12,233,062 / 59,594,978，两者都显示）、续汉志永和五年、晋太康（只有户）、隋大业五年（只有户）、唐贞观/天宝（新唐书天宝最适合首张盛唐图）、元丰九域志（主/客户；维基文库标题为《元豐九域志 (金陵書局刊本)》与《元豐九域志 (四庫全書本)》，按书名直接查不到）、宋史崇宁（口数偏低，男口说 claims）、元至元（全国户 11,633,281 / 口 53,654,337）、明洪武/弘治/万历、清嘉庆 1820。
- 开放面板：明清府级（268 府 × 544 年，CC0：1393 约 7,220 万、1600 约 1.87 亿、1820 约 3.74 亿、1880 约 3.49 亿；属性与 CHGIS 派生几何均可用于个人本地构建（ADR 0006））；Maddison 全国（1 年 5,960 万 … 1913 年 4.37 亿）；HYDE 网格（模型估计）。
- 可视化：二级政区分级设色 + 比例符号（圆面积 ∝ 口）；“户均口数”作为数据质量指标（< 2 提示漏报）；南北份额堆叠图（秦岭—淮河：2 → 742 → 1080 → 1290 → 1393 → 1820）；登记口数 vs 估计人口双线。
- 解析管线：维基文库 `action=raw` → 正则 → 汉字数字转换（注意“千二百”省略“一”）→ 匹配 TGAZ 地名 → 关联单元；礼貌限速与缓存。

### 9.4 财政与贸易

- 财政：唐天宝岁入结构、天宝八载仓储（含嘉仓 5,833,400 石等，《通典》卷 12）、大历末盐利“居半”；清顺治九年至宣统末各项（地丁、盐课、关税、洋关税 490 万 → 3,617 万；岁入 4,359/4,013/3,714 万两）、赔款（马关 + 赎辽 2.3 亿两；辛丑 4.5 亿两）→ **财政桑基图**（清 8 帧：1652/1682/1766/1791/1812/1842/1881/1908）。宋明岁入只引用二手数字并注明。
- 盐：唐刘晏十监、十三巡院（点图层 ✅）；宋解池/淮浙/川井、钞盐、入中；明开中法（与九边粮草挂钩）；清盐区（按《清史稿·盐法》给府打标签拼盐区面 ⚠️名单待核）。
- 铁官/盐官/工官：从《汉书·地理志》卷 28 直接解析点位（P0，低成本）；唐宋铸钱监、滇铜京运流向线。
- 市舶司/港口（唐广州 → 宋广州 971/杭州/明州/泉州 1087/板桥 1088 → 元七司 → 明宁波/泉州→福州/广州、1523 罢宁波、1567 月港 → 清 1684–85 四海关、1757 一口通商、1842 五口、宣统三年 47 关）；丝路（OWTRAD + UNESCO 33 遗产点；**线宽表示史料提及活跃度，不表示贸易量**）；茶马司与茶马古道（战马供应 ↔ 骑兵）；榷场/互市（宋辽雄州等、宋夏、宋金、明蒙大同宣府马市 1551/1571、明女真抚顺开原；开闭时间轴与战争图层联动）；商帮会馆、江南市镇（无开放数据，P2）；作物（占城稻 1012 ⚠️、美洲作物传播 ⚠️）。
- **经济重心南移仪表板**：人口份额、漕粮来源份额、税收份额（部分）、进士份额（CBDB 单机版 / 明代举人 NC）。

### 9.5 物价、货币与“折合今天多少钱”

**方法**（区间 + 方法徽章，绝不输出单一精确数）：

1. 🍚 **米价法**：货币 → 同期同地米量（容量）→ 当代量器换升 → × 容重 0.75–0.85 kg/L → × 今米价。
2. 🛠 **工资法**：货币 ÷ 同期非熟练工日工资 = 劳动日 → × 今日工资。通常比米价法高 5–15 倍——这是要教给学习者的重点。
3. 🥈 **白银法**（仅参照）：克银 × 今银价（⚠️随行情）。
4. 📈 **GDP 份额法**（可选）：价格 ÷ 当时人均 GDP（Maddison/BGL，2011 国际元 PPP，稀疏点，不插值）× 今人均 GDP。
5. 按“这笔钱是什么”给默认方法：商品→米价、工资/财富→工资、工程/财政→GDP 份额；人民币→美元只做名义换算。
6. 区间下限 = 低容重 × 低米价，上限 = 高容重 × 高米价；并列不同古代来源（彭信威 vs Allen）；任一环节缺 → 该方法 null，全缺 → “无可靠数据”。

**现代锚点**（`data-src/econ/modern-anchors.yaml`，带日期与来源，定期更新）：粳米零售 5.85 元/kg（2026-09，二手来源 ⚠️）→ 计算区间 5.0–6.5 元/kg；非熟练工日工资 175–231 元（国家统计局《2025 年农民工监测调查报告》月均 5,075 元 ÷ 25 日）；人均 GDP 99,665 元（2025）；汇率约 6.68 元/美元（2026-10-22）。

**度量衡表 `UnitConv`**（考古实测常用值，引用丘光明、吴承洛，⚠️入库前逐条核对）：战国—西汉 尺 23.1 cm、升约 200 ml、斤约 250 g、亩 240 方步 ≈ 461 m²；东汉 23.5 cm；魏晋 24.2 cm；北朝后期—隋大尺 29.6–30 cm、大升约 600 ml、大斤约 660 g；唐大尺 29.5–30.6 cm（小尺 24.6）、大升 594–600 ml（斗 = 5.94 L）、斤 661–680 g、亩 ≈ 522 m²；宋尺 31.2 cm、升约 670 ml、两 37.68 g、亩 ≈ 566 m²；元（争议，⚠️）；明营造尺 32 cm、石 100–107.3 L、两 36.9–37.3 g；清石 103.5 L、库平两 37.3 g（漕平 36.65、关平 37.8）；1929 市制。**陷阱**：秦汉“石”兼容量（10 斗）与重量（120 斤 ≈ 30 kg）；唐大小制并行；稻/粟/米折算（《通典》“稻三石折纳糙米一石四斗”“稻谷一斗五升当粟一斗”）。

```ts
interface UnitConv { quantity: 'length'|'capacity'|'weight'|'area'; unit: string; era: [Year, Year]; system?: 'big'|'small'|'kuping'|'caoping'|'guanping'; si: { lo: number; hi: number; unit: string }; source: SourceRef }
interface PricePoint extends Observation { good: 'rice'|'millet'|'wheat'|'silk'|'salt'|'cloth'|string; perUnit: string; currency: '文'|'贯'|'两银'|'钞'|'绢匹'|'克银' ; region?: string }
interface ExchangeRate { y: Year; region?: string; from: string; to: string; lo: number; hi: number; source: SourceRef }   // 如马德斌 1807 年 979 文/两 → 1822 年 1,203
interface Currency { id: string; name: string; era: [Year, Year]; regionGeomRef?: string; weightG?: { lo: number; hi: number }; note?: string }  // 贝、布币/刀币/蚁鼻钱/圜钱区、半两、五铢、开元通宝、交子/会子/交钞、中统/至元钞、宝钞、银两、制钱、银元/铜元
```

**五个算例（作为 `price.test.ts` 的期望区间，±5%）**：① 唐开元 725 斗米 13 文：1 斗 ≈ 4.5–5.0 kg → **1 文 ≈ 1.7–2.5 元（米价）/ 11–15 元（工资，据庸“日为绢三尺”）**；② 北宋熙宁米价 0.551 克银/升：**1 两银 ≈ 260–380 元**，工资法“数据不足”；③ 明万历 0.638 两/石：**1 两 ≈ 590–930 元**（米价），工资法 ⚠️ 低置信；④ 清 1760：北京（Allen）1 两 ≈ 140–180 元、江南（彭）230–340 元 → 合并 **140–340 元**；工资法 **2,000–2,700 元**；⑤ 1900：米价 **66–230 元**，工资法 **930–1,370 元**。

## 10. 环境与冲击（详见 research/C §5）

- 温度：Ge 2013（十年，PLS/PC 两套 + 误差带，相对 1851–1950）为主曲线；竺可桢 1972 细虚线作历史参照。
- REACHES（1368–1911，148,133 条：水 42,628、旱 24,310、饥 22,015、虫 10,492、疫 5,581）→ 按年灾害点图层；1368 年前写明“无系统数据”。
- 旱涝等级 1470–1911（约 70 站，CC BY 4.0）站点色块；疫病 4,681 条（县×年）；明清府级面板疫病/旱/涝/冲突。
- Bai & Kung（前 220–1839，十年）：游牧进攻/中原出击次数、旱灾比例、黄河决口比例 → **“冲击—应对”面板**（温度带 / 进攻柱 / 旱灾与决口 / 朝代条带），框选时段给出冷暖期均值并提示样本量与“相关≠因果”；明清疫病→次年冲突滞后小多图（复现 ISQ）；“王朝崩溃复盘卡”（明末 1627–1644：小冰期最冷段 + 1630 年代大旱 + 1641 大疫 + 万历三十年漕运 138 万石 + 崇祯米价 1.159 两/石 + 三饷）。
- 400 mm 等降水线与农牧交错带画成**不确定带**（示意），黄河决溢逐年序列与蝗灾（Tian 2011）待许可。

## 11. 地名搜索（详见 research/A §3.7）

- 索引：TGAZ 拼写 245,042 条（繁/简/拼音/异体/满蒙藏维）+ CBDB `c_name_chn/c_alt_names` + 现代县中文名；繁简与异体折叠（钱/錢 折叠；唐/塘 不折叠）。
- 结果按 `LineageCluster` 分组为卡片：“临安府 · 南宋行在 · 今浙江杭州（1129–1277）” vs “临安府 · 云南 · 今建水（1382–1911）”；搜“金陵/秣陵/建业/建康/江宁/应天/集庆”都落到“南京”组，组内显示名称时间带；搜“余杭”同时提示今余杭区与历代余杭县/余杭郡。
- 排序：精确名 > 前缀；当前 t 落在区间内优先；CBDB `BIOG_ADDR_DATA` 人物关联数作知名度权重；层级高者优先。

## 12. 构建流水线、体量与校验

```
scripts/
  fetch/      tgaz-dump.ts（Dataverse H3OB28 → SQLite，锁 sha256）、tgaz-api.ts（六城等关键记录增量刷新，≤2 req/s）
              cbdb.ts（锁定 ≤ 单机版的历史快照 + sha256，导出 ADDR_*、NIAN_HAO、DYNASTIES）
              ddbc-time.ts（GitHub DILA-edu/Authority-Databases → SQLite → 月表）
              osm.ts（Geofabrik china-latest.osm.pbf + osmium tags-filter：长城、运河、水体；**不抽 admin_level**；记录抽取日期）
              geoboundaries.ts（CHN ADM2 PDDL）、modood.ts、naturalearth.ts（10m 海岸/湖泊/河流 + 5.1.1 CHN POV 国家与断续线）、wikidata.ts（SPARQL：年号 QID、遗址/关隘/战役初值）
              dataverse.ts（明驿路、茶马、明卫、明清府级面板属性、Bai–Kung、乡试举人、书院）
              econ.ts（Maddison、GPIH、IISH 重试）、env.ts（REACHES、Ge 2013、Zenodo 疫病/旱涝）
              wikisource.ts（正史食货志/地理志/河渠志、通典、唐六典、《元豐九域志 (金陵書局刊本)》、《攬轡錄》、《南詔野史》、《十國春秋》原文 → 引文校验库 + 户口解析；每页锁定 revision id 写入 MANIFEST；去 HTML 后去掉翻页导航箭头再计 sha256；限速缓存）
  build/      basemap.ts（§1.3）、units.ts → clusters.ts → assign.ts（§3.3）→ blocks.ts（dissolve）→ regimes.ts（疆域 piece）
              eras.ts（+ overrides、pre-qin）、water.ts、works.ts、walls.ts、passes.ts、campaigns.ts、graph.ts、offroad.py
              econ.ts、env.ts、search-index.ts、stories.ts、entities.ts（分片）、tiles.sh（tippecanoe → pmtiles）
  validate/   lineage.ts、refs.ts、eras.ts、territory.ts、colors.ts、licenses.ts、quotes.ts、numbers.ts、style-lint.ts、review.ts、
              coverage.ts（现代县×年置信度热力图 + 六城黄金测试）、passes.ts（坐标省份告警）、
              basemap.ts（标准画法点位断言）、regimes.ts、size.ts（Pages 体积门禁）、ai-label.ts（`aiGenerated` 与 review 覆盖）
```

**体量估算**

| 产物                                 | 量级                                                          | 估计（gzip）                                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 历史政区面 + 积木（PMTiles，版本化） | 县约 2–3 万面版本                                             | 40–90 MB                                                                                                                                                                |
| 沿革分片 `lineage/<placeId>.json`    | 2,391 文件（ADM2 单元），每个 2–6 KB                          | 合计 8–15 MB（点击时懒加载）                                                                                                                                            |
| 搜索索引                             | 25k 单元 + 60k 拼写                                           | 2–3 MB（拆分）                                                                                                                                                          |
| 纪年                                 | era 1.1k、era_year 9k；月表 5.6 万                            | 0.3 MB；月表 1.5 MB（懒加载）                                                                                                                                           |
| 线要素（河渠墙路岸）                 | 数万段                                                        | 10–30 MB                                                                                                                                                                |
| 路网                                 | 每切片 < 5,000 边                                             | 1–3 MB                                                                                                                                                                  |
| DEM 同源兜底（Pages）                | 全境（73–135°E、3–54°N）z0–7 + MVP 关隘/走廊 15 km 缓冲 z8–10 | 估计各 60–120 MB（按调研 B 中国本部 z0–8 约 100 MB 外推，**未实测**）；`size.ts` 单文件 100 MB 上限 → 超限时按经度拆成多个文件或全境降到 z0–6；**不自建 R2 镜像**（D1） |

## 13. 待办许可函与开放问题

| #   | 对象                                                                        | 事项                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 状态                                                                                               |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| L1  | CHGIS（chgis@fas.harvard.edu，抄送复旦史地所）                              | 申请在非商业教育网站发布“按现代县聚合的派生沿革 JSON + 简化面”；说明 V4 EULA 对大陆用户需复旦许可                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 已关闭：个人本地使用，无需再发函（ADR 0006）                                                       |
| L2  | CBDB                                                                        | 确认单机版快照版本号与公开网站使用范围                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 待确认                                                                                             |
| L3  | Dataverse 明驿路（SB8ZTM）、茶马古道                                        | 页标 CC0；入库前检查包内是否附 CHGIS EULA（D 笔记曾疑）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 待核                                                                                               |
| L4  | 明卫（5RUXK8）                                                              | CC0 vs “Academic Use Only (GPL)” 冲突                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 待去函（Szonyi/Wong/Berman）                                                                       |
| L5  | GPIH（Lindert）/ IISH（van Zanden）                                         | 原表再分发许可；IISH 连接超时需重试。GPIH 以 `CITATION-ONLY` 进 econ-nc；个人本地不再因未关闭 clearance 阻断 release（ADR 0006）                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 待去函                                                                                             |
| L6  | 清代粮价资料库（中研院近史所）                                              | 仅发布派生指标的许可                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 待去函                                                                                             |
| L7  | Skinner/ChinaW、Hartwell、Dincecco & Wang、Tian 2011 蝗灾、Chen & Kung 玉米 | 许可                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 待去函/待查                                                                                        |
| L8  | greatwallarchive                                                            | 上游（2012 官方调查）许可链                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 署名并注明来源链                                                                                   |
| L9  | 标准地图样图（自然资源部 bzdt）                                             | 逐段核对国界/未定国界线型与断续线位置；原「仅对照，不使用其图片或矢量」限制已失效（见表后说明），可按图配准读取坐标，图片与矢量不入库                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 第 10 段已对照签核（2026-10-24，docs/review/basemap.md）；线型已逐段核对（2026-10-24，§bm4，BM-4） |
| L10 | geoBoundaries CHN ADM2 上游                                                 | 2026-10-22 核查：geoBoundaries 标 PDDL 1.0，但数据实为国家基础地理信息 1:400 万县界，经无 LICENSE 的个人仓库 justinelliotmeyers/-1_400- 转发，PDDL 依据是一篇 2014 年针对其他数据的博客，原权利人从未声明。**所有者 2026-10-22 决定接受此风险照用。** 锁定 commit `9469f09592ced973a3448cf66b6100b741b64c0d`（2023-12-13，非 v6.0.0）；存档 API 元数据 JSON、metaData.txt、CITATION 与博客快照；许可按 PDDL-1.0 处理；署名为单行“geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据”（负责人 2026-10-23 决定），README 与地图 attribution 都显示 | 已决（接受风险）                                                                                   |
| L11 | DDBC 许可版本                                                               | GitHub `COPYING.rst`/`README.rst`：CC BY-SA 3.0 Unported；官网下载页：CC BY-SA 2.5 TW。我们取 GitHub 副本（适用 3.0 Unported），两者的改编均可以更高版本 BY-SA 发布 → `eras` 以 **CC BY-SA 4.0** 发布；`eras/LICENSE.md` 与 `SOURCES.json` 写 DDBC 署名、原许可 URI、“已修改”说明（3.0 §3(b)、§4(c)）与 GitHub commit sha；`datasets.json` 中 `ddbc-time` 仍标来源许可 `CC-BY-SA-3.0`。解读未经律师确认                                                                                                                                                                               | **已关闭**（2026-10-22）                                                                           |
| O4  | 今政区代码与名称来源                                                        | 代码来自 modood（年份以其版本为准），名称取民政部 2024 年底数据；两者年份不一致之处在 `place-crosswalk.csv` 中逐条记录 `codeSource/nameSource/year`                                                                                                                                                                                                                                                                                                                                                                                                                                   | 已定规则                                                                                           |
| O5  | 现代价格与汇率锚点                                                          | DATA §9.5 的汇率与米价锚点为二手来源，未核实；M5 前替换为国家统计局等一手来源并写日期                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 待核                                                                                               |
| O1  | 合规与托管路线                                                              | 只用境外 GitHub Pages，不送审、不 ICP，标准画法（D1）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 2026-12-05 已恢复公开部署（见 §1 补记）                                                            |
| O2  | 现代县积木                                                                  | ADM2（PDDL）；OSM 行政边界不用（§1.2 第 5 条）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | **已决**                                                                                           |
| O3  | 多许可与 OSM/CBDB                                                           | 接受并存；兼容矩阵 §1.2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | **已决**（D6）                                                                                     |

> O1 补充（2026-12-05）：上表状态已改为恢复公开部署；不送审、不 ICP、标准画法仍有效，详见 §1 补记与 ADR 0006 后续覆盖。

> L9 限制失效（牵头方代表所有者 2026-10-24 决定）：原文「仅对照，不使用其图片或矢量」出于对外发布时的版权/许可顾虑；ADR 0006（`docs/adr/0006-personal-local-use.md`）确定本仓库仅供个人本地使用、不分发，许可不再阻断数据来源，故该限制自 2026-10-24 起失效。仍须：只经自然资源部标准地图服务系统等合法官方渠道取得；记录审图号、下载地址与 sha256；读出的坐标写明 `tracedFrom`；标准地图图片与矢量文件不入库。
