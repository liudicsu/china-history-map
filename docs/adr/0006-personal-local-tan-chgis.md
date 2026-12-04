# ADR 0006：个人本地使用下解除谭图 / CHGIS 许可拒收

- 状态：部分被后续决定覆盖（公开部署，2026-12-05）
- 背景：仓库改为仅供用户个人本地使用、不分发；原先以版权/EULA 拒收谭其骧《中国历史地图集》与 CHGIS 的门禁阻碍疆域几何补齐。
- 决定：
  1. 删除 territory 侧谭图文本/来源 id 禁令（原 N2）。
  2. `tracedFrom` 允许 `tan-atlas` / `chgis`；`licenses.ts` 不再因 `chgis*` id 或 CHGIS evidence 拒收；仍须记录 source 与 confidence。
  3. 学术可追溯规则不变：不编造引文、页码、坐标、sha。
- 后果：几何可直接引用谭图/CHGIS；公开再分发仍不允许。

## 后续覆盖（2026-12-05）

与 [`0006-personal-local-use.md`](0006-personal-local-use.md) 同一覆盖：所有者已决定公开部署到 https://liudicsu.github.io/china-history-map/（必须带尾斜）。上文「公开再分发仍不允许」被这次公开部署决定覆盖；许可拒收门禁的解除与学术溯源要求仍然有效。不能据此宣称上游授权已清。CHGIS V6 原包 zip 仍不得提交进 git。
