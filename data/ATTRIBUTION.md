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

- `geoboundaries-chn-adm2`：geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据
- `naturalearth`：Natural Earth（公有领域，v5.1.1）

## `core` — CC-BY-NC-4.0

（尚无数据）

## `admin` — CC-BY-NC-SA-4.0

（尚无数据）

## `eras` — CC-BY-SA-4.0

（尚无数据）

## `osm` — ODbL-1.0

（尚无数据）

## `econ-sa` — CC-BY-SA-4.0

（尚无数据）

## `econ-nc` — CC-BY-NC-SA-4.0

（尚无数据）

## `dem` — LicenseRef-Copernicus-DEM

（尚无数据）
