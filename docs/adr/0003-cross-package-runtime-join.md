# ADR 0003：跨包派生值的运行时连接

- 状态：已接受
- 日期：2026-10-22
- 相关任务：M1 1.1、1.6；DATA §1.2、§4；TASKS B6

## 背景

`eras` 包由 DDBC 月表派生事件日期，`admin` 包由政区单元 dissolve 出手绘疆域的
替代面。若构建脚本把这些派生值写进 `core`，就会把不同许可的数据合并到同一个发布
文件：`core` 是 CC BY-NC 4.0，`eras` 是 CC BY-SA 4.0，`admin` 是 CC BY-NC-SA 4.0。
DATA §1.2 已决定：构建期派生值不得跨包写入，跨包关联只在客户端运行时按 id 连接。

## 决定

1. **事件日期**：`eras/event-dates.json` 以实体 id 为键，值为
   `{ jdn: number; gregorian: string; sources: SourceRef[] }`。`gregorian` 使用
   ISO 风格的扩展年份（如 `-0221-03-01`、`0960-02-04`），客户端按 JDN 换算后显示。
   `core` 中人工录入的 `jdn` 仍须在 `sources` 写明非 DDBC 的依据。
2. **手绘疆域裁剪**：`admin/hand-piece-clip.json` 以 `TerritoryPiece` id 为键，值为
   `{ action: 'hide' | 'clip'; clipBy?: string[] }`。`clipBy` 列出接管该区域的
   units-dissolve piece id。客户端据此隐藏或裁剪对应的 `core` 手绘 piece。
3. 两个文件分别属于 `eras` 与 `admin` 包，随各自包的 `SOURCES.json` 发布；它们不
   复制进 `core`，也不改变 `core` 记录的 `vf`/`vt`。
4. `scripts/build/regimes.ts` **不得读取 admin 产物**，不得据此改写 `core` 的
   `vf`/`vt`；`core` 手绘 piece 的年份只按政权兴亡与手绘依据填写。
5. 客户端只按 id 做运行时叠加：`core` 手绘层与 `admin` dissolve 层不合并几何。

## 类型

`schema/types.ts` 定义 `EraEventDates` 与 `HandPieceClip`，并通过
`npm run schema:gen` 生成 `schema/EraEventDates.schema.json` 与
`schema/HandPieceClip.schema.json`。

## 后果

- 各包许可保持独立，运行时叠加属于汇编，不构成跨许可改编。
- 构建顺序可以独立：`eras` / `admin` 的构建不需要彼此读取，也不会写 `core`。
- 客户端需在加载实体后按 id 查询这两个映射；缺失映射时保持原手绘 piece 与原始日期。
