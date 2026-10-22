# M0 复审：PR #1（m0-scaffold@e9a7309）与规划方 v3.2 决定

- 复审时间：2026-10-22 17:00–17:40（UTC+8）
- 审查对象：PR https://github.com/liudicsu/china-history-map/pull/1 （HEAD `e9a7309`，基于 `fed5940`）；规划方决定已写进 main `7904871`（"docs: resolve PR #1 doc contradictions (TASKS v3.2)"，2026-10-22 17:05 UTC+8 推送）。
- 行号约定：`DATA`、`TASKS` 指 main@7904871 的 `docs/DATA.md`、`docs/TASKS_FOR_OPENCODE.md`；`DESIGN` 和代码文件指 PR@e9a7309。
- 方式：只读。在独立克隆 `/workspace/review-m0` 里检出 `e9a7309`；没有改动 `/workspace/china-history-map`，没有推送，没有在 PR 上评论。

## 0. 实际跑过的命令和结果

| 命令（`/workspace/review-m0`，Node v22.23.4，二进制装在 /tmp，不影响系统 Node 20） | 结果 |
|---|---|
| `npm ci` | ✅ 退出 0；0 vulnerabilities |
| `npm run check` | ✅ 退出 0。typecheck、lint 通过；vitest `unit + gates` 15 个文件、54 个用例全过；`data:validate` 9 个校验器全部 ok（目前没有数据，属于空跑） |
| `npm run build` | ✅ 退出 0；`dist/index.html` 含 noindex（预览构建）；JS 220 kB，gzip 后 69 kB |
| `npm run accept:m0` | ❌ 退出 1。49 个用例中 48 个通过；失败的是 `m0-check › setup-tools check`，原因是新克隆里缺 `tools/mysql2sqlite`（该文件由 `setup-tools.sh` 下载，没有入库）。其余工具在本机（Debian 13）都在 |
| `npx playwright test --grep @m0` | ✅ 3/3（chromium、webkit、mobile-iphone13） |
| `bash scripts/setup-tools.sh --check` | ❌ 只有 `mysql2sqlite: MISSING`；osmium 1.18.0、GDAL 3.10.3、tippecanoe 2.79.0、pmtiles 1.28.0 都在 |
| `gh run view 39751667765 --log-failed`（PR #1 的 CI） | ❌ **CI 是红的**：setup-node 按 `.nvmrc`=`22.12` 装了 **v22.12.0**；`npm ci` 报 EBADENGINE：`@eslint/config-array@0.23.5` 要求 `^20.19.0 \|\| ^22.13.0 \|\| >=24`（`engine-strict=true`） |
| `gh run list` + `curl` 线上站点 | ⚠️ main 上 `static.yml` 已经部署了两次（08:49Z、09:05Z，即 16:49、17:05 UTC+8）。`https://liudicsu.github.io/china-history-map/README.md`、`/docs/DESIGN.md`、`/docs/research/GAP_REVIEW.md` 都返回 **200**；站点根路径返回 404（main 上没有 index.html） |
| 解析 package-lock 中各依赖的 `engines.node` | 依赖要求的下限是 **22.13**：eslint 全家与 @inquirer/* 要求 `^22.13.0`，vitest 要求 `^22.12.0 \|\| ^24 \|\| >=26`，**不支持 23.x 和 25.x** |
| 用 `tsx` 调 `classifyLicense()` 做 15 组许可字符串探针 | `CC BY-NC-ND 4.0`→BY-NC，`CC BY-ND 4.0`→BY（两者都被放行）；`CC BY-SA 2.5 TW`→BY-SA-4.0（归错类）；`tgaz-dump`+CC0→PD（可以进 core） |
| zh.wikisource API：`春秋左氏傳/哀公` oldid=7908334 | 页面按年分节（`==哀公九年==`）。正文中“九年”出现 5 次，其中包括“哀公十九年”；“哀公九年”只出现 1 次 |
| DDBC：GitHub `COPYING.rst` 与 authority.dila.edu.tw 下载页 | 仓库许可是 **CC BY-SA 3.0 Unported**；下载页写的是 **CC BY-SA 2.5 Taiwan**。两处都已核实 |
| 抽查外部依赖 | tippecanoe 标签 `2.79.0` 存在；go-pmtiles 1.28.0 资产返回 200；mysql2sqlite 锁定 commit 的 sha256 与脚本一致；mysql2sqlite README 写明可用 mawk |

---

## (a) 规划方决定里的错误和风险（按重要性排序）

### a1【高】只删 `static.yml` 不够，还要在 GitHub 服务端加部署限制，而且现在就要处理
- **位置**：TASKS L18 第⑤条（"删除 main 上 dd81c07 的 static.yml"）把它列为 PR 合并前的必改项。
- **问题**：
  - `static.yml` 在 main 上，**每次推送 main 都会部署整个仓库**。今天已经部署了两次，`docs/`、`docs/research/` 全部公开可访问（没有 noindex，也没有 AI 标识）。
  - PR 合并后，部署出去的会是未构建的 `index.html`（引用 `/src/main.tsx`），页面白屏；还会覆盖任何由标签部署的版本。
  - `ci-config.test.ts` 只能管住仓库里的文件，管不住所有者以后在网页上再点一次 "Configure"。
- **改法**：
  1. 立即在 main 上单独删除 `static.yml`，不等 PR。
  2. Settings → Environments → `github-pages` → Deployment branches and tags 改为 "Selected"，只允许 `v*` 和 `preview-*` 两类**标签**。这是服务端限制：任何工作流从 main 部署都会被拒。
  3. TASKS 0.4 加一句："github-pages 环境只允许 v*、preview-* 标签"，并作为所有者操作项写进 PR 描述的待办。
  4. 删除后，线上那份原始仓库内容会一直留到下一次部署。如果不希望 docs/research 被公开索引，应尽快打 `preview-*` 标签覆盖它。
- **出处**：https://docs.github.com/en/actions/deployment/targeting-different-environments/managing-environments-for-deployment#deployment-branches-and-tags ；实测记录见 §0。

### a2【高】`engines` 维持 `>=22.12` 是错的；`.nvmrc` 写 `22` 还有 EOL 风险
- **位置**：TASKS L11（"engines 仍写 >=22.12…是否提到 >=22.13 待所有者复议"）；PR 的 `package.json` L7；`ci.yml` L28–29 与 `pages.yml` L47–48 的 "Verify Node >= 22.12"；`tests/gates/ci-config.test.ts` L115–121。
- **问题**：
  1. 按 lockfile，真实下限是 22.13。`>=22.12` 还会放行 23.x 和 25.x，而 vitest 5.0.5 不支持这两个版本；在 `engine-strict` 下 `npm ci` 必然失败。也就是说，现在的 engines 写法本身就与依赖矛盾。这不是"复议"的问题，是硬错误。
  2. `.nvmrc` 写 `22` 会浮动到最新的 22.x（今天是 22.23.4），CI 能变绿。但 Node 22 已于 2025-10-21 进入维护期，**2027-04-30 EOL**，比 MVP 的预期寿命短。Node 24 维护到 2028-04-30，所有依赖的 engines 都接受 24。
  3. 现有 ci-config 的正则 `^v?(\d+)\.(\d+)` 匹配 `"22"` 得到 null，测试会失败（已实测）。v3.2 第①条已注意到这一点。
- **改法**：
  - `engines.node` 改为 `"^22.13.0 || ^24.0.0 || >=26.0.0"`。
  - 两个工作流里的 Node 断言改成 `npx semver -r "$(node -p "require('./package.json').engines.node")" "$(node -v)"`，从而只保留一个真值来源。
  - ci-config 测试改为"`.nvmrc` 解析出的版本满足 engines"。
  - `.nvmrc` 写 `22` 或 `24` 由所有者拍板。建议写 `24`，并在 DESIGN L638 / TASKS L11 记录升级计划：Node 22 EOL 前迁移。
  - 构建时把实际 `node -v` 写进 `dist/build-info.json`，弥补浮动版本带来的不可复现。
- **出处**：https://github.com/nodejs/Release/blob/main/schedule.json ；CI 日志见 run 39751667765。

### a3【高】DDBC 许可已可定论，L11 应关闭；`eras` 建议直接以 BY-SA 4.0 发布；DATA §1.2 内部仍有矛盾
- **位置**：DATA L36（eras 以 CC BY-SA 3.0 发布）、L54（eras→econ-sa ⚠️暂不合并）、L63（DDBC 进 econ-sa ✅，但须先关闭 L11）、L72 要点②（BY-SA 只进 eras，"仅 3.0"）、L530（L11 待核）。
- **核实结论**：
  - DDBC 的真实许可：GitHub 仓库 `DILA-edu/Authority-Databases` 的 `COPYING.rst` 与 `README.rst` 明确写 **CC BY-SA 3.0 Unported**；官网下载页写 **CC BY-SA 2.5 Taiwan**。同一许可方通过两个渠道各给了一份要约，我们从 GitHub 取数，适用 3.0 Unported。
  - CC 官方兼容页写明：BY-SA 3.0 的改编可以用"BY-SA 3.0 或更高版本"发布；2.5 的改编也可以用"该 BY-SA 的更高版本"发布。所以无论按哪一份，**都可以用 CC BY-SA 4.0 发布改编**。
  - 4.0 还明确涵盖数据库特别权（sui generis），比 3.0 更适合数据包。
- **问题**：
  - L54 与 L63 在同一节里给出相反的结论。
  - eras 定为 3.0，导致 BY-SA 4.0 来源（IISH、邢义田长城）不能进 eras，也让 eras 和 econ-sa 只能是两个不同许可的包，没有必要。
- **改法**：
  1. 关闭 L11，写明"取 GitHub 副本，CC BY-SA 3.0 Unported，以 4.0 发布改编"，附两个链接。
  2. eras 改为 **CC BY-SA 4.0**；矩阵中 eras 一列允许 BY-SA 3.0 和 4.0 来源；删掉 L54 的 ⚠️。
  3. eras 的 `LICENSE.md` / `SOURCES.json` 写明 DDBC 署名、原许可 URI、"已修改"说明（3.0 §3(b)、§4(c) 的要求），以及 GitHub commit sha。
  4. 只有 `ddbc-time` 的 `datasets.json` 继续标 `CC-BY-SA-3.0`（这是来源许可，不是包许可）。
- **说明**：以上是对许可文本的解读，未经律师确认，属"未核实法律意见"。
- **出处**：https://github.com/DILA-edu/Authority-Databases/blob/master/COPYING.rst ；https://authority.dila.edu.tw/docs/open_content/download.php ；https://creativecommons.org/share-your-work/licensing-considerations/compatible-licenses/

### a4【中】BY-NC 与 BY-NC-SA 同进 admin：合规，整包用 CC BY-NC-SA 4.0。但"NC-SA 与 BY-SA 永不同包"这条规则写窄了，还有两处规则会挡住已计划的数据
- **位置**：DATA L35、L43（"NC-SA 与 BY-SA 来源永不进同一个包"）、L57–72（第三方表）、L39（GPIH 暂放 econ-nc）、L40 和 `.gitignore` L34（同源兜底 DEM 放在 `public/data/core/dem*`）；`scripts/validate/datasets.json`（`gpih: unknown`，`copernicus-glo30: LicenseRef-Copernicus-DEM`）。
- **核实**：
  - BY-NC 4.0 不限制改编所用的许可，只要求"不得妨碍接收者遵守本许可"。BY-NC-SA 4.0 要求改编用 BY-NC-SA 4.0。合并后整包用 **CC BY-NC-SA 4.0** 合规（CC 官方兼容页 + FAQ 的组合表）。
  - 两个来源仍须分别署名并注明改动。
- **问题**：
  1. L43 的写法只禁止"NC-SA 与 BY-SA 同包"。实际上 **BY-NC（无 SA）+ BY-SA** 同样不兼容：SA 要求改编用 BY-SA，而 BY-SA 允许商用，与 NC 冲突。ODbL 与任何 CC NC/SA 合并也不兼容。第三方表本身是对的（BY-NC 在 eras、econ-sa 两列都是 ❌），但规则①的文字会误导人或后续 agent。
  2. GPIH 在 `datasets.json` 中是 `unknown`，按要点⑥"未知一律报错"，L39 计划的 econ-nc 发布会被门禁挡住。
  3. Copernicus DEM 的许可串会被归为 UNKNOWN，`core` 的同源 DEM 兜底同样会被挡住。
- **改法**：
  - L43 改为"任何 NC（含 NC-SA）与任何 SA 不同包；ODbL 不与任何 CC NC/SA 内容同包"。
  - 第三方表加两行："许可未声明但只发布派生聚合值并附引用（GPIH）"→ 单列 `CITATION-ONLY` 类，只允许进 econ-nc，且须关闭 §13 L5；"Copernicus DEM"→ 新建 `dem` 包，或者明确允许进 core。
  - 两行都要配门禁正例和负例。
- **出处**：https://creativecommons.org/licenses/by-nc/4.0/legalcode ；https://creativecommons.org/faq/#can-i-combine-material-under-different-creative-commons-licenses-in-my-work

### a5【中】前端同屏渲染不算改编，但构建期把 eras 写进 NC 产物算合并；L231 本身就是一次 admin→core 合并
- **位置**：DATA L74（运行时叠加始终允许）；DATA L231（"手绘 piece 用 vt 截止，由 build/regimes.ts 写入 core 的 vf/vt"）；DATA §2 `HistDate.jdn`（事件存 JDN，换算依赖 DDBC 月表）；DESIGN 的 SEO 预渲染。
- **核实**：BY-SA 3.0 §1(a)(b) 规定，Collection（各作品独立、未经修改地汇编在一起）不视为 Adaptation；§4(b) 末句规定，Collection 中改编部分以外的内容不受 SA 约束。CC 4.0 也有同样的区分。所以**浏览器里把 eras JSON 与 NC 图层并排渲染属于汇编，不构成衍生作品**（法律意见未核实）。
- **风险**：以下几种情况都是把一个包的派生值写进另一个许可的发布文件，属于合并，按矩阵是 ❌：
  1. 构建期用 DDBC 月表算出 JDN 或公历日期，写进 core 的事件或课程 JSON（或预渲染 HTML）；
  2. L231 用 admin 的 `CountyYearSegment` 覆盖情况决定 core 手绘 piece 的 `vt`；
  3. 预渲染页面把年号字符串和 NC 叙事拼成同一段文本。
- **改法**：
  1. core 只存原始农历纪年（自录，出自公版原典）；JDN/公历换算在运行时用 eras 包完成，或者把换算结果放在 eras 包的独立 `event-dates.json`。
  2. L231 改为：截止年写进 admin 包的 `hand-piece-clip.json`，运行时裁剪；或者在运行时按"同年同格有 dissolve 就隐藏手绘"处理。
  3. `licenses.ts` 加一条：`scripts/build/` 中写 core/admin 的模块不得 import eras/osm 产物（静态 import 图检查）。
  4. 预渲染时，年号以独立元素或数据属性嵌入，并在页脚列出 eras 署名。

### a6【中】2.11 引文映射表：锚文本写成"九年"会多处命中；可以从维基文库章节结构自动生成映射；CI 里也没有原文缓存
- **位置**：TASKS L146（`section: { start: '九年', end?: '十年' }`，"`section.start` 在缓存文本中必须唯一命中"）；L162（`@m2` 门禁）；`scripts/validate/quotes.ts` L92/L122（`QUOTES_ALLOW_MISSING` 逃生口）；`ci.yml`（不跑 `data:fetch`）；`pages.yml` L60（缓存 key 只哈希 `scripts/fetch/**`）；`data-src/wikisource-books.yaml`（每部书只锁了 1 页）。
- **实测**：
  - `春秋左氏傳/哀公` 中"九年"出现 5 次，含"哀公十九年"；"哀公九年"只出现 1 次。
  - 页面按 `==哀公N年==` 分节，`action=parse&prop=sections` 可以直接拿到节标题和序号。
  - 抓取脚本把 `</h2>` 转成换行，所以节标题在缓存文本里会独占一行。
- **问题**：
  1. 按规划写的 `'九年'` 去匹配，夹具本身就违反"唯一命中"。
  2. 映射表全部手填，工作量和出错率都高（宋史 496 卷、长编 520 卷）。
  3. `wikisource-books.yaml` 中《宋史》《长编》《辽史》等都只锁了 `卷001` 的 revid，其余卷是 null，入库引文几乎都会挡在"revid 为 null"上。
  4. `ci.yml` 不抓维基文库，一旦 data-src 有引文，CI 的 `check` 就会报 missing-file；如果有人在工作流里设 `QUOTES_ALLOW_MISSING=1`，门禁就形同虚设。
  5. pages.yml 的缓存 key 不含 `wikisource-books.yaml`，revid 更新后，`restore-keys: data-raw-` 会恢复旧缓存。
  6. 门禁核对的是维基文库底本（多为殿本、四库本系统），而 locator 若写"中华书局点校本卷页"，字句可能对不上（见 c5）。
- **改法**：
  1. `section` 改为**节标题整行精确匹配**（`heading: '哀公九年'`，与缓存文本中的独立行严格相等），或者存 MediaWiki 节序号 `sectionIndex` 加标题校验；禁止裸的"九年"。
  2. 新增 `scripts/fetch/wikisource-index.ts`：对 books.yaml 中每部书列出全部子页（`list=allpages` / `prop=links`），一次性取最新 revid 并冻结进 books.yaml，同时用 `prop=sections` 生成 `wikisource-locators.generated.yaml`；手工表只放例外。
  3. `ci.yml` 加一步：先恢复缓存（key = `hashFiles('data-src/wikisource-books.yaml','scripts/fetch/**')`），再执行 `npm run data:fetch -- --only wikisource`，然后跑 check。ci-config 测试断言所有工作流都没有设置 `QUOTES_ALLOW_MISSING`。
  4. pages.yml 的缓存 key 同样加上 books.yaml；去掉过宽的 `restore-keys`，或在恢复后按 MANIFEST 的 revid+sha 校验。
- **出处**：https://zh.wikisource.org/w/api.php?action=parse&oldid=7908334&prop=sections （实测）

### a7【中】`TerritoryPiece` 改成联合类型方向对，但缺来源、审核和年内日期字段，记录存放在哪个包也没定
- **位置**：DATA L227–231；`schema/types.ts` L264–280；DATA L80（core 手绘几何必须在 `SourceRef` 写明描摹底图，`tracedFrom: osm` 由门禁拒绝）；DESIGN L356–357。
- **问题**：
  1. 联合类型只有 `regimeId/vf/vt/source/confidence/geomRef`，没有继承 `EntityBase`，因此缺 `sources`（含 `tracedFrom`）、`method`、`aiGenerated`、`review`。手绘 piece 恰恰是最需要来源和审核的对象，现有的 licenses、ai-label、refs 三个门禁都覆盖不到它。
  2. 不满一年的政权在 `Regime` 上有 `startJdn/endJdn`，piece 上没有。张邦昌楚（1127 年三月至四月）的 piece 只能写 `vf=vt=1127`；如果 territory.ts 断言 `vf<vt`，就会自相矛盾。
  3. DESIGN L357 的硬约束"`start ≤ y < end`"对 `start===end` 的 subYear 政权永远不成立，与 L356 的例外没有在同一条规则里统一。
  4. `units-dissolve` piece 的记录本身（regimeId、vf、vt）由 admin 数据派生，必须放在 admin 包；文档只规定了几何放哪儿，没规定记录放哪儿。
- **改法**：
  - 两个分支都加 `sources: SourceRef[]`、`method`、`aiGenerated: true`、`review?`；`hand-drawn` 分支的 `sources[0].tracedFrom` 必填，取值限定为 `naturalearth | hydrosheds | pd-historic-map | dem-hillshade`。
  - 加可选的 `vfJdn/vtJdn`。
  - 硬约束统一改写为"`start ≤ y < max(end, start+1)`"，piece 同理。
  - 记录分包存放：`core/territory-hand.json` 与 `admin/territory-units.json`。
  - 改动走 ADR 0002，并重新生成 schema。

### a8【中】决定 7："在 ubuntu-24.04 CI 上跑 setup-tools"不能代表工具版本一致
- **位置**：TASKS L11、L85、L104；`scripts/setup-tools.sh` L82–86、L108–112（已装就跳过，不比版本）、L224–245（`--check` 只看在不在）。
- **问题**：
  1. `--check` 不比对版本：tippecanoe、pmtiles 不管装的是哪个版本都算通过；apt 装的 gdal/osmium 在 Ubuntu 24.04 与 Debian 13 上版本不同（本机 Debian 13：GDAL 3.10.3、osmium 1.18.0；Ubuntu 24.04 的版本**未核实**）。CI 绿了也不代表 PMTiles 和 dissolve 结果可复现。
  2. 每个 PR 都从源码编译 tippecanoe，要多花几分钟。
  3. 新克隆的仓库不先跑安装就跑 `accept:m0` 会失败（本次已实测）。
- **改法**：
  - `--check` 加版本断言：tippecanoe、pmtiles 必须严格相等；gdal、osmium 只要求大版本一致，并打印出来写进 `data-raw/MANIFEST.json`。
  - CI 把工具安装放到单独的 `tools` job，用 `actions/cache` 缓存 `~/.local/bin`，只在 `scripts/setup-tools.sh` 或 `scripts/build/**` 变更时触发；以后可改用固定的容器镜像。
  - `accept:m0` 的 setup-tools 用例在缺工具时给出明确提示："先运行 bash scripts/setup-tools.sh"。

### a9【中】决定 5：报告不入库没问题，但核对证据不能只放在 7 天的 artifact 里，覆盖率门槛也要写进门禁
- **位置**：TASKS L49、L85、L175、L184；`ci.yml` L51（retention 7 天）；`scripts/validate/review.ts`（M0 无数据时退出 0）。
- **问题**：
  - M3 的验收"覆盖率 100%、fail 0"依赖一个会过期的 artifact。
  - AI 生成内容的核对记录属于合规证据（DESIGN §17 C7、§19.2），7 天后就查不到了。
  - review.ts 目前没有门槛参数，覆盖率不达标也不会失败。
- **改法**：
  - `review/<entityId>.json`（证据本体）**入库**，`reports/` 才是可重新生成的汇总，不入库。
  - `review.ts` 加 `--min-coverage 1 --max-fail 0`（M3 起在 check 中启用），用退出码代替"看报告"。
  - 发布构建（v* 标签）把覆盖率摘要写进 `public/data/core/review-summary.json`，在"关于数据"页展示。
  - pages.yml 对 v* 构建上传的 reports artifact 保留 90 天。

### a10【低】决定 6（接受 @m0 冒烟测试）可以，但发布构建没有 e2e 覆盖
- **位置**：`tests/e2e/smoke.spec.ts`；pages.yml 在部署前不跑任何测试。
- **问题**：冒烟测试只针对预览构建，"发布构建没有 noindex 和横幅、但仍有 AI 标识"这件事没有 e2e 保护；标签可以打在没跑过 CI 的提交上，然后直接部署。
- **改法**：
  - pages.yml 的 build job 在部署前加 `npm run check` 和 `BUILD_KIND=$KIND npm run e2e`。
  - smoke 增加 `@m0 release` 用例：用 `BUILD_KIND=release` 构建后，断言没有 noindex、没有横幅，有 `ai-generated` meta 和 AiNotice。
  - 也可以要求标签所在的提交是 main 的祖先，且该提交 CI 为绿。

### a11【低】文献 null 核对：清单有了，还缺门禁；正史点校本与修订本页码不同
- **位置**：TASKS L72–78（§0.5 入库核对清单）；`data-src/bibliography.yaml`（49 条中 **48 条**含 null，实测）；`scripts/validate/refs.ts`（只检查 id 是否存在）。
- **问题**：
  - 清单只能靠人记得去做。
  - 正史的版次直接决定页码：中华书局点校本"修订本"中，《旧五代史》《新五代史》2015 年 8 月出版，《辽史》2016 年 4 月出版，《金史》约 2019–2020 年出版（具体年月未逐一核实）；《宋史》修订本尚未见出版。原点校本与修订本页码不同，只写"中华书局"无法定位。
- **改法**：
  - `refs.ts` 加规则：被发布实体引用、且 locator 含页码的 bibliography 条目，`edition/publisher/year` 不得为 null，或者必须有 `verified` 字段；否则报错。
  - 正史条目拆成 `xin-wudaishi-1974` / `xin-wudaishi-2015` 两条。
  - quotes 门禁核对的是维基文库文本，locator 里要另存 `textBasis: wikisource@revid`，与印本页码分开。
- **出处**：https://book.douban.com/series/20606 ；http://book.sina.com.cn/news/c/2016-05-16/1145804990.shtml

---

## (b) PR 里的问题（按重要性排序）

### b1【阻断】CI 是红的：Node 22.12.0 下 `npm ci` 报 EBADENGINE
- **位置**：`.nvmrc`（`22.12`）、`package.json` L7、`.npmrc`、`ci.yml` L22–32。
- **改法**：见 a2。`.nvmrc` 改为 22（或 24），engines 改为 `^22.13.0 || ^24.0.0 || >=26.0.0`，同步修改 ci-config 测试和两个工作流里的 Node 断言。

### b2【阻断】PR 基于 fed5940，main 上已有 `static.yml` 和 v3.2 文档
- **问题**：直接合并会把 `static.yml` 一并带上，从此推送 main 就会部署未构建的源码。
- **改法**：先 rebase 到 main@7904871，在同一 PR 中删除 `static.yml`，并按 TASKS L102 让 ci-config 测试扫描所有工作流。另见 a1 的环境保护规则。

### b3【高】许可门禁只检查自报的 `SOURCES.json`，实体级来源和二进制产物都查不到
- **位置**：`scripts/validate/licenses.ts` L295–371（`checkSourcesJson`）、L414–417（`SOURCES.json` 不存在就跳过）、L419–427（只要求有 `LICENSE.md`，不检查内容）、L429–446（逐文件只查 CHGIS 和墙体）；L70–85（`classifyLicense`）。
- **问题**：
  1. 实体 `sources[].license` 不参与矩阵判断：core 的 JSON 里写一个 `cbdb` 来源，只要 SOURCES.json 没列出来，门禁就通过。
  2. 包里有数据但缺 `SOURCES.json` 不会报错。
  3. `.pmtiles` 不检查（数据都在这里面）。
  4. `LICENSE.md` 写的许可是否与 `PACKAGE_LICENSE` 一致，没有检查。
  5. ND 被放行；`tgaz-dump`、`cbdb-sqlite` 走字符串分支（v3.2 第④条已要求改为按前缀）。
  6. `CC BY-SA 2.5 TW` 被归为 4.0；`Academic Use Only (GPL)` 因带空格没有命中 private 规则（只因 UNKNOWN 才被挡住）。
- **改法**：
  - 包内有数据文件时 `SOURCES.json` 必须存在。
  - 扫描包内所有 JSON/GeoJSON 实体的 `sources`，取并集，要求并集 ⊆ SOURCES.json，且并集逐条通过矩阵。
  - 构建脚本为每个 `.pmtiles` 写一个 `<name>.sources.json` 旁注文件，门禁一并检查。
  - 校验 `LICENSE.md` 首行的 SPDX 标识。
  - 许可串先用正则抽取版本号；`nd` 归入 `FORBIDDEN`。
  - 每条规则配负例夹具。

### b4【高】`ci.yml` 不跑 `accept` 项目，里程碑验收在 CI 里不会执行
- **位置**：`ci.yml` L37–44（只跑 `check`，即 unit+gates，和 `e2e`）；`vitest.config.ts`（accept 项目单列）。
- **问题**：M1 起的 `@m1` 验收（basemap 断言等）只在本地跑，PR 的 CI 绿不代表验收通过。
- **改法**：在 ci.yml 加一个 `accept` job，读取 PR 标签或分支名中的里程碑，执行对应的 `npm run accept:mN`。M1 起这个 job 需要 `setup-tools` 和 `data:fetch`/`data:build`（带缓存），否则 basemap 测试没有数据可测。

### b5【中】`tools/mysql2sqlite` 没有被 gitignore，与 `tools/README.md` 的说明不符
- **位置**：`.gitignore`（没有 `tools` 条目）；`tools/README.md`（写着 "intentionally gitignored"）。
- **问题**：跑完 setup-tools 之后，`git add -A` 会把这个脚本提交进去。
- **改法**：`.gitignore` 加 `tools/*` 和 `!tools/README.md`。

### b6【中】`pages.yml` 的部署前置条件不够
- **位置**：`pages.yml` L13–16（顶层权限，v3.2 第⑥条已指出）、L56–62（缓存 key 与 restore-keys，见 a6）、L64–80（部署前不跑 check 和 e2e，见 a10）、L102（`deploy-pages@v4`，而 main 上的 static.yml 用的是 v5。不算错误，只需统一）。
- **改法**：见 a6、a10，并采用 v3.2 第⑥条。

### b7【低】`@types/node` 26.6.5 与运行时 Node 22 不匹配
- **位置**：`package.json` 的 devDependencies。
- **问题**：typecheck 会放行只有 Node 23 及以上才有的 API，到 22 上运行时才报错。
- **改法**：改为 `@types/node@22.x`（若选 Node 24，则用 `@types/node@24.x`），与 `.nvmrc` 的大版本一致；ci-config 测试加上这条断言。

### b8【低】`reports/review-coverage.json` 已入库
- **位置**：`git ls-files reports`。
- **改法**：按 v3.2 第②条处理：`git rm --cached`，`.gitignore` 加 `reports/*` 和 `!reports/.gitkeep`。注意 `tests/gates/review.test.ts` L38 写的是临时目录，不受影响。

### b9【低】`TerritoryPiece` 联合类型缺字段
- 见 a7，PR 中的 `schema/types.ts` L264–280 需要同步修改并生成 ADR。

---

## (c) GAP_REVIEW_2 严重项落实情况，以及开始 M1 前还缺什么

### c0 GAP_REVIEW_2 严重项落实表

| 项 | 文档 | PR 实现 | 结论 |
|---|---|---|---|
| 底图单一国界源 + 岛屿自建 | DATA L89–104 已改：ADM2 为唯一国界源，NE 只作邻国面，岛屿写进 `islands.yaml` | M1 范围，未实现 | ◐ 断言是同义反复，见 c1 |
| 2012 / 2024 基点坐标 | DATA §1.3 引用的钓鱼岛 1、赤尾屿、黄岩岛 1 坐标与外交部原文一致（本次核实） | — | ✅ |
| CHGIS 派生结果不得发布 | DATA L43 ③′、L210 | `checkChgisEvidence` 已实现，有负例 | ◐ 只按 id 字符串识别，无法发现洗过一道的派生（属于流程问题，靠 c4 处理） |
| 政权表漏收 | DATA L238–265 已补齐（殷、晋、北辽、奚、兴辽、大渤海、东辽、西汉金山国、吴朝、十二使君、王则等） | M1 | ◐ 多数标为 ◐，原典卷页待补 |
| 不满一年的政权 | DATA L215–216、DESIGN L356 | `Regime.startJdn/endJdn/subYear` 已实现 | ◐ piece 未覆盖，L357 硬约束措辞冲突（a7） |
| 年号缺口 | DATA L273–275 写了 overrides，CBDB 只作比对 | M1 | ✅ 文档层面已落实 |
| Vite 脚手架 | TASKS L82 | 手工搭建，没有使用 `--overwrite` | ✅ |
| Node 版本 | DESIGN L638、TASKS L11 | 写的是 `>=22.12` | ❌ 下限错误，CI 红（a2、b1） |
| check 跑 gates | TASKS | `test` = unit+gates，已实测 54 个用例 | ✅ |
| Pages 只从标签部署 | TASKS L85 | `pages.yml` ✅ | ❌ main 上有 static.yml 并已上线（a1） |
| 断续线验收 | DATA L97、TASKS L114/L124（M1 只要求存在且 `reviewed:false`，release 构建失败） | M1 | ✅ NE 的 9 段已在本地数据中实测存在（121.1–121.8E/20.9–21.7N 等） |
| DATA L43 许可规则 | 已改为"只按矩阵判断" | 有 admin 的 tgaz+cbdb 正例 | ◐ 措辞仍窄（a4） |

### c1【高】岛屿断言是同义反复
- **位置**：DATA L102、TASKS L124。
- **问题**：测试坐标"从 `islands.yaml` 读取"，判断标准是"距同名岛屿要素 ≤ 1 km"；而岛屿要素本身就是用同一份 yaml 生成的，所以永远通过，坐标录错也查不出来。
- **改法**：
  - 新增 `data-src/basemap/baselines.yaml`，按声明原文逐点录入：2012 年钓鱼岛 12 点 + 赤尾屿 5 点，2024 年黄岩岛 15 点，1996 年西沙 28 点（待录）。每条附外交部 URL 和原文 sha256。
  - 门禁检查两件事：islands.yaml 的每个岛面都包含其全部基点（容差 50 m）；基点数与声明一致。
  - 测试不再"自己和自己比"。
- **出处**：https://www.fmprc.gov.cn/wjb_673085/zzjg_673183/bjhysws_674671/bhsmgb/201209/t20120910_320427.shtml ；https://www.mfa.gov.cn/ziliao_674904/1179_674909/202411/t20241110_11524120.shtml

### c2【高】永兴岛、曾母暗沙、南沙岛礁的坐标来源仍是"未核实"
- **位置**：DATA L96（行内注"具体文件与坐标未核实"）、TASKS L114（`confidence: medium`）。
- **问题**：M1 的验收点就包含它们。
- **改法**：M1 开工前由所有者或人工指定官方出处（民政部、自然资源部公布的南海岛礁标准地名及坐标；**具体文件本次未核实**），否则 M1 验收中这些点只断言"存在"，不断言位置。

### c3【高】M1 的数据流水线在 CI 中没有位置
- **问题**：`data:fetch` 和 `data:build` 只在标签部署时运行。M1 的 basemap、territory、regimes 门禁需要构建产物，PR 阶段没有。
- **改法**：ci.yml 加一个 `data` job：安装工具（带缓存），用缓存执行 `data:fetch`（geoBoundaries ADM2、NE 5.1.1、DDBC、TGAZ dump 锁定 sha256），再执行 `data:build` 和 `accept:m1`；产物作为 artifact 传给 e2e。见 b4。

### c4【中】CHGIS"只做事后比对"缺少流程隔离
- **问题**：门禁只能识别 id 里带 `chgis` 的来源。
- **改法**：
  - `data-private/` 只在单独的 `qa` job 中挂载，`data:build` 的进程环境里不提供它的路径（构建脚本 import 图中不得出现 `data-private`）。
  - `reports/chgis-compare.html` 生成的复核清单只能导出 unit id，不能导出几何或年份值。

### c5【中】出处版本
- **问题**：MVP 正史条目在 bibliography 里没有区分点校本与修订本（a11）。
- **改法**：M1 的政权表要补卷页，开工前先定"统一用哪个本子"（建议优先修订本：两五代史、辽史、金史；宋史用原点校本），并写进 STYLE_GUIDE。

### c6【中】许可与包结构定稿
- **改法**：关闭 DDBC L11，eras 改为 4.0（a3）；加 GPIH、Copernicus 两行（a4）；把 L231 的跨包写入改为运行时处理（a5）；licenses.ts 改为实体级检查（b3）。M1 会首次往 core 和admin 写数据，这几项要先定。

### c7【低】所有者操作项
1. 删除 static.yml。
2. 给 `github-pages` 环境加标签限制。
3. 打 `preview-*` 标签，验证 curl 返回 200。
4. 在 Settings 中确认 Pages Source 为 GitHub Actions（API 已显示 `build_type: workflow`）。

---

## 需要用户拍板的问题
1. `.nvmrc` 写 `22`（2027-04 EOL）还是 `24`（2028-04 EOL）？engines 是否按 a2 改为 `^22.13.0 || ^24.0.0 || >=26.0.0`？
2. eras 包是否改为 CC BY-SA 4.0（a3）？
3. `review/*.json` 核对证据是否入库（a9）？
4. 正史统一采用修订本还是原点校本（c5）？
5. 南海岛礁标准坐标以哪份官方文件为准（c2）？
