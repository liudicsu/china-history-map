# TR-52 辽 1111 上京 | 东京道共弧（CCTS ad1111 z10）

只替换 fid 88（m0517 上京道 z7）与 fid 87（m0519 东京道 z7）的共界：范围是 m0518 图廓窗口 W 以北、含图廓内 20 km 旧带，约 45.24–53.48°N。辽外界不变；union 只多出旧 87 / 88 两链间一条平均宽 2.6 cm 的内部裂缝（精确球面积 31 424.5 m²，负责人裁定允许闭合，存档见 `upstream/tan-atlas/tr52-liao-1111-seam-crack.geojson`）。完整记录见 `data-src/regimes/territory/upstream/tan-atlas/ikcest-m0517-liao-shangjing-gcp.json` 的 `trace.tr52`，汇总见 `docs/OPEN_ISSUES.md` TR-52。

| 图                                 | 内容                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `tr52-old-z7-seam-vs-ccts.png`     | CCTS z7 拼图上叠旧 z7 面（红 88 / 蓝 87 / 绿 89·90）：旧缝比 CCTS 线平均偏西 17.9 km；W 内 89 \| 90 与 CCTS 平均差 1.3 km |
| `tr52-ccts-z10-z11-z12-sample.png` | 同一段道界在 z10 / z11 / z12 的样本，线宽恒定、边缘锐利（矢量渲染，非放大）                                               |
| `tr52-ccts-z6-overview.png`        | z6 概览：金棕道界线与「西京道」「中京道」道名                                                                             |
| `tr52-ccts-label-shangjingdao.png` | 「上京道」注记（线西）                                                                                                    |
| `tr52-ccts-z7-labels.png`          | 「東京道」注记（线东）与中京道 / 西京道                                                                                   |
| `tr52-overview-z10.png`            | z10 沿线拼图（1/8 缩小）：红 = 旧 88，蓝 = 新 88，绿 = 89 / 90                                                            |
| `tr52-south-junction-z10.png`      | 南端 Q（黑圈）：新弧止于 W 边；青线 = fid 90，与 Q 相距 2.69 km（两源误差，未硬接）                                       |
| `tr52-north-junction-z10.png`      | 北端 N*（黑圈）：新弧在与旧辽外界（橙 = 旧 87）第一次相交处截止；右上 CCTS 金棕 / 灰三岔点未使用                          |

瓦片来源：`https://gis.sinica.edu.tw/ccts/file-exists.php?img=ad1111-png-{z}-{x}-{y}`（2026-11-08 抓取；中央研究院版权所有，非經允許，不得作為商業使用）。本目录只放说明用的小幅截图，原始瓦片不进 git。
