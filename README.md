# 舆图千年 · 交互式中国历史地图

一个用地图学历史的站点：以现代地理为底、以县为最小单元、从商到清，任何一个地方、任何一年都能回答“它叫什么、归谁管、周围河渠关隘怎样、经济与军事上意味着什么、从这里去别处怎么走”，并且每个答案都标明来源和可信度。

- **五个任务模式**：查地方 · 看时期 · 跟专题 · 算路线 · 对比。全站共用一个时间游标，公元纪年与传统纪年（年号、帝王纪年、并立政权年号、年中改元）双显示。
- **逐县交互**：每个县、州府都可以悬停、选中和搜索，配有名称谱系泳道、上级阶梯图、边界缩略图序列，并提示同名异地。
- **河渠、长城、关隘**：分期绘制黄河改道、湖泊与海岸线变迁、历代运河（附开凿年表）；长城按修筑期分段；关隘可用 3D 地形和剖面查看。
- **路线、经济、环境**：分时代的路网用于路线估算；提供漕运流图、户口、财政、物价卡（多种方法给出区间）、气候与灾害的联动图表。
- **学习层**：课程、地图交互测验、本地笔记、分享图、课堂演示模式。

> 状态：设计 v2 完成，待实现。
> - 产品、交互与架构：[docs/DESIGN.md](docs/DESIGN.md)
> - 数据来源、许可、模型与流水线：[docs/DATA.md](docs/DATA.md)
> - 调研原文：[docs/research/](docs/research/README.md)
> - 实施任务与验收：[docs/TASKS_FOR_OPENCODE.md](docs/TASKS_FOR_OPENCODE.md)

## 技术栈
Vite + React + TypeScript + MapLibre GL JS 6.x。矢量数据用 PMTiles，地形用 raster-dem，计算放在 Web Worker 里。纯静态站点，不需要 API Key。

## 许可
- **代码**：[MIT](LICENSE)。
- **数据**：站点是多个数据包的汇编，各包分别按其来源许可发布，不在源数据层合并。详见 [docs/DATA.md §1](docs/DATA.md#1-数据包与许可分层)。
  - `core`：CC BY-NC 4.0
  - `admin`：CC BY-NC-SA 4.0（派生自 TGAZ / CBDB）
  - `eras`：CC BY-SA 3.0（派生自 DDBC 時間規範資料庫）
  - `osm`：ODbL 1.0（© OpenStreetMap contributors）
  - `econ-sa`：CC BY-SA 4.0
  - `econ-nc`：CC BY-NC-SA 4.0
  - 地形：© Mapterhorn · Copernicus GLO-30 © DLR/Airbus，EU & ESA
- CHGIS V6 等受 EULA 约束的数据不会公开再分发，只在构建期内部用于校验。
- 历史边界、县界和古河道大多是推定、算法生成或示意，不代表精确界线。本站不是标准地图。面向公众正式发布前，需要先通过合规门禁（见 DESIGN §17）。
