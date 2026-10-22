# 舆图千年 · 交互式中国历史地图

一个用地图学历史的站点：以现代地理为底、以县为最小单元、从商到清，面向自学者与历史爱好者，任何一个地方、任何一年都能回答“它叫什么、归谁管、周围河渠关隘怎样、经济与军事上意味着什么、从这里去别处怎么走”，并且每个答案都标明来源和可信度。

- **五个任务模式**：查地方 · 看时期 · 跟专题 · 算路线 · 对比。全站共用一个时间游标，公元纪年与传统纪年（年号、帝王纪年、并立政权年号、年中改元）双显示。
- **逐县交互**：每个县、州府都可以悬停、选中和搜索，配有名称谱系泳道、上级阶梯图、边界缩略图序列，并提示同名异地。
- **河渠、长城、关隘**：分期绘制黄河改道、湖泊与海岸线变迁、历代运河（附开凿年表）；长城按修筑期分段；关隘可用 3D 地形和剖面查看。
- **路线、经济、环境**：分时代的路网用于路线估算；提供漕运流图、户口、财政、物价卡（多种方法给出区间）、气候与灾害的联动图表。
- **学习闭环（轻量）**：一门课 + 三种地图测验（此地此年属谁、此年此地叫什么、拖到某年）+ 本地进度与笔记。
- **全部文字内容由 AI 生成**，逐条对照所列出处核对，页面标注“AI 生成”。

> 状态：设计 v2.3 完成（用户决定 D1–D8 与两轮复审已纳入，未决项见 docs/research/GAP_RESOLUTION.md 第三节），待实现。**首个版本（MVP）只做 907–1279**（五代十国 → 宋辽夏金 → 蒙元统一前）；V1 覆盖商至 1911；1912 至今为之后的 P2 阶段。
>
> - 实现方从这里开始：[docs/TASKS_FOR_OPENCODE.md 的 Start here](docs/TASKS_FOR_OPENCODE.md#start-here先读这一节)
> - 产品、交互与架构：[docs/DESIGN.md](docs/DESIGN.md)
> - 数据来源、许可、模型与流水线：[docs/DATA.md](docs/DATA.md)
> - 调研原文：[docs/research/](docs/research/README.md)
> - 实施任务与验收：[docs/TASKS_FOR_OPENCODE.md](docs/TASKS_FOR_OPENCODE.md)
> - 用语规范：[docs/STYLE_GUIDE.md](docs/STYLE_GUIDE.md)

## 技术栈

Vite + React + TypeScript + MapLibre GL JS 6.x。矢量数据用 PMTiles，地形用 raster-dem，计算放在 Web Worker 里。纯静态站点，只部署在 GitHub Pages，不需要 API Key，不使用第三方底图。

### 干净检出后先构建数据

干净检出（`git clone` 或 `git clean -xfd`）后必须先构建数据，再跑检查：

```bash
npm ci
npm run data:fetch && npm run data:build
npm run check
```

- 原因：`npm run check` 含 `data:validate`，其门禁（引文原文、纪元包、底图图层）读取
  `data-raw/` 下载的原始数据与 `public/data/`、`data-build/` 的构建产物；两者都在
  `.gitignore` 中、从不入库。
- `data:fetch` 需要联网；`data:build` 需要 `bash scripts/setup-tools.sh` 安装的
  固定版本 tippecanoe / pmtiles。

## 许可

- **代码**：[MIT](LICENSE)。
- **数据**：站点是多个数据包的汇编，各包分别按其来源许可发布，不在源数据层合并。详见 [docs/DATA.md §1](docs/DATA.md#1-数据包与许可分层)。
  - `core`：CC BY-NC 4.0（含现代底图：geoBoundaries CHN ADM2〔PDDL〕与 Natural Earth 中国视角〔PD〕加工）
    - 现代国界、省界与县积木来自 geoBoundaries CHN ADM2（gbOpen，锁定提交 `9469f09`，数据标 PDDL 1.0）。署名：**geoBoundaries (CC BY 4.0, Runfola et al. 2020)**；**原始数据：国家测绘地理信息局 1:400 万基础地理数据**。上游授权链存疑，所有者已决定接受此风险（[DATA §13 L10](docs/DATA.md#13-待办许可函与开放问题)）；上游元数据与 CITATION 存档于 `data-src/basemap/upstream/geoboundaries-chn-adm2/`。
    - 海岸线、湖泊、河流、邻国面与南海断续线 9 段来自 Natural Earth 5.1.1（公有领域）。
  - `admin`：CC BY-NC-SA 4.0（派生自 TGAZ / CBDB）
  - `eras`：CC BY-SA 4.0（派生自 DDBC 時間規範資料庫〔CC BY-SA 3.0〕，依其第 4(b) 条以 4.0 发布）
  - `osm`：ODbL 1.0（© OpenStreetMap contributors；只含长城、运河、水体几何，不含行政边界）
  - `econ-sa`：CC BY-SA 4.0
  - `econ-nc`：CC BY-NC-SA 4.0
  - 各包只在浏览器中叠加显示，不合并成同一数据文件；能否合并的矩阵见 [DATA §1.2](docs/DATA.md#12-许可兼容矩阵与-odbl-决定d62026-10-22)。
  - 地形：© Mapterhorn · Copernicus GLO-30 © DLR/Airbus，EU & ESA
- CHGIS V6 等受 EULA 约束的数据不会公开再分发，只在构建期内部用于校验。
- 历史边界、县界和古河道大多是推定、算法生成或示意，不代表精确界线。现代国界按中国标准地图画法绘制（含南海诸岛附图、台湾省、钓鱼岛、藏南、阿克赛钦）。本站未送审、无审图号，部署在境外 GitHub Pages（见 DESIGN §17）。
