# Daylight v0.2 开发计划（PLAN.md）

> **版本：** v0.2
> **状态：** 制定中（当前进度：A/B/C 阶段已完成，D1/D2 已验收，D3/D4 方案已确认，进入实现）
> **依据文档：** `AGENTS.md` / `docs/LIFE.md` / `docs/PRD_v0.2.md` / `docs/TECH_DESIGN_v0.2.md` / `docs/UI_DESIGN_v0.2.md` / `docs/DATA_MODEL.md`
> **核心目标：** 在 v0.1 基础上实现 DateNote（日期笔记）与全量数据导入/导出。

---

## 进度日志

> 每完成一个任务/阶段，在此追加一条记录：完成内容、验证结果与遗留问题。最新记录在最上方。

### 2026-12-24 阶段 D3/D4 · 方案确认（进入实现）

- **内容**：D3/D4 导入与中断恢复方案完成第二轮对齐，用户确认关键决策并补充三项安全条件。
  - **决策 1**：数据库替换采用 A1——`DatabaseProvider` + getter 间接层；替换后 Repository/Service 自动使用新连接。
  - **决策 2**：导入后对新库幂等执行 `runMigrations` 作为迁移安全网（无 schema 版本校验）。
  - **决策 3**：自动备份与正式导入合并在同一 `importing` 全互斥窗口。
  - **决策 4**：上传与前置校验允许与导出并发，但多个导入互斥。
  - **安全条件 1**：回滚失败 → 不释放门禁、保持应用不可用、保留标记、下次启动重试回滚。
  - **安全条件 2**：marker 删除是提交点；删除失败 → 不报告成功，进程内回滚使当前状态与下次启动一致。
  - **安全条件 3**：请求计数 at-most-once，覆盖正常结束、异常结束、客户端断开。
- **文档更新**：PLAN §4 重排导入流程（先校验后备份）、§4/§9.3/D3/D4 落 A1 重装配与提交点语义；TEST 修正 S03 的 `manifest` 条目名、新增 S15/S16/S17。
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
- **遗留问题**：导出与 D1 备份共用同一并发前置条件（快照与附件复制之间存在时间差），需由 D3 的请求阻断保证期间无写操作；`exports/` 中超过 1 小时的 `.staging-*` / `.tmp-*` 残留会在下次导出开始时清理。
- **下一步**：D3 导入（待 D2 验收确认后开始）。

### 2026-12-24 阶段 D1 · 完成待验收（备份 / 还原原语）

- **内容**：
  - `app/paths.ts` 仅新增 `backupsDir`（`data/backups/` 启动即建）。`exports/` 留给 D2、`.import-tmp/` 与 `import-in-progress.json` 留给 D3，不在 D1 创建用不到的目录。
  - 新增 `infrastructure/backup/snapshot.ts`：`snapshotDatabase`（WAL checkpoint + better-sqlite3 `.backup()` 生成一致快照）、`createBackup`（快照 → 复制附件 → 一致性校验 → 暂存目录 rename 提交）、`inspectDatabaseFile`（只读打开 + `PRAGMA integrity_check` + 返回附件清单并校验相对路径安全）、`restoreFromBackup`（校验备份 → 库「临时文件 + rename」原子替换并清除旧 WAL/SHM/回滚日志 → 附件「暂存目录 + 两次 rename」切换）。
  - 失败一律抛 `StorageError` 并清理暂存目录；备份目录全程只读，还原可重复执行。
  - **并发前置条件写进函数注释**：`createBackup` 要求调用方保证期间无并发写（快照与附件复制存在时间差）；`restoreFromBackup` 要求调用方先关闭连接、期间无请求读写正式目录、返回后重新打开。
  - **附件切换改为「先备好、再 rename」**：复制失败时正式目录完全不受影响；切换失败则把旧目录放回原位，避免留下半套数据。
  - **修正只读校验的副作用**：只读打开 WAL 模式的库会在库文件旁生成 `-wal`/`-shm`，校验后立即清除，保证备份目录内容稳定、不被写入。
- **验证**：server type-check 通过；全量 type-check 通过；全量测试 16 文件 / 182 例通过（新增 8 例）；`npm run build -w @daylight/server` 通过。
- **关键决策落地**：一致性校验保证「快照库引用的附件必须都在备份内」，避免产出不可还原的备份；还原前先校验备份完整，备份有问题时正式数据完全不动；还原不触碰导入标记（标记生命周期留给 D3/D4）。
- **遗留问题**：还原要求调用方先关闭数据库连接（Windows 上打开中的库文件无法替换），该前置条件由 D3 的请求阻断 + D4 的启动期恢复保证；D1 自身不提供互斥锁。导出/导入路由与热切换装配尚未开始（D2/D3）。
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

**阶段 0 —— 前置校验（任一失败即中止，原数据不动）：**

1. **二次确认**：UI 明确告知「将覆盖当前全部数据」。
2. 解压 zip 到**临时目录**，全程防路径穿越（Zip Slip）。
3. 校验 `manifest`：`formatVersion` 不兼容 → 拒绝（当前仅有 ZIP 格式版本 `EXPORT_FORMAT_VERSION`，无独立数据库 schema 版本校验）。
4. 校验 `database.sqlite`：SQLite 完整性检查（`PRAGMA integrity_check`）不通过 → 拒绝。
5. 校验附件清单：出现**重复附件 id** 或**重复 filePath** → 视为非法数据包，拒绝。
6. 校验 `filePath` 安全：拒绝 `../`、绝对路径、越界路径、非法路径分隔符。

**阶段 0.5 —— 自动备份（仅在前置校验全部通过后执行，坏包不触发备份）：**

7. **自动备份**当前本地数据（数据库 + 附件）；备份失败 → 中止导入。

**阶段 1 —— 准备（临时区，未触碰正式数据）：**

8. 按 `filePath` 将包内附件准备到临时附件目录，逐条执行「复用 / 恢复」判定（见 §5）。

**阶段 2 —— 切换（临界步骤，全程处于 importing 全互斥窗口）：**

9. 进入 `importing` 全互斥窗口（挡全部业务请求、排空在途请求），自动备份与本阶段合并同一窗口（决策 3）。
10. 关闭当前 SQLite 连接，用包内 `database.sqlite` 整体替换本地数据库（`replaceDatabaseFile` + 清理旧 WAL/SHM 附属文件）。
11. 重开连接（`createDb`），并对新库幂等执行 `runMigrations`（迁移安全网）。
12. 通过 `DatabaseProvider.swap` 重装配，使所有 Repository/Service 自动使用新连接（A1 getter 间接层，方法体零改动）。
13. 应用附件（复用/恢复判定见 §5）。
14. 清理**孤儿附件**（不再被新库引用的旧附件）。

**阶段 3 —— 失败处理：**

- 换库之前的任何失败 → 丢弃临时目录，原数据库与附件保持导入前状态、可继续使用。
- 换库/重装配失败（文件占用 / 权限不足 / 迁移失败）→ 从自动备份回滚，原数据库可用。
- **仅在导入成功（删标记）后**清理孤儿附件；失败时**不得清理**。
- 回滚失败 → 不释放门禁、保持应用不可用、保留标记，下次启动重试（见 §9.3 安全条件）。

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
├── backups/{时间戳}/        # 导入前自动备份（database/ + attachments/ 全量副本）
├── .import-tmp/             # 导入临时解压/暂存区（与正式目录同卷，保证 rename 原子）
└── import-in-progress.json  # 导入状态标记
```

#### 9.2 标记如何持久化

- 单标记文件 `import-in-progress.json`，**原子写**（先写 `.tmp` 再 rename），放在 `database/`、`attachments/` 之外，不受替换操作影响。
- 内容极简：`{ "backupDir": "...", "phase": "..." }`；`phase` 仅用于诊断日志，**恢复逻辑不依赖它**（恢复永远回滚，从不前进续跑）。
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

#### 9.4 下次启动如何检测并恢复

- 在 `index.ts` 中把恢复插在**打开数据库之前**：

  ```text
  resolvePaths() → recoverIfNeeded(paths) → createDb() → runMigrations() → createApp() → listen()
  ```

- `recoverIfNeeded`：标记存在 → 用 `marker.backupDir` 回滚（还原数据库 + 附件）→ 删标记 → 继续正常启动。必须先恢复再 `createDb`，避免打开半替换的库。

#### 9.5 恢复中再次中断的安全性（幂等恢复）

- 核心不变量：**备份目录在恢复期间只读、永不被改动**；恢复 = 从备份「复制」回正式目录，天然幂等（中断 → 标记还在 → 下次再复制，源不变、结果一致）。
- 提交点仍是「删标记」，且严格排在数据库、附件**都**还原完成之后。
- 数据库还原用「临时文件 + rename」保证单文件原子；附件还原用「删旧 + 复制备份」（可中断，幂等重跑即自愈）。
- 防御性兜底：标记存在但 `backupDir` 缺失/损坏时，不静默继续，明确报错让用户处理（正常顺序下不会发生，因「备份失败即中止、不写标记」）。

#### 9.6 测试「换库成功、附件未应用」的中断

- 导入与恢复抽成**可注入的纯函数**：`importPackage(pkg, paths, { failpoint? })`（`failpoint` 为测试专用回调，默认 no-op）与 `recoverFromInterruptedImport(paths)`。
- 测试流程：造数据 → 导出包 → 启动导入并在 `phase === 'db-swapped'` 触发 failpoint 中断 → 断言「标记存在、库已替换、附件未就位」→ 调用恢复函数 → 断言「数据库与附件完全等于导入前备份状态」。
- 与 `TEST_v0.2.md` 的 S08（导入过程中断）/ S09（数据库替换失败）对齐。

#### 9.7 执行顺序（供实施）

1. 抽「备份/还原」原语（WAL checkpoint 后用 better-sqlite3 `.backup()` 生成一致快照 → 复制 `database/` + `attachments/`），导入与恢复共用。
2. 按 §9.3 顺序实现导入（含标记的写/删时机）。
3. 实现启动期 `recoverIfNeeded`。
4. 加 failpoint 注入点（test-only）。
5. 编写中断恢复测试，并与 `TEST_v0.2.md` S08/S09/S15/S16/S17 对齐。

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
- **路径：** 本步骤只新增 `backups/` 一个目录（`DataPaths.backupsDir`）。`exports/` 由 D2 引入，`.import-tmp/` 与 `import-in-progress.json` 由 D3 引入，避免提前创建用不到的目录。
- **验收标准：**
  - [x] 备份可完整还原到导入前状态（数据库 + 附件一致）。

#### D2 导出

- **涉及范围：** 一致性快照 → 打包 `manifest` / `database.sqlite` / `attachments/` → 原子落盘（临时文件 + rename）。新增 `exports/` 作为临时生成目录（`DataPaths.exportsDir`），导出完成后清理。
- **验收标准：**
  - [x] E01–E08（空库、多图、回收站、特殊字符、中断、重复导出）。

#### D3 导入

- **涉及范围：** 解压到临时目录 → 校验（`formatVersion` / SQLite 完整性 / 附件清单 / 路径安全）→ 附件复用/恢复 → 最后换库（关闭连接 → 替换 → 重开 + `runMigrations` + `DatabaseProvider.swap` 重装配）→ 清孤儿；写/删 `import-in-progress.json` 标记。
- **新增基础设施：**
  - `DatabaseProvider`（可变 `{sqlite, db}` + `swap`），Repository 改 getter 注入、方法体零改动，`ExportService` 的 `sqlite` 改 getter。
  - `RequestGate` 三态（`idle` / `exporting` / `importing`）：导出挡写、导入挡全部；导入请求自身不进在途计数。
  - 导入路由（上传 500MB 接收与 apply 分离）；yauzl 解压 + Zip Slip 防护（yauzl 移入 dependencies）。
- **验收标准：**
  - [ ] I01–I06、R01–R09、S01–S17、C01–C10、N11。

#### D4 中断恢复

- **涉及范围：** `recoverIfNeeded` 接入启动（`createDb` 前）；幂等回滚；failpoint 注入点（test-only）；marker 删除失败提交点语义与回滚失败「保持不可用」处理（安全条件 1/2）；请求计数 at-most-once（安全条件 3）。
- **验收标准：**
  - [ ] S08/S09/S15/S16/S17 及 §9.6「换库成功、附件未应用」中断场景可恢复。

### 阶段 E：导入导出前端

**目标：** 设置页「数据管理」卡片与导入弹窗。对应 `UI_DESIGN §8`。

#### E1 api client 与文件下载 / 上传

- **涉及范围：** `system.ts` 扩展导出下载与导入上传调用。
- **验收标准：**
  - [ ] 导出触发下载；导入上传 zip 并透传后端结果。

#### E2 设置页「数据管理」卡片

- **涉及范围：** 设置页新增「数据管理」卡片：说明文字 + 「导出数据包」「导入数据包」按钮。
- **验收标准：**
  - [ ] 符合 `UI_DESIGN §8.1/§8.2`。

#### E3 导入弹窗

- **涉及范围：** 文件选择 + 覆盖语义提示 + 自动备份说明 + 二次确认 + 成功/失败反馈。
- **验收标准：**
  - [ ] 符合 `UI_DESIGN §8.3/§8.4`；未选文件时提示「请先选择数据包」。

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