# CHGIS 邻年裁切扩展（TR-28）

- 日期：2026-10-26（Asia/Shanghai）
- 分支：`m1-chgis-clip-neighbor-years`
- 基线：origin/main `ea31d58`
- **实现选项 A**（已落地）：`CLIP_NEIGHBOR_CHGIS_YEARS` + `clipChgisByTan(..., { neighborChgisYears })`
- 谭图几何：**不改**。五代 / 南唐 fid 8/9 / `pieces-chgis-wudai.geojson`：**不改**。

## 1. 问题

`territory:clip-chgis-by-tan` 原规则：同 `regimeId` 且 `[vf,vt]` **相交**才裁。仓库谭图全为 `vf=vt=1111`，故只有 CHGIS **1111**（fid 19）被裁；1000/1040/1080/1100/1126 与 1111 谭图仍有空间相交（对照报告 ≈18.6 k km²），校验上同政权不同年片不报 T7，但主值上「谭图已描区」仍被邻年 CHGIS 盖住。

## 2. 拟纳入的 neighbor years

| year | fid | 纳入？       | 理由                                        |
| ---: | --: | ------------ | ------------------------------------------- |
| 1000 |  15 | 是           | 同政权有 CHGIS；与 1111 谭图并集相交 ≫ 门禁 |
| 1040 |  16 | 是           | 同上                                        |
| 1080 |  17 | 是           | 同上                                        |
| 1100 |  18 | 是           | 同上                                        |
| 1111 |  19 | （同年路径） | 已裁；邻年列表**不包含** 1111，避免语义混淆 |
| 1126 |  20 | 是           | 同上                                        |

默认常量：`CLIP_NEIGHBOR_CHGIS_YEARS = [1000, 1040, 1080, 1100, 1126]`。  
匹配：`[vf,vt]` 相交 **或**（CHGIS 为单年且 ∈ 邻年列表）。`neighborChgisYears: []` 可关回严格模式。

## 3. 逐 year 面积差

面积：脚本日志为 turf 球面 km²；表中「裁前/裁后」为与对照报告一致的平面 cos 近似（便于和 TR-26 比）。相交在裁后用同一近似复核为 0。

| year | fid |    裁前 km² | ∩1111谭（裁前） | 脚本减去（turf） |    裁后 km² | ∩谭（裁后） |
| ---: | --: | ----------: | --------------: | ---------------: | ----------: | ----------: |
| 1000 |  15 | 1 500 094.6 |        18 563.3 |        18 521.26 | 1 481 529.1 |           0 |
| 1040 |  16 | 1 494 661.7 |        18 563.3 |        18 521.26 | 1 476 096.1 |           0 |
| 1080 |  17 | 1 494 972.5 |        18 563.3 |        18 521.26 | 1 476 406.9 |           0 |
| 1100 |  18 | 1 505 710.5 |        18 563.3 |        18 521.26 | 1 487 144.7 |           0 |
| 1111 |  19 | 1 504 159.4 |               0 |   （本轮未再减） | 1 504 159.4 |           0 |
| 1126 |  20 | 1 510 402.8 |        18 563.3 |        18 521.26 | 1 491 837.1 |           0 |

sha256 `pieces-chgis-northern-song.geojson`：

|              | sha256                                                             |
| ------------ | ------------------------------------------------------------------ |
| 裁前（main） | `f4505047d10362febd852b37e4ac924eea82dcff61b797171e81b88e05e2a9f7` |
| 裁后         | `471d016500364f0b01c3fab3c9a43e32e85bf3ec7d5f6ab9a355517bde13013a` |
| 再跑一遍     | 同裁后（幂等；日志「no CHGIS piece needed clipping」）             |

`pieces-chgis-wudai.geojson` / `pieces-tan-northern-song.geojson` 字节不变。

## 4. 实现要点

- 文件：`scripts/build/territory-clip-chgis-by-tan.ts`
- 导出：`CLIP_NEIGHBOR_CHGIS_YEARS`、`ClipChgisByTanOptions`、`tanAppliesToChgisYear`
- CLI：`npm run territory:clip-chgis-by-tan`（无新 flag；默认启用邻年列表）
- 测试：`tests/unit/territory-clip-chgis-by-tan.test.ts`（严格模式仍可用 `neighborChgisYears: []`）
- `docs/DATA.md` §4 裁切段已改为 TR-10 / TR-28

## 5. 风险与 limitations（须披露）

- **邻年真实疆域 ≠ 1111**：西北开边、燕云、西南羁縻等随年变化；用 1111 川峡谭图墨线裁邻年 CHGIS 是 **Tan-priority 近似**，不是分年实测疆界。
- 置信：邻年片主值几何在「已有 1111 谭图覆盖区」内让谭；其余 CHGIS 骨架仍为 `chgis-v6` / `cnAuthority: false`。
- **日后**：入库分年谭图后，应以同年 Tan 裁切替换邻年近似；可把该年移出 `CLIP_NEIGHBOR_CHGIS_YEARS` 或依赖同年相交即可。
- 不解决：京师缺口、归/峡未描区、南唐 P0、辽金西夏。

## 6. 待裁决（可选）

1. 是否把邻年列表收窄（例如只裁 |year−1111|≤30 → 1080/1100/1126）？本 PR 按 lead 默认五邻年全做。
2. 是否在 piece properties 上标 `clippedByTanYear: 1111`？本 PR **未**改 schema（`additionalProperties` 风险），仅文档披露。
