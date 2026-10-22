# 实施任务清单（给 opencode）v3.3 · MVP 907–1279

> v3.1（2026-10-22）：按复审 2（GAP_REVIEW_2）修订。对已开工 M0 代码的影响见 Start here 第 8 条。
> v3.2（2026-10-22）：处理 PR #1 描述中列出的文档矛盾（许可矩阵第三方行、`TerritoryPiece` 联合类型、引文→维基文库页映射、`.nvmrc`、`reports/` 不进 git、M0 冒烟 e2e、Ubuntu 24.04 校验）。对 PR #1 的必改项见 Start here 第 10 条。
> v3.3（2026-10-22）：并入独立复审 M0_REVIEW（PR #1 @e9a7309）的全部建议与所有者决定（Node 24、eras 改 BY-SA 4.0、NC 与 SA 不同包、构建期派生值不写 core、许可门禁实体级重做、引文按节标题整行匹配、TerritoryPiece 补字段、核对证据入库、工具版本校验、基点表、出处版本规则）。必改项见 Start here 第 11 条（标注【M0 阻断】与【M1 前】）。

> 依据：[`DESIGN.md`](DESIGN.md)（产品/交互/合规/史观）、[`DATA.md`](DATA.md)（来源/许可/模型/流水线）、[`STYLE_GUIDE.md`](STYLE_GUIDE.md)（用语）、[`research/`](research/README.md)。用户决定 D1–D8 见 DESIGN §21，**全部已决，可直接开工**。

## Start here（先读这一节）
1. **范围**：只做 MVP 纵切片 **907–1279**（五代十国 → 宋辽夏金 → 蒙元统一前）。常量 `MVP_RANGE = [907, 1280] as const`（半开区间）写在 `src/config.ts`，所有数据构建脚本都从这里读。纪年表例外：全量导入（便宜且测试需要）。
2. **按顺序执行**：M0 → M1 → M2 → M3 → M4 → M5 → M6 → M-C → 打标签 `v0.1-mvp`。M7、M8（横向扩展）与 M9（1912 至今）不在本轮。
3. **环境**（v3.3 决定，取代 v3.2 的“`.nvmrc` 写 `22` / engines `>=22.12`”）：**`.nvmrc` = `24`**（Node 24 维护至 2028-04-30；Node 22 于 2027-04-30 EOL）；**`package.json` `engines.node` = `"^22.13.0 || ^24.0.0 || >=26.0.0"`**（按 lockfile 实测：eslint 全家与 @inquirer/* 要求 `^22.13.0`，vitest 5.0.5 要求 `^22.12.0 || ^24 || >=26`，不支持 23.x/25.x；Node 22.12.0 + `engine-strict=true` 下 `npm ci` 报 EBADENGINE，PR #1 的 CI 即因此失败）；CI `actions/setup-node` 用 `node-version-file: .nvmrc`；两个工作流的 Node 断言**从 engines 读取**：`npx semver -r "$(node -p "require('./package.json').engines.node")" "$(node -v)"`（唯一真值来源）；`ci-config.test.ts` 断言“`.nvmrc` 解析出的版本满足 engines”；`@types/node` 大版本与 `.nvmrc` 一致（24.x）；构建把 `node -v` 写进 `dist/build-info.json`；Node 24 EOL 前迁移。npm 10/11 随 Node。系统工具用 `bash scripts/setup-tools.sh` 安装（Ubuntu 24.04：`osmium-tool gdal-bin sqlite3 jq unzip`，tippecanoe 从 `felt/tippecanoe` 源码编译，`pmtiles` CLI 从 `protomaps/go-pmtiles` Release 下载）；**`scripts/setup-tools.sh --check` 比对版本**：tippecanoe、pmtiles 与脚本锁定版本严格相等，gdal、osmium 大版本一致，下载物（pmtiles 压缩包、mysql2sqlite）校验 sha256，`awk` 可用，版本写进 `data-raw/MANIFEST.json`；任一不符以非 0 退出。脚本目标平台是 Ubuntu 24.04，M0 只在 Debian 13 上实测过（apt 包名相同）→ 以 CI（`runs-on: ubuntu-24.04`）中 `setup-tools.sh` + `--check` 的成功作为 Ubuntu 24.04 的验证（见 0.4）。新克隆须先跑一次 `setup-tools.sh`（下载 `tools/mysql2sqlite`）；`accept:m0` 的 setup-tools 用例缺工具时提示“先运行 bash scripts/setup-tools.sh”。
4. **每个任务**：新分支 `m<N>-<slug>` → 实现 → `npm run check` 通过 → PR → 合并到 `main`。**每个里程碑结束**：`npm run accept:m<N>` 全绿（该命令运行该里程碑全部 🤖 验收），并把 👁 截图放进 PR 描述。
5. **完成的定义**：验收里的每条 🤖 都对应一个测试文件或脚本，路径写在条目里；不能自动验证的标 👁。不要删改既有验收以求通过。
6. **不要做**：账号系统；MVP_RANGE 之外的政区、河道、经济数据；1912 年后任何内容；五帝、夏；第三方底图或标注（OpenFreeMap、OSM 栅格等）；把 `data-private/` 写进 `public/`；在 `core/admin/eras/econ-*` 包里放描摹自 OSM 的几何；运行时引用 GitHub Release 资产（无 CORS）；复制维基百科正文；在 M-C 通过前去掉 `noindex`。
7. **需要仓库所有者操作的事项**（编码代理做不了，写进 PR 描述提醒）：① 仓库 Settings → Pages → Source 设为“GitHub Actions”（API 已显示 `build_type: workflow`）；② 打发布标签 `v*`；③ M-C 的 👁 签核与抽检；④ DATA §13 许可函；⑤ ✅ 已完成（2026-10-22）：main@9d7a9c3 删除 `static.yml`；`github-pages` 环境的 Deployment branches and tags 设为只允许 `v*`、`preview-*` 标签（服务端限制，任何工作流从分支部署都会被拒）；⑥ static.yml 部署出去的原始仓库内容（docs、research）会留在线上直到下一次部署——尽快打第一个 `preview-*` 标签覆盖，并验证 curl 200；⑦ M1 开工前指定永兴岛、曾母暗沙、南沙岛礁坐标的官方文件（DATA §1.3），否则这些点在 M1 只断言存在。
8. **复审 2 对已开工 M0 的影响**（分支 `m0-scaffold`）：TS 锁 6.0.3 + ESLint（已符合）；Node 改 ≥ 22.12（v3.3 已改为 `.nvmrc` 24 + engines `^22.13.0 || ^24.0.0 || >=26.0.0`，见第 3 条）；`check` 必须跑门禁测试；`accept:*` 加“无用例不失败”参数；Pages 只从标签部署；目录补 `data-src/basemap/`、`docs/adr/`、`reports/`；`licenses.ts` 改为只按矩阵判断并加正例与 CHGIS、ODbL 同类规则；style-lint 去重与豁免；新增 0.11 维基文库抓取；`Regime` 加 `startJdn/endJdn/subYear`。
9. **卡住时**：数据许可或史实问题不要自行裁决——写进 `docs/OPEN_ISSUES.md`（标题、阻塞的任务、建议），用占位数据加 `confidence: 'none'` 继续。
10. **v3.2 对 PR #1（`m0-scaffold`）的必改项**（独立验证发现，合并前完成）：① ~~`.nvmrc` 改为 `22`~~ → 已被 v3.3 第 3 条取代：`.nvmrc` = `24`、engines = `^22.13.0 || ^24.0.0 || >=26.0.0`，`ci-config.test.ts` 改为“`.nvmrc` 满足 engines”（现正则 `^v?(\d+)\.(\d+)` 对仅主版本的 `24` 失败）——这也修复当前 CI 失败；② `reports/review-coverage.json` 移出 git（`git rm --cached`），`.gitignore` 加 `reports/*` 与 `!reports/.gitkeep`，CI 跑 `data:validate` 后用 `actions/upload-artifact` 上传 `reports/`；③ `ci.yml` 增加 `bash scripts/setup-tools.sh` 与 `bash scripts/setup-tools.sh --check` 两步（Ubuntu 24.04 校验）；④ `licenses.ts` 按 DATA §1.2 第三方行改两处：`tgaz*` / `cbdb*` / `ddbc*` 按 id **前缀**归类（现只认完整 id `tgaz`、`tgaz-api`、`cbdb`、`ddbc-time`，`tgaz-dump` + `CC BY-NC 4.0` 能进 core），含 `ND` 的许可（`CC BY-ND`、`CC BY-NC-ND`）一律报错（现被归为 BY / BY-NC 而放行），并为这两条各加负例夹具；⑤ ~~删除 static.yml~~（所有者已在 main@9d7a9c3 删除；PR 合并 main 后即不含它），`ci-config.test.ts` 仍须增加断言：除 `pages.yml` 外没有工作流使用 `actions/deploy-pages` 或 `pages: write`；⑥ `pages.yml` 把 `pages: write`、`id-token: write` 从顶层移到 `deploy` job，`build` job 只留 `contents: read`（build job 会执行 `setup-tools.sh`、`npm ci`、`data:fetch` 等外部代码），`ci-config.test.ts` 相应改为检查 deploy job 的权限；⑦ 同步最新 `main`：opencode 实际采用了 **merge main 进 m0-scaffold**（而非 rebase）——可以接受，避免了强推；之后继续用 merge，不要 force-push。
11. **v3.3 必改项（独立复审 M0_REVIEW，已获所有者授权全部采纳）**。【M0 阻断】= PR #1 合并前完成；【M1 前】= M1 开工前完成（可另开 PR）：
    - 【M0 阻断】Node：按第 3 条改 `.nvmrc`、engines、两个工作流的 semver 断言、`ci-config.test.ts`、`@types/node@24.x`、`dist/build-info.json`。
    - 【M0 阻断】许可门禁按 DATA §1 “门禁实现”重做：包内有数据缺 `SOURCES.json` 即失败；实体级 `sources` 并集 ⊆ SOURCES.json 且逐条过矩阵；`.pmtiles` 旁注 `<name>.sources.json`；`LICENSE.md` 首行 SPDX = 包许可；许可串抽版本号（`BY-SA 2.5 TW` → BY-SA 2.5）；ND/GPL/`Academic Use Only`/未知 → 失败；任何 NC 与任何 SA 同包失败；新增 `CITATION-ONLY`（GPIH，只进 econ-nc，L5 未关闭时 release 失败）与 `COPERNICUS-DEM`（只进新 `dem` 包）两类；`PACKAGE_ID` 增加 `dem`；eras 包许可改 `CC-BY-SA-4.0`；每条规则配正负例夹具。
    - 【M0 阻断】构建隔离：`licenses.ts` 增加 import 图检查——`scripts/build/` 中写 core/admin 的模块不得 import eras/osm 产物或模块，构建脚本不得引用 `data-private`（DATA §1.2 构建期派生值）。
    - 【M0 阻断】schema：`TerritoryPiece` 按 DATA §4 补 `id/sources/method/aiGenerated/review/startJdn/endJdn/subYear`，hand-drawn 分支 `sources[0].tracedFrom` 限定四值；写 `docs/adr/0002-territory-piece.md`，重新 `schema:gen`；`HistDate.jdn` 注释同步 DATA §2。
    - 【M0 阻断】`setup-tools.sh --check` 做版本与 sha256 比对（第 3 条）；pmtiles 下载校验 sha256；缺工具时 accept 用例给提示。
    - 【M0 阻断】`.gitignore` 增加 `tools/*` 与 `!tools/README.md`（`tools/README.md` 已写“intentionally gitignored”，实际未忽略）。
    - 【M0 阻断】工作流：ci.yml 不得设置 `QUOTES_ALLOW_MISSING`（ci-config 断言所有工作流都没有）；ci.yml 恢复缓存（key = `hashFiles('data-src/wikisource-books.yaml','scripts/fetch/**')`）后跑 `npm run data:fetch -- --only=wikisource` 再 `check`；pages.yml 缓存 key 同样包含 books.yaml，去掉宽泛的 `restore-keys: data-raw-`（或恢复后按 MANIFEST 的 revid+sha256 校验）；pages.yml build job 部署前跑 `npm run check` 与 `BUILD_KIND=$KIND npm run e2e`，并检查标签所在提交是 `origin/main` 的祖先；v* 构建上传的 reports artifact 保留 90 天；两个工作流的 `actions/*` 主版本统一。
    - 【M0 阻断】e2e：`smoke.spec.ts` 增加 `@m0 release` 用例（`BUILD_KIND=release` 构建：无 noindex、无横幅，有 `ai-generated` meta 与 AiNotice）。
    - 【M0 阻断】`review/`：核对证据 `review/<entityId>.json` **入库**（git 跟踪，目录建 `review/.gitkeep`）；`reports/` 仍只是 artifact；`review.ts` 增加 `--min-coverage <0..1> --max-fail <n>`，M0 先实现参数与门禁测试，M3 起 `check` 以 `--min-coverage 1 --max-fail 0` 运行；发布构建把覆盖率摘要写进 `public/data/core/review-summary.json`。
    - 【M0 阻断】quotes：节匹配改为**节标题整行精确匹配**（缓存文本中独立成行、与 `heading` 严格相等，如 `哀公九年`；禁止裸的“九年”——实测“九年”在 `春秋左氏傳/哀公` 出现 5 次，含“哀公十九年”），或存 MediaWiki `sectionIndex` 并校验标题；M0 夹具换成整公页 `哀公.txt` + 节标题；locator 增加 `textBasis: 'wikisource@<revid>'`，与印本卷页分开。
    - 【M1 前】`scripts/fetch/wikisource-index.ts`：对 books.yaml 每部书列出全部子页（`list=allpages` / `prop=links`），一次性取 revid 并**冻结所有卷**（现《宋史》《长编》《辽史》等只锁了 `卷001`），同时用 `action=parse&prop=sections` 自动生成 `data-src/wikisource-locators.generated.yaml`；手工表 `wikisource-locators.yaml` 只放例外（2.11 改为基于此生成表）。（2026-10-22 负责人 Q8：M1 只冻结 M1 数据/夹具实际引用的卷，`npm run data:index -- --book=<书名>` 按书合并进生成表；`scripts/validate/locators.ts` 断言生成表非空、每个被引用的卷已冻结且被生成表覆盖；全量冻结（`--all`）留到 M3 前。引用写卷次 + `textBasis`，未核页码的标 `pageVerified: false`（Q3）。）
    - 【M1 前】CI：增加 `tools` job（缓存 `~/.local/bin`，只在 `scripts/setup-tools.sh` 或 `scripts/build/**` 变更时重建）；增加 `accept` job（按分支名 `m<N>-*` 或 PR 标签执行 `npm run accept:m<N>`）；增加 `data` job（缓存 `data-raw/`，`data:fetch` → `data:build` → `accept:m1`，产物作为 artifact 传给 e2e）；增加独立 `qa` job，只有它挂载 `data-private/`（CHGIS 比对），`chgis-compare` 复核清单只导出 unit id，不导出几何或年份。
    - 【M1 前】基点表：`data-src/basemap/baselines.yaml` 按政府领海基线声明原文逐点转录（DATA §1.3），`basemap.ts` 改为“岛面包含全部基点（50 m）+ 点数与声明一致”；永兴岛、曾母暗沙等坐标须附官方出处，否则 `verified: false`、只断言存在。
    - 【M1 前】书目：`bibliography.yaml` 49 条中 48 条含 null，全部补齐或加 `verified` 说明；正史按版本拆条（修订本 / 原点校本，DESIGN §19.4）；`refs.ts` 加规则：被发布实体引用且 locator 含页码的条目，`edition/publisher/year` 不得为 null（或须有 `verified`）。
    - 【M1 前】许可与包结构：eras `LICENSE.md`/`SOURCES.json` 按 DATA §13 L11 写 DDBC 署名、原许可 URI、“已修改”说明与 commit sha；`event-dates.json`、`hand-piece-clip.json` 的运行时连接（DATA §1.2 构建期派生值）在 1.1、1.6 中实现。

---

## 0. 全局约定

### 0.1 npm scripts（M0 建立，之后不改名）
| 命令 | 作用 |
|---|---|
| `npm run dev` / `build` / `preview` | Vite；`build` 默认预览构建（noindex + 横幅），`BUILD_KIND=release npm run build` 为发布构建 |
| `npm run typecheck` / `lint` / `test` | `tsc --noEmit` / ESLint（+ typescript-eslint，不用 oxlint） / `vitest run --project unit --project gates`（`tests/unit/**`、`src/**/*.test.ts`、`tests/gates/**`） |
| `npm run data:fetch` | `tsx scripts/fetch/index.ts [--only=<name>]` → `data-raw/`（gitignore，CI 用 Actions cache；每个下载记录 URL、日期、sha256 到 `data-raw/MANIFEST.json`） |
| `npm run data:build` | `tsx scripts/build/index.ts [--only=<name>]` → `public/data/<pkg>/`（大文件 gitignore） |
| `npm run data:validate` | `tsx scripts/validate/index.ts`：依次运行 `scripts/validate/*.ts`，任一失败非 0 退出 |
| `npm run check` | `typecheck && lint && test && data:validate`；**`test` 必须包含 `gates` 项目**（门禁负例是 PR 拦截违规内容的唯一手段）；`data:validate` 在无数据时只跑 schema 与内容门禁 |
| `npm run e2e` | Playwright（项目：`chromium`、`webkit`、`mobile-iphone13`）；用 `vite preview` 起服务 |
| `npm run accept:m<N>` | `vitest run --project accept --project gates -t "@m<N>" --passWithNoTests && playwright test --grep @m<N> --pass-with-no-tests`；测试标题以 `@m<N>` 标注（没有对应 e2e 用例的里程碑不加参数会因“No tests found”失败；参数行为已实测：无用例时 `accept:m1` 退出 0；M0 有一个 `@m0` 冒烟 e2e，见 M0 验收） |

### 0.2 目录
```
src/{app,map,panels,timeline,charts,modes,learn,lib,workers,store}/   src/config.ts
schema/                      # TS 类型 + JSON Schema + enums + ids.registry.json（0.6 冻结）
data-src/                    # 手工数据（YAML/GeoJSON，进 git）
  basemap/ regimes/ eras/ water/ works/ walls/ passes/ campaigns/ routes/ econ/ stories/ lessons/ patches/ lint/ bibliography.yaml
                             # basemap/：islands.yaml、baselines.yaml（领海基线声明逐点转录）、dash10.geojson（DATA §1.3）
                             # wikisource-books.yaml（全部卷锁 revid）、wikisource-locators.generated.yaml（自动生成）、wikisource-locators.yaml（例外）
data-raw/  data-private/     # gitignore（data-private 只在 CI qa job 中可见）
review/                      # 核对证据 review/<entityId>.json，**进 git**（合规证据，DESIGN §17 C7、§19.2）
tools/                       # setup-tools.sh 下载的 mysql2sqlite 等；gitignore `tools/*`，保留 `!tools/README.md`
public/data/{core,admin,eras,osm,econ-sa,econ-nc,dem}/   # 每包含 LICENSE.md（首行 SPDX）与 SOURCES.json；每个 .pmtiles 带 <name>.sources.json 旁注
scripts/{fetch,build,validate}/   scripts/setup-tools.sh
tests/{unit,accept,e2e,gates,fixtures}/   # gates = 门禁负例；fixtures/bad/* 故意错误的数据
docs/review/                 # 敏感区域签核清单、抽检记录
docs/adr/                    # 架构决定记录（0001-schema.md 起）
reports/                     # 内部报告（覆盖率、CHGIS 比对、review 覆盖率）：全部是生成物，**不进 git**（`.gitignore`：`reports/*` + `!reports/.gitkeep`），CI 生成后作为 artifact 上传；不进 public/
```

### 0.3 每个数据产物必须
- 在其包目录的 `SOURCES.json` 中登记：`{ file, sources: [{id, license, url, version, sha256}], builtAt, script }`。
- 每个实体通过 JSON Schema（ajv）校验；`aiGenerated: true`；有 `sources`（≥ 1）；数字有 `locator`。
- 历史要素带整数 `vf/vt`（半开区间，历史纪年无 0 年，DATA 卷首约定）。

---

### 0.4 工期（工程 + 内容分开估算，复审 2 P1-1）
| 里程碑 | 工程 | 内容（数据录入、出处核对、文案、审校） |
|---|---|---|
| M0 | 2–3 天 | 词表与书目 1 天 |
| M1 | 1.5 周 | 政权表约 60 条 × 出处核对 ≈ 1 周；年号覆写约 40 条 ≈ 3 天；手绘疆域 piece ≈ 1 周 |
| M2 | 2.5 周 | 六测试地 fixture 出处 ≈ 3 天；patch 补洞 ≈ 1–2 周（取决于覆盖率） |
| M3 | 2 周 | 河道关键帧 ≈ 1 周；两个专题 12 章 + 课程 6 章 ≈ 1.5 周（含核对 agent 与返工） |
| M4 | 2.5 周 | 4 关隘 + 9 战役 + 路网驿路 ≈ 2 周；宋代程限出处调查 2–3 天 |
| M5 | 1.5 周 | 序列录入与口径说明 ≈ 1 周 |
| M6 | 1 周 | 引导文案 2 天 |
| M-C | — | 签核与 ≥ 10% 抽检 ≈ 1 周（所有者） |
| 合计 | 约 11.5 周 | 约 9–11 人周，可与工程并行，但 M1、M2 的内容是工程验收的前置 |

### 0.5 入库核对清单（每条数据入库时逐项过）
- [ ] 每个 `sources[].id` 在 `bibliography.yaml` 或数据集登记中存在（`refs.ts`）。
- [ ] **`bibliography.yaml` 中 `version`/`edition`、`publisher`、`year` 为 `null` 的条目**：第一次被数据引用时，必须核对实物或可靠书目（出版社官网、国图/CALIS 书目）补全，并在条目加 `verified: <日期>`；补不全的写进 `OPEN_ISSUES` 并在引用处只注书名卷次，不注页码版本。
- [ ] 数字有 `locator` 与 `method`；引文 `locator` 能经 `wikisource-locators.yaml` 解析到锁定 revid 的页面（2.11）。
- [ ] 正史按 DESIGN §19.4 用修订本（无修订本用原点校本），引用写版次与页码；引文另记 `textBasis: 'wikisource@<revid>'`。 M1 起未核印本页码的引用标 `pageVerified: false`（只写卷次 + textBasis）。
- [ ] 海岛/南海坐标取自领海基线声明或标准地名文件并附出处；没有出处写“未核实”（`verified: false`），不凭记忆。
- [ ] 来源许可类别与目标包符合 DATA §1.2（含第三方行）；构建期派生值没有跨包写入（尤其 eras/admin → core）。
- [ ] `aiGenerated: true`，`review.status` 已填。

## M0 工程骨架与门禁（约 2 天）
| # | 任务 | 文件 / 命令 |
|---|---|---|
| 0.1 | 脚手架：**不要在仓库根目录运行交互式 `create vite`**（仓库非空：`create-vite` 9.3.1 非交互时直接取消，交互选“Remove existing files”会删掉 `docs/`；禁止 `--overwrite`）。做法：`npm create vite@9.3.1 /tmp/chm-tpl -- --template react-ts` 生成到临时目录，只复制 `index.html`、`src/`、`tsconfig*.json`、`vite.config.ts` 等需要的文件，`package.json` 手工合并；把模板自带的 `oxlint` 换成 ESLint 10 + typescript-eslint 8.72；**TypeScript 锁 `6.0.3`**（typescript-eslint 8.72.0 的 peer 为 `typescript >=4.8.4 <6.1.0`，7.x 不兼容，等其支持后再升）；`npm i -E maplibre-gl@6.15.0 pmtiles@4.5.0 zustand@5 d3-scale d3-shape d3-array opencc-js yaml ajv`；`npm i -DE vitest @playwright/test @axe-core/playwright tsx eslint prettier @turf/turf flatbush d3-delaunay mapshaper better-sqlite3 ts-json-schema-generator fake-indexeddb`；TS `strict`；别名 `@/`；`engines.node: "^22.13.0 \|\| ^24.0.0 \|\| >=26.0.0"`；`@types/node@24.x` | `package.json`、`tsconfig.json`、`vite.config.ts`（`base: '/china-history-map/'`）、`.nvmrc`（`24`）、`eslint.config.js`、`vitest.config.ts`（projects：`unit`、`gates`、`accept`） |
| 0.2 | 目录与 `.gitignore`（§0.2）；`src/config.ts` 导出 `MVP_RANGE`、`BUILD_KIND` | — |
| 0.3 | `scripts/setup-tools.sh`（安装 + `--check`；含 `mysql2sqlite`：从 `dumblob/mysql2sqlite` 锁 commit 下载 awk 脚本到 `tools/`，`--check` 校验 sha256 与 `awk` 可用；v3.3：tippecanoe/pmtiles 版本严格相等、gdal/osmium 大版本一致、pmtiles 下载校验 sha256，版本写入 MANIFEST） | — |
| 0.4 | CI 与部署（**一个仓库只有一个 Pages 站点，预览与发布不能都往上推**）：`.github/workflows/ci.yml`（PR 与 push 到 main：`npm ci && npm run check && npm run build && npm run e2e`，`actions/upload-artifact` 上传 `dist/` 作为**预览产物**，7 天；`data:validate` 生成的 `reports/`（含 `review-coverage.json`）也作为 artifact 上传；`runs-on: ubuntu-24.04`，在 `npm ci` 前运行 `bash scripts/setup-tools.sh && bash scripts/setup-tools.sh --check`，作为安装脚本在 Ubuntu 24.04 上的验证；恢复 wikisource 缓存后 `data:fetch -- --only=wikisource` 再 `check`；不得设 `QUOTES_ALLOW_MISSING`；M1 前加 `tools`/`accept`/`data`/`qa` job，见 Start here 第 11 条）；**除 `pages.yml` 外不得有任何部署 Pages 的工作流**；`.github/workflows/pages.yml` **只由标签触发**：`v*` → `BUILD_KIND=release`；`preview-*` → 预览构建（noindex + 横幅），**只允许在第一个 `v*` 之前使用**（工作流检查：已存在 `v*` 标签时 `preview-*` 直接失败）；推送到 main 不部署。步骤：校验标签提交是 `origin/main` 的祖先 → 缓存 `data-raw/`（key 含 `data-src/wikisource-books.yaml`，不用宽泛 restore-keys）→ `data:fetch` → `data:build` → `data:validate` → `check` → `build` → `e2e`（按 BUILD_KIND）→ `actions/upload-pages-artifact` → `actions/deploy-pages`；v* 构建的 reports artifact 保留 90 天；Node 断言用 semver 读 engines；服务端由 `github-pages` 环境只允许 `v*`、`preview-*` 标签；`permissions`：顶层 `contents: read`，`pages: write` 与 `id-token: write` 只给 `deploy` job；末步 `curl -sfI https://liudicsu.github.io/china-history-map/` 返回 200 | — |
| 0.5 | `LICENSE`（MIT，注明数据另行许可）；`scripts/build/attribution.ts` 由各包 `SOURCES.json` 生成 `docs/DATA_LICENSES.md` 与 `public/data/ATTRIBUTION.md` | — |
| 0.6 | 冻结 `schema/`：`schema/types.ts`（DATA §2–§10 全部接口）、`schema/*.schema.json`（由 types 生成，`ts-json-schema-generator`）、`schema/enums.ts`（`Confidence`、`method`、`polity`、`school`…）、`schema/ids.registry.json`（DATA §0 ID 规则）；`docs/adr/0001-schema.md`；v3.3：`TerritoryPiece` 补字段（DATA §4）并写 `docs/adr/0002-territory-piece.md` | `npm run schema:gen` |
| 0.7 | 内容门禁脚本（`style-lint` 按 STYLE_GUIDE §5.1 去重与豁免）（DESIGN §19.2、§17 C6/C7）：`scripts/validate/quotes.ts`（引文在 `data-raw/wikisource/<书名>/<页>.txt` 的对应节中逐字找到，节由**节标题整行精确匹配**确定；OpenCC 繁简归一、去标点空白）、`numbers.ts`（数字必有 `locator` 与 `method`）、`style-lint.ts`（读 `data-src/lint/terms.yaml`，扫描 `data-src/**` 除 `data-src/lint/`、`src/**/*.tsx` 字符串字面量；`quote` 字段豁免）、`refs.ts`（`sources[].id` 必在 `bibliography.yaml` 或数据集登记中；被发布实体以含页码 locator 引用的书目条目不得有 null 版次/出版者/年份，除非有 `verified`）、`ai-label.ts`（所有内容实体 `aiGenerated: true`；`review.status` 覆盖率报告）、`licenses.ts`（**只按 DATA §1.2 矩阵判断能否合并**，按 DATA §1 “门禁实现”检查实体级来源并集、缺 SOURCES.json、.pmtiles 旁注、LICENSE.md SPDX、ND/GPL/未知、NC 与 SA 同包、import 图隔离；`data-private` 来源、`tracedFrom: osm` 出现在非 osm 包、ODbL 来源出现在非 osm 包即失败；任何发布产物依据集合含 `chgis-*` 即失败；同一 `period` + 同一 1° 网格的墙体 `geomRef.pkg` 不唯一即失败）、`review.ts`（读 `review/*.json`，输出核对覆盖率到 `reports/review-coverage.json`（生成物，不进 git，CI 上传为 artifact）；M0 只要求脚本存在且无数据时退出 0；v3.3：`review/*.json` 入库，`--min-coverage`/`--max-fail` 参数，M3 起在 check 中启用） | — |
| 0.8 | `data-src/lint/terms.yaml`（复制 STYLE_GUIDE §5 词表并补全）；`data-src/bibliography.yaml`（DESIGN §19.4 全部条目，字段 `id/title/author/publisher/year/edition/kind/group`；不确定的 `edition`/`publisher` 等写 `null`，入库时按 §0.5 入库核对清单核对；**M1 前补齐 48/49 条 null**；正史按修订本/原点校本拆条，DESIGN §19.4） | — |
| 0.9 | 预览构建：`index.html` 注入 noindex 与“开发预览”横幅（`BUILD_KIND!=='release'`）；页脚 `AiNotice` 组件（DESIGN §17 C7 文案）；`<meta name="ai-generated" content="true">`；`dist/build-info.json`（`node -v`、commit、BUILD_KIND） | `src/app/AiNotice.tsx` |
| 0.10 | `scripts/validate/size.ts`：`dist/` 总量 > 450 MB（MVP）失败；单文件 > 100 MB 失败 | — |
| 0.11 | `scripts/fetch/wikisource.ts`：书目固定在 `data-src/wikisource-books.yaml`（`{ title, wikisourceTitle, pages[], revid }`，如 `元豐九域志 (金陵書局刊本)`、`攬轡錄`、`南詔野史`、`十國春秋`、`續資治通鑑長編`、`建炎以來繫年要錄`、`宋史`、`遼史`、`金史`、`新五代史`）；用 MediaWiki API `action=parse&oldid=<revid>` 取**锁定版本**，≤ 1 req/s，User-Agent 带项目 URL，缓存到 `data-raw/wikisource/<书名>/<篇>.txt`，revid 与 sha256 记入 `MANIFEST.json`；维基文库没有的书（《庆元条法事类》《宋刑统》）在 yaml 中标 `noText: true`，`quotes.ts` 遇到其引文报错（只能注卷页）；【M1 前】`scripts/fetch/wikisource-index.ts` 冻结全部卷的 revid 并由 `prop=sections` 生成 `wikisource-locators.generated.yaml` | `tests/gates/wikisource.test.ts`（夹具 API 响应，不连网） |

**验收 M0**（`npm run accept:m0`）：
- 🤖 `npm run check` 通过；`scripts/setup-tools.sh --check` 退出 0（含版本与 sha256 比对；改一个锁定版本号即失败）。
- 🤖 `tests/gates/preview.test.ts`：预览构建 `dist/index.html` 含 `noindex` 与横幅文本；`BUILD_KIND=release` 构建不含二者；两者都含 `ai-generated` meta。
- 🤖 `tests/gates/style-lint.test.ts`：对 `tests/fixtures/bad/style.yaml`（含“抵御外族”“日治”“foreign-in-china”）运行 style-lint 报 **3** 个 error（重叠区间去重，STYLE_GUIDE §5.1）；把“抵御外族”放进 `quote` 字段则不报；“刘豫齐（宋人称“伪齐”）”与 `exonyms` 字段中的“交趾”不报。
- 🤖 `tests/gates/quotes.test.ts`：夹具引文“吴城邗，沟通江淮”（左传·哀公九年，整公页夹具 `哀公.txt` 随测试提交，按节标题行 `哀公九年` 截取）通过；改一个字即失败；把节标题写成“九年”即报 bad-locator（不唯一/非整行）。
- 🤖 `tests/gates/licenses.test.ts`：`tests/fixtures/bad/SOURCES.chgis.json`（`{"id":"chgis-v6","license":"CHGIS-EULA"}` 放入 core）失败；`segments.chgis-method.json`（`CountyYearSegment` 依据含 `chgis-v6`，放入 admin）失败；`SOURCES.osm-in-core.json`（ODbL 来源进 core）失败；`SOURCES.eras-plus-cbdb.json`（eras 包含 CBDB）失败；`walls.mixed.json`（同一 period、同一网格墙体分属 osm 与 core）失败；**正例** `tests/fixtures/good/SOURCES.admin-tgaz-cbdb.json`（TGAZ BY-NC + CBDB BY-NC-SA 进 admin）通过。v3.3 增加：负例——包内有数据缺 SOURCES.json；core 实体 `sources` 含 `cbdb` 而 SOURCES.json 未列；`.pmtiles` 缺旁注或旁注含 ODbL；`LICENSE.md` SPDX 与包许可不符；`tgaz-dump`+BY-NC 进 core；`CC BY-ND`、`CC BY-NC-ND`、`GPL-3.0`、`Academic Use Only (GPL)` 进任意包；BY-NC + BY-SA 同进 econ-sa；BY-SA 4.0 进 econ-nc；GPIH 进 core；`scripts/build/` 写 core 的模块 import eras 产物。正例——DDBC（BY-SA 3.0）与 `CC BY-SA 2.5 TW` 进 eras（BY-SA 4.0）；GPIH 进 econ-nc（预览构建）；Copernicus 进 dem。
- 🤖 `tests/gates/numbers.test.ts`：无 `locator` 的数字夹具失败。
- 🤖 `tests/gates/ai-label.test.ts`：缺 `aiGenerated` 的实体夹具失败。
- 🤖 `tests/gates/ci-config.test.ts`：解析全部工作流 YAML——`pages.yml` 的 `on` 只有 `push.tags`（`v*`、`preview-*`），没有 `branches`；`deploy` job 有 `pages: write`、`id-token: write`，顶层只有 `contents: read`；其他工作流都不含 `actions/deploy-pages` 与 `pages: write`；`ci.yml` 运行 `setup-tools.sh --check`、`npm run check`，上传 `dist` 与 `reports` artifact；`package.json` 的 `test` 含 `gates`；`.nvmrc` 解析出的版本满足 `engines.node`（`^22.13.0 || ^24.0.0 || >=26.0.0`）；两个工作流的 Node 断言读 engines；`@types/node` 大版本 = `.nvmrc` 大版本；没有工作流设 `QUOTES_ALLOW_MISSING`；wikisource 缓存 key 含 `wikisource-books.yaml`；pages.yml 部署前跑 `check` 与 `e2e`。
- 🤖 E2E 冒烟 `tests/e2e/smoke.spec.ts`（`@m0`，PR #1 新增，已接受）：chromium、webkit、mobile-iphone13 上应用壳显示 `AiNotice` 页脚、预览横幅与 `ai-generated` meta；v3.3 增加 `@m0 release` 用例：`BUILD_KIND=release` 构建无 noindex、无横幅，仍有 `ai-generated` meta 与 AiNotice。
- 🤖 `tests/gates/schema.test.ts`：`TerritoryPiece` 缺 `sources`/`aiGenerated` 失败；hand-drawn piece `tracedFrom: osm` 失败；`vf===vt` 且无 `subYear` 失败。
- 🤖 `tests/gates/review.test.ts`：`--min-coverage 1` 下覆盖率不足退出非 0；`--max-fail 0` 下有 fail 退出非 0。
- 🤖 `git check-ignore tools/mysql2sqlite` 成功；`tools/README.md` 仍被跟踪。
- 🤖 CI（ubuntu-24.04）`bash scripts/setup-tools.sh --check` 退出 0（安装脚本的 Ubuntu 24.04 验证；本地仅在 Debian 13 实测过）。
- 🤖 `reports/review-coverage.json` 不在 `git ls-files` 中，且出现在 CI artifact 里。
- 👁 首次打 `preview-*` 标签后 `pages.yml` 末步 curl 返回 200（需所有者先完成 Start here 第 7 条①；本地不运行）。

## M1 纪年 + 标准底图 + 政权疆域（907–1279）（约 1.5 周）
| # | 任务 | 文件 |
|---|---|---|
| 1.1 | `scripts/fetch/ddbc-time.ts`：取 `DILA-edu/Authority-Databases` 的 `authority_time/SQL/authority_time_chinese.sql`（**MySQL dump**，锁 commit 与 sha256）→ `tools/mysql2sqlite` 转换 → `sqlite3` 导入 → `data-raw/ddbc/time.sqlite`；`scripts/build/eras.ts` 按 DATA §5.1 **正月锚点**生成 `EraSpan/EraYear/MonthRow`，应用 `data-src/eras/overrides.yaml`（DATA §5.1 覆写表；**MVP 缺口必须补**：大长和/大天兴/大义宁/大理/大中国/后理、刘豫齐 阜昌、东夏 天泰、大渤海 隆基、兴辽 天庆、东辽 天统（claims 元统）、奚 天复、北辽、殷 天德（从“閩”移出）、各起事政权；出处只用公版原典，**不从 CBDB 复制**；南楚、南平等用 `followsEraOf`）→ `public/data/eras/eras.json` + `months.json`（懒加载）+ `LICENSE.md`（**CC BY-SA 4.0**；写明 DDBC/法鼓文理学院署名、原许可 CC BY-SA 3.0 Unported URI、“已修改”说明、GitHub commit sha，DATA §13 L11）；构建期由月表算出的事件 JDN 写 `public/data/eras/event-dates.json`（不写进 core，DATA §1.2 构建期派生值） | — |
| 1.2 | `src/lib/era/`：`getYearLabels(y)`、`parseYearInput(s)`、`parseTraditional(s)`、`formatYear(y)`、`ganzhi(y)`、`toAstro/fromAstro`（DATA §5.3）；`tests/fixtures/era-expect.json`：DATA §5.4 全表 + 907–1279 每个**有自有年号**的政权 ≥ 1 例、每个奉正朔政权 ≥ 1 例 `followsEraOf`（≥ 60 例，每例附 `source`；含 944 年 殷 天德二年 与 闽 永隆六年 并列——年份以 overrides 出处为准） | `src/lib/era/era.test.ts` |
| 1.3 | `scripts/fetch/naturalearth.ts`（10m coastline/lakes/rivers + 5.1.1 `admin_0_countries_chn`、`boundary_lines_maritime_indicator_chn`）与 `geoboundaries.ts`（CHN ADM2 PDDL，锁 sha256；同时保存 API 元数据 JSON 作为上游权属证据，DATA §13 L10） | — |
| 1.4 | **标准画法底图**（DATA §1.3、DESIGN §17 C2）：`scripts/build/basemap.ts`：① 中国面 = ADM2 dissolve（**唯一国界源**），dissolve 出省界；② 岛屿 = `data-src/basemap/islands.yaml`（钓鱼岛、黄尾屿、南小岛、赤尾屿按 2012 基线声明基点；黄岩岛按 2024 基线声明 15 基点围成小面；西沙按 1996 声明；永兴岛、曾母暗沙等按官方标准地名文件，**每个坐标附出处，找不到的标 `verified: false`（未核实）并写 `OPEN_ISSUES`，不得凭记忆**）并入中国面；**【M1 前】`data-src/basemap/baselines.yaml`**：按 2012、2024、1996 领海基线声明原文逐点转录（附外交部 URL 与原文 sha256），与 islands.yaml 分开，作为岛屿断言的独立依据；③ 邻国面 = NE `admin_0_countries_chn` 减中国面，陆地接边缝隙按最近邻国分配；国界线只从中国面边界生成；④ 断续线 9 段取 NE，第 10 段 `data-src/basemap/dash10.geojson`（`method: hand-drawn`、`reviewed: false`，**M1 只要求存在**，几何在 M-C C.1 签核；`reviewed:false` 时 release 构建失败）；不用 NE 的小岛面与 `Scarborough Reef` 要素；港澳 `sar` 图层 → `public/data/core/basemap.pmtiles`；`src/map/ScsInset.tsx`（触发条件：视口覆盖中国外包框 ≥ 60%）；宣纸配色（DESIGN §13） | `scripts/validate/basemap.ts` |
| 1.5 | 政权表 `data-src/regimes/907-1279.yaml`（DATA §4.1 表格全部条目，含晋、北辽、渤海、东丹、大长和/大天兴/大义宁/大中国、西汉金山国、殷、兴辽、大渤海、奚、东辽、东夏、吴曦蜀、清海军、吴朝/十二使君、虔州、王则、漠北诸部；`mongol-yuan` 为同一政权；`labels`、`nominalAllegiance`、`sources`、`claims` 必填处必填；表中标 ◐/⚠️ 的条目入库时补原典卷页，查不到的保留 claims 并写 `OPEN_ISSUES`）；不满一年的政权填 `startJdn/endJdn/subYear`（JDN 人工录入，`sources` 写明非 DDBC 的日期依据；构建脚本不得查 DDBC 生成，DATA §1.2）；引用正史按 DESIGN §19.4 版本规则写版次与页码；`scripts/validate/regimes.ts`（DATA §4.1 口径自检四条）；“部族地区（无政权数据）”斜纹图层（DESIGN §5.3） | — |
| 1.6 | 疆域 piece：手绘 `data-src/regimes/territory/*.geojson`（每 piece 带 `vf/vt`，在政权兴亡年自动打断）；`scripts/build/regimes.ts` → `public/data/core/territory-hand.pmtiles`（**core 只放手绘 piece**）；记录写 `core/territory-hand.json`（带 sources/tracedFrom/review）；M2 后农耕区由 admin 的 dissolve piece 接替：admin 输出 `hand-piece-clip.json`，**客户端运行时**隐藏或裁剪对应手绘 piece，`build/regimes.ts` 不读 admin 产物、不改写 core 的 `vf/vt`；两层在运行时叠加，不合并几何（DATA §1.2、§4） | — |
| 1.7 | `scripts/validate/territory.ts`：对 907–1279 **逐年**断言（DESIGN §5.3 硬约束，统一为 `start ≤ y < max(end, start+1)`，piece 同理）：出现的政权必存续；存续且有领土的政权必出现或标 `missing`；无 piece 借用 | — |
| 1.8 | `TimelineDock`（DESIGN §5.2）：MVP 区间外灰显“即将推出”；年份徽章（公元 + 干支 + 并立政权年号，焦点政权在前）；年份/年号输入；播放（关键帧停顿，`?nopause=1` 关闭） | `src/timeline/*` |
| 1.9 | zustand `AppState`（DESIGN §3.2）+ URL 同步（§3.9），`t` 接受年号字符串；区间外的 `t` 夹到 MVP 边界并提示 | `src/store/*` |
| 1.10 | 「看时期」最小版：右侧时期概览（并立政权、纪年、都城）；“按实际控制/按名义归属”开关（DATA §4.1） | `src/modes/period/*` |

**验收 M1**（`npm run accept:m1`）：
- 🤖 `era.test.ts` 全部通过：DATA §5.4 全表中不依赖先秦表的用例（955 七方、1127 五号、627、1582、1644、220 三号、-104 去重、-221（overrides）、-220、-140 追记、1911、建元多解、天文纪年换算）；依赖 `pre-qin.yaml` 的用例（-1300、-842、-841、-722）标 `@m7`，本轮以 `it.todo` 保留。
- 🤖 `tests/accept/basemap.test.ts`（`@m1`）：`validate/basemap.ts` 全部通过——陆地点（台北、达旺 91.86/27.59、阿克赛钦 79.5/35.3）在中国面内；岛屿：`islands.yaml` 的钓鱼岛及附属岛屿、黄岩岛、西沙岛面包含 `baselines.yaml` 中属于它的全部基点（容差 50 m），各声明点数与原文一致（不再用 islands.yaml 自己验证自己）；永兴岛、曾母暗沙只在 `verified: true`（附出处）时断言位置在中国面内，否则只断言要素存在且标未核实；中国面与邻国面交叠面积 = 0、陆地接边缝隙 = 0；`dash` 图层 9 段 NE 要素 + 1 段 `dash10`（`reviewed: false`、`method: 'hand-drawn'`）存在；不存在名为 Taiwan/TWN 的国家要素；`BUILD_KIND=release` 且 `dash10.reviewed=false` 时 `basemap.ts` 失败。
- 🤖 `tests/gates/style-sources.test.ts`：地图样式 `sources` 只含同源 URL 与 DEM 白名单（`tiles.mapterhorn.com`、`s3.amazonaws.com/elevation-tiles-prod`）。
- 🤖 E2E `tests/e2e/inset.spec.ts`（`@m1`）：`/?z=3.5&c=105,35` 时 `[data-testid=scs-inset]` 可见；`mobile-iphone13` 下 `/?z=2.8&c=105,35` 可见；`/?z=8&c=120.16,30.27` 时不可见。
- 🤖 `territory.ts` 907–1279 逐年通过；`tests/accept/territory.test.ts`：`t=960` 有北宋无后周；`t=1127` 无北宋、有南宋（1127 年五月起）与金；`t=1127` 有张邦昌楚且带“本年内存续约 1 个月”角标（`subYear`）；`t=944` 有殷与闽两个政权；`t=1207` 有吴曦蜀（角标）；`t=1130` 有刘豫齐；`t=920` 有晋、岐；`t=1095` 有大中国、无大理；`t=1234` 无金；`t=1278` 有南宋与元；`t=1279` 无南宋（崖山之战后，按“年内变动显示变动后状态”）、有元。
- 🤖 E2E `tests/e2e/era.spec.ts`：`/?t=955` 徽章含“显德二年”，展开含“保大十三年”“应历五年”“广政十八年”；`/?t=显德二年` 规范化为 `t=955`；`/?t=1600` 被夹到 1279 并显示提示。
- 🤖 拖柄 `aria-valuetext` 同时含公元年与年号。
- 🤖 `/?t=920&allegiance=nominal` 时成德、义武等藩镇显示名义宗主描边（`feature-state` 断言）。
- 👁 截图：907、955、1005、1127、1142、1234、1279 七个年份；中国全图截图与标准地图 1:4000 万样图并排（存 `docs/review/basemap-compare.png`）。

## M2 政区单元与「查地方」（约 2.5 周）—— 核心
| # | 任务 | 文件 |
|---|---|---|
| 2.1 | `scripts/fetch/tgaz-dump.ts`（Dataverse doi:10.7910/DVN/H3OB28 → `data-raw/tgaz/tgaz.sqlite`，锁 sha256）；`tgaz-api.ts`（六城关键记录增量刷新 `https://chgis.hudci.org/tgaz/placename/json/hvd_<id>`，`JSON.parse` 前清理控制字符，≤ 2 req/s，缓存 `data-raw/tgaz/api/`） | — |
| 2.2 | `scripts/fetch/cbdb.ts`：锁定不晚于单机版的历史快照（DATA §1.1）+ sha256；导出 `ADDR_CODES`、`ADDR_BELONGS_DATA` | — |
| 2.3 | `scripts/build/units.ts → clusters.ts → assign.ts`（**`assign.ts` 不读任何 CHGIS 面**，`within` 只由 TGAZ/CBDB 隶属链与同府兄弟县推断；`scripts/build/chgis-compare.ts` 在发布产物生成后另跑 IoU，输出 `reports/chgis-compare.html`）：生成 `UnitVersion/UnitChange/LineageCluster/CountyYearSegment`（DATA §3.2–3.3），**只保留与 MVP_RANGE 相交的版本**（谱系链可延伸到区间外作为上下文，但不生成区间外的面）；补洞 `data-src/patches/*.yaml`（每条带出处）；输出 `reports/coverage.html` 与 `reports/review-queue.csv` | — |
| 2.4 | 今政区：`scripts/fetch/modood.ts`（区划代码）+ ADM2 积木 → `place:cn-<GB>` 实体与今政区树；`data-src/place-crosswalk.csv`；界面注“今界为 2017 年近似，名称为 2024 年” | — |
| 2.5 | `scripts/build/blocks.ts`：在 MVP_RANGE 内每个变动年份断点 dissolve 积木 → 县面 → 州府面 → 路/道面 → 政权疆域 piece（`source: units-dissolve`，输出 `public/data/admin/territory-units.pmtiles`，与 core 的手绘层运行时叠加），带 `vf/vt/fid/vid/level` → tippecanoe → `public/data/admin/units.pmtiles`；dissolve piece 的记录写 `admin/territory-units.json`，并输出 `admin/hand-piece-clip.json` | — |
| 2.6 | 地图：按 `t` `setFilter`、LOD（DESIGN §4.1）、hover/selected `feature-state`、单击上卷/Alt 下钻、重叠要素选择、古今名并列标注 | `src/map/*` |
| 2.7 | `src/workers/lookup.worker.ts`：点 → 各层级单元（按 t）；实体 id → 谱系/上级链/变动列表/同名异地 | — |
| 2.8 | `EntityPanel` + 组件 `NowCard`、`NameLineageSwimlane`、`ParentStairs`、`ShapeFilmstrip`、`ChangeEventList`、`HomonymPanel`、`SourceList`、`ClaimsChip`、`AiBadge` | `src/panels/*` |
| 2.9 | 搜索（古今名、繁简、实体类型前缀）；今政区树；“锁定地区” | `src/lib/search/*` |
| 2.10 | `scripts/validate/lineage.ts`：无环；同一 lineage 同一通名版本不重叠；父版本覆盖子版本区间；每个 unit 有 ≥ 1 source | — |
| 2.11 | **引文定位 → 维基文库页映射表（M3 前置）**：引文与数字的 `locator` 是篇章级（如 `左传·哀公九年`），维基文库按整篇/整公分页（如 `春秋左氏傳/哀公` 含哀公全部年份），`quotes.ts` 无法按 `<书名>/<篇>.txt` 找到文件。建 `data-src/wikisource-locators.yaml`：v3.3：映射主体由 `scripts/fetch/wikisource-index.ts` 用 `action=parse&prop=sections` **自动生成** `data-src/wikisource-locators.generated.yaml`（`{ book, chapter, wikisourceTitle, page, revid, heading: '哀公九年', sectionIndex }`），手工 `wikisource-locators.yaml` 只放例外；`heading` 必须与缓存文本中独立成行的节标题**整行严格相等**（禁止“九年”这类子串锚点）；`quotes.ts` 先查表 → 读 `data-raw/wikisource/<书名>/<page>.txt` → 从该标题行截到下一个同级标题行后再比对；`scripts/validate/locators.ts`：每个 `quote` 的 `locator` 都有映射，映射的 `page` 必须在 `wikisource-books.yaml` 中且 revid 已锁定（非 null），指向 `noText: true` 的书即失败，`heading` 在缓存文本中必须恰好整行命中一次；把 M0 夹具 `tests/fixtures/wikisource/左传/哀公九年.txt` 换成整公页夹具 `哀公.txt` | `tests/gates/locator-map.test.ts`（夹具，不连网） |

**验收 M2**（测试地：杭州、南京、开封、扬州、成都、绍兴；`npm run accept:m2`）：
- 🤖 `tests/accept/units.test.ts`：杭州附郭县在 907–1279 内同时存在 钱塘县 与 钱江县 → 仁和县（`rename` 事件存在，年份读 fixture）；`lineage('place:cn-330102','prefecture')` 含 杭州 → 临安府（1129 起，止年读 fixture）。
- 🤖 南京：上元县、江宁县在 917–1279 并存；州府序列含 金陵府/江宁府/建康府（按 fixture）。
- 🤖 开封：浚仪县 → 祥符县 1009 `rename` 事件存在；开封县 907–1279 上级链非空（来源含 CBDB 或 patch）。
- 🤖 同名异地：搜索“应天府”“东京”“越州”“山阴县”各返回 ≥ 2 组且今地不同。
- 🤖 `coverage.ts`：东南七省（浙闽粤赣湘皖苏）现代县 × 年（907–1279）中 `seat|within` 占比 ≥ 80%；全国数字写入报告不设门槛。
- 🤖 绍兴：越州 → 绍兴府（1131）`rename` 存在；`HomonymPanel('山阴县')` 含山西山阴（如该县在 MVP_RANGE 内存续，否则断言为“区间外”提示）。
- 🤖 E2E S1（`tests/e2e/s1.spec.ts`）：搜索“杭州”→ 选中 → 泳道出现 ≥ 2 个州府名块；拖竖线到 1200 → 地图标注出现“临安府”；面板可见 `AiBadge` 与 `SourceList`。
- 🤖 E2E：县级 LOD 点击任意县 → 选择卡 ≤ 100 ms；再次单击 → 选中上级州府。
- 🤖 E2E S5：今政区树“浙江省/绍兴市/越城区”→ 隶属阶梯 ≥ 3 层。
- 🤖 `units.pmtiles` ≤ 60 MB（MVP）；任一瓦片 ≤ 500 KB（`scripts/validate/tiles.ts` 调 `pmtiles verify` + 遍历瓦片大小）。
- 🤖 拖动时间轴桌面平均帧时长 ≤ 20 ms（`tests/e2e/perf.spec.ts`，`performance` 采样）。
- 👁 六个测试地在 950、1050、1150、1250 的县级截图。

- 🤖 **2.11 门禁** `tests/gates/locator-map.test.ts`（`@m2`）：`左传·哀公九年` 经映射解析到 `春秋左氏傳/哀公` 的 `哀公九年` 节（整行匹配），夹具引文“吴城邗，沟通江淮”通过；把 `heading` 改成 `哀公十年` 即失败，改成子串“九年”报 bad-locator；locator 无映射、映射页 revid 为 null、映射到 `noText` 书，三种夹具各自失败。**M3 开工前必须通过**（M3 的专题与课程引文全部依赖它）。

> 注：M2 期望值（起止年、名称）一律写在 `tests/fixtures/units-expect.json`，**每条附出处**（TGAZ id、CBDB 记录、或《中国行政区划通史》卷页）；不要在测试代码里硬编码未经出处核对的年份。

## M3 水系·运河 + 专题引擎 + 对比 + 学习闭环（约 2 周）
| # | 任务 | 文件 |
|---|---|---|
| 3.1 | 河道/湖泊/海岸（MVP 关键帧，DATA §6）：黄河 4 帧（907 前后故道、1048 商胡北流、1060 二股河东流（与北流并存期按 claims）、1128 杜充决河南流）；梁山泊（扩张期）；太湖；苏北海岸（范公堤）。航点法手工数字化 `data-src/water/*.geojson`（每条 ≥ 3 个带出处的 waypoints，`method: hand-drawn`，`tracedFrom` 不得为 osm）；现代水系用 Natural Earth | — |
| 3.2 | 运河（`Work`，带 `status` 区间）：汴河、惠民河、广济河（五丈河）、金水河、江南运河、淮南运河（楚州—扬州）、真扬楚泗诸闸；现代航道参照线取 OSM relation 1112801（`osm` 包，`scripts/fetch/osm.ts`）；古段自绘入 `core` | — |
| 3.3 | 专题引擎：`data-src/stories/*.yaml` → JSON；choreography（camera、show、dim、animate:grow/flow/pulse/morph/march、numbers、charts）；scrollytelling + 播放；“自由探索/回到叙事” | `src/modes/story/*` |
| 3.4 | 专题：“汴河：北宋的命脉”“黄河北流、东流与 1128 夺淮”（DESIGN §8.3 MVP 行） | — |
| 3.5 | 对比模式：卷帘、并排、幽灵、政区差异（`diff.worker`）、差异清单（导出 CSV） | `src/modes/compare/*` |
| 3.6 | 学习闭环（DESIGN §18）：`schema` 中 `Lesson/QuizItem`；三种题型 `which-regime`、`name-at-time`、`scrub-to-year`；IndexedDB 进度/收藏/笔记 + 导出/导入 JSON；“复制引用”；第 1 门课 `data-src/lessons/five-dynasties-to-yuan.yaml`（6 章，每章 1 题） | `src/learn/*` |
| 3.7 | **核对 agent 运行**（DESIGN §19.2）：`scripts/review/run.ts` 对每个内容实体（专题章节、叙事卡、政权简介、课程题目）调用核对 agent，输入为实体 + `data-raw/wikisource/` 中对应原文 + `sources`，输出 `review/<entityId>.json`（`status: pass|doubt|fail`、逐句依据）；`review/<entityId>.json` **提交进 git**（合规证据）；`validate/review.ts` 汇总覆盖率到 `reports/review-coverage.json`（CI artifact，不进 git）。M3 门槛：已写内容覆盖率 100%，`fail` 0 条——由 `check` 中 `review.ts --min-coverage 1 --max-fail 0` 的退出码判定 | `tests/gates/review.test.ts` |

**验收 M3**（`npm run accept:m3`）：
- 🤖 `/?m=story&story=bian-river&ch=2` 打开后 `t` 等于该章 `t`，`work:bian-he` 处于高亮 `feature-state`。
- 🤖 两个专题各 ≥ 6 章，每章 `t`、`camera`、`sources` 齐全（schema）；全部 `quote` 通过 `quotes.ts`；每章可见 `AiBadge`。
- 🤖 `tests/accept/water.test.ts`：`t=1047` 与 `t=1049` 黄河要素 id 不同；`t=1129` 黄河要素南流入淮（要素末端点 y < 34.5°N）；每个河道要素 ≥ 3 个 waypoints 且每个 waypoint 有 source。
- 🤖 `diff(955, 1111, 'county', bbox=开封府)` 含 `浚仪县→祥符县 rename`；E2E 打开对比·政区差异后清单计数 > 0，点击清单项地图飞到对应县。
- 🤖 卷帘拖柄键盘可操作（←/→ 改变 5%）。
- 🤖 `tests/e2e/lesson.spec.ts`：课 6 章各有 1 题；`which-regime`（955 钱塘县 → 吴越）答对判对、答错判错；`name-at-time` 接受“臨安府”与“临安府”；`scrub-to-year` 容差生效；刷新后进度保留；导出 JSON 再导入后笔记一致。
- 🤖 `review.ts --min-coverage 1 --max-fail 0` 在 `check` 中退出 0（M3 已有内容实体覆盖率 100%，`fail` 0 条；证据在 git 的 `review/`，`reports/review-coverage.json` 为 CI artifact）。
- 👁 `prefers-reduced-motion` 下专题无飞行动画。

## M4 3D 地形·关隘·防线·战役·路线（约 2.5 周）
| # | 任务 | 文件 |
|---|---|---|
| 4.0 | **宋代速度表出处**（DATA §8）：查《庆元条法事类》《宋会要辑稿》等的程限条文，定 `speed-song.yaml` 每条出处；查不到就在 `OPEN_ISSUES` 记录，M4 路由验收按 4.6 说明降级 | `data-src/routes/speed-song.yaml` |
| 4.1 | 3D：raster-dem（Mapterhorn 主 → AWS 回退 → 同源兜底；**所有 DEM 源 `maxzoom: 10`**；兜底两个文件（独立 `dem` 包，Copernicus DEM 许可，DATA §1）：`public/data/dem/dem-cn-z7.pmtiles`（73–135°E、3–54°N，z0–7）与 `dem-mvp-z10.pmtiles`（MVP 关隘与 S8/S11 走廊 15 km 缓冲，z8–10），各 < 100 MB；`scripts/build/dem.ts` 用 `pmtiles extract https://download.mapterhorn.com/planet.pmtiles`（URL 以 https://mapterhorn.com/data-access/ 为准）截取）、hillshade、夸张滑杆、自动降级（DESIGN §10）；Copernicus 署名；剖面读数取整 20 m 并标“示意”（§17 C4） | `src/map/terrain/*` |
| 4.2 | `ElevationProfile` 与剖面工具（worker 内解码 terrarium） | `src/charts/ElevationProfile.tsx` |
| 4.3 | 关隘（MVP 4 个：剑门关、潼关、居庸关、雁门关），各含 `versions`、`cameraPreset`、`profileLine` + annotations、`whyHere` ≥ 2、MVP 时段战事链接；坐标全部人工核对（Wikidata 只作 QID） | `data-src/passes/*.yaml` |
| 4.4 | 防线（`WallSegment`，字段用 `context` 不用 `against`）：金界壕（OSM 墙体几何 + greatwallarchive 点 2 km 缓冲赋初值，全部在 `osm` 包；`wall_osm_map.csv`；叙事在 `core`）；北宋河北塘泊防线、陕西沿边堡寨（自绘入 `core`） | — |
| 4.5 | 战役（`Campaign`，MVP 9 个：澶渊 1004、好水川 1041、靖康 1126–27、富平 1130、郾城 1140、采石 1161、钓鱼城 1259、襄樊 1267–73、崖山 1279），各含 steps、双方、兵力 claims（无出处写“暂无可靠数据”） | `data-src/campaigns/*.yaml` |
| 4.6 | 路网（DATA §8）：北宋、南宋/金两个断面；汴河/运河边由 `Work.status` 生成；驿路手工（以《元豐九域志 (金陵書局刊本)》〔维基文库标题〕四至八到与《攬轡錄》站点为据）；越野边 `scripts/build/offroad.ts`；**过境规则**（宋金 1142–1234 只在约定口岸过界，默认盱眙—泗州）；速度表 `data-src/routes/speed-song.yaml`（每条必须有出处，无出处不得上线，结果标“模型估计”；4.0 未定出处时界面不显示天数）；`src/workers/route.worker.ts`（Dijkstra/A* + 坡度代价兜底）；路线表单、结果面板、跨时代比较 | — |
| 4.7 | 专题：“宋金对峙：淮河—秦岭一线”（含剑门关、潼关 3D 章节） | — |

**验收 M4**（`npm run accept:m4`）：
- 🤖 `/?sel=pass:jianmen&p=60&terrain=1` 加载后 `map.getTerrain()` 非空，剖面最高与最低点差 ≥ 300 m；潼关预设剖面北端 < 450 m、南端 > 1,000 m（参照值须先在 z10 重测并写入 fixture，DATA §7）；所有读数 % 20 === 0；样式中所有 raster-dem 源 `maxzoom ≤ 10`。
- 🤖 DEM 回退（`tests/e2e/dem-fallback.spec.ts`，**全部用 Playwright `page.route` 模拟，不连外网**）：模拟 Mapterhorn 返回 503 → 3 s 内切到 AWS；再模拟 AWS 超时 → 切到同源兜底；模拟两者正常 → 使用主源。
- 🤖 模拟 `hardwareConcurrency=2` 时 3D 按钮禁用、显示晕渲。
- 🤖 路由（`tests/accept/route.test.ts`）：
  - （宋代速度表出处未定时，以下只断言路径、长度与过境点，不断言天数。）
  - A1 `开封→杭州, 1100, grain-barge`：经汴河—泗州—淮南运河—扬州—京口—江南运河，总长 1,200–1,300 km。
  - A1' `开封→杭州, 1135, borderRules=off`：不含汴河边（1128 后废）。
  - S11 `临安→中都, 1170, official, borderRules=on`：路径含 `node:xuyi` 与 `node:sizhou` 且只穿越宋金界一次；关闭 borderRules 后允许其他过界点。
  - B1 `长安(京兆府)→成都, 1000, official`：经剑门关节点；封锁剑门关后改道且代价更高、`confidence: low`。
- 🤖 路线计算 p95 ≤ 300 ms（20 组随机起终点）。
- 🤖 选中金界壕任一段 → 面板含 `builder`、`builtFrom`、`context`、`remains`（无数据显示“未知”）；署名控件出现“© OpenStreetMap contributors”。
- 🤖 `licenses.ts`：`osm` 包中不含 TGAZ/CBDB/DDBC 来源；`core` 中无 `tracedFrom: osm`。
- 👁 剑门关、潼关、居庸关 3D 截图。

## M5 经济、物价、环境与图表坞（约 1.5 周）
| # | 任务 | 文件 |
|---|---|---|
| 5.1 | 序列（DATA §9–10，统一 `Observation` 外壳，均带 `definition` 与 `coverage`）：Maddison 2023 中国 1000/1090/1150 行（Broadberry–Guan–Li 系列）、北宋户口断面（《元丰九域志》1080、《宋史·地理志》崇宁 1102，按路）、北宋漕运（汴河岁漕，《宋史·食货志》）、GPIH/彭信威十年米价 961–1279（许可确认前只发布派生值）、Ge 2013 温度、Bai–Kung 十年战事、宋代度量衡 `UnitConv` | `data-src/econ/*` |
| 5.2 | `ChartDock`：与时间轴对齐、缺数据留白、悬停广播、钉住序列 | `src/charts/ChartDock.tsx` |
| 5.3 | 户口密度分级设色（只在断面年显示，角标注断面年份）；漕运流图（汴河） | — |
| 5.4 | 物价卡与换算器（DATA §9.5 四法；币种：钱/贯（省陌）/铁钱/交子/会子/银两/绢/石米；`modern-anchors.yaml` 含人民币与美元及汇率出处）；`price.test.ts` | `src/lib/price/*` |

**验收 M5**（`npm run accept:m5`）：
- 🤖 `price.test.ts`：熙宁算例各方法区间与 DATA §9.5 期望重叠 ≥ 80%；全部结果 `lo < hi`，无单一数字字段；工资法缺输入返回 `null`，UI 显示“无可靠数据”。
- 🤖 `cnnum` 汉字数字解析用例（“千二百二十三萬三千六十二” = 12,233,062）。
- 🤖 户口不插值：`t=1090` 显示的户口图层角标为 1080。
- 🤖 ChartDock 在缺年份处断线（SVG path 段数 ≥ 2）。
- 🤖 选中“扬州”且图表坞打开时显示 ≥ 1 条该地序列，或“该地暂无序列数据”。
- 🤖 每个 `Observation` 有 `locator`（`numbers.ts`）。

## M6 移动端、引导、无障碍、性能、离线（约 1 周）
| # | 任务 |
|---|---|
| 6.1 | 移动端（DESIGN §14）：底部三段抽屉、精简时间轴、模式下拉 |
| 6.2 | 引导 4 步 + 每模式空状态“试试看”深链（MVP 场景，DESIGN §2 注） |
| 6.3 | 快捷键（DESIGN §3.9）与帮助浮层（`?`） |
| 6.4 | Service Worker、PMTiles LRU 缓存、离线降级 |
| 6.5 | 表格替代视图（该年政权纪年表、县沿革表、路线分段表）；axe-core；性能预算（DESIGN §15.4） |
| 6.6 | 静态摘要页 `scripts/build/static-pages.ts`（`/place/<slug>/`、`/regime/<slug>/`、`/story/<id>/`）+ `sitemap.xml` |
| 6.7 | Lighthouse CI（`@lhci/cli`，`lighthouserc.json`：performance ≥ 0.8、accessibility ≥ 0.9、SEO ≥ 0.9，桌面与移动各跑首页与 1 个静态摘要页；接入 `ci.yml`） |

**验收 M6**（`npm run accept:m6`）：
- 🤖 Playwright `mobile-iphone13`：S1 流程可完成；抽屉三段可切换。
- 🤖 axe-core：0 个 serious/critical。
- 🤖 首屏 JS ≤ 400 KB gzip（`scripts/validate/bundle.ts` 读 Vite manifest）；首屏数据 ≤ 1 MB。
- 🤖 断网刷新后应用壳与年号可用、3D 自动降级。
- 🤖 MVP 场景深链全部可打开且无 console error（chromium + webkit）。
- 🤖 每个地图视图都有表格替代视图入口；抽样 10 个静态摘要页 200 且含 `<h1>`。
- 🤖 Lighthouse CI 达到 6.7 阈值。

## M-C 发布门禁（打 `v0.1-mvp` 标签前）
| # | 任务 |
|---|---|
| C.1 | 标准画法终检（DESIGN §17 C2）：`validate/basemap.ts` 全绿；人工逐段核对国界/未定国界线型（含中印、中不段）与第 10 段断续线几何（DATA §13 L9），签核后把 `dash10.reviewed` 改为 `true`，结论写 `docs/review/basemap.md` |
| C.2 | 敏感区域签核（§17 C5）：`docs/review/sensitive-907-1279.md`，台湾、南海、新疆、西藏、东北 + 燕云十六州、河西与西夏、大理、大瞿越/大越、高丽北界、澎湖，逐年份切片签核 |
| C.3 | 内容核对（§19.2）：核对 agent 的 `review/*.json` 覆盖率 100%，无 `doubt/fail` 条目上线；项目所有者抽检 ≥ 10%，记录 `docs/review/spot-check-m-c.md` |
| C.3′ | 历史内容核对：DATA §4.1 表中 ◐/⚠️ 的政权全部补原典卷页或保留 claims 并写明；`OPEN_ISSUES` 无阻塞项 |
| C.4 | 发布构建：`BUILD_KIND=release`（去掉 noindex 与预览横幅，保留 AI 生成标识）；`size.ts` ≤ 450 MB |
| C.5 | 真机走通 S1：iOS Safari、微信内置浏览器、一款国产浏览器（可访问性不作门禁，D1 已接受风险） |

**验收 M-C**：🤖 `npm run check && npm run e2e` 全绿；🤖 style-lint 0 命中；🤖 `ai-label.ts` 覆盖 100%；👁 C.1、C.2 签核完成；👁 抽检通过率 ≥ 95%；然后 `git tag v0.1-mvp && git push --tags`（触发 release 构建部署）。

## M7–M8 横向扩展（本轮不做）
- **M7**：商—唐（先秦表 `pre-qin.yaml`、商周都邑与封国点、秦汉—隋唐政区、长城各期、大运河专题、学习层推迟项：`pick-on-map`、`order` 题型、分享 PNG、课堂演示模式）。
- **M8**：1279–1911（元明清政区、明长城九边、明清运河与漕运、1840–1911 条约口岸与割地、明清经济序列）。
- 每扩一段都重复 M2–M5 的数据任务，并重新通过 M-C 的 C.2、C.3；V1 = 商—1911 全部完成。

## M9 P2 阶段：1912 至今（V1 之后单独立项）
- 民国省区与政区沿革、抗日战争、1949 年后行政区划沿革；来源只用国内权威来源（DESIGN §19.1 第 3 条、§19.4 丁组：民政部行政区划沿革、GB/T 2260 历年版本、国家标准地图、国内主流史学著作）。
- 数据模型复用 `UnitVersion`；今政区与历史政区在 2024 年衔接。
- 重新跑完整 M-C（标准画法、敏感区域、用语规范、AI 标识）。
