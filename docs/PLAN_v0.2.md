# Daylight v0.2 开发计划（PLAN.md）

> **版本：** v0.2
> **状态：** 制定中（当前进度：A/B/C 阶段已完成，D1/D2 已验收，D3-1 已完成，D3-2/D3-3 已验收，E1 已完成，E2/E3 代码完成待人工验收，E4 已定义待实现）
> **依据文档：** `AGENTS.md` / `docs/LIFE.md` / `docs/PRD_v0.2.md` / `docs/TECH_DESIGN_v0.2.md` / `docs/UI_DESIGN_v0.2.md` / `docs/DATA_MODEL.md`
> **核心目标：** 在 v0.1 基础上实现 DateNote（日期笔记）与全量数据导入/导出。

---

## 进度日志

> 每完成一个任务/阶段，在此追加一条记录：完成内容、验证结果与遗留问题。最新记录在最上方。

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
- **状态：** 代码完成，待人工视觉核对。
- **验收标准：**
  - [ ] 符合 `UI_DESIGN §8.1/§8.2`。
  - [ ] 导出进行中禁止其他操作 → 见 E4。

#### E3 导入弹窗

- **涉及范围：** 文件选择 + 覆盖语义提示 + 自动备份说明 + 二次确认 + 成功/失败反馈。
- **状态：** 代码完成，待人工视觉核对与交互验证。
- **验收标准：**
  - [ ] 符合 `UI_DESIGN §8.3/§8.4`；未选文件时提示「请先选择数据包」。
  - [ ] 导入进行中禁止其他操作 → 见 E4。

#### E4 导出 / 导入进行中的全局互斥

- **涉及范围：** 横切 E2/E3 的约束（不新增页面）：导出与导入进行中，前端禁止用户进行任何其他操作，由弹窗遮罩覆盖整页。对应 `PRD_v0.2 §3.4.7`、`UI_DESIGN §8.3/§8.4`。
  - **导出**：`BaseDialog` 增加 `persistent` 能力（Esc 与点遮罩均不关闭），导出以 `exporting` 驱动一个无操作按钮的进度弹窗（标题「正在导出数据包」+ 旋转指示器 + 进行中文案）；成功触发下载并 Toast，失败按 `ApiError` 提示；**成功与失败都必须在 `finally` 撤销遮罩**，不得卡死。导出不提供取消入口。
  - **导入**：弹窗本就是全屏遮罩，`closeImport` 在 `importing` 期间拦截关闭，按钮禁用；需确认 Esc 与点遮罩同样不生效（不复用 `persistent`，否则正常打开时也无法关闭，故由 `importing` 守卫承担）。
  - **互斥**：导出与导入共用同一套弹窗遮罩，任一进行中时另一入口不可达，同一时刻只允许一个数据传输操作进行。
- **状态：** 文档已定义；导入侧已由现有弹窗遮罩天然满足，导出侧需新增进度弹窗（若尚未落地）。
- **验收标准：**
  - [ ] 导出进行中出现不可关闭的进度弹窗，遮罩覆盖整页：侧边栏导航、卡片内两个按钮及其他可交互元素均不可点击。
  - [ ] 导出进行中 Esc 与点遮罩均不关闭弹窗；导出无取消入口。
  - [ ] 导出成功与失败（含服务端 5xx / 网络异常）后遮罩均在 `finally` 撤销，无卡死。
  - [ ] 导入进行中弹窗为唯一可交互区域：取消 / 开始导入按钮禁用（文案「导入中…」），Esc 与点遮罩均不关闭，整页其他区域不可操作。
  - [ ] 导出与导入同一时刻只允许一个进行，另一入口不可达。
  - [ ] 对应 `TEST_v0.2.md` U01–U06 全部 PASS。

### 阶段 F：集成联调与验收

**目标：** 全量回归与文档收尾。

#### F1 全量回归

- **涉及范围：** 双设备交替 T01 + DateNote N01–N11 + 导入导出 E/I/R/S/C 全用例。
- **验收标准：**
  - [ ] `TEST_v0.2.md` 全部必须通过项 PASS。

#### F2 文档与进度收尾

- **涉及范围：** `DATA_MODEL.md` 将 `date_note` 与导入导出标为 ✅ 已实现；核对 PRD §7 验收清单；更新 README/AGENTS 版本状态。
- **验收标准：**
  - [ ] 文档与实际代码一致，无断链。