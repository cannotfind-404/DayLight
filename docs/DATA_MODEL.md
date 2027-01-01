# Daylight 数据模型（DATA_MODEL）

> 面向**开发者与项目维护者**。本文档以**当前代码为唯一事实依据**（不依据旧文档猜测），完整描述 Daylight 的数据结构、存储方式与数据生命周期。
>
> 状态标记约定：
> - ✅ **已实现**：当前代码中存在，可直接运行。
> - 📋 **计划中**：PRD 已定义，但代码尚未实现。
>
> 主要事实来源（代码）：
> - `apps/server/src/infrastructure/database/schema/index.ts`（Drizzle Schema，权威表结构）
> - `apps/server/migrations/0000_tranquil_clint_barton.sql`（实际迁移 SQL）
> - `apps/server/src/infrastructure/database/client.ts` / `migrate.ts`（数据库初始化）
> - `apps/server/src/infrastructure/storage/file-storage.ts` / `local-file-storage.ts`（文件存储）
> - `apps/server/src/modules/*/`（各模块 Repository / Service / Routes）
> - `apps/server/src/app/paths.ts` / `config.ts` / `index.ts`（数据目录与入口）
> - `packages/contracts/src/*`（API 契约与字段校验）

---

## 1. 整体数据架构

```
┌────────────────────────────────────────────────────────────┐
│  apps/web（前端，Vue 3 + TypeScript）                       │
│    日记 / 日历 / 日期笔记 / 附件上传 / 回收站 / 导入导出      │
└───────────────────────────┬────────────────────────────────┘
                            │ HTTP  localhost /api/v1/*
┌───────────────────────────▼────────────────────────────────┐
│  apps/server（后端，Express）                               │
│    routes → service → repository(drizzle) → SQLite         │
│                                                             │
│    JournalService   AttachmentService   DateMarkerService   │
│        （软删除/恢复）     （上传/读/删）       （upsert）      │
└───────────────┬───────────────────────────────┬─────────────┘
                │ 读写「记录」                    │ 读写「文件」
                ▼                                ▼
┌──────────────────────────┐   ┌─────────────────────────────┐
│  SQLite（WAL 模式）       │   │  文件系统                    │
│  {dataDir}/database/      │   │  {dataDir}/attachments/      │
│    daylight.db            │   │    {year}/{month}/{uuid}.ext │
│    (+ -wal / -shm)        │   │                             │
└──────────────────────────┘   └─────────────────────────────┘
```

```mermaid
flowchart LR
    subgraph web["apps/web（前端 Vue 3）"]
        UI["日记 / 日历 / 笔记 / 附件 / 回收站"]
    end
    subgraph server["apps/server（后端 Express）"]
        R["Routes"]
        S["Service"]
        Repo["Repository（Drizzle）"]
    end
    subgraph sqlite["SQLite（WAL）"]
        DB[("daylight.db<br/>(+ -wal / -shm)")]
    end
    subgraph fs["文件系统"]
        ATT["attachments/<br/>{year}/{month}/{uuid}.ext"]
    end

    UI -->|"HTTP /api/v1/*"| R
    R --> S --> Repo --> DB
    S -->|"FileStorage"| ATT
```

**关键点**：数据分成**两套**——   数据库里的「记录」（4 张表）   与      磁盘上的「文件」（`attachments/` 目录）。二者通过 `journal_attachment.file_path` 字段桥接（详见 §4）。

---

## 2. 数据库 ER 图（当前实际存在的表）

当前代码中**实际存在 5 张表**：`journal`、`journal_attachment`、`date_marker`、`date_note`、`date_underline_marker`。

> 其中 `date_underline_marker` 于 v0.3 阶段 A1 建表（迁移 `0002_date_underline_marker.sql`），对应的 repository / service / routes 与前端展示尚未实现（阶段 A3–A6）。`time_type` / `time_subcategory` / `time_entry` 三张时间线表尚未建表。

```mermaid
erDiagram
    journal ||--o{ journal_attachment : "1:N，journal_id（逻辑外键，无 DB 级 FK）"
    journal {
        text id PK "UUID"
        text date "YYYY-MM-DD；活跃时唯一（部分唯一索引）"
        text content "正文，默认空串"
        text created_at
        text updated_at
        text deleted_at "NULL=活跃；非NULL=回收站"
    }
    journal_attachment {
        text id PK "UUID"
        text journal_id "逻辑外键 → journal.id（无 FK 约束）"
        text file_path "相对路径，如 2026/12/uuid.png"
        text mime_type
        integer file_size
        text created_at
    }
    date_marker {
        text id PK "UUID"
        text date "YYYY-MM-DD；唯一"
        text color
        text created_at
        text updated_at
    }
    date_note {
        text id PK "UUID"
        text date "YYYY-MM-DD；唯一"
        text content "≤30 字符"
        text created_at
        text updated_at
    }
    date_underline_marker {
        text id PK "UUID"
        text date "YYYY-MM-DD；唯一"
        text color "五色之一"
        text created_at "无 updated_at"
    }
```

**表关系小结**：

| 关系 | 类型 | 实现方式 |
|---|---|---|
| journal ↔ journal_attachment | 1 : N | `journal_attachment.journal_id` 指向 `journal.id`，**应用层保证，无数据库级外键约束** |
| journal ↔ date_marker | 无直接关系 | 二者通过 `date` 字段在业务上关联，但 `date_marker` **独立存在**，不依赖日记 |
| journal ↔ date_note | 无直接关系 | `date_note` 按日期独立存在，不依赖日记（与 `date_marker` 同理） |
| journal ↔ date_underline_marker | 无直接关系 | `date_underline_marker` 按日期独立存在，与日记、颜色标记、笔记三者互不影响 |
| journal 与「存在标记」 | 派生 | 不存表，由 `findExistingDates` 动态查询得出 |

---

## 3. 每张表的字段说明

### 3.1 `journal`（日记）

依据：`schema/index.ts`、`migrations/0000_tranquil_clint_barton.sql`、`modules/journal/types.ts`。

| DB 列名 | TS 属性 | 类型 | 约束 | 业务含义 |
|---|---|---|---|---|
| `id` | `id` | text | PRIMARY KEY NOT NULL | 主键，`randomUUID()` 生成 |
| `date` | `date` | text | NOT NULL；**部分唯一索引**（见下） | 日记所属日期，格式 `YYYY-MM-DD` |
| `content` | `content` | text | NOT NULL DEFAULT `''` | 正文（API 层限 50000 字符） |
| `created_at` | `createdAt` | text | NOT NULL | 创建时间，ISO 8601 字符串 |
| `updated_at` | `updatedAt` | text | NOT NULL | 更新时间，ISO 8601 字符串 |
| `deleted_at` | `deletedAt` | text | NULL | 软删除时间；`NULL`=正常日记，非 `NULL`=回收站 |

**唯一约束（关键）**：

```sql
CREATE UNIQUE INDEX journal_active_date_unique
  ON journal (date)
  WHERE "journal"."deleted_at" IS NULL;
```

这是一个**部分唯一索引**：只在 `deleted_at IS NULL` 的行上约束 `date` 唯一。效果是「**同一日期最多存在一篇正常（活跃）日记**」，而已删除的日记不占用该日期的唯一性——这是软删除 + 回收站机制得以成立的核心。

### 3.2 `journal_attachment`（日记图片附件）

依据：`schema/index.ts`、迁移 SQL、`modules/attachment/types.ts`。

| DB 列名 | TS 属性 | 类型 | 约束 | 业务含义 |
|---|---|---|---|---|
| `id` | `id` | text | PRIMARY KEY NOT NULL | 记录主键，`randomUUID()` 生成 |
| `journal_id` | `journalId` | text | NOT NULL；**普通索引（非唯一）** | 所属日记 id，**逻辑外键，无 DB 级 FK 约束** |
| `file_path` | `filePath` | text | NOT NULL；**无唯一约束** | 磁盘文件的相对路径，如 `2026/12/xxxx.png` |
| `mime_type` | `mimeType` | text | NOT NULL | 图片 MIME 类型 |
| `file_size` | `fileSize` | integer | NOT NULL | 文件字节数 |
| `created_at` | `createdAt` | text | NOT NULL | 创建时间 |

约束细节（重要）：

- `journal_id` 上的索引是 `CREATE INDEX journal_attachment_journal_idx ON journal_attachment (journal_id)`，**仅加速查询，不唯一**。
- `file_path` **没有唯一约束**——数据库层面不阻止两条记录指向同一路径（业务上正常不会发生，导入时需校验重复，见 §7）。
- **无外键约束**：`journal_id` 不引用 `journal.id`。删除日记时由应用层（`JournalService.hardDelete`）先删附件记录再删日记记录，保证一致性。

### 3.3 `date_marker`（日期颜色标记）

依据：`schema/index.ts`、迁移 SQL、`modules/date-marker/types.ts`。

| DB 列名 | TS 属性 | 类型 | 约束 | 业务含义 |
|---|---|---|---|---|
| `id` | `id` | text | PRIMARY KEY NOT NULL | 主键，`randomUUID()` 生成 |
| `date` | `date` | text | NOT NULL；**唯一索引** | 标记的日期 |
| `color` | `color` | text | NOT NULL | 颜色值，枚举见下 |
| `created_at` | `createdAt` | text | NOT NULL | 创建时间 |
| `updated_at` | `updatedAt` | text | NOT NULL | 更新时间 |

约束细节：

- 唯一索引 `date_marker_date_unique ON date_marker (date)` → **一个日期只能有一个颜色标记**。
- `color` 的合法值由契约枚举 `MARKER_COLORS` 限定：`terracotta` / `sage` / `blue` / `rose` / `lavender`（`packages/contracts/src/date-marker.ts`）。
- `date_marker` 独立于 `journal` 存在：删除日记不影响该日期的颜色标记。

> ⚠️ 差异提示：PRD §5.2 对 DateMarker 只列了「唯一 ID、关联日期、颜色值」，未提 `created_at`/`updated_at`，但代码中二者实际存在。

---

### 3.4 `date_note`（日期笔记）

依据：`schema/index.ts`、`migrations/0001_clear_glorian.sql`、`modules/date-note/types.ts`。

| DB 列名 | TS 属性 | 类型 | 约束 | 业务含义 |
|---|---|---|---|---|
| `id` | `id` | text | PRIMARY KEY NOT NULL | 主键，`randomUUID()` 生成 |
| `date` | `date` | text | NOT NULL；**唯一索引** | 笔记所属日期，格式 `YYYY-MM-DD` |
| `content` | `content` | text | NOT NULL | 笔记内容，≤30 字符（前端 `maxlength=30` + 后端 Zod 双层硬限制；DB 层不设长度约束） |
| `created_at` | `createdAt` | text | NOT NULL | 创建时间 |
| `updated_at` | `updatedAt` | text | NOT NULL | 更新时间 |

约束细节：

- 唯一索引 `date_note_date_unique ON date_note (date)` → **一个日期只能有一条笔记**。
- `date_note` 独立于 `journal` 与 `date_marker` 存在：日记删除/进入回收站、颜色标记变更均不影响笔记。
- 「内容为空即无笔记」由 service 层处理（清空即删除记录），数据库不存空 `content` 记录。

---

### 3.5 `date_underline_marker`（日期横线标记，v0.3 阶段 A1 已建表）

依据：`schema/index.ts`（`dateUnderlineMarker`）、`migrations/0002_date_underline_marker.sql`。

| DB 列名 | TS 属性 | 类型 | 约束 | 业务含义 |
|---|---|---|---|---|
| `id` | `id` | text | PRIMARY KEY NOT NULL | 主键，`randomUUID()` 生成；改色时保持不变 |
| `date` | `date` | text | NOT NULL；**唯一索引** | 横线所属日期，格式 `YYYY-MM-DD` |
| `color` | `color` | text | NOT NULL | 五色之一（复用 `MARKER_COLORS`） |
| `created_at` | `createdAt` | text | NOT NULL | 创建时间 |

约束细节：

- 唯一索引 `date_underline_marker_date_unique ON date_underline_marker (date)` → **一个日期至多一条横线**，由数据库保证。
- **无 `updated_at`**：改色只更新 `color`，不维护更新时间戳（与 `date_marker` 的字段差异，按 `TECH_DESIGN §6.2` 设计）。
- **无 `deleted_at`**：清空横线直接删除该行，不做软删除。
- 不保存名称、备注、分类、排序字段或时间线关联 ID。
- `date_underline_marker` 与 `journal`、`date_marker`、`date_note` 完全解耦，删除日记或改色标记不影响横线。
- 表已存在但**尚无 repository / service / routes 与前端实现**（阶段 A3–A6 交付），因此当前 API 清单中不含 `/api/v1/date-underline-markers`。

---

## 4. 数据库记录与物理文件的关系

这是理解 Daylight 数据模型最关键的一节，重点解释**附件 `id`、`filePath` 与实际文件三者不是一回事**。

### 4.1 三者的区别

| 概念 | 所属层 | 生成位置 | 磁盘上存在吗 | 作用 |
|---|---|---|---|---|
| `id` | 数据库「记录」层 | `DrizzleJournalAttachmentRepository.create()` 内的 `randomUUID()` | ❌ 不存在 | 标识一条附件**记录** |
| `filePath` | 记录层 → 文件层的**桥接字段** | `LocalFileStorage.save()` 内拼出 | ✅ 就是磁盘相对路径 | 记录里的地址字段，指向磁盘文件 |
| 磁盘文件名 `{uuid}.ext` | 文件「文件」层 | 同上，`save()` 内的 `randomUUID()` | ✅ 存在 | 实际存储的图片 |

### 4.2 完整示例：从上传到落盘（`AttachmentService.upload`）

上传一张 PNG 时，代码发生**两次独立的 `randomUUID()`**：

```mermaid
flowchart TD
    A["POST /api/v1/attachments（multipart file + journalId）"] --> B["journalRepo.findById 校验日记存在"]
    B --> C["storage.save(data, mimeType)"]
    C --> C1["第一次 randomUUID → uuid#1"]
    C1 --> C2["拼 filePath = {year}/{month}/uuid#1.ext"]
    C2 --> C3["写磁盘：{dataDir}/attachments/{year}/{month}/uuid#1.ext"]
    C3 --> D["attachmentRepo.create(...)"]
    D --> D1["第二次 randomUUID → uuid#2"]
    D1 --> D2["insert 记录：id=uuid#2, filePath={year}/{month}/uuid#1.ext"]
    D2 --> E["返回附件记录"]
    C3 -.->|"若 create 失败"| F["storage.delete 回滚已写入的磁盘文件"]
```

最终落盘与落库结果：

```
数据库记录（journal_attachment 一行）：
  id        = "e5f6a7b8-xxxx"          ← uuid#2（randomUUID）
  journalId = "…"                       ← 所属日记 id
  filePath  = "2026/12/a1b2c3d4-xxxx.png"  ← 含 uuid#1

磁盘文件：
  {dataDir}/attachments/2026/12/a1b2c3d4-xxxx.png
```

**关键结论**：

- `id`（uuid#2）与 `filePath` 里的文件名（uuid#1）是**两个不同、无关联的随机值**。
- 磁盘上**没有任何**以 `id` 命名的文件；磁盘文件只能通过 `filePath` 定位。
- 因此，任何「按文件内容判断相同 / 跳过重复拷贝」的逻辑，都必须用 `filePath`（或进一步校验 `fileSize`），**不能用 `id`**——`id` 在文件系统里不存在对应物。

代码依据：
- `LocalFileStorage.save()`：`local-file-storage.ts`（`const id = randomUUID(); const relativePath = \`${year}/${month}/${id}.${ext}\`;`）
- `DrizzleJournalAttachmentRepository.create()`：`drizzle-attachment.repository.ts`（`const id = input.id ?? randomUUID();`）

> 注意：`create()` 支持 `input.id` 覆盖（`CreateAttachmentInput.id` 为可选），当前上传流程**不传** `id`（由 `AttachmentService.upload` 省略）。该入参为将来导入导出「原样保留 id」预留了能力。

---

## 5. 核心数据生命周期

以下描述每个操作发生时，**数据库（DB）与文件系统（FS）分别发生什么**。

### 5.1 日记创建

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `JournalService.create` | 先 `findByDate` 查重 | 无操作 |
| `repo.create` | `INSERT journal(id, date, content, created_at, updated_at, deleted_at=NULL)` | 无操作 |
| 若 `date` 撞唯一索引 | 抛 `UniqueConstraintError` → `JournalAlreadyExistsError` | 无操作 |

### 5.2 附件上传（见 §4.2 流程图）

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `AttachmentService.upload` | 先 `findById(journalId)` 校验日记存在 | — |
| `storage.save` | 无操作 | **写文件**到 `attachments/{year}/{month}/{uuid}.ext` |
| `repo.create` | **插入** `journal_attachment` 记录 | — |
| `create` 失败 | 无记录写入 | **回滚删除**刚写入的文件 |

### 5.3 软删除（进入回收站）

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `JournalService.softDelete` | `UPDATE journal SET deleted_at=now, updated_at=now WHERE id=? AND deleted_at IS NULL` | **不动** |

- 记录仍在，`deleted_at` 非空 → 进入回收站。
- 因部分唯一索引只约束 `deleted_at IS NULL` 的行，删除后**释放**该日期的唯一性（同日期可再建新日记）。
- 附件记录与附件文件**均保留**。

### 5.4 恢复

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `JournalService.restore` | `UPDATE journal SET deleted_at=NULL, updated_at=now WHERE id=? AND deleted_at IS NOT NULL` | **不动** |

- 若目标日期已存在另一篇**活跃**日记，撞部分唯一索引 → 抛 `UniqueConstraintError` → `JournalRestoreConflictError`，**不静默覆盖**。

### 5.5 彻底删除（`hardDelete`）

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `findByIdIncludingDeleted` | 校验存在且 `deleted_at` 非空 | — |
| `attachmentRepo.findByJournalId` | 读出附件列表（`attachmentId` + `filePath`） | — |
| `attachmentRepo.deleteByJournalId` | **删除**该日记全部附件记录 | — |
| `repo.hardDelete` | **删除**日记记录 | — |
| 遍历 `fileRefs` | — | **逐个删除**附件文件；删除失败仅记日志，不抛错 |

### 5.6 单个附件删除

| 步骤 | 数据库 | 文件系统 |
|---|---|---|
| `AttachmentService.delete` | 先 `findById` 取记录 | — |
| `attachmentRepo.delete(id)` | **删除**附件记录 | — |
| `storage.delete(filePath)` | — | **删除**磁盘文件；失败记日志 |

### 5.7 生命周期总览图

```mermaid
flowchart TD
    A["创建日记"] --> B["INSERT journal（deleted_at=NULL）"]
    B -->|"date 冲突"| E1["JournalAlreadyExistsError"]
    B -->|"成功"| C["活跃日记"]
    C --> D["软删除：UPDATE deleted_at=now"]
    D --> F["回收站（附件文件保留）"]
    F --> G{"操作"}
    G -->|"恢复"| H["UPDATE deleted_at=NULL"]
    H -->|"date 冲突"| E2["JournalRestoreConflictError"]
    H -->|"成功"| C
    G -->|"彻底删除"| I["删 journal_attachment 记录"]
    I --> J["删 journal 记录"]
    J --> K["删磁盘附件文件"]
```

---

## 6. 当前数据目录结构

数据目录根由 `AppConfig.dataDir` 决定，默认值来自 `config.ts` 的 `defaultDataDir()`（相对 config 模块向上 4 层的 `data/`，即 **monorepo 根目录下的 `data/`**），可用环境变量 `DAYLIGHT_DATA_DIR` 覆盖。

依据：`config.ts`、`paths.ts`（`resolvePaths`）、`client.ts`（WAL）、`local-file-storage.ts`（attachments 路径）。

```
{dataDir}/                          ← 默认 <monorepo根>/data，运行时自动创建
├── database/
│   ├── daylight.db                 ← SQLite 主文件（记录都在这）
│   ├── daylight.db-wal             ← WAL 日志（运行时伴随文件）
│   └── daylight.db-shm             ← WAL 共享内存（运行时伴随文件）
├── attachments/                    ← 图片附件物理文件（只存文件，不存记录）
│   └── {year}/{month}/{uuid}.{ext} ← 按「年/月/uuid.扩展名」存放
└── logs/                           ← 日志
```

- `daylight.db` 的路径 = `{dataDir}/database/daylight.db`（`paths.ts`）。
- 附件 `filePath` 是**相对路径**（如 `2026/12/uuid.png`），绝对路径 = `{dataDir}/attachments/` + `filePath`（`LocalFileStorage.resolveSafeAbsolutePath`）。
- `.gitignore` 已忽略 `data/`（运行时数据不入库）。

---

## 7. 导入导出设计涉及的数据结构与迁移规则

> ✅ **当前状态：已实现（v0.2 阶段 D2/D3）。** 后端模块：`apps/server/src/modules/data-transfer/`（`export.routes.ts` / `export.service.ts` / `import.routes.ts` / `import.service.ts`）；底层原语：`apps/server/src/infrastructure/backup/`（`export.ts` / `snapshot.ts` / `manifest.ts` / `import-marker.ts` / `recover.ts`）。前端入口：设置页「数据管理」卡片。以下规则为**实现所依据的设计**，与代码一致。

### 7.1 数据包格式（已实现）

> 条目名常量为 `MANIFEST_ENTRY` / `DATABASE_ENTRY` / `ATTACHMENTS_ENTRY`（`infrastructure/backup/export.ts`）；`manifest` 由 `ExportManifestSchema` 校验，字段为 `formatVersion` / `appVersion` / `exportedAt`，当前 `EXPORT_FORMAT_VERSION = 1`，导入只接受等于该值的包（与数据库 migration 版本相互独立）。

```
导出包（zip）
├── manifest                       ← 元数据：formatVersion、appVersion、exportedAt
├── database.sqlite                ← SQLite 数据库文件（含全部 5 张表）
└── attachments/                   ← 全部附件物理文件（按原 filePath 相对路径存放）
```

### 7.2 涉及的既有数据结构

- **数据库**：`journal`、`journal_attachment`、`date_marker`、`date_note`、`date_underline_marker` 全部 5 张表（以 `database.sqlite` 文件整体打包）。整库快照方式与表数量无关，新增表无需改动导出/导入代码。
- **文件**：`{dataDir}/attachments/` 下的全部附件文件。

### 7.3 迁移规则（已实现，与现有 schema 的关联）

1. **数据库整体替换**：用包内 `database.sqlite` 替换本地 `daylight.db`，**不做逐条合并、不按 date/id 对齐 diff**。因是整文件替换，每张表的 `id` 与 `file_path` 天然原样保留。
2. **附件复用**：对包内每个附件按 `filePath` 与本地现状比对：
   - 本地已存在相同 `filePath` 且 `fileSize` 一致 → 跳过物理复制（复用）；
   - 本地缺失 / `fileSize` 不一致 → 从包内复制恢复；
   - 本地有、包内没有 → 标记为待清理（孤儿附件，导入成功后清理）。
3. **关键约束**：导出与导入必须**原样保留 `id` 与 `filePath`**，不得重新生成。这依赖 §4.2 所述 `create(input.id)` 预留能力，以及 `filePath` 作为跨设备稳定标识。
4. **安全性**：导入前对 `database.sqlite` 做 SQLite 完整性校验；先解压到临时目录、最后一步才替换数据库；拒绝非法 `filePath` 与 Zip 路径穿越；拒绝重复附件 `id` / 重复 `filePath`。

> 与现有 schema 的呼应：`journal_attachment.file_path` 无唯一约束（§3.2），因此「重复 filePath」必须由导入逻辑**显式校验**，数据库不会自动兜底。

---

## 8. 代码与文档差异清单

检索过程中发现的代码与 PRD 不一致处（**本文档未擅自修改其他文档**）：

| # | 差异点 | 代码事实 | PRD 描述 |
|---|---|---|---|
| 1 | **DateNote（日期笔记）** | 已完整实现：`date_note` 表、repository、service、routes（`/api/v1/date-notes/:date`）+ 前端编辑区与日历格展示 | PRD §3.3 / §5.2 已定义（v0.2 已实现） |
| 2 | **导入导出** | 已实现：`modules/data-transfer` + `infrastructure/backup`，端点 `GET /api/v1/export`、`POST /api/v1/import` | PRD §3.4 已定义（v0.2 已实现） |
| 3 | **外键约束** | `journal_attachment.journal_id` **无 DB 级外键**（schema 无 `.references()`，迁移 SQL 无 `FOREIGN KEY`） | PRD §5.3「日记与图片附件通过 ID 关联」，易被理解为有外键 |
| 4 | **DateMarker 时间戳** | 实际含 `created_at`、`updated_at` | PRD §5.2 未列这两个字段 |
| 5 | **DateMarker 颜色枚举** | 契约限定 5 色：`terracotta/sage/blue/rose/lavender` | PRD 未列出具体枚举 |
| 6 | **日期横线标记表** | `date_underline_marker` 已建表（v0.3 阶段 A1，迁移 `0002`），repository / service / routes / 前端待阶段 A3–A6 | PRD §3.1.6 已定义（v0.3 待实现） |
| 7 | **应用版本来源** | `apps/server/src/app/version.ts` 读取 `apps/server/package.json` 的 `version`（当前 `0.1.0`），不再硬编码常量 | PRD / TECH 此前未约定版本来源，`TECH_DESIGN §12.2.1` 约束 3 已要求禁止硬编码 |

---

## 附录 A：API 端点清单（当前已实现）

| 方法 | 路径 | 用途 | 对应 Service |
|---|---|---|---|
| GET | `/api/v1/health` | 健康检查 | — |
| GET | `/api/v1/system/info` | 应用名、版本、dataDir | — |
| GET | `/api/v1/journals/dates` | 区间内活跃日记日期列表 | `listExistingDates` |
| GET | `/api/v1/journals/:date` | 按日期取日记（含附件） | `getByDate` |
| POST | `/api/v1/journals` | 创建日记 | `create` |
| PATCH | `/api/v1/journals/:id` | 更新正文 | `update` |
| DELETE | `/api/v1/journals/:id` | 软删除 | `softDelete` |
| GET | `/api/v1/recycle-bin/journals` | 回收站列表 | `listRecycleBin` |
| POST | `/api/v1/recycle-bin/journals/:id/restore` | 恢复 | `restore` |
| DELETE | `/api/v1/recycle-bin/journals/:id` | 彻底删除 | `hardDelete` |
| GET | `/api/v1/date-markers` | 区间内颜色标记 | `findByRange` |
| PUT | `/api/v1/date-markers/:date` | 设置/更新颜色 | `upsert` |
| DELETE | `/api/v1/date-markers/:date` | 删除颜色 | `deleteByDate` |
| GET | `/api/v1/date-notes/:date` | 获取日期笔记 | `getByDate` |
| PUT | `/api/v1/date-notes/:date` | 创建/更新笔记（空即清空） | `upsert` |
| DELETE | `/api/v1/date-notes/:date` | 删除笔记 | `deleteByDate` |
| POST | `/api/v1/attachments` | 上传附件（multipart） | `upload` |
| GET | `/api/v1/attachments/:id` | 读取附件内容 | `read` |
| DELETE | `/api/v1/attachments/:id` | 删除附件 | `delete` |
| GET | `/api/v1/export` | 导出全量数据包（zip 下载，下载结束即删临时文件） | `ExportService.export` |
| POST | `/api/v1/import` | 导入数据包（multipart zip，整体替换） | `ImportService.import` |

## 附录 B：关键约束与限制（代码事实）

| 项 | 值 | 依据 |
|---|---|---|
| 附件大小上限 | 10 MB | `file-storage.ts` `MAX_FILE_SIZE = 10 * 1024 * 1024` |
| 允许图片类型 | jpeg / jpg / png / gif / webp | `ALLOWED_IMAGE_MIME_TYPES` |
| 扩展名映射 | jpeg→jpg, jpg→jpg, png→png, gif→gif, webp→webp | `MIME_TO_EXT`（`local-file-storage.ts`） |
| 日记正文上限 | 50000 字符 | `CreateJournalRequestSchema.content.max(50000)` |
| 日期格式 | `YYYY-MM-DD` | `DateStringSchema` 正则 |
| 主键格式 | UUID | `IdSchema = z.string().uuid()`，`randomUUID()` 生成 |
| 时间字段格式 | ISO 8601 字符串（text 存储） | `nowIso()` = `new Date().toISOString()` |
| SQLite 模式 | WAL | `client.ts` `pragma('journal_mode = WAL')` |