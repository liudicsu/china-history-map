# ADR 0007：各时期均以中国权威资料为准

- 状态：已接受（所有者决定，2026-10-25，经牵头方转达）
- 日期：2026-10-25（生效日）；2026-10-27 补第 7 条（谭图面组装优先级，TR-40）
- 取代：DESIGN §19.1 原第 1 条「国际学界共识」优先、原第 3 条「1912 年后」才以国内权威来源为准，以及 §21 D3 行「国际共识 → 中国大陆主流 → 多说并列；1912 后用国内权威来源」（下称「旧规则」：1912 年前以国际学术共识为先）
- 相关：DESIGN §19.1、§19.4、§20、§21；DATA §2（`Claim`）；STYLE_GUIDE §3；ADR 0005（`Claim.method`）；`docs/review/cn-authority-audit.md`

## 背景

旧规则把 1912 年前的口径分为两步：先看国际通行参考（§19.4 甲组）与中国大陆主流著作是否一致，
一致则「直接采用」；1912 年后才以国内权威来源为准。所有者 2026-10-25 决定废止这一分段：
凡来源冲突、或可能触及中国法规（领土、边界、地名、政权定性）之处，**任何时期**都以中国权威资料为准。

## 决定

1. **规则**：自 2026-10-25 起，所有时期（含 1912 年前）的名称、年代、隶属、疆域归属、地名、政权定性、
   国界与岛屿表示，主值（首选说）一律依中国权威资料；来源之间冲突时，中国权威资料优先。
2. **「中国权威资料」的范围与优先级**（所列顺序是同等可靠时的引用首选次序，用于对外裁决「中国资料 vs 非中国资料」；中国权威资料之间的分歧**不按此顺序机械裁决**，先按下文第 2a 条分领域定主值，2a 未覆盖的再按 DESIGN §19.1 第 2 条以中国大陆主流说为首选、由 lead 定主值，异说入 claims）：
   1. 国家主管部门发布的法定或官方资料：国家标准地图（自然资源部，`bzdt`、`bzdt-gs2023-2767`）、
      《公开地图内容表示规范》（`gongkai-ditu-guifan`）、领海基线声明（`prc-baselines`）、
      民政部及省级民政部门行政区划资料（`mca-xzqh`、`mca-xzqh-jianche`、`fujian-mzt-xzqh-2025`）、
      国家标准（`gbt-2260`）、国家统计局区划代码（`nbs-xzqh`）及 §19.4 丁组其他官方文件；
   2. 中国大陆正式出版的权威工具书与图集：《中国大百科全书》（`zhongguo-dabaike-quanshu-3`）、
      谭其骧主编《中国历史地图集》（`tan-atlas-5`、`tan-atlas-6`）、方诗铭《中国历史纪年表》
      （`fang-shiming-jinianbiao`）、陈垣《二十史朔闰表》（`chen-yuan-shuorunbiao`）等 §19.4 乙组工具书；
   3. 正史与中国古代典籍（中华书局点校本及其公版校验文本，§19.4 丙组；版本规则不变）；
   4. 中国大陆主流学界的研究著作（§19.4 乙组其余条目、丁组史学著作）。
      只有 `data-src/bibliography.yaml` 中 `cnAuthority: true` 的条目、或 `scripts/validate/datasets.json`
      中 `cnAuthority: true` 的数据集，才算「中国权威资料」。未入书目的资料（例如未登记的辞书）不得作依据，
      须先按 §19.4 入库并核对。
      2a. **中国资料内部有分歧时的分领域顺序**（所有者决定，2026-10-25 经牵头方转达）：
   - **纪年**（年号、改元、起讫年月）：以方诗铭《中国历史纪年表》（`fang-shiming-jinianbiao`）为准；
   - **疆域和地名**：以谭其骧主编《中国历史地图集》（`tan-atlas-5`、`tan-atlas-6` 等）为准；
   - **国界和岛屿**：以国家公告（领海基线声明、外交部/民政部/自然资源部公告等）及国家标准地图（`bzdt`、`bzdt-gs2023-2767` 等）为准。

   主值取上述依据的读法，其他中国资料的不同读法降为 `claims`（通常 `school: 'alt'`，注明出处）。**只有本轮实际核读到依据原文（原书页码或官方原件）才改主值**；依据原书无法通过合法渠道核读时，维持现值，在 claim 的 note、`docs/review/cn-authority-audit.md` 与 `docs/OPEN_ISSUES.md` 写明「未核原书、待核」，不得凭转引或记忆改值。DDBC 与方诗铭表的系统对照见 `docs/review/ddbc-vs-fang.md`。

3. **非中国权威资料的地位**：§19.4 甲组国际参考、域外史籍（`dayue-shiji-quanshu`《大越史记全书》、
   `goryeosa`《高丽史》，`cnAuthority: false`）、以及非官方数据集（DDBC、Wikidata、Natural Earth、
   geoBoundaries、CHGIS、CBDB 等，`cnAuthority: false`）可以继续使用，但：
   - 与中国权威资料冲突时，只能作为 `claims`（`school: 'intl-consensus'` 或 `'alt'`）或注文，**绝不作主值**；
   - 甲组国际参考不得出现在政权主值的 `sources` 中，只能出现在 `claims` 的 `sources` 中；
   - 数据集可作为不冲突时的数据底本（如 DDBC 纪年表、Wikidata 坐标、NE/geoBoundaries 几何），
     一旦与中国权威资料冲突，从中国权威资料，数据集的值降为 claim 或在 OPEN_ISSUES 记为待改。
4. **`Claim.school`**：`schema/enums.ts` 的取值为 `intl-consensus | cn-mainstream | cn-official | alt | source`（ADR 0001 冻结 schema，
   本 ADR 不改 schema；`source` 由 TR-34 按牵头方裁定追加：表示「原始来源值」——更高优先来源替换或裁切主值之前的上游原值
   （如谭图优先裁切/降级前的 CHGIS 几何），不是一种学说，必须写 note 说明被谁替换/裁切）。`cn-mainstream`、`cn-official` 的 claim 必须至少引一条 `cnAuthority: true` 的来源；
   `intl-consensus` 只用于标注非中国观点的 claim。
5. **门禁**（`scripts/validate/cn-authority.ts`，测试 `tests/gates/cn-authority.test.ts`）：
   - 每条书目、每个数据集都必须声明布尔 `cnAuthority`；甲组书目不得为 `true`；
   - `school` 为 `cn-mainstream`/`cn-official` 的 claim（纪年 `data-src/eras/claims.yaml` 与政权表）须引至少一条 `cnAuthority: true` 来源；
   - 有 `claims`（即标了冲突/异说）的政权，主值 `sources` 须至少一条 `cnAuthority: true`；
   - 政权主值 `sources` 不得含甲组来源。
     限制：纪年表主值来自 DDBC 底本与 `overrides.yaml`，`claims.yaml` 的 target 不带主值出处，
     门禁只能检查 claim 一侧；纪年主值是否与中国权威资料冲突由人工审计（`docs/review/cn-authority-audit.md`）。
6. **大改延后**：需要大幅重绘几何（如藏南、加勒万河谷、楚玛尔一带国界走向，或吐蕃、喀喇汗疆域）的，
   不在落实本 ADR 的 PR 里改，先记入审计与 `docs/OPEN_ISSUES.md`，由 lead 排期。

7. **谭图疆域面的组装优先级**（牵头方裁定，2026-10-27，TR-40；修订 TR-38 / TR-39 的「RMS 低者优先」）：
   同政权谭图面相互重叠、须决定谁让给谁时，**先比底图层级，再比 RMS**：
   - 层级：CCTS WMTS（`ccts-wmts`，瓦片坐标网原生参考）z12 州界 > ikcest 配准栅格（`ikcest-tan-raster`）z9 > ikcest z7；
     同一底图类别内 zoom 高者优先（因此 CCTS z11 低于 CCTS z12、高于任何 ikcest 面）。
   - **RMS 只在同一层级内比较**，不同层级的 RMS 不得互相比较：CCTS sidecar 的 `rms_m` 是顶点→墨线贴合残差（约 20–50 m），
     ikcest sidecar 的 `rms_m` 是治所留一（LOO）配准误差（千米级），两者不是同一量纲。低层级面即使 RMS 数值更小也不得压过 CCTS 面。
   - **同幅明确州界优先于 RMS 与估分**：同一 CCTS 图幅上明确画出的州界，优先于按 RMS 的取舍和按治所 Voronoi 等的估分；
     据此改划的面积记在 sidecar `trace.per_piece_km2.<面>.boundary_ruled_km2`，并在 `boundary_ruled_by` 写明所依 CCTS 图层（含 `ccts-wmts=`），不记入 `subtracted_km2`。
   - **程序生成后贴墨的顶点可以接受**，前提是 sidecar 记明生成方法与抽查结果：每份 CCTS sidecar 须有 `vertex_method`
     （`hand-placed` 手置种子点贴墨 | `program-generated` 墨线网络分区等程序生成后贴墨）；`program-generated` 的还须有
     `spot_check`（`method`、`date`、`sampled`、`passed`、`max_px`、`result`），抽查不合格（`result: fail` 或 `passed < sampled`）不得入库。
   - 门禁：`checkTanAssemblyPriority`（层级 → RMS；`subtracted_km2` 的让出对象须层级更高或同层级 RMS 不高于本面，`clips_km2` 的对象须层级更低或同层级 RMS 更高；`boundary_ruled_km2` 须有 `boundary_ruled_by`）与 `checkCctsVertexProvenance`（`scripts/validate/territory.ts`，测试 `tests/gates/territory-tr40.test.ts`）。

## 影响

- DESIGN §19.1、§19.4、§20 P2 行、§21 D3 行，DATA §2 `Claim` 注释，STYLE_GUIDE §3，
  `schema/enums.ts` 的 `SCHOOL` 注释与书目分组注释改为引用本 ADR。
- 第 2a 条（2026-10-25 补入）：纪年→方诗铭、疆域地名→谭图、国界岛屿→国家公告与标准地图；落实情况见 `docs/review/cn-authority-audit.md`（A1、A8、B4、B9、B10）与 `docs/review/ddbc-vs-fang.md`。
- 已入库数据按 `docs/review/cn-authority-audit.md` 逐条复核：有确切中国依据的已改；无冲突的保持；
  未核到依据的写「待核」，不改数据。
- 新增书目或数据集时必须填 `cnAuthority`，否则 data:validate 失败。
- 第 7 条（2026-10-27 补入，TR-40）：谭图面组装改为「先层级、后同层级 RMS」，同幅明确州界优先于 RMS / 估分（麟府北段 34.89 km² 据此由 fid 92 改归 fid 137）；CCTS sidecar 记顶点生成方法与抽查结果。见 `docs/OPEN_ISSUES.md` TR-40 与 DATA §「谭图 piece 溯源门禁」。
