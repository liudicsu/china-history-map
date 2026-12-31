# 舆图千年 · 历史学习地图

当前交付范围是 **907–1368 年时间轴、1 节总览课 + 14 节专题课（共 15 课）与本地独立学习进度**，面向自学者。仓库已公开。学习地图在 https://liudicsu.github.io/china-history-map/（必须带尾斜）；也可按下文在本机用 `local:preview` 运行。https://liudicsu.github.io/ 是与本项目无关的个人主页，不是地图地址。15 课包含 1 节总览课（`five-dynasties-to-yuan`：907 五代到蒙元：一张地图看三百七十年，6 题）与 14 节按年份排列的专题课（960 陈桥兵变与北宋建立、1004 澶渊之盟、1111 辽宋夏并立、1125 灭辽：天祚被俘、1127 靖康之变、1142 绍兴和议、1161 采石之战、1165 隆兴和议、1208 开禧北伐与嘉定和议、1215 中都陷：贞祐南迁之后、1227 西夏亡、1234 蔡州金亡、1276 临安降、1279 崖山宋亡，每课 3 题共 42 题，合计 48 题）；本站文字标注 AI 生成，并附已核出处，仍可能有误。

- 地图显示有依据的历史面、明确标注的借图及缺数据说明；不是每年、每地都已补齐，留空不代表没有政权。都城使用时称并提示「今址近似」。都城 yaml 的起止仍按史源闭合登记；若某年都城仍在显示窗内，但所在已绘陆面已全部改属其他政权（陆面入境年表半开 [from, to)），该年不画该点。缺面不因此隐藏。例如 1275 年仍显示南宋临安点且杭州面为南宋，1276 年该面已改属大元，不再钉南宋临安点。
- 当前已实现 907–1368 年时间轴、逐县政区建置沿革查询、水陆路线估算、3D 地形、五种任务模式（探索 / 专题 / 对比 / 路线 / 课程）、Service Worker 离线缓存与 535 个静态摘要页；仍不是商至清全覆盖成品，远期规划见 [设计](docs/DESIGN.md)，不应与已交付功能混淆。
- 三都（和林 / 上都 / 大都）等仍有留缺；已知来源访问受阻与并都展示限制，不以无据补面、编造废止年代来填空。

## 本地启动：先区分首次构建与已有数据

推荐 **Node.js 24**（`.nvmrc` 为 `24`；兼容范围以 `package.json` engines 为准），在仓库根目录运行。依赖、原始数据与生成数据不全随 Git 检出：`data-raw/`、`data-build/` 及主要 `public/data/` 产物是本机缓存。下面是按代码审查整理的准备路径，**不是干净机器现场运行成功的证明**。

### 首次准备 / 需要重新生成数据

首次安装依赖、工具与下载原始数据需要联网，且受上游访问和许可条件约束。没有完整缓存时，不能只构建前端就得到完整地图与 15 课。

```bash
nvm use 24                    # 若使用 nvm；也可自行安装 Node 24
npm ci
bash scripts/setup-tools.sh   # 依项目脚本准备 tippecanoe / pmtiles 等工具
# 查看脚本的系统/工具要求与当前安装情况：
bash scripts/setup-tools.sh --check

BUILD_KIND=release npm run data:fetch
BUILD_KIND=release npm run data:build
BUILD_KIND=release npm run data:validate
npm run local:preview
```

- `data:fetch` 获取维基文库、DDBC、现代底图与 CHGIS 等原始资料；受限来源需满足自身条件。已存在的缓存按各 fetcher 规则复用，不承诺永远免联网。遇访问拒绝先保留证据处理来源条件，不把更换端点当成默认办法；本次未复测已知的维基文库 403。
- `data:build` 生成 eras、basemap、regimes、lessons；可能耗时较长。首次的工具安装可能需要系统权限，详见 `scripts/setup-tools.sh --help`。资料、缓存或工具缺失时请先补齐，不能靠空数据启动。
- 原 `npm run local` 仍保留：依次 fetch → 全量 data build → data validate → release 前端构建 → 本地预览。**它不会因为已有最终产物而自动跳过 fetch / data build**；日常启动用下一节的快速入口。
- 若已有完整 `data-raw/` 而某类生成产物缺失，可按错误提示仅生成对应类别，例如课程：`BUILD_KIND=release npm run data:build -- --only=lessons`；这不是自动下载缺失原文。

### 已有完整生成数据：快速预览

```bash
npm run local:preview
# 默认仅监听本机 http://127.0.0.1:4173/china-history-map/
# 可选自有端口/外置构建目录：
npm run local:preview -- --port 4189 --outDir /absolute/path/to/scratch/dist
```

地址必须带尾斜（见上例默认 URL）。

此入口只做：**检查当前浏览器实际需要的四份非空产物 → release 前端构建 → 本地 HTTP 预览**。只调用本地 Vite，不调用 `data:fetch`、`data:build`、`npm run local` 或工具安装；不是完整发布门禁的替代，也不会静默启动空课程菜单。

必需产物（相对仓库根目录）：

| 文件                                      | 当前使用位置           | 缓存齐全后的生成命令                                      |
| ----------------------------------------- | ---------------------- | --------------------------------------------------------- |
| `public/data/core/basemap.pmtiles`        | 主图与南海附图现代底图 | `BUILD_KIND=release npm run data:build -- --only=basemap` |
| `public/data/core/territory-hand.pmtiles` | 历史面瓦片             | `BUILD_KIND=release npm run data:build -- --only=regimes` |
| `public/data/core/territory-hand.json`    | 政权、都城、图例索引   | 同上                                                      |
| `public/data/core/lessons.json`           | 15 课菜单与正文        | `BUILD_KIND=release npm run data:build -- --only=lessons` |

缺失、空文件、非文件或无效 JSON 会列出具体路径并以非零退出，在前端构建前停止；课程数组空缺也会明确报错。JSON 这里只做启动所需的基础检查，完整语义/引文/许可仍由原校验器负责。release 前端还会从仓库内源资料生成 review-summary；请保留正常检出的源码与依赖，不是只拷几份数据就能独立构建前端。当前浏览器在启动时会请求 `eras` 数据包（`data/eras/eras.json`）以及 `admin/unit-index.json`、`core/territory-hand.json`、`core/stories.json`、`core/lessons.json`（及可选 `core/review-doubt.json`）；`admin/hand-piece-clip.json` 为可选策略，加载器允许缺失并回退为空策略，regimes builder 本身也不生成它，故不误列为启动必需项。不能把所有生成文件都当成此入口的硬依赖；许可/来源旁证也应保留在本机。

- 地图运行时使用本地 PMTiles；**出处外链仍需要联网**。完整本机数据不等于所有外链离线可用。
- 必须保持本地 HTTP 服务器运行；站点已提供 Service Worker（`sw.js` + `sw-precache.json`）用于离线缓存应用壳、核心 JSON 与 PMTiles 字节段，但无独立桌面安装包，**不承诺 `file://` 可用**。
- 公开站点与本地预览使用同一套已接受的数据口径。含谭图 / CHGIS 的构建产物已随公开部署出现在网上；所有者已知晓并接受不送审的残余风险。内部 ADR 不等于上游原许可或授权已清，见下节。
- 校验入口保持不变：`npm run check`（含 data validate）；快速启动不会绕过或弱化这些门禁。

## 技术与资料

当前前端使用 Vite、React、TypeScript、MapLibre GL JS 与本地 PMTiles。

端到端：默认 `npm run e2e` 与 CI 主路径仍以 Chromium 为主；官方 `desktop-*` / `narrow-mobile-*` 项目仅在设置 `CHM_PREVIEW_OUTDIR` 时注册，避免默认矩阵翻倍。官方学习/都城矩阵另提供 `npm run e2e:official-chromium` 与 `npm run e2e:official-webkit`（均使用仓内 `playwright.config.ts`；窄屏 360×740）。其中 WebKit 项目是 **Playwright WebKit-on-Linux**，不是 Safari，也不是真机。跑官方矩阵前设置 `CHM_PREVIEW_PORT`、`CHM_PREVIEW_OUTDIR`（release `local:preview` 输出目录）与 `TR108_EXPECT_HEAD`（等于该次 release `build-info.commit`）。

- [产品与规划](docs/DESIGN.md)
- [数据、许可与流水线](docs/DATA.md)
- [实施与验收](docs/TASKS_FOR_OPENCODE.md)
- [研究原文](docs/research/README.md)
- [用语规范](docs/STYLE_GUIDE.md)

## 许可

- **代码**：[MIT](LICENSE)。
- **数据**：下列为项目分包标注，各来源限制仍各自适用；不能据此宣称全部上游授权已清。不在源数据层合并。详见 [docs/DATA.md §1](docs/DATA.md#1-数据包与许可分层)。
  - `core`：CC BY-NC 4.0（含现代底图：geoBoundaries CHN ADM2〔PDDL〕与 Natural Earth 中国视角〔PD〕加工）
    - 现代国界、省界与县积木来自 geoBoundaries CHN ADM2（gbOpen，锁定提交 `9469f09`，数据标 PDDL 1.0）。署名：**geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据**。上游授权链存疑，所有者已决定接受此风险（[DATA §13 L10](docs/DATA.md#13-待办许可函与开放问题)）；上游元数据与 CITATION 存档于 `data-src/basemap/upstream/geoboundaries-chn-adm2/`。
    - 海岸线、湖泊、河流、邻国面与南海断续线 9 段来自 Natural Earth 5.1.1（公有领域）。
  - `admin`：CC BY-NC-SA 4.0（派生自 TGAZ / CBDB）
  - `eras`：CC BY-SA 4.0（派生自 DDBC 時間規範資料庫〔CC BY-SA 3.0〕，依其第 4(b) 条以 4.0 发布）
  - `osm`：ODbL 1.0（© OpenStreetMap contributors；只含长城、运河、水体几何，不含行政边界）
  - `econ-sa`：CC BY-SA 4.0
  - `econ-nc`：CC BY-NC-SA 4.0
  - 各包只在浏览器中叠加显示，不合并成同一数据文件；能否合并的矩阵见 [DATA §1.2](docs/DATA.md#12-许可兼容矩阵与-odbl-决定d62026-10-22)。
  - 地形：© Mapterhorn · Copernicus GLO-30 © DLR/Airbus，EU & ESA
- 2026-10-24 曾按 ADR 0006 仅供个人本地使用、不再分发。2026-12-05 所有者决定公开部署：仓库已公开，学习地图在 https://liudicsu.github.io/china-history-map/（必须带尾斜）。公开站点含谭图 / CHGIS 等相关构建产物；所有者已知晓并接受不送审的残余风险。ADR 是项目内部决定，不是原权利人的许可，也不能替代上游条款或消除授权链风险，不能据此宣称上游授权已清。CHGIS V6 原包 zip 仍不得提交进 git（私有路径 `data-src/fetch-frozen/chgis-v6/` 已列入 .gitignore）。
- 历史边界、县界和古河道大多是推定、算法生成或示意，不代表精确界线。现代国界按中国标准地图画法绘制（含南海诸岛附图、台湾省、钓鱼岛、藏南、阿克赛钦）。本站未送审、无审图号（见 DESIGN §17）。
