# ADR 0005：Claim 的取值方式枚举 `method`

- 状态：已接受（lead 决定，2026-10-22 23:57 第 2 条）
- 日期：2026-10-23
- 相关任务：M0 0.7、M1 1.1；DATA §2、DESIGN §19.1

## 背景

数字门禁（`scripts/validate/numbers.ts`，DATA §2）要求每个带数值的声明都能回答“这个数是怎么来的”，
即对象本身、其父实体或 `valueMetric` 中必须注明 `method`。`schema/Claim` 此前没有 `method` 字段，
于是 eras 包在 `src/lib/era/index.ts` 里私设了 `EraClaim = Claim & { method: Method }`，
借用几何的 `METHOD` 枚举来表达纪年声明的取值方式；其他包的 `Claim` 没有任何合法位置写这个字段，
只能绕过 schema 或触发数字门禁报错。`schema/` 已由 ADR 0001 冻结为 v1，改字段必须新增 ADR 并升级版本号。

## 决定

1. `schema/enums.ts` 新增独立于几何 `METHOD` 的枚举：
   `CLAIM_METHOD = ['recorded', 'derived', 'estimated', 'pd-historic-map']`（类型 `ClaimMethod`），含义：
   - `recorded`：原典直接记载；
   - `derived`：由记载推算（如干支换算、历表推步）；
   - `estimated`：估计值；
   - `pd-historic-map`：依公版古地图描摹/量取。
2. `schema/types.ts` 的 `interface Claim` 在 `school` 之后新增**可选**字段
   `method?: ClaimMethod`；字段可选，因此既有 Claim 不带 `method` 仍然合法，
   JSON Schema（`schema/*.schema.json`）由 `npm run schema:gen` 重新生成。
3. 该枚举只描述声明值的取值方式，与几何/实体的 `METHOD`（`recorded`/`estimated`/
   `modern-reconstruction`/`algorithmic`/`hand-drawn`）互不混用，两者取值集合不同、语义不同。
4. 依 ADR 0001 第 2 条，`schema/ids.registry.json` 的 `version` 由 1 升为 2（schema v1 → v2）。
5. eras 包的私有扩展 `EraClaim` 删除，`EraYearClaims.claims` 直接用 `Claim[]`；
   `scripts/build/eras-claims.ts` 的输入仍**强制**要求 `method`（校验改为对 `CLAIM_METHOD` 取值），
   违例报错“method 非法或缺失”不变。

## 影响

- 数字门禁仍要求数值型声明注明 `method`；eras 的纪年 claims 继续必填，只是取值从几何 `METHOD`
  收敛为 `ClaimMethod`。
- 所有包的 `Claim` 都可以在 schema 内表达取值方式，不必再各自扩展类型；既有数据无需改动。
- 消费者需注意 `Claim.method` 与 `EntityBase.method`（几何 `METHOD`）是两个不同字段；
  混用取值（如 `hand-drawn`）会被 schema 或 eras 门禁拒绝。
- `schema/` 进入 v2；后续字段变更仍须新增 ADR 并继续递增 `ids.registry.json` 的 `version`。
