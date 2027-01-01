# M-C 就绪清单（待所有者签核 / 抽检 / 真机实测）

> 本文件由 TR-195 依据仓库真实文件整理，只提供核对清单与空白记录栏。
> **本文件不是签核记录**：所有人工项均未完成，任何「通过」结论只能由项目所有者本人填写。
> 所有者签核后请另行写入 `docs/review/sensitive-907-1279.md`（C.2）与 `docs/review/spot-check-m-c.md`（C.3），本清单不替代这两个文件。

## 0. 状态总览

| 项目 | 内容                                                                                              | 状态                   |
| ---- | ------------------------------------------------------------------------------------------------- | ---------------------- |
| C.1  | 标准画法终检签核（含 `OPEN_ISSUES.md` CN-1 待决项）                                               | 待所有者签核           |
| C.2  | 敏感区域逐年份切片签核（11 处）                                                                   | 待所有者签核           |
| C.3  | 内容核对：`review/*.json` 覆盖率与保留 doubt 条目决断                                             | 待所有者决断           |
| C.3  | 所有者抽检 ≥ 10%（57 / 562）                                                                      | 待所有者抽检           |
| C.3′ | `docs/DATA.md` §4.1 ◐/⚠️ 政权、562/562 全量审查与 27 条 doubt 可见标注、`OPEN_ISSUES.md` 无阻塞项 | 待所有者核对           |
| C.4  | 发布构建与体积（`npm run accept:mc`）                                                             | 自动化门禁，见脚本输出 |
| C.5  | 真机走通 S1（iOS Safari、微信内置浏览器、一款国产浏览器）                                         | 待真机实测             |

## 1. 自动化门禁

`npm run accept:mc -- --dist-dir <完整发布目录>` 默认串行执行：`tsc --noEmit`、`eslint . --max-warnings=0`、`prettier --check .`、`style-lint.ts`（强制 0 error / 0 warning）、`ai-label.ts`（100%）、`BUILD_KIND=release review.ts`（覆盖 100%、0 fail，如实输出 pass/doubt/fail 计数）、`validate:bundle`、`size.ts`（≤ 450 MB）。默认另外执行不依赖已抓取或构建数据的 17 项数据校验（已纳入 `lessons`、`licenses`、`locators`、`quotes` 与 `refs`，`lessons` 与 `quotes` 支持 `data-raw/wikisource` → `data-src/wikisource-frozen` 只读回退），以及干净树上可运行的 160 个 unit/gates 测试（TR-238 新增 `tests/unit/tr238-r9-p2.test.ts`；TR-237 新增 `tests/unit/tr237-r8-p2.test.ts`；TR-236 新增 `tests/unit/tr236-r8-p1.test.ts`；TR-235 新增 `tests/unit/tr235-focus-and-guided-dock.test.ts`；TR-234 新增 `tests/unit/tr234-r7-p2.test.ts`；TR-233 新增 `tests/unit/tr233-r7-p1.test.ts`；TR-232 新增 `tests/unit/tr232-onboarding-compare.test.ts`；TR-230 新增 `tests/unit/tr230-overlay-and-tree-timing.test.ts`；TR-228 新增 `tests/unit/tr228-r6-p2.test.ts`；TR-227 新增 `tests/unit/tr227-r6-p1.test.ts`；TR-225 新增 `tests/unit/tr225-search-pinyin-boundary.test.ts`；TR-223 新增 `tests/unit/tr223-p2.test.ts`；TR-222 新增 `tests/unit/tr222-p1.test.ts`；TR-220 新增 `tests/unit/tr220-lazy-loading.test.ts`；TR-219 新增 `tests/unit/tr219-reader-jargon.test.ts`；TR-218 新增 `tests/unit/tr218-p2.test.ts`；TR-216 新增 `tests/unit/async-resilience.test.ts`；TR-214 新增 `tests/unit/tr214-p2.test.ts`；TR-212 新增 `tests/unit/z-index-layers.test.ts`；TR-209 新增 `tests/unit/app-url-sync.test.ts`；TR-208 新增 `tests/unit/wall-retry.test.ts` 与 `tests/unit/swipe-overlay.test.ts`；TR-207 新增 `tests/unit/dialog-focus.test.ts` 与 `tests/unit/app-url-index-sync.test.ts`；TR-206 修复夹具后纳入 `tests/gates/validate-fails.test.ts`；已纳入 `tests/gates/lessons.test.ts`、`tests/gates/locator-map.test.ts`、`tests/gates/territory-tr53.test.ts`、TR-205 修复后的 `tests/gates/style-sources.test.ts` 与 `tests/unit/entity-panel.test.ts` 及 6 项新增单测；`tests/gates/territory-tr52.test.ts` 因 TR-92 新增的 `piece:mongol-yuan-tan-m053e-1208`（1208 年）与 TR-52 存档裂缝 H（1111 年）跨年份几何相交约 0.0033 km² 仍有 3 条 overlap 断言失败，涉及已裁定疆域存档口径，留在 `--full` 待专项裁定）；加 `--full` 则改为执行全量 `npm run data:validate` 与全量 `npx vitest run --project unit --project gates`。

GitHub Actions CI（`.github/workflows/ci.yml`）的必过门禁 `clean-gate` 在每次 `pull_request` / `push` 上运行，不下载 Harvard Dataverse 数据，串行执行 `tsc`、`eslint --max-warnings=0`、`prettier --check .`，并通过 `accept-mc.ts --step <id>` 执行与上述相同判定的 `test-clean`、`data-validate-clean`、`style-lint`、`ai-label`、`review`，最后执行 `BUILD_KIND=release` `vite build`。原有全量数据作业 `ci` 保留全部步骤，暂设为非阻断（`continue-on-error: true`）。

自动化门禁通过不等于 M-C 通过：C.1、C.2、C.3 抽检与 C.5 仍需人工完成。

## 2. 保留 doubt 的 27 条复核单

当前 `review/*.json` 中 `status === "doubt"` 共 27 条：pass 4、piece 6、regime 1、story 6、wall 3、water 4、work 3。其中 piece 6 条为 CHGIS V6 多府州合成快照；其余 21 条为非 piece 条目。以下原因逐字摘自各复核单的 `rationale`。

| #   | 实体 ID                                  | 类型            | 复核单                                               | 当前说明（rationale）                                                                                                                                                                                                                           | 客观缺口                                                                     | 直达深链                                                                                                                                                 |
| --- | ---------------------------------------- | --------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `pass:jianmen`                           | pass            | `review/pass:jianmen.json`                           | 钉点取自社区/商业地图坐标并核对官方地名（中文维基四川国保列表社区坐标 32°12′47″N 105°33′48″E；人工核对落在剑阁县剑门关镇。国务院/省局名单确认遗址但不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。 | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            | https://liudicsu.github.io/china-history-map/?t=1111&c=105.56333,32.21306&z=11                                                                           |
| 2   | `pass:juyong`                            | pass            | `review/pass:juyong.json`                            | 钉点取自社区/商业地图坐标并核对官方地名（中文维基「居庸关云台」社区坐标 40°17′20.4″N 116°4′4.8″E；人工核对南口镇关城内。国保名单不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。                    | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            | https://liudicsu.github.io/china-history-map/?t=1111&c=116.068,40.289&z=11                                                                               |
| 3   | `pass:tongguan`                          | pass            | `review/pass:tongguan.json`                          | 钉点取自社区/商业地图坐标并核对官方地名（Bigemap「潼关古城」POI 110.28981,34.603203；人工核对港口镇城北村唐—明故城。国保确认地名但不含坐标）。无可核验冻结原文引文；不把坐标归因于国务院国保名单。battles 暂空见 OPEN_ISSUES。                  | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            | https://liudicsu.github.io/china-history-map/?t=1111&c=110.28981,34.603203&z=11                                                                          |
| 4   | `pass:yanmen`                            | pass            | `review/pass:yanmen.json`                            | 钉点取自中文维基「雁门关」条目社区坐标 39°11′13″N 112°51′48″E，并核对代县官方地名。中文维基山西国保列表该行无经纬度；国务院国保名单确认遗址但不含坐标。西陉在西南约 5 km 未钉。无可核验冻结原文引文。battles 暂空见 OPEN_ISSUES。               | 钉点坐标来自社区/商业地图，非官方公布坐标；无冻结原文引文可核坐标            | https://liudicsu.github.io/china-history-map/?t=1111&c=112.86333,39.18694&z=11                                                                           |
| 5   | `piece:northern-song-chgis-1000`         | territory-piece | `review/piece:northern-song-chgis-1000.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1000                                                                                                     |
| 6   | `piece:northern-song-chgis-1040`         | territory-piece | `review/piece:northern-song-chgis-1040.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1040                                                                                                     |
| 7   | `piece:northern-song-chgis-1080`         | territory-piece | `review/piece:northern-song-chgis-1080.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1080                                                                                                     |
| 8   | `piece:northern-song-chgis-1100`         | territory-piece | `review/piece:northern-song-chgis-1100.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1100                                                                                                     |
| 9   | `piece:northern-song-chgis-1111`         | territory-piece | `review/piece:northern-song-chgis-1111.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1111                                                                                                     |
| 10  | `piece:northern-song-chgis-1126`         | territory-piece | `review/piece:northern-song-chgis-1126.json`         | 疆域切片主要为几何/数据集来源，无可用冻结原文引文可核；诚实存疑。                                                                                                                                                                               | CHGIS V6 多府州合成快照，几何/数据集来源，冻结原典无可逐字核验的单一建置条目 | https://liudicsu.github.io/china-history-map/?t=1126                                                                                                     |
| 11  | `regime:guge`                            | regime          | `review/regime:guge.json`                            | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1000&c=79.8,31.5&z=7                                                                                     |
| 12  | `story:bian-river:abandoned-after-1128`  | story-chapter   | `review/story:bian-river:abandoned-after-1128.json`  | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/bian-river/ · https://liudicsu.github.io/china-history-map/?m=story&story=bian-river&ch=7             |
| 13  | `story:huanghe-beiliu:du-chong-1128`     | story-chapter   | `review/story:huanghe-beiliu:du-chong-1128.json`     | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/huanghe-beiliu/ · https://liudicsu.github.io/china-history-map/?m=story&story=huanghe-beiliu&ch=7     |
| 14  | `story:huanghe-beiliu:ergu-dongliu`      | story-chapter   | `review/story:huanghe-beiliu:ergu-dongliu.json`      | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/huanghe-beiliu/ · https://liudicsu.github.io/china-history-map/?m=story&story=huanghe-beiliu&ch=4     |
| 15  | `story:huanghe-beiliu:han-course-before` | story-chapter   | `review/story:huanghe-beiliu:han-course-before.json` | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/huanghe-beiliu/ · https://liudicsu.github.io/china-history-map/?m=story&story=huanghe-beiliu&ch=1     |
| 16  | `story:song-jin-huaiqin:jianmen-3d`      | story-chapter   | `review/story:song-jin-huaiqin:jianmen-3d.json`      | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/song-jin-huaiqin/ · https://liudicsu.github.io/china-history-map/?m=story&story=song-jin-huaiqin&ch=3 |
| 17  | `story:song-jin-huaiqin:tongguan-3d`     | story-chapter   | `review/story:song-jin-huaiqin:tongguan-3d.json`     | 本章/专题无 quote.text 可核（或仅有二次整理说明）；诚实存疑，不编造摘录。                                                                                                                                                                       | 章节无可核验的 quote.text（或仅有二次整理说明）                              | https://liudicsu.github.io/china-history-map/story/song-jin-huaiqin/ · https://liudicsu.github.io/china-history-map/?m=story&story=song-jin-huaiqin&ch=5 |
| 18  | `wall:jin-jiehao-central`                | wall            | `review/wall:jin-jiehao-central.json`                | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     | https://liudicsu.github.io/china-history-map/?t=1208&c=114.4811,43.0675&z=6                                                                              |
| 19  | `wall:jin-jiehao-east`                   | wall            | `review/wall:jin-jiehao-east.json`                   | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     | https://liudicsu.github.io/china-history-map/?t=1208&c=122.24,47.2529&z=7                                                                                |
| 20  | `wall:jin-jiehao-west`                   | wall            | `review/wall:jin-jiehao-west.json`                   | 金界壕段：几何来自 Geofabrik china + osmium（ODbL）；dynastyGuess 来自 greatwallarchive 金代点 2 km 缓冲且 reviewed=false。塘泊/堡寨本票省略。无可核验冻结原文引文钉死逐段始建年。                                                              | 几何来自 OSM（ODbL），朝代推断未经人工复核；无冻结原文引文钉死逐段始建年     | https://liudicsu.github.io/china-history-map/?t=1208&c=111.2026,41.873&z=7                                                                               |
| 21  | `water:tai-hu:1000-modern-proxy`         | water           | `review/water:tai-hu:1000-modern-proxy.json`         | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1000&c=120.2704,31.2841&z=9                                                                              |
| 22  | `water:yellow-river:1060-ergu-dongliu`   | water           | `review/water:yellow-river:1060-ergu-dongliu.json`   | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1060&c=116.603,36.7967&z=7                                                                               |
| 23  | `water:yellow-river:1128-nanliu`         | water           | `review/water:yellow-river:1128-nanliu.json`         | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1128&c=117.6788,34.031&z=7                                                                               |
| 24  | `water:yellow-river:han-course-907-1048` | water           | `review/water:yellow-river:han-course-907-1048.json` | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1000&c=116.5435,36.5946&z=7                                                                              |
| 25  | `work:bian-he`                           | work            | `review/work:bian-he.json`                           | 无 fail，但存在无法核验的引文或缺页/定位问题；诚实存疑（doubt 不得视为已发布核验通过）。                                                                                                                                                        | 引文 locator 无效或不完整，无法定位冻结原文                                  | https://liudicsu.github.io/china-history-map/?t=1080&c=116.2413,34.0363&z=7                                                                              |
| 26  | `work:jiangnan-canal`                    | work            | `review/work:jiangnan-canal.json`                    | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1080&c=120.2058,31.323&z=8                                                                               |
| 27  | `work:zhen-yang-chu-si-locks`            | work            | `review/work:zhen-yang-chu-si-locks.json`            | 实体无可核验的冻结原文引文；诚实存疑，不编造摘录。                                                                                                                                                                                              | 冻结原典中无可核验的一手引文                                                 | https://liudicsu.github.io/china-history-map/?t=1080&c=119.056,32.7963&z=8                                                                               |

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

| 区域        | 预设视角深链                                                            | 907 | 920 | 955 | 960 | 978 | 1000 | 1040 | 1080 | 1100 | 1111 | 1126 | 1142 | 1208 |
| ----------- | ----------------------------------------------------------------------- | --- | --- | --- | --- | --- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| 台湾        | https://liudicsu.github.io/china-history-map/?t=1111&c=121.0,23.7&z=7   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 南海        | https://liudicsu.github.io/china-history-map/?t=1111&c=114.5,14.5&z=5   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 新疆        | https://liudicsu.github.io/china-history-map/?t=1111&c=85.5,41.5&z=5    |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 西藏        | https://liudicsu.github.io/china-history-map/?t=1111&c=89.0,31.0&z=5.5  |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 东北        | https://liudicsu.github.io/china-history-map/?t=1111&c=125.0,44.5&z=5.5 |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 燕云十六州  | https://liudicsu.github.io/china-history-map/?t=1111&c=115.5,40.0&z=7   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 河西与西夏  | https://liudicsu.github.io/china-history-map/?t=1111&c=103.5,38.5&z=6   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 大理        | https://liudicsu.github.io/china-history-map/?t=1111&c=100.2,25.6&z=7   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 大瞿越/大越 | https://liudicsu.github.io/china-history-map/?t=1111&c=105.8,21.0&z=7   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 高丽北界    | https://liudicsu.github.io/china-history-map/?t=1111&c=125.8,40.0&z=7   |     |     |     |     |     |      |      |      |      |      |      |      |      |
| 澎湖        | https://liudicsu.github.io/china-history-map/?t=1111&c=119.6,23.6&z=9   |     |     |     |     |     |      |      |      |      |      |      |      |      |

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

深链说明：regime、story 链接到对应静态摘要页（story 章节链接到所属专题页）；lesson 使用主站 `lesson=` 参数；piece 使用主站 `t=` 年份参数（取实体 ID 末尾年份）；无静态摘要页的政权及被排除的 `engine-smoke` 专题改链主站交互深链；event、pass、wall、water、work 均附带对应历史年份 `t=` 与中心坐标 `c=lon,lat&z=` 直达视角。

| #   | 实体 ID                                           | 类型            | 当前状态 | 主引文卷次                                          | 深链                                                                           | 抽检结论（所有者填写） |
| --- | ------------------------------------------------- | --------------- | -------- | --------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------- |
| 1   | `event:caishi-1161`                               | event           | pass     | 宋史/卷032                                          | https://liudicsu.github.io/china-history-map/?t=1161&c=118.483,31.667&z=10     |                        |
| 2   | `event:haoshuichuan-1041`                         | event           | pass     | 宋史/卷011；宋史/卷485                              | https://liudicsu.github.io/china-history-map/?t=1041&c=106.05,35.95&z=9        |                        |
| 3   | `lesson:caishi-1161`                              | lesson          | pass     | 宋史/卷032；金史/卷5；金史/卷6                      | https://liudicsu.github.io/china-history-map/?lesson=caishi-1161               |                        |
| 4   | `lesson:chanyuan-1004:q2`                         | lesson-quiz     | pass     | 宋史/卷007；辽史/卷14                               | https://liudicsu.github.io/china-history-map/?lesson=chanyuan-1004             |                        |
| 5   | `lesson:five-dynasties-to-yuan:q-907-regime`      | lesson-quiz     | pass     | 新五代史/卷02                                       | https://liudicsu.github.io/china-history-map/?lesson=five-dynasties-to-yuan    |                        |
| 6   | `lesson:liao-song-xia-1111:q1`                    | lesson-quiz     | pass     | 辽史/卷4；辽史/卷14；宋史/卷468                     | https://liudicsu.github.io/china-history-map/?lesson=liao-song-xia-1111        |                        |
| 7   | `lesson:longxing-1165:q3`                         | lesson-quiz     | pass     | 宋史/卷033；金史/卷6                                | https://liudicsu.github.io/china-history-map/?lesson=longxing-1165             |                        |
| 8   | `lesson:xia-1227:q1`                              | lesson-quiz     | pass     | 宋史/卷486                                          | https://liudicsu.github.io/china-history-map/?lesson=xia-1227                  |                        |
| 9   | `pass:jianmen`                                    | pass            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1111&c=105.56333,32.21306&z=11 |                        |
| 10  | `piece:chgis-chengde-920`                         | territory-piece | pass     | 新五代史/卷60                                       | https://liudicsu.github.io/china-history-map/?t=920                            |                        |
| 11  | `piece:chgis-yiwu-920`                            | territory-piece | pass     | 新五代史/卷60                                       | https://liudicsu.github.io/china-history-map/?t=920                            |                        |
| 12  | `piece:northern-song-chgis-1040`                  | territory-piece | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1040                           |                        |
| 13  | `piece:northern-song-tan-fj-zhangzhou-1111`       | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 14  | `piece:northern-song-tan-gn-he-1111`              | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 15  | `piece:northern-song-tan-gn-nanxiong-1111`        | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 16  | `piece:northern-song-tan-gn-xin-1111`             | territory-piece | pass     | 宋史/卷090                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 17  | `piece:northern-song-tan-hb-baodingjun-1111`      | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 18  | `piece:northern-song-tan-hb-guangxinjun-1111`     | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 19  | `piece:northern-song-tan-hb-weizhou-1111`         | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 20  | `piece:northern-song-tan-hd-daizhou-1111`         | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 21  | `piece:northern-song-tan-hd-pingdingjun-1111`     | territory-piece | pass     | 宋史/卷086                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 22  | `piece:northern-song-tan-hn-gaoyoujun-1111`       | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 23  | `piece:northern-song-tan-hn-sizhou-1111`          | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 24  | `piece:northern-song-tan-jd-xingrenfu-1111`       | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 25  | `piece:northern-song-tan-jdd-weizhou-1111`        | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 26  | `piece:northern-song-tan-jh-guizhou-jinghu-1111`  | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 27  | `piece:northern-song-tan-jh-xiazhou-1111`         | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 28  | `piece:northern-song-tan-jn-jizhou-jiangxi-1111`  | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 29  | `piece:northern-song-tan-jn-yunzhou-1111`         | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 30  | `piece:northern-song-tan-jx-zhengzhou-1111`       | territory-piece | pass     | 宋史/卷085                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 31  | `piece:northern-song-tan-lz-changzhou-1111`       | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 32  | `piece:northern-song-tan-lz-wuzhou-1111`          | territory-piece | pass     | 宋史/卷088                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 33  | `piece:northern-song-tan-m0525-hezhongfu-1111`    | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 34  | `piece:northern-song-tan-m0525-xiezhou-1111`      | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 35  | `piece:northern-song-tan-m0526-jiezhou-1111`      | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 36  | `piece:northern-song-tan-m0526-xiningzhou-1111`   | territory-piece | pass     | 宋史/卷087                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 37  | `piece:northern-song-tan-sc11-zunyi-1111`         | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 38  | `piece:northern-song-tan-sc2-qianzhou-1111`       | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 39  | `piece:northern-song-tan-sc5-pengzhou-peng-1111`  | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 40  | `piece:northern-song-tan-sc6-yongkangjun-1111`    | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 41  | `piece:northern-song-tan-sc8-wenzhou-qushui-1111` | territory-piece | pass     | 宋史/卷089                                          | https://liudicsu.github.io/china-history-map/?t=1111                           |                        |
| 42  | `regime:bohai`                                    | regime          | pass     | 辽史/卷2；辽史/卷38；旧唐书/卷199下；资治通鉴/卷210 | https://liudicsu.github.io/china-history-map/?t=907                            |                        |
| 43  | `regime:dingnan`                                  | regime          | pass     | 宋史/卷485；资治通鉴/卷254                          | https://liudicsu.github.io/china-history-map/regime/dingnan/                   |                        |
| 44  | `regime:guiyi`                                    | regime          | pass     | 宋史/卷001；宋史/卷490；新五代史/卷74；宋史/卷485   | https://liudicsu.github.io/china-history-map/?t=914                            |                        |
| 45  | `regime:karakhanid`                               | regime          | pass     | 宋史/卷490；辽史/卷30                               | https://liudicsu.github.io/china-history-map/?t=1000                           |                        |
| 46  | `regime:later-tang`                               | regime          | pass     | 新五代史/卷05；新五代史/卷07                        | https://liudicsu.github.io/china-history-map/regime/later-tang/                |                        |
| 47  | `regime:nong-zhigao`                              | regime          | pass     | 宋史/卷495；宋史/卷012                              | https://liudicsu.github.io/china-history-map/regime/nong-zhigao/               |                        |
| 48  | `regime:southern-han`                             | regime          | pass     | 新五代史/卷65                                       | https://liudicsu.github.io/china-history-map/regime/southern-han/              |                        |
| 49  | `regime:wu-xi-shu`                                | regime          | pass     | 宋史/卷038；宋史/卷475                              | https://liudicsu.github.io/china-history-map/?t=1207                           |                        |
| 50  | `story:bian-river`                                | story           | pass     | 宋史/卷001；宋史/卷003                              | https://liudicsu.github.io/china-history-map/story/bian-river/                 |                        |
| 51  | `story:engine-smoke:huainan-song`                 | story-chapter   | pass     | 续资治通鉴/卷089                                    | https://liudicsu.github.io/china-history-map/?m=story&story=engine-smoke&ch=2  |                        |
| 52  | `story:song-jin-huaiqin:caishi-1161`              | story-chapter   | pass     | 宋史/卷032                                          | https://liudicsu.github.io/china-history-map/story/song-jin-huaiqin/           |                        |
| 53  | `wall:jin-jiehao-central`                         | wall            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1208&c=114.4811,43.0675&z=6    |                        |
| 54  | `water:liangshan-po:expansion-1000-1128`          | water           | pass     | 续资治通鉴/卷077                                    | https://liudicsu.github.io/china-history-map/?t=1080&c=116.163,35.8404&z=8     |                        |
| 55  | `water:yellow-river:1060-ergu-dongliu`            | water           | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1060&c=116.603,36.7967&z=7     |                        |
| 56  | `work:bian-he`                                    | work            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1080&c=116.2413,34.0363&z=7    |                        |
| 57  | `work:jiangnan-canal`                             | work            | doubt    | —（无引文出处）                                     | https://liudicsu.github.io/china-history-map/?t=1080&c=120.2058,31.323&z=8     |                        |

| 抽检人 | 日期 | 通过条数 | 通过率（要求 ≥ 95%） |
| ------ | ---- | -------- | -------------------- |
|        |      |          |                      |

### 4.1 C.3′ 独立核对项（`docs/DATA.md` §4.1 ◐/⚠️、562/562 与 `OPEN_ISSUES.md`）

**状态：待所有者核对**

- [ ] `docs/DATA.md` §4.1 中标为 ◐ / ⚠️ 的政权已逐条确认口径，与线上静态页及图例一致
- [ ] 全量 `review/*.json` 覆盖 562 / 562（535 pass / 27 doubt / 0 fail），27 条 `doubt` 已在交互界面与静态摘要页显式展示「待复核 / 存疑」标识且 535 条 `pass` 零误显
- [ ] `docs/OPEN_ISSUES.md` 除待所有者拍板的 CN-1 外无其他阻塞项

| 核对人 | 日期 | 结论 |
| ------ | ---- | ---- |
|        |      |      |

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

## 6. 发布与回滚指南（`v0.1-mvp` tag / `pages.yml` / `pages-site`）

### 6.1 打 `v0.1-mvp` tag 触发 `.github/workflows/pages.yml` 的预期行为

仓库 `.github/workflows/pages.yml` 仅在推送 `v*` 或 `preview-*` tag 时触发（推 `main` 或 PR 不会部署线上站点）。推送 `v0.1-mvp` tag 后，工作流将按以下顺序串行执行：

1. `build` 作业以 `BUILD_KIND=release` 运行（无 `noindex`、无开发预览横幅、输出 `review-summary.json` 与含 `Sitemap` 的 `robots.txt`）；
2. 校验 `Tagged commit must be on main`（tag 指向的 commit 必须是 `origin/main` 的祖先）；
3. 安装 Node（`.nvmrc`）与系统工具（`scripts/setup-tools.sh` 并 `--check`）；
4. 尝试恢复三组精确键缓存（无 `restore-keys`）：`data-raw-misc-*`（非 CHGIS 原始数据）、`data-raw-chgis-*`（CHGIS V6，EULA 不入库）、`dem-pmtiles-*`（`dem-cn-z7.pmtiles` 与 `dem-mvp-z10.pmtiles`）；
5. 运行 `npm run data:fetch`、`npm run data:build`、`npm run check`、安装 Chromium/WebKit 并运行 `npm run e2e`、`npm run build`、`npm run validate:bundle`、`npx tsx scripts/validate/size.ts`；
6. 上传 `reports-v0.1-mvp` artifact（保留 90 天）及 `dist` Pages artifact；
7. `deploy` 作业通过 `actions/deploy-pages@v4` 发布至 `github-pages` 环境，并轮询 `https://liudicsu.github.io/china-history-map/`（最多 8 次、间隔 15s）确认返回 HTTP 200。

### 6.2 当前部署源、Harvard Dataverse 403/429 失败应对与手动 `pages-site` 发布 / 回滚

- **当前 GitHub Pages 实际部署源**：`pages-site` 分支根目录 `/`（legacy branch deployment）。GitHub API 已确认 `build_type=legacy`、`source={branch: "pages-site", path: "/"}`。线上站点以 `origin/pages-site` 分支根目录内容为准。
- **已知风险（Harvard Dataverse 403/429）**：当 `data-raw-chgis-*` 缓存未命中时，`npm run data:fetch` 会向 Harvard Dataverse 请求 CHGIS V6 压缩包；若遭遇 403/429 限流或拦截，CI `build` 作业会直接失败中止（严禁绕过或伪造数据）。
- **应对步骤**：
  1. 先等待限流窗口后在 GitHub Actions 重跑，或在具备本地已验证 `data-raw/chgis-v6` 与 `origin/pages-site` 56 个冻结 `data/` 文件的环境中复核构建；
  2. 若需采用已验证的 `pages-site` 分支发布链路：基于最新 `origin/main` 执行 `BUILD_KIND=release npm run build` 产出站点壳与 `review-doubt.json`/`robots.txt`/`favicon.svg`，合入经校验的 `origin/pages-site` 56 个 `data/` 文件，执行 `npm run build:static-pages -- --out-dir <dist> --data-dir <dist>/data --build-kind release`，串行跑通 `npm run accept:mc -- --dist-dir <dist>`（10/10 PASS）后再发布。
- **回滚到上一个已知良好 `pages-site` 提交（Harvard Dataverse 403/429 恢复前的优先路径）**：
  在 Harvard Dataverse 403/429 恢复前，优先直接基于 `pages-site` 分支上一个已知正常提交执行回退推送，不要优先重新触发依赖 `data:fetch` 的 `.github/workflows/pages.yml`。采用新建回滚提交的标准、非破坏性 git 流程（不改写历史、不强推）：
  1. 获取远端 `pages-site` 并选择已知正常提交：

     ```bash
     git fetch origin pages-site
     git log origin/pages-site --oneline -n 10
     ```

  2. 在新的独立工作树中以 detached HEAD 基于 `origin/pages-site`，并记录当前状态：

     ```bash
     git worktree add --detach ../pages-site-rollback origin/pages-site
     cd ../pages-site-rollback
     git log -1 --oneline
     git status --short
     ```

  3. 将整个工作树和索引精确恢复为目标提交（会一并删除目标提交中不存在的新文件）：

     ```bash
     git read-tree -u --reset <已知正常 SHA>
     ```

  4. 用 `git diff --cached <已知正常 SHA>` 检查恢复内容（输出应为空），然后创建一个新的回滚提交：

     ```bash
     git diff --cached <已知正常 SHA>
     git commit -m "Rollback pages-site to <已知正常 SHA>"
     ```

  5. 核对新提交与已知正常提交内容完全一致（`git diff <已知正常 SHA> HEAD` 应为空），完成验收后普通推送，禁止强推：

     ```bash
     git diff <已知正常 SHA> HEAD
     git push origin HEAD:pages-site
     ```

  6. 部署完成后按 §6.3 核对线上状态。

### 6.3 公开站上线后 3 分钟核对（待上线后由所有者逐项勾选）

- [ ] `https://liudicsu.github.io/china-history-map/build-info.json`：`buildKind` 为 `"release"` 且 `commit` 与本次发布 commit 一致
- [ ] `https://liudicsu.github.io/china-history-map/data/ATTRIBUTION.md`：返回 HTTP 200 且内容非空（页脚「数据来源与署名（ATTRIBUTION）」链接可直达）
- [ ] 站点根目录 `robots.txt` 与 `favicon.svg`：上线后均返回 HTTP 200，且 `robots.txt` 声明 `Sitemap: https://liudicsu.github.io/china-history-map/sitemap.xml`
- [ ] 浏览器强刷 / 二次访问：Service Worker 顺利升级到新版本缓存，无旧缓存卡死或空白页，主地图与 535 静态摘要页均可正常访问

| 上线核对人 | 发布版本 / Commit | 核对时间 | 结论 |
| ---------- | ----------------- | -------- | ---- |
|            |                   |          |      |
