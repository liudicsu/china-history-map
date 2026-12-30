# M-C 就绪清单（待所有者签核 / 抽检 / 真机实测）

> 本文件由 TR-195 依据仓库真实文件整理，只提供核对清单与空白记录栏。
> **本文件不是签核记录**：所有人工项均未完成，任何「通过」结论只能由项目所有者本人填写。
> 所有者签核后请另行写入 `docs/review/sensitive-907-1279.md`（C.2）与 `docs/review/spot-check-m-c.md`（C.3），本清单不替代这两个文件。

## 0. 状态总览

| 项目 | 内容                                                      | 状态                   |
| ---- | --------------------------------------------------------- | ---------------------- |
| C.1  | 标准画法终检签核（含 `OPEN_ISSUES.md` CN-1 待决项）       | 待所有者签核           |
| C.2  | 敏感区域逐年份切片签核（11 处）                           | 待所有者签核           |
| C.3  | 内容核对：`review/*.json` 覆盖率与保留 doubt 条目决断     | 待所有者决断           |
| C.3  | 所有者抽检 ≥ 10%（57 / 562）                              | 待所有者抽检           |
| C.4  | 发布构建与体积（`npm run accept:mc`）                     | 自动化门禁，见脚本输出 |
| C.5  | 真机走通 S1（iOS Safari、微信内置浏览器、一款国产浏览器） | 待真机实测             |

## 1. 自动化门禁

`npm run accept:mc -- --dist-dir <完整发布目录>` 默认串行执行：`tsc --noEmit`、`eslint . --max-warnings=0`、`prettier --check .`、`style-lint.ts`（强制 0 error / 0 warning）、`ai-label.ts`（100%）、`BUILD_KIND=release review.ts`（覆盖 100%、0 fail，如实输出 pass/doubt/fail 计数）、`validate:bundle`、`size.ts`（≤ 450 MB）。默认另外执行不依赖已抓取或构建数据的 12 项数据校验（`licenses` 仅在 `--full` 模式运行），以及干净树上可运行的 unit/gates 测试；加 `--full` 则改为执行全量 `npm run data:validate` 与全量 `npx vitest run --project unit --project gates`。

自动化门禁通过不等于 M-C 通过：C.1、C.2、C.3 抽检与 C.5 仍需人工完成。

## 2. 保留 doubt 的 27 条复核单

当前 `review/*.json` 中 `status === "doubt"` 共 27 条：pass 4、piece 6、regime 1、story 6、wall 3、water 4、work 3。其中 piece 6 条为 CHGIS V6 多府州合成快照；其余 21 条为非 piece 条目。以下原因逐字摘自各复核单的 `rationale`。

| #   | 实体 ID                                  | 类型            | 复核单                                               | 当前说明（rationale）                                                                                                                                                                                                                           | 客观缺口                                                                     |
| --- | ---------------------------------------- | --------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | `pass:jianmen`                           | pass            | `review/pass:jianmen.json`                           | 钉点取自社区/商业地图坐标并核对官方地名（中文维基四川国保列表社区坐标 32°12′47″N 105°33′48″E；人工核对落在剑阁县剑门关镇。国务院/省局名单确认遗址但不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。 | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            |
| 2   | `pass:juyong`                            | pass            | `review/pass:juyong.json`                            | 钉点取自社区/商业地图坐标并核对官方地名（中文维基「居庸关云台」社区坐标 40°17′20.4″N 116°4′4.8″E；人工核对南口镇关城内。国保名单不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。                    | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            |
| 3   | `pass:tongguan`                          | pass            | `review/pass:tongguan.json`                          | 钉点取自社区/商业地图坐标并核对官方地名（Bigemap「潼关古城」POI 110.28981,34.603203；人工核对港口镇城北村唐—明故城。国保确认地名但不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。                  | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            |
| 4   | `pass:yanmen`                            | pass            | `review/pass:yanmen.json`                            | 钉点取自中文维基「雁门关」条目社区坐标 39°11′13″N 112°51′48″E，并核对代县官方地名。中文维基山西国保列表该行无经纬度；国务院国保名单确认遗址但不含坐标。西陉在西南约 5 km 未钉。无可核验冻结原文引文。battles 暂空见 OPEN_ISSUES。               | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            |
| 5   | `piece:northern-song-chgis-1000`         | territory-piece | `review/piece:northern-song-chgis-1000.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 6   | `piece:northern-song-chgis-1040`         | territory-piece | `review/piece:northern-song-chgis-1040.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 7   | `piece:northern-song-chgis-1080`         | territory-piece | `review/piece:northern-song-chgis-1080.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 8   | `piece:northern-song-chgis-1100`         | territory-piece | `review/piece:northern-song-chgis-1100.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 9   | `piece:northern-song-chgis-1111`         | territory-piece | `review/piece:northern-song-chgis-1111.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 10  | `piece:northern-song-chgis-1126`         | territory-piece | `review/piece:northern-song-chgis-1126.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 |
| 11  | `regime:guge`                            | regime          | `review/regime:guge.json`                            | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 12  | `story:bian-river:abandoned-after-1128`  | story-chapter   | `review/story:bian-river:abandoned-after-1128.json`  | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 13  | `story:huanghe-beiliu:du-chong-1128`     | story-chapter   | `review/story:huanghe-beiliu:du-chong-1128.json`     | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 14  | `story:huanghe-beiliu:ergu-dongliu`      | story-chapter   | `review/story:huanghe-beiliu:ergu-dongliu.json`      | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 15  | `story:huanghe-beiliu:han-course-before` | story-chapter   | `review/story:huanghe-beiliu:han-course-before.json` | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 16  | `story:song-jin-huaiqin:jianmen-3d`      | story-chapter   | `review/story:song-jin-huaiqin:jianmen-3d.json`      | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 17  | `story:song-jin-huaiqin:tongguan-3d`     | story-chapter   | `review/story:song-jin-huaiqin:tongguan-3d.json`     | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              |
| 18  | `wall:jin-jiehao-central`                | wall            | `review/wall:jin-jiehao-central.json`                | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     |
| 19  | `wall:jin-jiehao-east`                   | wall            | `review/wall:jin-jiehao-east.json`                   | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     |
| 20  | `wall:jin-jiehao-west`                   | wall            | `review/wall:jin-jiehao-west.json`                   | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     |
| 21  | `water:tai-hu:1000-modern-proxy`         | water           | `review/water:tai-hu:1000-modern-proxy.json`         | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 22  | `water:yellow-river:1060-ergu-dongliu`   | water           | `review/water:yellow-river:1060-ergu-dongliu.json`   | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 23  | `water:yellow-river:1128-nanliu`         | water           | `review/water:yellow-river:1128-nanliu.json`         | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 24  | `water:yellow-river:han-course-907-1048` | water           | `review/water:yellow-river:han-course-907-1048.json` | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 25  | `work:bian-he`                           | work            | `review/work:bian-he.json`                           | 无 fail，但存在无法核验的引文或缺页/定位问题；诚实存疑（doubt 不得视为已发布核验通过）。                                                                                                                                                        | 引文 locator 无效或不完整，无法定位冻结原文                                  |
| 26  | `work:jiangnan-canal`                    | work            | `review/work:jiangnan-canal.json`                    | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |
| 27  | `work:zhen-yang-chu-si-locks`            | work            | `review/work:zhen-yang-chu-si-locks.json`            | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 |

所有者决断栏（逐条填写：保留 doubt 并暂不上线 / 补源后复核 / 其他）：

| 实体 ID                                  | 决断 | 决断人 | 日期 |
| ---------------------------------------- | ---- | ------ | ---- |
| `pass:jianmen`                           |      |        |      |
| `pass:juyong`                            |      |        |      |
| `pass:tongguan`                          |      |        |      |
| `pass:yanmen`                            |      |        |      |
| `piece:northern-song-chgis-1000`         |      |        |      |
| `piece:northern-song-chgis-1040`         |      |        |      |
| `piece:northern-song-chgis-1080`         |      |        |      |
| `piece:northern-song-chgis-1100`         |      |        |      |
| `piece:northern-song-chgis-1111`         |      |        |      |
| `piece:northern-song-chgis-1126`         |      |        |      |
| `regime:guge`                            |      |        |      |
| `story:bian-river:abandoned-after-1128`  |      |        |      |
| `story:huanghe-beiliu:du-chong-1128`     |      |        |      |
| `story:huanghe-beiliu:ergu-dongliu`      |      |        |      |
| `story:huanghe-beiliu:han-course-before` |      |        |      |
| `story:song-jin-huaiqin:jianmen-3d`      |      |        |      |
| `story:song-jin-huaiqin:tongguan-3d`     |      |        |      |
| `wall:jin-jiehao-central`                |      |        |      |
| `wall:jin-jiehao-east`                   |      |        |      |
| `wall:jin-jiehao-west`                   |      |        |      |
| `water:tai-hu:1000-modern-proxy`         |      |        |      |
| `water:yellow-river:1060-ergu-dongliu`   |      |        |      |
| `water:yellow-river:1128-nanliu`         |      |        |      |
| `water:yellow-river:han-course-907-1048` |      |        |      |
| `work:bian-he`                           |      |        |      |
| `work:jiangnan-canal`                    |      |        |      |
| `work:zhen-yang-chu-si-locks`            |      |        |      |

## 3. C.1 / C.2 待所有者签核清单

**状态：待所有者签核**

### 3.1 C.1 标准画法终检与 OPEN_ISSUES CN-1

摘自 `docs/OPEN_ISSUES.md`（本清单不改动该文件）：

- CN-1「藏南东段、加勒万河谷、楚玛尔一带国界几何与标准地图冲突（BM-7 升级）」原文标注「阻塞：任何 v* 发布。」
- 「BM-7 / CN-1 追加」记录：三段国界已按 GS(2023)2767号 配准读线重画，GS(2020)4628号 核对；其仍开放项 ② 为「CN-1“阻塞任何 v* 发布”是否随本条解除」。
- 「TR-15 BM-7 追加」记录：藏南地名改用民政部标准地名，加勒万河谷西、中两点与楚玛尔按牵头方决定移到我方一侧；开放项 ①（加勒万、楚玛尔归属）按此处理。
- 因此 CN-1 的阻塞标记是否解除，仍需所有者拍板；本清单不改变其状态。

| 核对项                                                                            | 结论（所有者填写） | 签核人 | 日期 |
| --------------------------------------------------------------------------------- | ------------------ | ------ | ---- |
| C.1 `validate/basemap.ts` 全绿后，人工逐段核对国界/未定国界线型（含中印、中不段） |                    |        |      |
| C.1 第 10 段断续线几何（`docs/review/basemap.md` §dash10）                        |                    |        |      |
| CN-1 阻塞标记是否解除（所有者拍板）                                               |                    |        |      |

### 3.2 C.2 敏感区域按年份切片核对

**状态：待所有者签核**

年份列取自 `review/piece:*.json` 中实际出现的疆域切片年份。每格留空，由所有者逐格填写核对结论。

| 区域        | 907 | 920 | 955 | 960 | 978 | 1000 | 1040 | 1080 | 1100 | 1111 | 1126 | 1142 | 1208 |
| ----------- | --- | --- | --- | --- | --- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| 台湾        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 南海        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 新疆        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 西藏        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 东北        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 燕云十六州  |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 河西与西夏  |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 大理        |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 大瞿越/大越 |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 高丽北界    |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 澎湖        |     |     |     |     |     |      |      |      |      |      |      |      |      |

| 签核人 | 日期 | 总体结论 |
| ------ | ---- | -------- |
|        |      |          |

## 4. C.3 10% 人工抽检样本表

**状态：待所有者抽检**

抽样方法（确定性、可复现）：全部 562 条复核单按实体 ID 前缀分为 9 类；每类先分配 1 条，其余 48 条按各类总数比例以最大余数法分配；类内按实体 ID 字节序排列，等距抽取。合计 57 条（10.14% ≥ 10%）。

| 类型   | 总数 | 抽样数 |
| ------ | ---- | ------ |
| event  | 9    | 2      |
| lesson | 63   | 6      |
| pass   | 4    | 1      |
| piece  | 358  | 32     |
| regime | 81   | 8      |
| story  | 30   | 3      |
| wall   | 3    | 1      |
| water  | 7    | 2      |
| work   | 7    | 2      |
| 合计   | 562  | 57     |

深链说明：regime、story 链接到对应静态摘要页（story 章节链接到所属专题页）；lesson 使用主站 `lesson=` 参数；piece 使用主站 `t=` 年份参数（取实体 ID 末尾年份）；无静态摘要页的政权及被排除的 `engine-smoke` 专题改链主站交互深链；其余类型暂无专用静态页或 URL 参数，链接到主站首页。

| #   | 实体 ID                                           | 类型            | 当前状态 | 主引文卷次                                          | 深链                                                                          | 抽检结论（所有者填写） |
| --- | ------------------------------------------------- | --------------- | -------- | --------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------- |
| 1   | `event:caishi-1161`                               | event           | pass     | 宋史/卷032                                          | https://liudicsu.github.io/china-history-map/                                 |                        |
| 2   | `event:haoshuichuan-1041`                         | event           | pass     | 宋史/卷011；宋史/卷485                              | https://liudicsu.github.io/china-history-map/                                 |                        |
| 3   | `lesson:caishi-1161`                              | lesson          | pass     | 宋史/卷032；金史/卷5；金史/卷6                      | https://liudicsu.github.io/china-history-map/?lesson=caishi-1161              |                        |
| 4   | `lesson:chanyuan-1004:q2`                         | lesson-quiz     | pass     | 宋史/卷007；辽史/卷14                               | https://liudicsu.github.io/china-history-map/?lesson=chanyuan-1004            |                        |
| 5   | `lesson:five-dynasties-to-yuan:q-907-regime`      | lesson-quiz     | pass     | 新五代史/卷02                                       | https://liudicsu.github.io/china-history-map/?lesson=five-dynasties-to-yuan   |                        |
| 6   | `lesson:liao-song-xia-1111:q1`                    | lesson-quiz     | pass     | 辽史/卷4；辽史/卷14；宋史/卷468                     | https://liudicsu.github.io/china-history-map/?lesson=liao-song-xia-1111       |                        |
| 7   | `lesson:longxing-1165:q3`                         | lesson-quiz     | pass     | 宋史/卷033；金史/卷6                                | https://liudicsu.github.io/china-history-map/?lesson=longxing-1165            |                        |
| 8   | `lesson:xia-1227:q1`                              | lesson-quiz     | pass     | 宋史/卷486                                          | https://liudicsu.github.io/china-history-map/?lesson=xia-1227                 |                        |
| 9   | `pass:jianmen`                                    | pass            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/                                 |                        |
| 10  | `piece:chgis-chengde-920`                         | territory-piece | pass     | 新五代史/卷60                                       | https://liudicsu.github.io/china-history-map/?t=920                           |                        |
| 11  | `piece:chgis-yiwu-920`                            | territory-piece | pass     | 新五代史/卷60                                       | https://liudicsu.github.io/china-history-map/?t=920                           |                        |
| 12  | `piece:northern-song-chgis-1040`                  | territory-piece | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1040                          |                        |
| 13  | `piece:northern-song-tan-fj-zhangzhou-1111`       | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 14  | `piece:northern-song-tan-gn-he-1111`              | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 15  | `piece:northern-song-tan-gn-nanxiong-1111`        | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 16  | `piece:northern-song-tan-gn-xin-1111`             | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 17  | `piece:northern-song-tan-hb-baodingjun-1111`      | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 18  | `piece:northern-song-tan-hb-guangxinjun-1111`     | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 19  | `piece:northern-song-tan-hb-weizhou-1111`         | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 20  | `piece:northern-song-tan-hd-daizhou-1111`         | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 21  | `piece:northern-song-tan-hd-pingdingjun-1111`     | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 22  | `piece:northern-song-tan-hn-gaoyoujun-1111`       | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 23  | `piece:northern-song-tan-hn-sizhou-1111`          | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 24  | `piece:northern-song-tan-jd-xingrenfu-1111`       | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 25  | `piece:northern-song-tan-jdd-weizhou-1111`        | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 26  | `piece:northern-song-tan-jh-guizhou-jinghu-1111`  | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 27  | `piece:northern-song-tan-jh-xiazhou-1111`         | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 28  | `piece:northern-song-tan-jn-jizhou-jiangxi-1111`  | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 29  | `piece:northern-song-tan-jn-yunzhou-1111`         | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 30  | `piece:northern-song-tan-jx-zhengzhou-1111`       | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 31  | `piece:northern-song-tan-lz-changzhou-1111`       | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 32  | `piece:northern-song-tan-lz-wuzhou-1111`          | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 33  | `piece:northern-song-tan-m0525-hezhongfu-1111`    | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 34  | `piece:northern-song-tan-m0525-xiezhou-1111`      | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 35  | `piece:northern-song-tan-m0526-jiezhou-1111`      | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 36  | `piece:northern-song-tan-m0526-xiningzhou-1111`   | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 37  | `piece:northern-song-tan-sc11-zunyi-1111`         | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 38  | `piece:northern-song-tan-sc2-qianzhou-1111`       | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 39  | `piece:northern-song-tan-sc5-pengzhou-peng-1111`  | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 40  | `piece:northern-song-tan-sc6-yongkangjun-1111`    | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 41  | `piece:northern-song-tan-sc8-wenzhou-qushui-1111` | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                          |                        |
| 42  | `regime:bohai`                                    | regime          | pass     | 辽史/卷2；辽史/卷38；旧唐书/卷199下；资治通鉴/卷210 | https://liudicsu.github.io/china-history-map/?t=907                           |                        |
| 43  | `regime:dingnan`                                  | regime          | pass     | 宋史/卷485；资治通鉴/卷254                          | https://liudicsu.github.io/china-history-map/regime/dingnan/                  |                        |
| 44  | `regime:guiyi`                                    | regime          | pass     | 宋史/卷001；宋史/卷490；新五代史/卷74；宋史/卷485   | https://liudicsu.github.io/china-history-map/?t=914                           |                        |
| 45  | `regime:karakhanid`                               | regime          | pass     | 宋史/卷490；辽史/卷30                               | https://liudicsu.github.io/china-history-map/?t=1000                          |                        |
| 46  | `regime:later-tang`                               | regime          | pass     | 新五代史/卷05；新五代史/卷07                        | https://liudicsu.github.io/china-history-map/regime/later-tang/               |                        |
| 47  | `regime:nong-zhigao`                              | regime          | pass     | 宋史/卷495；宋史/卷012                              | https://liudicsu.github.io/china-history-map/regime/nong-zhigao/              |                        |
| 48  | `regime:southern-han`                             | regime          | pass     | 新五代史/卷65                                       | https://liudicsu.github.io/china-history-map/regime/southern-han/             |                        |
| 49  | `regime:wu-xi-shu`                                | regime          | pass     | 宋史/卷038；宋史/卷475                              | https://liudicsu.github.io/china-history-map/?t=1207                          |                        |
| 50  | `story:bian-river`                                | story           | pass     | 宋史/卷001；宋史/卷003                              | https://liudicsu.github.io/china-history-map/story/bian-river/                |                        |
| 51  | `story:engine-smoke:huainan-song`                 | story-chapter   | pass     | 续资治通鉴/卷089                                    | https://liudicsu.github.io/china-history-map/?m=story&story=engine-smoke&ch=2 |                        |
| 52  | `story:song-jin-huaiqin:caishi-1161`              | story-chapter   | pass     | 宋史/卷032                                          | https://liudicsu.github.io/china-history-map/story/song-jin-huaiqin/          |                        |
| 53  | `wall:jin-jiehao-central`                         | wall            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/                                 |                        |
| 54  | `water:liangshan-po:expansion-1000-1128`          | water           | pass     | 续资治通鉴/卷077                                    | https://liudicsu.github.io/china-history-map/                                 |                        |
| 55  | `water:yellow-river:1060-ergu-dongliu`            | water           | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/                                 |                        |
| 56  | `work:bian-he`                                    | work            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/                                 |                        |
| 57  | `work:jiangnan-canal`                             | work            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/                                 |                        |

| 抽检人 | 日期 | 通过条数 | 通过率（要求 ≥ 95%） |
| ------ | ---- | -------- | -------------------- |
|        |      |          |                      |

## 5. C.5 真机 S1 走查表

**状态：待真机实测**

S1（DESIGN）：「我在杭州，两千年来这里叫什么、归谁管、西湖和钱塘江怎么变」。可访问性不作门禁（D1 已接受风险）。

### iOS Safari

| #   | S1 核心路径核对项                                                                      | 实测结果 | 问题记录 |
| --- | -------------------------------------------------------------------------------------- | -------- | -------- |
| 1   | 打开公开站首页，页面与底图正常加载                                                     |          |          |
| 2   | 搜索框输入「杭州」（或「定位到我」）→ 进入查地方模式，地图飞到杭州并选中对应历史县单元 |          |          |
| 3   | 详情面板「沿革」页签显示名称谱系泳道，竖线对应当前年份                                 |          |          |
| 4   | 拖动泳道竖线或主时间轴，县界、上级界、名称标注同步变化                                 |          |          |
| 5   | 开启「锁定地区」后拖动时间轴，相机不动、只换时间                                       |          |          |
| 6   | 「地理」页签：西湖、钱塘江海塘、江南运河杭州段时间条；勾选「在地图上显示」后水体高亮   |          |          |
| 7   | 「来源」页签：各段名称对应的记录与考证原文可展开                                       |          |          |
| 8   | 页面显示 AI 生成标识，无预览横幅（release 构建）                                       |          |          |

| 测试人 | 设备 / 系统版本 | 浏览器版本 | 日期 |
| ------ | --------------- | ---------- | ---- |
|        |                 |            |      |

### 微信内置浏览器

| #   | S1 核心路径核对项                                                                      | 实测结果 | 问题记录 |
| --- | -------------------------------------------------------------------------------------- | -------- | -------- |
| 1   | 打开公开站首页，页面与底图正常加载                                                     |          |          |
| 2   | 搜索框输入「杭州」（或「定位到我」）→ 进入查地方模式，地图飞到杭州并选中对应历史县单元 |          |          |
| 3   | 详情面板「沿革」页签显示名称谱系泳道，竖线对应当前年份                                 |          |          |
| 4   | 拖动泳道竖线或主时间轴，县界、上级界、名称标注同步变化                                 |          |          |
| 5   | 开启「锁定地区」后拖动时间轴，相机不动、只换时间                                       |          |          |
| 6   | 「地理」页签：西湖、钱塘江海塘、江南运河杭州段时间条；勾选「在地图上显示」后水体高亮   |          |          |
| 7   | 「来源」页签：各段名称对应的记录与考证原文可展开                                       |          |          |
| 8   | 页面显示 AI 生成标识，无预览横幅（release 构建）                                       |          |          |

| 测试人 | 设备 / 系统版本 | 浏览器版本 | 日期 |
| ------ | --------------- | ---------- | ---- |
|        |                 |            |      |

### 国产浏览器（填写名称与版本：　　　　）

| #   | S1 核心路径核对项                                                                      | 实测结果 | 问题记录 |
| --- | -------------------------------------------------------------------------------------- | -------- | -------- |
| 1   | 打开公开站首页，页面与底图正常加载                                                     |          |          |
| 2   | 搜索框输入「杭州」（或「定位到我」）→ 进入查地方模式，地图飞到杭州并选中对应历史县单元 |          |          |
| 3   | 详情面板「沿革」页签显示名称谱系泳道，竖线对应当前年份                                 |          |          |
| 4   | 拖动泳道竖线或主时间轴，县界、上级界、名称标注同步变化                                 |          |          |
| 5   | 开启「锁定地区」后拖动时间轴，相机不动、只换时间                                       |          |          |
| 6   | 「地理」页签：西湖、钱塘江海塘、江南运河杭州段时间条；勾选「在地图上显示」后水体高亮   |          |          |
| 7   | 「来源」页签：各段名称对应的记录与考证原文可展开                                       |          |          |
| 8   | 页面显示 AI 生成标识，无预览横幅（release 构建）                                       |          |          |

| 测试人 | 设备 / 系统版本 | 浏览器版本 | 日期 |
| ------ | --------------- | ---------- | ---- |
|        |                 |            |      |
