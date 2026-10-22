# 实施任务清单（给 opencode）

> 读我：本清单按顺序执行，每个任务独立可验证。**动手前先通读 `docs/DESIGN.md`**（尤其第 3、5、7、13 节）。
> 约定：
> - 界面文字用简体中文；代码标识符/文件名/JSON 字段用英文；TypeScript `strict`。
> - 每完成一个任务：运行该任务的“完成判定”命令，全部通过后单独提交一次 commit，消息格式 `T07: 选择器引擎与单测`。
> - 不得提交 `data-raw/`、`data-private/`；不得描摹/使用《中国历史地图集》图片或任何第三方仓库的疆域数据（DESIGN 3.2）。
> - 遇到设计不可行之处：在 `docs/CHANGELOG_DESIGN.md` 记录“原设计 / 问题 / 改动”，再按改动实现。
> - 任何测试中引用的验收编号（AC-x.y）都写进测试名。

---

## M1 —— MVP

### T01 工程脚手架
- 用 Vite 创建 React + TS 项目于仓库根目录（不要嵌套子目录）：`npm create vite@latest . -- --template react-ts`（保留现有 README/LICENSE/docs/.gitignore）。
- 依赖：`maplibre-gl zustand d3-scale d3-shape flatbush @turf/boolean-point-in-polygon @turf/area topojson-client`；开发依赖：`vitest @playwright/test tsx js-yaml mapshaper d3-delaunay polylabel p-limit eslint typescript-eslint prettier @types/*`。
- `vite.config.ts`：`base: '/china-history-map/'`。
- 添加 DESIGN 12 节列出的 npm 脚本、`vitest.config.ts`、`playwright.config.ts`（webServer 用 `npm run build && npm run preview`，端口 4173，baseURL 含 base 路径）。
- 建立 DESIGN 12 节的目录骨架（空目录放 `.gitkeep`）。
- 完成判定：`npm ci && npm run lint && npm run typecheck && npm run build` 成功；`npm test` 能跑（可只有一个占位测试）。

### T02 CI 与 Pages 部署
- `.github/workflows/ci.yml`：push/PR 触发；步骤见 DESIGN 14.4（M1 阶段 e2e 可先允许 0 个用例）。
- `.github/workflows/deploy.yml`：main 分支 push → `npm ci && npm run build` → `actions/upload-pages-artifact`（`dist/`）→ `actions/deploy-pages`。在仓库 Settings 中 Pages 来源需为 “GitHub Actions”（用 `gh api -X POST repos/liudicsu/china-history-map/pages -f build_type=workflow`，若已存在则 PUT）。
- 完成判定：Actions 绿色；`https://liudicsu.github.io/china-history-map/` 返回 200。

### T03 共享类型与年份工具
- 实现 `src/data/types.ts`（照抄 DESIGN 5.2，可补充字段但不得删改已有字段名）。
- 实现 `src/data/years.ts`：`toAstro, fromAstro, yearDiff, addYears, formatYear, formatRange, clampYear, YEAR_MIN=-260, YEAR_MAX=1911`。
- `tests/unit/years.test.ts`：覆盖 DESIGN 14.1 所列情形。
- 完成判定：`npm test` 通过。

### T04 数据下载脚本
- `scripts/lib/io.ts`（下载带缓存、解压 zip、读写 JSON/YAML）。
- `scripts/fetch-natural-earth.ts`、`scripts/fetch-geoboundaries.ts`（DESIGN 6.1、6.2）。下载到 `data-raw/`。
- 完成判定：`npm run data:fetch` 后 `data-raw/ne/` 下有 6.1 所列图层的 GeoJSON；`data-raw/gb/` 有 ADM1（34 要素）与 ADM2（≈2391 要素）。

### T05 中文对照表与现代单元
- 编写 `data-src/crosswalk/adm1-zh.yaml`：34 条，`shapeName → { name: 浙江省, short: 浙江, code: 330000 }`；**把 “Guangzhou Province” 映射为 广东省**。
- `scripts/build-modern-units.ts`（DESIGN 6.3），输出 `public/data/modern/{units,adm1,country-chn,base-land,rivers,mountains}.json` 与 `data-raw/units-index.json`。
- 山脉中文名：`mountains.json` 只保留一份人工白名单（≥ 15 个：秦岭、太行山、燕山、阴山、贺兰山、祁连山、天山、昆仑山、阿尔泰山、大兴安岭、长白山、南岭、武夷山、大巴山、横断山脉、喜马拉雅山脉、巫山），从 NE geography regions 中按英文名匹配，匹配不到的用人工给定坐标点作标注点。
- 完成判定：脚本运行成功；`units.json` ≤ 1.5 MB；控制台打印中国单元并集与 NE 中国视角国界面积差（%）。

### T06 自建底图与地图视图
- `src/map/style/baseStyle.ts`：生成 MapLibre style（海洋背景、陆地、湖泊、现代河流、现代省界、中国视角国界），颜色取 DESIGN 10.1；`glyphs` 指向自托管 `public/data/fonts/{fontstack}/{range}.pbf`（从 openmaptiles/fonts 仓库取 “Noto Sans Regular” 的 0-255.pbf，OFL 许可，在 DATA_LICENSES 中注明）；`localIdeographFontFamily` 见 DESIGN 10.3。
- `src/map/MapView.tsx`：初始视图 `center [108, 34], zoom 3.6`，限制 `maxBounds [[55, 0], [160, 60]]`。
- 详细底图开关：开启时加载 `https://tiles.openfreemap.org/styles/positron` 的 sources/layers 插到我们的历史图层之下，并移除其中 `id` 含 `boundary` 的图层；加载失败 5 秒超时回退并 toast。
- 完成判定：`npm run dev` 打开可见宣纸色底图、省界、国界；无控制台错误。

### T07 选择器引擎
- `scripts/lib/selector.ts`：实现 DESIGN 5.3.2 的语法（`adm1/adm2/ne_adm1/where/near/seeds/exclude/polygons/overrides`）。`where` 用手写递归下降解析器（仅支持 `lat lng 数字 < <= > >= == && || ( )`），**禁止 eval/Function**。
- 冲突检测：返回 `{ assignments: Map<uid, regimeId>, conflicts: {uid, regimeIds[]}[] }`。
- `tests/unit/selector.test.ts`。
- 完成判定：`npm test` 通过。

### T08 政权表与 M1 切片数据（工作量最大，可分多次提交）
- 编写 `data-src/regimes.yaml`（DESIGN 16.4 全部 id，字段按 5.3.1；颜色按 10.2；`summary` ≤ 60 字）与 `data-src/dynasty-groups.yaml`。
- 编写 11 个 ★ 切片 `data-src/slices/*.yaml`（DESIGN 16.1）。方法：
  1. 先用 `adm1` + `where` 粗分，必要时 `adm2` 精修，交界复杂处用 `seeds`；
  2. 草原/青藏/西域等中国县单元以外或边界极不确定的区域，用 `ne_adm1` 或手绘 `custom-polygons/*.geojson`（坐标可手写简单多边形，≤ 40 个顶点），并设 `approx: true`、`confidence: low`；
  3. 每个政权写 `sources`（正史地理志/维基条目名即可）。
  4. `0947` 切片写 `relabels: [{ from: 937, to: 947, regimeId: later-han-5d, asRegimeId: later-jin-5d }]`。
- 关键检查点（必须满足，否则 AC-1.9 失败）：杭州 955 吴越 / 1111 北宋 / 1142 南宋 / 262 吴；开封 955 后周 / 1142 金；北京 1111 辽；成都 262 蜀汉 / 955 后蜀；西安 741 唐 / 262 魏；南京 955 南唐 / 262 吴；银川 1111 西夏。
- 完成判定：T09 的构建与校验通过。

### T09 疆域构建、lookup 与数据校验
- `scripts/build-territories.ts`（DESIGN 6.6，M1 不需要 autoSeeds）。
- `scripts/build-lookup.ts`（DESIGN 7.1）。
- `scripts/validate-data.ts`（DESIGN 6.10，M1 先实现：schema、政权存续、冲突、几何有效、validFrom/validTo、体积预算、相邻色差）。`scripts/lib/color.ts` 实现 CIEDE2000 + `tests/unit/color.test.ts`。
- `scripts/build-all.ts` 串联；输出 `public/data/meta.json, regimes.json, dynasty-groups.json, slices.json, territories/*, lookup/unit-timeline.json`。
- 完成判定：`npm run data:build && npm run data:validate` 成功。

### T10 前端数据层
- `src/data/loader.ts`（fetch + 内存 LRU 8 + 预取相邻切片）、`src/data/slices.ts`（`sliceForYear`，含 relabels）、`src/data/lookup.ts`（DESIGN 7.2，纯函数，可在 Node 中用 `fs` 读入同一份数据运行）。
- `tests/unit/slices.test.ts`、`tests/unit/lookup.test.ts`（AC-1.9 全部断言，读取 `public/data` 实际产物）。
- 完成判定：`npm test` 通过。

### T11 状态与 URL
- `src/state/store.ts`（zustand：`year, mode, activeSliceId, selectedPlaceId, camera, filter, compare`），`src/state/urlState.ts`（DESIGN 8.9，M1 支持 `year, place, z, c, e2e`）。
- `?e2e=1` 时暴露 `window.__app`（DESIGN 12 节末）。切片渲染完成后 `window.dispatchEvent(new CustomEvent('app:slice-rendered', { detail: { sliceId } }))`。
- `tests/unit/urlState.test.ts`。
- 完成判定：`npm test` 通过。

### T12 历史疆域图层
- `src/map/layers/territory.ts`：双源交替淡入（DESIGN 9.1）；填充色取 `regimes.json`；`kind`/`approx` 视觉（DESIGN 10.2，斜线纹理用 `map.addImage` 注册 8×8 图案）；边界线；标注（labels.json，宋体，按面积分档）。
- 悬停 `feature-state` 高亮与 tooltip（DESIGN 9.2）。
- 历史图层透明度滑杆 `OpacityControl`（0–100% 映射到 `fill-opacity` 0–0.85，默认 0.55）。
- 完成判定：`/?year=955` 显示五代十国色块与标注；AC-1.12 手动可验证。

### T13 时间轴坞
- `src/timeline/TimelineDock.tsx, DynastyBand.tsx, YearThumb.tsx, usePlayback.ts`：DESIGN 8.4（M1 不做 RegimeStream）。
- 键盘：空格、←/→、Shift+←/→（DESIGN 9.6）。
- 年份大字 `YearBadge`：年份 + 切片标题 + 近似角标。
- 完成判定：拖动、播放、键盘均可用。

### T14 图例
- `src/ui/Legend.tsx`：DESIGN 8.4“图例”条目；悬停高亮、点击 fitBounds（bbox 在构建期写入 labels.json）。
- 完成判定：`/?year=955` 图例列出全部政权且可交互。

### T15 点击卡片
- `src/inspector/ClickCard.tsx`：点击地图 → `lookupAt`（主线程即可，M2 再放 worker）→ 卡片（DESIGN 8.4 草图）。海洋/无政权处显示“此处 955 年无政权数据”。
- 完成判定：点击杭州 955 显示“吴越 · 杭州 · 今浙江杭州”。

### T16 M1 地名志（人工）与溯源面板
- 编写 `data-src/places/_cities.yaml` 与 20 个城市的 `data-src/places/{id}.yaml`（DESIGN 5.3.3 格式，名称序列见 DESIGN 16.3；年份依史料核对，`reason` ≤ 20 字）。
- `scripts/build-gazetteer.ts` 先只支持 `--no-tgaz` 模式；输出 `gazetteer/places.json`、`search-index.json`；`build-lookup` 写入单元 → placeId（`p` 字段）。
- `src/inspector/RegionPanel.tsx, NameChips.tsx, AffiliationSwimlane.tsx`：DESIGN 8.6（M1 不做条形图与 brush）；“政权”泳道用 `unitHistory` 计算。泳道当前年竖线与主时间轴双向同步。
- `tests/unit/gazetteer.test.ts`（杭州、南京名称子序列 + 泳道无重叠）。
- 完成判定：AC-1.10、AC-1.11 手动通过；单测通过。

### T17 数据来源与说明
- `docs/DATA_LICENSES.md`（DESIGN 3.1 表格 + 署名文本）；`public/data/ATTRIBUTION.md`；`src/ui/AboutDialog.tsx` 渲染之；页面底部常驻说明行（DESIGN 3.3）。MapLibre attribution 控件显示 “© Natural Earth · geoBoundaries · CHGIS”（开启详细底图时追加 “© OpenStreetMap contributors · OpenFreeMap”）。
- 完成判定：AC-1.14 手动通过。

### T18 M1 e2e 与发布
- `tests/e2e/smoke.spec.ts, timeline.spec.ts, inspector.spec.ts`：覆盖 AC-1.2 至 AC-1.14（AC-1.1 由 CI 覆盖）。
- 更新 README 的“在线体验”链接与截图（`docs/img/m1-955.png`）。
- 完成判定：`npm run test:e2e` 全绿；CI 全绿；Pages 线上可用。**M1 结束，打 tag `v0.1.0`。**

---

## M2 —— 数据规模化

### T19 TGAZ 客户端与爬虫
- `scripts/lib/tgaz.ts`：`getRecord(id)`、`search({n, yr, ftyp, p})`；限速 2 req/s、重试、磁盘缓存 `data-raw/tgaz/`、UA（DESIGN 3.2 第 5 条）。
- `scripts/crawl-tgaz.ts`：DESIGN 6.4 算法；`regimes.yaml` 补全 `tgazId`（先自动查候选，打印待确认列表，人工确认后写回）。
- `scripts/extract-tgaz.ts` → `data-derived/tgaz-extract.json`（提交）。
- 完成判定：AC-2.1。

### T20 地名志扩展到 ≥ 100 城
- 扩充 `_cities.yaml`（全部省会 + 历史名城 + 沿革丰富的地级市）；`build-gazetteer.ts` 实现 TGAZ 匹配（DESIGN 6.5）+ YAML 覆盖；对 M1 的 20 城核对 TGAZ 结果并修正 YAML。
- 完成判定：AC-2.2；`gazetteer.test.ts` 仍通过。

### T21 其余切片（共 ≥ 22）与 autoSeeds
- 补全 DESIGN 16.1 中非 ★ 切片；`build-territories.ts` 支持 `autoSeeds: true`（DESIGN 6.6 第 2 步）；细分 M1 切片的 validFrom/validTo。
- 完成判定：AC-2.3；`data:validate` 通过；AC-1.x 测试仍通过。

### T22 历史政区
- `scripts/build-admin-units.ts`（DESIGN 6.7）；为 0741/1111/1582/1820 编写一级政区（必要时用选择器手写），0741/1111/1820 生成二级近似政区与治所点。
- 前端图层：一级政区边界（墨色 0.8px）、二级政区（0.5px 虚线）、治所点；ClickCard 与 RegionPanel 展示政区层级。
- 完成判定：AC-2.4、AC-2.5。

### T23 古河道与山脉
- `data-src/physical/yellow-river.yaml`（DESIGN 6.8，6 期 + 现行）；`scripts/build-physical.ts`；前端古河道图层按年份过滤（`filter: ['all', ['<=', 'start', year], ['>', 'end', year]]`，end 为 null 时视为 9999）；事件注释 tooltip。
- 山脉标注图层（T05 产物）。
- 完成判定：AC-2.7、AC-2.8。

### T24 搜索
- `src/search/SearchBox.tsx`（DESIGN 8.8），基于 `search-index.json` 的前缀 + 包含匹配，拼音可选（不要求）。
- 完成判定：AC-2.6。

### T25 lookup Worker 与性能
- 把 `lookupAt` 与单元索引移到 `src/workers/lookup.worker.ts`；`modern/units.json` 懒加载（首次点击或打开溯源时）。
- 完成判定：AC-2.9。

### T26 开发版切片编辑器
- `src/dev/editor/`，路由 `/#/editor`，仅 `import.meta.env.DEV` 打包：显示现代单元（按当前切片着色），点击/Shift 多选/套索分配政权，导出 `overrides` YAML 片段；terra-draw 绘制多边形导出 GeoJSON。
- 完成判定：`npm run dev` 下可用；`npm run build` 产物中不含 editor 代码（检查 bundle 中无 `terra-draw` 字符串）。**M2 结束，tag `v0.2.0`。**

---

## M3 —— 对比与组合筛选

### T27 双地图基础设施
- `src/map/compare/sync.ts`（相机同步，防回环）、共享 GeoJSON 缓存；`MapStage` 根据 `mode` 渲染 SingleMap / SwipeCompare / SideBySide。
- 时间轴在对比模式显示 A/B 两个拖柄；顶部双时间点选择条（DESIGN 8.5）。

### T28 卷帘与并排
- `SwipeCompare.tsx`（DESIGN 9.4）、`SideBySide.tsx`。URL：`mode, cmp, a, b, pos`。
- 完成判定：AC-3.1、AC-3.2。

### T29 差异模式
- `src/data/diff.ts`（worker 中用 @turf/difference 计算 gain/loss，结果缓存于 `a|b|scope` 键），斜线纹理图层与面积统计卡。
- `tests/unit/diff.test.ts`。
- 完成判定：AC-3.3。

### T30 透视镜与古今模式
- `src/map/Lens.tsx`（DESIGN 9.5），快捷键 L；`cmp=modern` 卷帘。
- 完成判定：AC-3.4。

### T31 筛选抽屉
- `FilterState`（DESIGN 8.7）、`FilterDrawer` 全部分组、`colorBy` 三种着色、政权范围（未选中灰色轮廓）、`approxStyle`；URL `f=` 编解码（base64url 的 JSON 差分）。
- 完成判定：AC-3.5。

### T32 轨迹残影、地名条件、专题导览
- onionSkin 图层；`filterPlaces()`（单测）与地名点图层（名称随年份变化，取覆盖当年的 NameSpan）；`data-src/presets.yaml` 6 个预设 + `PresetMenu`。
- 古湖泊与运河数据（`lakes.yaml`、`canals.yaml`）。
- 完成判定：AC-3.6、AC-3.7、AC-3.8。**M3 结束，tag `v0.3.0`。**

---

## M4 —— 打磨

### T33 并存政权流图 RegimeStream（构建期写入每切片各政权 `areaKm2`）— AC-4.3
### T34 隶属时长条形图、泳道 brush 缩放、大事列表
### T35 移动端布局（底部抽屉三段高度）— AC-4.2
### T36 暗色“墨色”主题 + axe-core 检查 — AC-4.5
### T37 PWA（vite-plugin-pwa，缓存 `public/data/**` 与字体）— AC-4.4
### T38 地形晕渲图层（AWS Terrarium，可选开关，署名）
### T39 性能与 Lighthouse — AC-4.1
### T40 南海诸岛插图（示意）与地图声明完善（DESIGN 15 R6）。**M4 结束，tag `v1.0.0`。**

---

## 附：每个任务的通用完成判定
```bash
npm run lint && npm run typecheck && npm test && npm run data:validate && npm run build
# 涉及界面的任务另需：
npm run test:e2e
```
