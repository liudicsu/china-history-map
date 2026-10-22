# 舆图千年 · 交互式中国历史地图

在现代地图上拖动时间轴，看朝代疆域、政区与地名如何随时间演变：

- **时间轴**：从战国到清末，逐年拖动或播放，分裂时期（三国、南北朝、五代十国、宋辽夏金……）所有并存政权同屏分色显示；黄河改道等山川变化同步呈现。
- **地区溯源**：点击任意地点，用时间泳道与名称卡片查看它历代的名称、所属政权与上级政区（如 钱唐 → 钱塘 → 杭州 → 临安府 → 杭州府）。
- **古今对比**：历史图层半透明叠加现代底图；卷帘拖动、左右并排、疆域得失差异对比。

> 状态：设计完成，待实现。设计文档见 [docs/DESIGN.md](docs/DESIGN.md)，实施任务见 [docs/TASKS_FOR_OPENCODE.md](docs/TASKS_FOR_OPENCODE.md)。

## 技术栈
Vite + React + TypeScript + MapLibre GL JS，纯静态站点，部署于 GitHub Pages，无需任何 API Key。

## 许可
- 代码：[MIT](LICENSE)。
- 数据：各数据层许可不同（Natural Earth 为公有领域；geoBoundaries 为 PD/PDDL；派生自 CHGIS/TGAZ 的地名与疆域数据为 **CC BY-NC 4.0，仅限非商业使用**）。详见 [docs/DESIGN.md 第 3 节](docs/DESIGN.md#3-数据来源与许可策略重点)。
- 历史边界均为示意，不代表精确界线，亦非标准地图。
