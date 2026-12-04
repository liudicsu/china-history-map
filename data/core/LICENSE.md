SPDX-License-Identifier: CC-BY-NC-4.0

# core 数据包许可

本目录（`public/data/core/`）发布的现代底图（`basemap.pmtiles`）以
**知识共享 署名—非商业性使用 4.0 国际（CC BY-NC 4.0）** 发布：
https://creativecommons.org/licenses/by-nc/4.0/

## 数据来源

- Natural Earth 5.1.1（公有领域）
- geoBoundaries CHN ADM2（标 PDDL-1.0）
- 本站自建岛屿面：依中国政府公布的领海基线声明中的基点连成
- 中华人民共和国政府领海基线声明（政府声明）：本项目只取声明原文中的基点名称、序号与经纬度（事实与名录），不使用、不复制任何地图图像。
- 福建省民政厅公布的行政区划名录文本：本项目只取名录原文中的行政区划名称与代码（金门县 350527 属泉州市，事实与名录），不使用、不复制任何地图图像。

本包依 DATA §1 / §1.2 作为 core 包发布。

## 署名

- geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据
- Natural Earth（公有领域，v5.1.1）

## 疆域层（`territory-hand.pmtiles` / `territory-hand.json`，PR10）

- 由 `scripts/build/regimes.ts` 从 `data-src/regimes/` 手绘 piece、缺数据标记、都城点与部族地区构建；只读 core 来源，不读 admin（`admin/hand-piece-clip.json` 仅在客户端运行时合成）。
- 都城点坐标：Wikidata（CC0 1.0）条目 P625，按 revision 锁定；年代依据为公有领域史籍原文（维基文库冻结版本）。
- 手绘 piece 只允许描自 Natural Earth、HydroSHEDS、公有领域古地图（杨守敬《历代舆地图》观海堂刻本，经 Wikimedia Commons）与 DEM 晕渲；不描任何有版权的地图。
