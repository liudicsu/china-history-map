# ADR 0006：个人本地使用下解除谭图 / CHGIS 许可拒收

- 状态：已采纳（2026-10-24）
- 背景：仓库改为仅供用户个人本地使用、不分发；原先以版权/EULA 拒收谭其骧《中国历史地图集》与 CHGIS 的门禁阻碍疆域几何补齐。
- 决定：
  1. 删除 territory 侧谭图文本/来源 id 禁令（原 N2）。
  2. `tracedFrom` 允许 `tan-atlas` / `chgis`；`licenses.ts` 不再因 `chgis*` id 或 CHGIS evidence 拒收；仍须记录 source 与 confidence。
  3. 学术可追溯规则不变：不编造引文、页码、坐标、sha。
- 后果：几何可直接引用谭图/CHGIS；公开再分发仍不允许。
