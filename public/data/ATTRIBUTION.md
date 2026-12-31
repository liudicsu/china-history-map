# 数据许可与署名 / Data Licenses and Attribution

本站是**汇编作品**（collection）：代码以 MIT 许可发布，数据按来源许可分包发布（`public/data/<pkg>/`）。各包保留自己的许可，只在运行时作为独立图层或文件叠加显示，不在源数据层合并改编。详见 `docs/DATA.md` §1 与 §1.2。

> 本文件由 `scripts/build/attribution.ts` 根据各包 `SOURCES.json` 自动生成，请勿手工编辑。

## 数据包与许可 / Packages and licenses

| 数据包 / Package | 许可 / License |
| --- | --- |
| `core` | CC-BY-NC-4.0 |
| `admin` | CC-BY-NC-SA-4.0 |
| `eras` | CC-BY-SA-4.0 |
| `osm` | ODbL-1.0 |
| `econ-sa` | CC-BY-SA-4.0 |
| `econ-nc` | CC-BY-NC-SA-4.0 |
| `dem` | LicenseRef-Copernicus-DEM |

## 仅引事实的二手著作 / Citation-only secondary works

`LicenseRef-citation-only`：受版权保护的现代研究著作，只引用个别事实，注明书名、章节（页码未核时注明“页码待核”），不录原文。这类来源的 SourceRef 不得带 `quote`（`licenses` 门禁检查，含 `data-src/` 中的来源）；它不改变任何数据包的许可，所有数据包都可以引用。

## 必须显示的署名 / Required attribution

以下数据集只要在地图或页面上显示，就必须同时显示其全部署名行（地图右下角署名控件按可见图层取用，`src/lib/attribution.ts`；来源登记 `scripts/validate/datasets.json`）。

- `cbdb`：CBDB（中国历代人物传记资料库，CC BY-NC-SA 4.0）
- `chgis-v6`：CHGIS Version 6（Harvard & Fudan）
- `copernicus-glo30`：Copernicus DEM GLO-30（© European Union）
- `ddbc-time`：DDBC Authority Databases（法鼓文理学院时间规范数据库，CC BY-SA 3.0）
- `geoboundaries-chn-adm2`：geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据
- `greatwallarchive`：greatwallarchive（CC BY 4.0；源自 2012 国家长城资源调查）
- `maddison-2023`：Maddison Project Database 2023（Bolt & van Zanden 2024）
- `mapterhorn`：Mapterhorn（Copernicus GLO-30 Terrarium）
- `naturalearth`：Natural Earth（公有领域，v5.1.1）
- `osm`：© OpenStreetMap contributors
- `tgaz`：TGAZ Temporal Gazetteer（CHGIS，CC BY-NC 4.0）

> 本数据包含 OpenStreetMap 数据：© OpenStreetMap contributors (ODbL 1.0)

## `core` — CC-BY-NC-4.0

- 构建脚本 / script: `scripts/build/basemap.ts`, `scripts/build/campaigns.ts`, `scripts/build/econ.ts`, `scripts/build/graph.ts`, `scripts/build/lessons.ts`, `scripts/build/passes.ts`, `scripts/build/regimes.ts`, `scripts/build/stories.ts`, `scripts/build/story-geoms.ts`, `scripts/build/walls.ts`
- 构建时间 / builtAt: `2026-11-16T15:41:09.651Z`, `2026-11-16T16:21:08.053Z`, `2026-12-31T03:33:49.807Z`, `2026-12-31T04:19:57.362Z`, `2026-12-31T04:19:58.530Z`, `2026-12-31T04:19:59.696Z`, `2026-12-31T04:20:00.865Z`, `2026-12-31T04:20:00.872Z`, `2026-12-31T04:20:01.898Z`, `2026-12-31T04:20:03.048Z`

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `agronomy-rice-density` | PD | — | — | `core/modern-anchors.json` |
| `bai-kung-2011` | CC0-1.0 | — | — | `core/econ-observations.json` |
| `bigemap-tongguan-gucheng` | LicenseRef-citation-only | — | — | `core/passes.json` |
| `bzdt-gs2023-2767` | LicenseRef-bzdt-standard-map | — | — | `core/basemap.pmtiles` |
| `chgis-v6` | LicenseRef-CHGIS-EULA | — | v6 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `chinabaogao-rice-2026-09` | LicenseRef-citation-only | — | — | `core/modern-anchors.json` |
| `ddbc-time` | CC-BY-SA-3.0 | — | — | `core/lessons.json` |
| `fujian-mzt-xzqh-2025` | PD | https://mzt.fujian.gov.cn/gk/zcfg/gfxwj/202507/t20250718_6968735.htm | — | `core/basemap.pmtiles` |
| `fx-rmb-usd-2026-10-22` | LicenseRef-citation-only | — | — | `core/modern-anchors.json` |
| `ge-2013` | PD | — | — | `core/econ-observations.json` |
| `geoboundaries-chn-adm2` | PDDL-1.0 | https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/9469f09592ced973a3448cf66b6100b741b64c0d/releaseData/gbOpen/CHN/ADM2/geoBoundaries-CHN-ADM2.geojson | 9469f09592ced973a3448cf66b6100b741b64c0d | `core/basemap.pmtiles` |
| `greatwallarchive` | CC-BY-4.0 | — | — | `core/walls.json` |
| `houhanshu` | LicenseRef-citation-only | — | — | `core/stories.json`<br>`core/story-geoms.json` |
| `jianyan-xinian-yaolu` | PD | — | — | `core/lessons.json` |
| `jinshi-1975` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `jinshi-2020` | LicenseRef-citation-only | — | — | `core/campaigns.json`<br>`core/stories.json` |
| `jinshi-wikisource` | LicenseRef-citation-only | — | — | `core/stories.json` |
| `jinshi-wikisource` | PD | — | — | `core/lessons.json` |
| `jiu-tangshu` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `jiu-wudaishi-1976` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `lanpeilu` | LicenseRef-citation-only | — | — | `core/route-graph.json` |
| `liaoshi-1974` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `liaoshi-wikisource` | LicenseRef-citation-only | — | — | `core/campaigns.json` |
| `liaoshi-wikisource` | PD | — | — | `core/lessons.json` |
| `maddison-2023` | CC-BY-4.0 | — | — | `core/econ-observations.json` |
| `naturalearth` | PD | — | 5.1.1 | `core/basemap.pmtiles` |
| `naturalearth` | PD | — | v5.1.1 | `core/story-geoms.json` |
| `nbs-2025-gdp-per-capita` | PD | — | — | `core/modern-anchors.json` |
| `nbs-migrant-workers-2025` | PD | — | — | `core/modern-anchors.json` |
| `osm` | ODbL-1.0 | — | — | `core/walls.json` |
| `prc-baselines` | PD | — | — | `core/basemap.pmtiles` |
| `qidan-guozhi` | PD | — | — | `core/lessons.json` |
| `qiuguangming` | LicenseRef-citation-only | — | — | `core/econ-observations.json`<br>`core/unitconv-song.json` |
| `research-b` | LicenseRef-citation-only | — | — | `core/campaigns.json`<br>`core/passes.json`<br>`core/stories.json`<br>`core/walls.json` |
| `research-c-caoyun` | LicenseRef-citation-only | — | — | `core/econ-observations.json` |
| `shaanxi-wenwuzhi` | LicenseRef-citation-only | — | — | `core/passes.json` |
| `shanxi-difangzhi-yanmen` | LicenseRef-citation-only | — | — | `core/passes.json` |
| `silver-spot-ref-2026` | LicenseRef-citation-only | — | — | `core/modern-anchors.json` |
| `songshi` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `songshi-wikisource` | LicenseRef-citation-only | — | — | `core/campaigns.json`<br>`core/econ-observations.json`<br>`core/route-graph.json`<br>`core/stories.json`<br>`core/story-geoms.json` |
| `songshi-wikisource` | PD | — | — | `core/lessons.json` |
| `state-council-guobao` | LicenseRef-citation-only | — | — | `core/campaigns.json`<br>`core/passes.json`<br>`core/stories.json` |
| `suishu` | LicenseRef-citation-only | — | — | `core/route-graph.json`<br>`core/story-geoms.json` |
| `tan-atlas-5` | LicenseRef-citation-only | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `tan-atlas-6` | LicenseRef-citation-only | — | — | `core/lessons.json`<br>`core/route-graph.json`<br>`core/story-geoms.json`<br>`core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `tgaz` | CC-BY-NC-4.0 | — | — | `core/route-graph.json`<br>`core/story-geoms.json` |
| `wikidata` | CC0-1.0 | — | revision 1952540223 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2332636624 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2460133463 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2475395677 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2497960895 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515825490 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515826683 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515870336 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515873441 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515896624 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515897495 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515901492 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515901568 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2515978713 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2516713952 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2516929857 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2523428849 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2526582203 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2526608496 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2526613175 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2526614020 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2526614980 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2529426541 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2534260890 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2535677269 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2535689527 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2536451355 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2537624704 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2541717043 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2549001005 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2552031403 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2553355247 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2554212987 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2556379658 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2556939013 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2557991893 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2558663415 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2558851341 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2559625904 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2559880703 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2559903587 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wikidata` | CC0-1.0 | — | revision 2559906829 | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `wu-chengluo` | LicenseRef-citation-only | — | — | `core/econ-observations.json`<br>`core/unitconv-song.json` |
| `xin-tangshu` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `xin-wudaishi-1974` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `xin-wudaishi-wikisource` | PD | — | — | `core/lessons.json` |
| `xu-zizhi-tongjian` | LicenseRef-citation-only | — | — | `core/stories.json` |
| `xu-zizhi-tongjian` | PD | — | — | `core/lessons.json` |
| `yuanfeng-jiuyu-zhi` | LicenseRef-citation-only | — | — | `core/econ-observations.json`<br>`core/route-graph.json` |
| `yuanshi` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `yuanshi-wikisource` | LicenseRef-citation-only | — | — | `core/campaigns.json` |
| `yuanshi-wikisource` | PD | — | — | `core/lessons.json` |
| `zhwiki-community-coords` | LicenseRef-citation-only | — | — | `core/passes.json` |
| `zizhi-tongjian` | PD | — | — | `core/territory-hand.json`<br>`core/territory-hand.pmtiles` |
| `zuozhuan` | LicenseRef-citation-only | — | — | `core/stories.json` |
| `zuozhuan` | PD | — | — | `core/route-graph.json`<br>`core/story-geoms.json` |

署名 / Attribution：CHGIS Version 6（Harvard & Fudan）；DDBC Authority Databases（法鼓文理学院时间规范数据库，CC BY-SA 3.0）；geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据；Maddison Project Database 2023（Bolt & van Zanden 2024）；Natural Earth（公有领域，v5.1.1）；© OpenStreetMap contributors；TGAZ Temporal Gazetteer（CHGIS，CC BY-NC 4.0）
署名 / Attribution：greatwallarchive（CC BY 4.0；源自 2012 国家长城资源调查）

## `admin` — CC-BY-NC-SA-4.0

- 构建脚本 / script: `scripts/build/blocks.ts`
- 构建时间 / builtAt: `2026-12-07T07:26:39.756Z`

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `geoboundaries-chn-adm2` | PDDL-1.0 | — | — | `admin/hand-piece-clip.json`<br>`admin/territory-units.json`<br>`admin/territory-units.pmtiles`<br>`admin/units.pmtiles` |
| `tgaz` | CC-BY-NC-4.0 | — | — | `admin/hand-piece-clip.json`<br>`admin/territory-units.json`<br>`admin/territory-units.pmtiles`<br>`admin/units.pmtiles` |

署名 / Attribution：geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据；TGAZ Temporal Gazetteer（CHGIS，CC BY-NC 4.0）

## `eras` — CC-BY-SA-4.0

- 构建脚本 / script: `scripts/build/eras.ts`
- 构建时间 / builtAt: `2026-11-16T15:39:15.024Z`

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `bozhai-bian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `chen-yuan-shuorunbiao` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `chenshu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `cppcc-1949-dashiji` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `cppcc-1949-renmin-ribao-0928` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `ddbc-time` | CC-BY-SA-3.0 | https://raw.githubusercontent.com/DILA-edu/Authority-Databases/ff797ea05708759c3b06c750a74fd0b5cff3fa04/authority_time/SQL/authority_time_chinese.sql | ff797ea05708759c3b06c750a74fd0b5cff3fa04 | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `hanshu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `houhanshu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `jinshi-1975` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `jinshi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `jiu-tangshu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `jiu-wudaishi-1976` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `liaoshi-1974` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `liaoshi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `linshi-dazongtong-gaili-tongdian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `mingshi` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `nanming-shigao-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `nanzhao-yeshi-hu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `qingshigao` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `sanchao-beimeng-huibian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `sanguozhi` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `shiji` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `songshi` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `songshi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xin-tangshu` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xin-wudaishi-1974` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xin-wudaishi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xin-yuanshi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xu-changbian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `xu-zizhi-tongjian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `yuanshi-wikisource` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `zhengxie-sige-jueyi-1949` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `zhongyang-renmin-zhengfu-gonggao-1949` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |
| `zizhi-tongjian` | PD | — | — | `eras/eras.json`<br>`eras/event-dates.json`<br>`eras/months.json` |

署名 / Attribution：DDBC Authority Databases（法鼓文理学院时间规范数据库，CC BY-SA 3.0）

## `osm` — ODbL-1.0

© OpenStreetMap contributors (ODbL 1.0)

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `greatwallarchive` | CC-BY-4.0 | — | — | `osm/wall_osm_map.csv`<br>`osm/walls-jin-jiehao.geojson` |
| `osm` | ODbL-1.0 | — | — | `osm/wall_osm_map.csv`<br>`osm/walls-jin-jiehao.geojson` |

署名 / Attribution：greatwallarchive（CC BY 4.0；源自 2012 国家长城资源调查）；© OpenStreetMap contributors

## `econ-sa` — CC-BY-SA-4.0

（尚无数据）

## `econ-nc` — CC-BY-NC-SA-4.0

- 构建脚本 / script: `scripts/build/econ.ts`
- 构建时间 / builtAt: `2026-12-12T04:33:34.856Z`

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `gpih-peng-rice` | LicenseRef-citation-only | — | — | `econ-nc/econ-observations.json` |

## `dem` — LicenseRef-Copernicus-DEM

- 构建脚本 / script: `scripts/build/dem.ts`
- 构建时间 / builtAt: `2026-12-08`

| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |
| --- | --- | --- | --- | --- |
| `copernicus-glo30` | LicenseRef-Copernicus-DEM | — | — | `dem-cn-z7.pmtiles`<br>`dem-mvp-z10.pmtiles` |

署名 / Attribution：Copernicus DEM GLO-30（© European Union）
