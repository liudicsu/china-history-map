# 舆图千年 · 交互式中国历史地图 —— 设计文档（DESIGN.md）

> 版本：v1.0（2026-10-22）　状态：待实现（实现方：opencode）　仓库：https://github.com/liudicsu/china-history-map
>
> 本文档是实现的**唯一依据**。凡是本文写明的数据格式、文件路径、函数签名、验收条件，实现时须严格遵守；若实现中发现不可行，请在 `docs/CHANGELOG_DESIGN.md` 中记录偏离原因再改。
> 用户界面文字一律使用简体中文；代码标识符、文件名、JSON 字段名一律使用英文。

---

## 目录

1. 项目目标与非目标
2. 参考项目调研（含可复用性与许可）
3. 数据来源与许可策略（**重点**）
4. 总体架构
5. 数据模型与文件布局
6. 数据构建流水线（data pipeline）
7. 古今对应：点击位置 → 历史归属的查询算法
8. UI / UX 设计
9. 交互细节
10. 视觉风格
11. 技术栈
12. 仓库结构
13. 里程碑与验收标准（M1–M4）
14. 测试计划
15. 风险、数据缺口与兜底方案
16. 附录：时间切片清单、政权清单、地名样例

---

## 1. 项目目标与非目标

### 1.1 目标（按优先级）

| # | 目标 | 说明 |
|---|------|------|
| G1 | **交互式中国历史地图** | 在现代地理底图之上叠加历史图层，可缩放、平移、点击。 |
| G2 | **时间轴** | 选择朝代或具体年份（前 260 年 – 1911 年），看到**疆域、政区、山川（如黄河改道）**的变化；可播放动画。 |
| G3 | **分裂时期并存政权全部绘出** | 战国七雄、三国、东晋十六国、南北朝、五代十国、宋辽夏金、南宋金夏大理西辽等，同屏分色显示。 |
| G4 | **地区溯源** | 点击任一地点（或搜索现代地名），用**可视化时间轴/卡片/图表**展示：历代名称、所属政权、所属上级政区（郡/州/道/路/府/省）——而不是大段文字。 |
| G5 | **古今对照** | 历史图层半透明叠加在现代底图上；任何历史要素都能对应到现代省/市/县。 |
| G6 | **对比模式** | 选两个时间点：卷帘拖动对比、左右并排对比、差异（得/失）叠加。 |
| G7 | **组合筛选 + 动画** | 图层、政权类别、地名条件等可组合，组合后仍可随时间播放。 |
| G8 | **美观、可分享** | 舆图/宣纸风格；所有状态可编码进 URL，可分享。 |
| G9 | **纯静态部署** | GitHub Pages 托管，无后端，无需任何 API Key。 |

### 1.2 非目标（本期不做）

- 不做学术级精确边界（明确标注“示意/近似”与置信度）。
- 不做用户账号、评论、在线编辑（仅提供**本地开发用**的数据编辑器）。
- 不做 1912 年以后的政区变迁（现代底图即为“终点”；民国/当代变迁可作为未来扩展）。
- 不做多语言（界面仅简体中文；数据保留繁体/拼音字段备用）。
- 不做 3D 地形（可在 M4 以后作为可选增强）。

### 1.3 目标用户与典型任务

- 中学生/历史爱好者：“五代十国到底有哪些国家、各在哪？”→ 拖到 955 年，看图例与色块。
- 读书/读诗的人：“苏轼贬黄州，黄州是今天哪里？宋代属于哪一路？”→ 搜索“黄州”，看溯源卡。
- 旅行者：“我在杭州，这里历史上叫什么？”→ 点击/定位杭州，看名称时间轴。
- 教师：“对比唐开元与北宋疆域”→ 对比模式 741 vs 1111，卷帘拖动。

---

## 2. 参考项目调研

> 调研时间：2026-10-22。★ 为 GitHub star 数（调研当日）。“可复用”一栏区分 **数据** 与 **思路/UX**——数据能否进入本公开仓库取决于许可，见第 3 节。

### 2.1 总表

| 名称 | 类型 | 做得好的地方 | 我们借鉴什么 | 数据能否打包进本仓库 | URL |
|------|------|--------------|--------------|----------------------|-----|
| **CHGIS 中国历史地理信息系统**（哈佛 + 复旦） | 学术 GIS 数据集 | 前 222–1911 年县/府级治所点与政区面，带起止年份、隶属关系；1820/1911 全国面数据 | 地名的时间区间 + 隶属链模型；feature type 分类（郡/州/府/县…） | **V6 下载数据：否**（EULA：仅限学术研究，禁止商用、转售、**再分发**） | https://chgis.fas.harvard.edu/data/chgis/v6/ ；Dataverse：https://dataverse.harvard.edu/dataverse/chgis_v6 |
| **TGAZ 时空地名 API**（CHGIS 的地名库接口） | REST API | 按名称/年份/类型/上级查询；规范记录含坐标、起止年、上级（part of）、下级单位、今地（present_location）；返回 JSON；**CORS 允许 `*`** | 地名历史卡片的主数据源；用“政权根节点 → 下级单位”爬取各时期治所点 | **API 返回数据声明 `"license": "CC BY-NC 4.0"`** → 可在署名、非商业前提下缓存/打包派生数据（需单独标注许可，见 3.3） | https://chgis.hudci.org/tgaz/ （例：https://chgis.hudci.org/tgaz/placename/json/hvd_32334 ） |
| 谭其骧主编《中国历史地图集》（8 册） | 纸质地图集（中国地图出版社，1982–1987） | 权威、全面：历代疆域、一二级政区、县以上地名 | 时间切片的选取（各册标准年代，如西汉元始二年、唐开元二十九年、北宋政和元年、清嘉庆二十五年） | **否**（受著作权保护；不得描摹、不得使用扫描图） | — |
| CCTS 中华文明之时空基础架构（台湾中研院） | WebGIS 平台 + WMTS | 以谭图为本数字化的历代政区、20 个历代黄河河道图层 | 黄河河道分期思路 | 否（学术授权，需账号） | https://ccts.sinica.edu.tw ；https://gis.rchss.sinica.edu.tw/ccts/ |
| 左图右史 中国历史地图 | 谭图扫描配准 WebGIS | 古今叠加浏览 | 半透明叠加交互 | 否（扫描图来源于谭图） | https://history-map.osgeo.cn/ |
| CCAMC 中国历史地图集 | 按朝代浏览的谭图网页 | 朝代入口导航清晰 | 朝代快速入口 | 否 | http://ccamc.org/chinese_historical_map/ |
| imbian/chinese_historical_map（39★）、jin-apple467/china-historical-maps | 谭图扫描图仓库/浏览器 | — | — | 否（版权） | https://github.com/imbian/chinese_historical_map |
| cadicex/history_map（227★） | 中国历史地图集 App（安卓/PC/Mac） | 搜索古地名定位 | 古今地名搜索 | 否（无许可证） | https://github.com/cadicex/history_map |
| **DeanChensj/jiangshan-map「江山时序」**（519★，MIT） | 中国历史交互地图（前 403 – 今，18 时期 164 疆域快照） | 并存政权同屏；**“幽灵边界差异”**（上一阶段边界以朱红虚线显示）；**“现代透视镜 X-Ray”**；点击城市弹出**沿革谱系卡**；深链接 `?year=&place=`；键盘 ←/→ 切阶段、空格播放 | 本项目的**首要 UX 参照**：差异虚线、透视镜、溯源卡、URL 深链接、键盘快捷键 | **代码 MIT 可借鉴，数据不复制**：其 README 写明疆域参考谭图、CHGIS、Hartwell、historical-basemaps（GPL-3.0），数据来源混合、权属不清 | https://github.com/DeanChensj/jiangshan-map ；演示 https://deanchen.me/jiangshan-map/ |
| zinging/chinese-history-atlas（25★，MIT） | 帝王/思想/诗词 + 疆域地图 | 纯静态、`data/` 全 JSON、带 schema 与 sources | 数据目录规范、来源字段 | 否（疆域“据谭图手绘简化”） | https://github.com/zinging/chinese-history-atlas |
| BillDin/chinese-history-map（Apache-2.0） | Next.js + TGAZ 实时查询 + OpenFreeMap | `THIRD_PARTY_DATA.md` 把第三方数据许可写得很清楚 | **许可声明的写法**；运行时调用 TGAZ | 仅借鉴思路 | https://github.com/BillDin/chinese-history-map |
| pessimistcamellia/china-history-map | 秦–今 16 朝代，并存政权分色、事件联动 | 事件 ↔ 区划联动 | 事件联动（M4 以后） | 否（直接使用 CHGIS V6，许可有风险） | https://github.com/pessimistcamellia/china-history-map |
| sdmtai.github.io、wang8271/china-history-3d | 疆域变化页 / 3D 地形 | 3D 地形氛围 | 可选地形晕渲 | 否 | https://sdmtai.github.io ；https://github.com/wang8271/china-history-3d |
| **aourednik/historical-basemaps**（851★，**GPL-3.0**） | 全球按年份国界 GeoJSON（53 个年份） | 字段 `NAME / SUBJECTO / BORDERPRECISION`；`index.json` 索引；用 `BORDERPRECISION` 控制边界模糊度 | `borderPrecision`/置信度 → 视觉模糊度 的设计 | 技术上可以（GPL-3.0 数据需保持 GPL），**但不采用**：中国部分粒度过粗且有错误（无三国、无五代十国；500 年标为 “Jin Empire”；1200 年仍有 “Liao”） | https://github.com/aourednik/historical-basemaps |
| **OpenHistoricalMap (OHM)** | 开放历史地图（OSM 体系） | 带 `start_date/end_date` 的边界关系；**CC0** | 时间区间字段约定；周边国家（越南历代、朝鲜、清末）可补充 | **可以（CC0）**，但中国古代覆盖极少（仅零星：西汉、商、西周、部分清代省府） | https://www.openhistoricalmap.org ；中国项目：https://wiki.openstreetmap.org/wiki/OpenHistoricalMap/Projects/China |
| GeaCron | 世界历史地图（前 3000 – 今） | 逐年连续时间轴、按年份即时切换 | 时间轴拖动手感、年份大字显示 | 否（专有，需购买授权） | http://geacron.com ；条款 https://geacron.com/bunny2/terms_use.html |
| Chronas | 世界历史地图（维基数据驱动） | 时间轴 + 侧栏百科 + 多维度着色（政权/文化/宗教） | **“着色维度”切换**的思路（按政权/按政权类别） | 否（主仓库无许可证） | https://chronas.org ；https://github.com/Chronasorg/chronas |
| Running Reality | 逐日历史地图 | 极细粒度时间 | — | 否（数据使用政策限制分发） | https://www.runningreality.org/docs/policy/datausepolicy.jsp |
| Point in History（Hans Hack） | 点击地球任一点，显示该点历年所属国家 | **“点 → 历史归属时间条”**的可视化，正是本项目“地区溯源”的原型 | 溯源面板的**泳道时间条** | 仅借鉴（其数据为 historical-basemaps） | https://hanshack.com/point-in-history/ |
| Histomap（John B. Sparks，1931） | 4000 年世界史“河流图” | 用面积宽度表示政权势力随时间流动 | 时间轴背景的**并存政权流图（streamgraph）** | 仅借鉴概念 | — |

### 2.2 现代底图与地理数据

| 名称 | 内容 | 许可 | 结论 | URL |
|------|------|------|------|-----|
| **Natural Earth** 5.1.x | 国界（含 **China POV 中国视角**版本 `ne_10m_admin_0_countries_chn`）、一级行政区、河流湖泊中心线（含中文名字段）、山脉/地理区域多边形、陆地/海洋 | **公有领域（CC0）** | ✅ 采用：自建底图、国界、河流、山脉、周边国家一级区 | https://www.naturalearthdata.com/downloads/10m-cultural-vectors/ ；POV 说明 https://www.naturalearthdata.com/blog/admin-0-countries-point-of-views/ |
| **geoBoundaries** CHN ADM1 / ADM2 | 中国省级 34 个（含港澳台）；县级 2391 个（拼音名） | ADM1：**Public Domain**；ADM2：**ODC PDDL 1.0**（来源：国家测绘地理信息局 via Revolutionary GIS，2017） | ✅ 采用为“现代单元积木”。注意：ADM1 把广东误名为 “Guangzhou Province”，名称为英文/拼音 → 需自建中文对照表 | https://www.geoboundaries.org ；API：https://www.geoboundaries.org/api/current/gbOpen/CHN/ADM2/ |
| DataV GeoAtlas（阿里云） | 省/市/县 GeoJSON，含 adcode、中文名 | **未明确开放许可**（阿里云服务条款，数据源自高德） | ❌ 不打包进仓库；仅可在开发者本地用于人工核对 | https://datav.aliyun.com/portal/school/atlas/area_selector （接口例 https://geo.datav.aliyun.com/areas_v3/bound/330000_full.json ） |
| 行政区划代码类仓库（modood/Administrative-divisions-of-China 20k★ 等） | 省市县名称与代码 | 仓库**无许可证** | ❌ 不打包；中文名对照表自行整理（行政区划名称本身属事实信息） | https://github.com/modood/Administrative-divisions-of-China |
| **OpenFreeMap** | 免 Key 矢量瓦片与样式（positron / liberty / bright），OSM 数据 | 服务免费、无需注册；样式开源；数据 © OpenStreetMap（ODbL，须保留署名） | ✅ 作为**可选“详细底图”**；默认底图用自建 NE 底图（保证国内可访问、离线可用） | https://openfreemap.org ；样式 https://tiles.openfreemap.org/styles/positron |
| CARTO basemaps | 免 Key 栅格/矢量底图 | 有使用条款与流量限制 | 备选（不默认） | https://basemaps.cartocdn.com/gl/positron-gl-style/style.json |
| AWS Terrain Tiles（Mapzen Terrarium） | 全球 DEM 瓦片，可做晕渲 | 开放数据，需署名（来源多样） | 可选“地形晕渲”图层（M4） | https://registry.opendata.aws/terrain-tiles/ |

### 2.3 黄河等古河道数据

| 名称 | 内容 | 许可 | 结论 | URL |
|------|------|------|------|-----|
| 黄河下游 1:100 万主河道变迁数据库（1855–2005，11 期，河南大学） | 矢量 | 需在国家地球系统科学数据中心申请 | ❌ 不打包；仅作人工核对参考 | https://www.geodata.cn/data/datadetails.html?dataguid=124645990643250&docId=27028 |
| Channels of the Lower Yellow River over Historical Times（Chen Yunzhen，ArcGIS shp） | 历史时期下游河道 | 未标明许可 | ❌ 不打包，仅参考 | https://doi.org/10.13140/rg.2.2.32770.09927 |
| CCTS 历代黄河河道（20 层，前 770 – 1949） | 矢量 | 学术授权 | ❌ | 同上 CCTS |
| CHGIS V6 `v6_1820_coded_rvr_lin` | 1820 河流 | EULA 禁止再分发 | ❌ | 同上 CHGIS |
| **结论** | **自行编写“途经点”数据**（以现代城市/地点坐标为锚点，描述各期河道走向，脚本平滑成折线），全部标注“示意”；现代河道用 Natural Earth（CC0）。 | 自有（CC BY 4.0） | ✅ | — |

### 2.4 前端库

| 库 | 用途 | 许可 |
|----|------|------|
| MapLibre GL JS v5 | 地图渲染 | BSD-3-Clause |
| maplibre-gl-compare（55★，最后提交 2023-01） | 卷帘对比参考实现 | ISC —— **不直接依赖**，自写约 150 行（见 9.4） |
| @turf/*（boolean-point-in-polygon、area、difference、union） | 空间运算 | MIT |
| flatbush | 静态空间索引（点查面） | ISC |
| d3-delaunay | Voronoi（流水线中用于由治所点生成近似政区） | ISC |
| mapshaper（CLI） | 合并（dissolve）、简化、拓扑清理 | MPL-2.0（仅构建期工具） |
| topojson-server / topojson-client | 共享边压缩 | ISC |
| terra-draw | 开发版数据编辑器中的绘制工具 | MIT |
| zustand | 前端状态 | MIT |
| d3-scale / d3-shape | 时间轴、泳道、流图 | ISC |
| framer-motion（可选） | 面板动效 | MIT |

---

## 3. 数据来源与许可策略（重点）

### 3.1 结论速览

| 数据层 | 主来源 | 方式 | 仓库内许可标注 |
|--------|--------|------|----------------|
| 现代国界（中国视角） | Natural Earth `admin_0_countries_chn` | 下载 → 简化 → 打包 | CC0 |
| 现代省级界与中文名 | geoBoundaries CHN ADM1（PD）+ 自建中文对照表 | 打包 | PD / CC0 |
| 现代县级单元（“积木”） | geoBoundaries CHN ADM2（PDDL） | 打包（简化后） | PDDL |
| 周边国家一级区（蒙古、朝鲜半岛、越南、中亚等） | Natural Earth admin_1（CC0） | 打包 | CC0 |
| 现代河流湖泊、山脉名称、海陆 | Natural Earth（CC0） | 打包 | CC0 |
| 历史地名（名称、起止年、坐标、隶属） | **TGAZ API（CC BY-NC 4.0）** + 人工校订 | 构建期爬取缓存 → 派生精简数据打包 | **CC BY-NC 4.0**，须署名 CHGIS |
| 历代疆域（时间切片） | **自建**：现代单元“积木”组合 + TGAZ 治所点 Voronoi 辅助 + 手绘补充多边形 | 打包 | **CC BY-NC 4.0**（因使用了 TGAZ 派生点做辅助） |
| 历代一级/二级政区 | 自建：TGAZ 治所点 → Voronoi → 吸附到现代县单元 → 合并 | 打包 | CC BY-NC 4.0 |
| 古河道、古湖泊 | 自建“途经点”数据 | 打包 | CC BY 4.0 |
| 详细现代底图（可选） | OpenFreeMap（OSM） | 运行时在线加载 | © OpenStreetMap contributors（ODbL），地图右下角必须显示署名 |
| CHGIS V6 面数据（可选增强） | Dataverse 下载 | **仅本地**：放 `data-private/`（已 gitignore），构建出 `public/data-private/`（gitignore），前端检测到则加载 | 不进入仓库 |

### 3.2 硬性规则（实现与数据整理必须遵守）

1. **不得描摹、扫描、配准**《中国历史地图集》或任何受版权保护的地图图片；不得复制 jiangshan-map 等第三方仓库的疆域数据。
2. 疆域与政区的“归属事实”（某州某年属于某政权）可依据正史地理志、通行史学知识、TGAZ 记录整理——事实本身不受著作权保护；但每个切片/政权条目须在 `sources` 字段注明依据。
3. 所有非精确数据必须带 `confidence`（`high` / `medium` / `low`）与 `approx: true`，前端用视觉方式区分（虚线/羽化边/斜线纹理 + “示意”角标）。
4. CHGIS V6 Dataverse 下载的任何文件**不得提交**到仓库（`.gitignore` 已排除 `data-private/`、`data-raw/`）。
5. 爬取 TGAZ 时：每秒 ≤ 2 个请求、带 `User-Agent: china-history-map-build (+https://github.com/liudicsu/china-history-map)`、本地磁盘缓存、可断点续爬；打包的数据只保留必要字段，并在 `public/data/ATTRIBUTION.md` 与页面“数据来源”中署名：
   > 地名数据派生自 CHGIS 时空地名库（TGAZ），China Historical GIS, Harvard University and Fudan University，CC BY-NC 4.0。CHGIS, Version 6. © Fairbank Center for Chinese Studies of Harvard University and the Center for Historical Geographical Studies at Fudan University, 2016.
6. 项目因此整体为**非商业**用途。若将来要商用：移除 `gazetteer` 与基于 TGAZ 种子点的切片，改为纯人工数据（流水线已支持“无 TGAZ”模式，见 6.5）。

### 3.3 许可文件约定

- `LICENSE`：MIT，仅覆盖代码（`src/`、`scripts/`、`tests/` 等）。
- `docs/DATA_LICENSES.md`（M1 创建）：逐层列出来源、许可、署名文本。
- `public/data/ATTRIBUTION.md`：随站点发布的署名文件；页面“关于/数据来源”对话框读取并展示。
- 页面底部常驻一行小字：“历史边界为示意，不代表精确界线；现代国界依据 Natural Earth 中国视角数据。数据来源 ›”。

---

## 4. 总体架构

```mermaid
flowchart LR
  subgraph Sources[外部来源（构建期）]
    NE[Natural Earth CC0]
    GB[geoBoundaries CHN ADM1/ADM2]
    TG[TGAZ API CC BY-NC]
    HAND[data-src/ 人工编写 YAML/GeoJSON]
  end
  subgraph Pipeline[scripts/ 数据流水线 Node+TS]
    F1[fetch-*] --> RAW[(data-raw/ 缓存 gitignore)]
    RAW --> B1[build-modern-units]
    RAW --> B2[build-gazetteer]
    HAND --> B3[build-territories]
    B1 --> B3
    B2 --> B3
    B3 --> B4[build-admin-units]
    HAND --> B5[build-physical]
    B1 & B3 & B4 --> B6[build-lookup]
    B6 --> V[validate-data]
  end
  subgraph Static[public/data/ 静态产物（提交到 git）]
    J1[meta.json regimes.json slices.json]
    J2[territories/*.json]
    J3[admin/*.json]
    J4[modern/*.json]
    J5[gazetteer/*.json]
    J6[physical/*.json]
    J7[lookup/*.json]
  end
  Sources --> F1
  V --> Static
  Static --> APP[Vite + React + MapLibre 前端]
  OFM[OpenFreeMap 可选详细底图] -.运行时.-> APP
  TGAPI[TGAZ 运行时“查看原始记录”] -.运行时.-> APP
  APP --> GHP[GitHub Pages]
```

- **无后端**：所有数据为静态 JSON，按需懒加载。
- **构建与运行分离**：流水线在开发者机器或 CI 运行；TGAZ 爬取只在开发者机器上运行一次（慢），其精简结果 `data-derived/tgaz-extract.json` 提交入库，CI 只跑后续步骤。
- **前端运行时仅可选地访问外网**：OpenFreeMap 详细底图、TGAZ“查看原始记录”链接。默认体验完全离线可用（含字体）。

---

## 5. 数据模型与文件布局

### 5.1 年份约定（全局）

- 数据中的年份为**历史纪年整数**：公元前用负数，**没有 0 年**（`-1` 的下一年是 `1`）。例：秦统一 `-221`。
- 区间一律**左闭右开** `[start, end)`；`end` 可为 `null` 表示至今/未知终点。
- 工具函数（`src/data/years.ts`，须单测）：
  - `toAstro(y)`: `y < 0 ? y + 1 : y`；`fromAstro(a)`: `a <= 0 ? a - 1 : a`
  - `yearDiff(a, b)`：用天文纪年相减
  - `addYears(y, n)`：跨公元前后正确跳过 0
  - `formatYear(y)`：`-221 → "前221年"`，`955 → "955年"`；`formatRange(s,e)` → `"前221–前207年"`
  - `clampYear(y)`：限制在 `[-260, 1911]`（全局范围常量 `YEAR_MIN=-260, YEAR_MAX=1911`，M2 可扩展到 `-475`）

### 5.2 TypeScript 类型（`src/data/types.ts`，前端与脚本共用）

```ts
export type Year = number;              // 历史纪年，无 0 年
export type Confidence = 'high' | 'medium' | 'low';

/** 政权 */
export interface Regime {
  id: string;                 // kebab-case，如 'later-zhou', 'wu-yue', 'northern-song'
  name: string;               // 显示名：后周
  altNames?: string[];        // 周、郭周
  start: Year; end: Year;     // 存续 [start, end)
  category: RegimeCategory;   // 着色与筛选用
  dynastyGroup?: string;      // 归属的“朝代组”，如 'five-dynasties'、'three-kingdoms'，用于时间轴色带分组
  capitalPlaceIds?: { placeId: string; start: Year; end: Year }[];
  color: string;              // 主色 #RRGGBB（见第 10 节色板）
  predecessorIds?: string[]; successorIds?: string[];
  tgazId?: string;            // TGAZ 政权根节点，如 'hvd_113634'（后周）
  wiki?: string;              // 中文维基条目标题
  summary?: string;           // ≤ 60 字的一句话简介（卡片用，禁止长文）
}
export type RegimeCategory =
  | 'central'      // 中原王朝/统一王朝（秦、汉、唐、北宋…）
  | 'regional'     // 割据/并立的汉地政权（十国、蜀汉、东吴…）
  | 'steppe'       // 北方草原/东北民族政权（匈奴、突厥、辽、金、蒙古…）
  | 'western'      // 西域、青藏、西南政权（吐蕃、南诏、大理、西夏、西辽…）
  | 'neighbor';    // 周边邻国（高句丽、新罗、大越…），默认弱化显示

/** 时间切片（快照） */
export interface Slice {
  id: string;                 // 4 位年份字符串，公元前加 'bc'：'bc0260'、'0955'、'1111'
  year: Year;                 // 代表年份
  validFrom: Year; validTo: Year; // 本快照适用的年份区间 [validFrom, validTo)
  title: string;              // “五代十国·后周显德二年”
  eraLabel?: string;          // 年号纪年：显德二年
  regimeIds: string[];        // 本快照出现的政权
  relabels?: { from: Year; to: Year; regimeId: string; asRegimeId: string }[]; // 同一疆域在子区间内换名（如后晋→后汉）
  adminLevels: AdminLevelDef[]; // 本快照有数据的政区层级
  notes?: string;             // ≤ 80 字
  sources: SourceRef[];
}
export interface AdminLevelDef { rank: 1 | 2 | 3; typeNames: string[]; label: string } // {rank:1, typeNames:['道'], label:'道'}

/** 疆域要素（territories/{sliceId}.json 中每个 Feature 的 properties） */
export interface TerritoryProps {
  regimeId: string;
  sliceId: string;
  confidence: Confidence;
  approx: boolean;            // 是否含手绘/示意部分
  kind: 'core' | 'claimed' | 'tributary'; // 实控 / 名义 / 羁縻、藩属（不同视觉）
}

/** 历史政区（admin/{sliceId}-r{rank}.json） */
export interface AdminUnitProps {
  id: string;                 // `${sliceId}:${rank}:${slug}`，如 '0741:1:jiangnan-dong-dao'
  name: string;               // 江南东道
  typeName: string;           // 道 / 路 / 州 / 郡 / 府 / 军 / 监 / 省 / 布政使司 / 都司 / 厅 …
  rank: 1 | 2 | 3;
  parentId?: string;
  regimeId: string;
  seat?: [number, number];    // 治所经纬度
  seatPlaceId?: string;
  tgazId?: string;
  modernNote?: string;        // “今浙江杭州”
  confidence: Confidence; approx: boolean;
}

/** 地名志（gazetteer/places.json） */
export interface Place {
  id: string;                 // 现代地名拼音 slug：'hangzhou'
  name: string;               // 今名：杭州
  modernLabel: string;        // 今浙江省杭州市
  modernAdm1: string;         // 浙江省
  coord: [number, number];    // 现代城区中心 [lng, lat]
  tier: 'national-capital' | 'prefecture' | 'county' | 'site';
  tags?: string[];            // ['古都', '六大古都']
  lanes: PlaceLanes;
  capitalSpans?: { regimeId: string; start: Year; end: Year; role: '都城' | '陪都' | '行在' }[];
  highlights?: { year: Year; text: string }[]; // ≤ 30 字/条，最多 5 条
  sources: SourceRef[];
}
export interface PlaceLanes {
  county: NameSpan[];         // 县级名称：钱唐县 → 钱塘县 → 钱塘/仁和县…
  prefecture: NameSpan[];     // 州府级名称：杭州 → 余杭郡 → 杭州 → 临安府 → 杭州路 → 杭州府
  top?: NameSpan[];           // 一级政区：会稽郡/扬州刺史部 → 江南东道 → 两浙路 → 江浙行省 → 浙江布政使司 → 浙江省
  // “所属政权”泳道不存储，运行时由 lookup 按 coord 计算（保证与疆域图一致）
}
export interface NameSpan {
  name: string;               // 不含层级的专名或含通名均可，但同一泳道内保持一致：'钱唐县'
  typeName: string;           // 县 / 郡 / 州 / 府 / 路 / 道 / 省 …
  start: Year; end: Year | null;
  regimeId?: string;          // 设置该名称时的政权（可空，运行时可推）
  reason?: string;            // ≤ 20 字：“避唐国号改‘唐’为‘塘’”
  tgazId?: string;            // 'hvd_32334'
  source: SourceRef[];
  confidence: Confidence;
}
export interface SourceRef { kind: 'tgaz' | 'history' | 'wiki' | 'manual' | 'ne' | 'geoboundaries'; ref: string; note?: string }

/** 自然要素（physical/rivers.json 等） */
export interface PhysicalProps {
  id: string;                 // 'yellow-river-1128'
  featureId: string;          // 同一条河的各期共享：'yellow-river'
  name: string;               // 黄河（夺淮入海）
  kind: 'river' | 'paleo-river' | 'lake' | 'paleo-lake' | 'canal' | 'wall' | 'mountain-label';
  start: Year; end: Year | null;
  approx: boolean; confidence: Confidence;
  eventNote?: string;         // “建炎二年杜充决河，黄河南流夺淮”
}
```

### 5.3 人工维护数据（`data-src/`，提交到 git）

```
data-src/
├── regimes.yaml               # 全部政权（≈ 120 条，M1 ≈ 50 条）
├── dynasty-groups.yaml        # 时间轴色带分组：先秦、秦、西汉、新、东汉、三国、西晋、东晋十六国、南北朝、隋、唐、五代十国、北宋、南宋、元、明、清
├── slices/
│   ├── bc0260.yaml            # 每个切片一个文件
│   ├── 0955.yaml
│   └── ...
├── custom-polygons/           # 手绘补充多边形（草原、西域、海岛等），GeoJSON，properties 同 TerritoryProps
│   └── 0955-liao-north.geojson
├── places/                    # 地名志人工数据 / 对 TGAZ 结果的覆盖修订
│   ├── _cities.yaml           # 需要生成溯源卡的城市清单（M1 20 个，M2 ≥ 100 个）
│   └── hangzhou.yaml          # 单地覆盖：增补 reason、修正年份、合并重复
├── physical/
│   ├── yellow-river.yaml      # 历代黄河途经点
│   ├── lakes.yaml             # 古湖泊（云梦泽、巨野泽/梁山泊、洪泽湖形成…）（M3）
│   └── canals.yaml            # 隋唐运河、京杭运河（M3）
├── crosswalk/
│   └── adm1-zh.yaml           # geoBoundaries ADM1 shapeName → 中文名、简称、GB 代码
├── presets.yaml               # 专题导览预设（筛选组合）
└── sources.yaml               # 参考文献表（id → 书目），供 SourceRef.ref 引用
```

#### 5.3.1 `regimes.yaml` 示例

```yaml
- id: later-zhou
  name: 后周
  start: 951
  end: 960
  category: central
  dynastyGroup: five-dynasties
  color: "#B8432F"
  capitals: [{ placeId: kaifeng, start: 951, end: 960, role: 都城 }]
  predecessorIds: [later-han]
  successorIds: [northern-song]
  tgazId: hvd_113634
  summary: 郭威建立，柴荣改革，为北宋统一奠基。
- id: wu-yue
  name: 吴越
  start: 907
  end: 978
  category: regional
  dynastyGroup: five-dynasties
  color: "#3E8E7E"
  capitals: [{ placeId: hangzhou, start: 907, end: 978, role: 都城 }]
  tgazId: hvd_111854
  summary: 钱镠所建，保境安民，纳土归宋。
```

#### 5.3.2 切片文件 `slices/0955.yaml`（**疆域“积木”选择器**）

疆域不直接画多边形，而是用**选择器**从“现代单元”（中国县级单元 + 周边国家一级区）中挑选组合，必要时叠加手绘多边形。这样：① 所有历史疆域天然对齐现代地理；② 数据可被 LLM/人类以文本方式编写和审阅；③ 点查询可预计算。

```yaml
id: "0955"
year: 955
validFrom: 951
validTo: 960
title: 五代十国·后周显德二年
eraLabel: 显德二年
adminLevels: []            # M1 无政区；M2 起补
sources: [{ kind: history, ref: xin-wudai-shi }, { kind: wiki, ref: 五代十国 }]
regimes:
  - regimeId: later-zhou
    confidence: medium
    select:
      - adm1: [河南, 山东]
      - adm1: 河北
        where: "lat < 39.0"            # 燕云十六州以北归辽
      - adm1: [陕西]
        where: "lat > 32.8"
      - adm1: [安徽, 江苏]
        where: "lat > 33.0"            # 淮北（955 年尚未取淮南）
      - adm2: [Xuzhoushi, ...]         # 也可直接列 geoBoundaries ADM2 shapeName / shapeID
    exclude:
      - adm1: 山西
        where: "lat > 36.0"            # 北汉
  - regimeId: northern-han
    confidence: medium
    select:
      - adm1: 山西
        where: "lat > 36.0 && lat < 39.6"
  - regimeId: southern-tang
    select:
      - adm1: [江西]
      - adm1: [安徽, 江苏]
        where: "lat <= 33.0 && lng < 120.5"
      - adm1: 福建
        where: "lat > 26.8 && lng < 118.6"   # 建州、汀州一带
  - regimeId: wu-yue
    select:
      - adm1: 浙江
      - adm1: 江苏
        where: "lat < 31.8 && lng > 120.0"   # 苏州
      - adm1: 福建
        where: "lng >= 118.6 && lat > 25.6"  # 福州
  - regimeId: liao
    confidence: low
    select:
      - adm1: [北京, 天津, 辽宁, 吉林, 黑龙江]
      - adm1: 河北
        where: "lat >= 39.0"
      - ne_adm1: { country: MNG, all: true }
    polygons: [custom-polygons/0955-liao-north.geojson]
    approx: true
  # … 后蜀、南汉、南平、武平（湖南）、清源军、大理、吐蕃诸部 …
relabels: []
```

**选择器语法**（`scripts/lib/selector.ts` 实现并单测）：

| 键 | 含义 |
|----|------|
| `adm1: 名称 \| 名称[]` | 中国省级（中文简称或全称，经 `crosswalk/adm1-zh.yaml` 映射）下的全部县级单元 |
| `adm2: string[]` | geoBoundaries ADM2 `shapeName` 或 `shapeID` |
| `ne_adm1: { country: ISO3, names?: string[], all?: true }` | 周边国家 Natural Earth 一级区 |
| `where: "表达式"` | 以单元**质心**的 `lat`/`lng` 过滤；支持 `< <= > >= && \|\| ( )`；禁止任意 JS（用小型解析器实现，不用 `eval`） |
| `near: { lng, lat, km }` | 质心在半径内 |
| `seeds: [{ lng, lat }]` | 与同切片其他政权的 seeds 一起做 Voronoi，单元按最近种子归属（用于两政权交界复杂处） |
| `exclude: [...]` | 同上语法，从已选中剔除 |
| `polygons: [path]` | 额外手绘多边形（与选中单元并集） |

冲突规则：同一单元被多个政权选中 → 校验脚本报错（`validate-data` 失败），除非在 `overrides: { shapeID: regimeId }` 中显式裁决。未被任何政权选中的单元 = 空白（无政权/未知），渲染为淡灰斜线。

#### 5.3.3 `places/hangzhou.yaml` 示例（覆盖/增补 TGAZ 结果）

```yaml
id: hangzhou
name: 杭州
modernLabel: 今浙江省杭州市
coord: [120.155, 30.274]
tier: prefecture
tags: [古都, 七大古都]
capitalSpans:
  - { regimeId: wu-yue, start: 907, end: 978, role: 都城 }
  - { regimeId: southern-song, start: 1138, end: 1276, role: 行在 }
lanes:
  county:
    - { name: 钱唐县, typeName: 县, start: -222, end: 621, confidence: high }
    - { name: 钱塘县, typeName: 县, start: 621, end: 1912, reason: 避唐国号改“唐”为“塘”, confidence: high }
  prefecture:
    - { name: 会稽郡, typeName: 郡, start: -222, end: 129, note: 钱唐县属之 }
    - { name: 吴郡,   typeName: 郡, start: 129, end: 589 }
    - { name: 杭州,   typeName: 州, start: 589, end: 607, reason: 隋平陈置 }
    - { name: 余杭郡, typeName: 郡, start: 607, end: 621 }
    - { name: 杭州,   typeName: 州, start: 621, end: 742 }
    - { name: 余杭郡, typeName: 郡, start: 742, end: 758 }
    - { name: 杭州,   typeName: 州, start: 758, end: 1129 }
    - { name: 临安府, typeName: 府, start: 1129, end: 1277, reason: 建炎三年升府 }
    - { name: 杭州路, typeName: 路, start: 1277, end: 1366 }
    - { name: 杭州府, typeName: 府, start: 1366, end: 1912 }
    - { name: 杭州市, typeName: 市, start: 1927, end: null }
highlights:
  - { year: 1138, text: 南宋定临安为行在 }
sources: [{ kind: tgaz, ref: hvd_32334 }, { kind: history, ref: song-shi-dili-zhi }]
```

> 说明：上面的年份为设计示例，实现时以 TGAZ 记录与史料核对为准；单元测试只断言**名称序列与关键年份**（见 14 节）。

### 5.4 构建产物（`public/data/`，提交到 git，前端直接读取）

```
public/data/
├── meta.json                  # { version, builtAt, yearMin, yearMax, sliceIds[], counts }
├── regimes.json               # Regime[]
├── dynasty-groups.json
├── slices.json                # Slice[]（不含几何）
├── territories/{sliceId}.json # GeoJSON FeatureCollection<MultiPolygon, TerritoryProps>，每政权×kind 一个要素；≤ 250 KB（gzip 前 ≤ 900 KB）
├── territories/{sliceId}.labels.json # 每政权的标注点（polylabel 计算）+ 字号等级
├── admin/{sliceId}-r1.json    # 一级政区面
├── admin/{sliceId}-r2.json    # 二级政区面（近似）
├── admin/{sliceId}-seats.json # 治所点（Point，AdminUnitProps）
├── modern/country-chn.json    # 中国视角国界
├── modern/adm1.json           # 现代省级（含中文名）
├── modern/units.json          # 现代“积木”单元（县级 + 周边一级区），TopoJSON，≤ 1.5 MB；props: { uid, name, adm1, kind }
├── modern/base-land.json      # 自建底图：陆地、海洋、湖泊（NE 50m/10m）
├── modern/rivers.json         # 现代河流（NE，含中文名）
├── modern/mountains.json      # 山脉标注（NE geography regions，中文名映射）
├── modern/cities.json         # 现代城市标注（省会 + 地级市，来自 gazetteer 的 coord）
├── physical/rivers-hist.json  # 古河道、古湖泊（PhysicalProps）
├── gazetteer/places.json      # Place[]（M1 ≈ 20 条；M2 ≥ 100 条）
├── gazetteer/search-index.json# 古今地名搜索索引：[{ text, placeId, year? , kind }]
├── lookup/unit-timeline.json  # 见第 7 节
├── ATTRIBUTION.md
└── fonts/                     # MapLibre glyph PBF（仅拉丁 0-255；中文用本地字体渲染）
```

### 5.5 中间数据（gitignore）

```
data-raw/            # NE / geoBoundaries 原始下载、TGAZ HTTP 缓存（*.json，按 sys_id 存）
data-derived/        # 提交！tgaz-extract.json（精简后的 TGAZ 派生数据，CC BY-NC）
data-private/        # 本地 CHGIS V6 等不可分发数据（gitignore）
```

---

## 6. 数据构建流水线

全部脚本用 **Node 20 + TypeScript（tsx 运行）**，位于 `scripts/`，通过 `package.json` 脚本调用。每个脚本幂等、可单独运行；`npm run data:build` 串行执行全部（除爬虫）。

```mermaid
flowchart TD
  A[npm run data:fetch<br/>fetch-natural-earth.ts<br/>fetch-geoboundaries.ts] --> B[build-modern-units.ts<br/>县级单元+周边一级区 → modern/units.json<br/>adm1/国界/底图/河流/山脉]
  C[npm run data:crawl-tgaz<br/>crawl-tgaz.ts 慢，仅本地] --> D[extract-tgaz.ts<br/>→ data-derived/tgaz-extract.json]
  D --> E[build-gazetteer.ts<br/>+ data-src/places/*.yaml 覆盖<br/>→ gazetteer/places.json, search-index.json]
  B --> F[build-territories.ts<br/>解析 slices/*.yaml 选择器<br/>mapshaper dissolve + simplify<br/>→ territories/*.json, *.labels.json]
  D --> F
  D --> G[build-admin-units.ts<br/>治所点 Voronoi → 吸附现代单元 → 合并<br/>→ admin/*.json]
  B --> G
  F --> G
  H[build-physical.ts<br/>yellow-river.yaml 途经点 → 平滑折线] --> I
  B --> I[build-lookup.ts<br/>→ lookup/unit-timeline.json]
  F --> I
  G --> I
  I --> J[validate-data.ts<br/>schema/拓扑/重叠/配色/覆盖率检查]
```

### 6.1 `fetch-natural-earth.ts`
下载到 `data-raw/ne/`（若已存在跳过）：
- `ne_10m_admin_0_countries_chn`（中国视角国界）
- `ne_10m_admin_1_states_provinces`（周边国家一级区）
- `ne_50m_land`、`ne_10m_lakes`、`ne_10m_rivers_lake_centerlines`（含 `name_zh`）
- `ne_10m_geography_regions_polys`、`ne_10m_geography_regions_elevation_points`（山脉/高原/盆地）
下载源：`https://naciscdn.org/naturalearth/10m/cultural/<name>.zip` 与 `.../physical/...`（若 404，回退 GitHub `nvkelso/natural-earth-vector` 的 geojson 目录）。用 `mapshaper` 转 GeoJSON（WGS84）。

### 6.2 `fetch-geoboundaries.ts`
调用 `https://www.geoboundaries.org/api/current/gbOpen/CHN/ADM1/` 与 `/ADM2/`，读取 `simplifiedGeometryGeoJSON` 字段的 URL 下载（ADM2 简化版约 7 MB）。

### 6.3 `build-modern-units.ts`
1. ADM1：用 `crosswalk/adm1-zh.yaml` 加中文名（**修正 “Guangzhou Province” → 广东省**）。
2. ADM2：给每个单元算质心、所属 ADM1（质心落在哪个 ADM1），生成 `uid = 'cn:' + shapeID`。检查 ADM2 未覆盖的 ADM1（如台湾、港澳若缺）→ 用 ADM1 整体作为一个单元补齐。
3. 周边国家：从 NE admin_1 中取 `MNG, KAZ, KGZ, TJK, UZB, TKM, AFG, PAK, IND(仅北部各邦), NPL, BTN, MMR, LAO, VNM, KOR, PRK, RUS(远东与西伯利亚南部各联邦主体), JPN(可选)`，`uid = 'ne:' + adm1_code`，`name` 用 `name_zh` 回退 `name`。
4. 与 NE 中国视角国界对齐：中国单元并集与 `country-chn` 的面积差 > 1% 时打印警告（不中断）。
5. 输出 `modern/units.json`（TopoJSON，量化 1e5，mapshaper `-simplify 10% keep-shapes`，目标 ≤ 1.5 MB），以及 `adm1.json`、`country-chn.json`、`base-land.json`、`rivers.json`、`mountains.json`。
6. 同时输出构建期用的完整单元表 `data-raw/units-index.json`：`[{ uid, name, adm1, centroid:[lng,lat], areaKm2 }]`。

### 6.4 TGAZ 爬取（`crawl-tgaz.ts` + `extract-tgaz.ts`）
已验证可行的接口（2026-10-22）：
- 规范记录：`GET https://chgis.hudci.org/tgaz/placename/json/{sys_id}` → 含 `spellings`、`feature_type`、`temporal.begin/end`、`spatial.latitude/longitude`、`spatial.present_location[].text`（如“今浙江杭州市”）、`historical_context.part of[]`、`historical_context.subordinate units[]`。
- 检索：`GET https://chgis.hudci.org/tgaz/placename?n={名称前缀}&yr={年}&ftyp={类型}&fmt=json`（`n` 为前缀匹配，**实测必须带 `n`**；中文直接 UTF-8）。
- 政权根节点：`feature type` 为“政权 (zheng quan)”或“国 (guo)”的记录，如 隋 `hvd_113617`（下级 675 个单元）、唐 `hvd_113618`、后周 `hvd_113634`、南唐 `hvd_111827`、吴越 `hvd_111854`。

算法：
1. `regimes.yaml` 中每个政权的 `tgazId`（缺失时脚本用 `?n=政权名&fmt=json` 自动查找 feature type 为 政权/国 的记录并提示人工确认，写入 `data-raw/tgaz-regime-candidates.json`）。
2. 从根节点 BFS 遍历 `subordinate units`，只保留 typeName ∈ {国, 郡, 州, 府, 路, 道, 军, 监, 省, 行省, 布政使司, 都司, 厅, 直隶州, 县, 王国, 侯国, 刺史部}；深度 ≤ 3。
3. 并发 1、间隔 500 ms、失败重试 3 次（指数退避）、每条结果按 `sys_id` 缓存到 `data-raw/tgaz/{sys_id}.json`，可断点续爬。
4. `extract-tgaz.ts` 将缓存精简为 `data-derived/tgaz-extract.json`：
   ```ts
   interface TgazRecord { id: string; name: string; type: string; start: Year; end: Year;
     lng?: number; lat?: number; present?: string; parents: { id: string; name: string; start: Year; end: Year }[];
     rootRegimeTgazId?: string }
   ```
   注意 TGAZ 年份可能以 `-222` 表示秦初、`1911` 表示清末上限；坐标为 `0` 或缺失的记录（多为 POLYGON 对象）丢弃坐标。

### 6.5 `build-gazetteer.ts`
1. 输入：`data-src/places/_cities.yaml`（城市清单：`id, name, modernLabel, coord, tier`）+ `tgaz-extract.json` + `data-src/places/{id}.yaml`（覆盖）。
2. 对每个城市：在 TGAZ 记录中筛选 `distance(coord, record) ≤ 12 km`（县级）/ `≤ 25 km`（州府级）且 `present` 包含城市名（若有）的点记录 → 按类型分到 `county` / `prefecture` / `top` 泳道 → 同名相邻区间合并 → 排序。
3. 再用 `{id}.yaml` 覆盖：同 `start` 的条目替换，新增条目插入，`remove: [tgazId]` 删除误匹配。
4. `--no-tgaz` 参数：仅用人工 YAML（供商用版本或 TGAZ 不可用时）。
5. 生成 `search-index.json`：现代名 + 所有历史名（含 typeName 组合，如“临安府”“临安”），附带对应年份区间，供前端搜索“古今地名”。

### 6.6 `build-territories.ts`
1. 读取 `slices/*.yaml`，用选择器解析出 `uid → regimeId` 映射；`seeds` 选择器用 `d3-delaunay` 对同切片所有种子做 Voronoi，按单元质心归属。
2. **TGAZ 辅助模式**（`autoSeeds: true` 的政权）：取该政权在 `slice.year` 有效的所有州/郡/府治所点作为种子；在 `select` 给出的“外包范围”内按最近种子归属单元。用于复杂交界（如南北朝、宋金淮河一线）。
3. 按 `regimeId × kind` dissolve（mapshaper `-dissolve regimeId,kind`），并与 `polygons` 手绘面 union；`-clean` 去缝隙；`-simplify` 到目标大小。
4. 为每个政权算标注点（`polylabel`），按面积分 3 档字号。
5. 输出 `territories/{sliceId}.json`、`{sliceId}.labels.json`，以及 `data-raw/assign/{sliceId}.json`（`uid → regimeId`，供 lookup 用）。

### 6.7 `build-admin-units.ts`（M2）
对 `adminLevels` 非空的切片：
1. 取 TGAZ 中该年份有效、属于该切片政权、typeName ∈ 该级 `typeNames` 的治所点。
2. 一级政区（道/路/省）：TGAZ 中有隶属关系的 → 由其下二级单位的面合并得到；无隶属的 → 人工在 `slices/{id}.yaml` 的 `admin.r1` 中用同样的选择器语法给出。
3. 二级政区：Voronoi(治所点) ∩ 所属政权疆域，然后**吸附到现代县单元**（单元按质心归属最近治所），dissolve。全部标 `approx: true, confidence: low/medium`。
4. 输出 `admin/{sliceId}-r1.json`、`-r2.json`、`-seats.json`，并将 `uid → adminUnitId` 写入 `data-raw/assign-admin/{sliceId}.json`。

### 6.8 `build-physical.ts`
`yellow-river.yaml` 格式：
```yaml
featureId: yellow-river
stages:
  - id: yellow-river-bc0602
    name: 黄河（禹河故道/西汉故道）
    start: -602
    end: 11
    confidence: low
    eventNote: 周定王五年河徙（传统说法）
    waypoints:   # 现代坐标，自上游分流点到入海口；上游与现代河道共用
      - [113.65, 34.95]   # 郑州北·分流点（示意）
      - [114.30, 35.70]   # 濮阳一带
      - [115.50, 36.80]
      - [116.80, 38.30]   # 沧州北
      - [117.60, 38.90]   # 天津附近入渤海
  - id: yellow-river-0011
    name: 黄河（东汉故道）
    start: 11
    end: 1048
    eventNote: 王莽始建国三年河决魏郡，东汉王景治河后稳定近千年
    waypoints: [...]      # 濮阳 → 聊城 → 惠民/利津一带入海
  - id: yellow-river-1048-north   # 北流
  - id: yellow-river-1060-east    # 东流（二股河），与北流并存至 1099
  - id: yellow-river-1128
    name: 黄河（夺淮入海）
    start: 1128
    end: 1855
    eventNote: 建炎二年杜充决河，河道南徙，经徐州、淮安夺淮入黄海
    waypoints: [...]      # 开封 → 商丘 → 徐州 → 宿迁 → 淮安 → 滨海入黄海
  - id: yellow-river-1855
    name: 黄河（现行河道）
    start: 1855
    end: null
    eventNote: 咸丰五年铜瓦厢决口，北徙夺大清河入渤海
    source: ne   # 直接引用 Natural Earth 现代河道
```
脚本把途经点用 Catmull-Rom 样条平滑为折线（每段插值 8 点），上游（兰州—郑州段）统一使用现代 NE 河道。所有古河道 `approx: true`。M3 同样方式加入：云梦泽、巨野泽/梁山泊、洪泽湖（1128 后扩大，1680 泗州城沉没）、罗布泊、隋唐大运河（通济渠/永济渠/邗沟/江南河，605–610）、元明清京杭运河（1293）、秦长城/汉长城/明长城（示意）。

### 6.9 `build-lookup.ts`
见第 7 节。

### 6.10 `validate-data.ts`（CI 必跑，失败即中断）
- JSON Schema 校验（`scripts/schemas/*.json`，由 `types.ts` 用 `ts-json-schema-generator` 生成）。
- 每个切片：所有 `regimeIds` 存在于 `regimes.json`，且 `regime.start ≤ slice.year < regime.end`（`relabels` 中的政权按子区间校验）。
- 每个切片：同一单元不得被两个政权占用；疆域要素 geometry 有效（无自交，`@turf/kinks` 为空或 mapshaper `-clean` 后为空）。
- 并存政权配色可区分：同一切片中**相邻**（共享边界）的政权颜色 CIEDE2000 色差 ≥ 12。
- 切片 `validFrom/validTo` 连续覆盖 `[YEAR_MIN, YEAR_MAX)` 不重叠（间隙允许但须在 `meta.json.gaps` 中列出，并在前端显示“近似”角标）。
- 地名志：每条 `NameSpan.start < end`；同一泳道内不重叠（允许相等边界）；`regimeId` 存在。
- 文件体积预算：`territories/*.json` ≤ 900 KB（未压缩）、`modern/units.json` ≤ 1.5 MB。

---

## 7. 古今对应：点击位置 → 历史归属的查询算法

### 7.1 预计算（`build-lookup.ts`）

由于所有疆域与（近似）政区都由现代单元组合而成，**每个现代单元在每个切片的归属是确定的**。预计算一张紧凑表：

```jsonc
// lookup/unit-timeline.json
{
  "sliceIds": ["bc0260", "bc0210", "0002", ...],      // 下标即 sliceIdx
  "regimeIds": ["qin", "chu", ...],                   // 下标即 regimeIdx
  "adminIds": ["0741:1:jiangnan-dong-dao", ...],      // 下标即 adminIdx
  "units": {
    "cn:43563684B...": {
      "r": [0, 3, 3, 5, ...],        // 长度 = sliceIds.length，每个切片的 regimeIdx；-1 = 无/未知
      "a1": [-1, -1, 12, ...],       // 一级政区 adminIdx（无数据为 -1）
      "a2": [-1, -1, 340, ...],      // 二级政区 adminIdx
      "p": "hangzhou"                // 单元内或最近（≤ 30 km）的地名志条目 id，可空
    }
  },
  "custom": {                        // 手绘多边形覆盖的单元以外区域（草原/海外）需运行时 PIP，见 7.2 第 3 步
    "0955": ["custom-polygons/0955-liao-north.geojson"]
  }
}
```
对单元 u、切片 s：`r[s]` = 该单元按选择器的归属；若该单元被手绘多边形部分覆盖，则取**面积占比最大**的政权（用 turf 求交面积）。目标体积：≤ 600 KB（gzip 后 ≤ 150 KB）。

### 7.2 运行时查询（`src/data/lookup.ts`，纯函数，可在 Node 单测）

```ts
export interface LookupResult {
  year: Year; sliceId: string; approxSlice: boolean;   // year 不在任何切片 validFrom/validTo 内时为 true（取最近的更早切片）
  unit?: { uid: string; name: string; adm1: string };   // 现代单元
  regime?: Regime; kind?: 'core' | 'claimed' | 'tributary';
  admin1?: AdminUnitProps; admin2?: AdminUnitProps;
  place?: Place; placeNameAtYear?: { county?: NameSpan; prefecture?: NameSpan; top?: NameSpan };
}
export function sliceForYear(slices: Slice[], year: Year): { slice: Slice; approx: boolean };
export function lookupAt(db: LookupDB, lng: number, lat: number, year: Year): LookupResult;
export function unitHistory(db: LookupDB, uid: string): { sliceId: string; regimeId: string | null; admin1Id?: string; admin2Id?: string }[];
```
步骤：
1. **点 → 现代单元**：用 `flatbush` 建立 `modern/units.json` 各单元 bbox 索引（首次调用时构建，Web Worker 中进行），候选单元做 `booleanPointInPolygon`。地图点击时可先用 MapLibre `map.queryRenderedFeatures(point, { layers: ['modern-units-hit'] })`（一个 `fill-opacity: 0` 的隐藏图层）快速得到 uid，二者结果一致。
2. **年份 → 切片**：`sliceForYear`（二分查找 `validFrom`）；若 `relabels` 命中则替换政权。
3. **归属**：`units[uid].r[sliceIdx]`；若该切片有 `custom` 手绘面且点不在中国单元内（如蒙古高原），对该切片 territories 要素做 PIP 兜底。
4. **地名**：`units[uid].p` → `Place`，按 `year` 找三条泳道中覆盖该年的 `NameSpan`。
5. 结果交给 UI：地图上弹出**小卡**（政权色条 + “955年 · 吴越 · 杭州（今浙江杭州）”），点“溯源 ›”打开右侧完整溯源面板。

### 7.3 “该地历代归属”泳道的数据
`unitHistory(uid)` 给出每个切片的政权，相邻同政权合并为区间（区间边界取切片 `validFrom/validTo`），即溯源面板第一条泳道“所属政权”。这保证**面板与地图永远一致**。

---

## 8. UI / UX 设计

### 8.1 设计原则
1. **地图是主角**：面板可折叠，地图至少占屏幕 60% 面积。
2. **一眼看懂，点开再深入**：点击 → 小卡（≤ 3 行）→ 溯源面板（图形化）→ 原始记录（TGAZ 链接）。三级渐进，**禁止大段文字**：任何自由文本字段 ≤ 60 字。
3. **时间是第一维度**：时间轴常驻底部，任何视图都与当前年份联动。
4. **诚实**：近似/示意数据有统一视觉语言（斜线纹理、羽化虚线边、“示意”角标、置信度圆点 ●●○）。
5. **可分享**：所有状态写入 URL。

### 8.2 页面布局（桌面 ≥ 1200px）

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ ▣ 舆图千年   [🔍 搜索古今地名：杭州 / 临安 / 钱唐…]   (●时间轴 ○对比)   专题导览▾  ⓘ │ 顶栏 56px
├────────────┬────────────────────────────────────────────────┬─────────────────┤
│ 筛选与图层  │  955年                         [底图 ▾][透明度━●━]│  地区溯源面板     │
│ (左抽屉     │  五代十国·后周显德二年            [⊙透视镜]        │  (点击/搜索后     │
│  280px,    │                                                │   从右侧滑出      │
│  可折叠)    │                  地  图                         │   400px)         │
│            │                                                │                 │
│ ▸图层       │  ┌图例──────────┐                               │                 │
│ ▸政权       │  │■后周 ■北汉 ■南唐│                              │                 │
│ ▸地名条件   │  │■吴越 ■后蜀 ■南汉│                     比例尺    │                 │
│ ▸动画       │  └──────────────┘          © 数据来源 · 示意说明   │                 │
├────────────┴────────────────────────────────────────────────┴─────────────────┤
│ ⏮ ◀ ▶播放 ▶ ⏭  1×▾ │ 前260 ┃秦┃西汉━━━┃东汉━┃三国┃晋┃南北朝━━┃隋┃唐━━━━┃五代┃北宋━┃南宋━┃元━┃明━━━┃清━━━┃1911 │ 时间轴 112px
│                   │ ▁▂▃▅▇▅▃▂▁▂▃▆█▇▅▃▂▁  ← 并存政权流图（Histomap 式）     ▲955（拖动）            │
└───────────────────────────────────────────────────────────────────────────────┘
```

移动端（< 768px）：地图全屏；时间轴固定底部（高 96px，流图隐藏，仅朝代色带 + 拖柄）；筛选与溯源面板为**底部抽屉（bottom sheet）**，三段高度（收起 / 半屏 / 全屏）；对比模式只提供卷帘。

### 8.3 组件树

```mermaid
flowchart TD
  App --> TopBar
  TopBar --> SearchBox
  TopBar --> ModeSwitch
  TopBar --> PresetMenu
  App --> FilterDrawer
  FilterDrawer --> LayerToggles
  FilterDrawer --> RegimeFilter
  FilterDrawer --> PlaceConditionFilter
  FilterDrawer --> AnimationSettings
  App --> MapStage
  MapStage --> SingleMap
  MapStage --> SwipeCompare
  MapStage --> SideBySideCompare
  MapStage --> Legend
  MapStage --> YearBadge
  MapStage --> OpacityControl
  MapStage --> LensControl
  MapStage --> ClickCard
  App --> RegionPanel
  RegionPanel --> PanelHeader
  RegionPanel --> AffiliationSwimlane
  RegionPanel --> NameChips
  RegionPanel --> AffiliationDonut
  RegionPanel --> CapitalBadges
  App --> TimelineDock
  TimelineDock --> PlaybackControls
  TimelineDock --> DynastyBand
  TimelineDock --> RegimeStream
  TimelineDock --> YearThumb
```

### 8.4 视图一：时间轴模式（默认）

- **地图图层（自下而上）**：自建底图（海陆、湖泊、现代河流细线）→ 可选地形晕渲 → [可选 OpenFreeMap 详细底图] → 历史疆域填充（默认透明度 55%）→ 历史政区边界 → 古河道/古湖泊 → 现代省界（细灰虚线，可关）→ 疆域边界（墨色 1.2px，示意部分羽化虚线）→ 治所/都城点 → 政权名标注（宋体，按面积分级）→ 现代城市名（小号灰色，可关）。
- **年份大字**：左上角显示 `955年`（宋体 40px）+ 副标题 `五代十国·后周显德二年`；若当前年份落在切片间隙，副标题后加灰色角标 “近似：显示 951–960 快照”。
- **图例**：左下浮层，列出当前切片全部政权（色块 + 名称 + 一个小置信度圆点），按面积降序；悬停 → 地图高亮该政权（其余降低到 20% 透明）；点击 → 飞到其范围（`fitBounds`）；双击 → 加入“政权筛选”。
- **点击地图** → ClickCard（地图上方小卡，宽 260px）：
  ```
  ┌──────────────────────────────┐
  │▌吴越  907–978               ●●○│  ← 左侧色条，右上置信度
  │ 杭州 · 今浙江杭州              │
  │ 两浙（示意）                  │  ← 若有政区数据：一级 / 二级
  │                     溯源 ›    │
  └──────────────────────────────┘
  ```
- **时间轴坞（TimelineDock）**：
  - 朝代色带（DynastyBand）：按 `dynasty-groups` 绘制等比例时间段；分裂时期色带做**分层条纹**（如五代十国 = 多色细条纹）。点击色带 = 跳到该朝代代表切片。
  - 并存政权流图（RegimeStream）：横轴年份，纵轴为该年存在的政权（按 `category` 分层堆叠：central 在中，regional 在下，steppe/western 在上），每政权宽度 = 该切片疆域面积（由构建期计算 `areaKm2` 写入 `slices.json`）。直观看出“统一—分裂—统一”的节奏。悬停显示该年政权列表。
  - 拖柄（YearThumb）：拖动连续改变年份（逐年），地图在**跨切片时**才切换数据（`setData` + 300ms 交叉淡入）；拖动中显示气泡 `955年`。
  - 切片刻度：每个切片在轴上一个小菱形 ◆；← / → 跳到上/下一切片；Shift+←/→ 跳 10 年。
  - 播放：▶ 从当前年播放到动画区间末尾；速度 0.5×/1×/2×/4×（1× = 每秒 25 年，但**每个切片至少停留 1.2 秒**，保证看得清）；空格键播放/暂停。

### 8.5 视图二：对比模式

顶栏切到“对比”后，地图上方出现**双时间点选择条**：`[时间点 A：741 唐开元 ▾] ⇄ [时间点 B：1111 北宋政和 ▾]`，两个下拉可选切片或直接输入年份；底部时间轴出现 **A、B 两个拖柄**（A 为蓝、B 为朱）。子模式（分段按钮）：

1. **卷帘**（默认）：两张同步的地图叠放，左 = A、右 = B；中间竖向拖柄（带 ◀▶ 把手和 A/B 标签）可拖动；键盘 ←/→ 每次移动 5%；双击拖柄回中。
2. **并排**：左右两张地图，相机同步（任意一张拖动/缩放，另一张跟随）；各自顶部显示年份与图例。
3. **差异**：单张地图，显示 B 的疆域填充 + A 的边界朱红虚线（“幽灵边界”）；可选某个政权或“中原王朝合计”（category = central），计算 `B \ A` 绿色斜线（新增）与 `A \ B` 红色斜线（丧失），右上角显示面积统计卡：“新增 120 万 km² · 丧失 85 万 km²”。
4. **古今**：历史 A vs 现代（仅现代底图+行政区），即“卷帘”的特例；也可用工具栏的**透明度滑杆**（历史图层 0–100%）和**透视镜**（鼠标/手指处一个 r=120px 的圆形窗口，窗口内显示现代底图与省市名，窗口外为历史图层；可拖动、滚轮调半径）。

### 8.6 视图三：地区溯源面板（RegionPanel）

触发：点击地图后点“溯源 ›”、搜索选择地名、URL `?place=hangzhou`。面板内容自上而下（**全部为图形化组件，无段落正文**）：

```
┌──────────────────────────────────────────┐
│ 杭州                                ✕    │  PanelHeader：今名（宋体 28px）
│ 今浙江省杭州市 · 古都 · 吴越都城 · 南宋行在  │  标签徽章（CapitalBadges）
│ ◉ 共 11 个名称 · 隶属 14 个政权 · 2 次为都 │  三个统计数字
├──────────────────────────────────────────┤
│ 历代名称（NameChips，横向滚动，当前年高亮）  │
│ [钱唐县 前222] → [杭州 589] → [余杭郡 607]  │
│ → [杭州 621] → [临安府 1129] → [杭州路 1277]│
│ → [杭州府 1366] → [杭州市 1927]            │
│   每个芯片：名称 + 起始年 + 小字原因（≤20字）│
├──────────────────────────────────────────┤
│ 时空泳道（AffiliationSwimlane，SVG）        │
│ 年份  前260 ───────────────│955────── 1911 │  ← 竖线 = 当前年份（与主时间轴同步，可拖）
│ 政权  ▇秦▇▇西汉▇▇东汉▇吴▇晋▇南朝▇隋▇唐▇吴越▇北宋▇南宋▇元▇明▇清 │
│ 一级  ▒会稽郡▒吴郡▒…▒江南东道▒两浙路▒江浙行省▒浙江▒     │
│ 州府  ░会稽郡░吴郡░杭州░余杭郡░杭州░临安府░杭州路░杭州府░ │
│ 县    ─钱唐县──────────钱塘县─────────────────── │
│ 悬停色块 → tooltip（名称、起止、政权、来源）    │
│ 点击色块 → 主时间轴跳到该区间起点              │
├──────────────────────────────────────────┤
│ 隶属时长（AffiliationDonut / 横向条形图）    │
│ 唐 289 年 ▇▇▇▇▇  清 268 ▇▇▇▇  明 276 ▇▇▇▇… │
├──────────────────────────────────────────┤
│ 大事（≤5 条时间点，点击跳转年份）            │
│ ● 1138 南宋定临安为行在                     │
├──────────────────────────────────────────┤
│ 数据：CHGIS/TGAZ hvd_32334 ↗ · 人工整理 ●●○ │
└──────────────────────────────────────────┘
```

- 泳道横轴默认为全局范围；可**刷选（brush）**放大某段（如 900–1300）。
- 泳道“政权”行由 `unitHistory` 计算；“一级/州府/县”行来自 `Place.lanes`；无数据的区间留白并显示淡斜线。
- 若点击处没有地名志条目（例如乡村），面板只显示“政权”和（若有）“政区”泳道，并提示“最近的收录地名：xx（12 km）›”。
- 面板宽度 400px；移动端为全屏底部抽屉。

### 8.7 筛选器组合（FilterDrawer）

所有筛选项组成一个**可序列化的 `FilterState`**，与年份、模式一起写入 URL；任何筛选在播放动画时持续生效。

```ts
export interface FilterState {
  layers: {
    territoryFill: boolean; territoryLine: boolean; admin1: boolean; admin2: boolean;
    seats: boolean; capitals: boolean; histRivers: boolean; histLakes: boolean; canals: boolean; walls: boolean;
    mountains: boolean; modernAdm1: boolean; modernCities: boolean; hillshade: boolean; detailBasemap: boolean;
  };
  regimeScope: 'all' | 'custom';
  regimeCategories: RegimeCategory[];           // 默认除 neighbor 外全选
  regimeIds: string[];                          // scope=custom 时生效；未选中的政权以浅灰轮廓显示
  colorBy: 'regime' | 'category' | 'dynastyGroup'; // 着色维度（借鉴 Chronas）
  onionSkin: { enabled: boolean; regimeId?: string; count: 1 | 2 | 3 }; // 轨迹残影：同一政权前 N 个切片边界
  placeCondition: 'none' | 'renamedInRange' | 'capitalsOnly' | 'nameContains';
  placeConditionArgs?: { from?: Year; to?: Year; text?: string };
  approxStyle: 'hatch' | 'fade' | 'hide';       // 示意数据呈现方式
  animation: { from: Year; to: Year; speed: 0.5 | 1 | 2 | 4; loop: boolean; step: 'year' | 'slice' };
  historyOpacity: number;                       // 0–1
}
```
- **政权筛选**：分类复选（中原王朝 / 割据政权 / 北方民族政权 / 西域青藏西南政权 / 邻国）+ 搜索多选；“仅看所选”时其余政权为浅灰轮廓。
- **地名条件**：如“仅显示在 [900, 1000] 间改过名的地名”→ 地图上以小点+名称显示，名称随年份变化；“仅都城”；“名称含‘州’”。
- **轨迹残影**：选定一个政权（例：唐），地图叠加其前 1–3 个切片的边界（逐级变淡），配合播放看扩张/收缩。
- **专题导览（PresetMenu）**：`presets.yaml` 中预设的筛选组合 + 年份区间 + 相机位置，一键应用并自动播放：
  - “五代十国并立”：907–979，范围华北—华南，regimeCategories=[central, regional, steppe]，图例展开。
  - “宋辽夏金”：960–1279，onionSkin=北宋/南宋。
  - “黄河六次大改道”：-602–1855，只开 histRivers + modernAdm1，相机华北平原，step=slice。
  - “三国鼎立”：190–280。
  - “从郡县到行省（政区层级演变）”：-221–1820，只开 admin1。
  - “汉唐丝路与西域”：-121–790，相机西北。

### 8.8 搜索
SearchBox 支持：现代地名（杭州）、历史名（临安、钱唐、余杭郡）、政权名（吴越）、年号（M4）。下拉分组显示：`地名`（显示“临安府 · 1129–1277 · 今杭州”）、`政权`。选择地名 → 跳到该名称起始年（若当前年不在其区间内）+ 飞到坐标 + 打开溯源面板；选择政权 → 跳到其代表切片 + fitBounds。

### 8.9 URL 状态
`?year=955&mode=timeline&place=hangzhou&z=5.2&c=116.4,32.1&f=<base64url(JSON FilterState 差分)>`
对比模式：`?mode=compare&cmp=swipe|side|diff|modern&a=741&b=1111&pos=0.5`。
使用 `history.replaceState`，拖动时节流 300ms。页面加载时解析 URL 恢复全部状态。

---

## 9. 交互细节

### 9.1 年份与切片切换
- 状态中区分 `year`（用户选择的年份，逐年）与 `activeSliceId`（由 `sliceForYear` 推导）。地图只在 `activeSliceId` 变化时更新数据源。
- 预加载：当前切片的前后各 1 个切片 `territories/*.json` 在空闲时（`requestIdleCallback`）预取并缓存（LRU 8 个）。
- 切换动画：同一 MapLibre source 不能平滑插值多边形，采用**双源交替**：`territory-a` / `territory-b` 两个 source+layer，新数据写入隐藏的一个，然后 300ms 内 `fill-opacity` 交叉淡入淡出（`map.setPaintProperty` + `requestAnimationFrame`）。`prefers-reduced-motion` 时直接切换。
- 播放：`usePlayback` hook，以 `requestAnimationFrame` 驱动累计年份；跨切片时检查“最少停留 1.2s”。播放中用户拖动拖柄 → 自动暂停。

### 9.2 悬停与高亮
- 悬停疆域：光标变手型，该政权边界加粗 2.5px，显示轻量 tooltip（政权名 + 存续年）；用 `feature-state` 实现，不重建图层。
- 悬停图例 ↔ 地图双向高亮；悬停溯源泳道色块 → 地图上对应政权轮廓闪烁一次。

### 9.3 点击
- 单击地图：执行 `lookupAt`，弹 ClickCard；再次单击别处更新；Esc 关闭。
- 单击治所/城市点：直接打开溯源面板。
- 双击：保持 MapLibre 默认放大（不劫持）。
- 长按（移动端 500ms）= 单击。

### 9.4 卷帘实现（自写，参考 maplibre-gl-compare）
- 两个 `maplibregl.Map` 实例放在同一容器中绝对定位叠放；上层容器用 `clip-path: inset(0 0 0 X%)` 裁剪；拖柄是一个 `role="slider"` 的元素（`aria-valuenow` = 百分比），支持 pointer 事件与键盘。
- 相机同步：`syncMaps(a, b)`：监听 `move` 事件，用标志位防止回环，调用另一张的 `jumpTo({center, zoom, bearing, pitch})`。
- 两张地图共享同一份已加载的 GeoJSON 对象（避免重复解析）。

### 9.5 透视镜（Lens）
- 第二个地图实例只含现代底图和现代行政区，叠在上面，用 `clip-path: circle(r at x y)`；跟随指针；在触屏上为可拖动圆。快捷键 `L` 开关。

### 9.6 键盘快捷键

| 键 | 作用 |
|----|------|
| 空格 | 播放/暂停 |
| ← / → | 上一/下一切片（对比模式下移动卷帘） |
| Shift + ← / → | ±10 年 |
| `/` 或 Ctrl/Cmd + K | 聚焦搜索 |
| `C` | 切换 时间轴/对比 模式 |
| `L` | 透视镜 |
| `F` | 打开/关闭筛选抽屉 |
| Esc | 关闭卡片/面板 |

### 9.7 可访问性
- 所有控件可键盘操作；时间轴拖柄 `role="slider"`，`aria-valuetext="955年 五代十国"`。
- 颜色之外，政权在图例中有名称；斜线纹理表示“示意”，不只靠颜色。
- 对比度：文字与背景 ≥ 4.5:1。

### 9.8 加载与错误
- 首屏：先渲染底图 + 当前切片，骨架屏占位面板；`meta.json` 加载失败 → 全屏错误提示“数据加载失败，请刷新”。
- OpenFreeMap 加载失败（国内网络）→ 自动回退自建底图并 toast 提示一次。

---

## 10. 视觉风格

### 10.1 总体基调：“舆图 / 宣纸”
- 背景（海洋）：`#E6E0D0`（淡灰青）；陆地：`#F4EEDF`（宣纸）；湖泊：`#D7E1DD`；现代河流：`#9FB8B4` 0.6px；古河道：`#2D6E7E`（石青）1.6px 虚线 `[4,2]`；
- 墨色边界：`#3B3A36`；现代省界：`#8A8578` 0.6px 虚线；
- 强调色：朱砂 `#B8432F`（当前年份、B 时间点、丧失面积）、石青 `#2D6E7E`（A 时间点）、石绿 `#5E8C61`（新增面积）。
- 纸张纹理：页面背景叠加极淡噪点 PNG（≤ 20 KB，自制），地图之外区域使用。

### 10.2 政权色板（按类别分色系，同类内按色相区分）

| 类别 | 色系 | 示例（M1 必须用这些） |
|------|------|------------------------|
| central 中原/统一王朝 | 朱、赭、绛 | 秦 `#3F3A3A`（玄）· 西汉 `#B8432F` · 东汉 `#A5492F` · 魏 `#B8432F` · 西晋 `#9E3B2F` · 隋 `#A8553A` · 唐 `#C0392B` · 后周 `#B8432F` · 北宋 `#B5523B` · 南宋 `#B5523B` · 元 `#6B4E3D` · 明 `#C1442E` · 清 `#D9A441`（明黄） |
| regional 割据政权 | 青、绿、蓝 | 蜀汉 `#5E8C61` · 东吴 `#2D6E7E` · 南唐 `#4A7FA7` · 吴越 `#3E8E7E` · 后蜀 `#6E9B4F` · 南汉 `#2F8F9D` · 楚/武平 `#8BA65A` · 南平 `#7AA9A0` · 北汉 `#7C6A9A` · 闽 `#5A9BB0` |
| steppe 北方民族政权 | 土黄、褐、驼 | 匈奴 `#A68A64` · 鲜卑/北魏 `#8C6D46` · 突厥 `#B08D57` · 回鹘 `#9C7F55` · 辽 `#8A6A3B` · 金 `#C29A4B` · 蒙古 `#7E6B4F` |
| western 西域/青藏/西南 | 紫、黛、褐红 | 吐蕃 `#6D5A84` · 南诏/大理 `#8E6C8A` · 西夏 `#7A5C61` · 西辽 `#5D4E75` |
| neighbor 邻国 | 灰 | `#B9B3A6`（统一，弱化） |

- 规则：同一 `dynastyGroup` 内的继承政权可同色（如魏→西晋色相相近）；**同一切片相邻政权色差 ≥ 12（CIEDE2000）**，由 `validate-data` 检查，不满足时在 `regimes.yaml` 中改色（允许按切片覆盖：`slices/*.yaml` 中 `colorOverrides`）。
- 填充透明度默认 0.55；`kind: claimed` 0.30 + 斜线；`kind: tributary` 0.18 + 点状；`approx` 部分边界改为羽化虚线（`line-blur: 2`，`line-dasharray: [3,2]`）。

### 10.3 字体
- 标题、政权名、年份大字：**思源宋体 / Noto Serif SC**（系统已装则用系统字体；否则加载子集化 webfont，仅含常用 3500 字 + 数据中出现的字，`fonttools pyftsubset` 构建，woff2 ≤ 1.2 MB，`font-display: swap`）。
- 正文、控件：系统无衬线（`"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`）。
- 数字：`font-variant-numeric: tabular-nums`。
- 地图标注：MapLibre `localIdeographFontFamily: "'Noto Serif SC','Source Han Serif SC','Songti SC','SimSun',serif"`（中文在本地渲染，不需下载 CJK glyph）；拉丁字符 glyph 自托管 `public/data/fonts/{fontstack}/0-255.pbf`（来自 openmaptiles/fonts，OFL）。
- 政权标注字号：面积大 20px / 中 15px / 小 12px；字间距 0.2em；白色描边 1.5px（`#F4EEDF`）。

### 10.4 动效
- 面板滑入 220ms `cubic-bezier(.2,.8,.2,1)`；切片交叉淡入 300ms；时间轴拖柄跟手无延迟。

---

## 11. 技术栈

| 层 | 选择 | 理由 |
|----|------|------|
| 构建 | **Vite 6 + React 18 + TypeScript 5（strict）** | 静态站点、开发快 |
| 地图 | **MapLibre GL JS 5** | 开源、WebGL、支持 GeoJSON/TopoJSON、feature-state、无 Key |
| 默认底图 | **自建 NE 底图**（GeoJSON 图层 + 自写 style） | 国内可访问、离线可用、风格可控、CC0 |
| 详细底图（可选） | **OpenFreeMap** `https://tiles.openfreemap.org/styles/positron`（无需 Key）；隐藏其 `boundary*` 图层，改用我们的中国视角国界 | 免费无 Key；OSM 署名 |
| 状态 | zustand + URL 同步 | 轻量 |
| 样式 | CSS Modules + CSS 变量（主题色） | 无额外依赖；或 Tailwind v4（二选一，推荐 CSS Modules） |
| 图表 | 手写 SVG + d3-scale / d3-shape | 泳道/流图需要定制，图表库反而受限 |
| 空间 | @turf/boolean-point-in-polygon、@turf/difference、@turf/area、flatbush、topojson-client | 轻量 |
| Worker | `lookup` 与差异计算放 Web Worker（Vite `?worker`） | 不卡主线程 |
| 数据脚本 | Node 20、tsx、mapshaper、d3-delaunay、polylabel、js-yaml、p-limit、undici | — |
| 测试 | **Vitest**（单测，含数据测试）、**Playwright**（e2e，Chromium） | — |
| 质量 | ESLint（typescript-eslint）、Prettier | — |
| 部署 | GitHub Actions → GitHub Pages（`actions/deploy-pages`），Vite `base: '/china-history-map/'` | 免费 |

性能预算：首屏 JS ≤ 350 KB（gzip，MapLibre 约 230 KB）；首屏数据 ≤ 600 KB（gzip）；切片切换 ≤ 150 ms（已缓存）；拖动时间轴 60fps（跨切片时允许一帧掉帧）。

---

## 12. 仓库结构

```
china-history-map/
├── README.md
├── LICENSE                     # MIT（代码）
├── .gitignore
├── docs/
│   ├── DESIGN.md               # 本文
│   ├── TASKS_FOR_OPENCODE.md   # 实施任务清单
│   ├── DATA_LICENSES.md        # （M1 创建）逐层数据许可
│   └── CHANGELOG_DESIGN.md     # （按需）设计偏离记录
├── package.json
├── vite.config.ts  tsconfig.json  tsconfig.node.json  vitest.config.ts  playwright.config.ts  .eslintrc.cjs  .prettierrc
├── index.html
├── src/
│   ├── main.tsx  App.tsx
│   ├── config.ts               # YEAR_MIN/MAX、数据路径、底图 URL
│   ├── data/                   # types.ts years.ts loader.ts lookup.ts slices.ts gazetteer.ts diff.ts
│   ├── state/                  # store.ts urlState.ts filterState.ts
│   ├── map/                    # MapView.tsx style/baseStyle.ts layers/*.ts compare/SwipeCompare.tsx compare/SideBySide.tsx compare/sync.ts Lens.tsx
│   ├── timeline/               # TimelineDock.tsx DynastyBand.tsx RegimeStream.tsx YearThumb.tsx usePlayback.ts
│   ├── inspector/              # ClickCard.tsx RegionPanel.tsx AffiliationSwimlane.tsx NameChips.tsx AffiliationBars.tsx
│   ├── filters/                # FilterDrawer.tsx LayerToggles.tsx RegimeFilter.tsx PlaceConditionFilter.tsx PresetMenu.tsx
│   ├── search/                 # SearchBox.tsx searchIndex.ts
│   ├── ui/                     # Legend.tsx YearBadge.tsx Badge.tsx ConfidenceDots.tsx Toast.tsx AboutDialog.tsx
│   ├── workers/                # lookup.worker.ts
│   ├── styles/                 # theme.css global.css
│   └── dev/editor/             # 仅 dev：切片编辑器（M2）
├── data-src/                   # 人工维护数据（见 5.3）
├── data-derived/               # tgaz-extract.json（提交）
├── data-raw/                   # 下载缓存（gitignore）
├── data-private/               # 不可分发数据（gitignore）
├── public/
│   └── data/                   # 构建产物（提交）
├── scripts/
│   ├── lib/                    # selector.ts geo.ts io.ts tgaz.ts color.ts
│   ├── fetch-natural-earth.ts  fetch-geoboundaries.ts
│   ├── crawl-tgaz.ts  extract-tgaz.ts
│   ├── build-modern-units.ts  build-gazetteer.ts  build-territories.ts  build-admin-units.ts  build-physical.ts  build-lookup.ts
│   ├── validate-data.ts  build-all.ts
│   └── schemas/
├── tests/
│   ├── unit/                   # years.test.ts selector.test.ts lookup.test.ts gazetteer.test.ts data.test.ts color.test.ts
│   └── e2e/                    # smoke.spec.ts timeline.spec.ts inspector.spec.ts compare.spec.ts
└── .github/workflows/
    ├── ci.yml                  # lint + typecheck + unit + validate-data + build + e2e
    └── deploy.yml              # main 分支 push → Pages
```

npm 脚本约定：
```json
{
  "dev": "vite", "build": "tsc -b && vite build", "preview": "vite preview --port 4173",
  "lint": "eslint .", "typecheck": "tsc -b --noEmit",
  "test": "vitest run", "test:e2e": "playwright test",
  "data:fetch": "tsx scripts/fetch-natural-earth.ts && tsx scripts/fetch-geoboundaries.ts",
  "data:crawl-tgaz": "tsx scripts/crawl-tgaz.ts && tsx scripts/extract-tgaz.ts",
  "data:build": "tsx scripts/build-all.ts",
  "data:validate": "tsx scripts/validate-data.ts"
}
```

测试模式钩子：当 URL 含 `?e2e=1` 时，在 `window.__app` 暴露 `{ map, mapB, store, lookupAt, project(lng,lat) }`，供 Playwright 把经纬度换算为屏幕像素并断言状态。生产构建保留该钩子（只读、无副作用）。

---

## 13. 里程碑与验收标准

> 每条验收标准都应能被**自动化测试**（Vitest/Playwright）或**一条命令**验证。`AC-x.y` 编号在测试用例名中引用（如 `test('AC-1.6 ...')`）。

### M1 —— MVP：时间轴 + 疆域 + 点击 + 基础溯源（目标：可上线演示）

范围：
- 工程脚手架、CI、Pages 部署。
- 自建 NE 底图 + 中国视角国界 + 现代省界；可选 OpenFreeMap 详细底图开关。
- 现代单元积木（`modern/units.json`）与选择器引擎。
- **10 个切片**（人工选择器编写，可用少量手绘多边形）：`bc0260` 战国、`bc0210` 秦、`0002` 西汉、`0262` 三国、`0560` 南北朝后期、`0741` 唐、`0947` 五代十国前期（后汉）、`0955` 五代十国后期（后周）、`1111` 北宋/辽/西夏、`1142` 南宋/金/西夏/大理/西辽、`1820` 清（共 11 个，允许 10–12）。
- 时间轴（色带 + 拖柄 + 播放 + 切片刻度），图例，ClickCard，历史图层透明度滑杆。
- 20 个城市的溯源面板（人工 YAML，可不依赖 TGAZ）：西安、洛阳、开封、南京、杭州、北京、成都、扬州、苏州、广州、武汉、长沙、福州、太原、大同、邯郸、安阳、襄阳、荆州、敦煌。
- URL 状态（year、place、z、c）。

验收：
- **AC-1.1** `npm ci && npm run lint && npm run typecheck && npm test && npm run build` 全部成功；`npm run data:build && npm run data:validate` 成功。
- **AC-1.2** GitHub Pages 地址 `https://liudicsu.github.io/china-history-map/` 可访问，无控制台错误（Playwright 监听 `console.error` 为 0）。
- **AC-1.3** 打开 `/?year=955&e2e=1`：年份大字显示“955年”；图例**至少**包含 `后周、北汉、南唐、吴越、后蜀、南汉、南平、辽`。
- **AC-1.4** 打开 `/?year=950`：图例包含 `后汉`，**不**包含 `后周`、`北汉`（后周、北汉均建于 951 年；需求中“950 看到后周”的说法按史实修正为 951–959）。
- **AC-1.5** 打开 `/?year=262`：图例恰包含 `魏、蜀（蜀汉）、吴` 三个中原/割据政权（另可有 鲜卑、高句丽 等）。
- **AC-1.6** 打开 `/?year=1111`：图例包含 `北宋、辽、西夏、大理`；`/?year=1142` 包含 `南宋、金、西夏、大理、西辽`。
- **AC-1.7** 时间轴拖动：在 `/?year=741&e2e=1` 将拖柄拖到 955 附近（Playwright `mouse` 拖动至 `x = 轴起点 + 宽度 × (toAstro(955)-toAstro(-260))/(toAstro(1911)-toAstro(-260))`），年份大字变为 950–960 区间内的值，且图例更新为五代十国政权（含 `吴越`）。
- **AC-1.8** 按空格播放 3 秒后，`store.year` 增加 ≥ 30；再按空格暂停，年份不再变化。
- **AC-1.9** 点击查询（单测 `lookupAt`，同时 e2e 点击地图）：
  - 杭州 `[120.155, 30.274]`：955 → `吴越`；1111 → `北宋`；1142 → `南宋`；262 → `吴`。
  - 开封 `[114.307, 34.797]`：955 → `后周`；1142 → `金`。
  - 北京 `[116.40, 39.90]`：1111 → `辽`；1820 → `清`。
  - 成都 `[104.066, 30.572]`：262 → `蜀汉`；955 → `后蜀`。
  - 西安 `[108.94, 34.34]`：741 → `唐`；262 → `魏`。
  - 南京 `[118.796, 32.06]`：955 → `南唐`；262 → `吴`。
  - 银川 `[106.23, 38.49]`：1111 → `西夏`。
- **AC-1.10** 点击杭州 → 点“溯源 ›”：面板标题“杭州”，NameChips 按时间顺序包含 `钱唐县 → … → 杭州 → … → 临安府 → 杭州路 → 杭州府`（e2e 读取芯片文本顺序断言为子序列）；县级泳道含 `钱唐县` 与 `钱塘县`；“政权”泳道包含 `吴越` 与 `南宋` 色块。
- **AC-1.11** 打开 `/?place=nanjing`：NameChips 子序列包含 `秣陵 → 建业 → 建康 → 江宁 → 集庆 → 应天府 → 江宁府 → 南京`（名称允许带通名，如“建康郡/建康府”，断言用“包含”匹配）。
- **AC-1.12** 历史图层透明度滑杆拖到 0 → 疆域填充 `fill-opacity` 为 0；拖到 100% → 0.85（上限）。
- **AC-1.13** URL 往返：在页面操作到 `year=1142`、打开 `place=hangzhou` 后刷新，状态恢复一致。
- **AC-1.14** 页面底部可见“历史边界为示意”说明与“数据来源”入口；数据来源对话框列出 Natural Earth、geoBoundaries、CHGIS/TGAZ（若已使用）、OpenStreetMap/OpenFreeMap。

### M2 —— 数据规模化：TGAZ 地名志 + 22 切片 + 政区 + 黄河

范围：
- TGAZ 爬虫与抽取；地名志扩展到 **≥ 100 个城市**（全部省会 + 历史名城 + 地级市中历史沿革丰富者）。
- 切片扩到 **22 个**（附录 16.1 全表），引入 `autoSeeds`（TGAZ 治所 Voronoi）提升交界精度。
- 政区：一级政区 4 个切片（`0741` 十五道、`1111` 路、`1582` 两京十三布政使司、`1820` 省）；二级政区（近似）3 个切片（`0741` 州、`1111` 州府军监、`1820` 府/直隶州/厅）；治所点所有切片。
- 古今地名搜索。
- 黄河 6 期河道 + 现代河道；山脉标注。
- 开发版切片编辑器 `/#/editor`（仅 `import.meta.env.DEV`）：显示现代单元，点击/套索把单元分配给政权，导出 YAML 片段（`overrides`），用 terra-draw 画手绘多边形导出 GeoJSON。

验收：
- **AC-2.1** `data-derived/tgaz-extract.json` 存在，记录数 ≥ 5,000，含字段 `id,name,type,start,end,lng,lat,parents`；`public/data/ATTRIBUTION.md` 含 CHGIS CC BY-NC 4.0 署名。
- **AC-2.2** `gazetteer/places.json` 条目 ≥ 100；每条 `lanes.prefecture` 非空；`validate-data` 通过。
- **AC-2.3** `slices.json` 含 ≥ 22 个切片，`validFrom/validTo` 覆盖 `[-260, 1912)` 且无重叠。
- **AC-2.4** `/?year=741` 打开“一级政区”图层后，地图可见并可点击 15 个道（图例/图层要素名称集合包含 `关内道、河南道、河东道、河北道、山南东道、山南西道、陇右道、淮南道、江南东道、江南西道、黔中道、剑南道、岭南道、京畿道、都畿道`）。
- **AC-2.5** 点击杭州，`/?year=1111` 的 ClickCard 显示一级政区 `两浙路`；`/?year=1820` 显示 `浙江省`、二级 `杭州府`；`/?year=741` 显示 `江南东道`、`杭州`。
- **AC-2.6** 搜索框输入“临安” → 下拉第一组出现“临安府 · 1129–1277 · 今杭州”；回车后 `year` 变为 1129–1276 区间内、溯源面板打开杭州。搜索“钱唐”同样定位杭州。
- **AC-2.7** 打开“古河道”图层：`/?year=1200` 显示 `yellow-river-1128`（夺淮），要素经过徐州附近（距 `[117.18, 34.26]` ≤ 30 km）；`/?year=1900` 显示现行河道，入海口在山东东营附近（距 `[119.2, 37.8]` ≤ 60 km）；`/?year=500` 显示东汉故道。
- **AC-2.8** 拖动时间轴从 1100 到 1900，黄河图层要素 id 依次出现 `yellow-river-1060-east`（或 `1048-north`）→ `yellow-river-1128` → `yellow-river-1855`。
- **AC-2.9** 性能：Playwright 记录 `/?year=741` 首屏到地图 `idle` ≤ 4 s（CI 机器，冷缓存）；任意已缓存切片切换 ≤ 300 ms。

### M3 —— 对比与组合筛选

范围：卷帘、并排、差异、古今（透视镜）；筛选抽屉全部条目；专题导览 6 个；轨迹残影；地名条件；古湖泊与运河。

验收：
- **AC-3.1** `/?mode=compare&cmp=swipe&a=741&b=1111&e2e=1`：存在两个地图实例；拖动卷帘把手从 50% 到 20%，上层容器 `clip-path` 的 inset 值随之变化；两图 center/zoom 差 < 1e-6。
- **AC-3.2** 并排模式：在左图 `map.panBy([200,0])` 后右图中心同步变化。
- **AC-3.3** 差异模式 `a=741&b=1111&regime=central`：图层 `diff-gain` 与 `diff-loss` 要素数均 > 0，右上统计卡显示两个面积数字（km²，千分位）。
- **AC-3.4** 透视镜：按 `L` 后出现圆形裁剪层；鼠标移动 100px，圆心随之移动。
- **AC-3.5** 筛选：只勾选“割据政权”类别 + 播放 900→980：播放过程中图例从不出现 `category=central` 的政权为高亮项（其余以灰色轮廓显示）；URL 含 `f=` 参数，刷新后筛选保持。
- **AC-3.6** 专题导览“黄河六次大改道”：点击后自动播放，结束时 `year ≥ 1855`，只开启古河道与现代省界图层。
- **AC-3.7** 轨迹残影：选择“唐”+ count=2，`/?year=820` 地图上出现 2 层朱红虚线边界（来自 `0741`、`0669` 切片）。
- **AC-3.8** 地名条件“仅显示在 [900,1000] 改过名的地名”：地图上出现的地名点数量 > 0 且都满足条件（单测 `filterPlaces`）。

### M4 —— 打磨与扩展

范围：并存政权流图（RegimeStream）；隶属时长条形图；年号显示；移动端底部抽屉；暗色模式（墨色主题）；PWA 离线缓存；地形晕渲；关于页与数据来源页；首屏性能优化；可选：长城、人物行迹（参考江山时序）。

验收：
- **AC-4.1** Lighthouse（移动端模拟）Performance ≥ 80、Accessibility ≥ 90、Best Practices ≥ 90。
- **AC-4.2** 视口 390×844：时间轴、筛选抽屉、溯源抽屉均可操作（Playwright 移动端项目跑通 AC-1.3/1.10/3.1）。
- **AC-4.3** 时间轴流图在 955 年的纵向切面列出的政权数 ≥ 8，在 741 年 ≤ 6。
- **AC-4.4** 断网（Playwright `context.setOffline(true)`）后刷新：第二次访问可用（Service Worker 缓存），地图与当前切片显示正常。
- **AC-4.5** 暗色模式切换后所有文字对比度 ≥ 4.5:1（axe-core 检查无 color-contrast 违规）。

---

## 14. 测试计划

### 14.1 单元测试（Vitest，`tests/unit/`）
| 文件 | 覆盖 |
|------|------|
| `years.test.ts` | 无 0 年换算、`formatYear(-221)==='前221年'`、`addYears(-1,1)===1`、区间长度跨公元 |
| `selector.test.ts` | 表达式解析（`lat < 39 && lng > 115`）、拒绝非法表达式、adm1 中文名映射、`near`、`seeds` Voronoi 归属、冲突检测 |
| `slices.test.ts` | `sliceForYear` 边界（validFrom 含、validTo 不含）、间隙年份返回 `approx: true`、`relabels` 生效 |
| `lookup.test.ts` | AC-1.9 全部断言（读取 `public/data` 实际构建产物，Node 环境用同一份 `lookup.ts`）；海洋点返回无政权；手绘面兜底 |
| `gazetteer.test.ts` | 杭州/南京/西安/北京/开封 名称序列子序列断言；泳道无重叠；搜索“临安”“钱唐”“建康”命中正确 placeId |
| `data.test.ts` | 读取产物：所有切片政权存在、存续年有效、文件体积预算、每个切片至少 1 个政权、`meta.json` 一致 |
| `color.test.ts` | CIEDE2000 实现正确（与已知样例对比）、相邻政权色差检查函数 |
| `diff.test.ts`（M3） | 两个简单多边形的 gain/loss 面积 |
| `urlState.test.ts` | FilterState 编解码往返、非法参数回退默认 |

### 14.2 E2E（Playwright，`tests/e2e/`）
- 配置：`webServer: npm run preview`（构建后），`baseURL: http://localhost:4173/china-history-map/`，项目：`chromium-desktop`（1440×900）、`chromium-mobile`（M4 起，390×844）。
- `smoke.spec.ts`：AC-1.2、1.3、1.4、1.5、1.6、1.14；截图 `955.png`、`1142.png` 存为 artifact（不做像素比对，人工查看）。
- `timeline.spec.ts`：AC-1.7、1.8、2.8。
- `inspector.spec.ts`：AC-1.9（点击地图：通过 `window.__app.project(lng,lat)` 得到像素后 `page.mouse.click`）、1.10、1.11、1.13、2.5、2.6。
- `compare.spec.ts`（M3）：AC-3.1–3.4。
- `filters.spec.ts`（M3）：AC-3.5–3.8。
- 等待策略：等待 `window.__app.map.loaded()` 且 `map.areTilesLoaded()`，再等待自定义事件 `app:slice-rendered`（前端在切片数据写入并完成淡入后 dispatch）。

### 14.3 数据人工抽检（每个里程碑末）
- 输出 `npm run data:report`：生成 `data-raw/report/index.html`，每个切片一张静态 PNG（用 mapshaper `-o format=svg` 即可）+ 政权列表 + 置信度统计，供人工快速浏览错误。

### 14.4 CI
`ci.yml`：`npm ci` → lint → typecheck → `npm test` → `npm run data:validate` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e`。`deploy.yml`：main 分支 push 后构建并发布 Pages（不重新跑数据爬取，使用已提交的 `public/data`）。

---

## 15. 风险、数据缺口与兜底方案

| # | 风险/缺口 | 影响 | 兜底方案 |
|---|-----------|------|----------|
| R1 | **没有可自由分发的高质量历代疆域矢量数据**（谭图受版权保护，CHGIS V6 禁止再分发，historical-basemaps 过粗） | 疆域精度有限 | “现代单元积木 + 选择器 + TGAZ 治所 Voronoi + 手绘补充”自建；全部标置信度与“示意”；提供本地 CHGIS 增强通道（`data-private/`） |
| R2 | TGAZ 数据为 **CC BY-NC 4.0** | 整个站点只能非商业 | 3.2 第 6 条：`--no-tgaz` 模式可去除所有 TGAZ 派生数据 |
| R3 | TGAZ 前 1350 年空间覆盖有缺口；部分记录无上级（如三国 “吴江夏郡” parent 为空） | 地名志/种子点不完整 | 人工 YAML 覆盖；缺上级的记录按名称前缀（吴/魏/蜀）或空间归属推断，并标 `confidence: low` |
| R4 | TGAZ 服务可用性/限速 | 爬取失败 | 断点续爬 + 缓存；`tgaz-extract.json` 一旦生成即提交，CI 不依赖 TGAZ |
| R5 | 草原、青藏、西域、东北边疆政权边界本身不确定 | 易引争议 | 统一 `approx: true` + `confidence: low` + 羽化虚线；`kind: claimed/tributary` 区分实控与羁縻/名义 |
| R6 | 现代国界与地图合规（《地图管理条例》要求公开地图送审，含南海诸岛等表示） | 法律/观感 | 使用 NE **中国视角**国界；页面声明“历史教学示意图，非标准地图”；M4 增加南海诸岛插图（参照自然资源部“标准地图服务”公开样式自行绘制示意），在 README 记录此风险，由仓库所有者决定是否需要进一步处理 |
| R7 | geoBoundaries ADM2 为拼音名、2017 年区划，ADM1 有命名错误 | 选择器可读性 | 选择器以 `adm1 + where(lat/lng)` 为主，ADM2 名称为辅；`crosswalk/adm1-zh.yaml` 修正；编辑器可视化校对 |
| R8 | OpenFreeMap 在中国大陆访问不稳定 | 详细底图不可用 | 默认自建底图，详细底图为可选并自动回退 |
| R9 | 黄河古河道无开放矢量数据 | 精度有限 | 途经点人工编写 + 平滑，标“示意”；只表现大势（6 期） |
| R10 | 切片之间的变化不连续（快照模型） | “逐年”拖动时有跳变 | 显示“当前显示 xxx 年快照（适用区间）”；`relabels` 处理同疆域换名；后续可增加切片密度 |
| R11 | 地名“同名异地/同地异名”与治所迁移（如杭州隋初治余杭） | 溯源错配 | 匹配半径 + `present` 文本双重条件；人工 `remove` 修正；面板注明“治所曾在 xx”（`NameSpan.reason`） |
| R12 | 史实争议（各书年份不同） | 用户质疑 | `sources` 字段 + “数据：…”行可点击查看依据；优先正史地理志与 TGAZ |

---

## 16. 附录

### 16.1 切片清单（M1 必做标 ★，其余 M2）

| sliceId | 代表年 | validFrom–validTo | 标题 | 主要政权（须全部绘出） |
|---------|--------|-------------------|------|------------------------|
| ★bc0260 | 前260 | 前260–前221 | 战国·长平之战 | 秦、楚、齐、燕、赵、魏、韩、东周（小）、卫（小）；匈奴、东胡（示意） |
| ★bc0210 | 前210 | 前221–前206 | 秦·始皇三十七年 | 秦；匈奴、东胡/月氏（示意） |
| bc0195 | 前195 | 前206–前140 | 西汉初·诸侯王国 | 西汉（含诸侯王国 kind=core）、匈奴、南越、闽越、东瓯、卫氏朝鲜 |
| ★0002 | 2 | 前140–9 | 西汉·元始二年 | 西汉（含西域都护府 kind=tributary）、匈奴、乌孙、高句丽（小） |
| 0140 | 140 | 25–190 | 东汉·永和五年 | 东汉、北匈奴/鲜卑、羌（示意）、高句丽、夫余 |
| ★0262 | 262 | 220–280 | 三国·景元三年 | 魏、蜀汉、吴；鲜卑、高句丽、公孙氏已亡 |
| 0281 | 281 | 280–317 | 西晋·太康二年 | 西晋、鲜卑诸部、高句丽 |
| 0382 | 382 | 317–420 | 东晋十六国·前秦统一北方 | 东晋、前秦、吐谷浑、柔然（示意）、高句丽 |
| 0440 | 440 | 420–534 | 南北朝前期 | 刘宋、北魏、柔然、吐谷浑、北凉余部（高昌，示意） |
| ★0560 | 560 | 534–581 | 南北朝后期 | 陈、北周、北齐、西梁（后梁）、突厥、吐谷浑 |
| 0612 | 612 | 581–618 | 隋·大业八年 | 隋、东突厥、西突厥、吐谷浑、高句丽 |
| 0669 | 669 | 618–712 | 唐前期·总章二年 | 唐（含羁縻都护府 kind=tributary）、吐蕃、新罗 |
| ★0741 | 741 | 712–755 | 唐·开元二十九年 | 唐、吐蕃、南诏、渤海、后突厥/回纥、突骑施（示意）、新罗 |
| 0820 | 820 | 755–907 | 唐后期·元和十五年 | 唐、吐蕃、回鹘、南诏、渤海 |
| 0923 | 923 | 907–937 | 五代十国·前期 | 后梁/后唐（relabel 923）、晋→后唐、吴、吴越、闽、楚、南汉、前蜀、荆南、契丹（辽）、岐（示意） |
| ★0947 | 947 | 937–951 | 五代十国·后汉 | 后汉（relabel：937–947 为后晋）、辽、南唐、吴越、楚、南汉、后蜀、南平（荆南）、大理；闽（relabel/拆分：945 前存在，需在 937–945 子区间另做切片 0940 时补充） |
| ★0955 | 955 | 951–960 | 五代十国·后周显德二年 | 后周、北汉、辽、南唐、吴越、后蜀、南汉、南平、武平（湖南）、清源军（漳泉，示意）、大理 |
| 1000 | 1000 | 979–1038 | 北宋·咸平三年 | 北宋、辽、大理、党项（定难军，示意）、交趾 |
| ★1111 | 1111 | 1038–1127 | 北宋·政和元年 | 北宋、辽、西夏、大理、吐蕃诸部（唃厮啰）、西州回鹘、喀喇汗（示意）、高丽 |
| ★1142 | 1142 | 1127–1206 | 南宋·绍兴十二年（绍兴和议） | 南宋、金、西夏、大理、西辽、蒙古诸部（示意）、吐蕃诸部 |
| 1250 | 1250 | 1206–1279 | 南宋·蒙古 | 南宋、蒙古、大理（1253 亡，relabel） |
| 1330 | 1330 | 1279–1368 | 元·至顺元年 | 元、察合台汗国（邻国，示意） |
| 1433 | 1433 | 1368–1500 | 明前期·宣德八年 | 明、北元/鞑靼、瓦剌、帖木儿（邻国）、朝鲜、安南 |
| 1582 | 1582 | 1500–1644 | 明·万历十年 | 明、鞑靼（土默特等）、瓦剌、建州女真（羁縻）、朝鲜 |
| 1662 | 1662 | 1644–1683 | 清初·南明与明郑 | 清、南明（永历，1662 亡，relabel）、明郑（台湾）、准噶尔、喀尔喀 |
| ★1820 | 1820 | 1683–1880 | 清·嘉庆二十五年 | 清 |
| 1911 | 1911 | 1880–1912 | 清末·宣统三年 | 清 |

说明：`★` 为 M1 的 11 个切片（允许在 M1 中先把 validFrom/validTo 扩大以覆盖全时段，M2 再细分）。M1 中若某年份不落入任何 ★ 切片，取最近的更早切片并显示“近似”角标。

### 16.2 一级政区数据（M2）
- `0741`：十五道（见 AC-2.4）。
- `1111`：北宋二十四路（京畿路、京东东路、京东西路、京西南路、京西北路、河北东路、河北西路、永兴军路、秦凤路、河东路、淮南东路、淮南西路、两浙路、江南东路、江南西路、荆湖南路、荆湖北路、成都府路、潼川府路、利州路、夔州路、福建路、广南东路、广南西路——以政和年间为准，具体以史料校订）。
- `1582`：两京（京师/北直隶、南京/南直隶）十三布政使司 + 辽东都司等。
- `1820`：内地十八省 + 盛京/吉林/黑龙江将军辖区 + 内外蒙古、青海、西藏、新疆（伊犁将军）。

### 16.3 M1 城市清单与核心名称（溯源 YAML 最低要求，年份以史料核对为准）

| placeId | 今名 | 州府级名称序列（至少包含） | 县级（至少包含） |
|---------|------|---------------------------|------------------|
| xian | 西安 | 内史/京兆尹 → 雍州/京兆郡 → 京兆府 → 奉元路 → 西安府 | 长安县 |
| luoyang | 洛阳 | 三川郡 → 河南郡/河南尹 → 洛州 → 河南府 | 洛阳县 |
| kaifeng | 开封 | 陈留郡 → 汴州 → 开封府 → 汴梁路 → 开封府 | 浚仪/开封县、祥符县 |
| nanjing | 南京 | 秣陵 → 建业 → 建康 → 蒋州/江宁 → 升州 → 江宁府 → 建康府 → 集庆路 → 应天府 → 江宁府 | 江宁县、上元县 |
| hangzhou | 杭州 | 会稽郡 → 吴郡 → 杭州 → 余杭郡 → 杭州 → 临安府 → 杭州路 → 杭州府 | 钱唐县 → 钱塘县 |
| beijing | 北京 | 广阳郡/燕国 → 幽州 → 南京析津府（辽）→ 中都大兴府（金）→ 大都路 → 北平府 → 顺天府 | 蓟县 → 宛平、大兴 |
| chengdu | 成都 | 蜀郡 → 益州 → 成都府 → 成都路 → 成都府 | 成都县 |
| yangzhou | 扬州 | 广陵郡 → 吴州 → 扬州 → 扬州路 → 扬州府 | 广陵县、江都县 |
| suzhou | 苏州 | 会稽郡 → 吴郡 → 苏州 → 平江府 → 平江路 → 苏州府 | 吴县 |
| guangzhou | 广州 | 南海郡 → 广州 → 兴王府（南汉）→ 广州 → 广州路 → 广州府 | 番禺县、南海县 |
| wuhan | 武汉 | 江夏郡 → 鄂州 → 武昌路 → 武昌府；汉阳军/汉阳府 | 江夏县、汉阳县 |
| changsha | 长沙 | 长沙郡/长沙国 → 潭州 → 长沙府 | 临湘县 → 长沙县 |
| fuzhou | 福州 | 闽中郡 → 建安郡/晋安郡 → 泉州（唐初）→ 闽州 → 福州 → 福州路 → 福州府 | 东冶/侯官县、闽县 |
| taiyuan | 太原 | 太原郡 → 并州 → 太原府 → 冀宁路 → 太原府 | 晋阳县、阳曲县 |
| datong | 大同 | 雁门郡/代郡 → 平城（北魏都）→ 云州 → 西京大同府（辽）→ 大同路 → 大同府 | 平城县、大同县 |
| handan | 邯郸 | 邯郸郡 → 赵国 → 洺州/磁州 → 广平府 | 邯郸县 |
| anyang | 安阳 | 邺（魏郡）→ 相州 → 彰德府 | 安阳县 |
| xiangyang | 襄阳 | 南郡 → 襄阳郡 → 襄州 → 襄阳府 | 襄阳县 |
| jingzhou | 荆州 | 南郡 → 荆州 → 江陵府 → 中兴路 → 荆州府 | 江陵县 |
| dunhuang | 敦煌 | 敦煌郡 → 瓜州/沙州 → 沙州路 → 安西州/敦煌县 | 敦煌县 |

（表中为整理目标，用于 e2e 的只有 AC-1.10、1.11 列出的杭州、南京；其余城市测试只断言“名称数 ≥ 4 且时间有序”。）

### 16.4 政权 id 命名表（M1 至少包含）
`qin, chu, qi, yan, zhao, wei-warring, han-warring, eastern-zhou, wey, xiongnu, donghu, western-han, eastern-han, cao-wei, shu-han, eastern-wu, xianbei, goguryeo, northern-zhou, northern-qi, chen, western-liang, tujue, tuyuhun, tang, tibet-tubo, nanzhao, bohai, later-han-5d, later-jin-5d, later-zhou, northern-han, southern-tang, wu-yue, later-shu, southern-han, jingnan, chu-ma, wuping, qingyuan, dali, liao, northern-song, western-xia, gusiluo, gaochang-uyghur, kara-khanid, goryeo, southern-song, jin-jurchen, western-liao, mongol-tribes, qing`

（显示名：秦、楚、齐、燕、赵、魏、韩、东周、卫、匈奴、东胡、西汉、东汉、魏、蜀汉、吴、鲜卑、高句丽、北周、北齐、陈、西梁、突厥、吐谷浑、唐、吐蕃、南诏、渤海、后汉、后晋、后周、北汉、南唐、吴越、后蜀、南汉、南平、楚、武平、清源军、大理、辽、北宋、西夏、唃厮啰、高昌回鹘、喀喇汗、高丽、南宋、金、西辽、蒙古诸部、清。）

> 注意显示名重复（战国“魏”与曹魏、战国“楚”与马楚）：图例按 `name` 显示，tooltip 与面板显示“曹魏（220–266）”等全称，`altNames` 中给出。e2e 断言“蜀（蜀汉）”时匹配 `name` 或 `altNames`。

---

*文档结束。实现顺序见 `docs/TASKS_FOR_OPENCODE.md`。*
