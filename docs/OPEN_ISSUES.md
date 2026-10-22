# 未决问题（OPEN_ISSUES）

记录尚无可靠出处、需要所有者决定或人工核对的数据问题。每条写明：编号、现状、为何未决、需要什么、影响范围、关联文件。解决后删除条目并在提交说明中注明出处。

## 底图（M1 PR5，DATA §1.3）

### BM-1 永兴岛无坐标（未核实）

永兴岛：无坐标，`verified: false`。不是领海基点，基线声明中没有它；DATA §1.3 要求坐标取自民政部/自然资源部标准地名文件并附具体出处，尚未找到可引用的文件。需要：所有者指定文件（标题、URL、条目原文）。在此之前 `data-src/basemap/islands.yaml` 只登记要素存在，`scripts/validate/basemap.ts` 只断言“存在且标未核实”，不断言位置；底图上不绘制该点。关联：`data-src/basemap/baselines.yaml` features、`islands.yaml`。

### BM-2 曾母暗沙无坐标（未核实）

曾母暗沙：同 BM-1。

### BM-3 第 10 段断续线未绘制、未签核

第 10 段断续线（台湾以东）：`data-src/basemap/dash10.geojson` 只有一个 `geometry: null` 的要素，`method: hand-drawn`、`reviewed: false`；几何须在 M-C C.1 对照标准地图样图（bzdt.ch.mnr.gov.cn）绘制并签核。reviewed: false 时 BUILD_KIND=release（v* 标签）的 npm run data:build 与 data:validate 失败（有意为之）；BUILD_KIND=preview（preview-* 标签）只报 WARN、退出码 0；未设 BUILD_KIND 的普通/开发构建不检查此项。

### BM-4 国界线型未逐段核对

国界/未定国界线型：`border` 图层每段 `lineTypeVerified: false`；中印、中不等段线型需人工在可访问标准地图服务的环境逐段核对（DATA §13 L9）。

### BM-5 其余南海岛礁无岛面

南沙群岛其余岛礁、东沙群岛、中沙群岛：本 PR 只有基线声明覆盖的钓鱼岛及其附属岛屿、赤尾屿、黄岩岛、西沙群岛有岛面；其余岛礁同样需要官方标准地名文件出处后才能入库（DESIGN §17 C2 列出东沙、中沙、南沙）。

### BM-6 ADM2 源数据的国界内孔与丢弃的缝隙碎片

geoBoundaries 全量 ADM2 合并后的中国面有 2 个内孔，各约 0.75 km²，大致位于 (113.17, 35.34) 与 (113.36, 35.29)（河南、山西交界一带的源数据缝隙）；`scripts/validate/basemap.ts` 不检查中国面内孔，本 PR 未修补。中国面与 Natural Earth 邻国面之间的缝隙按 Voronoi 归属邻国；不接触任何邻国的缝隙碎片（多为沿海与海面之间）被丢弃。本地构建：缝隙碎片 1274 个，丢弃 899 个，合计 15715.9 km²（构建日志 `[basemap 5/11]` 行逐国列出归属面积）。需要：负责人确认内孔是否需填补、丢弃碎片是否需逐一核对；影响 country/neighbor 图层；关联 `scripts/build/basemap.ts` assignGapParts。
