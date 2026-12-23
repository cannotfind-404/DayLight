# Daylight v0.1 开发计划（PLAN.md）

> **版本：** v0.1
> **状态：** 进行中（阶段 A、B、C、D 已完成；阶段 E 已完成（E1–E5）；阶段 F 已完成（F1–F6）；阶段 G 已完成（G1–G6）；阶段 H 已完成（H1–H2）；阶段 I 已完成（I1–I5）；阶段 J 已完成（验收核对 + J1/J2 补齐））
> **依据文档：** `AGENTS.md` / `docs/LIFE.md` / `docs/PRD_v0.1.md` / `docs/TECH_DESIGN.md` / `docs/UI_DESIGN.md`
> **核心目标：** 实现由年度日历 + 日记组成的、纯本地存储的个人生活记录应用，跑通 PRD §9 定义的核心闭环。

---

## 进度日志

> 每完成一个任务/阶段，在此追加一条记录：完成内容、验证结果与遗留问题。最新记录在最上方。

### 2026-12-23 阶段 J · 完成（验收核对 + J1/J2 补齐）

- **J 验收核对**：对照 `PRD §7`（功能验收）、`UI_DESIGN §11`（设计验收）、`TECH_DESIGN §19`（架构验收）三份清单逐项核对，绝大部分项已通过；发现两处缺口，均属 PRD 已要求但实现未覆盖的项——**J1 触控双指捏合缩放**与 **J2 窄屏适配**。另核对出「键盘 Focus 可见态未显式定制」一条，经核实实际已通过全局 `:focus-visible` 满足，撤回误判。
- **J1 双指触控缩放**：`apps/web/src/calendar/geometry.ts` 新增纯函数 `touchMidpoint` / `touchDistance`（中点作锚点、距离比作缩放因子），`geometry.test.ts` 补 3 项单测；`CalendarCanvas.vue` 实现完整触摸手势状态机——`touch-action: none` 接管视口手势，双指捏合以两指中心为锚点 `zoomAt` 并同步 `panBy`（边捏合边拖动），单指位移超 6px 阈值才接管平移、单指轻点不拦截 `click`（保留日期点选），`suppressMouseUntil` 时间窗屏蔽 touch 合成的 mouse 事件避免与鼠标拖拽重复；全部接入 `markInteracting()` 复用静止后重栅格化逻辑。用户浏览器复测通过。
- **J2 窄屏适配**：决策——右侧日记区改浮层 + 半透明遮罩，900px 断点，覆盖 375/768/900px，不新增复杂触屏手势或独立移动端导航。实现：`stores/calendar.ts` 新增 `selectionSeq` 点选序号 + `selectDateFromGrid()`（与 `selectedDate` 解耦，避免重复点已选日期 watch 不触发；程序化选中走原 `selectDate` 不弹浮层）；`CalendarCanvas` 日期格点击改走 `selectDateFromGrid`；`Sidebar` 新增 `compact` prop，窄屏收缩为图标导航；`AppShell` 用 `matchMedia('(max-width: 900px)')` 监听 `isNarrow`，窄屏 grid 固定 `64px 1fr`、分隔条隐藏、日记区改 `position: fixed` 右侧浮层（`width: min(380px, 85vw)`）+ 半透明遮罩，`watch(selectionSeq)` 窄屏下点日期打开浮层、连续切日期保持打开仅更新内容，关闭按钮 / 点遮罩关闭，回宽屏复位浮层状态。用户浏览器走查（375/768/900px）通过。
- **PRD 同步补充**：核对发现 PRD 未显式覆盖但已实现的功能，简洁补入 `docs/PRD_v0.1.md`——§3.1.4 触控手势补充（单指平移 / 轻点点选 / 双指捏合锚点）、新增 §4.5 响应式与窄屏适配、新增 §6.4 可访问性（`aria-label` + 焦点可见态），并在 §7 验收清单补 3 条对应勾选项；标记功能（§3.1.6）经核实 PRD 已完整覆盖，无需补充。
- **验证结果汇总**：web `vue-tsc --noEmit` ✓；web `vitest run` 43/43 ✓（geometry 由 22 增至 25）；`PRD §7` 全部 41 项验收清单已勾选通过。
- **遗留问题**：无。
- **下一步**：v0.1 全部阶段（A–J）已完成，`PRD §9` 核心闭环稳定可用；后续视用户决定是否进入收尾发布或下一个 MVP。

### 2026-12-23 阶段 I · 完成（I1–I5）

- **I1 核心闭环验证（API 级）**：编写并运行一次性走查脚本（测试日期 `2026-12-31`，用后即焚、自动清理全部 artifacts），覆盖 `PRD §9` 8 步 + 关键异常分支：同日重复创建拦截（`JOURNAL_ALREADY_EXISTS`）、文字 + 多图上传落盘、颜色标记 upsert、日历同时可见日记圆点与颜色标记、软删除后日历隐藏 / 回收站可见且附件数正确、标记与日记独立、恢复冲突拦截（`JOURNAL_RESTORE_CONFLICT`）、**重启持久化**（起第二个 server 进程读取同一数据目录，日记 / 标记 / 回收站均完整保留）、硬删除同步清理附件文件。**23/23 断言全部通过**，用户原有数据（3 篇日记 / 5 标记 / 1 附件）未受污染。浏览器 UI 手动走查由用户配合完成，全部通过（见下一条「走查修复」）。
- **I1 浏览器走查修复（B1/B2）**：走查发现两处问题并修复、用户复测通过——①**B1 调整中间区域宽度时缩放导致位移**：`setScale` 改 `scale` 时未锚定视口中心，宽度变化 → fit 缩放 → 视口中心画布坐标漂移（纵向）；新增几何纯函数 `zoomPanToAnchor`，`setScale` 改为缩放前后保持视口中心画布坐标不变（补 `geometry.test.ts` 3 项 + 新建 `stores/calendar.test.ts` 2 项）。②**B2 放大后文字模糊**：`.cal-canvas` 写死 `will-change: transform` 使整块画布被单一合成层位图拉伸；改为交互期（拖拽/滚轮/resize）动态挂载、静止 150ms 后移除，触发浏览器按当前 scale 重新栅格化文字。均经用户浏览器手测复测通过。
- **I2 后端业务规则单测**：盘点现有 72 个后端测试已覆盖「同日唯一 / 删除后圆点消失 / 附件随硬删除清理」；补缺口——新增 `apps/server/src/modules/journal-marker-independence.test.ts`（3 项：软删、硬删日记均不影响标记；删标记不影响日记）；`packages/contracts` 新增 `DateStringSchema` 原样透传断言（无时区 reinterpret，覆盖 I2「日期格式不被时区转换」）。后端累计 **75/75 通过**。
- **I3 前端关键逻辑单测（从零引入测试框架）**：`apps/web` 此前零测试。新增 `apps/web/vitest.config.ts`（node 环境，注入 `@` 与 `@daylight/contracts` 别名）与 `package.json` 的 `test` 脚本；vitest 复用根 hoisted 依赖，未新增安装。新增 `src/calendar/geometry.test.ts`（19 项：视觉模型常量锁定 + 坐标 / 渲染窗口不变量）与 `src/calendar/dates.test.ts`（16 项：`parseDate` 纯正则无时区、`todayStr` 本地时区、`buildMonthGrid` 42 格恒定 / 跨年填充正确）。随后为 B1/B2 新增 `zoomPanToAnchor` 3 项 + 视口锚定 store 2 项。前端累计 **40/40 通过**，`vue-tsc --noEmit` 类型检查干净。
- **I4 类型检查与构建**：根 `npm run type-check`（contracts + server + web）全绿；根 `npm run build`（server `tsc` + web `vue-tsc --noEmit` + `vite build`）成功，exit 0。
- **I5 异常与持久化**：重启持久化在 I1 中已用新进程读取验证；附件文件缺失 / 存储读取异常的错误处理与日志可观测性已由 `attachment.service` 13 项单测覆盖（含「文件已缺失不抛错」「非 ENOENT 存储异常透传并记录 error 日志」），不静默空白。
- **验证结果汇总**：contracts 31/31 ✓；server 75/75 ✓；web 40/40 ✓；根 `type-check` ✓；根 `build` ✓。
- **遗留问题**：无。
- **下一步**：进入阶段 J 验收（对照 `PRD §7` / `UI_DESIGN §11` / `TECH_DESIGN §19` 逐项核对）。

### 2026-12-23 阶段 H · 完成（Settings 占位 H1 + 三栏宽度调整 H2）

- **H1 Settings 占位页**：合约新增 `SystemInfoSchema`（appName / version / dataDir）并导出；后端 `createApp` 增加 `dataDir` 入参，新增 `GET /api/v1/system/info` 统一返回（版本用常量 `0.1.0`，与 package.json 对齐）；前端新建 `api/system.ts`，**重写** `SettingsView.vue`（移除原 E5 组件预览演示），改为展示应用名 / 版本 / 数据目录路径三行信息，带加载态与失败兜底（notice + 重试）。不实现任何具体设置功能。
- **H2 三栏宽度可调整**：`AppShell.vue` 由 CSS token 固定列宽改为响应式 px（inline `gridTemplateColumns`），侧栏右缘与日记区左缘各加一条 6px 命中区分隔条，`mousedown` 启动拖拽、`mousemove` 实时改宽（带 min/max 钳制）、`mouseup` 结束；拖拽期间给 body 加 `resizing` 类全局禁选 + 固定 `col-resize` 光标。范围：侧栏 180–320（默认 220）、日记区 280–560（默认 380），对齐 `UI_DESIGN §4.2`。宽度**仅本会话有效**（按用户决定不持久化）；回收站路由隐藏日记区及其分隔条。
- **H2 `isFitMode`「默认跟随 + 介入锁定」**（`UI_DESIGN §8.3`）：`calendar.ts` 新增 `isFitMode`（默认 true）；`setViewport` 在 fit 模式下按新宽度 `setScale(fitScale())` 实时适配（上限 1），非 fit 模式仅 clampPanX；`zoomAt` 置 false（用户主动缩放即锁定）；`resetView` 置 true 并居中今天。纵向始终不响应，`panY / selectedDate` 在宽度变化中保持不变 → 日历状态不被重置。拖三栏 → 画布 `ResizeObserver` 触发 `setViewport` → fit 模式实时 re-fit。
- **用户决策记录**：①系统信息走统一端点返回；②数据目录展示绝对路径，后续 MVP 按需调整；③上下限范围接受；④宽度不持久化；⑤左右两侧均可调。
- **验证结果**：`contracts build` ✓；`server type-check` ✓ + `server test` 72/72 ✓；`web vue-tsc --noEmit` ✓；`web vite build` ✓（无打包错误）。
- **遗留问题**：浏览器端到端手动走查（拖拽手感、isFitMode 实时适配/锁定/重置的真实行为、Settings 信息展示）留待阶段 I1；前端单元测试按既定取舍暂未引入。
- **下一步**：阶段 I 集成联调与测试（I1–I5）。

### 2026-12-23 阶段 G · 完成（日记面板 G1–G6）

- **批次拆分**：批次1（API 层 + 全局 notice + 面板骨架 + 标记操作 + 空状态）→ 批次2（文字编辑、800ms 防抖自动保存、空日记清理、删除确认）→ 批次3（图片附件 + 回收站 UI），每步跑 type-check，问题定位最小化。
- **合约扩展（最小侵入）**：`packages/contracts` 新增 `JournalDetailSchema`（= `Journal` + `attachments: Attachment[]`）并从 index 导出；不动现有 `Journal` / `RecycleBinJournalItem`，已有测试不受影响。后端 `getByDate` 改为返回 `JournalDetail`，复用已注入的 `attachmentRepo.findByJournalId` 拼装，未新增 Repository 方法。
- **空日记判定（核心规则，用户确认）**：前端 `isEffectivelyEmpty()` = 正文 trim 为空 **且** 无附件 → 视作没有日记，自动软删除（日历圆点消失）；只要有附件即视作有日记，正文可留空。后端仅按 `deleted_at IS NULL` 判存在，故前端必须保证不残留空日记——这是日历标记正确性的关键。
- **图片上传失败清理**：无日记时选图先建临时空日记再上传；上传成功 → 保留（视作有日记）；失败 → notice「图片上传失败」，若该篇是刚建的空日记则软删 + 彻底删除清理，避免污染日历与回收站；已有正文则保留。删除最后一张附件后若正文也空，自动软删清空。
- **全局 notice**：新建 `stores/notice.ts` + `components/base/BaseToast.vue`（挂载于 `App.vue`，右上角堆叠、3s 自动消失、点击可关）；保存/上传/删除/标记/回收站失败均有 notice（含用户要求的「保存失败」）。
- **标记「无」**：`MarkerPanel.vue` 5 色马卡龙 + `∅`「无」色块，点击调 `deleteDateMarker` 取消，失败 notice。
- **回收站 UI**：新建 `views/RecycleBinView.vue`（参考 `ui-mockup.html`：卡片列表、醒目日期、正文单行截断、meta 显示删除时间+附件数、项内「恢复/彻底删除」、空状态）；`router` 加 `/recycle-bin`，`Sidebar` 加入口；`AppShell` 在该路由隐藏右侧日记区让列表占满主区域。恢复跳回原日期并重拉标记，冲突（`JOURNAL_RESTORE_CONFLICT`）notice 提示不覆盖；彻底删除二次确认。
- **验证结果**：`contracts build` ✓；`server type-check` ✓ + `server test` 72/72 ✓；`web vue-tsc --noEmit` ✓（批次 1/2/3 分别通过）。
- **遗留问题**：前端浏览器端到端手动走查（图片上传/预览真实行为、防抖保存落盘、空日记清理、日历圆点联动）尚未在真实浏览器执行，按用户决定留待阶段 I1；前端单元测试按既定取舍暂未引入。（注：缩略图方形 + cover 的样式已对齐 ui-mockup，并已将 `UI_DESIGN §7.3` 改为以 mockup 为准。）
- **下一步**：阶段 H（Settings 占位 + 三栏宽度调整）→ 阶段 I 集成联调。

### 2026-12-23 阶段 F · F6 完成（标记显示，M1–M3）

- **范围决策（已与用户确认）**：F6 收敛为「标记显示 + 后端日记日期列表接口」；手动颜色标记的「添加/修改/删除」操作入口放在右侧编辑栏顶部「标记」tab，随阶段 G 实现（新增 G6）；关键字标记（`临时prd1.0.md`）推迟到第二个 MVP。日记存在标记为底部深墨色小圆点 `--color-text`（`#292824`）；手动颜色标记为荧光笔颜色背景（选中态改用 Accent 粗描边，避免覆盖颜色背景）。右侧 tab 顺序「标记」在前、「日记」在后，默认选中「日记」。
- **M1 后端日记日期列表接口**：`JournalService.listExistingDates(from?, to?)`（复用 Repository 已实现的 `findExistingDates`，默认 `0000-01-01`~`9999-12-31`）；新增路由 `GET /api/v1/journals/dates?from=&to=`（置于 `/:date` 之前避免被 `DateStringSchema` 拦截）；contracts 新增 `JournalDatesQuerySchema` / `JournalDatesQuery`。
- **M2 前端数据层**：新增 `api/journal.ts`（`listJournalDates`）与 `api/date-marker.ts`（`listDateMarkers`，仅读取，添加/删除留 G6）；`stores/calendar.ts` 增加 `journalDates`（Set）与 `dateMarkers`（Map<date, MarkerColor>）状态，`loadMarkers()` 按 `renderYears` 反推年份范围请求、范围只扩不减、已覆盖跳过、递增序号丢弃过期响应；`watch(renderYears)` 自动触发加载。
- **M3 日历渲染**：MonthCard 日期格渲染两种标记——颜色标记以荧光笔背景呈现（`--mark-*` 低饱和度色，date -> color 映射）；日记存在标记为底部深墨色小圆点（`--color-text`）。选中态由 Accent 背景改为 Accent 粗描边（不填充背景），避免覆盖荧光笔背景；today 保留柔和高亮 + 加粗。props 传递链 CalendarCanvas → YearBlock → MonthCard 新增 `journalDates`/`dateMarkers`；同步修订 `UI_DESIGN §2.3/§6.1/§6.3/§6.4/§6.5` 与本计划 F6/G6 描述。
- **验证结果**：`npm run build -w @daylight/contracts` 后三个工作区 `type-check` 通过；`npm run test -w @daylight/server -- src/modules/journal` 33 个测试全部通过（journal.service 由 22 增至 23，新增 `listExistingDates` 范围过滤 + 软删除排除用例）；`npm run type-check -w @daylight/web` 通过。
- **下一步**：进入阶段 G（Journal 面板）。

### 2026-12-23 阶段 F · F1–F5 完成（纵向连续多年画布）

- **内容**：按收敛后的「多年连续纵向画布」模型实现年度日历，对应 `PRD §3.1`、`UI_DESIGN §6`、`TECH_DESIGN §3.1`。开工前先更新了 `docs/PRD_v0.1.md`（3.1.1 布局、3.1.3 导航）、`docs/UI_DESIGN.md`（6.1 布局与几何）、本计划（阶段 F 重拆为 F1–F5）。
  - **F1 几何与坐标模型**：新建 `apps/web/src/calendar/geometry.ts`，锁定全部固定尺寸（年块 1008×1474、stride 1546、月卡 320×336、日期格 40、年月间距 24 等）与纯函数 `yearTop / yearCenterCanvasY / canvasYToYear / renderYearRange`；`injectGeometryCssVars()` 在 `main.ts` 注入 `:root` CSS 变量，JS 与 CSS 读同一份值。新建 `apps/web/src/calendar/dates.ts`（本地时区日期工具 + 固定 6×7 月历网格，保证月卡高度恒定）。
  - **F2 画布视口与渲染窗口**：`CalendarCanvas.vue` 视口 `overflow:hidden` + 画布 `transform: translate(panX,panY) scale(scale)`（origin 0 0）；年块绝对定位，`top = yearTop(year)`；`renderYears` 由 `panY/scale/视口高` 反推连续区间并带 ±1 年缓冲，Vue keyed v-for 自动回收远离视口的节点 → DOM 有上界（约 3000 节点，不随拖动累积）；首次进入测量视口后把今天所在年块居中。
  - **F3 缩放与平移（桌面端）**：`stores/calendar.ts` 重构为视口状态模型。Ctrl+滚轮缩放（焦点跟随指针，`zoomAt` 反算新 pan），普通滚轮纵向平移，鼠标拖动平移；`scale` 钳制 `[0.25, 4]`，`panX` 横向边界钳制保证年块始终部分可见；状态存 Pinia，切换右侧内容不重置。
  - **F4 年份导航与回到今天**：`goToPrevYear / goToNextYear / goToToday` 用 `requestAnimationFrame` 逐帧缓动 `panX/panY`（不用 CSS transition），`renderYears` 每帧跟随实时 panY 重算，从构造上保证动画经过区域无空白；上/下一年取当前中心年份 ±1 定位、不改变选中日期；拖动/滚轮取消进行中的 tween。
  - **F5 日期状态与选择**：`MonthCard.vue` 渲染普通 / 非本月 / 今天 / 选中四种可组合状态（今天+选中用描边保留信息），点击选中；`AppShell.vue` 右侧日记占位联动显示选中日期；选中状态独立于缩放与画布位置。
- **验证结果**：`@daylight/web` `npm run type-check` 全过；`npm run build` 通过（CSS 11.03kB / JS 213.70kB）；dev 服务器 `http://localhost:5173/` 启动后浏览器无报错。期间临时加过调试浮层验证渲染年数恒定，确认后已移除。
- **性能结论（实际验证）**：默认视口下渲染约 3 年；缩放至 0.25（最小）时最多约 5–6 年，DOM 上界约 3000 节点，长期拖动不增长。未承诺 60fps，桌面端拖动/缩放实测流畅。
- **遗留问题**：F6 标记显示与操作（日记标记 + 手动颜色标记）尚未实现，依赖后端日记/DateMarker 数据，留待 F6 与阶段 G 联动推进；触屏手势按约定暂不纳入 MVP。
- **下一步**：F6 标记显示与操作（对接 Journal / DateMarker 数据），随后进入阶段 G 日记面板。

### 2026-12-23 阶段 E · 完成（前端基础设施 E1–E5）

- **内容**：从零搭建前端骨架，对应 `UI_DESIGN §4/§5`、`TECH_DESIGN §3.1`，以 `ui-mockup.html` 为视觉基准：
  - **E1 设计 Tokens**（`apps/web/src/styles/tokens.css` / `reset.css` / `global.css`）：颜色 9 项 + 标记色 5 项 + danger 软底/遮罩语义色、系统字体栈、字体层级 6 档、间距 7 档、圆角 4 档、阴影 3 档 + focus-ring、三栏初始尺寸；组件内零硬编码颜色/尺寸。`main.ts` 引入全局样式，整体背景 `#F7F5F0`。
  - **E2 布局与路由**：`src/router/index.ts`（日历 `/` 默认 + `/settings` 占位，createWebHistory）；`src/layouts/AppShell.vue` 三栏 grid（`220px 1fr 380px`，跨路由持久存在）+ `Sidebar.vue`（仅 Calendar / Settings 入口，回收站留待 G5）；`CalendarView.vue` / `SettingsView.vue` 占位。
  - **E3 API Client**（`src/api/client.ts` + `error.ts`）：`request<T>` 自动解包 `ApiResponse<T>`，`success:false`、HTTP 非 2xx 或网络异常均抛 `ApiError{code,message,status}`；`http.get/post/put/patch/delete` 便捷方法；类型来自 `@daylight/contracts`。侧栏底部接入 health 指示作为集成验证。
  - **E4 Pinia Stores**：`main.ts` 接入 `createPinia()`；`src/stores/calendar.ts`（viewYear / selectedDate / scale + 导航与选中方法，纯 UI 状态）、`src/stores/journal.ts`（current / loading 占位）。日历视图加最小交互，验证切换路由不重置状态。
  - **E5 基础组件**（`src/components/base/`）：`BaseButton`（primary / secondary / ghost / danger + disabled）、`BaseIconButton`、`BaseInput`（v-model + focus 环）、`BaseDialog`（Teleport + Esc / 点遮罩关闭 + footer 插槽）、`BasePopover`（trigger 插槽 + 点外部关闭）；集成 `lucide-vue-next`。Settings 页放组件预览区便于对照 mockup 验收。
  - 新增 `@` 路径别名（vite.config + tsconfig paths）；新增运行时依赖 `pinia@^4`、`vue-router@^4`、`lucide-vue-next@^0.577`（vue-router 用 v4 以兼容项目 vite 6，v5 要求 vite 7）。
- **验证结果**：三个工作区 `npm run type-check` 全过；`npm run build`（web）通过（CSS 产物 8.88kB）；`npm test` 后端 **101 个测试（8 文件）全部通过**，未破坏已有功能；`http://localhost:5173/api/v1/health` 经 vite 代理返回 `success=True`，侧栏 health 点变绿。
- **过程修正**：`npm install vue-router` 默认拉到 v5.7.6，其 peer 要求 `vite ^7.3.0 || ^8` 与项目 vite 6 冲突；改用 `vue-router@^4`（Vue 3 稳定版，兼容 vite 6），不升级 vite 以控制改动范围。
- **决策与取舍**：E 阶段暂不引入前端单测基建（vitest + @vue/test-utils + jsdom），验证以 type-check + build 为主；待 F 阶段有真实日历交互逻辑时再评估是否需要前端单测。该取舍已与用户确认。
- **遗留问题**：无。`CalendarView` 的 `todayStr` 日期工具、Settings 页的组件预览区均为临时占位，F / G 阶段实现真实功能时替换 / 移除。
- **下一步**：阶段 F 年度日历（F1 渲染 / F2 状态与导航 / F3 缩放平移 / F4 标记）。

### 2026-12-23 阶段 D · D7 完成（回收站 API）

- **内容**：实现回收站三个 HTTP 端点，复用 D5 已实现的 `JournalService.hardDelete`，未改动已验收的 Repository / FileStorage 接口：
  - **错误类**（`shared/errors.ts` 新增 `JournalRestoreConflictError`）：code=`JOURNAL_RESTORE_CONFLICT`，HTTP 409。因为 `repo.restore` 在目标日期已有活跃日记时抛的是通用 `UniqueConstraintError`，由 service 层映射为约定的业务错误码。
  - **Service 层**（`journal.service.ts` 新增 `listRecycleBin()` / `restore(id)`）：`listRecycleBin` 调 `repo.findDeleted()`（已按 `deletedAt` 倒序）并对每条调用 `attachmentRepo.countByJournalId` 拼装 `attachmentCount`；`restore` 捕获 `UniqueConstraintError` → 抛 `JournalRestoreConflictError`，`repo.restore` 返回 false（日记不存在或未被删除）→ 抛 `NotFoundError`（404），恢复成功后重新查 `findById` 返回 contract 形态。
  - **路由层**（新建 `recycle-bin.routes.ts`，挂载于 `/api/v1/recycle-bin`）：`GET /journals` 列表、`POST /journals/:id/restore` 恢复、`DELETE /journals/:id` 彻底删除（复用 `service.hardDelete`）；路径参数均经 `parseOrThrow(IdSchema)` 校验（非法 UUID → 400）；响应 `ok(...)` 与现有路由一致。
- **测试**：`journal.service.test.ts` 新增 6 个用例（文件内由 16 增至 22）：回收站为空；列表仅含已删除日记、附件计数正确、按删除时间倒序；恢复后回到活跃查询并移出回收站；目标日期冲突抛 `JournalRestoreConflictError` 且不覆盖现有日记；恢复不存在 / 活跃日记抛 `NotFoundError`。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 **101 个测试（8 个文件）全部通过**（较 D6 的 95 新增 6）；`npm run build`（server + web）通过。
- **HTTP 实测**（临时数据目录 + 端口 4011 启动服务，`curl.exe` 验证 32 项断言，全部通过）：创建日记→上传附件→软删除；回收站列表返回 1 条且 `attachmentCount=1`、`deletedAt` 非空；恢复成功后 `deletedAt` 归零、回收站为空；同日再建 J2 后恢复 J1 → 409 且 `error.code=JOURNAL_RESTORE_CONFLICT`，J1 仍在回收站、J2 仍活跃；彻底删除 J1 → 200 且附件物理文件被清理（附件目录文件数为 0）；对活跃日记 J2 彻底删除 → 404 且 J2 未被删；对合法但不存在的 UUID 恢复/彻底删除 → 404。验证后停服务、删除临时脚本与临时数据，未污染真实数据与仓库。
- **过程修正**：首次 e2e 脚本因 PowerShell 把 JSON 内的双引号吃掉、`POST /journals` 收到非法 body 返回 500，导致后续全部级联失败；改用 `--data-binary @file` 传递 JSON body 后通过。另：原脚本用 `nonexistent` 作为「缺失 ID」，被 `IdSchema` 拦截为 400 属预期行为，改用合法 UUID 才验证到 404。
- **遗留问题**：无。阶段 D 全部完成。
- **下一步**：阶段 E 前端基础设施（三栏布局骨架 / design tokens / API client / 状态管理 / 基础组件）。

### 2026-12-22 阶段 D · D6 完成（附件访问端点）

- **内容**：新增 `GET /api/v1/attachments/:id` 附件读取端点，严格遵循用户确认的 6 项要求，未扩大改动范围：
  - **Storage 层错误分类**（`local-file-storage.ts` 的 `get`）：由「`existsSync` + `readFileSync`」改为 `try/catch` 包裹 `readFileSync`；仅 `isNotFoundError`（ENOENT）时返回 `null`，其余读取异常（权限不足 / 磁盘 IO 等）抛出 `StorageError`（→ 500），不统一转 404。
  - **Service 层**（`attachment.service.ts` 新增 `read(id)`）：记录不存在 → `NotFoundError`（404）；记录存在但物理文件缺失 → `warn` 日志 `attachment_file_missing_on_read` + `NotFoundError`（404）；其他存储读取异常 → `error` 日志 `attachment_file_read_failed`（含 `id`/`filePath`/`reason`，不含正文等隐私）+ 原样透传（500）。
  - **路由层**（`attachment.routes.ts` 新增 `GET /:id`）：`parseOrThrow(IdSchema, req.params.id)` 校验 UUID（非法 ID → 400）；路径越界防护复用 `LocalFileStorage.resolveSafeAbsolutePath`，不新增路径正则或重复校验；响应头按用户要求：`Content-Type` = DB 记录的 `attachment.mimeType`、`Content-Length` = 实际返回数据的字节长度、`X-Content-Type-Options: nosniff`；`res.send(Buffer)` 返回二进制。
- **测试**：`attachment.service.test.ts` 新增 4 个 `read` 用例（总 13）：正常返回文件数据与 DB mime type；不存在附件抛 `NotFoundError`；记录存在但文件缺失抛 `NotFoundError` 并记 `warn`；非 ENOENT 存储错误透传并记 `error`（新增 `ThrowingReadStorage` 测试桩）。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 95 个测试（8 个文件，attachment service 由 9 增至 13）全部通过；`npm run build` 通过。
- **HTTP 实测**（临时数据目录 + 端口 3096 启动服务，`curl.exe` 验证 7 项）：创建日记→上传附件成功（filePath/mimeType 正确）；`GET /attachments/:id` → 200 且 `Content-Type: image/png`、`Content-Length: 13`（与实际字节一致）、`X-Content-Type-Options: nosniff`，body 13 字节与上传内容逐字节一致；非法 ID（非 UUID）→ 400；合法但不存在 UUID → 404；编码路径穿越（`..%2F..%2F..%2Fwindows%2Fwin.ini`）→ 400 拒绝；手动删除物理文件后（记录存在、文件缺失）→ 404。验证后停服务、清理临时数据，未污染真实数据。
- **遗留问题**：无。附件访问仅返回附件记录对应的物理文件，无 `inline`/`attachment` 的 `Content-Disposition` 策略需求（按原方案未引入）；D7 回收站 API 为下一阶段。
- **下一步**：D7 回收站 API（列表 / 恢复 / 彻底删除，含彻底删除时的附件清理端到端验证）。

### 2026-12-22 阶段 D · D5 完成（彻底删除日记的附件清理）

- **内容**：在 `JournalService` 新增 `hardDelete(id)`，落实「只有已软删除的日记才能被彻底删除，且彻底删除时联动清理附件记录与物理文件」，未修改任何已验收的 Repository / FileStorage / 路由：
  - **目标约束**：用 `findByIdIncludingDeleted` 取日记；查不到 → `NotFoundError`（404）；查到但 `deletedAt === null`（正常未删除日记）→ 同样 `NotFoundError`（404），即正常日记必须先软删除进回收站才能彻底删除，避免误删。
  - **清理顺序**：先 `attachmentRepo.findByJournalId` 捕获所有附件的 `filePath`（删库前抓引用），再 `attachmentRepo.deleteByJournalId` 删附件记录、`repo.hardDelete` 删日记行，最后遍历 `fileRefs` 逐个 `storage.delete`。DB 删除（附件记录 / 日记行）失败正常抛出、不被吞掉。
  - **批量清理失败策略**（不阻断）：`storage.delete` 返回 `false`（文件不存在）→ 记 `warn` 日志 `journal_hard_delete_attachment_file_missing`，视为清理完成；其他异常 → 记 `error` 日志 `journal_hard_delete_attachment_file_delete_failed`（含 `journalId` / `attachmentId` / `filePath` / `reason`，不含日记正文等隐私内容），不抛出。DB 删除成功后即使部分物理文件清理失败，service 仍返回成功（代表 DB 删除成功，文件残留靠日志排查）。
  - **依赖注入扩展**：`JournalService` 构造函数新增注入 `JournalAttachmentRepository` + `FileStorage`；`app/index.ts` 装配顺序调整为先建 `attachmentRepo` / `attachmentStorage` 再注入 `JournalService`（属必要装配变更，D2 已验收的 journal 路由行为不变）。
  - **不暴露 HTTP 端点**：按确认的方案 A，彻底删除端点留到 D7（回收站 API），D5 仅 service 层 + 单测；端到端 curl 验证留待 D7 一并完成。
  - **软删除保留附件**：D2 已验收行为未改动，本阶段仅在单测中加断言锁定（`softDelete` 后附件记录与物理文件均仍在）。
- **测试**：`journal.service.test.ts` 新增 7 个用例并适配新构造函数（引入临时目录 + `LocalFileStorage` + `DrizzleJournalAttachmentRepository`）：
  1. 软删除后附件记录与物理文件仍保留；
  2. 彻底删除后日记行、附件记录、全部物理文件均被清理（`countFiles === 0`）；
  3. 彻底删除不存在的日记 → `NotFoundError`；
  4. 彻底删除未软删除的正常日记 → `NotFoundError`，且日记与附件不受影响；
  5. 物理文件已缺失时彻底删除成功并记 `warn`（spy `logger.warn`，断言字段含 `journalId`/`attachmentId`/`filePath`）；
  6. `storage.delete` 抛错时彻底删除不抛出、记 `error`，且日志字段不含日记正文（防泄露）；
  7. DB 删除（`hardDelete`）失败时原始错误正常传播，日记行仍在。
  - 日志断言改为直接 spy `logger` 单例方法（比 spy `console` 稳健，避免 vitest 对 console 的拦截），并在断言完成后才 `mockRestore`（restore 会清空 `mock.calls`）。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 91 个测试（8 个文件，journal service 由 9 增至 16）全部通过。
- **遗留问题**：无。彻底删除的 HTTP 端点（回收站清除入口）在 D7 实现；届时再做端到端 curl 验证 D5 的清理行为。
- **下一步**：D6 附件访问端点（`GET /api/v1/attachments/:id` 返回图片，含路径校验防任意文件访问）。

### 2026-12-22 阶段 D · D4 完成（Attachment API）

- **内容**：按「微步骤 + 每步测」推进，严格遵循用户确认的 7 项要求，实现附件上传/删除 API，保持与 D2/D3 一致的 Router → Service → Repository 分层：
  - **依赖引入（A）**：`apps/server` 新增运行时依赖 `multer` 与开发依赖 `@types/multer`；采用 `memoryStorage`。Multer 自身设置 `limits.fileSize = MAX_FILE_SIZE`（与 `FileStorage` 的 10MB 限制对齐，避免超大文件先入内存再被拒），并限制单次请求只能上传一个文件（`upload.single('file')`）。
  - **contracts 扩展**：`packages/contracts/src/attachment.ts` 新增 `CreateAttachmentRequestSchema`（`{ journalId: IdSchema }`）校验 multipart 文本字段，与 `AttachmentSchema` 一并从 `index.ts` 导出。
  - **Service 层**（`src/modules/attachment/attachment.service.ts`）：构造注入 `JournalAttachmentRepository` + `FileStorage` + `JournalRepository`。
    - `upload`：先校验关联 Journal 存在且未被软删除（不存在或已删除均抛 `NotFoundError` → 404，要求 C）；`storage.save` 成功后写 DB；DB 写入失败时**回滚删除刚保存的文件**，清理失败仅记 `error` 日志、保留并抛出原始 DB 错误（不被补偿错误覆盖，要求 E）。
    - `delete`：先删 DB 记录再删物理文件；物理文件不存在（ENOENT）视为清理成功、DB 记录仍删除并记 `warn` 日志；其他文件删除异常抛出（要求 F）。
  - **路由层**（`src/modules/attachment/attachment.routes.ts`）：统一使用 multipart 字段 `file` 与 `journalId`（要求 D）。multer `fileFilter` 复用 `ALLOWED_IMAGE_MIME_TYPES` 做类型前置校验；`MulterError`（超限/缺文件等）统一捕获转为 400 `ValidationError`。`POST /` 接收 `file`+`journalId` → 201，`DELETE /:id` → 200；路径参数与 `journalId` 走 contracts Zod 校验，失败统一 400。
  - **App 装配（G）**：`createApp` 签名扩展为 `createApp(db: AppDatabase, attachmentsDir: string)`，由 app 层装配 `LocalFileStorage`、`AttachmentService`（复用已有的 `journalRepo` 实例校验 journal）并挂载 `/api/v1/attachments`；`src/index.ts` 传入 `paths.attachmentsDir`。
  - **未引入 supertest（B）**：HTTP multipart 行为通过手工 `curl.exe -F` 请求验证，业务规则与失败回滚由 service 单测覆盖。
  - **未重写已验收代码**：`LocalFileStorage` / `Repository` / 既有错误处理均原样复用；未发现现有实现无法满足要求的情况。
- **测试**：新增 `attachment.service.test.ts`，9 个用例覆盖：上传持久化（DB 记录 + 物理文件）、Journal 不存在/已软删除拒绝（404）、不支持类型拒绝、超限拒绝、删除语义（DB+文件均清理）、物理文件已缺失仍删除成功（仅 warn）、DB 写入失败时文件回滚（无孤立文件）。测试用独立临时目录，`beforeEach` 清空保证隔离。
- **HTTP 验证**：临时数据目录 + 端口 3097 启动服务，`curl.exe -F` 实测 14+ 项：上传成功→201（含正确 filePath/mimeType/fileSize，物理文件落盘）、非图片类型→400、超限（10MB+1）→400、无 file→400、坏 journalId 格式→400、关联不存在/已软删除 journal→404、删除→200（物理文件同步消失）、重复删除→404、坏 id 格式→400、合法但不存在的 uuid→404。验证后停服务、清理临时脚本，未污染真实数据。
  - 顺带确认：`IdSchema` 的 Zod uuid 校验会拒绝变体位非法的字符串（如 `1111...`），属 D1 既定正确行为，非 D4 问题。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 84 个测试（8 个文件，含新增 9 个 attachment service 用例）全部通过。
- **遗留问题**：无。附件访问端点（D6）与彻底删除时的附件清理（D5/D7）在后续阶段实现；当前 `DELETE /attachments/:id` 仅覆盖单附件删除。
- **下一步**：D5 彻底删除日记的附件清理（软删除保留附件，彻底删除才清理记录与物理文件，含不一致日志）。

### 2026-12-22 阶段 D · D3 完成（DateMarker API）

- **内容**：实现 DateMarker 的 3 个 HTTP API 与 service 层，保持与 D2 一致的 Router → Service → Repository 分层：
  - **Service 层**（`src/modules/date-marker/date-marker.service.ts`）：构造注入 `DateMarkerRepository`，暴露 `findByRange(from?, to?)` / `upsert(date, color)` / `deleteByDate(date)`；显式 domain → contract 映射（不直接返回 Drizzle 结果，遵守 `TECH_DESIGN §8.1`）；`deleteByDate` 对不存在标记抛 `NotFoundError`（404）。
  - **范围查询**：`from`/`to` 均可选。因已验收的 `findByRange(from, to)` 两参数必填（不修改 Repository），在 service 层用边界值填充缺失参数：`from` 缺省 `'0000-01-01'`、`to` 缺省 `'9999-12-31'`。两者均为合法 `YYYY-MM-DD` 格式（通过 `DateStringSchema` 正则校验），且 ISO 日期的字典序等于时间序，传给 drizzle `between()` 做字符串比较无冲突。都不传 = 全量，只传一边 = 单边过滤。
  - **路由层**（`src/modules/date-marker/date-marker.routes.ts`）：`GET /`（`DateMarkerQuerySchema` 校验查询参数）、`PUT /:date`（`DateStringSchema` + `UpsertDateMarkerRequestSchema`，统一返回 200，不区分创建/更新）、`DELETE /:date`（404 on missing）。校验失败统一走 `errorHandler` 返回 400。
  - **App 装配**：`app/index.ts` 挂载 `/api/v1/date-markers`，与 journal 路由并列。
  - **类型映射细节**：domain `DateMarker.color` 是 `string`（DB 层宽松，不约束枚举），contract 要求 `MarkerColor` 枚举。因所有写入均经路由层 Zod 校验，存库值必然合法，故在 service 映射边界做 `m.color as MarkerColor` 断言——不放宽 contract、不修改已验收的 Repository，是标准的边界断言。
- **测试**：新增 `date-marker.service.test.ts`，9 个用例覆盖：upsert 创建/同日期更新（id 不变）、findByRange 无参（默认边界全量）/双边/仅 from/仅 to/无匹配空数组、deleteByDate 成功与 `NotFoundError`。沿用 `TestDatabase` 单实例模式。
- **HTTP 验证**：临时数据目录 + 端口 3098 启动服务，`Invoke-RestMethod` 实测 14 项：GET 无参→空数组、PUT 创建/更新（同 id、updatedAt 变化）、GET 范围/单边过滤正确、DELETE→200、重复删除→404、坏日期/坏 color/坏查询参数→400。验证后清理临时目录，未污染真实数据。
- **独立性验证**：标记与日记完全独立由 schema 设计保证（`date_markers` 表无 journal 外键、无级联）；curl 中所有标记均在无对应日记的情况下创建，验证「无日记也可有标记」。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 75 个测试（新增 9 个 date-marker service 用例）连续 2 轮全部通过。
- **遗留问题**：无。所有验收项已勾选。
- **下一步**：D4 Attachment API（`POST` 上传文件 → 校验 → 存文件 → 写 DB 元数据 → 关联 journal；`DELETE` 删 DB + 删物理文件）。需评估是否引入 `supertest`/`multer` 等依赖（D2 时商定 D4 统一评估）。

### 2026-12-22 阶段 D · D2 完成（Journal API）

- **内容**：实现 Journal 的 4 个 HTTP API 与 service 层业务规则，按「微步骤 + 每步测」推进：
  - **错误码**：`packages/contracts` 新增 `JOURNAL_ALREADY_EXISTS`；`apps/server/src/shared/errors.ts` 新增 `JournalAlreadyExistsError`（HTTP 409）。
  - **Service 层**（`src/modules/journal/journal.service.ts`）：构造注入 `JournalRepository`，暴露 `getByDate` / `create` / `update` / `softDelete`；`create` 先查 `findByDate`，存在即抛 `JournalAlreadyExistsError`，并捕获 repo 层 `UniqueConstraintError`（并发兜底）同样转为该错误；显式做 domain → contract 映射（不直接返回 Drizzle 结果，遵守 `TECH_DESIGN §8.1`）；`update` / `softDelete` 对不存在或已删除日记抛 `NotFoundError`（404）。
  - **路由层**（`src/modules/journal/journal.routes.ts`）：`GET /:date`、`POST /`、`PATCH /:id`、`DELETE /:id`；用 contracts 的 Zod schema + `parseOrThrow` 校验路径参数与 body（校验失败统一走 `errorHandler` 返回 400）；返回统一 `ok()` / `fail()` 格式；`GET` 无日记返回 `200 + data:null`，`POST` 成功返回 201。
  - **App 装配**：`createApp` 改为 `createApp(db: AppDatabase)`，在 app 层组装 Repository → Service → Router 并挂载到 `/api/v1/journals`；`src/index.ts` 传入 db。不引入 DI 框架。
- **测试**：新增 `journal.service.test.ts`，9 个用例覆盖：正常读写、重复创建抛 `JOURNAL_ALREADY_EXISTS`、软删除后同日期可再创建、软删除后普通查询不可见、`update`/`softDelete` 对不存在与已删除日记抛 `NotFoundError`。service 层单测 + 真实内存库（`TestDatabase` 单实例模式）。
- **HTTP 验证**：用临时数据目录 + 临时端口（3099）启动服务，`Invoke-RestMethod` 实测全部端点：GET 空→200/null、POST→201、重复→409、PATCH→200（updatedAt 变化）、DELETE→200、删除后再查→200/null、重复删除/编辑已删除→404、坏日期/坏 uuid→400。验证后清理临时目录，未污染真实数据。
- **职责分离**：保留 `apps/server/src/modules/journal/types.ts`（domain 类型）不动，contracts 的 API 类型与之有意重复不合并；API 层做映射。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 66 个测试（contracts 30 + server 36，其中 journal service 新增 9）连续 2 轮全部通过。
- **遗留问题**：回收站 HTTP API（列表/恢复/彻底删除）属 D7 范围，本阶段未实现；但 Repository 层 `findDeleted` 已具备能力（C3 测试覆盖），软删除的日记在数据层可查。
- **下一步**：D3 DateMarker API（`GET` 范围查询 / `PUT` 创建或更新 / `DELETE`，每日期最多一个标记，与日记独立）。

### 2026-12-22 阶段 D · D1 完成（contracts：Zod schemas 与 API 类型）

- **内容**：在 `packages/contracts` 新增 API 契约层，作为前后端共享的单一数据源：
  - `src/common.ts`：`IdSchema`（uuid）+ `Id` 类型。
  - `src/journal.ts`：`CreateJournalRequestSchema` / `UpdateJournalRequestSchema` / `JournalSchema` / `RecycleBinJournalItemSchema`（比普通日记多 `attachmentCount`）及对应类型；`content` 允许空字符串、上限 50000。
  - `src/date-marker.ts`：`MarkerColorSchema`（枚举 5 色：terracotta / sage / blue / rose / lavender，对齐 `UI_DESIGN §2.3`）、`UpsertDateMarkerRequestSchema`、`DateMarkerSchema`、`DateMarkerQuerySchema`（范围查询 `from`/`to`）及对应类型。
  - `src/attachment.ts`：`AttachmentSchema`（上传走 multipart，无请求 schema，校验留到 D4 路由层）。
  - `src/index.ts` 统一 re-export 全部 schema 与类型。
- **职责分离**：保留 `apps/server/src/modules/*/types.ts`（DB/domain 类型）不动；contracts 定义独立 API 类型，D2 起由 API 层做 domain → contract 映射，禁止直接返回 Drizzle 查询结果（`TECH_DESIGN §8.1`）。
- **构建配置**：新增 `packages/contracts/tsconfig.build.json`（exclude `src/**/*.test.ts`），`build` 指向它；`type-check` 仍用原 tsconfig（含测试，保证测试类型正确）。dist 产物确认不含测试文件。
- **测试**：新增 `packages/contracts/src/contracts.test.ts`，30 个用例覆盖各 schema 的合法通过与非法拒绝（坏日期/缺字段/坏 color/超长 content/负 fileSize/非 uuid id 等），落实 D1「API 输入由 Zod 验证」。
- **验证结果**：三个工作区 `type-check` 通过；`npm test` 共 57 个测试（contracts 30 + server 27）连续 3 轮全部通过。
- **遗留问题**：无。contracts 暂未接入任何路由（D2–D7）；server 现有 types 与 contracts 存在有意的重复，不合并。
- **下一步**：D2 Journal API（service 层业务规则 + 软删除语义 + domain→contract 映射 + 路由接入）。

### 2026-12-22 阶段 C 完成（数据层：Schema / Migration / Repository / LocalFileStorage）

- **C1 Schema**：`apps/server/src/infrastructure/database/schema/index.ts` 定义 `journal` / `journal_attachment` / `date_marker` 三张表；`journal` 含 `deleted_at` 且 `date` 为部分唯一索引 `WHERE deleted_at IS NULL`；`date_marker` 与 `journal_attachment` 不含 `deleted_at`；`journal_attachment.file_path` 为相对路径。
- **C2 Migration**：`drizzle-kit generate` 生成首个迁移 `apps/server/migrations/0000_tranquil_clint_barton.sql`，全新环境启动后三张表与索引正确创建。
- **C3 Repository**：三个 Repository 接口 + Drizzle 实现（普通查询默认过滤 `deleted_at IS NULL`；`softDelete` / `restore` / `hardDelete` / `findDeleted`；恢复冲突捕获 SQLite 唯一约束并上抛 `UniqueConstraintError`，供 service 映射 `JOURNAL_RESTORE_CONFLICT`）。vitest 单测覆盖 CRUD、软删除/恢复/彻底删除/回收站、日期冲突、范围查询。
  - **测试稳定性修复**：vitest 下反复创建多个 drizzle 实例会触发 relational query（`db.query.*`）跨实例 prepared-statement 缓存污染（写入后读不到，但原始 sqlite 句柄可读到）；改为每个测试文件单个 drizzle 实例 + 测试间 `DELETE` 清空表（`src/test/test-db.ts` 的 `TestDatabase`），并修复 `update` 测试因同毫秒导致的 `updatedAt` 断言抖动。连续 5 轮 18 个 Repository 测试全部通过。
- **C4 LocalFileStorage**：新增 `src/infrastructure/storage/file-storage.ts`（`FileStorage` 接口 + `MAX_FILE_SIZE` / 允许的图片 MIME）与 `local-file-storage.ts`；`save` 生成相对路径 `YYYY/MM/{uuid}.{ext}`（不含 `attachments/` 前缀与绝对路径），物理写入 `attachmentsDir`；非图片与超 10MB 拒绝为 `ValidationError`；`get` / `delete` / `exists` 解析路径时校验不越出附件目录（防路径穿越）。9 个单测覆盖持久化、重启可读（新实例）、类型/大小拒绝、删除语义、穿越防护。
- **验证结果**：`@daylight/server` `type-check` 与 `build` 通过；vitest 全套 27 个测试连续 3 轮全部通过。
- **遗留问题**：无。Storage 暂未接入 Express（属阶段 D4），未实现云端存储扩展（v0.1 外）。
- **下一步**：进入阶段 D——D1 contracts Zod schemas → D2 Journal API（service 层业务规则 + 软删除语义）→ D3 DateMarker API → D4 Attachment API → D5 彻底删除附件清理 → D6 附件访问端点 → D7 回收站 API。

### 2026-12-22 架构决策同步（回收站 / 软删除 / 附件路径 / 多端边界）

- **背景**：阶段 B 完成后、进入 C1 前，确认 v0.1 回收站规则与数据库索引/查询/恢复逻辑的一致性，并检查多端（云同步 / Windows 桌面 / 移动 App）共用后端的架构预留。
- **已确认并落文档的决策（7 项）**：
  1. 回收站 UI 入口（左侧导航）与 API 语义确定，UI 位置写入 `UI_DESIGN §4.1 / §7.5`。
  2. `journal.date` 改为仅对未删除日记生效的部分唯一索引 `WHERE deleted_at IS NULL`（`TECH_DESIGN §6.2`）。
  3. 只有 `journal` 增加 `deleted_at`，`date_marker` 与 `journal_attachment` 不增加。
  4. 恢复冲突由后端拒绝并返回 `JOURNAL_RESTORE_CONFLICT`，前端负责交互提示，不静默覆盖（`TECH_DESIGN §8.2`、`PRD §3.2.5 / §5.3`）。
  5. 附件 `file_path` 确认为相对路径 `YYYY/MM/{uuid}.{ext}`，禁止绝对路径（`TECH_DESIGN §6.2 / §9.3`、`PRD §5.2`）。
  6. 本地服务监听 host 默认改为 `127.0.0.1`（代码已改：`apps/server/src/app/config.ts` 新增 `host` 字段，`src/index.ts` 监听时传入；`TECH_DESIGN §15.1 / §16.2` 已记录）。
  7. 数据目录正式 Windows 用户目录（`%APPDATA%\Daylight`）实现留到桌面化阶段，当前仅文档约定，不扩大代码范围（`TECH_DESIGN §16.2 第 22 项`）。
- **文档更新**：`PRD_v0.1.md`（新增 §3.2.5 回收站、§5.2/§5.3 数据实体与关系、§7 验收项）；`TECH_DESIGN.md`（§6.2 schema 与部分唯一索引、§8.2 API 表与恢复冲突约定、§9.3 文件生命周期区分软删除/彻底删除、新增 §15.2 多端扩展边界、§16.2 追加第 17–23 项决策、§16.3 Electron 收敛为首选倾向）；`UI_DESIGN.md`（§4.1 导航入口、§6.4 标记语义、新增 §7.5 回收站 UI、§11 验收项）。
- **PLAN 同步**：C1（deleted_at + 部分唯一索引 + 相对路径）、C3（默认过滤已删除 + softDelete/restore/hardDelete/findDeleted）、C4（相对路径入库）、D2（DELETE=软删除）、D5（仅彻底删除清理附件）、新增 D7（回收站 API）、F6/G2（标记与删除语义）、新增 G5（回收站 UI）。
- **一致性检查结论**：索引（部分唯一）↔ Repository 默认过滤（`deleted_at IS NULL`）↔ 恢复冲突（索引冲突 → service 映射 `JOURNAL_RESTORE_CONFLICT`）↔ 日历标记查询（仅统计正常日记）四处语义已闭环一致，无矛盾；`date_marker` / `journal_attachment` 确认不带 `deleted_at`，附件随所属日记在彻底删除时一并清理。
- **验证结果**：`@daylight/contracts`、`@daylight/server` `type-check` 通过（host 改动后）；错误码枚举预增 `JOURNAL_RESTORE_CONFLICT`。
- **遗留问题**：无。未扩展到云同步或其他未来功能的实现，仅保留架构边界文档。
- **下一步**：进入阶段 C——C1 按更新后的 schema 定义三张表 → C2 生成首个真实迁移 → C3 Repository（含软删除/恢复/回收站查询）→ C4 本地文件存储（相对路径）。

### 2026-12-22 阶段 B 完成（后端基础设施）

- **B6 contracts 共享类型初版**：`packages/contracts` 新增 `api.ts`（`ApiResponse<T>` / `ok()` / `fail()`）、`error-codes.ts`（错误码枚举，覆盖 Validation / Business / NotFound / Storage / Database / Internal）、`date.ts`（`DateStringSchema`，校验 `YYYY-MM-DD`），统一 re-export `zod`；前后端共用同一套类型，无重复定义。
- **B1 配置管理**：`apps/server/src/app/config.ts` 读取 `PORT`（默认 3001）与 `DAYLIGHT_DATA_DIR`（默认项目根 `data/`）；`app/paths.ts` 解析 `database` / `attachments` / `logs` 子目录并递归自动创建。**修复**：默认数据目录上溯层级少写一级，误落在 `apps/data`，已修正为项目根 `data/`，并清理了误建目录。
- **B2 数据库连接**：`infrastructure/database/client.ts` 用 `better-sqlite3` + Drizzle 初始化，开启 WAL 模式；服务启动即创建 `data/database/daylight.db`；已实测可执行查询。
- **B3 迁移机制**：`drizzle.config.ts` + `infrastructure/database/migrate.ts`，应用启动自动 `runMigrations`。用探针表实测完整闭环——`drizzle-kit generate` 产出 SQL → 启动应用自动建表并记录 1 条 → 重启不重复执行（count 恒为 1）→ 验证后清理探针恢复干净状态。**加固**：当 `migrations/meta/_journal.json` 不存在（全新环境 / 尚无迁移）时优雅跳过并记日志，避免 `migrate()` 抛 `Can't find meta/_journal.json` 崩溃。`migrations/` 未被 `.gitignore` 忽略，真实表迁移将在 C2 生成并进入 Git。
- **B4 统一错误处理**：`shared/errors.ts` 定义 `AppError` 子类（NotFound / Validation / Business / Storage / Database / Internal）与 `parseOrThrow` Zod 工具；`app/middleware.ts` 全局 `errorHandler` 统一转 `fail(code, message)`，404 走 `notFound` 中间件；已验证 404 返回 `{ success: false, error: { code, message } }`。
- **B5 结构化日志**：`shared/logger.ts` 输出 JSON（`ts` / `level` / `message` + 字段）；`requestLogger` 中间件记录 `requestId` / `method` / `path` / `status` / `durationMs`，**不记录请求体**（避免泄露日记正文）；已验证请求日志正常输出且不含敏感内容。
- **服务入口重构**：`src/index.ts` 串联 `loadConfig → resolvePaths → createDb → runMigrations → createApp → listen`；注册 `SIGINT` / `SIGTERM` 优雅关闭数据库连接。
- **验证结果**：`@daylight/contracts`、`@daylight/server`、`@daylight/web` 三处 `type-check` 均 exit 0；健康接口 200 且返回统一格式；404 统一错误格式；迁移「生成 → 应用 → 幂等 → 零迁移跳过」四项均实测通过；数据目录自动创建。
- **遗留问题**：无。备注：`tsx watch` 停止时偶发子进程残留占用 3001（开发期现象，手动清理端口即可），不影响功能正确性。
- **下一步**：进入阶段 C（数据层）——C1 定义 `journal` / `journal_attachment` / `date_marker` 三张表 schema → C2 生成首个真实迁移并应用 → C3 Repository 实现与单测 → C4 本地文件存储。

### 2026-12-22 阶段 A 完成（工程初始化）

- **A1 根目录与 npm workspaces**：根 `package.json`（workspaces + `dev`/`build`/`type-check`/`test`）、`.gitignore`、`.editorconfig` 已创建；新增 `.npmrc`（淘宝镜像，解决国内 install 慢的问题）；`npm install` 成功；`node_modules` / `data/` / `dist/` / `.env` 已被 Git 忽略。
- **A2 `packages/contracts` 骨架**：`@daylight/contracts` 包创建，strict tsconfig，占位导出 `ApiResult<T>` 与 `CONTRACTS_VERSION`；workspace 软链就绪，`type-check` 通过，`build` 产出 `dist`。
- **A3 `apps/server` 骨架**：Express + tsx，监听 3001（`PORT` 环境变量可配）；`GET /api/v1/health` 返回统一成功格式；404 兜底返回统一失败格式；成功引用 `@daylight/contracts`。
- **A4 `apps/web` 骨架**：Vite 6 + Vue 3 + TS，监听 5173；`/api` 代理到 `http://localhost:3001`；占位页调用 `/api/v1/health` 验证互通；通过 Vite alias + tsconfig `paths` 直读 contracts 源码（HMR 友好）。
- **A5 前后端联调**：根 `npm run dev`（concurrently）一条命令同时启动前后端；实测 `5173/api/v1/health` 经代理成功返回后端健康数据。
- **验证结果**：`@daylight/contracts`、`@daylight/server`、`@daylight/web` 三处 `type-check` 均 exit 0；前后端 HTTP 互通验证通过。
- **遗留问题**：无。
- **下一步**：进入阶段 B（后端基础设施），需安装 `better-sqlite3` / `drizzle-orm` / `drizzle-kit`；`better-sqlite3` 为 Windows 原生模块，安装时存在编译工具链依赖风险，需先验证。

---

## 1. 概述

本计划将 v0.1 拆分为若干阶段，按依赖关系顺序推进。每个任务包含 **目标 / 涉及范围 / 验收标准**，验收标准直接对应 `PRD §7`、`UI_DESIGN §11`、`TECH_DESIGN §19` 的 checklist，便于逐项验证。

**范围边界（严格遵守，不得越界）：**

- In Scope：Calendar（年度日历 + 缩放平移 + 标记）、Journal（每天一篇 + 文字 + 图片）、DateMarker（手动颜色标记）、本地持久化、Settings 占位入口。
- Out of Scope：见 `PRD §2.2`，包括 Vision/Goals/Projects/Tasks/Planning/Time Tracking/AI/Insights/搜索标签/账号云同步/导入导出备份等，一律不实现。

---

## 2. 技术决策速查

以下已确认，详见 `TECH_DESIGN §16.2`：

| 项 | 决策 |
|---|---|
| 运行形态 | v0.1 浏览器 Web App；未来会桌面化（方向已确认，技术选型待定） |
| Monorepo | npm workspaces（`apps/*` + `packages/*`） |
| 前端 | Vue 3 + TS + Vite + Pinia + Vue Router |
| UI 组件 | 自造轻量组件 + 原生 CSS（CSS Variables 管理 tokens），图标 `lucide-vue-next` |
| 字体 | 系统字体栈，不引入字体文件 |
| 后端 | Node.js + TS，轻量 HTTP API |
| 数据库 | SQLite + Drizzle ORM，结构变更走 migration |
| 验证 | Zod |
| 测试 | 后端 Vitest；前端 Vitest + Vue Test Utils；v0.1 不做 E2E |
| 数据目录 | 项目内 `data/`（不进 Git），路径可配置 |
| Settings | v0.1 仅保留入口 + 占位页 |
| 关键字标记 | 推迟到第二个 MVP（`临时prd1.0.md`），当前 v0.1 PRD 不含；日历格下方预留颜色点/关键字扩展位 |

### 2.1 已确认的实现选型

以下实现选型已确认（详见 `TECH_DESIGN §16.2` 第 10–16 项），作为实现基准：

| 项 | 方案 | 理由 |
|---|---|---|
| 后端 HTTP 框架 | Express | 轻量、成熟、中间件生态丰富，符合"轻量 HTTP API"定位 |
| SQLite 驱动 | `better-sqlite3` | 同步 API，本地应用首选，Drizzle 官方支持 |
| 迁移工具 | `drizzle-kit` | Drizzle 官方迁移生成与执行工具 |
| 日期处理 | 原生 `Date` | 已满足当前需求，避免引入额外依赖；前端按本地时区生成 `YYYY-MM-DD` |
| ID 生成 | Node 内置 `crypto.randomUUID()` | 不引入额外依赖 |
| 开发并发 | `concurrently` | 根 `npm run dev` 同时起前后端 |
| 日记保存策略 | 防抖自动保存（输入停止约 800ms 后保存） | 降低使用负担，符合 PRD"低使用负担"原则；删除仍需确认弹窗 |

---

## 3. 阶段划分与依赖关系

```
A 工程初始化
   │
   ├──► B 后端基础设施 ──► C 数据层 ──► D 后端 API ────────────┐
   │                                                            │
   └──► E 前端基础设施 ──► F Calendar                           │
                  │         │                                  │
                  ├──► G Journal ◄─────────────────────────────┘ (联调需要 API)
                  │         │
                  └──► H Settings + 三栏宽度
                            │
                            ▼
                  I 集成联调与测试
                            │
                            ▼
                  J 验收
```

- **B / C / D** 必须严格串行（数据库连接 → schema/repository → API）。
- **E** 可在 **A** 完成后与 **B/C/D 并行**（前端骨架不依赖后端即可搭建）。
- **F / G / H** 依赖 **E**；其中 **G** 的图片联调依赖 **D**。
- **I** 依赖 D + F + G + H 全部完成。
- **J** 在 **I** 通过后执行。

---

## 4. 任务清单

### 阶段 A：工程初始化 ✅ 已完成

**目标：** 建立可运行的 monorepo 骨架，前后端能各自启动并通过健康检查互通。

#### A1 根目录与 npm workspaces

- **涉及范围：** 根 `package.json`（workspaces 指向 `apps/*`、`packages/*`；scripts: `dev`/`build`/`type-check`/`test`）、`.gitignore`（`node_modules`、`data/`、`dist`、`.env`、`*.log`）、`.editorconfig`。
- **验收标准：**
  - [x] `npm install` 成功，workspaces 正确识别 `apps/web`、`apps/server`、`packages/contracts`。
  - [x] `node_modules`、`data/` 不被 Git 跟踪。

#### A2 `packages/contracts` 骨架

- **涉及范围：** 初始化 `tsconfig.json`（strict），建立共享类型导出入口（先放占位，具体类型在 D1 填充）。
- **验收标准：** [x] `apps/web` 和 `apps/server` 均可通过 workspace 引用 `@daylight/contracts`。

#### A3 `apps/server` 骨架

- **涉及范围：** `tsconfig.json`（strict）、入口 `src/index.ts`、基础 HTTP 服务（采用 A2.1 确认的框架）、健康检查 `GET /api/v1/health`。
- **验收标准：**
  - [x] 服务能启动，监听端口可配置（默认 3001）。
  - [x] `GET /api/v1/health` 返回统一成功格式 `{ success: true, data: { status: "ok" } }`。

#### A4 `apps/web` 骨架

- **涉及范围：** Vite + Vue 3 + TS 初始化、`tsconfig.json`（strict）、`src/main.ts`、`App.vue`。
- **验收标准：** [x] `npm run dev`（前端）能在浏览器访问默认页面。

#### A5 前后端联调启动

- **涉及范围：** 根 `package.json` 用 `concurrently` 同时启动前后端；Vite 配置 `/api` 代理到后端端口。
- **验收标准：**
  - [x] 根目录执行 `npm run dev` 一条命令同时启动前后端。
  - [x] 前端通过 `/api/v1/health` 能拿到后端成功响应（验证代理与跨域无问题）。

---

### 阶段 B：后端基础设施 ✅ 已完成

**目标：** 建立配置、数据库连接、迁移机制、统一错误与日志，为数据层铺路。对应 `TECH_DESIGN §12/§13`。

#### B1 配置管理

- **涉及范围：** 数据目录路径（默认 `./data`，可通过环境变量覆盖）、服务端口、附件子目录等配置读取；确保目录不存在时自动创建。
- **验收标准：**
  - [x] 默认数据落在项目 `data/` 下。
  - [x] 通过环境变量可改路径，且目录自动创建。

#### B2 数据库连接

- **涉及范围：** `better-sqlite3` + Drizzle client 初始化；确保 `data/database/` 存在；数据库文件创建。
- **验收标准：** [x] 能建立连接并执行一条简单查询（如 `SELECT 1`）。

#### B3 迁移机制

- **涉及范围：** `drizzle-kit` 配置；`migrations/` 目录；应用启动时自动执行未应用的迁移；生成并应用一个空迁移验证流程闭环。
- **验收标准：**
  - [x] 生成的迁移文件进入 Git。
  - [x] 应用启动自动应用新迁移；重复启动不重复执行。
  - [x] 不通过删库掩盖迁移问题。

#### B4 统一错误处理与响应格式

- **涉及范围：** 统一 `ApiResponse<T>` 成功/失败包装（`TECH_DESIGN §8.3`）；错误类型分类（Validation / Business / NotFound / Storage / Database / Internal，`TECH_DESIGN §13.1`）；稳定错误码枚举；全局错误中间件。
- **验收标准：** [x] 任意接口出错都返回统一 JSON 错误格式，前端可按 `error.code` 判断。

#### B5 结构化日志

- **涉及范围：** 基础 logger（请求 ID、时间、路径、结果、错误类型）；明确不输出日记正文/图片内容/密钥。
- **验收标准：** [x] 请求有日志；故意触发错误时日志不含敏感正文。

#### B6 contracts 共享类型初版

- **涉及范围：** 在 `packages/contracts` 定义 `ApiResponse<T>`、错误码枚举、基础日期校验等，前后端共用。
- **验收标准：** [x] 前后端引用同一套类型，无重复定义。

---

### 阶段 C：数据层

**目标：** 定义 v0.1 三张表的 schema、首个 migration、Repository 与本地文件存储。对应 `TECH_DESIGN §6/§7/§9`。

#### C1 Schema 定义

- **涉及范围：** `journal`、`journal_attachment`、`date_marker` 三张表（Drizzle schema），字段严格按 `TECH_DESIGN §6.2`：
  - `journal`：id / date / content / created_at / updated_at / **deleted_at**（UTC 时间戳；date 为 `YYYY-MM-DD` 本地日历日期，不做时区转换）。
  - `journal_attachment`：id / journal_id / file_path（**相对路径** `YYYY/MM/{uuid}.{ext}`，禁止绝对路径）/ mime_type / file_size / created_at。
  - `date_marker`：id / date(唯一) / color / created_at / updated_at（不增加 deleted_at）。
- **验收标准：**
  - [x] 字段、类型与文档一致；`journal.deleted_at` 字段存在。
  - [x] `journal.date` 为部分唯一索引 `WHERE deleted_at IS NULL`，回收站日记不占用日期唯一性。
  - [x] `date_marker` 与 `journal_attachment` 未误加 `deleted_at`。
  - [x] UI 状态（选中日期、缩放、画布位置）未混入任何业务表。

#### C2 首个 Migration

- **涉及范围：** 由 C1 schema 生成迁移文件并可成功应用。
- **验收标准：** [x] 全新环境启动后三张表正确创建。

#### C3 Repository 实现

- **涉及范围：** `JournalRepository`、`JournalAttachmentRepository`、`DateMarkerRepository` 的接口 + Drizzle 实现（`TECH_DESIGN §7.1`）；覆盖 findByDate / findById / create / update，以及回收站相关：**softDelete**（置 `deleted_at`）、**restore**（清 `deleted_at`）、**hardDelete**（删记录）、**findDeleted**（回收站列表，按 `deleted_at` 倒序）；标记的按日期范围批量查询（供日历加载）。**默认约定：所有普通查询（findByDate / findById / 日历标记查询）只返回 `deleted_at IS NULL` 的正常日记，已删除日记仅通过回收站查询暴露。**
- **验收标准：**
  - [x] Vitest 单测覆盖 CRUD + 软删除/恢复/彻底删除/回收站列表。
  - [x] 同一天重复创建 journal 时唯一约束正确报错并被捕获为业务错误。
  - [x] 软删除后普通查询与日历标记查询不再返回该日记，回收站查询可返回。
  - [x] 恢复时若目标日期已存在正常日记，触发部分唯一索引冲突并上抛为业务错误（供 service 映射为 `JOURNAL_RESTORE_CONFLICT`）。
  - [x] Repository 不包含业务规则，业务规则留给 service 层。

#### C4 本地文件存储

- **涉及范围：** `LocalFileStorage` 实现 `FileStorage` 接口（save / get / delete / exists，`TECH_DESIGN §9.2`）；附件落在 `data/attachments/`；生成内部唯一 ID 作为文件名；**返回并入库的 file_path 为相对路径 `YYYY/MM/{uuid}.{ext}`，不包含 `attachments/` 前缀与绝对路径**，实际读写由 storage 用数据目录拼接；文件类型/大小校验；路径不依赖临时目录。
- **验收标准：**
  - [x] 保存/读取/删除文件正常，文件持久存在。
  - [x] 入库的 `file_path` 为相对路径 `YYYY/MM/{uuid}.{ext}`，重启后仍可通过数据目录拼接访问。
  - [x] 非图片类型或超限文件被拒绝。
  - [x] 文件路径稳定，重启后仍可访问。

---

### 阶段 D：后端 API ✅ 已完成

**目标：** 实现 Journal / DateMarker / Attachment 的 HTTP API，包含业务规则与附件生命周期管理。对应 `PRD §3`、`TECH_DESIGN §8/§9`。

#### D1 contracts：Zod schemas 与 API 类型

- **涉及范围：** 在 `packages/contracts` 定义三个模块的请求/响应 Zod schema 与 TS 类型，前后端共用。
- **验收标准：** [x] 前后端类型一致，API 输入由 Zod 验证。

#### D2 Journal API

- **涉及范围：** `GET /api/v1/journals/:date`（仅返回正常日记）、`POST /api/v1/journals`、`PATCH /api/v1/journals/:id`、`DELETE /api/v1/journals/:id`（**软删除：置 `deleted_at` 移入回收站，不删除附件**）；service 层实现"同一天最多一篇"业务规则；返回统一格式。
- **验收标准：**
  - [x] 创建/查看/编辑/删除正常（删除为移入回收站，对应 `PRD §7 Journal`）。
  - [x] 同一天创建第二篇返回明确业务错误，不产生脏数据。
  - [x] 删除后该日记不在普通查询与日历标记中出现，但仍可在回收站查到。
  - [x] 业务规则在 service 层单测覆盖。

#### D3 DateMarker API

- **涉及范围：** `GET /api/v1/date-markers`（支持按年份/日期范围批量查询，供日历一次加载全年标记）、`PUT /api/v1/date-markers/:date`（创建或更新）、`DELETE /api/v1/date-markers/:date`。
- **验收标准：**
  - [x] 增删改查正常。
  - [x] 手动标记与日记完全独立：删除日记不影响标记，无日记也可有标记（`PRD §3.1.6`）。
  - [x] 每个日期最多一个手动标记。

#### D4 Attachment API

- **涉及范围：** `POST /api/v1/attachments`（接收文件 → 校验 → 存文件 → 写 DB 元数据 → 关联 journal）、`DELETE /api/v1/attachments/:id`（删 DB + 删物理文件）。
- **验收标准：**
  - [x] 上传后图片保存在本地，元数据入库。
  - [x] 删除附件同时删除物理文件。
  - [x] 上传失败有明确错误反馈，不残留孤立文件。

#### D5 彻底删除日记的附件清理

- **涉及范围：** 软删除（移入回收站）时**保留**附件记录与物理文件；只有彻底删除（回收站清除）journal 时，才删除其关联 attachment 记录与物理文件；处理"DB 删除成功但文件删除失败"等不一致，记录日志，不静默遗留（`TECH_DESIGN §9.3`）。
- **验收标准：**
  - [x] 软删除后附件物理文件与记录仍然保留，可在回收站预览。
  - [x] 彻底删除后，其附件物理文件与记录被清理。
  - [x] 不一致情况有日志记录，可排查。
  - [x] 单测覆盖该流程。

#### D6 附件访问端点

- **涉及范围：** 提供附件读取端点（如 `GET /api/v1/attachments/:id` 返回图片），供前端预览；做路径校验，禁止任意文件访问（`TECH_DESIGN §11.1`）。
- **验收标准：** [x] 前端可通过该端点加载图片；尝试访问非法路径被拒绝。

#### D7 回收站 API

- **涉及范围：** `GET /api/v1/recycle-bin/journals`（列表，含附件数量，按删除时间倒序）、`POST /api/v1/recycle-bin/journals/:id/restore`（恢复到原日期，冲突返回 `JOURNAL_RESTORE_CONFLICT`）、`DELETE /api/v1/recycle-bin/journals/:id`（彻底删除，清理附件）；service 层处理恢复冲突判定与彻底删除的附件清理（`TECH_DESIGN §8.2 / §9.3`、`PRD §3.2.5`）。
- **验收标准：**
  - [x] 回收站列表仅返回 `deleted_at` 非空的日记，按删除时间倒序。
  - [x] 恢复成功后日记回到原日期，普通查询与日历标记重新可见。
  - [x] 目标日期已有正常日记时恢复返回 `JOURNAL_RESTORE_CONFLICT`，不覆盖、不合并现有数据。
  - [x] 彻底删除后记录与附件物理文件均被清理，回收站列表不再包含。
  - [x] 业务规则在 service 层单测覆盖。

---

### 阶段 E：前端基础设施 ✅ 已完成

**目标：** 搭建三栏布局骨架、设计 tokens、API client、状态管理与基础组件。对应 `UI_DESIGN §4/§5`、`TECH_DESIGN §3.1`。

#### E1 设计 Tokens 与全局样式

- **涉及范围：** 用 CSS Variables 定义颜色（`UI_DESIGN §2`）、字体层级（`UI_DESIGN §3`，系统字体栈）、间距（`UI_DESIGN §4.3`）、圆角（`UI_DESIGN §4.4`）、阴影（`UI_DESIGN §4.5`）；全局 reset。
- **验收标准：**
  - [x] 所有 token 在 `:root` 定义，组件内不硬编码颜色/尺寸。
  - [x] 整体背景为 `#F7F5F0`，视觉符合"温暖编辑式极简"。

#### E2 布局与路由

- **涉及范围：** `AppShell` 三栏布局（左侧导航 / 中央日历 / 右侧日记）；Vue Router：主页面路由 + `/settings` 占位路由；左侧导航只显示已实现入口（Calendar、Settings），不显示未来功能入口（`PRD §4.2`）。
- **验收标准：** [x] 三栏骨架显示正确；导航无未实现功能入口。

#### E3 API Client

- **涉及范围：** 统一 fetch 封装，自动解包 `ApiResponse`，统一错误处理与提示；类型来自 `packages/contracts`。
- **验收标准：** [x] 能调用 `/api/v1/health`；错误统一抛出，不静默失败。

#### E4 Pinia Stores 骨架

- **涉及范围：** `useCalendarStore`（当前年份、选中日期、缩放比例、画布平移位置——均为 UI 状态，与业务数据分离）、`useJournalStore` 占位。
- **验收标准：** [x] 状态独立；切换右侧内容不重置日历状态（`PRD §3.1.5`）。

#### E5 通用基础组件

- **涉及范围：** `Button`（主/次/文本/图标，含 hover/active/disabled）、`IconButton`、`Dialog`/`Popover`、`Input`；集成 `lucide-vue-next`。
- **验收标准：** [x] 组件样式符合 `UI_DESIGN §5`，状态齐全，可复用。

---

### 阶段 F：Calendar

**目标：** 实现「纵向连续多年画布」的渲染、有限渲染窗口、桌面端缩放平移、年份导航定位与日期状态/选择。对应 `PRD §3.1`、`UI_DESIGN §6/§8.3`。
**模型：** 年块绝对定位 + 数学坐标（`yearTop(year) = (year−BASE_YEAR)×stride`）+ 有限渲染窗口（Vue keyed v-for 自动回收，DOM 有上界）+ rAF 缓动导航（保证动画区域不空白）。触屏手势暂不作为 MVP。

#### F1 几何常量与坐标模型

- **涉及范围：** 新建 `src/calendar/geometry.ts`，定义 `YEAR_BLOCK_WIDTH/HEIGHT`、`YEAR_GAP`、`BASE_YEAR`、`MONTH_CARD_WIDTH/HEIGHT`、`DAY_CELL`、纵向 `stride` 等常量，以及 `yearTop(year)`、`canvasYToYear(y)`、`yearCenterCanvasY(year)` 等纯函数；常量同步注入为 CSS 变量（运行时设到 `:root`），CSS 与 JS 读同一份值；在全局样式显式设置月卡相关字体 `line-height`，确保月卡高度为确定值。尺寸以 `ui-mockup.html` 为视觉基准推导并锁定。
- **验收标准：**
  - [x] 年块几何为固定常量，不随视口变化。
  - [x] CSS 与 JS 使用同一套尺寸，无漂移。

#### F2 画布视口与渲染窗口

- **涉及范围：** `CalendarCanvas.vue`：视口（`overflow:hidden`，填满中间列）+ 画布（`transform: translate(panX,panY) scale(scale)`，`transform-origin: 0 0`）；年份块绝对定位，`top = yearTop(year) × scale`（或画布整体 scale，块 top 用 scale=1 坐标）；`renderYears` 由 `panY/scale/视口高` 计算出的连续区间（带 ±1 年缓冲），Vue keyed v-for 自动回收远离视口的节点，DOM 数量有上界；首次进入定位并选中今天。
- **验收标准：**
  - [x] 首次进入渲染今天附近年份，每年 12 个月 4×3 正确显示。
  - [x] 拖动经过的年份被渲染、远离的被回收，DOM 数量不随拖动累积。
  - [x] 缩放时月份不重排。

#### F3 缩放与平移（桌面端）

- **涉及范围：** `Ctrl + 滚轮` 缩放（焦点跟随指针：保持指针下画布坐标不变，反算新 pan）；普通滚轮纵向平移画布；鼠标按下拖动平移；`scale` 钳制 `[0.25, 4]`；`panX/panY` 边界钳制，保证视口不会完全空白；切换右侧内容不重置缩放与位置（`PRD §3.1.5`）。触控手势 MVP 不实现。
- **验收标准：**
  - [x] Ctrl+滚轮缩放；普通滚轮不缩放（改为纵向平移）。
  - [x] 缩放时焦点跟随指针，不明显跳动。
  - [x] 拖动平移；不会拖到视口完全空白。
  - [x] 切换右侧内容不重置缩放与位置。

#### F4 年份导航与「回到今天」

- **涉及范围：** 上一年 / 下一年 / 回到今天：用 `requestAnimationFrame` 缓动 `panY`（不使用 CSS transition，避免 renderYears 与动画不同步产生空白），`renderYears` 每帧跟随实时 `panY` 重算；上/下一年取当前视口中心年份 ±1 定位，不改变选中日期；回到今天选中今天并把今天日期格大致居中；拖动/滚轮时取消进行中的 tween。
- **验收标准：**
  - [x] 上/下一年平滑定位到对应年份，选中日期不变。
  - [x] 回到今天选中今天并定位，动画经过区域无空白。
  - [x] 拖动或滚轮时取消进行中的导航动画。

#### F5 日期状态与选择

- **涉及范围：** 普通 / 非本月 / 今天 / 选中 四种状态可组合（`UI_DESIGN §6.2/§6.3`），今天与选中视觉可区分；点击日期选中，右侧联动显示选中日期（真实日记面板在 G 阶段，此处为占位）；选中状态独立于缩放/画布位置（`PRD §3.1.2`）。
- **验收标准：**
  - [x] 各状态清晰且可组合，不互相覆盖丢失信息。
  - [x] 选择日期后右侧联动（占位）。
  - [x] 当前日期、选中日期、缩放焦点三者状态互不混淆。

#### F6 标记显示

- **涉及范围：**
  - 日记存在标记：由日记数据计算，有正常日记则显示小点，日记移入回收站或彻底删除后消失（`UI_DESIGN §6.4`）。
  - 手动颜色标记：在日历上以荧光笔颜色背景显示（读后端数据）；与日记标记可共存、可区分（`UI_DESIGN §6.5`）。
  - **范围收敛（已确认）**：手动颜色标记的「添加/修改/删除」操作入口放在右侧编辑栏顶部「标记」tab，随阶段 G 实现（见 G6），不在日历格子上做交互；本阶段仅落地「显示 + 后端日期列表接口」。
- **验收标准：**
  - [x] 有正常日记的日期显示自动标记；日记移入回收站或彻底删除后消失。
  - [x] 已有手动颜色标记的日期显示对应颜色背景（荧光笔，数据来自后端）。
  - [x] 两种标记同时可见且可区分。

---

### 阶段 G：Journal

**目标：** 实现日记的查看/编辑/删除（移入回收站）、文字编辑、图片附件、空状态与回收站 UI。对应 `PRD §3.2`、`UI_DESIGN §7`。

#### G1 日记面板框架

- **涉及范围：** 右侧 Journal Panel：顶部 tab 结构（顺序「标记」在前、「日记」在后，**默认选中「日记」**；为后续关键字留同栏位置）→ 日期标题 → 编辑区 → 附件区 → 操作入口（`UI_DESIGN §7.1`）。
- **验收标准：** [x] 层级清晰，日期标题醒目但不压过正文；tab 结构就位（「标记」在前、「日记」在后，默认选中「日记」）。

#### G2 文字编辑

- **涉及范围：** 创建 / 查看 / 编辑 / 删除（**删除 = 移入回收站**，调 D2 软删除接口）；采用 §2.1 确认的保存策略（防抖自动保存）；删除需确认弹窗（`UI_DESIGN §5.3`）；编辑器无传统表单感，placeholder 轻量（`UI_DESIGN §7.2`）。
- **验收标准：**
  - [x] 每天最多一篇；已有则打开现有，不允许新建第二篇。
  - [x] 文字内容保存后刷新/重启仍在。
  - [x] 删除有确认，不致误触；删除后日记进入回收站，不在当前视图与日历标记中出现。

#### G3 图片附件

- **涉及范围：** 上传（调 D4 接口）；缩略图网格统一圆角、正方形 + cover 居中裁剪、三列网格（`UI_DESIGN §7.3`，以 ui-mockup 为准）；点击大图预览；删除入口；多张支持。
- **验收标准：**
  - [x] 可添加多张图片，可预览，可删除。
  - [x] 图片保存在本地，重启后仍显示。
  - [x] 上传失败有明确反馈。

#### G4 空状态

- **涉及范围：** 无日记时显示日期 + 轻量提示 + 创建入口；不显示打卡/缺失/负面信息（`PRD §3.2.4`、`UI_DESIGN §7.4`）。
- **验收标准：** [x] 空状态安静轻量，不制造填写压力。

#### G5 回收站 UI

- **涉及范围：** 左侧导航「回收站」入口（`UI_DESIGN §4.1`）；回收站列表（日期、正文预览、删除时间、附件数量，调 D7 列表接口）；「恢复」操作（冲突时按 `JOURNAL_RESTORE_CONFLICT` 提示用户，不静默覆盖）；「彻底删除」操作（二次确认弹窗，`UI_DESIGN §7.5`）；空状态。
- **验收标准：**
  - [x] 左侧导航可进入回收站，列表正确显示已删除日记。
  - [x] 恢复成功后日记回到原日期；冲突时给出明确提示，不覆盖现有日记。
  - [x] 彻底删除有二次确认，确认后从列表移除且附件被清理。
  - [x] 回收站为空时有轻量空状态。

#### G6 颜色标记操作

- **涉及范围：** 右侧「标记」tab：5 种颜色选择（`UI_DESIGN §2.3`）为选中日期添加/修改颜色标记；「取消颜色」移除手动标记；颜色标记与日记无关，无日记也可存在（`UI_DESIGN §6.5`）。
- **验收标准：**
  - [x] 可添加/修改/删除手动颜色标记；无日记也可存在。
  - [x] 添加/删除后日历对应日期立即显示/移除颜色背景（荧光笔）。

---

### 阶段 H：Settings 占位 + 三栏宽度调整

#### H1 Settings 占位页

- **涉及范围：** 左侧「设置」入口可进入；占位页显示应用名、版本、数据目录路径（`TECH_DESIGN §16.2` 第 9 项）。
- **验收标准：** [x] 设置入口可用，页面正常渲染，不实现具体设置功能。

#### H2 三栏宽度可调整

- **涉及范围：** 右侧日记区域（及可选左侧）宽度可拖拽调整；调整时不重置日历缩放/位置/选中（`PRD §4.4`、`UI_DESIGN §4.1`）。board 缩放响应遵循 `UI_DESIGN §8.3` 的「默认跟随 + 介入锁定」：新增 `isFitMode` 标志（默认 true），`setViewport` 在该模式下按宽度 re-fit，`zoomAt`（用户主动缩放）置 false，`resetView` 置 true 并居中今天。
- **验收标准：**
  - [x] 拖拽可调整宽度。
  - [x] 调整过程中和调整后，日历状态不被重置。
  - [x] 未主动缩放过时，拖三栏/改窗口宽度 board 实时适配；主动缩放后锁定，点重置恢复。

---

### 阶段 I：集成联调与测试

**目标：** 跑通核心闭环，补齐测试，确保类型检查与构建通过。对应 `PRD §9`、`TECH_DESIGN §14`。

#### I1 核心闭环手动验证

- **涉及范围：** 按 `PRD §9` 的 8 步完整走一遍（打开 → 选日期 → 创建日记 → 文字+图片 → 加颜色标记 → 回日历看标记 → 关应用重开 → 数据保留）。
- **验收标准：**
  - [x] API 级 8 步闭环 + 关键异常分支已通过自动化脚本验证（23/23，见进度日志）。
  - [x] 浏览器 UI 手动走查已由用户配合完成，全部通过（含 B1 调宽缩放位移、B2 放大文字模糊两处修复，均已复测通过）。

#### I2 后端业务规则单测

- **涉及范围：** 同一天一篇日记、删除日记清理附件、标记与日记独立、日期格式不被时区转换等。
- **验收标准：** [x] 关键业务规则均有单测且通过（后端 75 个测试，含新增「标记与日记独立」3 项 + 契约日期透传断言）。

#### I3 前端关键逻辑单测

- **涉及范围：** 日历状态不混淆（今天/选中/缩放焦点独立）、切换不重置状态等纯逻辑。
- **验收标准：** [x] 前端从零引入 vitest，日历几何 + 日期纯逻辑 + 视口锚定 store 共 40 个测试全部通过。

#### I4 类型检查与构建

- **涉及范围：** 根 `npm run type-check`、`npm run build`。
- **验收标准：**
  - [x] 前后端 type-check 通过，无 `any`（按 AGENTS 编码规范）。
  - [x] 生产构建成功。

#### I5 异常与持久化场景

- **涉及范围：** 应用重启数据保留；文件系统异常（如附件目录只读）的错误处理；数据库与文件不一致的日志可观测。
- **验收标准：** [x] 重启后数据完整（新进程读取验证）；附件文件缺失 / 存储异常有明确错误与日志（`attachment.service` 单测覆盖），不静默空白。

---

### 阶段 J：验收 ✅ 已完成

**目标：** 对照三份文档的验收清单逐项核对，输出验收报告。

- **涉及范围：** 逐项核对 `PRD §7`（功能验收）、`UI_DESIGN §11`（设计验收）、`TECH_DESIGN §19`（架构验收）。
- **验收标准：**
  - [x] 三份清单的 v0.1 相关项全部通过。
  - [x] 输出遗留问题清单（如有），区分"必须修复"与"可延后"。
  - [x] 未执行的检查项明确说明原因，不虚报通过（AGENTS DoD）。

> **验收结论（2026-12-23）：** 三份清单 v0.1 相关项全部通过。核对中发现两处缺口并已在本阶段补齐：J1 触控双指捏合缩放、J2 窄屏适配（900px 断点 + 日记浮层 + 图标侧栏），均经用户浏览器复测 / 走查通过。另「键盘 Focus 可见态」经核实已由全局 `:focus-visible` 满足，撤回误判。遗留问题：无。详见「进度日志」阶段 J 记录与 `docs/PRD_v0.1.md §7`（全部勾选）。

---

## 5. Definition of Done（完成定义）

当以下条件全部满足时，v0.1 视为完成：

1. 用户可稳定完成 `PRD §9` 定义的 8 步核心闭环。
2. `PRD §7`、`UI_DESIGN §11`、`TECH_DESIGN §19` 的 v0.1 验收项全部通过。
3. 前后端 `type-check` 与 `build` 通过；关键业务规则有自动化测试。
4. 没有破坏已有功能，没有隐藏已知错误。
5. 必要文档（含本 `PLAN.md`）同步更新到最新状态。
6. 遗留问题已明确列出并区分优先级。

> **核心成功标准：** 不是功能数量，而是日历 + 日记的核心闭环稳定、可靠、易于使用，且数据在应用重启后完整保留。

---

## 6. 执行约定

- 每完成一个阶段，先执行该阶段适用的 `type-check` / 测试，再进入下一阶段。
- 数据库结构变更必须生成 migration，不得直接改库。
- 引入新依赖或跨模块大范围修改前，先按 `AGENTS.md` 编码规范第 10 条说明原因、影响、风险与验证方案，等待确认。
- 发现 PRD / UI_DESIGN / TECH_DESIGN 冲突时，先指出再决定，不自行忽略。
- 每个任务完成后，在本文件对应 checklist 勾选，并在「进度日志」追加一条记录（完成内容 / 验证结果 / 遗留问题），两者缺一不可。