# ADR 0004：纪年（eras 包）的 id 规则与冻结

- 状态：已接受（lead 决定，PR #8 第 9 条，2026-10-22）
- 日期：2026-10-22
- 相关任务：M1 1.1；DATA §0、§5

## 背景

`eras` 包从 DDBC 时间规范库全量导入纪年，另有少量 DDBC 没有的纪年（大理、刘豫齐、东夏等）
由 `data-src/eras/overrides.yaml` 的 `add-era` 人工补入，日期依陈垣《二十史朔闰表》。
其他包、URL 和用户收藏都会按 id 引用纪年，所以 id 必须稳定。

## 决定

1. 来自 DDBC 的条目用上游数字 id：`era:ddbc-<t_era.id>`、`ruler:ddbc-<t_emperor.id>`、
   `regime:ddbc-<t_dynasty.id>`。上游 id 固定在 `scripts/fetch/ddbc-time.ts` 所锁定的提交上。
2. 非 DDBC 的新增纪年一律为 `era:local-<slug>`，其君主为 `ruler:local-<slug>`。
   `slug` 写在 `add-era` 条目的 `era.slug` 中，形如 `^[a-z0-9]+(-[a-z0-9]+)*$`，在文件内唯一。
   新增政权的 id 须符合 `schema/ids.registry.json` 的 `regime` 规则。
   `scripts/build/eras-overrides.ts` 的门禁检查以上各项。
3. **id 一经发布永不更改**，也不复用。条目更名、改隶政权、改起止都只改字段，不改 id。
   确需废弃的条目保留 id 并另作标注，不得把旧 id 分给别的纪年。
   升级 DDBC 提交时，若上游 id 的含义改变，须写新 ADR 说明映射，不得静默改号。
4. `era:` 与 `ruler:` 前缀暂未写入 `schema/ids.registry.json`（schema 已冻结，改动须另走 ADR）；
   在此之前由 eras 的门禁和测试负责约束。
