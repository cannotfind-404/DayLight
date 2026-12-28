# Daylight v0.2 开发计划（PLAN.md）

> **版本：** v0.2
> **状态：** ✅ **v0.2 全部阶段已完成**（A/B/C/D1–D3/E1–E4 已验收；F1 自动化 + 人工全量回归 PASS；F2 文档收尾完成；阶段 G 已关闭——定案「系统 / 驱动层偶发故障，重启后恢复」，非产品缺陷，未改代码）
> **依据文档：** `AGENTS.md` / `docs/LIFE.md` / `docs/PRD_v0.2.md` / `docs/TECH_DESIGN_v0.2.md` / `docs/UI_DESIGN_v0.2.md` / `docs/DATA_MODEL.md`
> **核心目标：** 在 v0.1 基础上实现 DateNote（日期笔记）与全量数据导入/导出。

---

## 进度日志

> 每完成一个任务/阶段，在此追加一条记录：完成内容、验证结果与遗留问题。最新记录在最上方。

### 2026-12-28 v0.2 发布后修复 · 日记编辑框高度过小，不便编辑

- **性质**：v0.2 已交付功能的实现缺陷（纯前端 CSS 布局问题），**不涉及业务规则、接口契约与数据模型**，故不改 PRD / TECH_DESIGN / DATA_MODEL。
- **现象**：右侧日记面板进入编辑态后，正文输入框仅约两行高（≈50px），下方大片留白无法用于书写；长日记只能在极小的可视区内滚动，实际不可编辑。
- **根因**：`apps/web/src/components/journal/JournalEditor.vue` 高度链断裂——`.editor` 只声明 `min-height: 100%`（`height` 仍为 `auto`），导致子元素 `.edit` / `.view` 的 `min-height: 100%` 无法按百分比解析（对 auto 高度包含块按 auto 处理）；`.textarea` 的 `flex: 1`（basis 0）在由内容撑开的父容器中退化为 `min-content`，最终只剩 textarea 固有高度（默认 2 行）。
- **修复方案**：`.edit` / `.view` 由 `min-height: 100%` 改为 `flex: 1`（使 `.editor` 的 `min-height: 100%` 成为确定高度，剩余空间由 flex 分配给输入框）；`.textarea` 补 `min-height` 兜底，保证窗口较矮或附件较多时仍有可编辑高度。仅改样式，不动交互、保存逻辑与组件结构。
- **改动文件**：`apps/web/src/components/journal/JournalEditor.vue`（仅 `<style scoped>` 内 3 处：`.view`、`.edit`、`.textarea`）。
- **验证**：`npm run type-check` → exit 0；`npm test` → 25 文件 / 273 用例全部通过；`npm run build` → exit 0（web 生产构建成功）。**人工目视待确认**：编辑态输入框应随面板高度撑满，且窗口较矮或附件较多时不低于 240px。
- **备注**：本记录同时写入当前版 `docs/PLAN_v0.2.md` 与归档副本 `docs/history/v0.2/PLAN_v0.2.md`，两者内容保持一致；归档副本因此含有一条 v0.2 发布后修复记录（按用户明确要求追加，属「归档不删不改」原则的例外）。

### 2026-12-25 阶段 F 完成 · v0.2 全量回归通过，文档收尾完成

- **人工验收（用户执行）**：真机逐项验证完毕，**无问题项**。覆盖 DateNote 六项（≤30 字输入、日历格下方展示、同 tab 同保存按钮、双层长度限制、与日记独立、重启持久化）、导入导出前端五项（数据管理卡片、二次确认与覆盖语义、自动备份说明、导出进度遮罩不可关闭、导入中弹窗唯一可交互）、端到端交替交接。
- **验收勾选**：
  - `PRD_v0.2 §7`：DateNote 6 项 + 导入导出 11 项，**共 17 项全部勾选**，并附「验收记录（2026-12-25）」说明自动化与人工两侧证据。
  - `TEST_v0.2.md §12`：16 项「必须通过」**全部标记 ✅**，章首补「执行结果（2026-12-25）」。
  - `PLAN_v0.2` F1 / F2 验收标准全部打勾。
- **文档收尾（F2）**：
  - `README.md` 版本状态由「v0.2（开发中）」改为「v0.2 已交付」。
  - `DATA_MODEL.md` 在上一轮已按代码事实更新（§7 已实现、§8 差异清单、附录 A 端点、架构图 Vue 3）。
  - `PLAN_v0.2` 状态行改为「✅ v0.2 全部阶段已完成」。
- **遗留问题**：无。阶段 G 的触控板现象已定性为环境层故障并关闭，未产生任何代码改动。
- **v0.2 交付清单**：DateNote（数据层 + 后端 API + 前端展示与编辑）+ 全量数据导入导出（后端 snapshot/backup/recover 原语 + 前端数据管理卡片与进度遮罩互斥）+ 触控板手势补验。测试 273 用例全绿，构建通过。

### 2026-12-25 阶段 F1 · 自动化回归全绿（人工 UI 验收进行中）

- **执行内容（自动化侧）**：
  - `npm run type-check`（contracts → server → web 全链路）→ **exit 0**。
  - `npm test`（vitest 全仓）→ **25 个测试文件 / 273 个用例全部通过**，耗时 39.19s。
    - 覆盖 R01–R05 双设备交替交接、I04 回收站随附件导入、C07 大数据量（1000 篇日记 / 1000 张图片，导入 21227ms）、C08 近上限单图不截断、C09 重启后数据/图片/回收站/标记完整、C10 导入失败后旧数据仍可用、N11 日期笔记导出导入。
    - 另有 `import.service` / `export.routes` / `recover` / `import-marker` / `snapshot` / `local-file-storage` / `date-note` / `date-marker` / `journal` / `request-gate` / web 侧 `calendar` / `geometry` / `dates` / `markers` 等单测全绿。
  - `npm run build`（contracts → server → web 生产构建）→ **exit 0**，web 产物 `index.js 247.87 kB / gzip 85.75 kB`，`index.css 22.93 kB / gzip 4.66 kB`。
  - 运行时冒烟（复用用户已启动的 dev server，未另起进程）：
    - `GET /api/v1/health` → `200 {"status":"ok"}`
    - `GET /api/v1/journals/dates` → `200`（返回日期列表）
    - `GET /api/v1/date-notes` → `200`（返回笔记记录）
    - `GET /api/v1/export`（HEAD）→ `200`、`content-type: application/zip`、`content-disposition: attachment; filename="daylight-export-20261225-161225.zip"`、`content-length: 63872296`（约 60.91 MB），**导出链路端到端可用**。
- **F2 文档同步（已完成的客观项）**：`DATA_MODEL.md`
  - §7 状态由「📋 未实现」改为「✅ 已实现（v0.2 D2/D3）」，补齐后端模块与底层原语路径、`manifest` 字段与 `EXPORT_FORMAT_VERSION = 1` 约定。
  - §7.1 / §7.3 标题由「计划」改为「已实现」。
  - §8 差异清单第 1、2 行更新：DateNote 与导入导出均标为 v0.2 已实现。
  - 附录 A 补 `GET /api/v1/export`、`POST /api/v1/import` 两个端点。
  - 顺带修正 §1 架构图中「前端 React」→「Vue 3 + TypeScript」（与代码事实不符的旧表述）。
- **遗留（待人工验收）**：`TEST_v0.2.md` 第 12 章「必须通过」中的 **UI 行为项**仍需真机人工验证：DateNote 六项（输入 / 日历格展示 / 同 tab 同保存按钮 / maxlength=30 / 与日记独立 / 重启保留）、导入导出前端项（覆盖语义、二次确认、进度遮罩互斥、导入中弹窗不可关闭）、T01 双设备交替端到端。自动化测试覆盖的是服务端语义，不能替代前端 UI 验收。
- **状态**：F1 自动化部分完成；F1 的人工部分与 `PRD §7` 勾选待用户验证结果回填。

### 2026-12-25 第三轮 · 重启后恢复，定案「系统 / 驱动层偶发故障」（阶段 G 关闭，零代码改动）

- **结论**：**非产品缺陷**。重启电脑后触控板双指滑动 / 捏合全部恢复正常、探针能正常记录数据，应用侧代码无需任何改动。前两轮「0 条 wheel」的成因是**系统 / 驱动层在故障期间未向浏览器派发触控板合成的 `wheel`**，而非日历画布的处理器逻辑问题。
- **证据链闭合**：
  - 第二轮数据已证明应用侧通路完好：`Ctrl + 滚轮` 缩放（`0.25 × 1.1^4 = 0.36603` 与快照 `scale 0.366` 精确吻合）与普通滚轮平移（`panY -75361.4 → -71369.2`）都真实生效。
  - 第三轮重启后同一设备、同一浏览器、同一代码下触控板即恢复 → 变量只有「重启」一项，属**环境状态**变化。
- **关于「关闭显示器独显模式」的关联性（未证实，仅记录）**：用户在故障前后做过「关闭显示器独显模式」的显卡切换。该操作会触发显示驱动重载，理论上可能影响 Chrome 的合成器 / 输入事件路由，进而表现为「鼠标滚轮正常、触控板合成 wheel 全部丢失」。但**重启同时重置了触控板驱动与 Chrome 进程状态，两个变量无法分离**，故本记录只登记为「疑似相关、未证实」，不写入任何产品侧结论，也不作为后续排查依据。
- **G1 环境对照未执行即关闭**：原计划的 `G1-1`（应用外对照页）/ `G1-2`（跨浏览器）/ `G1-3`（系统设置核查）在重启后已失去排查对象（现象消失），按「不复现即无法对照」原则终止，不补做。对照页 `apps/web/public/wheel-test.html` 随之删除。
- **G2 处置**：走**路径甲的最小形态**——不新增任何降级 UI、不改代码；仅在 `TEST_v0.2.md` 第 11 章补一条「故障排查提示」，说明「若触控板完全无响应而鼠标滚轮正常，应先排查系统触摸板设置与驱动状态（重启常可恢复），再怀疑应用」。理由：该现象无稳定复现路径，无证据支撑「需要按钮式缩放」这类功能改动。
- **探针清理（已完成）**：
  - 删除 `apps/web/src/components/calendar/wheel-probe.ts`。
  - 删除 `apps/web/public/wheel-test.html`。
  - 回退 `CalendarCanvas.vue` 三处改动（`wheel-probe` 导入、`onMounted` 内的 `installWheelProbe`、`onBeforeUnmount` 内的 `uninstallWheelProbe`）。
  - 全仓检索 `wheel-probe` / `installWheelProbe` / `wheel-test` **无残留引用**；`npm run type-check -w @daylight/web` **exit 0**。
- **验收登记**：`PRD_v0.2 §7` 4 项、`UI_DESIGN §12.3` 5 项、`TEST 第 11 章` P01–P05 均已勾选为通过，验收依据为「重启后真机触控板实测（Win10 家庭版 + Chrome 159），双指平移 / 捏合 / 斜向 / 侧栏边界均正常，鼠标与触摸屏无回归」。
- **阶段 G 状态**：**已关闭**。剩余工作回到阶段 F 全量回归。

### 2026-12-25 第二轮实测 · 定案「类别 0：触控板不派发 wheel」（G0 关闭）

- **结论**：`类别 0` 成立，成因锁定为**第 2 条「触控板未派发 `wheel`」**；第 1 条「测量环境问题」与第 3 条「指针不在页面内」均已被数据排除。
- **决定性证据（`复制JSON` 原始数据）**：
  - `page.hasFocus = true`、`visibility = visible`、`wheelTotal = 167` → 页面有焦点、可见，`window` 捕获期能正常收到 `wheel`，**排除测量环境问题**。
  - `stages.A.inViewport = 161 / events = 161` → 手势发生时指针**确在画布内**，**排除「指针不在页面」**。
  - 全部 167 条事件 `deltaMode` 均为 `0`、`dxMaxAbs = 0`（`dx` 恒为 0）、`dyMinAbs = dyMaxAbs = 100`（`dy` 恒为 ±100）→ 全部是**鼠标滚轮整档**（Chrome 每档 100px）。触控板精密滚动在 Windows + Chrome 下必然产生非整数或 `100/3` 倍数的 delta，斜向滑动必然有 `deltaX ≠ 0`；167 条里一条都没有 → **触控板一条 `wheel` 都没派发**。
  - `gestures = []`、`touches = []`、`visualViewportScales = [1]` → 无 `gesture*` 事件、无 `touchstart`、无整页缩放，三条兜底通路全部静默。
- **自检链路反向印证（证明应用侧 `wheel` 处理是好的）**：
  - `stages.A.ctrl = 140`，且快照 `scale 0.387 → 0.366`。`0.25 × 1.1^4 = 0.36603` 精确吻合 → 140 条 Ctrl+滚轮把缩放先打到 `MIN_SCALE = 0.25`，再放大 4 档回到 `0.366`，**`Ctrl + 滚轮` 缩放链路真实生效**。
  - 其余 21 条无 `ctrl`，快照 `panY -75361.4 → -71369.2` → **普通滚轮平移真实生效**。
  - 与用户原描述「Ctrl+滚轮可缩放、Ctrl+左键可滑动」完全一致，说明画布交互本身没有坏。
- **数据瑕疵（不影响定案）**：本轮只按下了 1 次 `A`（快照仅 1 条），`E`/`F` 自检与手势混在同一阶段内（140 ctrl + 21 非 ctrl 全记在 `A`）；`pointer.last = (813, 82) inVp=false` 是点「复制JSON」时指针停在浮层上所致。判别依据是 **delta 形态**（整档 ±100、`dx` 恒 0），与阶段标记无关，故无需重测。
- **工程含义（关键）**：事件**从未到达页面**，因此修复不可能落在「`deltaMode` 归一化 / 小数 delta 累积 / `deltaY=0` 兜底 / `clampPanX` 取整」这些应用侧处理器上——它们处理的是「已到达的事件」。前端无法凭空生成一个操作系统没有派发的 `wheel`。
- **下一步（G1 重定范围）**：先用**应用外的最小页面**做环境对照，把「系统 / 驱动不派发」与「Chrome 对该设备不派发」分开；再据此决定是「前端兜底」还是「登记环境前提 + 提供替代交互」。
- **文档同步**：`G0` 关闭；`G1` 由「事件兜底与 delta 归一化」改写为「环境对照 → 定性 → 分路径处置」；`PRD §7` / `UI_DESIGN §12.3` / `TEST 第 11 章` 的待验项**保持不动**（行为级描述不依赖机制），待定性后再决定是否补「环境前提」。

### 2026-12-25 首轮实测 · wheel 事件 0 条，暂无法归入三类机制（新增「类别 0」待确认）

- **环境**：Windows 10 家庭版 + Chrome `159.0.8154.113`。
- **实测数据**（探针 `复制JSON` 原样）：`stages = {}`（**四个阶段 wheel 事件全部为 0**）、`gestures = []`、`touches = []`、`visualViewportScales = []`；8 条快照的 `before` / `after` 完全相同（`panX=0 panY=-54076.4 scale=0.277`），即测试期间画布状态零变化。
- **判读**：`stages = {}` 是**决定性事实** —— 探针在 `window` 捕获期监听 `wheel`，页面内任何来源（鼠标滚轮、触控板）的 `wheel` 都必然被记录。事件数为 0，说明手势**根本没有产生 `wheel` 事件送达页面**，因此既不属于「机制 A（`ctrl+wheel` 合成缺失 / `deltaY=0` 误判缩小）」、也不属于「机制 B（delta 单位与精度未归一化）」，更不属于「机制 C（`clampPanX` 取整与强制居中吃掉位移）」——后三者都要求「事件已到达」。
- **新增类别 0：事件未到达页面**。成因候选（尚未区分，需自检）：
  1. **测量环境问题**：DevTools 独立窗口获得焦点 / 指针停在 DevTools 面板上 → `wheel` 全部派发给 DevTools，页面一条都收不到。此环境下 `scale = 0.277` 反推 `fitScale` 对应视口宽约 `297px`（`0.277 × (1008 + 2×32)`），提示 DevTools 很可能**停靠**并挤占了视口宽度，指针极易落在 DevTools 侧。
  2. **触控板未派发 wheel**：Win10 下非 Precision Touchpad、或触控板驱动把双指滑动映射为其它行为（如系统级滚动 / 浏览器前进后退），Chrome 侧收不到 `wheel`。
  3. **指针不在页面内**：触控板滑动不移光标，若测前光标停在页面外（桌面 / 其它窗口），手势全部落到别处。
- **附带异常（已澄清）**：首轮 `panY = -54076.4`、`scale = 0.277` 曾疑为异常。复核几何常量后确认**属正常状态**：`YEAR_STRIDE = 1474 + 72 = 1546`，`yearTop(2026) = 126 × 1546 = 194796`，`(-panY)/scale ≈ 195000` 正是「2026 年块居中」应有值；`scale` 差异来自两轮 DevTools 停靠导致视口宽度不同（`fitScale` 随之变化）。该条不再作为待查项。
- **探针升级（同一临时文件，仍属待删范围）**：新增自检阶段 `E 鼠标Ctrl滚轮(自检)` / `F 鼠标普通滚轮(自检)`，并新增 `mousemove` 捕获，输出「指针：画布内 / 页面内·画布外 / 页面外」「页面焦点有无」「可见性」「每阶段指针移动次数」。目的：用「鼠标滚轮是否也被记录」把「测量环境问题」与「触控板不派发 wheel」两类彻底分开。
- **判读规则（写死，避免二次返工）**：
  - E / F 任一为 0 → **测量环境问题**，先排除焦点与指针位置，本轮数据作废重测。
  - E / F 均有事件、A–D 全为 0 → **类别 0 成立**，成因锁定为「触控板不派发 wheel」或「指针不在页面」，需再结合 `指针移动次数` 与位置判断。
  - A–D 有事件 → 再按 `ctrl 数` / `deltaMode` / `|dy|` 最小值 / 快照是否变化，落入机制 A / B / C。
- **验证**：`npm run type-check -w @daylight/web` exit 0。
- **下一步**：用户重跑（先 E、F 自检，再 A–D），拿到新 JSON 后定案并把 `阶段 G1` 具体化。

### 2026-12-25 临时探针落地 · 用于实测日历手势现象分类（**测试后必须删除**）

- **目的**：替代手工 Console 粘贴脚本（Console 过滤级别、`mark()` 漏打标记、`console.table` 不可复制等都会让结果落空），改为随页面自动挂载、页面内可视化、可一键复制 JSON 的探针，确保实测数据可靠。
- **临时文件（仅 DEV 生效，随组件挂载 / 卸载自动装配）**：
  - 新增 `apps/web/src/components/calendar/wheel-probe.ts`（导出 `installWheelProbe` / `uninstallWheelProbe`）。
  - `CalendarCanvas.vue` 两处改动：顶部 `import { installWheelProbe, uninstallWheelProbe } from './wheel-probe'`；`onMounted` 末尾 `if (import.meta.env.DEV && viewportEl.value) installWheelProbe(viewportEl.value)`；`onBeforeUnmount` 内 `if (import.meta.env.DEV) uninstallWheelProbe()`。生产构建经 `import.meta.env.DEV` 死代码消除，探针不进产物。
- **探针能力**：`window` 捕获期监听 `wheel`（记录 `ctrlKey` / `deltaMode` / `deltaX` / `deltaY` / `target` / 是否落在 `.cal-viewport` 内）+ 冒泡期回填 `defaultPrevented`；监听 `gesturestart/change/end`、`touchstart`、`visualViewport` 缩放；每个阶段在手势静默 700ms 后记录画布 `panX/panY/scale` 快照（用于判断「事件到了但画布没动」）。页面右上角浮层提供 `A/B/C/D` 阶段按钮、实时统计、`复制JSON`、`清空`、`隐藏`。
- **验证**：`npm run type-check -w @daylight/web` exit 0；`wheel-probe.ts` 无诊断；web dev server 返回 200，HMR 已生效。
- **待办（用户执行）**：真机触控板按 A（上下滑）→ B（左右滑）→ C（捏合）→ D（指针移侧栏再捏合）走一遍，`复制JSON` 后回贴。
- **清理要求**：实测结论落回本文档「阶段 G1 具体化」后，**删除 `wheel-probe.ts` 并回退 `CalendarCanvas.vue` 的两处改动**，不得随版本交付。

### 2026-12-25 排查 + 文档补充 · 日历触控板手势失效（未修改代码）

- **现象**：鼠标 `Ctrl + 滚轮` 可缩放、拖动可平移；触控板双指滑动与双指捏合均无响应。
- **文档溯源**：`UI_DESIGN_v0.1 §8.3` 明确要求「触控板双指滑动平移画布：上下滑动纵向平移，左右滑动横向平移」，`UI_DESIGN_v0.2 §9.3` 原样继承；但 `PRD_v0.1 §3.1.4` 只登记「触控设备双指捏合缩放」，`PRD_v0.1 §7` 验收清单亦无触控板项 → 阶段 J 按「PRD §7 / UI_DESIGN §11 / TECH_DESIGN §19」三份清单逐项核对时该条从未被比对，既未判为缺口、也未补实现与复测。**结论：属 v0.1 起的既有缺口，非本轮回归**（本轮改动只落在设置页、导入导出与文档，未触碰日历画布通路）。
- **代码定位**（`CalendarCanvas.vue` / `stores/calendar.ts` / `calendar/geometry.ts`）：
  1. 画布只有两条输入通路 —— `wheel`（鼠标 / 触控板）与 `touch`（触摸屏）；全仓检索 `gesture*`、`deltaMode` 零命中，触控板手势没有任何兜底。
  2. 捏合缩放依赖浏览器把捏合合成为 `ctrl+wheel`；Safari / 部分 Windows 精密触控板驱动走 `gesture*` 或直接不派发 wheel 时，无 handler 响应，且 `touch-action: none` 让浏览器原生滚动兜底也失效。
  3. 缩放因子只看 `deltaY` 符号（`deltaY < 0 ? 1.1 : 1/1.1`）；捏合事件 delta 常为 0 或极小值，`deltaY === 0` 被判为缩小，一路缩到 `MIN_SCALE` 后彻底无响应。
  4. 平移直接把 `deltaX/deltaY` 当像素用，无 `deltaMode` 归一化、无亚像素累积；触控板小数 delta 叠加 `clampPanX` 的 `Math.round` 后视觉位移趋近于 0。
  5. fit 模式下 `contentWidth <= viewportW` 时 `clampPanX` 每帧把 `panX` 重置为居中值 → 横向平移被设计性归零。
  6. `wheel` 只绑在 `.cal-viewport` 上：指针停在侧栏 / 日记区时手势完全不生效（鼠标操作时指针必然在画布上，触控板操作时未必）。
- **文档补充（本轮仅文档，未动代码）**：
  - `PRD_v0.2.md`：§3.1.4 拆出「触摸屏手势补充」与「触控板手势补充」，交互要求新增触控板平移 / 捏合条目；§7 新增「v0.1 遗留缺口补验」小节（4 条待验项 + 冲突说明）。
  - `UI_DESIGN_v0.2.md`：§9.3 细化触控板约束（斜向两轴、可见位移、生效范围）；§12.1「日历缩放和平移符合 PRD」加缺口注记；新增 §12.3「v0.1 遗留缺口补验（触控板手势）」。
  - `TEST_v0.2.md`：新增第 11 章「日历触控板交互测试」P01–P05（原「验收标准」顺延为第 12 章），「必须通过」补一条。
- **遗留问题**：修复方案未定，待用户确认后进入阶段 G；P01–P05 必须真机触控板人工验收。
- **下一步**：阶段 G1（事件兜底与 delta 归一化）→ G2（真机验收并勾选 `PRD §7` / `UI_DESIGN §12.3`）。

### 2026-12-25 E2/E3/E4 · 验收通过（含 pickFile 守卫与大数据量验证）

- **验收结论**：用户按 `TEST_v0.2.md` U01–U06 走完全流程，确认导出进度弹窗、导入遮罩、互斥与结束撤销均正常，E2/E3/E4 正式关闭。
- **本轮代码改动（1 处）**：`SettingsView.vue` 的 `pickFile` 增加 `importing` 守卫，并在虚线文件选择区绑定 `disabled` 类（`cursor: default` + `opacity: 0.6` + 取消 hover 背景）。修的是「导入进行中仍可点开文件选择」——不影响在途导入（`confirmImport` 已在开始时捕获 `pickedFile`），但会让**失败重试**静默换成另一个包，用户看不到这次切换。
- **大数据量验证**（用户确认现有数据可被覆盖）：
  - 造数：经真实 HTTP API（`POST /journals` + `POST /attachments` multipart）写入 **1000 篇日记 + 1000 张 800×600 JPEG**（平均 65KB），零失败；最终数据目录为 **1002 个附件 / 64.75 MB**、数据库 **0.86 MB**。
  - 实测（本机，含真实打包/解压/换库）：**导出 60.91 MB / 26.3s**；**导入 44.2s**（`attachmentCount: 1002`）。大数据量下遮罩可见时长充足，U01/U02/U05 的「遮罩期间不可操作」不再是一闪而过。
  - 导入产物清理正常：`data/imports` 与 `data/exports` 均为空；备份 `data/backups/20261225-131854` 为 65.61 MB。
- **验证**：`npm run type-check`（contracts + server + web）exit 0；全量 `npm run test` **25 文件 / 273 例通过**，无回归；`npm run build` 成功。
- **遗留问题**：
  - 每次导入会生成一份**全量备份**，大数据量下每份约 65 MB，反复导入会线性累积（v0.2 无自动清理，属已知范围）。
  - 前端仍无自动化测试（未引入 E2E / `Vue Test Utils`），U01–U06 为人工验收项。
- **下一步**：阶段 F（全量回归与文档收尾）。

### 2026-12-25 E4 · 代码完成待验收（导出/导入进行中的全局互斥）

- **内容**：
  - **`BaseDialog` 增加 `persistent` 能力**：`close` / `onMaskClick` / `onKeydown` 三处入口在 `persistent` 为真时直接返回，Esc 与点遮罩均不关闭；无 `footer` 插槽时不渲染底部按钮区，并用 `.no-actions` 去掉底部外边距（导出进度弹窗无需按钮，避免多出一段空白）。
  - **导出进度弹窗**：`SettingsView.vue` 新增 `<BaseDialog :open="exporting" title="正在导出数据包" persistent>`，正文为纯 CSS 旋转指示器（14px 圆环 + `border-top-color` 高亮，未引入新图标名，规避 `Loader2`/`LoaderCircle` 命名差异）+ 进行中文案；卡片两个按钮恢复静态文案，仅保留 `:disabled="exporting"`。
  - **遮罩撤销**：`onExport` 的 `finally` 中置 `exporting = false`，成功与失败（含 5xx / 网络异常）都撤销遮罩，不存在遮罩卡死路径。
  - **导入侧不改动**：弹窗本就全屏遮罩，`closeImport` 在 `importing` 期间拦截关闭；**不给导入加 `persistent`**——否则正常打开时也无法关闭，故由 `importing` 守卫承担。
- **关键决策**：导出与导入共用同一套弹窗遮罩（不另建遮罩组件），视觉语言统一；导出**不提供取消入口**（只读快操作，中途取消只会留下不确定的下载状态，且需给 `requestRaw` 透传 `AbortController`，改动会外溢到 `client.ts` / `system.ts`）。
- **验证**：`npm run type-check`（contracts + server + web）exit 0；`npm run build` 成功（vite 1915 modules，12.42s）；全量 `npm run test` **25 文件 / 273 例通过**，无回归。
- **遗留问题**：E2/E3/E4 的视觉与交互需人工核对；`TEST_v0.2.md` U01–U06 为人工验收项，未做浏览器自动化。
- **下一步**：人工验收 E2/E3/E4 并勾选验收项，随后进入阶段 F（全量回归与文档收尾）。

### 2026-12-25 文档补充 · E4 定义（导出/导入进行中的全局互斥）

- **背景**：用户验收 E2/E3 后提出——导出与导入进行中，前端应禁止任何其他操作（导出可弹遮罩等待完成，导入同理）。核查发现该约束在 PRD / UI_DESIGN / PLAN / TEST 中均未定义，属文档缺口，本轮仅补文档、不改代码。
- **文档变更**：
  - `PRD_v0.2.md`：新增 §3.4.7「前端交互约束」（全局禁止操作、导出无取消且结束必撤销遮罩、导入弹窗为唯一可交互区域、导出与导入互斥）；§7 验收标准补两条。
  - `UI_DESIGN_v0.2.md`：§8.3 导出补充进度弹窗（persistent、无操作按钮、旋转指示器、结束含失败必撤销）；§8.4 导入补充进行中互斥规则；补「导出与导入的互斥」说明（共用同一套弹窗遮罩）；§12.2 验收清单补两条。
  - `PLAN_v0.2.md`：阶段 E 新增 E4 步骤与验收标准；E2/E3 验收标准指向 E4 的互斥要求。
  - `TEST_v0.2.md`：新增第 10 章「前端交互测试（导出 / 导入进行中的互斥）」，用例 U01–U06 为人工验收项；原「验收标准」章顺延为第 11 章并补充两条必须通过项。
- **关键决策**：导出不提供取消入口（只读快操作，中途取消只会留下不确定的下载状态）；导出进度弹窗复用 `BaseDialog` 的遮罩与新增 `persistent` 能力，与导入共用同一套视觉，不另建遮罩组件。
- **验证**：本轮为文档改动，无代码变更，未跑测试；实现落盘后需按 `TEST_v0.2.md` U01–U06 人工验收。
- **下一步**：实现 E4（若代码尚未落地），随后人工验收 E2/E3/E4 并勾选验收项。

### 2026-12-25 E1–E3 · 代码完成待验收（导入导出前端）

- **内容**：
  - **E1（api client）**：`packages/contracts` 新增 `data-transfer.ts`（`ImportResultSchema` / `ImportResult`），服务端 `ImportService` 改为复用该类型；`api/client.ts` 抽出 `toApiError` 并新增 `requestRaw`（返回未解包 Response，非 2xx 仍抛 `ApiError`）；`api/system.ts` 新增 `downloadExport()`（返回 blob + 从 `Content-Disposition` 解析的文件名，优先 RFC 5987 `filename*`）与 `uploadImport(file)`（multipart 字段 `file`，解包 `ImportResult`）。
  - **E2（数据管理卡片）**：`SettingsView.vue` 按 `ui-mockup.html` 重排为居中结构（logo + 名称 + 说明 + 卡片 + 版本/数据目录），卡片含标题、说明与「导出数据包」（主）/「导入数据包」（次）；导出走 fetch → blob → objectURL 触发下载，成功 Toast「已导出数据包」，失败按 `ApiError` 消息提示。
  - **E3（导入弹窗）**：复用 `BaseDialog`，含覆盖语义提示（加粗「覆盖当前全部数据」）、自动备份说明、虚线文件选择区（选中显示文件名）、取消/开始导入；未选文件提示「请先选择数据包」；导入中按钮禁用且禁止关闭弹窗（Esc/遮罩关闭被拦截）。
- **关键决策**：导出采用 fetch + blob（方案 b，可捕获服务端失败并给出 Toast）；导入成功后**整页重载**——所有模块内存态结构性失效，新增模块无需各自适配（放弃 dataVersion 订阅方案，因其维护成本随模块数线性增长且漏改即静默脏数据），提示语经 `sessionStorage` 跨重载传递后在设置页弹出。
- **验证**：`npm run type-check`（contracts + server + web）exit 0；`npm run build` 成功（vite 1915 modules，12.7s）；全量 `npx vitest run` **25 文件 / 273 例通过**，无回归。
- **遗留问题**：E2/E3 视觉与交互需人工核对（`UI_DESIGN §8.1–§8.4` 对照 mockup）；未做浏览器自动化测试。
- **下一步**：人工核对设置页与导入弹窗后勾选 E2/E3 验收项，随后进入阶段 F（全量回归与文档收尾）。

### 2026-12-25 D3-3 · 验收通过（中断恢复与后端完整验收）

- **内容**（按微步骤 0 → 3 推进）：
  - **微步骤 0（S07 缺口）**：`import.service.ts` 新增 `assertAttachmentSizes`——在结构校验阶段比对包内附件实际字节数与数据库记录声明的 `fileSize`，不一致即 `ValidationError`，覆盖「截断」与「膨胀」两种损坏；仍在互斥窗外执行，正式数据零改动。方案 A：不改动 D2 已验收的导出逻辑。
  - **微步骤 1（启动期恢复）**：新增 `infrastructure/backup/recover.ts` 的 `recoverIfNeeded(paths)`：无标记 → 清理 `imports/` 残留后返回；有标记 → 校验 `backupDir` 必须位于 `backups/` 内（越界拒绝）→ `restoreFromBackup`（还原数据库 + 附件）→ 删标记 → 清理导入临时产物。`index.ts` 在 `createDb` **之前**调用，失败时记录 `import_recovery_failed` 并 `process.exit(1)` 拒绝启动，绝不打开半替换的库。
  - **微步骤 2（failpoint）**：`ImportService.import(zipFile, gate, options?)` 新增 test-only 注入：`failpoint(step, ctx)` 支持 `marker-written` / `db-swapped` / `attachments-applied` / `before-rollback` 四个中断点，`removeMarker` 替换提交点删标记动作；`SimulatedCrash` 表示「进程被杀」——跳过进程内回滚、保留标记、不释放门禁，交由启动期恢复兜底。生产调用不传 options 即默认行为，主流程零改动。
  - **微步骤 3（一致性/多轮 + 文档）**：新增 `roundtrip.test.ts` 20 例，全部走真实导出包 + 真实导入（不 mock 打包/解压），两台「设备」各自持有独立 `dataDir`（真实 SQLite + 真实附件目录）：R01–R05 多轮交接与附件复用（R05 覆盖「彻底删除后不再被引用的附件在目标设备被安全清理」）、I04–I06 回收站导入/恢复/彻底删除、R09 同大小异内容已知边界、C01–C10 一致性（关联/标记/空附件/大量数据/近上限大图/重启/失败后重启）、N11 日期笔记。
- **验证**：server type-check 通过（exit 0）；新增 `recover.test.ts` 6 例 + `roundtrip.test.ts` 20 例 + `import.routes.test.ts` RT7 1 例，`import.service.test.ts` 由 22 增至 27 例（新增 S07/S08/S10/S15/S16），全部通过；全量 `npm test` **25 文件 / 273 例通过**（D3-2 基线 23 文件 / 241 例 + 本次 2 文件 / 26 例 + 导入服务新增 5 例 + RT7 1 例，无回归）。C07 以 1000 篇日记 + 1000 张图片跑通并打印耗时基线（本机约 19s）。
- **关键决策落地**：校验层全部前置在互斥窗外（S07 校验失败时目标库与附件零改动）；恢复严格先于 `createDb`；恢复幂等（备份目录全程只读，中断重跑结果一致）；唯一提交点仍是删标记，删标记失败不报成功且进程内回滚；回滚失败保留标记 + 不释放门禁（安全条件 1）。
- **测试有效性**：RT7（S17 真实事件序）做过变异验证——临时移除 `request-gate.begin` 的幂等守卫后 RT7 失败（`acquire('importing')` 超时，证明计数泄漏被捕获），随后已还原生产代码（`git diff` 中 `request-gate.ts` 无改动）。RT7 内还断言 `slowFinished === false && slowClosed === true`，确保「客户端断开」确实只走 `close` 路径，避免事件未触发导致的假绿。
- **文档同步**：D3-3 的 failpoint 描述由「抽成 `importPackage` 纯函数」校正为实际实现（注入点在 `ImportService.import` 的 `options` 上）；§9.6 同步；勾选 D3-2/D3-3 中已完成的验收项。
- **遗留问题**：S11（磁盘空间不足）按用户决定定为**人工验证项**，已在 `TEST_v0.2.md` S11 标注验证方式。前端导入/导出入口属阶段 E，未开始。
- **下一步**：阶段 E（导入导出前端），等待用户指示后开始。

### 2026-12-24 D3-2 · 验收通过（导入功能）

- **内容**：用户确认 D3-2 交付无误，导入功能阶段正式关闭。本次验收覆盖上一轮补齐的去重校验（`assertUniqueAttachments`）与三个专项测试文件（`import.service.test.ts` 22 例 / `import-marker.test.ts` 6 例 / `import.routes.test.ts` 6 例）。
- **验证**：server `npm run type-check` 通过（exit 0）；新增 3 文件 / 34 例全绿；全量 `npm test` **23 文件 / 241 例通过**（基线 20 文件 / 207 例 + 新增 3 文件 / 34 例，无回归）。
- **验收结论**：D3-2 验收 checklist 中属本阶段范围的 6 项全部通过；剩余「端到端/多轮场景（I04–I06、R01–R05、R09、N11）与中断恢复场景（S15–S17、C01–C10）」按计划归 D3-3 完整验收，不构成本阶段遗留缺陷。
- **遗留问题**：无（D3-2 范围内）。
- **下一步**：D3-3 中断恢复与后端完整验收。

### 2026-12-24 D3-2 · 补齐去重校验与专项测试

- **内容**：
  - **去重校验落地**（补齐文档已约定、代码遗漏的缺陷）：`assertUniqueAttachments` 在结构校验阶段检查附件清单的 `id` 与 `filePath` 唯一性，重复即 `ValidationError`（对应 TEST S14），校验发生在进入互斥窗之前，不触碰正式数据。
  - **测试可注入边界**：`import.service.ts` 导出 `ImportLimits` / `DEFAULT_IMPORT_LIMITS`（单条目 1GB、累计 2GB），`ImportService` 构造函数可选注入，避免测试构造 GB 级真实数据即可验证同一防线；`import.routes.ts` 新增 `ImportRouterOptions.maxUploadSize`，路由上传上限同样可注入。
  - **新增 `import.service.test.ts`（22 例）**：主流程与提交点（I01）、附件复用（R06）/大小不一致覆盖（R08）、数据包校验（S02 manifest 非法、S03 缺 manifest、S03b manifest 不兼容、S04 缺库、S05 库不可读、S06 附件缺失、S12 数据库内非法 `filePath`、S14a 重复 `filePath`、S14b 重复 `id`）、Zip Slip（S13a–S13d）、解压大小（S18a 单条目 / S18b 累计）、失败语义（S09 迁移失败回滚、F01 备份失败释放门禁且不写标记）、门禁互斥（G01 排空在途、G02 并发导入串行）。
  - **新增 `import-marker.test.ts`（6 例）**：M01 原子写无残留临时文件、M02 不存在返回 `null`、M03 损坏报错不静默、M04 字段缺失/类型错误拒绝、M05 覆盖写指向最新备份、M06 删除幂等。
  - **新增 `import.routes.test.ts`（6 例）**：RT1 无文件 400、RT2 真实导出包往返导入并清理上传文件、RT3 非法包 400 且数据不变、RT4 导入期间业务 503 且健康检查可用、RT5 超限 400 不导入、RT6 错误字段名 400。
  - **测试编号约定**：用例标题前缀统一对齐 `TEST_v0.2.md` 的编号（E/I/R/S/C/N）；`TEST_v0.2.md` 未覆盖的补充场景用文件内前缀（`S03b`、`S13a–S13d`、`S14a/S14b`、`S18a/S18b`、`F01` 失败语义、`G01/G02` 门禁、`M01–M06` 标记、`RT1–RT6` 路由），不使用会与 `R01–R09` 混淆的 `R1–R6`。
  - **测试风格**：全部真实临时目录 + 真实 SQLite + 真实文件系统，不 mock，与既有基线一致；恶意 ZIP 条目通过「等长占位名 + 二进制改名」构造，绕开 yauzl 打包期校验以真实测到解压期防线。
- **验证**：server `npm run type-check` 通过（exit 0）；新增 3 文件 / 34 例全部通过；server 全量 **23 文件 / 241 例通过**（基线 20 文件 / 207 例 + 本次 3 文件 / 34 例，无回归）。
- **关键决策落地**：去重校验放在「结构校验」而非「附件应用」，失败时正式数据零改动；`..` 段由 yauzl 条目名校验先拦，NUL 由自有第一道校验拦（yauzl 不校验 NUL），反斜杠被 yauzl 规范化为 `/` 后成为合法嵌套路径——三层校验互为冗余，不依赖库行为。
- **遗留问题**：TEST 中的端到端/多轮场景（I04–I06 回收站、R01–R05 交接与多轮、R09 同大小异内容、N11 DateNote）与中断恢复场景（S15–S17、C01–C10）仍待 D3-3 补齐；`recoverIfNeeded` 与 failpoint 未实现（属 D3-3）。
- **下一步**：D3-3 中断恢复与后端完整验收（待 D3-2 验收确认后开始）。

### 2026-12-24 D3 · 文档对齐完成（三阶段拆分 + PLAN/TECH_DESIGN/TEST 一致化）

- **内容**：
  - **三阶段拆分落地**：D3 拆为 `D3-1 基础设施与请求门禁` / `D3-2 导入功能` / `D3-3 中断恢复与后端完整验收`，每步独立「涉及范围 + 验收标准」，可直接当开发记录用；原 D4「中断恢复」并入 D3-3（中断恢复与验收本就是同一收尾步骤，拆开会产生「恢复未接启动」的半成品状态）。
  - **消除两套编号歧义**：PLAN §4 的运行时「阶段 0 / 0.5 / 1 / 2 / 3」统一改称「运行时步骤 0 / 0.5 / 1 / 2 / 3」，并在 §4 开头显式声明与实施阶段 `D3-x` 是两套编号；§9.7 执行顺序改为按 D3-1/D3-2/D3-3 落位。
  - **标记对齐实现**：`import-in-progress.json` → `imports/import.marker`，字段 `{backupDir, startedAt}`（去掉 `phase`）；「换库成功、附件未应用」的中断点改由 test-only failpoint 回调制造，恢复逻辑不依赖标记内容。同步修正 PLAN §9.1/§9.2/§9.6、TECH_DESIGN §12.3.6、TEST S15/S16。
  - **资源限制补写**：上传 500MB（`MAX_IMPORT_PACKAGE_SIZE`，服务与路由同源）、解压单条目 1GB / 累计 2GB、「中央目录声明值预检 + 实际写入字节计数」双层防护，写入 PLAN §4/§6/D3-2、TECH_DESIGN §12.3.4/§12.3.5 与 API 表、TEST 新增 S18。
  - **补全安全语义**：互斥窗边界（上传+校验在窗外、备份+换库+重装配+附件+清孤儿在窗内）、删标记为唯一提交点、回滚失败不释放门禁、备份失败直接释放门禁、清理失败仅告警，均补入 TECH_DESIGN §12.3.5。
  - **TECH_DESIGN 目录树**补 `backups/` `exports/` `imports/`；`schema` 版本表述修正为「`formatVersion`，当前无独立 schema 版本校验」。
  - **附件复用规则**核对后确认与文档一致（`filePath + fileSize`，不做内容 hash），R09 保持「已知边界」定位不变。
- **验证**：无（仅文档，未改代码）；已逐条核对文档中的常量、路径与 `import.service.ts` / `paths.ts` 实现一致（`MAX_ENTRY_SIZE = 1GB`、`MAX_TOTAL_UNCOMPRESSED_SIZE = 2GB`、`imports/import.marker`）。
- **遗留问题**：无。
- **下一步**：D3-3 中断恢复与后端完整验收（待 D3-2 验收确认后开始）。

### 2026-12-24 D3-2 · 完成待验收（导入功能）

- **内容**：
  - `app/paths.ts` 新增 `importTmpDir`（`data/imports/`，启动即建，上传 zip 与解压目录都落在此）与 `importMarkerFile`（`data/imports/import.marker`）。
  - `infrastructure/backup/snapshot.ts` 导出 `replaceDatabaseFile` 供换库复用；新增 `readAttachments`（只读返回附件 `id`/`filePath`/`fileSize`，逐条执行相对路径安全校验，不依赖 ZIP 条目检查）。
  - 新增 `infrastructure/backup/import-marker.ts`：标记原子写（`.tmp-{uuid}` + rename）、读取、删除（删标记即唯一提交点）。
  - 新增 `modules/data-transfer/import.service.ts`：解压 → 校验（manifest / SQLite 完整性 / 附件齐备 / `filePath` 安全）→ 进入 `importing` 全互斥窗 → 自动备份 → 写标记 → 关连接 → 换库 → 重开连接 + `runMigrations` + `swap` 重装配 → 附件复用/恢复 → 清孤儿 → 删标记 → 释放门禁；失败从备份回滚。
  - 新增 `modules/data-transfer/import.routes.ts`：`POST /api/v1/import`，multer 落盘接收（上限 `MAX_IMPORT_PACKAGE_SIZE = 500MB`，与服务同源导出常量），导入结束后清理上传文件（清理失败仅告警，不影响导入结果）。
  - 解压防护：Zip Slip 三重校验（条目名拒绝 NUL / 反斜杠 / 绝对路径 / 盘符 / `..` 段，再校验解析后仍在临时目录内）；解压大小限制单条目 1GB、累计 2GB，采用「中央目录 `uncompressedSize` 预检 + 实际写入字节计数」双层，防伪造声明值的 zip bomb。
  - `yauzl` 由 devDependencies 移入 dependencies（导入解压为运行时依赖，非测试专用）。
  - 门禁细节修正：`createBackup` 失败时释放门禁（正式数据尚未改动）；仅「回滚本身失败」才保留标记且不释放门禁（安全条件 1）。
- **验证**：server `npm run type-check` 通过（exit 0）；server 全量测试 **15 文件 / 124 例通过**（本次未新增测试，基线不变；全量口径 18 文件 / 192 例含 web）。
- **关键决策落地**：上传与前置校验在互斥窗外、可与导出并发（决策 4）；备份 + 换库 + 重装配 + 附件应用 + 清孤儿全程在 `importing` 全互斥窗内（决策 3）；删标记为唯一提交点（安全条件 2）；回滚失败不释放门禁（安全条件 1）；附件复用仍按 `filePath + fileSize`（PLAN §5），R09 已知边界不变。
- **遗留问题**：启动期 `recoverIfNeeded` 与 failpoint 注入点未实现（属 D3-3）；导入专项测试（I/R/S/C）未编写（属 D3-3）；前端导入/导出入口未开始（属阶段 E）。
- **下一步**：D3-3 中断恢复与后端完整验收（待 D3-2 验收确认后开始）。

### 2026-12-24 D3-1 · 完成（基础设施与请求门禁）

- **内容**：
  - `infrastructure/database/provider.ts`：`DatabaseProvider` 持有可变 `{sqlite, db}`，提供 `swap` / `close` 与 `sqlite` getter；全部 Repository 与 `ExportService` 改为经 getter 注入，方法体零改动（A1 方案）。
  - `app/request-gate.ts`：三态门（`idle` / `exporting` / `importing`），导出挡写、导入挡全部；导入/导出自身不计入在途等待排空；释放函数幂等（at-most-once）。
  - `app/middleware.ts`：请求计数 `finish` / `close` 双注册，覆盖正常结束、异常结束与客户端断开三种结束方式。
  - `createApp` 签名改为 `(db, sqlite, paths)`，唯一调用方 `index.ts` 同步。
- **验证**：server type-check 通过；`request-gate.test.ts` 11 例、`provider.test.ts` 4 例通过；server 全量 15 文件 / 124 例全绿。
- **关键决策落地**：换库后无组件继续使用旧连接——全项目盘点确认所有 Repository/Service 均通过 `DatabaseProvider` 间接访问，无直接持有固定连接。
- **遗留问题**：无。
- **下一步**：D3-2 导入功能。

### 2026-12-24 阶段 D3/D4 · 方案确认（进入实现）

- **内容**：D3/D4 导入与中断恢复方案完成第二轮对齐，用户确认关键决策并补充三项安全条件。
  - **决策 1**：数据库替换采用 A1——`DatabaseProvider` + getter 间接层；替换后 Repository/Service 自动使用新连接。
  - **决策 2**：导入后对新库幂等执行 `runMigrations` 作为迁移安全网（无 schema 版本校验）。
  - **决策 3**：自动备份与正式导入合并在同一 `importing` 全互斥窗口。
  - **决策 4**：上传与前置校验允许与导出并发，但多个导入互斥。
  - **安全条件 1**：回滚失败 → 不释放门禁、保持应用不可用、保留标记、下次启动重试回滚。
  - **安全条件 2**：marker 删除是提交点；删除失败 → 不报告成功，进程内回滚使当前状态与下次启动一致。
  - **安全条件 3**：请求计数 at-most-once，覆盖正常结束、异常结束、客户端断开。
- **文档更新**：PLAN §4 重排导入流程（先校验后备份）、§4/§9.3/D3-1/D3-2/D3-3 落 A1 重装配与提交点语义；TEST 修正 S03 的 `manifest` 条目名、新增 S15/S16/S17。
- **验证**：无（本轮仅更新实施方案与测试计划，未改代码）。
- **下一步**：按阶段实施 D3 导入（待用户验收）。

### 2026-12-24 阶段 D2 · 完成待验收（导出）

- **内容**：
  - `app/paths.ts` 新增 `exportsDir`（`data/exports/` 启动即建），仅作临时生成目录：导出完成后（含客户端中断）立即删除 zip，不长期保留历史数据包。
  - 新增 `infrastructure/backup/manifest.ts`：数据包格式契约 `EXPORT_FORMAT_VERSION = 1` 与 `ExportManifestSchema`（`formatVersion` / `appVersion` / `exportedAt`）；格式版本独立于数据库 migration，不随 schema 演进。
  - 新增 `infrastructure/backup/export.ts` 的 `createExportZip`：复用 D1 原语（`snapshotDatabase` 一致性快照 → `copyDirectoryContents` 收集附件 → `inspectBackupContents` 一致性校验 → yazl 流式打包 `manifest` / `database.sqlite` / `attachments/` → 临时 zip + rename 提交）。
  - 附件缺失时导出**明确失败**（`StorageError: export incomplete`），不产出「看起来完整」的残缺包；失败清理暂存目录与未完成 zip。
  - 新增 `modules/data-transfer/export.service.ts` 与 `export.routes.ts`：`GET /api/v1/export` 返回 zip 附件下载，下载结束即清理临时 zip。
  - `inspectBackupContents` 由「返回附件数量」改为「返回附件清单」，备份日志与导出打包共用同一份清单。
  - `createApp` 签名由 `(db, attachmentsDir, dataDir)` 改为 `(db, sqlite, paths)`：导出需要 SQLite 句柄做一致性快照，唯一调用方 `index.ts` 已同步。
- **验证**：server 与全量 type-check 通过；`npm run build -w @daylight/server` 通过；全量测试 18 文件 / 192 例通过（新增 `export.test.ts` E01–E08 共 8 例 + `export.routes.test.ts` 2 例）。
- **关键决策落地**：导出全程只读，源库源附件不被修改；只导出「库内引用」的附件，孤儿文件不进包；回收站日记（`deleted_at` 非空）一并导出；`id` 与 `filePath` 原样保留；同一秒重复导出由文件名序号避免覆盖。
- **遗留问题**：导出与 D1 备份共用同一并发前置条件（快照与附件复制之间存在时间差），需由 D3-1 的请求阻断保证期间无写操作；`exports/` 中超过 1 小时的 `.staging-*` / `.tmp-*` 残留会在下次导出开始时清理。
- **下一步**：D3 导入（待 D2 验收确认后开始）。

### 2026-12-24 阶段 D1 · 完成待验收（备份 / 还原原语）

- **内容**：
  - `app/paths.ts` 仅新增 `backupsDir`（`data/backups/` 启动即建）。`exports/` 留给 D2、`imports/` 与 `imports/import.marker` 留给 D3-2，不在 D1 创建用不到的目录。
  - 新增 `infrastructure/backup/snapshot.ts`：`snapshotDatabase`（WAL checkpoint + better-sqlite3 `.backup()` 生成一致快照）、`createBackup`（快照 → 复制附件 → 一致性校验 → 暂存目录 rename 提交）、`inspectDatabaseFile`（只读打开 + `PRAGMA integrity_check` + 返回附件清单并校验相对路径安全）、`restoreFromBackup`（校验备份 → 库「临时文件 + rename」原子替换并清除旧 WAL/SHM/回滚日志 → 附件「暂存目录 + 两次 rename」切换）。
  - 失败一律抛 `StorageError` 并清理暂存目录；备份目录全程只读，还原可重复执行。
  - **并发前置条件写进函数注释**：`createBackup` 要求调用方保证期间无并发写（快照与附件复制存在时间差）；`restoreFromBackup` 要求调用方先关闭连接、期间无请求读写正式目录、返回后重新打开。
  - **附件切换改为「先备好、再 rename」**：复制失败时正式目录完全不受影响；切换失败则把旧目录放回原位，避免留下半套数据。
  - **修正只读校验的副作用**：只读打开 WAL 模式的库会在库文件旁生成 `-wal`/`-shm`，校验后立即清除，保证备份目录内容稳定、不被写入。
- **验证**：server type-check 通过；全量 type-check 通过；全量测试 16 文件 / 182 例通过（新增 8 例）；`npm run build -w @daylight/server` 通过。
- **关键决策落地**：一致性校验保证「快照库引用的附件必须都在备份内」，避免产出不可还原的备份；还原前先校验备份完整，备份有问题时正式数据完全不动；还原不触碰导入标记（标记生命周期留给 D3-2/D3-3）。
- **遗留问题**：还原要求调用方先关闭数据库连接（Windows 上打开中的库文件无法替换），该前置条件由 D3-1 的请求阻断 + D3-3 的启动期恢复保证；D1 自身不提供互斥锁。导出/导入路由与热切换装配尚未开始（D2/D3）。
- **下一步**：D2 导出（待 D1 验收确认后开始）。

### 2026-12-24 阶段 C · 完成（DateNote 前端 C1–C3）

- **内容**：
  - **C1**：新增 `apps/web/src/api/date-note.ts`（`listDateNotes` / `getDateNote` / `upsertDateNote` / `deleteDateNote`，与 date-marker 客户端同构）；`stores/calendar.ts` 新增 `dateNotes: Map<string, string>`（仅保留非空内容），与 journals/markers 并行加载，并提供 `setDateNote` / `clearDateNote` 本地同步方法。
  - **C2**：`MonthCard.vue` 日期格拆分为「日期数字 + 笔记文本 + 日记圆点」三层；有笔记时数字上移、笔记在固定格内换行并在两行后裁切（不改 `DAY_CELL` / 列宽 / 卡片高度）；悬停 1 秒浮层显示完整笔记，采用 `Teleport to="body"` + `position: fixed` 规避视口 `overflow:hidden` 裁切与屏幕边缘，`matchMedia('(hover: hover)')` 守卫使触屏不依赖 hover。
  - **C3**：`MarkerPanel.vue` 升级为 `MarkerNotePanel.vue`——色块与笔记改为本地暂存，底部共用「保存」按钮一次性提交，成功后 Toast 并同步 store 与日历格；笔记 `maxlength=30` + 实时「N / 30」计数；「无标记」时若服务端本无标记则跳过删除调用（避免无谓 404）。右侧栏 tab 顺序按 UI 设计调整为「日记」在前、「标记与笔记」在后。
- **验证**：contracts 构建 + web type-check 通过；全量测试 14 文件 / 172 例通过；`npm run build` 通过（web 产物 244.29 kB，gzip 84.37 kB）。
- **关键决策落地**：固定几何坐标模型（`DAY_CELL=40` / `MONTH_CARD_HEIGHT=336` / `YEAR_BLOCK_HEIGHT=1474`）全部保持常量；浮层与画布变换解耦；编辑区从「点选即存」改为「暂存 + 共用保存」。
- **说明**：`ui-mockup.html` 暂不做逐像素对齐，待本迭代收尾后复核。
- **遗留问题**：无。
- **下一步**：阶段 D——导入导出后端。

### 2026-12-24 阶段 B · 完成（DateNote 后端 API B1–B4）

- **内容**：新增 `packages/contracts` date-note 契约（`UpsertDateNoteRequestSchema` `.max(30)`、`DateNoteSchema`）并导出；新增 `date-note.service.ts`（`getByDate` / `upsert` 空内容清空 / `deleteByDate`）与 `date-note.routes.ts`（GET/PUT/DELETE），在 `createApp` 挂载 `/api/v1/date-notes`。
- **验证**：contracts type-check + 契约测试 38/38；server type-check + 测试 87/87 + 构建均通过。
- **补充 B4**：为阶段 C 追加范围列表接口 `GET /api/v1/date-notes?from=&to=`（契约 `DateNoteQuerySchema`、仓储/服务 `findByRange`、3 例 service 测试 + 1 例仓储集成测试），date-note 相关测试 16 例全通过。
- **关键决策落地**：DELETE 不存在抛 `NotFoundError`；PUT 空内容返回 `ok(null)`；空内容判定 `content.trim() === ''`（仅空白也清空），非空不 trim 保留原文。
- **说明**：N04（30 字符超长）由 B1 契约层 Zod 校验承担（contracts.test 覆盖 30/31 边界）；service 沿用「边界校验在路由层」既有模式，不重复校验。
- **遗留问题**：无。
- **下一步**：阶段 C——DateNote 前端（api client/store → 日历格展示 → 编辑区）。

### 2026-12-24 阶段 A · 完成（DateNote 数据层 A1–A3）

- **内容**：新增 `date_note` 表（schema `dateNote`：id / date(唯一) / content / created_at / updated_at）；生成迁移 `0001_clear_glorian.sql`；新增 `modules/date-note`（types / repository 接口 / Drizzle 实现：`findByDate` / `upsert` / `deleteByDate`）；`test-db.ts` 登记 `date_note`。
- **验证**：server type-check 通过；server 全量测试 79/79 通过（新增 date-note repository 4 例）。
- **遗留问题**：无。`content` 30 字符硬限制留待阶段 B（Zod）与阶段 C（前端 maxlength）落地，DB 层不设长度约束。
- **下一步**：阶段 B——DateNote 后端 API（contracts → service → routes）。

---

## 数据导入导出机制（详细设计参考）

> 依据 `TECH_DESIGN_v0.2.md §12.3` 与 `PRD_v0.2.md §3.4` 整理，作为实现阶段的详细参考；验收测试用例见 `TEST_v0.2.md`。

### 1. 目标与工作流

- 用途：**单机备份** + **多台电脑之间的单向数据交接**。
- 工作流：A 导出 → B 导入覆盖 → B 编辑 → B 导出 → A 导入覆盖，反复交替。
- 关键前提：**同一时刻只有一台电脑在编辑**（单写者交替），不存在多端并发，因此**不做合并冲突**，只遵循「以最新导出的数据包为准覆盖」。

### 2. 数据包格式（zip）

```text
export.zip
├── manifest          # 元数据：格式版本 formatVersion、应用版本、导出时间（不使用 migration 数量作为版本）
├── database.sqlite   # 整个 SQLite 数据库文件（全部表整体打包，不做逐条序列化）
└── attachments/      # 附件物理文件（按原 filePath 相对路径存放）
```

覆盖的数据实体：日记（journal）、日记附件元数据（journal_attachment）、日期标记（date_marker）、日期笔记（date_note）、回收站数据（`deleted_at` 非空的 journal）。

### 3. 导出流程（分步）

1. **一致性快照**：执行 WAL checkpoint（或 SQLite 备份 API），生成独立、完整、可移植的 `database.sqlite`，避免导出期间数据变动。
2. **整体打包数据库**：直接把 `database.sqlite` 放进包，不逐条序列化记录。
3. **原样保留标识**：每条记录 `id`、每个附件 `filePath` 必须原样保留，导出时**不得重新生成**（这是跨设备识别「相同附件」并复用的前提）。
4. **收集附件**：按 `filePath` 相对路径把附件物理文件放进 `attachments/`。
5. **原子落盘**：先写临时文件，成功后 rename 为最终 zip；失败不留下可能被误认为有效的半成品。
- 导出全程**只读**，不修改本地数据。

### 4. 导入流程（分步，先准备后切换）

> 本节编号为**运行时步骤**（导入一次执行的内部顺序），与后文「实现计划」的实施阶段（`D3-1` / `D3-2` / `D3-3`）是两套互不相同的编号，不要混用。

**运行时步骤 0 —— 前置校验（任一失败即中止，原数据不动）：**

1. **二次确认**：UI 明确告知「将覆盖当前全部数据」。
2. 接收上传的 zip（上限 **500MB**，接收与后续 apply 分离），解压到**临时目录**（`imports/unzip-{uuid}/`），全程防路径穿越（Zip Slip：条目名拒绝绝对路径 / 盘符 / 反斜杠 / NUL / `..` 段，并校验解析后仍落在临时目录内）。
3. **解压大小限制**：单条目上限 **1GB**、全部条目累计上限 **2GB**。先按中央目录声明的 `uncompressedSize` 预检（零 IO），再按实际写入字节计数二次拦截（声明值可被伪造，防 zip bomb）；超限拒绝导入。
4. 校验 `manifest`：`formatVersion` 不兼容 → 拒绝（当前仅有 ZIP 格式版本 `EXPORT_FORMAT_VERSION`，无独立数据库 schema 版本校验）。
5. 校验 `database.sqlite`：SQLite 完整性检查（`PRAGMA integrity_check`）不通过 → 拒绝。
6. 校验附件清单：出现**重复附件 id** 或**重复 filePath** → 视为非法数据包，拒绝。
7. 校验 `filePath` 安全：拒绝 `../`、绝对路径、越界路径、非法路径分隔符。**该校验从数据库内读取的 `filePath` 独立执行，不依赖 ZIP 条目路径检查**。

**运行时步骤 0.5 —— 自动备份（仅在前置校验全部通过后执行，坏包不触发备份）：**

8. **自动备份**当前本地数据（数据库 + 附件）；备份失败 → 中止导入（正式数据尚未改动，可直接释放门禁）。

**运行时步骤 1 —— 准备（临时区，未触碰正式数据）：**

9. 附件**不预先复制**到独立暂存目录：包内附件已在临时解压目录 `imports/unzip-{uuid}/attachments/` 就位，直接作为复制来源。复用/恢复判定与物理复制统一放到运行时步骤 2 的窗内执行——既省掉一次全量复制，也避免「窗外复制好的附件」被窗外的并发写污染。本步骤只完成「包内附件齐备 + `filePath` 安全」的确认。

**运行时步骤 2 —— 切换（临界步骤，全程处于 importing 全互斥窗口）：**

10. 进入 `importing` 全互斥窗口（挡全部业务请求、排空在途请求），并把运行时步骤 0.5 的自动备份纳入同一窗口（决策 3：备份与切换之间不允许插入写操作）。
11. 关闭当前 SQLite 连接，用包内 `database.sqlite` 整体替换本地数据库（`replaceDatabaseFile` + 清理旧 WAL/SHM 附属文件）。
12. 重开连接（`createDb`），并对新库幂等执行 `runMigrations`（迁移安全网）。
13. 通过 `DatabaseProvider.swap` 重装配，使所有 Repository/Service 自动使用新连接（A1 getter 间接层，方法体零改动）。
14. 应用附件（复用/恢复判定见 §5）。
15. 清理**孤儿附件**（不再被新库引用的旧附件）。

**运行时步骤 3 —— 失败处理：**

- 换库之前的任何失败 → 丢弃临时目录，原数据库与附件保持导入前状态、可继续使用。
- 换库/重装配失败（文件占用 / 权限不足 / 迁移失败）→ 从自动备份回滚，原数据库可用。
- **仅在导入成功（删标记）后**清理孤儿附件；失败时**不得清理**。
- 回滚失败 → 不释放门禁、保持应用不可用、保留标记，下次启动重试（见 §9.3 安全条件）。
- 临时目录或上传 zip 清理失败 → 仅记录告警，**不改变导入结果**（成功仍是成功，失败仍是原失败）。

### 5. 附件复用判定

对包内每个附件按 `filePath` 与本地现状比对：

| 本地现状 | 处理 |
|---|---|
| `filePath` 存在 且 `fileSize` 一致 | 跳过物理复制（**复用**） |
| 缺失 或 `fileSize` 不一致 | 从数据包**恢复** |

- 校验策略：**仅 `filePath + fileSize`，不使用内容 hash**。
- 已知边界（见 TEST R09）：无法识别「同 `filePath` 同 `fileSize` 但内容不同」的人为替换场景；正常操作下不会发生（`filePath` 由 randomUUID 生成、附件 append-only），未来若需识别再引入内容 hash（如 SHA-256）。

### 6. 安全与原子性要点

- 覆盖语义 = **结果语义**（导入后 = 数据包内容）：由「数据库整体替换 + 附件复用」两层配合达成。
- **不做逐条合并**、不按 `date`/`id` 对齐 diff、不引入冲突解决 UI、不依赖时钟或逻辑时钟。
- 核心不变量：**数据库替换成功之前，绝不提前删除或覆盖原数据库与附件目录**。
- **资源限制**（防止恶意/异常数据包耗尽磁盘）：
  - 上传包上限 **500MB**（multer 落盘接收，常量 `MAX_IMPORT_PACKAGE_SIZE`，服务与路由共用同一常量）。
  - 解压后单条目上限 **1GB**、全部条目累计上限 **2GB**；「中央目录声明值预检 + 实际写入字节计数」双层，声明值可伪造，必须实测兜底。
  - 超限一律按校验失败拒绝导入，正式数据不动。
- **清理容错**：临时解压目录与上传 zip 的清理失败只记录告警，不得把已成功的导入报告为失败，也不得掩盖原始错误。

### 7. 关键设计决策与边界

- 附件 `id` 与 `filePath` 原样保留，是附件跨设备复用机制的地基。
- 轻量化校验（无 hash）是有意取舍，边界与理由见 §5。
- 「导入前自动备份」是**导入流程的一部分**，不是定时备份；自动定时备份不在 v0.2 范围内。

### 8. 实现阶段拆分建议

已细化为文末「实现计划（阶段与任务拆分）」，此处不再重复。

### 9. 导入中断恢复机制（方案 1：状态标记 + 启动恢复）

> **决策结论：** 保留附件复用（跳过相同文件复制），采用「导入状态标记 + 启动恢复」方案；不引入阶段状态机，也不引入通用事务框架。

#### 9.1 数据目录新增

```text
{dataDir}/
├── database/daylight.db（+ -wal / -shm）
├── attachments/
├── logs/
├── backups/{时间戳}/          # 导入前自动备份（database/ + attachments/ 全量副本）
└── imports/                   # 导入临时区（与正式目录同卷，保证 rename 原子）
    ├── upload-{uuid}.zip      # 上传接收的原始数据包，导入结束即删
    ├── unzip-{uuid}/          # 解压出的 manifest / database.sqlite / attachments/
    └── import.marker          # 导入状态标记（存在即代表有未完成的导入）
```

- 实现对应 `DataPaths.importTmpDir`（`imports/`）与 `DataPaths.importMarkerFile`（`imports/import.marker`），两者在 `resolvePaths` 时即创建。
- 标记放在 `database/`、`attachments/` 之外，不受换库与附件切换影响。

#### 9.2 标记如何持久化

- 单标记文件 `imports/import.marker`，**原子写**（先写 `.tmp-{uuid}` 再 rename），失败时清理临时文件、不留下半个标记。
- 内容极简：`{ "backupDir": "...", "startedAt": "..." }`。`backupDir` 是回滚的唯一还原源；`startedAt` 仅用于诊断日志。
- **不保存运行时阶段字段**：恢复逻辑永远回滚、从不前进续跑，因此不需要知道导入停在哪一步；需要精确制造「换库成功、附件未应用」中断时，由 test-only failpoint 回调触发（见 §9.6），不依赖标记内容。
- 生命周期：**自动备份成功后才写标记**；**导入全部完成才删标记**。

#### 9.3 什么时候算「导入成功」

成功 = **删除标记文件**。完整顺序（决策 1/3 + 安全条件 1/2 已并入）：

```text
上传接收 → 前置校验 → 进入 importing 全互斥窗口 → 自动备份 → 写标记 →
关闭连接 → 换库 → 重开连接 + runMigrations + swap 重装配 → 应用附件 → 清孤儿 →
删标记（提交点）→ 退出 importing 窗口
```

- 上传接收与前置校验**不进** `importing` 窗口，允许与导出并发（决策 4）；但多个导入之间互斥。
- 删标记之前的任何一步中断，均视为「未完成导入」，下次启动一律回滚（永不续跑）。
- **安全条件 1（回滚失败）**：若进程内回滚失败，**不得释放 `importing` 门禁继续提供服务**——保持应用不可用（全部业务请求 503）、保留标记，下次启动仍尝试回滚。绝不能在数据状态不确定时继续运行。
- **安全条件 2（marker 删除失败）**：删标记是提交点；删除失败 → **不向调用方报告成功**，进程内立即回滚（还原备份 + 重装配），使当前运行状态与下次启动的恢复行为一致。
- **边界补充**：自动备份本身失败时，正式数据尚未改动、也没有标记，此时**直接释放门禁**（不进入回滚路径），避免把可恢复的失败变成应用不可用。

#### 9.4 下次启动如何检测并恢复

- 在 `index.ts` 中把恢复插在**打开数据库之前**：

  ```text
  resolvePaths() → recoverIfNeeded(paths) → createDb() → runMigrations() → createApp() → listen()
  ```

- `recoverIfNeeded`：标记存在 → 用 `marker.backupDir` 回滚（还原数据库 + 附件）→ 删标记 → 继续正常启动。必须先恢复再 `createDb`，避免打开半替换的库。

#### 9.5 恢复中再次中断的安全性（幂等恢复）

- 核心不变量：**备份目录在恢复期间只读、永不被改动**；恢复 = 从备份「复制」回正式目录，天然幂等（中断 → 标记还在 → 下次再复制，源不变、结果一致）。
- 提交点仍是「删标记」，且严格排在数据库、附件**都**还原完成之后。
- 数据库还原用「临时文件 + rename」保证单文件原子；附件还原用「复制到暂存目录 → 两次 rename 切换」（对应 `replaceAttachments`）：备份附件先完整复制到 `<目标>.restore-{uuid}`，再把正式目录改名为 `<目标>.previous-{uuid}`、把暂存目录改名为正式目录，最后尽力清理旧目录（失败只告警）。复制失败时正式附件目录完全不受影响，切换失败则把旧目录放回原位；整体可中断，幂等重跑即自愈。
- 防御性兜底：标记存在但 `backupDir` 缺失/损坏时，不静默继续，明确报错让用户处理（正常顺序下不会发生，因「备份失败即中止、不写标记」）。

#### 9.6 测试「换库成功、附件未应用」的中断

- 导入与恢复以**可注入**的形式实现：`ImportService.import(zipFile, gate, { failpoint?, removeMarker? })`（两个选项均为测试专用回调，默认行为与生产一致）与 `recoverIfNeeded(paths)`。
- 测试流程：造数据 → 导出包 → 启动导入，在「换库完成、附件应用之前」这一步由 failpoint 回调触发中断 → 断言「标记存在、库已替换、附件未就位」→ 调用恢复函数 → 断言「数据库与附件完全等于导入前备份状态」。
- 中断点由 failpoint 的步骤名标识（如 `db-swapped`），**不写入标记文件**：标记只承载 `{backupDir, startedAt}`，恢复不读阶段字段。
- 与 `TEST_v0.2.md` 的 S08（导入过程中断）/ S09（数据库替换失败）对齐。

#### 9.7 执行顺序（供实施，已按 D3-1 / D3-2 / D3-3 落位）

1. **D3-1**：抽「备份/还原」原语（WAL checkpoint 后用 better-sqlite3 `.backup()` 生成一致快照 → 复制 `database/` + `attachments/`），并落地 `DatabaseProvider` 与 `RequestGate`（导入与恢复共用原语）。
2. **D3-2**：按 §9.3 顺序实现导入（含标记的写/删时机、上传与解压大小限制、Zip Slip 防护、附件复用/恢复、孤儿清理）。
3. **D3-3**：实现启动期 `recoverIfNeeded`；加 failpoint 注入点（test-only）；编写中断恢复测试，并与 `TEST_v0.2.md` S08/S15/S16/S17 对齐（S09/S18 已在 D3-2 完成）。

---

## 实现计划（阶段与任务拆分）

> 按依赖顺序推进，每阶段完成后勾选验收项并在「进度日志」追加记录。测试编号对应 `TEST_v0.2.md`：N=DateNote，E/I/R/S/C/T=导入导出。阶段字母在本 v0.2 计划内独立编号，与已归档的 v0.1 阶段（A–J，见 `docs/history/v0.1/PLAN_v0.1.md`）互不重叠。

### 阶段 A：DateNote 数据层

**目标：** 落地 `date_note` 表结构与 Repository。对应 `TECH_DESIGN §6.2`。

#### A1 date_note Schema

- **涉及范围：** `apps/server/src/infrastructure/database/schema/index.ts` 新增 `date_note` 表：`id`(TEXT) / `date`(TEXT, 唯一) / `content`(TEXT) / `created_at` / `updated_at`。
- **验收标准：**
  - [x] 字段与 `TECH_DESIGN §6.2` DateNote 一致。
  - [x] `date` 唯一，无 `deleted_at`。

#### A2 Migration

- **涉及范围：** 由 A1 生成迁移文件，全新环境与已有库升级均可应用。
- **验收标准：**
  - [x] 全新环境启动后 `date_note` 表存在；已有库升级不丢数据。

#### A3 DateNoteRepository + 单测

- **涉及范围：** `modules/date-note/` 下 `date-note.repository.ts` + `drizzle-date-note.repository.ts`，实现 `findByDate` / `upsert` / `deleteByDate`。
- **验收标准：**
  - [x] 单测覆盖 N01/N03/N06/N09（upsert 不重复、按日期删、跨日隔离）。

### 阶段 B：DateNote 后端 API

**目标：** 暴露 `GET/PUT/DELETE /api/v1/date-notes/:date`。对应 `TECH_DESIGN §8`、`PRD §3.3`。

#### B1 contracts：date-note 类型

- **涉及范围：** `packages/contracts` 新增 date-note 请求/响应 Zod schema 与类型，`content` 用 `.max(30)` 硬校验。
- **验收标准：**
  - [x] 前后端共用同一套类型；Zod 拒绝 >30 字符（对应 N04）。

#### B2 DateNoteService

- **涉及范围：** `date-note.service.ts`：upsert 语义（按 `date` 唯一）、内容为空即清空（删除）、30 字符校验。
- **验收标准：**
  - [x] 单测覆盖 N03/N04/N05（upsert、超长拒绝、空即清空）。

#### B3 Routes + 装配

- **涉及范围：** `date-note.routes.ts` + `createApp` 挂载 `/api/v1/date-notes`。
- **验收标准：**
  - [x] `GET/PUT/DELETE` 行为符合 N01–N06；空内容 PUT 等价清空。

#### B4 范围列表接口（C 阶段前置）

- **涉及范围：** 契约新增 `DateNoteQuerySchema`（`from`/`to` 可选）；仓储与 service 新增 `findByRange`（含端点、日期升序，未传端点退化为全量）；路由新增 `GET /api/v1/date-notes?from=&to=`。
- **验收标准：**
  - [x] 与 `GET /date-markers` 行为对齐；区间外不返回、不串日（对应 N09）。

### 阶段 C：DateNote 前端

**目标：** 日历格下方展示 + 「标记与笔记」tab 编辑。对应 `UI_DESIGN §6.7/§7.6`，视觉对齐 `ui-mockup.html`。

#### C1 api client + store

- **涉及范围：** `apps/web/src/api/date-note.ts` 与 store（读/存/清空当前日期笔记）。
- **验收标准：**
  - [x] 前后端字段一致；错误按统一错误码提示。

#### C2 日历格下方展示

- **涉及范围：** 日历格下方展示当日笔记：格内自动换行、在固定格子内尽可能展示、超出裁切（不撑格 / 不改列宽 / 不溢出）；有笔记时日期数字上移、无笔记保持原布局；悬停约 1 秒浮层显示完整笔记（仅悬停设备，触屏不依赖）。
- **验收标准：**
  - [x] N01/N02/N09（有则显示、无则留空、跨日不串）；N12（格内换行不溢出、浮层显示完整内容）。

#### C3 「标记与笔记」tab 编辑区

- **涉及范围：** 右侧栏「标记与笔记」tab 内笔记编辑：`maxlength=30` + 实时字数「N / 30」+ 与颜色标记共用「保存」按钮。
- **验收标准：**
  - [x] N02/N04/N05/N07/N08/N10（创建、硬限制、清空、与日记/标记独立、持久化）。

### 阶段 D：导入导出后端

**目标：** 实现导出、导入、中断恢复。对应 `TECH_DESIGN §12.3`、本计划上文「数据导入导出机制」与 §9。

#### D1 备份 / 还原原语

- **涉及范围：** WAL checkpoint 后用 better-sqlite3 `.backup()` 生成一致快照，备份目录内存放 `database.sqlite` + `attachments/`（快照替代整目录复制，避免 WAL 未合并的库被直接拷走）；提供 `restore` 反向还原。导入前自动备份与中断恢复共用。
- **路径：** 本步骤只新增 `backups/` 一个目录（`DataPaths.backupsDir`）。`exports/` 由 D2 引入，`imports/` 与 `imports/import.marker` 由 D3-2 引入，避免提前创建用不到的目录。
- **验收标准：**
  - [x] 备份可完整还原到导入前状态（数据库 + 附件一致）。

#### D2 导出

- **涉及范围：** 一致性快照 → 打包 `manifest` / `database.sqlite` / `attachments/` → 原子落盘（临时文件 + rename）。新增 `exports/` 作为临时生成目录（`DataPaths.exportsDir`），导出完成后清理。
- **验收标准：**
  - [x] E01–E08（空库、多图、回收站、特殊字符、中断、重复导出）。

> **D3 拆分为三个实施步骤**（按依赖顺序推进，每步完成即验收）。命名统一用 `D3-1` / `D3-2` / `D3-3`，与 §4 的「运行时步骤 0 / 0.5 / 1 / 2 / 3」明确区分；原 D4「中断恢复」并入 D3-3，因为中断恢复与后端完整验收本就是同一收尾步骤。

#### D3-1 基础设施与请求门禁

- **涉及范围：**
  - `DatabaseProvider`（可变 `{sqlite, db}` + `swap` / `close`），Repository 改 getter 注入、方法体零改动，`ExportService` 的 `sqlite` 改 getter。
  - `RequestGate` 三态（`idle` / `exporting` / `importing`）：导出挡写、导入挡全部；导入/导出请求自身不进在途计数；释放函数幂等（at-most-once）。
  - 请求计数中间件：`finish` / `close` 双注册，覆盖正常结束、异常结束与客户端断开。
- **验收标准：**
  - [x] 换库后无任何组件继续使用旧连接（全项目盘点：Repository/Service 均经 `DatabaseProvider` 间接访问）。
  - [x] 门禁三态与计数 at-most-once 单测通过（`request-gate.test.ts` 11 例、`provider.test.ts` 4 例）。

#### D3-2 导入功能

- **涉及范围：** 上传接收 → 解压到 `imports/unzip-{uuid}/` → 校验（`formatVersion` / SQLite 完整性 / 附件齐备 / 附件 `id` 与 `filePath` 去重 / 数据库内 `filePath` 安全）→ 进入 `importing` 全互斥窗 → 自动备份 → 写 `imports/import.marker` → 关闭连接 → 换库（`replaceDatabaseFile`）→ 重开连接 + `runMigrations` + `DatabaseProvider.swap` 重装配 → 附件复用/恢复（源为临时解压目录，窗内复制）→ 清孤儿 → 删标记（提交点）→ 释放门禁；失败从备份回滚。
  - 导入路由：`POST /api/v1/import`，上传 **500MB** 接收与 apply 分离（`MAX_IMPORT_PACKAGE_SIZE` 常量与服务同源）。
  - `yauzl` 解压（由 devDependencies 移入 dependencies）+ Zip Slip 三重校验（条目名 + 解析后包含性 + 数据库 `filePath` 独立校验）。
  - 解压大小限制：单条目 1GB / 累计 2GB，中央目录声明值预检 + 实际写入字节计数双层。
  - 清理容错：临时目录与上传 zip 清理失败仅告警，不改变导入结果。
- **验收标准：**
  - [x] 服务层专项测试：`import.service.test.ts` 22 例（I01 主流程与提交点、R06 附件复用、R08 大小不一致覆盖、S02–S06 包结构与数据校验、S09 迁移失败回滚、S12 数据库内非法路径、S13a–S13d Zip Slip、S14a/S14b 重复 filePath/id、S18a/S18b 解压大小、F01 备份失败语义、G01/G02 门禁互斥）。
  - [x] 标记专项测试：`import-marker.test.ts` 6 例（M01–M06，原子写 / 损坏报错 / 覆盖写 / 删除幂等）。
  - [x] 路由专项测试：`import.routes.test.ts` 6 例（RT1–RT6，含真实导出包往返导入与导入期间业务 503）。
  - [x] server type-check 通过；server 全量 23 文件 / 241 例基线不破（含 web）。
  - [x] 上传 500MB 上限、Zip Slip 拦截、解压大小超限拒绝均生效（对应 S13/S18；测试以注入上限验证，生产默认值不变）。
  - [x] 失败回滚后原数据与导入前完全一致（S09 迁移失败回滚、F01 备份失败释放门禁且不写标记）。
  - [x] 端到端/多轮场景（I04–I06、R01–R05、R09、N11）与中断恢复场景（S15–S17、C01–C10）→ 已在 D3-3 完整验收。

#### D3-3 中断恢复与后端完整验收

- **涉及范围：**
  - `recoverIfNeeded` 接入启动（`createDb` 之前）：标记存在 → 按 `backupDir` 回滚（还原数据库 + 附件）→ 删标记 → 继续启动。
  - failpoint 注入点（test-only）：`ImportService.import(zipFile, gate, options?)` 的 `options.failpoint` / `options.removeMarker` 支持「换库成功、附件未应用」等中断点；生产调用不传即默认行为；标记不含阶段字段。
  - marker 删除失败提交点语义（安全条件 2）、回滚失败「保持不可用」（安全条件 1）、请求计数 at-most-once 端到端确认（安全条件 3）。
  - 导入专项测试补齐剩余部分：D3-2 已覆盖 I01、R06/R08、S02–S06、S09、S12–S14、S18、M01–M06 与路由层 RT1–RT6；本步补 C01–C10、I04–I06、R01–R05/R09、N11 及中断恢复相关 S07/S08/S10/S15/S16。
- **验收标准：**
  - [x] S01–S18、C01–C10、N11 全部覆盖（其中 S02–S06、S09、S12–S14、S18、I01、R06/R08 已在 D3-2 完成；S07/S08/S10/S15/S16 与 C01–C10、I04–I06、R01–R05/R09、N11 在 D3-3 完成）。S11 为人工验证项（依赖真实磁盘写满条件，同一失败路径语义由 S10 自动化覆盖）。
  - [x] S08/S15/S16 及 §9.6「换库成功、附件未应用」中断场景可恢复（S09/S18 已在 D3-2 完成）。S17（请求计数 at-most-once）由 `request-gate.test.ts`（中间件层）与 `import.routes.test.ts` RT7（真实 HTTP 事件序）双重覆盖。
  - [x] 导入成功、失败回滚、重启恢复三条路径均有自动化测试覆盖（`import.service.test.ts` + `recover.test.ts` + `roundtrip.test.ts`）。

#### ~~D4 中断恢复~~ → 已并入 D3-3

原 D4「中断恢复」不再单独成步：中断恢复的启动接线、failpoint 注入与后端全量验收同属 D3-3，拆分执行反而会造成「恢复未接启动」的半成品状态。上文 D3-3 已完整承载其范围与验收标准。

### 阶段 E：导入导出前端

**目标：** 设置页「数据管理」卡片与导入弹窗。对应 `UI_DESIGN §8`；进行中的全局互斥见 E4。

#### E1 api client 与文件下载 / 上传

- **涉及范围：** `system.ts` 扩展导出下载与导入上传调用。
- **验收标准：**
  - [x] 导出触发下载；导入上传 zip 并透传后端结果。

#### E2 设置页「数据管理」卡片

- **涉及范围：** 设置页新增「数据管理」卡片：说明文字 + 「导出数据包」「导入数据包」按钮。
- **状态：** 已验收。
- **验收标准：**
  - [x] 符合 `UI_DESIGN §8.1/§8.2`。
  - [x] 导出进行中禁止其他操作 → 见 E4。

#### E3 导入弹窗

- **涉及范围：** 文件选择 + 覆盖语义提示 + 自动备份说明 + 二次确认 + 成功/失败反馈。
- **状态：** 已验收。
- **验收标准：**
  - [x] 符合 `UI_DESIGN §8.3/§8.4`；未选文件时提示「请先选择数据包」。
  - [x] 导入进行中禁止其他操作 → 见 E4。

#### E4 导出 / 导入进行中的全局互斥

- **涉及范围：** 横切 E2/E3 的约束（不新增页面）：导出与导入进行中，前端禁止用户进行任何其他操作，由弹窗遮罩覆盖整页。对应 `PRD_v0.2 §3.4.7`、`UI_DESIGN §8.3/§8.4`。
  - **导出**：`BaseDialog` 增加 `persistent` 能力（Esc 与点遮罩均不关闭），导出以 `exporting` 驱动一个无操作按钮的进度弹窗（标题「正在导出数据包」+ 旋转指示器 + 进行中文案）；成功触发下载并 Toast，失败按 `ApiError` 提示；**成功与失败都必须在 `finally` 撤销遮罩**，不得卡死。导出不提供取消入口。
  - **导入**：弹窗本就是全屏遮罩，`closeImport` 在 `importing` 期间拦截关闭，按钮禁用，虚线文件选择区同样禁用（`pickFile` 守卫 + `disabled` 类）；需确认 Esc 与点遮罩同样不生效（不复用 `persistent`，否则正常打开时也无法关闭，故由 `importing` 守卫承担）。
  - **互斥**：导出与导入共用同一套弹窗遮罩，任一进行中时另一入口不可达，同一时刻只允许一个数据传输操作进行。
- **状态：** 已验收（含大数据量验证：1002 附件 / 60.91 MB 包，导出 26.3s、导入 44.2s）。
- **验收标准：**
  - [x] 导出进行中出现不可关闭的进度弹窗，遮罩覆盖整页：侧边栏导航、卡片内两个按钮及其他可交互元素均不可点击。
  - [x] 导出进行中 Esc 与点遮罩均不关闭弹窗；导出无取消入口。
  - [x] 导出成功与失败（含服务端 5xx / 网络异常）后遮罩均在 `finally` 撤销，无卡死。
  - [x] 导入进行中弹窗为唯一可交互区域：取消 / 开始导入按钮禁用（文案「导入中…」），虚线文件选择区不可点开，Esc 与点遮罩均不关闭，整页其他区域不可操作。
  - [x] 导出与导入同一时刻只允许一个进行，另一入口不可达。
  - [x] 对应 `TEST_v0.2.md` U01–U06 全部 PASS。

### 阶段 F：集成联调与验收

**目标：** 全量回归与文档收尾。

#### F1 全量回归

- **涉及范围：** 双设备交替 T01 + DateNote N01–N11 + 导入导出 E/I/R/S/C 全用例。
- **自动化部分（✅ 已完成，2026-12-25）：** `type-check` / `npm test`（273 用例）/ `npm run build` 全绿；`health` / `journals/dates` / `date-notes` / `export`（60.91 MB zip）运行时冒烟通过。详见进度日志。
- **人工部分（✅ 已完成，2026-12-25）：** 用户真机逐项验证通过，无问题项。
- **验收标准：**
  - [x] `TEST_v0.2.md` 全部必须通过项 PASS（16 项全部通过，见 `TEST §12` 执行结果）。

#### F2 文档与进度收尾

- **涉及范围：** `DATA_MODEL.md` 将 `date_note` 与导入导出标为 ✅ 已实现；核对 PRD §7 验收清单；更新 README/AGENTS 版本状态。
- **已完成：**
  - `DATA_MODEL.md` §7 / §7.1 / §7.3 / §8 / 附录 A 已按代码事实更新，并修正架构图中「React」→「Vue 3」。
  - `PRD_v0.2 §7` 17 项（DateNote 6 + 导入导出 11）全部勾选，并附验收记录。
  - `UI_DESIGN_v0.2 §12.2` 8 项（v0.2 新增验收）全部勾选，并附验收结果。
  - `TECH_DESIGN_v0.2 §19` 8 项「v0.2 新增验收项」全部勾选。
  - `TEST_v0.2.md §12` 16 项「必须通过」全部标记 ✅，并附执行结果。
  - `README.md` 版本状态更新为 v0.2 已交付。
- **验收标准：**
  - [x] 文档与实际代码一致，无断链。

### 阶段 G：日历触控板交互补验（v0.1 遗留缺口）— ✅ 已关闭（零代码改动）

**目标：** 补齐 `UI_DESIGN §9.3` 早已要求、但 v0.1 从未实现也从未验收的触控板双指平移与捏合缩放。

> **最终定性：** 现象为**系统 / 驱动层偶发故障**——故障期间触控板合成的 `wheel` 完全没有送达浏览器，重启电脑后全部恢复。**应用侧实现无缺陷，未做任何代码改动**（见「进度日志 2026-12-25 第三轮」）。原「处理器侧缺口」推断（`deltaMode` 归一化 / 小数 delta / `deltaY=0` 兜底 / `clampPanX` 居中）**未获实测支撑，全部不采纳**。

**排期：** 已关闭，不再阻塞阶段 F。`TEST_v0.2.md` 第 12 章「必须通过」中的 P01–P05 已实测通过，F1 的通过条件无需修订。

**背景：** 见「进度日志 2026-12-25 排查」记录。缺口成因是 `PRD_v0.1 §7` 未登记该项，阶段 J 核对时漏过——这是**文档登记缺口**，不是代码缺陷；本轮已通过 `PRD_v0.2 §7` / `UI_DESIGN §12.3` / `TEST 第 11 章` 补齐登记并完成验收。

#### G0 输入自检与现象定案（已完成 ✅）

- **依据：** 首轮实测 wheel 事件为 0，无法区分「测量环境问题」与「类别 0」。
- **涉及范围：** 仅临时探针（`apps/web/src/components/calendar/wheel-probe.ts`，已随本阶段结束删除）与人工操作，未动业务代码。
- **结论：**
  - [x] 自检通过：鼠标 `Ctrl + 滚轮`（140 条、`ctrlKey=true`）与普通滚轮（21 条、无 `ctrl`）均被记录 → **排除测量环境问题**。
  - [x] 重跑后确认：触控板双指滑动 / 捏合产生 **0 条** `wheel`。
  - [x] 定案为「类别 0：事件未到达页面」，成因锁定为「触控板不派发 `wheel`」；「指针不在页面」已由 `inViewport = 161/161` 排除。
  - [x] 判别依据：167 条事件 `deltaMode` 全为 `0`、`dx` 恒为 `0`、`dy` 恒为 `±100` → 全部是鼠标整档，无任何触控板式小数 / 斜向 delta。
  - [x] 结论已写入「进度日志」，G1 已按定案结果具体化。

#### G1 环境对照与定性（已关闭 —— 重启后现象消失，未执行即终止）

**原目的：** 把「操作系统 / 触控板驱动不向浏览器派发 `wheel`」与「Chrome 对该设备不派发 `wheel`」分开。

**终止理由：** 重启电脑后触控板双指滑动 / 捏合**全部恢复正常**（见「进度日志 2026-12-25 第三轮」）。现象消失即失去对照对象，`G1-1`（应用外对照页）/ `G1-2`（跨浏览器）/ `G1-3`（系统设置核查）三项**不补做**。

- **G1-1 应用外最小页面验证** —— 未执行（对照页 `apps/web/public/wheel-test.html` 已随探针一并删除）。
- **G1-2 跨浏览器对照** —— 未执行。
- **G1-3 系统设置核查** —— 未执行（重启后无需排查）。
- **验收标准：**
  - [x] 定性结论已写入「进度日志」：**系统 / 驱动层偶发故障，非产品缺陷**。
  - [x] 处置已按 G2「路径甲最小形态」完成：仅补一条排查提示，不新增降级 UI、不改代码。
  - [x] 未触发「应用侧」分支，故下方「G1-x 备选」**全部不启用**。

> **G1-x 备选（不启用）**：`deltaMode` 归一化（`1` 行 / `2` 页 → 像素）、小数 delta 累积（避免 `Math.round` 吃掉亚像素位移）、`deltaY === 0` 时按 `deltaX` 方向兜底、`clampPanX` 在 fit 模式下不强制居中。这四项**无任何实测支撑**，本轮明确**不改**；若未来在「事件确实到达」的机器上复现同类问题，再从此清单取用。

#### G2 定性后的处置（已完成 ✅ · 路径甲最小形态）

- **选定路径：** 路径甲（系统 / 驱动层问题，前端无法也无需修复），且取**最小形态**——不改代码、不加降级 UI。
- **实际处置：**
  - `TEST_v0.2.md` 第 11 章新增「故障排查提示」：触控板完全无响应而鼠标滚轮正常时，先排查系统触摸板设置与驱动状态（重启常可恢复），再怀疑应用。
  - `PRD §7` / `UI_DESIGN §12.3` / `TEST 第 11 章` 的待验项**全部勾选为通过**，不标注「受设备能力限制」（本机已实测可用）。
  - 未新增「工具栏缩放按钮」：该现象无稳定复现路径，缺乏功能改动依据；`Ctrl + 滚轮` 与触摸屏捏合已覆盖缩放入口。
- **验收标准：**
  - [x] 处置路径已选定并写入「进度日志」。
  - [x] `PRD_v0.2 §7`「v0.1 遗留缺口补验」4 项与 `UI_DESIGN §12.3` 5 项全部勾选。
  - [x] 探针清理：已删除 `apps/web/src/components/calendar/wheel-probe.ts` 与 `apps/web/public/wheel-test.html`，并回退 `CalendarCanvas.vue` 的三处改动；全仓无残留引用，`type-check` exit 0。