# GAP_REVIEW 处理结果（2026-10-22，已纳入用户决定 D1–D8）

> 对 [GAP_REVIEW.md](GAP_REVIEW.md) 每个 P0/P1 条目和第四节 25 行“具体错误”逐项核对后的处理结果。“位置”指当前文档中的落实位置。状态：✅ 已解决；◐ 已按用户决定改为接受风险或推迟（理由已写明）。

## P0
| 条目 | 处理 | 位置 | 状态 |
|---|---|---|---|
| P0-1 地图合规 | 用户决定 D1：不送审、只部署境外 Pages；现代国界**按标准地图画法**（台湾省、钓鱼岛、藏南、阿克赛钦、南海诸岛 + 10 段断续线 + 附图）；数据源实测并定案（ADM2 + NE 5.1.1 中国视角）；不用任何第三方底图或标注；高程读数取整 20 m 保留为风险缓解；敏感区域签核；不设审图号位 | DESIGN §17 C1–C5；DATA §1.3；TASKS 1.4、M-C C.1–C.2 | ◐（接受送审残余风险）✅ 其余 |
| P0-2 托管与可达性 | 只用 Pages，同源加载全部资源；**Release 无 CORS → 只作 CI 缓存，绝不在运行时引用**；不建 R2/OSS；体积门禁 MVP 450 MB / V1 950 MB；境内可达性接受风险，PWA 缓解；百度不收录接受 | DESIGN §10、§15.1、§17 H1–H3；DATA §12；TASKS Start here 第 6 条、0.10、4.1 | ◐（可达性接受风险）✅ 其余 |
| P0-3 学习定位 | 主用户 = 自学者/爱好者（D8）；轻量闭环：1 门课 + 3 种题型 + 本地进度笔记 + 深链分享；课堂、PNG、课标对照推迟 M7 | DESIGN §1.3、§18；TASKS 3.6 | ✅ |
| P0-4 内容审校 | 全部 AI 生成（D7）：起草 agent → 自动门禁（引文逐字、数字溯源、用语、来源登记）→ 核对 agent（存原文摘录哈希）→ 所有者抽检 ≥ 10%、通过率 ≥ 95%；全站“AI 生成”显式 + 隐式标识；禁搬维基正文 | DESIGN §17 C7、§19.2；DATA §2（`aiGenerated`、`review.evidence`）；TASKS 0.7、0.9、M-C C.3 | ✅ |
| P0-5 时间模型 | 废弃快照 + “最近有效版本”；`start ≤ y < end` 硬约束；疆域由县积木 × 归属区间合成；手绘 piece 带 `vf/vt` 并在兴亡年打断；CI **逐年**校验（MVP 907–1279） | DESIGN §5.3；DATA §4；TASKS 1.6–1.7 及 M1 验收 | ✅ |
| P0-6 史观与措辞 | 删除 `foreign-in-china`；多维 `labels`（新增 `fanzhen`、`warlord`）；`against` → `context`；地域色系；STYLE_GUIDE + 词表 + CI lint；史观口径 D3（国际共识 → 大陆主流 → 多说；1912 后国内权威来源）+ 基础书目 | DESIGN §13.1、§17 C6、§19.1、§19.4；DATA §4、§4.1；`docs/STYLE_GUIDE.md`；TASKS 0.7–0.8 | ✅ |
| P0-7 许可冲突 | 积木只用 ADM2（PDDL）；ADM3 与 OSM 行政边界不用；兼容矩阵；ODbL 决定（OSM 只作长城/运河/水体几何，属性来源受限，描摹即派生，运行时叠加 = Produced Work）；CBDB 允许（单机版快照）；`licenses.ts` 规则与负例测试 | DATA §1、§1.2、§3.4；TASKS 0.7 与 M0 验收 | ✅ |

## P1
| 条目 | 处理 | 位置 | 状态 |
|---|---|---|---|
| P1-1 MVP 切分 | 纵切片 907–1279（D8）；`MVP_RANGE` 常量；每里程碑 `accept:m<N>`；发布门禁 M-C | TASKS Start here、全文 | ✅ |
| P1-2 多说并列 | `claims[]` + `school` 枚举 + `preferredClaimId`；“多说”芯片；MVP 必用清单 | DESIGN §19.1、§19.3；DATA §2 | ✅ |
| P1-3 纪年细节 | “世系依《史记》、年代依断代工程标约”；战国 `medium` + 竹书异说；前 140–前 104 “追记”；JDN + 原农历，1582 前儒略历；年末跨公历年；奉正朔/拒改元（`followsEraOf`）；不设五帝/夏（D2）；先秦表推迟 M7 | DESIGN §5.1；DATA §2、§5.1；TASKS M1 验收（先秦用例 `@m7`） | ✅ |
| P1-3 第 7 点 收录口径 | 用户决定 D4：到藩镇与地方割据；口径四条 + 名义归属模型 + MVP 政权表 | DATA §4.1 | ✅ |
| P1-4 漏掉的维度 | 对外关系用连线不用面；周边政权用自称国号；制度、海防、迁徙、文化、1840–1911 排入 M7–M8；MVP 只做宋辽/宋金交聘与靖康南渡 | DESIGN §20 | ✅ |
| P1-5 经济口径 | `Series.definition/coverage`；Maddison PPP 与不插值；美元锚点与汇率出处；按“这笔钱是什么”选方法；钞法/短陌/比价区间 | DATA §9.1、§9.5；TASKS 5.1、5.4 | ✅ |
| P1-6 路线速度 | 分朝代程限表，每条必须有出处（唐据《唐六典》卷三，宋代表 `speed-song.yaml`）；上/下水、重/空载；结果标“模型估计” | DATA §8；TASKS 4.6 | ✅ |
| P1-7 县级精度 | ADM2 2,391（2017）为几何，民政部 2024 年底 2,846 为名称，crosswalk；Voronoi 县界 = `low + algorithmic` | DATA §3.3–3.4；DESIGN §6.3、§13.2 | ✅ |
| P1-8 TGAZ 细节 | `begin/end rule` → `approxStart/approxEnd`；`end=1911` → `censoredEnd`；`preceded by` 反向索引；1820/1911 去重 | DATA §3.1–3.3 | ✅ |
| P1-9 多 agent 整合 | `schema/` 冻结 + `ids.registry.json` + ADR；ID 统一 `place:cn-<GB>`；A/B/C 已 DONE 并整合；v1 切片只作参考 | DATA §0、§4；TASKS 0.6 | ✅ |
| P1-10 SEO/分享/无障碍/兼容 | 静态摘要页 + sitemap；表格替代视图；GB/T 37668 + axe；Playwright chromium + webkit + mobile；真机抽测 | DESIGN §16、§17 H3；TASKS 6.5–6.6、M-C C.5 | ✅（微信外链可达性不作门禁） |
| P1-11 技术小错 | MapLibre 锁 6.15.0；播放测试 `?nopause=1`；快捷键重写；PMTiles 不进 git | DESIGN §3.9、§15.1；TASKS 0.1、1.8 | ✅ |

## 第四节 25 行“具体错误”
| # | 问题 | 处理 | 状态 |
|---|---|---|---|
| 1 | 定位为研究工具 | DESIGN 卷首与 §1.1 改为“面向自学者的用地图学历史的站点” | ✅ |
| 2 | 合规内容消失、M0 即公开 | §17 + M-C；M0–M6 预览 noindex + 横幅 | ✅ |
| 3 | 大文件放 Release 无 CORS | Release 只作 CI 缓存；全部同源 Pages；不建 R2 | ✅ |
| 4 | 最近有效版本 + 迁移 v1 切片 | 废弃；硬约束 + 逐年 CI | ✅ |
| 5 | `foreign-in-china` | 删除；STYLE_GUIDE 词表列为 error | ✅ |
| 6 | 中心/边缘色板 | 地域色系，图例无“邻国、外族” | ✅ |
| 7 | geoBoundaries 许可写错 | ADM2 PDDL、ADM3 ODbL | ✅ |
| 8 | ADM3 作积木 | 只用 ADM2 | ✅ |
| 9 | 2391 与 2800 不一致 | 统一：几何 2,391（2017）、名称 2,846（2024） | ✅ |
| 10 | Voronoi 县界 medium | `low + algorithmic` | ✅ |
| 11 | 前 841–前 221 当精确 | `medium` + 竹书异说（M7） | ✅ |
| 12 | 事件月日历法 | JDN + 原农历；1582 前儒略历 | ✅ |
| 13 | SPEED 表无出处 | 分朝代程限表，无出处不上线 | ✅ |
| 14 | Series 无口径/覆盖 | `definition`、`coverage` | ✅ |
| 15 | 无美元、米价硬编码 | `modern-anchors.yaml`（人民币、美元、汇率出处、日期） | ✅ |
| 16 | `against` | `context`（对峙政权）；DESIGN §11.3 措辞同步 | ✅ |
| 17 | place ID 不一致 | `place:cn-<GB/T 2260>` | ✅ |
| 18 | MapLibre ≥5 | 锁 6.15.0 | ✅ |
| 19 | 快捷键错乱 | DESIGN §3.9 重写 | ✅ |
| 20 | 播放测试不稳 | `?nopause=1` | ✅ |
| 21 | 高程精度 | 读数取整 20 m、标“示意”、DEM ≤ z10 | ✅ |
| 22 | OpenFreeMap | 完全不用第三方底图/标注（§17 C3，CI 断言） | ✅ |
| 23 | 建元起即年号 | 前 140–前 104 “追记” | ✅ |
| 24 | “交趾” | 大瞿越/大越 + “宋人称交趾” | ✅ |
| 25 | README 数据统称 CC BY-NC | 分包许可说明 + 兼容矩阵链接 | ✅ |

## 第五节“需要用户拍板”→ 已全部决定
见 DESIGN §21 D1–D8。剩余开放问题（不阻塞开工）：标准地图线型逐段人工核对与第 10 段位置；许可函 L1–L8；所有者抽检排期；国家标准《公开中国历史地图内容表示要求》是否发布。
