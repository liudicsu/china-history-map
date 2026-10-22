# ADR 0001：冻结 `schema/`

- 状态：已接受
- 日期：2026-10-22
- 相关任务：M0 0.6

## 背景

数据模型是所有构建脚本、校验门禁、前端面板与测试的共同契约。若各 agent 各自定义字段，合并时会出现同名字段语义漂移、ID 冲突和 JSON Schema 与 TypeScript 类型不一致。`docs/DATA.md` §0 已给出 ID 规则，§2–§10 已给出完整实体字段。

## 决定

1. `schema/types.ts` 是数据模型的唯一事实来源，逐条对应 `DATA.md` §2–§10；`schema/enums.ts` 提供冻结枚举，`schema/geojson.ts` 提供最小本地 GeoJSON 类型，避免引入 `@types/geojson`。
2. `schema/` 自本 ADR 起冻结为 **v1**。任何字段增删、改名、类型收紧或 ID 规则变化，都必须新增一份 ADR，并同步升级 `schema/ids.registry.json` 的 `version`。
3. 实体 ID 按 `DATA.md` §0 执行，由 `schema/ids.registry.json` 定义前缀正则，`schema/ids.ts` 提供 `isValidId()` / `idPrefix()`。
4. JSON Schema 一律由 `schema/types.ts` 通过 `npm run schema:gen`（`ts-json-schema-generator`）生成，不手工编辑 `schema/*.schema.json`。生成结果使用 2 空格缩进并以换行结尾。
5. `EntityBase.aiGenerated` 的类型固定为字面量 `true`，即所有内容实体必须声明 AI 生成；校验门禁据此拒绝缺失或 `false`。
6. 每包 `SOURCES.json` 使用 `SourcesRecord` / `SourcesJson` 结构与固定 `PackageId`、`LICENSE_BY_PACKAGE` 映射。

## 后果

- 消费者可依赖稳定的类型、枚举和 ID 正则；跨包数据可在同一套 ajv 校验下流转。
- 修改模型需要 ADR、类型改动和重新生成 JSON Schema，成本略高，但可避免静默破坏。
- 新增实体类型必须同时更新 `DESIGN.md` §3.1 对应的 `EntityType` 枚举与 `ids.registry.json`，并重新生成 Schema。
