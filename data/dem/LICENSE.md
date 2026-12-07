SPDX-License-Identifier: LicenseRef-Copernicus-DEM

# dem 数据包许可

本目录（`public/data/dem/`）发布的高程瓦片以 **Copernicus DEM** 许可条款发布
（`LicenseRef-Copernicus-DEM`，DATA §1 / PACKAGE_LICENSE.dem）。源数据为
Copernicus GLO-30，经 Mapterhorn 分发为 Terrarium 编码 WebP 瓦片后，由本仓库
`scripts/build/dem.ts` 用 `pmtiles extract` 截取。

## 数据来源

- Copernicus GLO-30 DEM（European Union）
- Mapterhorn（https://mapterhorn.com/）Terrarium WebP PMTiles

## 署名

使用本包高程数据时须显示 Copernicus / Mapterhorn 署名（见 SOURCES.json 与
`scripts/validate/datasets.json` 中 `copernicus-glo30` / `mapterhorn` 的 attribution）。
