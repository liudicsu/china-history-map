# ADR 0006：个人本地使用与许可门禁移除

- 状态：部分被后续决定取代（Pages 公开部署）
- 日期：2026-10-24；Pages 相关条目于 2026-12-05 被所有者公开部署决定覆盖
- 相关任务：M1 personal-local-ci；DATA §1、§1.2、§3.3、§3.4；`scripts/validate/licenses.ts`

## 背景

本仓库此前按“公开发布的汇编网站”设计：按来源许可分包，`licenses.ts` 依据 DATA §1.2 的兼容矩阵拒绝 PRIVATE、FORBIDDEN、GPL、UNKNOWN、Academic Use Only、EULA 等来源，禁止 `data-private/` 进入构建 import 图，并禁止 CHGIS 作为发布产物的依据。部署路线为 GitHub Pages。

所有者于 2026-10-24 决定：本项目**仅供用户个人本地使用，不分发**，GitHub Pages 部署移除。继续用许可类别拒绝数据会阻断谭其骧《中国历史地图集》、CHGIS、TGAZ、Cliopatria、historical-basemaps 等来源的几何与属性进入本地构建，已不符合使用方式。

## 决定

1. 本仓库仅供所有者个人本地使用，不对外分发；GitHub Pages 部署不再保留。
2. 许可类别（`classifyLicense`）仍保留，用于署名、报告与来源说明，但**不再作为拒绝数据的门禁**：
   - 不再因 PRIVATE / FORBIDDEN / GPL / UNKNOWN / Academic Use Only / EULA 报错；
   - 不再因包许可矩阵不兼容、NC/SA/ODbL 同包或 `tracedFrom: osm` 出现在非 `osm` 包报错；
   - 不再检查 GPIH release clearance；
   - 删除 `checkChgisEvidence`，CHGIS 可作为本地构建的依据；
   - 构建模块可以引用 `data-private/`。
3. 保留来源记录与学术溯源要求：每个来源对象必须有非空 `id` 与非空 `license`；缺少 `sources`、来源未在 `SOURCES.json` 登记、二进制产物缺旁注仍报错。`LICENSE.md` 首行 SPDX 与署名一致性检查保留，但属于元数据检查，不构成数据拒绝。
4. 手绘疆域的 `tracedFrom` 允许集合扩展为：`naturalearth`、`hydrosheds`、`pd-historic-map`、`dem-hillshade`、`tan-atlas`、`chgis`、`cliopatria`、`historical-basemaps`。schema 与 `scripts/validate/schema.ts` 同步；手绘 piece 仍必须填写 `sources[0].tracedFrom`。
5. 学术规则不变：不得伪造引文、页码、坐标或 sha256；置信度与来源字段照旧填写。

## 后果

- 个人本地构建可以使用此前被许可门禁拒绝的来源，减少为公开发布而做的裁剪与替代。
- 仓库不再提供公开发布合规保证；若将来恢复分发，必须重新引入许可评估，并复核本 ADR 的决定。
- 来源与 `tracedFrom` 记录仍是数据质量的一部分，缺失时构建会失败。
- 许可矩阵保留在 DATA §1.2 作为来源记录与署名参考，不再作为门禁执行。

## 后续覆盖（2026-12-05）

所有者在被告知 github.io 为公开站点、上线会把谭图 / CHGIS 等相关资料公开后，明确选择「公开部署到 GitHub Pages」。因此：

1. 本 ADR 第 1 条中「GitHub Pages 部署不再保留」被覆盖；允许恢复 `.github/workflows/pages.yml`，将 `BUILD_KIND=release` 的站点发布到 `https://liudicsu.github.io/china-history-map/`。
2. 第 2–5 条关于本地构建可用谭图 / CHGIS 等来源、不再以许可类别拒绝数据的决定**仍然有效**；公开站点与本地构建使用同一套已接受的数据口径，不因此重新打开许可拒绝门禁。
3. 若需再次改为仅本地、或收紧对外分发，须另开 ADR 明确撤销本次覆盖。
