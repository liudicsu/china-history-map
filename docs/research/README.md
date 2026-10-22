# 调研索引（2026-10-22）

| 文件 | 作者 | 内容 | 状态 |
|---|---|---|---|
| [A_admin_placenames_eras.md](A_admin_placenames_eras.md) | 研究 worker A | TGAZ/CHGIS/CBDB 实测（六城谱系、覆盖率、许可），现代县匹配与逐年归属算法，政权疆域 70 个关键年，DDBC 纪年测试与查询规格，古今名搜索 | DONE |
| [B_geo_military_routes.md](B_geo_military_routes.md) | 研究 worker B | 黄河/淮河/湖泊/海岸线关键帧，运河年表与 OSM 实测，长城数据（OSM、greatwallarchive），关隘坐标与错误，DEM 源与尺寸、托管，战役数据，明代驿路与路由模型、验收用例 | DONE |
| [C_economy_prices.md](C_economy_prices.md) | 研究 worker C | 漕运线路与逐年数据，户口断面与开放面板，财政、盐、市舶、榷场，物价/工资/货币与换算方法、五个算例、度量衡，气候与灾害数据，“未提及但重要的数据”清单 | DONE |
| [D_design_worker_probe_notes.md](D_design_worker_probe_notes.md) | 设计/集成 | 第二轮早期实测笔记（TGAZ 谱系、CHGIS EULA、CBDB、DDBC、OSM、DEM、ORBIS、价格） | DONE |
| [GAP_REVIEW.md](GAP_REVIEW.md) | 查漏评审 | 合规（审图、国界、高程精度）、托管可达性、学习定位、内容审校、时间模型硬伤、措辞、许可冲突、纪年细节等 | 已整合 |
| [GAP_RESOLUTION.md](GAP_RESOLUTION.md) | 设计/集成 | GAP_REVIEW 每个 P0/P1 条目与“具体错误”25 行表的处理结果与落实位置 | 2026-10-22 |

原始探测产物（脚本、下载的样本、SQLite）在工作盒子 `/workspace/research/probe/`、`probe_B/`、`C_data/`，未入库（体积与许可原因）。其中 `C_data/` 的四个小 CSV（Maddison 中国、汉书地理志户口、元海运、彭信威十年米价）可在 M5 开始时按 DATA §1 的许可分包入库。

## 整合时的主要裁决
1. **现代县积木用 geoBoundaries ADM2（PDDL），不用 OSM/ADM3（ODbL）**。A 推荐 OSM（更新、有中文名），但 ODbL 的相同方式共享会与 TGAZ/CBDB 的 NC 条款冲突。**2026-10-22 复议（D6）**：OSM 正式采用，但只用于长城、运河、水体几何（`osm` 包，ODbL）；OSM 行政边界完全不用（按实际控制线绘制，与标准画法冲突）。见 DATA §1.2。
2. **TGAZ 以 2018 dump 为主构建源，API 只用于增量刷新**。原因是 API 已迁到 chgis.hudci.org，而且单县全链需要 30–100 次请求。
3. **CBDB 锁定单机版范围内的历史快照**。原因是 2026-08-20 的新条款。
4. **纪年用 DDBC 正月锚点**，另加覆写表与手工先秦表。B/C 中年份的天文纪年和历史纪年必须统一换算。
5. **路线验收改用 B §7.5 的 A1–C1**。“开封→杭州 1400 经会通河”这个原题不成立，已修正。
6. **物价卡采用 C 的多方法区间和五个算例**。所有现代锚点放进带日期的参数文件。
7. **评审 P0 项全部写入**：DESIGN §17–21、TASKS 中的 M-C 门禁与纵切片策略。
8. **用户决定 D1–D8（2026-10-22）已全部落实**：逐项对照见 [GAP_RESOLUTION.md](GAP_RESOLUTION.md)。
9. **现代底图实测（2026-10-22）**：geoBoundaries CHN ADM2（来源国家测绘地理信息局 2017）已覆盖台湾、藏南、阿克赛钦、港澳；Natural Earth 5.1.1 中国视角补南海诸岛与钓鱼岛，黄岩岛需并入，断续线 9 段需补台湾以东第 10 段（DATA §1.3）。
10. **M0 独立复审（2026-10-22）**：[M0_REVIEW.md](M0_REVIEW.md)（PR #1 @e9a7309）；所有者授权全部采纳，已并入 TASKS v3.3（Start here 第 3、7、11 条）、DATA §1–§4、§13 L11、DESIGN §5.3/§19.4、STYLE_GUIDE §3。兼容性结论为对许可文本的解读，未经律师确认。
