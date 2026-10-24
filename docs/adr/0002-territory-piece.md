# ADR 0002：`TerritoryPiece` 来源、审核与年份字段

- 状态：已接受
- 日期：2026-10-22
- 相关任务：M0 0.6 / 0.7，DATA §2、§4，TASKS 0.7、2.11

## 背景

ADR 0001 已把 `TerritoryPiece` 定为按 `source` 判别的联合类型，并固定了
`hand-drawn → core`、`units-dissolve → admin` 的包归属。但该联合类型没有继承
`EntityBase`，因此缺 `id`、`sources`、`method`、`aiGenerated`、`review` 与年内日期
字段；手绘疆域恰恰是最需要逐片来源和审核的对象，现有 licenses、ai-label、refs
门禁都覆盖不到它。DATA §1.2 同时规定 core 中的手绘几何必须写明描摹底图，且构建期
派生值不得写进 core。

## 决定

1. 新增 `TerritoryPieceBase`，两个分支共用以下字段：
   `id`、`type: 'territory-piece'`、`regimeId`、`vf`、`vt`、`startJdn?`、`endJdn?`、
   `subYear?`、`confidence`、`method`、`sources`、`aiGenerated: true`、`review?`。
2. `TerritoryPiece` 为两个完整接口的联合（二者都继承 `TerritoryPieceBase`）：
   - `HandDrawnTerritoryPiece`：`source: 'hand-drawn'`、`method: 'hand-drawn'`、
     `geomRef.pkg: 'core'`。`sources[0].tracedFrom` 必填，且只能是
     `naturalearth | hydrosheds | pd-historic-map | dem-hillshade`；
     个人本地疆域骨架另允许 `chgis-v6`，以及后续的 `tan-atlas`（见下）。
   - `UnitsDissolveTerritoryPiece`：`source: 'units-dissolve'`、
     `method: 'algorithmic'`、`geomRef.pkg: 'admin'`。
3. `SourceRef` 增加可选 `tracedFrom`，类型为 `TracedFrom | 'osm'`。保留 `'osm'` 是为了
   让 licenses 门禁能识别并拒绝非 osm 包中的 OSM 描摹；手绘 piece 的允许值限制由
   `scripts/validate/schema.ts` 在 ajv 之后做自定义检查。**2026-10-24 补充**：`TracedFrom`
   在原有四个底图之外加入 `chgis-v6` 与 `tan-atlas`，用于个人本地构建的疆域骨架；
   CHGIS/Tan 许可拒绝门禁不再作用于这类 piece，但仍要求 `sources` 记录 id 与 license。
4. 当 `vf === vt` 时 `subYear` 必须为 `true`；`Regime` 的 `start === end` 同样处理。
   该跨字段规则同样在 `scripts/validate/schema.ts` 中于 ajv 之后检查。
5. core 中的 `HistDate.jdn`、`Regime.startJdn/endJdn`、`TerritoryPiece.startJdn/endJdn`
   只能人工录入，`sources` 必须写明非 DDBC 的日期依据（原典日期 + 公版历表）；
   构建脚本不得生成这些值，DDBC 派生日期只能写进 `eras` 包。
6. 记录与几何同包存放：`core/territory-hand.json` + `core/territory-hand.pmtiles`，
   `admin/territory-units.json` + `admin/territory-units.pmtiles`。两层只在运行时叠加，
   不合并成一个几何；`admin/hand-piece-clip.json` 只供客户端隐藏或裁剪手绘 piece。
7. 生成 JSON Schema 时若 `ts-json-schema-generator` 无法表达交叉类型，则采用本 ADR
   的两个完整接口联合；实际实现即为此形式，`npm run schema:gen` 生成
   `schema/TerritoryPiece.schema.json`。

## 后果

- licenses、ai-label、refs 门禁现在能扫描到手绘与 dissolve 两类 territory piece。
- 手绘 piece 的来源与描摹底图成为必填，`tracedFrom: osm` 在 core 中会被拒绝。
- 年内政权/片段的 `subYear` 约束由 schema 门禁强制执行，避免地图把 `[1207, 1207)`
  显示为空区间。
