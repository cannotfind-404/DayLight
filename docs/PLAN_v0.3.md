# Daylight v0.3 开发计划（PLAN.md）

> **版本：** v0.3
> **状态：** 📋 **计划已定稿，待开工**（阶段 A–F 均未开始；`SHOW_JOURNAL_DOT = false` 已先行落地；无待确认决策点）
> **依据文档：** `AGENTS.md` / `docs/LIFE.md` / `docs/PRD_v0.3.md` / `docs/TECH_DESIGN_v0.3.md` / `docs/UI_DESIGN_v0.3.md` / `docs/DATA_MODEL.md` / `docs/TEST.md` / `docs/TIMELINE_EXCEL_FORMAT.md`
> **核心目标：** 交付四项 v0.3 新增能力——**日期横线标记**、**Timeline Excel 导入与分类配色**、**每日只读 U 型时间线**（含右侧三 Tab 扩展）。
> **视觉依据：** `docs/ui-mockup.html`（临时确认文件，四项新增已与用户逐项确认；视觉权威仍以 `UI_DESIGN_v0.3.md` 为准）

---

## 进度日志

> 每完成一个任务/阶段，在此追加一条记录：完成内容、验证结果与遗留问题。最新记录在最上方。

### 2027-01-01 阶段 A7 完成：「标记与笔记」Tab 横线选择器

- **新增文件：** ① `apps/web/src/calendar/date-marks.ts`（保存编排：`changedKinds` / `saveDateMarks` / `saveOutcomeNotice` / `DATE_MARK_LABELS`，纯函数、不碰 store 与 DOM）；② `apps/web/src/calendar/date-marks.test.ts`（15 用例）；③ `apps/web/src/components/journal/marker-note-panel.test.ts`（12 用例，组件接线守卫）。
- **改动文件：** ① `MarkerNotePanel.vue` 新增横线选择器区块（`stagedUnderline`、`pickUnderline`、`UNDERLINE_OPTIONS` 渲染）、`isDirty` 与 `resetStaged` 纳入横线、`save()` 改为一次 `saveDateMarks` 提交三项并按 `outcome.saved` 逐项同步 store；② `apps/web/src/calendar/markers.ts` 新增 `UNDERLINE_OPTIONS`（6 项：无 + 五色）与 `toggleUnderline`（单选可取消）；③ `markers.test.ts` +8 用例（选项数量/顺序/预览变量、切换与取消语义）。
- **关键设计取舍：** ① **保存编排抽成纯模块**——前端测试环境是 `node`、未引入组件测试依赖（加依赖需先征得同意，本次未加）。三条硬规则（只提交改动项、三项并行、部分失败按项区分）若留在 `.vue` 里就完全测不到，且任何一次 UI 调整都可能把「并行」悄悄改回「串行」而类型检查不报错。因此把编排移到 `calendar/date-marks.ts`，组件只负责 UI 与接线。② **`Promise.allSettled` 而非 `all`**——旧实现是串行 `await` + 整体 `catch`：首个失败会阻断后续两项，**部分失败根本不会发生**，与 `UI_DESIGN §7.6`「三项相互独立、并行提交」和「结果反馈具体到项」直接冲突。改成 `allSettled` 后任一失败不连累其余两项，并天然得到「成功项 / 失败项」两个列表。③ **失败项靠 store 基线自动保留暂存**——只把 `outcome.saved` 的项写回 store，失败项仍是服务端旧值，于是 `isDirty` 对失败项为真、保存按钮继续可用、用户输入原样留在暂存里可直接重试；不需要额外的「回滚」代码，也不会把三项一起清空。④ **选项与切换逻辑放进 `markers.ts`**——「6 项、第一项为无、预览用加深变量、再次点击取消」这些是可测的纯数据与纯函数，放在组件内只能靠肉眼；同时与 A6 的 `MARKER_UNDERLINE_COLOR_VARS` 同处一个模块，保证日历格与选择器预览永远同色。⑤ **预览块几何抄日历格**——36×26px、圆角 10px、内部横线距底 3px/宽 60% 居中/厚 2px，与 `.day-rule` 一致，做到「所见即所得」；选择器用矩形而非圆形，避免与上方圆形颜色标记混淆（§7.6 明文）。⑥ **`flex-wrap: wrap`**——窄侧栏允许换行但不得横向滚动（§12 窄屏约束），已用守卫断言锁住「无 `overflow-x`」。
- **验证结果：** ① `npm run type-check` 通过（contracts build + 三工作区 tsc / vue-tsc）；② `npm test -w @daylight/web` **7 文件 / 94 用例全绿**（A6 后为 6 / 71，本次 +1 文件 +23 用例）；③ `npm test` **32 文件 / 379 用例全绿**（A6 后为 30 / 344，本次 +2 文件 +35 用例）；④ `npm run build -w @daylight/web` 通过，并在产物 CSS 中核对到 `.underline-swatch{width:36px;height:26px;border-radius:10px;...}`，确认选择器样式未被构建丢弃；⑤ A7 四条验收逐条核对：选项数量/顺序/预览变量与「单选可取消」由 `UNDERLINE_OPTIONS` + `toggleUnderline` 单测直接覆盖（6 项、首项为无、覆盖五色、同项再点变 `null`、点「无」清空）；「仅横线改动只发横线请求」由 `changedKinds` + 断言 `upsertMarker`/`upsertNote` 零调用覆盖；「三项一次保存」由单次 `saveDateMarks` 调用与组件内唯一 `BaseButton` 守卫覆盖；「部分失败按项区分」由 `saveOutcomeNotice` 断言出 `颜色标记、日期笔记已保存；日期横线保存失败，请重试`，并断言失败项不进入 `outcome.saved`（即不写回 store）；「切换日期重置」由 `watch(date, resetStaged)` + `stagedUnderline.value = savedUnderline.value` 守卫覆盖。
- **遗留问题：** ① 组件仍无运行时/浏览器测试（无组件测试依赖），A7 的 UI 部分靠源码守卫 + 构建产物核对，**目视与联调统一留到 F3**；② 保存流程的端到端链路（点击 → 三个请求 → Toast → 日历格刷新）未做真实后端联调，同样留到 F3；③ 横线的写接口已接入 UI，但**ZIP 导出/导入对横线的覆盖**属 F1 范围，本阶段未验证；④ 阶段 A（A1–A7）至此全部完成，下一步为阶段 B1（Timeline 三张表与 migration `0003`）。

### 2027-01-01 阶段 A6 完成：日历格横线渲染与底部空间

- **新增文件：** `apps/web/src/components/calendar/underline-render.test.ts`（9 用例，源码/样式级守卫：横线位置宽度厚度圆角、底部恒定预留、渲染色走共享变量、圆点让位、prop 透传链）。
- **改动文件：** ① `apps/web/src/calendar/geometry.ts` 新增 `UNDERLINE_THICKNESS_BASE = 2` / `UNDERLINE_THICKNESS_MIN = 2` / `UNDERLINE_THICKNESS_MAX = 4` / `UNDERLINE_BOTTOM_OFFSET = 3` / `UNDERLINE_BAND_HEIGHT = 5` 与 `underlineThickness(scale)`，并把 `--cal-underline-bottom-offset`、`--cal-underline-band` 并入 `injectGeometryCssVars()`（画布坐标与 CSS 渲染读同一套值，不漂移）；② `apps/web/src/styles/tokens.css` 新增 5 个加深变量 `--mark-underline-{terracotta,sage,blue,rose,lavender}`，与 `--mark-*` 一一对应并列；③ `apps/web/src/calendar/markers.ts` 新增 `MARKER_UNDERLINE_COLOR_VARS`（日历格渲染与 A7 选择器预览共用同一映射）；④ `MonthCard.vue` 新增 `dateUnderlines` prop、`underlineStyle()`、`.day-rule` 元素与样式、`.day` 底部恒定预留、`.day.has-dot` 圆点带；⑤ `YearBlock.vue` / `CalendarCanvas.vue` 透传 `dateUnderlines`，并由画布根节点下发 `--cal-underline-thickness`；⑥ `geometry.test.ts` +6 用例、`markers.test.ts` +4 用例。
- **关键设计取舍：** ① **厚度交给变量而非写死 2px**——画布整体 `transform: scale()`，屏幕厚度 = 画布厚度 × scale。若 CSS 写死 `height: 2px`，缩到 `MIN_SCALE = 0.25` 时屏幕上只剩 0.5px，横线等于消失。故 `underlineThickness(scale) = clamp(2*scale, 2, 4) / scale`，由 `CalendarCanvas` 按当前 scale 在画布根节点下发，`.day-rule` 通过继承读取：缩放期间不改任何 DOM 样式，屏幕厚度恒在 [2px, 4px]，`scale = 1` 时正好是 §6.8 的 2px。② **恒定预留而非按需预留**——`.day` 统一 `padding-bottom: var(--cal-underline-band)`（5px = 2px 线 + 3px 底距），与当天有无横线无关；若改成「有横线才留」，同月内有横线的格子内容会被顶上去，整月数字上下跳动。③ **横线绝对定位**——`.day-rule` 是绝对定位子元素，不参与 flex 布局，有无横线都不改变日期数字与笔记的位置；层级天然为「荧光笔背景（`.day` 的 background，最底层）→ 横线（子元素）→ 选中描边（`.day` 的 `inset box-shadow`，不填充背景且只占 0–2px，与 3–5px 的横线不重叠）」。④ **圆点让位**——`SHOW_JOURNAL_DOT` 保持 `false`（不渲染），但原圆点位置 `bottom: 3px` 与横线 3–5px 完全重合，直接改回 `true` 会重叠；按 §6.4「恢复时须按 §6.8 的底部空间分配重新确认布局」，把圆点抬到 `calc(var(--cal-underline-band) + 1px)`（6–10px，与横线留 1px 间隙），并让 `.day.has-dot`（仅在常量启用时出现）追加 5px 圆点带，避免圆点压住笔记。常量关闭时该类永不出现，默认布局与横线表现不受影响。
- **验证结果：** ① `npm run type-check` 通过（contracts build + 三工作区 tsc / vue-tsc）；② `npm test` **30 个测试文件 / 344 个用例全绿**（A5 后为 29 / 325，本次 +1 文件 / +19 用例）；③ `npm test -w @daylight/web` 6 文件 / 71 用例全绿（A5 后为 5 / 52，本次 +1 文件 / +19 用例）；④ `npm run build -w @daylight/web` 通过，并在产物 `dist/assets/index-*.css` 中核对到 `.day-rule{position:absolute;bottom:var(--cal-underline-bottom-offset);left:50%;transform:translate(-50%);width:60%;height:var(--cal-underline-thickness);border-radius:calc(...)}`，确认样式块未被构建丢弃或改写；⑤ A6 四条验收逐条核对：横线 `bottom: 3px` / `width: 60%` + `left:50%` + `translateX(-50%)` / `height` 由 `underlineThickness` 保证屏幕 [2, 4] / 圆角 `calc(厚度 / 2)` 在 scale=1 时等于 1px；`underlineThickness` 在 `[MIN_SCALE, MAX_SCALE]` 全程扫描下屏幕厚度均落在 [2, 4]（`MIN_SCALE` 时画布 8px → 屏幕 2px，`≥2` 时屏幕恒定 4px）；`.day` 与 `.day.has-note` 的底部预留均为 5px（不再有旧版圆点的 8px），有无横线不影响布局；`MonthCard.vue` 内无任何十六进制色值，渲染色全部取自 `tokens.css` 的加深变量；圆点让位与 `.day.has-dot` 断言通过。
- **文档同步：** `PLAN` A6 四条验收已勾选；A6「涉及范围」里原先写死的「`height: 2px`、`border-radius: 1px`」改写为「厚度按 `UI_DESIGN §6.8` 的屏幕钳制换算、圆角取厚度一半」——因为实现改为随缩放换算的变量，`scale = 1` 时数值与原文完全一致，改写只是让计划描述与实现口径对齐。`UI_DESIGN §6.8` 与 `tokens.css` 色值无需改动（本次是对既有规范的实现，未引入新规则）。
- **遗留问题：** ① 四条验收中「视觉位置/跳动/共存」属人工目视项，本阶段只做静态守卫与构建产物核对，**未做浏览器目视与运行时冒烟**（与 A5 一致，统一留到 F3 联调）；② `scale ≤ 0.3` 时横线画布厚度 ≥ 6px，若当日同时有日期笔记，横线可能与笔记最后一行重叠——这是「小缩放下横线不得消失」与格子物理尺寸不足之间的既定取舍，该缩放级别下笔记本就不可读；③ 圆点恢复路径只做了静态守卫（位置与预留高度），未实际渲染验证，改回 `true` 时仍需人工确认；④ 横线的写接口（`setDateUnderline` 等）仍无 UI 入口，属 A7 范围。A7（「标记与笔记」Tab 横线选择器）尚未开始。

### 2027-01-01 阶段 A5 完成：前端横线 API client 与日历 store

- **新增文件：** `apps/web/src/api/date-underline-marker.ts`（`listDateUnderlineMarkers` / `upsertDateUnderlineMarker` / `deleteDateUnderlineMarker`，写法与 `date-marker.ts` / `date-note.ts` 完全对齐：`URLSearchParams` 拼 `from` / `to`、无参时不带问号）；`apps/web/src/stores/calendar-underline.test.ts`（7 用例）。
- **改动文件：** `apps/web/src/stores/calendar.ts` 新增 `dateUnderlines: Map<string, MarkerColor>`、把横线拉取并入 `loadMarkers` 既有的 `Promise.all`、新增 `setDateUnderline` / `unsetDateUnderline` 本地同步并加入 `return` 导出；`apps/web/src/stores/calendar.test.ts` 补 `@/api/date-underline-marker` 的 mock（否则既有视口测试会打真实请求）。
- **关键设计取舍：** ① **复用同一次范围拉取**——横线未另开加载函数或独立 watch，而是直接作为 `Promise.all` 的第四个成员，因此「范围只扩不减 + 已覆盖则跳过」的既有去重逻辑天然覆盖横线，不产生额外重复请求。② **清空用 DELETE 而非 `PUT { color: null }`**——两者后端等价（A4 已保证），前端选 DELETE 可省掉 `null` 的联合类型分支；已在函数注释里写明二者等价，避免后人误以为漏了 PUT null 这条路径。③ **新增失败兜底**——`loadMarkers` 原本没有 `try/catch`，请求失败会产生 unhandled rejection；本次包上 `try/catch`，失败时经 `useNoticeStore().error()` 提示且**刻意不更新** `loadedFrom` / `loadedTo`，使后续视口变化能重新发起请求自愈。过期请求（`seq !== loadSeq`）的失败不提示，避免用户看到无关报错。④ **横线与颜色标记分开存储**——`dateUnderlines` 与 `dateMarkers` 是两个独立 Map，同日可同时存在横线与荧光笔，互不影响（A6 才能叠加渲染）。
- **验证结果：** ① `npm run type-check` 通过（contracts build + 三包 tsc / vue-tsc）；② `npm test` **29 个测试文件 / 325 个用例全绿**（A4 后为 28 / 318，本次 +1 文件 / +7 用例）；③ `npm test -w @daylight/web` 5 文件 / 52 用例全绿；④ A5 三条验收逐一实测：横线与 journal / markers / notes 的调用参数**完全一致**（同一次范围请求，四者各调用一次）、`from` 以 `-01-01` 结尾且 `to` 以 `-12-31` 结尾；在已加载范围内小幅平移（`panBy(0,-10)` 再 `panBy(0,10)`）请求次数保持 1；视口变窄导致可见年份变多（范围真正扩大）时才发起第二次请求，且新范围包含旧范围（只扩不减）；横线请求失败时 `renderYears.length > 0`（画布照常渲染）、`dateUnderlines.size === 0`、`notice.error` 收到一次错误消息，随后 `refreshMarkers()` 可重新拉取并写入数据。
- **文档同步：** `PLAN` A5 三条验收已勾选。无需改 `TECH_DESIGN`——§8.2 端点表在 A4 已补齐，前端调用方式与既有 `date-markers` 约定一致，未引入新约定。
- **遗留问题：** ① 本阶段只做数据层，横线**尚未渲染**，`MonthCard.vue` 与 `MarkerNotePanel.vue` 零改动（A6 / A7 才动 UI）；② `upsertDateUnderlineMarker` / `deleteDateUnderlineMarker` 目前**无调用方**，属于为 A7 预置的写接口，尚无测试覆盖（写操作的实际流程在 A7 落地时一并验证）；③ 加载失败后若用户不再改变视口，则不会自动重试，需等下次视口变化或 `refreshMarkers()`；④ 未做运行时冒烟（前端联调留到 F3）。A6（日历格横线渲染与底部空间）尚未开始。

### 2027-01-01 阶段 A4 完成：横线 Service + Routes + 装配

- **新增文件：** `date-underline-marker.service.ts`（`findByRange` / `setByDate` / `clearByDate`，含 `toContract` 显式映射与 `0000-01-01`~`9999-12-31` 全量边界兜底）、`date-underline-marker.routes.ts`（`GET /`、`PUT /:date`、`DELETE /:date`）、`date-underline-marker.service.test.ts`（9 用例）、`date-underline-marker.routes.test.ts`（11 用例，走真实 HTTP 与 `createApp` 全量装配）。`app/index.ts` 在业务门禁内、`date-notes` 之后装配该模块。
- **关键设计取舍：** ① **校验位置**——日期格式与颜色取值仍放在路由层用契约 Schema 校验（`parseOrThrow`），未在 Service 内重复校验；这与 `date-marker` / `date-note` 两个既有模块完全一致，避免同一规则出现两套实现。PLAN 原文「Service 内做校验」按此落地为「入口处校验」，行为等价且不破坏既有模式。② **DELETE 幂等**——`DELETE /:date` 复用 `setByDate({ date, color: null })`，因此与该日期 `PUT { color: null }` 结果完全一致，**无横线时返回成功而非 404**。这是刻意的：若 DELETE 抛 404 而 PUT null 返回成功，两个「清空」入口的行为就不一致，A4 验收项「`PUT` 的 `color: null` 与 `DELETE` 结果一致」将无法成立。注意这与 `date-marker` / `date-note` 的 DELETE（无记录时 404）**不同**，是有意偏离。
- **验证结果：** ① `npm run type-check` 通过；② `npm test` **28 个测试文件 / 318 个用例全绿**（A3 后为 26 / 298，本次 +2 文件 / +20 用例）；③ 三个端点契约测试全部通过，响应形状为 `{ id, date, color, createdAt }` 且**不含** `updatedAt`；④ 非法颜色（`red`、`['sage','blue']`、缺 `color` 键）均返回 400 且 `error.code === VALIDATION_ERROR`，非法日期（`2026-12-22x`）在 PUT 与 DELETE 上均返回 400，`GET ?from=bad` 同样 400；⑤ `from` / `to` 缺省时退化为全量，只传 `from` 或只传 `to` 时按对应边界过滤，与 `GET /api/v1/date-markers` 行为一致；⑥ 改色后 `id` 不变且 `countRows() === 1`；⑦ `PUT null` 与 `DELETE` 后 `countRows() === 0` 且列表为空，两者等价；⑧ 对无横线日期 `DELETE` 返回 200 且不写入。
- **文档同步：** 发现一处文档缺口并已补齐——`TECH_DESIGN §8.2` 的 v0.3 端点表原本只有 `GET` 与 `PUT`，缺 `DELETE`，而 PLAN A4 明确要求 DELETE 端点；已在表中新增该行并注明「与 `PUT { color: null }` 结果一致、幂等、不返回 404」。`PLAN` A4 三条验收已勾选。
- **遗留问题：** ① 本阶段只做后端，前端尚未接入，`apps/web` 零改动；② ZIP 导出 → 导入往返对 `date_underline_marker` 的一致性验证尚未执行，按 PLAN 安排在阶段 F3 统一验证（导出走整库快照，理论上新表自动包含，但未实测）；③ 未做 `npm run build` 与运行时冒烟（同样留到 F3）。A5（前端 api client 与日历 store）尚未开始。

### 2027-01-01 阶段 A3 完成：日期横线 Repository

- **新增模块：** `apps/server/src/modules/date-underline-marker/` 三个文件——`types.ts`（`DateUnderlineMarker` 领域类型 + `SetDateUnderlineMarkerInput`，后者 `color: string | null`）、`date-underline-marker.repository.ts`（接口仅 `findByRange` / `setByDate`）、`drizzle-date-underline-marker.repository.ts`（实现）。严格按 `TECH_DESIGN §7.3` 只暴露这两个方法，**没有** `findByDate`、`deleteByDate`、排序参数、时间线关联或批量写能力。
- **实现要点：** ① 范围查询复用 `between(date, from, to)` + `asc(date)`，与 `date-marker` 一致，含两端点；② `setByDate` 有色时用 `insert ... onConflictDoUpdate({ target: date, set: { color } })`，`set` 中刻意**不含** `id` 与 `createdAt`，因此改色沿用同一行、`id` 与 `createdAt` 均不变，也不会有同日第二条；③ `color` 为 `null` 走删除分支并返回 `null`，表里因此不存在空色值记录，与契约 `DateUnderlineMarkerSchema` 的 `color` 非空严格对齐。
- **验证结果：** ① `npm run type-check` 通过；② `npm test` **26 个测试文件 / 298 个用例全绿**（A2 后为 25 / 291，本次 +1 文件 / +7 用例）；③ A3 三条验收逐一实测：改色后 `countByDate = 1` 且 `id`、`createdAt` 与首次写入一致；`setByDate(null)` 删除该行且返回 `null`；对不存在的日期 `setByDate(null)` 后总行数不变（未新增记录）；范围查询 `2026-12-01 ~ 2026-12-31` 恰好返回两端点两条并升序，相邻的 `2026-11-30` 与 `2027-01-01` 不串入；区间外无数据时返回空数组。
- **文档同步：** `PLAN` A3 三条验收已勾选。`DATA_MODEL` / `PRD` / `TECH_DESIGN` 无需改动（A3 只实现既有设计，未引入新的表结构或业务规则）。
- **遗留问题：** 模块尚未被 `app/index.ts` 装配，仓储也没有 HTTP 入口，因此目前只有仓储层测试，无端到端覆盖（A4 接上 Service 与 Routes 后补齐）。A4（Service + Routes + 装配）尚未开始。

### 2027-01-01 阶段 A2 完成：contracts `date-underline-marker`

- **新增契约：** `packages/contracts/src/date-underline-marker.ts`，三个 Schema——`UpsertDateUnderlineMarkerRequestSchema`（`color: MarkerColorSchema.nullable()`，`null` 即清空）、`DateUnderlineMarkerSchema`（`id` / `date` / `color` / `createdAt`，**无** `updatedAt`，与 A1 表结构严格对齐）、`DateUnderlineMarkerQuerySchema`（`from` / `to` 均可选，与 `date-markers` 对齐）。`index.ts` 导出三个值 + 三个类型。五色定义直接复用 `date-marker.ts` 的 `MARKER_COLORS` / `MarkerColorSchema`，未新建第二套颜色枚举。
- **验证结果：** ① `npm run type-check`（contracts build + 三工作区）通过；② `npm test` 25 个测试文件 / **291** 个用例全绿（A1 后为 273，本次 +18）；③ 新增拒绝用例逐一实测：未知色名 `red`、空串、逗号拼接多色 `sage,blue`、双色数组 `['sage','blue']`、单元素数组 `['sage']`、重复数组 `['sage','sage']` 全部被拒绝；`{ color: null }` 与单个合法色名被接受；**`{ color: undefined }` 被拒绝**（只有显式 `null` 才表示清空，键缺失与 `undefined` 不等于清空）；实体侧另验证 `color: null` 与缺失 `createdAt` 均被拒绝。
- **文档同步：** `PLAN` A2 两条验收已勾选。`DATA_MODEL §3.5` 与 `PRD §3.4` 无需改动（A1 已同步表结构，A2 只补契约、不改数据形状）。
- **遗留问题：** 契约尚未被任何路由或 Repository 消费（A3–A4 才会接上），因此当前只有单元级校验，无端到端覆盖；`CONTRACTS_VERSION` 仍为 `0.1.0`，按用户决定留到 F2 与版本号一并提升。A3（Repository）尚未开始。

### 2027-01-01 阶段 A1 完成：`date_underline_marker` 数据层 + `APP_VERSION` 去硬编码

- **A1 数据层：** `schema/index.ts` 新增 `dateUnderlineMarker`（`id` / `date` / `color` / `created_at`，无 `updated_at`、无 `deleted_at`、无排序字段），`uniqueIndex('date_underline_marker_date_unique')` 保证一天至多一条；`npx drizzle-kit generate --name date_underline_marker` 生成迁移 `0002_date_underline_marker.sql`（仅含该表 + 唯一索引，未触碰既有 4 张表），`meta/_journal.json` 记为 `idx 2`；`test/test-db.ts` 的 `TABLES` 增补 `date_underline_marker`。
- **`APP_VERSION` 去硬编码（用户要求本阶段顺手处理）：** 新增 `apps/server/src/app/version.ts`，从 `apps/server/package.json` 的 `version` 读取并导出 `APP_VERSION`（源码 `src/app/version.ts` 与产物 `dist/app/version.js` 到 package.json 的相对路径一致，均为 `../../package.json`），读取失败退化为 `unknown` 且不阻断启动；`app/index.ts` 删除硬编码常量改为导入。`ExportService` 与 `/api/v1/system/info` 随之使用真实版本，导出包 `manifest.appVersion` 不再恒为 `0.1.0`。
- **验证结果：** ① `npm run type-check`（contracts build + 三工作区）通过；② `npm test` 25 个测试文件 / 273 个用例全绿；③ 临时校验脚本覆盖 A1 全部四条验收标准并全部 PASS——全新库建表、唯一索引存在、同日第二条被数据库拒绝、`reset()` 清空新表、模拟 v0.2 既有库（预置 0000/0001 与迁移记账）升级后既有 `journal` / `date_marker` / `date_note` 行数与正文零丢失、新表创建、迁移记录累计 3 条；④ 版本解析在源码（tsx）与构建产物（node dist）两条路径均返回 `0.1.0`；⑤ **运行时链路**（事后补验）：临时集成测试走真实 HTTP，`GET /api/v1/system/info` 返回 `0.1.0`、`GET /api/v1/export` 产出包内 `manifest.appVersion` 为 `0.1.0`、`formatVersion` 为 `1`，两者均与 `apps/server/package.json` 的 `version` 相等；⑥ 全仓检索确认生产代码已无硬编码版本常量（仅 `version.ts` 读取 `package.json`，其余命中均为测试自备常量）。临时校验脚本与临时集成测试均用后即删，未留在仓库。
- **未覆盖项（明确说明）：** `readAppVersion()` 读取失败退化为 `unknown` 的分支未被执行验证（需移动或损坏 `package.json` 才能触发，不宜在仓库内做破坏性验证）。该分支仅影响版本展示与包标识，不阻断启动；如后续需要，可抽出读取函数并注入路径参数后补单测。
- **文档同步：** `DATA_MODEL.md` 由「4 张表」更新为 5 张（ER 图、关系表、新增 §3.5 字段说明、§7.1/§7.2 表数量、§8 差异清单新增两条）；`PRD §3.4.4` 新增「`manifest` 应用版本必须真实反映产出该包的版本、不得写死常量」；`TECH_DESIGN §12.2.1` 约束 3 描述保持有效。
- **遗留问题：** `apps/server/package.json` 的 `version` 仍为 `0.1.0`，因此当前包标识仍显示 `0.1.0`。版本号提升属发版决策，需用户确认后统一调整（根与三个工作区 package.json + `CONTRACTS_VERSION`）。A2（contracts）尚未开始。

### 2027-01-01 补打 `v0.2` tag · 新增跨版本长期兼容约束（未改代码）

- **补打 `v0.2` tag：** 仓库此前只有 `v0.1` tag，v0.2 未打 tag，导致无法精确切出「只记日记与标记」的旧版本给不使用时间记录的用户。基准点取 `e468b4b`（v0.2 全量回归验收通过）+ cherry-pick `d638737`（`[FIX]修复文本框高度的bug`，属修 bug 而非新功能，按用户要求计入），生成 commit `83836ad` 并打 annotated tag `v0.2`（`v0.2 MVP2 归档：DateNote + 数据导入导出 + 标记与笔记（含文本框高度修复）`）。已核对该 commit 不含 v0.3 痕迹：无 `docs/PRD_v0.3.md` / `docs/PLAN_v0.3.md`、`MonthCard.vue` 无 `SHOW_JOURNAL_DOT`、迁移仍为 `0000` / `0001`。打 tag 过程使用临时 worktree，未触碰当前分支工作区。
- **新增 `TECH_DESIGN §12.2.1`「长期兼容约束（跨版本共存）」：** ① 迁移尽量只新增表 / 新增列，不修改、不重命名、不删除既有表与列；确有必要改动旧表（删列、重命名、改类型、新增无默认值非空列等）时，**必须在技术决策阶段向用户提出**，说明必要性、对旧版本的影响与替代方案，经确认后才实施，不得在实现阶段自行决定；② 明确跨版本数据包行为（旧版本导入新版本包不执行迁移也不报错，多出的表静默保留、界面不可见，数据不丢失），跨版本交接须提前说明；③ 导出包 manifest 的 `appVersion` 禁止硬编码，当前 `APP_VERSION = '0.1.0'` 需在 v0.3 改为构建期注入。同时在 §12.1 迁移要求中加一条指向 §12.2.1 的入口。
- **验证结果：** `git tag -l` 现为 `v0.1` / `v0.2`；`git worktree list` 仅剩主工作区；工作区干净。代码零改动。
- **遗留问题：** `APP_VERSION` 构建注入尚未实施（已写入 `TECH_DESIGN §12.2.1` 约束 3），可在阶段 A1 顺手改掉或在 F2 收尾处理。

### 2027-01-01 文档索引合并为单一事实源 · `AGENTS.md` 唯一定义

- **用户决策：** 采纳「索引合并」建议，文档清单只维护一处。
- **落地：** ① `AGENTS.md` §项目文档 开头新增声明「本节是项目文档清单的唯一维护位置，`README.md` 只指向本节、不重复列表；新增 / 改名 / 归档文档时只改这里」；② `README.md` §文档索引 由 11 条清单改为一段指向 `AGENTS.md` 的指引，不再重复条目；③ §F2 涉及范围与验收项同步改为「索引只在 `AGENTS.md` 维护、`README` 仅指向、无失效链接」。
- **保留：** `README.md` 顶部版本状态段仍直接链接 `PRD_v0.3` / `TECH_DESIGN_v0.3` / `PLAN_v0.3`（版本级入口，随版本号必然更新，不构成索引漂移）。
- **验证结果：** 文档清单现只有一处来源；索引内 11 条路径全部可访问。代码零改动。
- **遗留问题：** 无。

### 2027-01-01 文档一致性修正 · 开工前对齐（未改代码）

- **触发：** 开工前通读 `AGENTS.md` → `README.md` → 四份 v0.3 文档 → 稳定单份文档，发现 6 处会导致实现或验收出错的残留，逐条修正。
- **U 型图几何统一（影响代码与单测）：** 原「竖线 222px / 窄屏 192px」与 `bottom − arc` 公式自相矛盾（`292 − 78 = 214`），且 `12 + 78 + 222 + 8 ≠ 300`。现统一为桌面 `top` 12 / `arc` 78 / `bottom` 292 / 竖线 214、窄屏 `top` 10 / `arc` 68 / `bottom` 254 / 竖线 186，并在 `UI_DESIGN §7.7.1`、§10.2 与本文档 §2.3、D3、D6 增加纵向恒等式（桌面 `12 + 66 + 214 + 8 = 300`、窄屏 `10 + 58 + 186 + 6 = 260`），明确竖线长度一律由 `bottom − arc` 推导、不硬编码。桌面取值与原型参数（`ui-mockup.html` 的 `U = { h 300, top 12, arc 78, padX 32, bottom 292 }`）完全一致；窄屏按同一比例收紧（原型未含窄屏分支）。
- **`TEST.md` 修正：** 原文称「vitest 仅后端、`apps/web` 无测试」，与事实不符（`apps/web` 已有 `calendar/geometry`、`calendar/dates`、`calendar/markers`、`stores/calendar` 四个单测，`packages/contracts` 有 `contracts.test.ts`，根 `vitest.workspace.ts` 聚合三个工作区）。已改为三工作区口径，并补「前端纯逻辑层」分层约定；「Service 层（阶段 D 起）」改为「v0.1 计划的阶段 D 起」，避免与 v0.3 阶段 D 撞名。
- **索引与路径对齐：** `README.md` 的 UI 设计、开发计划两条旧表述（「v0.2 复制稿 / 待重新制定」）改为现状；`README.md` 与 `AGENTS.md` 的 `docs/TEST_v0.2.md` 改为 `docs/history/v0.2/TEST_v0.2.md`；`TECH_DESIGN §5` 目录树补入 `docs/PLAN_v0.3.md` 并删除层级错位的「（待重新制定）」行；`UI_DESIGN §6.6`、§8.4 与 `PRD §3.2` 中的 `PRD_v0.2` / `TECH_DESIGN_v0.2` / `UI_DESIGN_v0.2` 引用补为 `history/v0.2/` 链接。
- **样例 Excel 条数核实：** 实测 `docs/itime_excel_2026-12-28-16-52-33.xls` 为 18.5 KB，第一个 Sheet 共 11 行（1 行表头 + **10 行数据**），另含 3 个非数据 Sheet。`TECH_DESIGN §12.4.1` 与 §16.5 决策 42 的「21 条」更正为「10 条数据行」，并同步修正「每行增量约 200 字节量级 / 十年约 14–15 MB」的依据表述；`TIMELINE_EXCEL_FORMAT §2` 注明示例即第一个 Sheet 的全部十条数据行、导入只读第一个 Sheet。上限数值（20 MB / 100,000 行 / 3 会话 / 10 分钟）不变。
- **F2 收尾清单补强：** 显式点名文档索引一致性、`TEST.md` 测试范围与实际测试文件一致，并新增「无失效链接」验收项（索引一致性的具体口径随后由上方「文档索引合并」一条取代）。
- **验证结果：** 全量搜索确认现行文档已无 `222` / `192px` 残留；所有 `docs/history/` 链接目标文件均存在。代码零改动（`apps/server/migrations` 仍为 `0000` / `0001`，`packages/contracts` 无 v0.3 类型）。
- **遗留问题：** 无。计划仍为「待开工」，可直接按阶段 A1 开工。

### 2026-12-31 计划制定 · 原型四项新增确认完毕，v0.3 计划重写完成

- **原型确认结论（`docs/ui-mockup.html`，用户逐项看过）**：日期横线、三 Tab、时间线 U 型图、Excel 三步导入弹窗、分类配色弹窗与改色 Popover 视觉均通过；期间按用户要求做了两轮调整——① 时间线整体面积加大（不再照参考图收窄），② U 型弧段线宽由 6px 加粗到 12px 并同步放大点击热区。
- **本轮唯一的规范变更（已写入 `UI_DESIGN_v0.3.md`）**：§7.7.1 U 型图由「高度 240px / `arc` 56 / 竖线 184px / 线宽 6px / 选中 8px / 热区 16px」改为「高度 300px / `top` 12 / `arc` 78 / `bottom` 292 / 竖线 214px（= `bottom` − `arc`）/ 线宽 12px / 选中 16px / 热区 30px」，并新增弧顶 12px 与底部 8px 的描边留白；§10.2 窄屏由「200px / 竖线 144px」改为「260px / `top` 10 / `arc` 68 / `bottom` 254 / 竖线 186px」。§7.7 中央详情补记宽度约 76%、垂直中心约 60%。PRD 与 TECH_DESIGN 的对应条目均为行为级描述，无像素值，无需同步。
- **计划拆分**：按「横线独立交付 → Timeline 数据层 → Excel 导入 → 前端时间线 → 设置页与配色 → 集成收尾」六阶段推进（阶段字母在本版内独立编号，与 v0.1 的 A–J、v0.2 的 A–G 均不冲突）。
- **当时的待确认决策点（见 §5 M1，已于同日确认）：** `TECH_DESIGN §6.2` 原要求四张新表在同一个 migration 中加入，而阶段 A 先独立交付横线，两者存在建表时机的取舍。用户最终选择**拆分为两个 migration**，结论与编号见 §5 M1。
- **遗留问题**：无。代码侧仅有 `MonthCard.vue` 的 `SHOW_JOURNAL_DOT = false`（v0.2 收尾时已落地），其余 v0.3 功能零实现。

### 2026-12-31 文档对齐收尾 · `AGENTS.md` 索引与状态行更新

- 将 `AGENTS.md` 中「`PLAN_v0.3.md` 仍为 v0.2 复制稿」的两处旧表述改为现状（开发计划条目 + v0.3 文档状态行），并把 §F2 收尾清单中对应的过时项替换为「按最终交付状态复核」。
- 复核 `UI_DESIGN_v0.3.md` 与原型数值一致性：300px 高度 / `top` 12 / `arc` 78 / `bottom` 292 / 竖线 214 / `padX` 32 / 线宽 12-12-16-30 / 中央详情 76% + 60% / 窄屏 260-68-254-24（竖线 186）全部一一对应，无偏差。
- 至此四份 v0.3 文档（PRD / TECH_DESIGN / UI_DESIGN / PLAN）与原型互不矛盾，可开工。

### 2026-12-31 决策确认 · M1 Migration 拆分为 `0002` + `0003`

- **用户决策：** 四张新表**拆成两个 migration**，不再合并为一个；阶段 A 与阶段 B 各自闭环，不提前建无人使用的表。
- **落地编号：** 现有 `apps/server/migrations/` 已有 `0000_tranquil_clint_barton.sql` 与 `0001_clear_glorian.sql`，故顺延为 `0002_*`（仅 `date_underline_marker`，阶段 A1）与 `0003_*`（`time_type` / `time_subcategory` / `time_entry`，阶段 B1）。
- **同步改动：** ① 本文档 §5 由「待确认决策点」改为「决策记录」，本项编号 `M1`（避免与阶段任务 D1 撞号）并列出编号表；② §4 阶段 A1 / B1 的「生成 migration」写明具体编号；③ §6.1 依赖关系改为「两个迁移顺序生成、互不阻塞」；④ 状态行改为「计划已定稿，待开工，无待确认决策点」；⑤ `TECH_DESIGN_v0.3.md` §6.2 末条同步改为「按交付阶段拆分两个 migration」。
- **遗留问题：** 无。计划无待确认项，等你检查文档后即可按阶段 A1 开工。

---

## 1. 本版范围

四项新增，**全部待实现**：

| 能力 | 交付内容 | 权威规范 |
|---|---|---|
| 日期横线标记 | 每日期最多一条、五色可改可删，位于日期格底边内侧 | PRD §3.1.6 C、UI §6.8 |
| Timeline 数据与查询 | 四张新表、单日记录查询、分类树、一级类型改色 | TECH §6.2、§7.3、§8.2 |
| Timeline Excel 导入 | `.xls` / `.xlsx` 后端解析、两阶段预览确认、单事务按日期覆盖 | PRD §3.5、TECH §12.4 |
| 只读 U 型时间线 | SVG U 型图 + 中央详情 + 记录列表 + 三 Tab + 两类空状态 | PRD §3.5.6、UI §7.7、TECH §12.5 |

### 1.1 不可越界的不变量

以下每一条都必须在实现与验收中被守住，违反即为范围事故：

1. **时间记录完全只读**：不建 TimeEntry 的通用 `create` / `update` / `delete` / `split` / `merge`，不提供任何编辑 UI、计时按钮、上一日 / 下一日切换、图片导出。
2. **分类只改颜色**：分类管理只允许查看与修改一级类型颜色，不提供新增、改名、删除、合并；连禁用占位按钮都不做。
3. **横线与时间线无关**：Excel 导入不得创建、修改或删除横线；横线只认五色 `MarkerColor`，不开放自定义 HEX。
4. **按日期覆盖的边界**：只替换 Excel 中实际出现的日期，其他日期记录与 ID 不变；不删除任何分类；不触碰日记、附件、DateNote、DateMarker、横线。
5. **原子性**：任一非法行或任一写入失败，整个文件不生效，不出现部分日期/部分分类写入。
6. **ZIP 结构不变**：新表随整库快照导出恢复，不新增 ZIP 条目，不提升 `formatVersion`。
7. **三方互斥**：ZIP 导出、ZIP 导入、Excel 导入共用同一套遮罩与 RequestGate `importing` 语义。
8. **不提前建分析能力**：不建预聚合表、缓存、物化视图、统计 API、图表库或分析面板。

---

## 2. 设计要点速查（实现时直接照此取值，不再二次估算）

### 2.1 已确认常量（不得自行调整）

| 常量 | 值 | 出处 |
|---|---|---|
| `MAX_TIMELINE_EXCEL_SIZE` | 20 MB | TECH §12.4.1、决策 42 |
| `MAX_TIMELINE_EXCEL_ROWS` | 100,000 行 | 同上 |
| `MAX_TIMELINE_PREVIEW_SESSIONS` | 3 个并发 | 同上 |
| `TIMELINE_PREVIEW_TTL_MS` | 10 分钟 | 同上 |
| ZIP 包体上限（既有） | 500 MB | v0.2 `MAX_IMPORT_PACKAGE_SIZE` |

### 2.2 时间类型色板 `TIME_TYPE_COLOR_PALETTE`（8 色有序，顺序不得改动）

`#C97F6B` 陶土棕 / `#7FA98C` 鼠尾草绿 / `#7FA0BE` 雾蓝 / `#C98890` 灰玫瑰 / `#9A8CBE` 灰紫 / `#BFA475` 沙色 / `#7FA8A3` 灰青 / `#A98C86` 陶灰

- 新分类按其在第一个 Sheet 中**首次出现的顺序**分配，以「现有分类数量」为起始下标，耗尽后循环。
- 色板是默认值不是上限：改色面板同时提供自定义 `#RRGGBB`，存储前统一转大写。
- 未来扩容只允许**在数组末尾追加**，不得插入中间或调整既有顺序（否则历史分类颜色整体错位）。

### 2.3 U 型图几何（桌面）

| 项 | 值 |
|---|---|
| 绘制区域高度 | 300px |
| 纵向坐标 `top` / `arc` / `bottom` | 12px / 78px / 292px（与 `ui-mockup.html` 的原型参数一一对应） |
| 弧顶留白 / 底部留白 | 12px / 8px（容纳加粗描边） |
| 弧段竖直高度 | 66px（`arc 78` − `top 12`） |
| 左右竖线长度 | 214px（`bottom 292` − `arc 78`） |
| 左右刻度留白 `padX` | 32px（仅放刻度文字，其余宽度全给弧段） |
| 线宽：底层 / 记录 / 选中 / 热区 | 12px / 12px / 16px / 30px |
| 选中描边 | Accent，比彩色段每侧宽 2px（即 20px 描边垫在 16px 彩条下） |
| 中央详情 | 宽度约腔体 76%，垂直中心约绘制区域 60% |
| 窄屏（§10.2） | 高度 260px / `top` 10 / `arc` 68 / `bottom` 254 / 竖线 186 / `padX` 24；线宽不变 |

纵向恒等式：`12 + 66 + 214 + 8 = 300`（窄屏 `10 + 58 + 186 + 6 = 260`）；竖线长度一律由 `bottom − arc` 推导，不硬编码。

时间轴映射：`0–540` 左竖段、`540–900` 顶部弧段、`900–1440` 右竖段；`24:00` 必须落在右竖段终点。

### 2.4 日期横线视觉

位置距底边 3px、宽度格宽 60% 居中、厚度 2px（缩放下限 2px、上限 4px）、圆角 1px；渲染色为五色各自加深一档（`#D99077` / `#8FB79B` / `#7FA3BF` / `#D48E96` / `#9E8CBF`），数据库仍只存颜色标识。日期格底部**始终预留 5px 横线带**，避免同月内有无横线导致内容上下跳动。

---

## 3. 阶段总览

| 阶段 | 主题 | 任务 | 依赖 | 状态 |
|---|---|---|---|---|
| A | 日期横线标记（前后端独立交付） | A1–A7 | 无 | 已完成（A1–A7 全部勾选） |
| B | Timeline 数据层与只读查询（后端） | B1–B5 | 无（可与 A 并行） | 未开始 |
| C | Timeline Excel 导入（后端） | C1–C8 | B | 未开始 |
| D | Timeline 前端（U 型图 / 列表 / 三 Tab） | D1–D6 | B | 未开始 |
| E | 设置页导入卡片与分类配色 | E1–E4 | C、D | 未开始 |
| F | 集成验收与文档收尾 | F1–F2 | 全部 | 未开始 |

迁移归属：A1 → `0002_*`（`date_underline_marker`）；B1 → `0003_*`（`time_type` / `time_subcategory` / `time_entry`），两个迁移各自独立生成（见 §5 M1）。

---

## 4. 实现计划（阶段与任务拆分）

> 按依赖顺序推进，每完成一个任务勾选其验收项并在「进度日志」追加记录。测试编号对应 `TECH_DESIGN §14.2` 的 v0.3 场景分组；本版不新增独立 TEST 文件，人工验收项直接引用 `PRD §7` 与 `UI_DESIGN §12.4` 的 checklist。

### 阶段 A：日期横线标记

**目标：** 完整交付横线的数据层、接口、日历渲染与选择器，不触碰 Timeline 任何代码。对应 `TECH_DESIGN §6.2 / §7.3 / §8.2`、`UI_DESIGN §6.8 / §7.6`。

#### A1 数据层：`date_underline_marker`

- **涉及范围：** `apps/server/src/infrastructure/database/schema/index.ts` 新增 `dateUnderlineMarker`（`id` / `date` / `color` / `created_at`，**无** `updated_at`、无 `deleted_at`、无排序字段）；`date` 建 `UNIQUE`；生成 migration `0002_*`（仅此一张表，见 §5 M1）；`apps/server/src/test/test-db.ts` 的 `TABLES` 增补新表（子表在前，保证 `DELETE` 顺序不撞外键）。
- **验收标准：**
  - [x] 字段与 `TECH_DESIGN §6.2` DateUnderlineMarker 完全一致，未多加任何列。
  - [x] `UNIQUE(date)` 在数据库层生效：同日插入第二条被拒绝。
  - [x] 迁移在全新环境与既有库升级两种路径下均可应用，既有数据零丢失。
  - [x] `TestDatabase.reset()` 覆盖新表，跨用例不残留。

#### A2 contracts：`date-underline-marker`

- **涉及范围：** `packages/contracts/src/date-underline-marker.ts` 新增 `UpsertDateUnderlineMarkerRequestSchema`（`color: MarkerColorSchema.nullable()`）、`DateUnderlineMarkerSchema`、`DateUnderlineMarkerQuerySchema`（`from` / `to` 可选）；`packages/contracts/src/index.ts` 导出；复用既有 `MARKER_COLORS` / `MarkerColorSchema`，不新建第二套五色定义。
- **验收标准：**
  - [x] `color` 只接受单个 `MarkerColor` 或 `null`，数组、重复值、多色集合均被 Zod 拒绝（对应 `TECH_DESIGN §8.2` 末段）。
  - [x] `packages/contracts/src/contracts.test.ts` 补充上述拒绝用例，全绿。

#### A3 Repository

- **涉及范围：** 新建 `apps/server/src/modules/date-underline-marker/`：`date-underline-marker.repository.ts`（接口）+ `drizzle-date-underline-marker.repository.ts`（实现）+ `types.ts`；只提供 `findByRange` 与 `setByDate`（内部按 `date` upsert：无则插入、有则只更新 `color` 且 `id` 不变、`color` 为 `null` 则删除该行）。不暴露排序、时间线关联或批量写能力（`TECH_DESIGN §7.3`）。
- **验收标准：**
  - [x] 改色后该日期记录数仍为 1，`id` 与改色前一致。
  - [x] `color = null` 删除该行；无记录时 `setByDate(null)` 不产生写入。
  - [x] 范围查询含端点、按日期升序、不串日。

#### A4 Service + Routes + 装配

- **涉及范围：** `date-underline-marker.service.ts`（日期格式与颜色校验、调用仓储）；`date-underline-marker.routes.ts` 提供 `GET /api/v1/date-underline-markers?from=&to=`、`PUT /:date`、`DELETE /:date`；`apps/server/src/app/index.ts` 装配仓储 + Service + Router（挂在业务门禁内，与 `date-markers` 同层级）。
- **验收标准：**
  - [x] 三个端点契约测试通过；`PUT` 的 `color: null` 与 `DELETE` 结果一致。
  - [x] 非法颜色返回 400 且错误码稳定；非法日期格式返回 400。
  - [x] 行为与 `GET /api/v1/date-markers` 的既有约定对齐（`from` / `to` 缺省时退化为全量）。

#### A5 前端 api client 与日历 store

- **涉及范围：** `apps/web/src/api/date-underline-marker.ts`；`apps/web/src/stores/calendar.ts` 增加 `dateUnderlines: Map<string, MarkerColor>`、随年份/范围加载（复用既有 marker 加载时机）与 `setDateUnderline` / `unsetDateUnderline`。
- **验收标准：**
  - [x] 与 `dateMarkers` / `dateNotes` 同一次范围请求完成，不产生额外重复请求。
  - [x] 加载失败不阻断日历渲染，错误经既有 notice 机制提示。
  - [x] 切换年份、缩放、平移不重复拉取已缓存范围。

#### A6 日历格横线渲染与底部空间

- **涉及范围：** `apps/web/src/components/calendar/MonthCard.vue` 新增 `.day-rule` 元素（`bottom: 3px`、`width: 60%` 居中、厚度按 `UI_DESIGN §6.8` 的屏幕钳制换算、圆角取厚度一半、加深渲染色），底部固定预留 5px 横线带；`apps/web/src/styles/tokens.css` 新增 5 个加深色变量（与 `--mark-*` 并列），横线渲染与选择器预览共用同一变量。日记圆点已由 `SHOW_JOURNAL_DOT = false` 停用，本任务只做回归确认，不改其实现。
- **验收标准：**
  - [x] 横线位置、宽度、厚度、圆角与 `UI_DESIGN §6.8` 一致；缩放很小时厚度不低于 2px。
  - [x] 同月内有/无横线的日期格内容不上下跳动（横线带恒定预留）。
  - [x] 荧光笔背景 + 日期笔记 + 横线可同时显示，互不覆盖；选中描边在最上层。
  - [x] 圆点不渲染；`SHOW_JOURNAL_DOT` 改回 `true` 后圆点恢复且不与横线重叠。

#### A7 「标记与笔记」Tab 横线选择器

- **涉及范围：** `apps/web/src/components/journal/MarkerNotePanel.vue` 追加横线选择器：6 项（无 + 五色），单选，再次点击已选中项即取消；预览块为「矩形 + 内部横线」，与上方圆形颜色标记明确区分；`isDirty` 纳入暂存横线；颜色标记、横线、日期笔记**共用同一个「保存」按钮**，一次提交三项。
- **验收标准：**
  - [x] 选择器 6 项、单选、可取消，与 `UI_DESIGN §7.6` 一致。
  - [x] 三项改动只触发一次保存；仅横线改动时也只提交横线请求。
  - [x] 部分失败时提示明确区分已保存项与失败项，本地暂存不整体清空。
  - [x] 切换日期时横线暂存随之重置，不把 A 日期的横线带到 B 日期。

---

### 阶段 B：Timeline 数据层与只读查询（后端）

**目标：** 落地三张 Timeline 表与只读查询能力，为导入（C）与前端（D）提供基础。对应 `TECH_DESIGN §6.2 / §7.3 / §8.2`。

#### B1 数据层：`time_type` / `time_subcategory` / `time_entry`

- **涉及范围：** `schema/index.ts` 新增三表；`time_type.name` 唯一、`time_subcategory` 的 `UNIQUE(time_type_id, name)` 与外键、`time_entry` 的 `CHECK`（`start_minute` 0–1439、`end_minute` 1–1440、`start_minute < end_minute`）与 `(date, start_minute)` 索引、`time_type_id` / `time_subcategory_id` 外键；生成 migration `0003_*`（仅这三张表，见 §5 M1）；`test-db.ts` 的 `TABLES` 增补（`time_entry` → `time_subcategory` → `time_type` 顺序）。
- **验收标准：**
  - [ ] 三表字段与 `TECH_DESIGN §6.2` 一致；**不保存 duration**。
  - [ ] `CHECK` 与 `UNIQUE` 在数据库层生效：非法分钟、`start >= end`、同日重名一级类型、同类型下重名子类型均被拒绝。
  - [ ] 迁移保留既有数据，禁止删库重建。
  - [ ] `TestDatabase.reset()` 覆盖三表。

#### B2 contracts：Timeline 类型与色板

- **涉及范围：** `packages/contracts/src/timeline.ts` 新增 `TimeTypeColorSchema`（仅六位 `#RRGGBB`，存储前转大写）、`TIME_TYPE_COLOR_PALETTE`（§2.2 的 8 色有序常量）、`UpdateTimeTypeColorRequestSchema`（`strict`，仅 `color` 一个字段）、`TimeTypeTreeSchema`、`TimelineDaySchema`（记录 + 分类 + 颜色）、导入预览与提交的请求/响应 schema；`error-codes.ts` 增加导入相关稳定错误码；`index.ts` 导出。
- **验收标准：**
  - [ ] `#RGB`、八位带透明、CSS 颜色名、任意字符串均被拒绝；合法值转大写。
  - [ ] `PATCH` 请求体携带其他字段被 `strict` 拒绝。
  - [ ] 色板 8 色顺序与 `UI_DESIGN §2.4` 表完全一致，并有单测锁定顺序。

#### B3 Repository

- **涉及范围：** `apps/server/src/modules/timeline/`：`timeline.repository.ts` + `drizzle-timeline.repository.ts`（单日记录查询、分类树查询、按名称查找分类）、`time-type-color.repository.ts` + drizzle 实现（按 ID 更新颜色）。返回领域对象，不返回 Drizzle 行结构。
- **验收标准：**
  - [ ] 单日查询按 `start_minute` 升序返回，含子类型与一级类型关联。
  - [ ] 只暴露 `TECH_DESIGN §7.3` 允许的方法，无 TimeEntry 通用增删改。
  - [ ] 未提供分类新增/改名/删除/合并方法。

#### B4 Service

- **涉及范围：** `timeline.service.ts`：单日查询装配（记录 + 分类 + 时长由 `end_minute - start_minute` 重算）、分类树读取、一级类型改色（只更新 `time_type.color`，不批量重写 TimeEntry）。
- **验收标准：**
  - [ ] 时长一律重算，不读取 Excel 的时长列、不落库。
  - [ ] 改色后子类型与既有记录自动继承新颜色，无需重写记录。
  - [ ] 不存在的类型 ID 返回 404 且不产生写入。

#### B5 Routes + 装配

- **涉及范围：** `timeline.routes.ts` 提供 `GET /api/v1/timeline/:date`、`GET /api/v1/timeline-types`、`PATCH /api/v1/timeline-types/:id`；`app/index.ts` 装配（挂在业务门禁内）。
- **验收标准：**
  - [ ] 三个端点契约测试通过；无记录日期返回空数组而非 404。
  - [ ] 非法日期格式返回 400；错误响应格式与既有模块一致（`ok` / `fail` 包装）。

---

### 阶段 C：Timeline Excel 导入（后端）

**目标：** 实现 `.xls` / `.xlsx` 解析、两阶段预览确认与单事务按日期覆盖。对应 `TECH_DESIGN §12.4`、`PRD §3.5`。

#### C1 解析库引入与安全审计

- **涉及范围：** `apps/server/package.json` 增加 `xlsx`（**精确版本，不带 `^` / `~`**）；执行 `npm audit` 并与官方公告核对；审计结论（通过 / 不通过 / 风险项与缓解措施）写入本文档进度日志。
- **验收标准：**
  - [ ] 依赖版本精确锁定，`package-lock.json` 变更仅涉及该包及其传递依赖。
  - [ ] 审计结论已记录在案；**审计不通过则暂停阶段 C 并回报用户，不静默放行**。
  - [ ] 库 API 不外泄：`contracts` 与 Service 不出现 `xlsx` 的类型或导入。

#### C2 解析适配器（单一收口点）

- **涉及范围：** `apps/server/src/modules/timeline/excel/`：`excel-reader.ts` 对外只暴露「读取第一个 Sheet → 规范化二维单元格」；`cellDates: false`、`sheetRows` 设为行数上限、只读打开，不执行宏 / 公式 / 外部链接。
- **验收标准：**
  - [ ] 真实样例 `docs/itime_excel_2026-12-28-16-52-33.xls`（OLE2/BIFF8）与任一 `.xlsx` 均可读取。
  - [ ] 只读第一个 Sheet，其余 Sheet 不合并、不参与结果。
  - [ ] 超过 100,000 行在**读取阶段**即被截断并拒绝，不进入业务校验。
  - [ ] 损坏、加密、无法解析的文件直接拒绝且不抛出原始库异常。

#### C3 规范化与合法性校验

- **涉及范围：** `timeline-import.normalize.ts`：固定八列表头校验（顺序、缺列、额外非空列均拒绝）；日期按 `YYYY-MM-DD` 语义或 Excel 原生日期 + `date1904` 自行换算（禁止经 `Date` 对象引入本地时区）；时间 `HH:mm`（`24:00` 仅限结束时间）；第 4/5 列完全不参与；全空行忽略、部分空行仍校验；同日按 `start_minute` 排序后检测重叠。
- **验收标准：**
  - [ ] `TECH_DESIGN §14.2` Timeline 校验项全覆盖：八列表头、必填、空子类型/备注、空行、非法日期时间、跨天、零时长、`24:00` 边界。
  - [ ] 同日重叠拒绝、首尾相接允许；两个时长列为空或不一致仍按起止时间导入。
  - [ ] 错误响应一次返回多项校验错误，含行号、字段与稳定原因码；日志不输出整行内容或备注。

#### C4 预览会话

- **涉及范围：** 预览存储（内存 Map，`previewId` 不可预测）、TTL 10 分钟、并发上限 3、一次性使用、定期清理；上传文件落 `data/imports/` 受控路径，预览成功后立即清理，失败 / 超限 / 异常三路径同样清理。
- **验收标准：**
  - [ ] 过期、重复提交、服务重启后会话均失效并返回稳定错误码。
  - [ ] 第 4 个并发预览被拒绝。
  - [ ] 临时文件在四条路径上均无残留；清理失败只记告警不掩盖原始错误。
  - [ ] 预览不写数据库，且不长期持有独占窗。

#### C5 分类复用与色板分配

- **涉及范围：** 一级按名称复用或建立、二级在所属一级内复用或建立；新分类颜色按 §2.2 规则分配；重复导入不得重置已有颜色；覆盖后无引用的分类继续保留。
- **验收标准：**
  - [ ] 分配顺序确定且可测：同一样本重复解析得到同一组颜色。
  - [ ] 同一子类型名在不同一级类型下建立为不同实体。
  - [ ] 二次导入后已有分类颜色与自定义颜色均未被重置。

#### C6 提交：单事务按日期覆盖 + 门禁

- **涉及范围：** `timeline-import.service.ts` 的 commit：取 RequestGate `importing` 独占窗 → 窗内二次校验会话 → 单事务内「复用/建立分类 → 只删本次出现日期的既有记录 → 插入全部记录 → 不动其他日期与其他模块表」；成功与异常路径都必须释放门禁；提交后会话失效。
- **验收标准：**
  - [ ] 只替换文件出现的日期；其他日期记录 ID 与内容不变；日记、附件、DateNote、DateMarker、横线完全不变。
  - [ ] 任一分类写入、删除、插入或约束失败 → 整体回滚，结果与导入前完全一致。
  - [ ] 异常路径释放 RequestGate，不出现门禁卡死。
  - [ ] 受影响日期记录可生成新 ID；不删除任何分类。

#### C7 路由与错误契约

- **涉及范围：** `timeline-import.routes.ts` 提供 `POST /api/v1/timeline-import/preview`（multipart，20MB 上限常量与服务同源）与 `POST /api/v1/timeline-import/:previewId/commit`；**路由挂业务门禁之外**，自身请求不计入排空。
- **验收标准：**
  - [ ] 超过 20MB 在上传阶段即拒绝，不进入解析。
  - [ ] 错误码至少区分「文件/格式错误」「数据行校验错误」「预览失效」，前端可只依赖 `code` 分支。
  - [ ] 预览路由不持锁，commit 期间业务请求返回 503。

#### C8 专项测试

- **涉及范围：** `timeline-import.service.test.ts`、`timeline-import.normalize.test.ts`、`excel-reader.test.ts`、`timeline-import.routes.test.ts`，使用真实 `.xls` / `.xlsx` 样例夹具。
- **验收标准：**
  - [ ] 上述 C2–C7 场景全部有自动化覆盖并全绿。
  - [ ] `npm run type-check` exit 0；既有基线用例零回归。
  - [ ] 测试夹具中的 Excel 为最小样本，不把真实个人时间数据提交入库。

---

### 阶段 D：Timeline 前端（U 型图 / 列表 / 三 Tab）

**目标：** 只读时间线 Tab 完整可用。对应 `UI_DESIGN §7.7 / §10.2`、`TECH_DESIGN §12.5`。

#### D1 api client 与 Timeline store

- **涉及范围：** `apps/web/src/api/timeline.ts`；`apps/web/src/stores/timeline.ts`：读取 Calendar store 的选中日期，管理当天记录、分类树、加载态与 `selectedEntryId`；日期变化清空旧详情并重新请求，用请求序号防止旧响应覆盖新日期。
- **验收标准：**
  - [ ] 快速连续切换日期时，较慢的旧响应不覆盖新日期数据。
  - [ ] 日期切换不修改日历缩放、画布位置或年份视口。
  - [ ] 分类树单独缓存，不随日期切换重复拉取。

#### D2 纯几何模块 + 单测

- **涉及范围：** `apps/web/src/calendar/timeline-geometry.ts`：`minutesToPoint(min, width, opts)` 与 `segmentPoints(a, b, width, opts)`，全部参数化（高度、`arc`、`padX`、`top`、`bottom`），不依赖 Vue 或 DOM；`timeline-geometry.test.ts`。
- **验收标准：**
  - [ ] 边界分钟 0 / 540 / 900 / 1440 映射正确，`24:00` 落在右竖段终点，无环绕。
  - [ ] 跨三段的记录、跨段相邻记录、极短记录（如 1 分钟）均生成连续路径。
  - [ ] 几何函数不读取分类名称或备注，不改变真实起止分钟。

#### D3 U 型图组件与中央详情

- **涉及范围：** `apps/web/src/components/timeline/TimelineChart.vue`：灰色底层（12px）、彩色段（12px）、选中 16px + Accent 20px 垫底、透明热区 30px、四处刻度（0:00 / 09:00 / 15:00 / 24:00）、中央详情（时段、重算时长、8px 色点 + 类型 · 子类型、备注最多三行）；可交互弧段提供 `aria-label`、焦点样式与 Enter/Space 操作。
- **验收标准：**
  - [ ] 尺寸、线宽、留白、刻度位置与 `UI_DESIGN §7.7.1` 完全一致（高度 300px / `top` 12 / `arc` 78 / `bottom` 292 / 竖线 214 / 线宽 12-16-30px）。
  - [ ] 极短记录可通过加宽热区点中，且彩色段厚度不因热区变粗。
  - [ ] 未选中时腔体显示轻量提示，不显示骨架、不做呼吸动画。
  - [ ] 键盘可选择弧段并触发详情，焦点样式可见。

#### D4 记录列表与选中联动

- **涉及范围：** `apps/web/src/components/timeline/TimelineList.vue`：按开始时间升序、每项 44px 原生 `button`、左侧 4px 竖条（选中 6px）、时段 / 时长 / 类型·子类型 / 备注单行截断；与弧段共享同一 `selectedEntryId`。
- **验收标准：**
  - [ ] 点列表项时对应弧段加粗，反之亦然；两处高亮同步。
  - [ ] 切换选中不重绘 U 型图、不改变列表滚动位置。
  - [ ] 选中项文字颜色不变（不用反白）。

#### D5 三 Tab 与两类空状态

- **涉及范围：** `apps/web/src/components/journal/JournalPanel.vue` 由两 Tab 扩为三 Tab（日记 / 标记与笔记 / 时间线），等宽 `flex: 1` 避免切换跳动；时间线 Tab 仅右上角保留「分类配色」一个写入口；全局空（尚无任何分类）与单日空（有分类但当天无记录）文案与按钮不同，单日空**不出现导入入口**，全局空只提供一条指向设置页的文本入口。
- **验收标准：**
  - [ ] 三个 Tab 等宽，切换不改变选中日期、不重置日历缩放与画布位置。
  - [ ] 时间线 Tab 内不存在任何编辑控件，也没有上一日 / 下一日按钮。
  - [ ] 两类空状态文案与入口符合 `UI_DESIGN §7.7`；单日空无「新增记录」类控件。

#### D6 窄屏适配

- **涉及范围：** `apps/web/src/styles/` 与时间线组件的窄屏分支：U 型图 260px / `top` 10 / `arc` 68 / `bottom` 254 / 竖线 186 / `padX` 24；中央详情收紧为两行（备注移入列表）；列表允许备注换行两行。
- **验收标准：**
  - [ ] 窄屏浮层中时间线完整可用，不隐藏任何记录。
  - [ ] 线宽在窄屏下保持不变，刻度不压到弧段。

---

### 阶段 E：设置页导入卡片与分类配色

**目标：** 补齐两个写入口的交互闭环。对应 `UI_DESIGN §8.4 / §8.5 / §8.6`、`PRD §3.5.7`。

#### E1 设置页「时间线导入」卡片

- **涉及范围：** `apps/web/src/views/SettingsView.vue` 新增独立卡片，与「数据管理」并列；文案明确区分「ZIP 全量覆盖」与「Excel 只覆盖文件中出现的日期」；日历区域与时间线 Tab 内不放置导入按钮。
- **验收标准：**
  - [ ] 两张卡片并列且文案区分清楚，不产生「Excel 也会覆盖全部数据」的误解。
  - [ ] 卡片内按钮与既有 `BaseButton` 规范一致。

#### E2 三步导入弹窗

- **涉及范围：** 同一弹窗内完成「选择文件 → 预览统计 → 确认提交」；预览显示的 Sheet 名称、覆盖日期数、记录数**全部来自后端响应**，不在前端重算；校验失败时展示行号与原因且不提供「确认导入」按钮；提交中弹窗不可关闭、Esc 与点遮罩无效、按钮禁用。
- **验收标准：**
  - [ ] 三步在同一弹窗内完成，不跳转页面。
  - [ ] 预览统计与后端一致；失败态无确认按钮。
  - [ ] 提交中 `persistent` 生效，遮罩不可撤销；成功与失败都恢复可操作状态。
  - [ ] 成功后自动刷新当前日期时间线与分类树。

#### E3 三方互斥

- **涉及范围：** ZIP 导出、ZIP 导入、Excel 导入共用同一套遮罩语义与 RequestGate `importing`；前端三处入口在进行中均不可达。
- **验收标准：**
  - [ ] 任一进行中，其余两个入口不可点击且无并行路径。
  - [ ] 失败路径同样解除遮罩，不出现卡死。

#### E4 分类配色弹窗与改色 Popover

- **涉及范围：** 时间线 Tab 右上角入口打开配色弹窗：一级类型名称为纯文本、左侧 16px 圆角色块显示当前颜色、子类型缩进标注「继承上级颜色」、无任何操作按钮；点色块打开改色 Popover：8 色板 4×2 网格（每块 24×24、圆角 6px、当前色带 Accent 描边）+ 自定义 `#RRGGBB` 输入，非法输入有错误提示且无法应用。
- **验收标准：**
  - [ ] 弹窗内不存在新增、改名、删除、合并入口，也没有对应禁用占位按钮。
  - [ ] 非法 HEX 无法应用且有 `--error-text` 提示；合法值应用后转大写提交。
  - [ ] 改色后 U 型弧段、列表色条、详情色点同时更新，无需刷新页面。
  - [ ] 色板渲染数据驱动（数组追加即自动换行），不硬编码 8 个色块。

---

### 阶段 F：集成验收与文档收尾

**目标：** 全量回归、人工验收勾选、文档与进度收尾。

#### F1 全量回归

- **涉及范围：** `npm run type-check` / `npm test` / `npm run build`；运行时冒烟（`/api/v1/health`、`/api/v1/timeline/:date`、`/api/v1/timeline-types`、`/api/v1/date-underline-markers`）；ZIP 导出 → 导入往返验证四张新表；`formatVersion` 保持 1 不变。
- **验收标准：**
  - [ ] 三条命令全部 exit 0，无偶发失败（必要时连跑多轮确认稳定）。
  - [ ] ZIP 往返后横线、分类、颜色、时间记录完全一致；未新增 ZIP 条目。
  - [ ] `PRD_v0.3 §7` 三项（横线 / Excel 导入与分类 / U 型时间线）逐条人工验收勾选。
  - [ ] `UI_DESIGN_v0.3 §12.4` 全部视觉项人工验收勾选。

#### F2 文档与进度收尾

- **涉及范围：** `docs/DATA_MODEL.md` 补四张新表、端点与迁移说明（当前尚无 v0.3 内容）；`docs/TEST.md` 若出现新的测试陷阱则补充，并复核其「运行方式 / 测试文件约定」与 `vitest.workspace.ts`、各工作区实际测试文件一致（当前 `apps/web` 已有纯逻辑单测）；`README.md` 版本状态与指向 `AGENTS.md` 的文档索引指引；`AGENTS.md` 的文档索引（唯一维护位置）与状态行按最终交付状态复核；本文档状态行与阶段总览表更新。
- **验收标准：**
  - [ ] 文档之间无互相矛盾的数值或行为描述。
  - [ ] 文档索引只在 `AGENTS.md` 维护，`README.md` 仅指向它、不再重复列表，且索引内所有路径均可访问（无失效链接）。
  - [ ] `data/imports` 与临时文件无残留。
  - [ ] 本文档所有验收项勾选完毕，进度日志含最终结论与遗留问题。

---

## 5. 决策记录

> 当前**无待确认决策点**。开工前已与用户确认的决策记录如下。

### M1 Migration 粒度：拆分为两个 migration（已确认 2026-12-31）

**原冲突点：** `TECH_DESIGN §6.2`（TimeEntry 约束末条）原要求「上述四张表通过**同一个**新的 Drizzle migration 加入」；但本计划阶段 A 先独立交付横线、阶段 B 才交付 Timeline 三表，严格按原表述会让阶段 A 提前建三张无人使用的表。

**用户决策：拆开，各阶段自闭环。** 现有迁移目录已有 `0000`、`0001`，本次顺延为：

| 编号 | 内容 | 归属阶段 |
|---|---|---|
| `0002_*` | `date_underline_marker`（1 张表） | 阶段 A1 |
| `0003_*` | `time_type` / `time_subcategory` / `time_entry`（3 张表） | 阶段 B1 |

- 理由：每个 migration 只含当前阶段真正使用与真正验证的表，避免「建了表但整阶段零引用」的悬空状态；迁移历史也更易回溯定位。
- 已同步：`TECH_DESIGN §6.2` 末条改为「按交付阶段拆分两个 migration」，与本表一致。
- 影响：对数据、接口、`formatVersion` 零影响；两表批次仍各自保留既有数据、禁止删库重建。

---

## 6. 依赖关系与风险

### 6.1 依赖

- A 与 B 无依赖，可并行；迁移各自独立——A1 生成 `0002_*`（横线表）、B1 生成 `0003_*`（Timeline 三表），顺序生成互不阻塞（见 §5 M1）。
- C 依赖 B（分类与记录表必须先存在）。
- D 依赖 B（无查询接口则前端无法联调）。
- E 依赖 C 与 D（导入弹窗需要导入接口，配色弹窗需要分类树与改色接口）。
- F 依赖全部。

### 6.2 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| `xlsx@0.18.5` 存在历史公开安全问题且 npm 版本陈旧 | 供应链风险 | 精确锁定版本 + 引入时审计（C1）+ 不可信输入不进执行路径（不启宏/公式/外链、大小与行数前置拦截）；审计不通过即回到你决策 |
| `.xls`（BIFF8）与 `.xlsx` 日期语义不同 | 日期错位一天 | 关闭库自动日期转换，按 `date1904` 自行换算，禁止经 `Date` 对象；用真实样例断言 |
| 前端无 E2E 框架 | UI 行为只能人工验收 | 几何与色板分配等可测逻辑全部落在纯函数单测（D2、C5），UI 项走 `UI_DESIGN §12.4` 人工 checklist |
| 按日期覆盖误伤其他日期 | 用户历史数据丢失 | 只按「本次文件出现的日期集合」删除 + 单事务 + 失败整体回滚；专项测试覆盖「其他日期 ID 不变」 |
| 门禁未在异常路径释放 | 整个应用被 503 锁死 | 成功与失败路径统一 `finally` 释放；专项测试断言异常后门禁回到 `idle` |
| 横线渲染色与选择器预览不一致 | 所见非所得 | 加深色只在 `tokens.css` 定义一次，日历与选择器共用同一变量 |

---

## 7. 验收清单汇总

- [ ] 阶段 A 全部验收项勾选；`PRD_v0.3 §7`「日期横线标记」5 项通过。
- [ ] 阶段 B、C 全部验收项勾选；`PRD_v0.3 §7`「时间线 Excel 导入与分类」9 项通过。
- [ ] 阶段 D、E 全部验收项勾选；`PRD_v0.3 §7`「每日 U 型只读时间线」7 项通过。
- [ ] `UI_DESIGN_v0.3 §12.4` 全部视觉项通过。
- [ ] 阶段 F 全量回归通过，文档收尾完成，`formatVersion` 仍为 1。