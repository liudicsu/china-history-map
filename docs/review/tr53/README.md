# TR-53 北宋 1111 滑州（京西北路飞地，CCTS ad1111 z12）

新面 fid 358 `piece:northern-song-tan-jx-huazhou-1111`，几何取 CCTS ad1111 z12 京西北路飞地的行政墨线（南 / 东 / 东北为金色路界，西北为大河），文献只用于判名和存续。完整记录见 `data-src/regimes/territory/upstream/tan-atlas/ad1111-jx-huazhou-gcp.json`，汇总见 `docs/OPEN_ISSUES.md` TR-53。

判名（负责人裁定，只限此面，不推广到其他「三县落面」）：CCTS z10 / z12 没有「滑州」州名注记，CHGIS v6 也没有滑州府州级点面。依据为以下组合：《宋史》卷八十五滑州条「縣三：白馬……韋城……胙城」（wikisource oldid 2618630）；CCTS 飞地内的「京西北路」路名和「白馬」「韋城」「胙城」县注记；CHGIS v6 1111 年三县点都在面内。ikcest m051d 截图直接标「滑州」，只作旁证。

| 图                                   | 内容                                                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tr53-ikcest-m051d-z11-huazhou.png`  | ikcest Maplet M051d z11（裁切缩小）：「滑州」州域注记、滑州治所（与「白马」并注）、「屬京西北路」、韦城、胙城、灵河镇、武丘镇。只作判名旁证，几何不取自截图 |
| `tr53-ikcest-m051d-z10-overview.png` | 同图 z10 概览（1/3 缩小）                                                                                                                                   |
| `tr53-ccts-z10-hole-overlay.png`     | CCTS ad1111 z10 上叠入库前的空洞与邻面：空洞东缘是 CHGIS 19 余面边界，不贴墨；其东到金色路界之间的 CHGIS 余面也在飞地内                                     |

m051d 定位：`https://ikcest-drr.data.ac.cn/map/m051d?fullscreen=1&zoom=10&lat=35.39&lon=114.58#10/35.3900/114.5800`，叠加层 Maplet M051d，不透明度 0.8。图题为「北宋京畿」，图上没有可读的年份注记，**未核实它表示 1111 年**。z12 模糊，z13 未加载完。四张原始截图的 sha256 记在 sidecar `naming.supporting_screenshot.files_sha256`，原图不进 git。

CCTS 瓦片来源：`https://gis.sinica.edu.tw/ccts/file-exists.php?img=ad1111-png-{z}-{x}-{y}`（2026-11-09 抓取，间隔 ≥ 0.7 s，未遇 403 / 429；中央研究院版权所有，非經允許，不得作為商業使用）。本目录只放说明用的小幅截图。
