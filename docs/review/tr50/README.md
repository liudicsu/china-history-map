# TR-50 辽 1111 上京道南部 / 东京道辽河一线：ikcest m0518「临潢府附近」z9

- 底图：谭图第六册 m0518「临潢府附近」（ikcest-drr 配准栅格，最大 z10），本批 z9 全幅 209 张瓦片，仅缓存于
  `/workspace/data-cache/ikcest-tan/liaoxia/z/m0518/`，不进 git；公开页无头浏览器发起请求，≥0.75 s 间隔，
  无伪造 Referer、未直连批量下载（TR-31 规则）。
- 计划依据：`docs/review/liao-xia-jin-plan.md` 风险表——辽金夏 piece 的 locator 须指第六册 sidecar，CCTS
  `ad1111` 只作旁证（实测 ad1111 z7 有辽道界金棕线，但不作主值）。
- 年代：内图廓西北角注记「天庆元年（1111 年）」已读（`tr50-sheet-title.png`），sidecar `sheet_year.verified: true`。
- 配准：6 个 GCP（上京临潢府、祖州、怀州、武安州、懿州＝塔营子塔、信州＝秦家屯城址，均 Wikidata P625），
  双环模板定心（`tr50-gcp-rings.png`）；选平移（LOO：平移 5481 m、相似 5407 m、仿射 14547 m。平移**不是** LOO 最低：规则为较复杂模型须把 LOO 降低 > 5% 才替换，相似只低 1.35%，近似持平取较简模型防过拟合，同 m0525 / m0526）；校正后 RMS 4567.8 m ≤ 5 km（门禁只核 RMS）；LOO 5481 m 本身 > 5 km，不是 RMS。GCP 遗址比定与坐标交叉核对见 `gcp-sources.md`（坐标值仍为 Wikidata P625，国内官方点坐标网上未找到，交叉核对 ≤ 0.93 km）。排除及理由见 sidecar
  `gcp_excluded`（饶州参考点旁为临河县符号；灵安州 / 韩州 / 豫州 ±20 km 无符号；长春州 / 泰州 / 黄龙府在图廓外）。
- 描绘：内图廓内道界红紫色带中线（最近标记分割），上京 / 东京 / 中京三区一起 coverage 简化 1.5 px。懿州 / 顺安一区
  在 U 形上京突出部（闾州 / 顺州）以西，经 U 底（图廓窗外）与东京道相连 → 归东京道。
- 结果：`tr50-seam-before-after.png`（红：TR-34 z7 上京 | 东京缝；绿：TR-50 fid 89 | 90 缝）。
- 中京侧残片：`tr50-zhongjing-side-remnants.png`（左 m0516、右 m0518，各按本幅平移校正；红：fid 84 原边；蓝：m0518 中京 | 东京色带中线；黄：59.149 km² 残片）。黄片是道界色带西半幅，不是独立墨线；负责人 2026-11-08 裁定统一 TR-34 色带中线 → 并入 fid 84（与 fid 90 共用一弧，fid 84 其余边不动）。
