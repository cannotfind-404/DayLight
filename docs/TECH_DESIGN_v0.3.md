# Daylight — 技术架构设计文档（TECH_DESIGN.md）

> **项目名称：** Daylight  
> **当前版本：** v0.2  
> **架构定位：** Local-first Modular Monolith（本地优先的模块化单体架构）  
> **核心技术方向：** Vue 3 + TypeScript + Node.js + SQLite + Drizzle ORM  
> **当前实现范围：** Calendar + Journal + DateNote + 数据导入导出  
> **架构目标：** 为 Daylight 完整长期愿景提供稳定的底层技术基础，而不局限于当前 MVP。

---

# 1. 架构设计目标

## 1.1 项目背景

Daylight 是长期个人生活系统，完整愿景包含 Calendar、Journal、Vision Board、Goals / Projects / Tasks / Planning、Time Tracking、Life Archive、Insights & Reflection、AI Companion、Personalization 等模块。

当前 v0.2 仅实现 Calendar、Journal、DateNote 与数据导入导出，但底层架构需能支持其余模块逐步加入而不反复推倒重来。

## 1.2 核心架构目标

### A. 长期可扩展

- 新增功能不应要求重写现有核心模块。
- 模块之间保持清晰的数据和业务边界。
- 新增 AI、搜索、时间管理等能力时，不应破坏已有日记和日历数据。
- 支持未来增加更多个人数据类型。

### B. Local-first

- 用户数据默认存储在本地。
- 核心生活记录不依赖云端服务器。
- 应用关闭后数据仍然存在。
- AI 访问数据必须经过明确的数据访问接口。
- 未来可以扩展云同步，但不能让云端成为本地核心数据运行的必要条件。

### C. AI-ready

未来 AI 需要能够：

- 读取用户授权的数据。
- 根据问题检索相关个人记录。
- 理解日记、目标、项目、时间记录之间的关联。
- 生成分析和建议。
- 在获得明确授权后创建或修改数据。
- 记录 AI 使用了哪些数据和上下文。

因此，AI 不应直接操作数据库，而应通过应用提供的业务接口访问数据。

### D. 可维护和可测试

- 使用明确的模块边界。
- 业务逻辑不与 UI 绑定。
- 数据访问不与业务规则绑定。
- 外部服务通过适配器接入。
- 重要业务逻辑可以独立测试。
- 数据库结构变更必须使用迁移机制。

### E. 控制架构复杂度

不因为未来可能存在大量功能，就提前引入不必要的基础设施。

当前采用模块化单体，而不是微服务。

---

# 2. 总体架构

## 2.1 架构模式

采用：

**Local-first Modular Monolith + Layered Architecture**

即本地优先的模块化单体架构，并在应用内部进行分层。

核心特点：

- 一个应用运行时。
- 一个本地数据库。
- 一个统一的 API 层。
- 多个职责清晰的业务模块。
- 统一的文件存储接口。
- 统一的外部服务接入层。
- AI 能力作为独立业务模块接入。

不采用微服务拆分。

## 2.2 总体架构图

```mermaid
flowchart TB
    subgraph Client["Frontend — Vue 3 + TypeScript"]
        UI["UI Components"]
        Pages["Pages & Layout"]
        Stores["State Management"]
        ClientAPI["API Client"]
        UI --> Pages
        Pages --> Stores
        Stores --> ClientAPI
    end

    subgraph Application["Application Layer — Node.js"]
        API["API Routes / Controllers"]
        Services["Application Services"]
        Modules["Business Modules"]
        API --> Services
        Services --> Modules
    end

    subgraph Domain["Domain Layer"]
        Calendar["Calendar"]
        Journal["Journal"]
        Vision["Vision Board"]
        Goals["Goals & Projects"]
        Tasks["Tasks & Planning"]
        Time["Time Tracking"]
        Archive["Life Archive"]
        AI["AI Companion"]
        Settings["Settings"]
    end

    subgraph Infrastructure["Infrastructure Layer"]
        Repositories["Repository Implementations"]
        DB["SQLite + Drizzle ORM"]
        Files["Local File Storage"]
        Search["Full-text Search"]
        LLM["LLM Provider Adapter"]
    end

    Modules --> Domain
    Domain --> Repositories
    Repositories --> DB
    Modules --> Files
    Modules --> Search
    AI --> LLM
```

图中所有业务模块代表完整项目的架构边界，不代表当前版本都需要实现。

## 2.3 架构分层

| 层级 | 职责 | 不应该承担的职责 |
|---|---|---|
| Presentation | 页面、组件、交互、视觉展示 | 数据库操作、核心业务规则 |
| Application | API、用例编排、事务协调 | 具体 UI 实现 |
| Domain | 核心业务模型和业务规则 | 直接依赖 Vue、SQLite 或第三方 API |
| Infrastructure | 数据库、文件系统、外部 API、搜索实现 | 决定业务规则 |

依赖方向：

```text
Presentation
     ↓
Application
     ↓
Domain

Infrastructure → 实现 Domain/Application 定义的接口
```

核心原则：

**Domain 不应该依赖具体技术实现。**

例如，日记业务不应该知道自己使用的是 SQLite 还是未来的其他数据库。

---

# 3. 技术选型

## 3.1 前端

| 技术 | 选择 | 职责 |
|---|---|---|
| Framework | Vue 3 | UI 框架 |
| Language | TypeScript | 类型系统 |
| Build Tool | Vite | 开发和构建 |
| State Management | Pinia | 前端状态管理 |
| Routing | Vue Router | 页面路由 |
| Styling | CSS / CSS Variables | 样式与设计 Token |
| UI Components | 按需选择 | 基础交互组件 |

要求：

- 使用 TypeScript Strict Mode。
- 业务逻辑尽量从 Vue 组件中分离。
- Pinia 管理 UI 状态和必要的客户端状态，不作为数据库替代品。
- 服务器数据以 API 返回结果为准。
- 设计 Token 统一管理，不在组件中随意硬编码颜色和尺寸。

日历的缩放比例、画布位置、选中日期属于 UI 状态，不应直接作为日记业务数据保存。

## 3.2 后端

| 技术 | 选择 | 职责 |
|---|---|---|
| Runtime | Node.js | 应用服务运行环境 |
| Language | TypeScript | 统一语言 |
| API Layer | 轻量 HTTP API | 前后端通信 |
| ORM | Drizzle ORM | 数据库访问 |
| Validation | Zod | API 输入验证 |
| Logging | 结构化日志 | 运行问题排查 |

后端采用模块化单体。

不需要为了当前项目引入复杂的企业级后端框架。

## 3.3 数据库

**SQLite**

选择原因：

- 适合个人应用。
- 本地运行简单。
- 不需要独立数据库服务器。
- 支持事务。
- 支持索引和关系查询。
- 支持全文搜索扩展。
- 可以通过迁移逐步演进数据库结构。

**Drizzle ORM**

负责：

- Schema 定义。
- 类型安全的数据访问。
- 查询构建。
- 数据库迁移。

数据库结构应通过迁移文件管理，不允许开发过程中直接修改正式数据库结构而不记录迁移。

## 3.4 文件存储

采用本地文件系统存储图片等附件。

数据库只保存附件元数据和文件引用，不直接保存图片二进制内容。

未来可以通过统一 Storage 接口扩展其他存储后端。

## 3.5 AI 接入

未来通过统一 LLM Provider Adapter 接入外部模型服务。

AI 模块不应直接依赖某一个模型厂商的 API 格式。

模型请求应由后端发起。

API Key 不得暴露给浏览器前端。

v0.2 不实现 AI 功能，但应避免架构上把 AI 限制为直接访问数据库或直接访问前端状态。

## 3.6 暂不引入的基础设施

- 微服务。
- Kubernetes。
- Redis。
- 消息队列。
- 独立搜索服务器。
- 独立向量数据库。
- 分布式缓存。
- 多数据库集群。

当实际需求出现时再评估是否需要。

---

# 4. 项目目录结构

建议采用前后端分离目录，但仍然在同一个代码仓库内开发和维护。

```text
daylight/
│
├── apps/
│   ├── web/                    # Vue 前端
│   │   └── src/
│   │       ├── app/            # 应用初始化、路由、全局配置
│   │       ├── components/     # 通用 UI 组件
│   │       ├── layouts/        # 页面布局
│   │       ├── modules/        # 前端业务模块
│   │       ├── stores/         # Pinia Stores
│   │       ├── services/       # API Client
│   │       ├── styles/         # 全局样式、设计 Token
│   │       └── utils/          # 通用工具
│   │
│   └── server/                 # Node.js 后端
│       └── src/
│           ├── app/            # 服务启动、配置
│           ├── api/            # API Routes / Controllers
│           ├── modules/        # 业务模块
│           ├── infrastructure/# 数据库、文件系统、外部服务
│           ├── shared/         # 通用基础设施
│           └── index.ts
│
├── packages/
│   ├── contracts/              # 前后端共享 API 类型和 Schema
│   └── shared/                 # 无运行时依赖的共享工具
│
├── data/                       # 本地运行数据，不进入 Git
│   ├── database/
│   ├── attachments/
│   ├── backups/                # 导入前自动备份（database/ + attachments/）
│   ├── exports/                # 导出临时目录，导出完成即清理
│   ├── imports/                # 导入临时区（upload-*.zip / unzip-* / import.marker）
│   └── logs/
│
├── docs/
│   ├── LIFE.md
│   ├── DATA_MODEL.md
│   ├── PRD_v0.2.md
│   ├── TECH_DESIGN_v0.2.md
│   ├── UI_DESIGN_v0.2.md
│   ├── TEST.md
│   ├── TEST_v0.2.md
│   ├── ui-mockup.html
│   └── history/            # 旧版归档
│       └── v0.1/
│
├── AGENTS.md
├── PLAN_v0.2.md（如已创建）
├── package.json
└── README.md
```

说明：

- `apps/web` 和 `apps/server` 是两个运行端。
- `packages/contracts` 存放双方共享的接口定义。
- 整个仓库使用 npm workspaces 管理 `apps/` 与 `packages/`（详见 §16.2）。
- `data/` 是运行时数据，不是源代码。
- `docs/` 保存项目文档。
- 实际开发时可以根据工程规模调整目录，但必须保留清晰的职责边界。

不要在每个业务模块中重复实现数据库连接、日志、文件操作和配置读取。

---

# 5. 业务模块设计

## 5.1 完整项目的模块边界

| 模块 | 主要职责 | 当前版本 |
|---|---|---|
| Calendar | 日期浏览、日历状态、日期导航 | v0.1 |
| Journal | 日记创建、编辑、删除和附件 | v0.1 |
| DateNote | 日期笔记（每日期一条，≤30 字符） | v0.2 |
| Vision Board | 愿望和图片管理 | 暂缓 |
| Goals | 人生方向和长期目标 | 暂缓 |
| Projects | 项目管理 | 暂缓 |
| Tasks | 任务和行动管理 | 暂缓 |
| Planning | 计划和排程 | 暂缓 |
| Time Tracking | 实际时间记录 | 暂缓 |
| Life Archive | 个人历史资料和记忆 | 暂缓 |
| Insights | 分析和反思 | 暂缓 |
| AI Companion | AI 对话、检索和工具调用 | 暂缓 |
| Settings | 应用配置和用户偏好 | 基础部分 |

模块之间不应直接操作对方的数据库表。

跨模块交互通过应用服务、明确的接口或领域事件完成。

## 5.2 当前版本实现原则

v0.2 只需要真正实现：

- Calendar Module。
- Journal Module。
- DateNote 模块。
- Date Marker 相关能力。
- 数据导入导出。
- Local Storage。
- 基础 Settings。

不需要创建所有未来模块的空文件夹、空服务、空数据库表。

但是，新增功能时必须遵守模块边界，不能为了快速开发把所有业务逻辑堆进同一个文件。

---

# 6. 核心数据架构

## 6.1 数据设计原则

### A. 原始数据是事实来源

用户创建的日记、图片、目标、任务和时间记录属于原始数据。

它们应该被完整保存，不应该被 AI 自动生成的总结或记忆覆盖。

### B. 原始数据与 AI 派生数据分离

未来 AI 可能产生：

- 用户偏好总结。
- 长期记忆。
- 兴趣变化分析。
- 人生阶段总结。
- 行为模式观察。
- 对话摘要。

这些内容属于派生数据，不应该直接覆盖用户原始记录。

### C. 业务数据与 UI 状态分离

例如：

- 日记正文属于业务数据。
- 日记存在标记由业务数据计算得出。
- 当前选中日期属于 UI 状态。
- 当前缩放比例属于 UI 状态。
- 日历画布位置属于 UI 状态。

不要把 UI 状态混进日记数据表。

## 6.2 当前数据实体

### Journal

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT | 唯一 ID |
| date | TEXT | 日记所属日期 |
| content | TEXT | 日记正文 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |
| deleted_at | TEXT | 删除时间（NULL 表示正常日记，非 NULL 表示在回收站中） |

约束：

- `date` 对未删除日记唯一：使用部分唯一索引 `WHERE deleted_at IS NULL`，回收站中的日记不占用该日期。
- 同一天最多一篇正常日记（`deleted_at IS NULL`）。
- `deleted_at` 非 NULL 的日记不参与普通查询与日记存在标记计算，仅在回收站视图中出现。
- 使用稳定的 ID。
- 创建时间和更新时间统一使用 UTC 时间戳。
- `date` 使用本地日历日期格式 `YYYY-MM-DD`，不进行时区转换。

### JournalAttachment

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT | 唯一 ID |
| journal_id | TEXT | 所属日记 |
| file_path | TEXT | 相对存储路径，格式 `YYYY/MM/{uuid}.{ext}`，不含 `attachments/` 前缀与绝对路径，由 FileStorage 用数据目录拼接出实际位置 |
| mime_type | TEXT | 文件类型 |
| file_size | INTEGER | 文件大小 |
| created_at | TEXT | 创建时间 |

约束：

- 一个 Journal 可以有多个 Attachment。
- 软删除（移入回收站）时保留附件记录与物理文件；彻底删除时才清理附件记录与物理文件。
- 图片文件与数据库元数据分离。
- 文件路径不应依赖容易变化的临时目录。
- `file_path` 仅保存相对路径，禁止保存绝对路径，以便数据目录可整体迁移。

### DateMarker

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT | 唯一 ID |
| date | TEXT | 日期 |
| color | TEXT | 颜色值 |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

约束：

- 每个日期最多一个手动颜色标记。
- 手动颜色标记不依赖日记存在。
- 删除日记不应删除手动颜色标记。

日记存在标记不需要单独存储，通过查询 Journal 得出（仅统计 `deleted_at IS NULL` 的正常日记）。

### DateNote（v0.2 新增）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT | 唯一 ID |
| date | TEXT | 日期 |
| content | TEXT | 笔记内容（≤30 字符） |
| created_at | TEXT | 创建时间 |
| updated_at | TEXT | 更新时间 |

约束：

- 每个日期最多一条笔记（`date` 唯一）。
- 笔记与日记、颜色标记相互独立：日记是否存在或进入回收站，均不影响笔记。
- 内容上限 30 字符，由前端 `maxlength=30` 与后端 Zod 双层硬限制，不允许超长提交。
- 内容为空即视为无笔记（前端清空）。

## 6.3 未来数据实体（架构预留，不提前建表）

完整项目未来可能逐步增加 VisionItem、Goal、Project、Task、Plan、TimeEntry、Memory、Conversation、Message、UserProfile、AITrace 等实体及相应关系（如 Goal→Project→Task→TimeEntry、Conversation→Message 等）。

这些仅是架构层面的未来数据概念，不代表当前版本需要创建对应表或关系；具体字段、约束与迁移应在对应功能进入开发阶段时再设计，不因预留就提前建表。

---

# 7. 数据访问与 Repository 设计

## 7.1 Repository 模式

业务模块不直接调用 ORM。

推荐数据访问结构：

```text
Journal API
    ↓
Journal Application Service
    ↓
Journal Repository Interface
    ↓
Drizzle Repository Implementation
    ↓
SQLite
```

例如：

```typescript
interface JournalRepository {
  findByDate(date: string): Promise<Journal | null>;

  findById(id: string): Promise<Journal | null>;

  create(data: CreateJournalInput): Promise<Journal>;

  update(
    id: string,
    data: UpdateJournalInput
  ): Promise<Journal>;

  delete(id: string): Promise<void>;
}
```

以上为接口示意，实际实现需要结合完整的数据模型。

## 7.2 为什么需要 Repository

- 隔离数据库实现。
- 避免 ORM 查询散布在业务代码中。
- 便于独立测试。
- 未来更换存储实现时，减少业务层修改。
- 统一数据访问规则。

不需要为了模式而增加过多抽象。

只有真正存在独立职责的模块才需要相应接口。

---

# 8. API 设计

## 8.1 API 原则

- 前端不直接访问数据库。
- 前端通过统一 API Client 与后端通信。
- API 输入必须验证。
- API 返回结构保持一致。
- 错误信息使用统一格式。
- 不向前端暴露数据库内部结构。
- API 不应直接把 Drizzle 查询结果作为公共接口返回。

## 8.2 API 路径规范

统一使用：

```text
/api/v1/
```

v0.1 示例：

| Method | Endpoint | 作用 |
|---|---|---|
| GET | `/api/v1/journals/:date` | 获取指定日期日记（仅正常日记，回收站日记不返回） |
| POST | `/api/v1/journals` | 创建日记 |
| PATCH | `/api/v1/journals/:id` | 修改日记 |
| DELETE | `/api/v1/journals/:id` | 删除日记（软删除，移入回收站，不立即删除附件） |
| GET | `/api/v1/recycle-bin/journals` | 回收站日记列表 |
| POST | `/api/v1/recycle-bin/journals/:id/restore` | 恢复日记到原日期；若该日期已存在正常日记，返回 `JOURNAL_RESTORE_CONFLICT` |
| DELETE | `/api/v1/recycle-bin/journals/:id` | 彻底删除日记（删除记录与全部附件物理文件，不可恢复） |
| GET | `/api/v1/date-markers` | 获取日期标记 |
| PUT | `/api/v1/date-markers/:date` | 创建或更新颜色标记 |
| DELETE | `/api/v1/date-markers/:date` | 删除颜色标记 |
| POST | `/api/v1/attachments` | 上传图片 |
| DELETE | `/api/v1/attachments/:id` | 删除图片 |

v0.2 新增端点（示例，实际命名待联调确认）：

| Method | Endpoint | 作用 |
|---|---|---|
| GET | `/api/v1/date-notes/:date` | 获取指定日期笔记 |
| PUT | `/api/v1/date-notes/:date` | 创建或更新日期笔记（内容为空即清空；≤30 字符） |
| DELETE | `/api/v1/date-notes/:date` | 删除日期笔记 |
| GET | `/api/v1/export` | 导出 zip 全量数据包（manifest + database.sqlite + attachments） |
| POST | `/api/v1/import` | 导入 zip 数据包（数据库整体替换 + 附件复用；multipart 上传，包体上限 500MB） |

具体 API 应根据实际交互确定，不要求机械遵守示例中的所有路径。

恢复冲突约定：从回收站恢复日记时，后端只在目标日期无正常日记时成功；若已存在正常日记，后端拒绝恢复并返回业务错误码 `JOURNAL_RESTORE_CONFLICT`，由前端提示用户选择处理方式（例如先删除/移动现有日记），后端不静默覆盖或自动合并。

## 8.3 API 返回格式

成功：

```json
{
  "success": true,
  "data": {}
}
```

失败：

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request"
  }
}
```

错误码应保持稳定，不要让前端依赖错误描述文本判断业务状态。

## 8.4 API 类型共享

使用 `packages/contracts` 管理：

- 请求参数类型。
- 响应数据类型。
- Zod Schema。
- 错误码定义。

避免前后端分别维护两套容易不一致的类型。

---

# 9. 文件存储架构

## 9.1 设计原则

图片和其他附件属于独立文件资源。

不要：

- 将图片 Base64 长期存储在日记正文中。
- 仅保存浏览器临时 Blob URL。
- 依赖用户原始相册文件永久存在。
- 将图片二进制内容直接塞进 SQLite 日记表。

## 9.2 Storage 接口

建议提供统一文件存储接口：

```typescript
interface FileStorage {
  save(
    file: FileInput
  ): Promise<StoredFile>;

  get(
    fileId: string
  ): Promise<StoredFile | null>;

  delete(
    fileId: string
  ): Promise<void>;

  exists(
    fileId: string
  ): Promise<boolean>;
}
```

当前实现：

```text
LocalFileStorage
    ↓
Local File System
```

未来可扩展：

```text
FileStorage
    ├── LocalFileStorage
    └── CloudObjectStorage
```

业务模块不直接依赖某一种文件存储实现。

## 9.3 文件生命周期

上传：

1. 接收文件。
2. 校验文件类型和大小。
3. 生成内部唯一 ID（UUID）与扩展名。
4. 按 `YYYY/MM/{uuid}.{ext}` 生成相对路径，保存到应用管理的附件目录（数据目录 + `attachments/`）；数据库只保存该相对路径，不保存绝对路径。
5. 创建数据库元数据。
6. 返回附件信息。

软删除（日记移入回收站）：

1. 将 journal 的 `deleted_at` 置为删除时间。
2. 不删除附件记录，不删除物理文件。
3. 该日记不再出现在普通查询与日记存在标记中，但仍可在回收站列表中查到。

彻底删除（从回收站清除）：

1. 检查附件是否存在。
2. 删除附件数据库记录。
3. 删除实际物理文件。
4. 删除 journal 记录。
5. 记录必要的错误信息。

数据库与文件系统不是同一个事务系统，因此必须考虑文件保存成功但数据库写入失败、或数据库删除成功但文件删除失败的情况。

实现时需要有明确的补偿和清理机制，不能静默遗留不一致数据。

---

# 10. AI 架构预留

AI Companion 是未来独立业务模块，不是日记、日历等模块的核心依赖。v0.2 不实现 AI，但架构上必须预留以下约束，避免未来引入 AI 时重写核心模块：

- **数据访问边界：** AI 不直接访问 SQLite 或前端状态，必须通过应用提供的业务接口与权限机制读写数据（读 = 检索授权数据；写 = 受控工具调用，并按操作风险设置确认机制）。
- **Provider Adapter：** 通过统一 `LLMProvider` 适配器接入模型服务，业务层不依赖某个厂商专有的消息格式；API Key 存后端，不暴露给前端。
- **原始数据与派生数据分离：** 用户原始记录（日记、任务、时间记录等）与 AI 派生内容（长期记忆、偏好总结、对话摘要）分开存储，派生数据需可追溯来源、可更新失效，且不得覆盖原始数据。
- **搜索演进：** 第一阶段用 SQL 索引 + SQLite FTS 全文检索；确有需求后再评估向量检索与 Embedding，不在当前版本提前部署向量数据库。
- **可观察性：** 未来应记录 AI 请求所用的模型、检索来源、工具调用与结果，便于用户理解结论依据；敏感内容与 API Key 不写入普通日志。

---

# 11. 安全与隐私架构

## 11.1 本地数据安全

- 数据默认存储在本地。
- 数据目录不应公开暴露。
- 不允许浏览器通过任意路径访问本地文件。
- 文件访问必须经过后端接口。
- API 输入必须验证。
- 对文件上传进行类型、大小和路径校验。
- 数据库查询使用参数化方式。
- 不允许拼接不可信输入构造 SQL。

## 11.2 AI 外部请求

未来使用云端 LLM 时，必须明确数据传输边界：发送了哪些数据、使用哪个模型服务、API Key 如何保存、用户是否授权本次访问。本地优先不等于所有数据永不离开设备。

## 11.3 API Key

- 不允许将模型 API Key 放入前端代码。
- 不允许将密钥提交到 Git。
- 使用后端环境配置或安全的本地密钥存储方案。
- 日志中必须屏蔽密钥。

## 11.4 未来同步

未来若加入云同步，本地数据库仍须作为独立数据存储运行，同步不依赖前端页面状态；需另行设计数据版本、冲突处理、删除传播与设备/用户身份。当前版本不实现同步，也不提前引入同步服务器。

---

# 12. 数据库迁移与版本管理

## 12.1 Migration

所有数据库结构变化都通过迁移文件完成。

例如：

```text
server/
└── src/
    └── infrastructure/
        └── database/
            ├── schema/
            ├── migrations/
            ├── client.ts
            └── index.ts
```

要求：

- 每次结构变化都生成迁移。
- 迁移文件进入 Git。
- 开发环境和正式运行环境使用相同迁移逻辑。
- 不允许通过删除数据库来掩盖迁移问题。
- 重要迁移需要测试旧数据是否可以正常保留。

## 12.2 数据版本

数据库应当有明确的 Schema Version。

未来增加新字段或数据实体时，应考虑：

- 旧版本数据如何迁移。
- 迁移失败如何处理。
- 新旧版本是否兼容。
- 用户已有数据是否会丢失。

## 12.3 数据导入导出（v0.2 新增）

### 12.3.1 目标与工作流

数据导入导出用于单机备份与多台电脑之间的单向数据交接。典型工作流为两台电脑交替使用：A 导出 → B 导入覆盖 → B 编辑 → B 导出 → A 导入覆盖，如此反复。关键特征是**同一时刻只有一台电脑在编辑**（单写者交替），不存在多端并发编辑，因此不需要合并冲突，只需「以最新导出的数据包为准覆盖」。

### 12.3.2 数据包格式

导出包为 zip，结构如下：

```text
export.zip
├── manifest              # 格式版本 formatVersion、应用版本、导出时间（与数据库 migration 版本无关）
├── database.sqlite       # SQLite 数据库文件（全部表整体打包）
└── attachments/          # 附件物理文件（按原 filePath 相对路径存放）
```

### 12.3.3 导出规则

1. 导出前生成 SQLite 一致性快照（WAL checkpoint / 备份 API），避免导出过程中数据变动。
2. 数据库整体打包：不逐条序列化记录，直接把 `database.sqlite` 放入数据包。
3. 原样保留所有记录的 `id` 与附件 `filePath`，导出时不得重新生成。
4. 附件按 `filePath` 相对路径收集进 `attachments/`。

### 12.3.4 导入规则（覆盖语义）

1. 数据库整体替换：用包内 `database.sqlite` 替换本地数据库文件，不做逐条合并、不按 date/id 对齐 diff。
2. 附件复用：对包内每个附件按 `filePath` 与本地比对——`filePath` 存在且 `fileSize` 一致则跳过物理复制（复用）；缺失或 `fileSize` 不一致则从包恢复。
3. 孤儿清理：导入成功后清理不再被新数据库引用的本地旧附件，不得删除新库仍引用的文件。
4. 校验策略：仅使用 `filePath + fileSize`，不使用内容 hash。已知边界：无法识别「同 filePath 同 fileSize 但内容不同」的人为替换场景（见 TEST R09）。
5. 路径安全：拒绝非法 `filePath` 与 zip 路径穿越，解压不得写出临时目录之外；拒绝重复附件 `id` 或重复 `filePath` 的非法数据包。ZIP 条目校验与数据库内 `filePath` 校验**各自独立执行**，前者不替代后者。
6. **资源限制**（防恶意/异常包耗尽磁盘）：
   - 上传数据包上限 **500MB**（multer 落盘接收，常量 `MAX_IMPORT_PACKAGE_SIZE`，服务与路由共用同一常量）。
   - 解压后单条目上限 **1GB**、全部条目累计上限 **2GB**。
   - 采用「中央目录 `uncompressedSize` 声明值预检（零 IO）+ 实际写入字节计数二次拦截」双层防护：声明值可被伪造，必须有实测兜底。
   - 超限一律按校验失败拒绝，正式数据不动。

### 12.3.5 安全与原子性

1. 导入前自动备份当前数据（数据库 + 附件），备份失败则中止导入。
2. 导入前需二次确认，明确告知将覆盖当前数据。
3. `formatVersion` 不兼容时拒绝导入并提示（当前仅有 ZIP 格式版本，无独立数据库 schema 版本校验）。
4. `database.sqlite` 完整性校验不通过时拒绝导入。
5. 先解压到临时目录（`imports/unzip-{uuid}/`），最后一步才替换数据库；导入过程出错则整体回滚，不写入半套数据，原数据可继续使用。
6. **互斥窗**：上传接收与前置校验在互斥窗外（可与导出并发），自动备份 + 换库 + 重装配 + 附件应用 + 孤儿清理全程处于 `importing` 全互斥窗内。
7. **提交点**：删标记是唯一提交点；删标记失败不报告成功，进程内立即回滚；回滚失败不释放门禁、保持应用不可用，下次启动重试。
8. **清理容错**：临时目录与上传 zip 清理失败只记告警，不改变已提交的导入结果，也不掩盖原始错误。

### 12.3.6 导入中断恢复（本次迭代约定）

1. 采用「导入状态标记 + 启动恢复」：导入前自动备份成功后写标记 `imports/import.marker`（内容 `{backupDir, startedAt}`），导入全部完成后删除标记；标记存在即视为未完成导入。
2. 恢复 = 从备份「复制」回正式目录（数据库 + 附件），永远回滚、不前进续跑；备份目录只读、恢复幂等，再次中断可重复恢复。
3. 启动时在打开数据库之前执行恢复，再继续正常启动。
4. 标记**不保存运行时阶段字段**：恢复不需要知道中断点；「换库成功、附件未应用」等精确中断由 test-only failpoint 回调制造。
5. 详细机制、数据目录与测试方案见 `PLAN_v0.2.md §9`。

---

# 13. 错误处理与可观察性

## 13.1 错误处理

错误至少区分：

- Validation Error：输入验证失败。
- Business Error：业务规则不满足。
- Not Found：资源不存在。
- Storage Error：文件存储失败。
- Database Error：数据库操作失败。
- External Service Error：外部服务失败。
- Internal Error：未预期的系统错误。

前端需要显示用户能够理解的错误提示。

后端保留足够的错误上下文供开发排查。

## 13.2 日志

使用统一结构化日志。

建议记录：

- 请求 ID。
- 请求时间。
- API 路径。
- 操作结果。
- 错误类型。
- 必要的性能信息。

不要默认把完整日记正文、图片内容和 API Key 写入日志。

## 13.3 运行状态

未来可增加系统诊断页面（数据库连接、数据目录、文件存储、数据库版本、AI Provider 状态）；当前版本不开发完整管理后台。

---

# 14. 测试架构

## 14.1 测试分层

| 测试类型 | 目标 |
|---|---|
| Unit Test | 测试业务规则和工具函数 |
| Integration Test | 测试数据库、Repository 和 API |
| E2E Test | 测试用户完整操作流程 |

## 14.2 重点测试场景

Calendar：

- 日期切换。
- 年份切换。
- 今天和选中日期状态。
- 日历缩放和平移。
- 日期标记组合。

Journal：

- 创建、编辑和删除（删除 = 软删除移入回收站）。
- 同一天只能存在一篇正常日记（回收站日记不占用该日期）。
- 图片添加和删除。
- 日记与附件关联。
- 软删除保留附件，彻底删除后清理附件。
- 回收站：列表 / 恢复 / 彻底删除；恢复冲突时返回 `JOURNAL_RESTORE_CONFLICT`。

DateNote：

- 每日期一条、`date` 唯一。
- 前后端 30 字符双层限制，超长提交被拒绝。
- 与日记、颜色标记相互独立；清空内容即视为无笔记。

数据导入导出：

- 导出包含 `manifest` / `database.sqlite` / `attachments/`，且原样保留记录 `id` 与附件 `filePath`。
- 导入为数据库整体替换 + 附件复用（覆盖语义）。
- 附件复用判据为 `filePath + fileSize`；「同 filePath 同 fileSize 异内容」为已知边界（TEST R09）。
- 导入失败整体回滚、导入成功清理孤儿附件、拒绝路径穿越。

Data：

- 应用重启后数据仍然存在。
- 数据库迁移。
- 文件系统异常处理。
- 数据库和文件状态不一致时的恢复机制。

## 14.3 测试原则

重要业务规则必须在业务层或服务层测试，而不是只依靠 UI 测试。

数据库测试应使用独立测试数据库，不能直接修改用户正式数据。

---

# 15. 运行与部署架构

## 15.1 当前运行模式

当前版本采用本地运行模式：

```text
User
  ↓
Browser
  ↓
Vue Frontend
  ↓
Local Node.js API
  ↓
SQLite + Local File Storage
```

本地运行时：

- 前端由本地开发服务器或构建产物提供。
- 后端提供 API，默认监听 `127.0.0.1`，仅本机访问，不暴露到局域网（可通过配置覆盖）。
- SQLite 数据库位于应用数据目录。
- 图片附件位于本地附件目录。
- 不需要云端服务器。

## 15.2 多端扩展边界（预留）

架构允许未来演进为桌面应用、云端部署、多设备访问等形态，但当前仅实现「浏览器 + 本地 Node 后端」一种形态，不为云端/多端提前编写代码。

关键约束：各端只要保持 `packages/contracts` 中的 API 类型、错误码与 Repository / Storage 抽象一致，就可各自运行本地后端实例或连接不同环境的后端，而不要求共享同一进程或同一份数据。当前不得引入会阻碍该演进的设计（如把存储路径写死为绝对路径、把业务逻辑耦合进浏览器）。

---

# 16. 关键架构决策（ADR）

以下决策作为项目当前架构基准。

| 决策 | 采用方案 | 原因 |
|---|---|---|
| 架构模式 | 模块化单体 | 降低复杂度，保留模块边界 |
| 前端 | Vue 3 + TypeScript | 统一技术栈 |
| 后端 | Node.js + TypeScript | 统一语言和类型 |
| API | 轻量 HTTP API | 前后端解耦 |
| 数据库 | SQLite | 本地优先 |
| ORM | Drizzle | 类型安全、迁移管理 |
| 文件存储 | 本地文件系统 | 附件独立存储 |
| 数据访问 | Repository | 隔离持久化实现 |
| AI | Provider Adapter | 避免绑定单一模型供应商 |
| 搜索 | SQL + SQLite FTS | 先满足基础检索 |
| 向量检索 | 暂缓 | 实际需求出现后再引入 |
| 数据导入导出 | 数据库整体替换 + 附件复用（`filePath`+`fileSize`） | 单机备份与单向交接，覆盖语义 |
| 同步 | 暂缓 | 不增加当前系统复杂度 |

## 16.1 明确不采用

- 微服务架构。
- Kubernetes。
- Redis。
- 消息队列。
- 独立向量数据库。
- 为未来功能提前创建大量空模块。
- 前端直接访问数据库。
- AI 直接读写数据库。
- 将所有业务逻辑写在一个 Service 或一个 Store 中。

## 16.2 v0.1 已确认的技术决策

以下决策已在 v0.1 开发前确认，作为当前开发基准：

1. **运行形态：** v0.1 以普通浏览器 Web App 运行，暂不封装桌面应用。后续版本会打包为桌面应用（方向已确认，详见 §16.3），因此 v0.1 架构不得引入阻碍桌面化的设计（如后端逻辑耦合进浏览器、数据目录硬编码等）。
2. **服务启动：** 开发期使用 `npm run dev` 同时启动前后端（concurrently）；生产级后台运行机制在后续版本确定。
3. **前后端部署：** 开发期前端由 Vite 开发服务器提供并代理 API 到后端；生产构建后由 Node 后端托管前端静态资源。
4. **数据目录位置：** 数据库和附件存放在项目内 `data/` 目录（不进入 Git），具体路径通过配置指定。
5. **UI 组件库：** 不引入重型组件库，采用自造轻量组件 + 原生 CSS（CSS Variables 管理 design tokens），图标使用 Lucide Icons。
6. **测试框架：** 后端使用 Vitest；前端使用 Vitest + Vue Test Utils；v0.1 暂不引入 E2E 测试框架。
7. **Monorepo 管理：** 使用 npm workspaces 管理 `apps/` 与 `packages/`，不引入额外的 monorepo 工具。
8. **字体：** v0.1 使用系统字体栈，不额外引入字体文件。
9. **Settings：** v0.1 在左侧导航保留「设置」入口，仅提供占位页面，不实现具体设置功能。
10. **后端 HTTP 框架：** 使用 Express，符合"轻量 HTTP API"定位。
11. **SQLite 驱动：** 使用 `better-sqlite3`（同步 API，本地应用首选，Drizzle 官方支持）。
12. **迁移工具：** 使用 `drizzle-kit` 生成与执行迁移。
13. **日期处理：** 使用原生 `Date` 处理日历计算与日期格式化，不引入额外依赖；前端按本地时区生成 `YYYY-MM-DD`，避免 `toISOString` 的 UTC 偏移。
14. **ID 生成：** 使用 Node 内置 `crypto.randomUUID()`，不引入额外依赖。
15. **开发并发：** 使用 `concurrently` 让根 `npm run dev` 同时启动前后端。
16. **日记保存策略：** 采用防抖自动保存（输入停止约 800ms 后保存），降低使用负担；删除操作仍需确认弹窗。
17. **回收站（软删除）：** v0.1 已确认产品功能。只有 `journal` 表增加 `deleted_at` 字段；`date_marker` 与 `journal_attachment` 不增加该字段。删除日记 = 软删除移入回收站，不立即删库、不立即删附件；只有"彻底删除"才清理附件。回收站日记不显示在日历、日记存在标记与普通查询中。详见 §6.2 / §8.2 / §9.3。
18. **日期唯一性：** `journal.date` 改为仅对未删除日记生效的部分唯一索引（`WHERE deleted_at IS NULL`），回收站日记不占用该日期。
19. **附件路径：** `journal_attachment.file_path` 确认保存相对路径，格式 `YYYY/MM/{uuid}.{ext}`，不含 `attachments/` 前缀与绝对路径，实际位置由 FileStorage 用数据目录拼接。
20. **恢复冲突：** 从回收站恢复日记时，若目标日期已存在正常日记，后端拒绝恢复并返回业务错误码 `JOURNAL_RESTORE_CONFLICT`，由前端负责交互提示，后端不静默覆盖。
21. **本地服务监听地址：** 后端默认监听 `127.0.0.1`，避免不必要地暴露到局域网；可通过环境变量覆盖。
22. **数据目录约定：** 开发期使用项目内 `data/` 目录；生产桌面端（Windows）计划使用用户数据目录（如 `%APPDATA%\Daylight`），但该实现留到桌面化阶段，v0.1 仅记录文档约定，不扩大当前代码修改范围。
23. **桌面封装倾向：** 桌面端首选 Electron，理由是可直接复用现有 Node.js 后端、SQLite 与 TypeScript contracts，无需为本地存储重写 Rust/Go 层；最终选型在桌面化迭代确认。

## 16.3 尚未最终确定的事项

以下内容在相关功能进入开发阶段前确认，不要把未确定事项伪装成已经确认的技术决策：

1. AI 模型供应商和密钥管理方案（v0.1 不实现 AI）。
2. 未来云同步的具体协议（v0.1 不实现同步）。
3. 桌面应用封装的具体技术选型：倾向 Electron（可复用现有 Node 后端与 TS contracts，详见 §16.2 第 23 项），最终在桌面化迭代确认；v0.1 架构需为此留出空间。
4. Node.js 服务的生产级后台运行与关闭机制。
5. Settings 的具体设置项（v0.1 仅保留入口）。
6. 生产环境的完整数据备份与恢复机制。
7. 自动定时备份（v0.2 仅提供手动导入/导出；导入前的自动备份属导入流程的一部分，见 §12.3.5，非定时备份）。

## 16.4 v0.2 已确认的技术决策

以下决策在 v0.2 开发前确认，作为本版本开发基准（沿用 §16.2 编号继续）：

24. **DateNote 数据模型对齐 `date_marker`：** 字段为 `id` / `date` / `content` / `created_at` / `updated_at`，`date` 唯一索引，不增加 `deleted_at`；与日记、颜色标记相互独立（详见 §6.2）。
25. **DateNote 30 字符硬限制：** 前端 `maxlength=30`（输入层）+ 后端 Zod（校验层）双层硬限制，不允许超长提交；内容为空即视为无笔记（详见 §6.2 / §8.2）。
26. **导入导出策略：** 数据库整体替换 + 附件复用，覆盖语义（导入后 = 数据包内容），不做逐条合并、不按 `date`/`id` 对齐 diff、不引入冲突解决 UI（详见 §12.3）。
27. **附件复用判据：** 仅使用 `filePath + fileSize`，不使用内容 hash。已知边界：无法识别「同 `filePath` 同 `fileSize` 但内容不同」的人为替换场景，已在 TEST R09 标记为「已知边界，无法识别，不作为 PASS 用例」（详见 §12.3.4）。
28. **导出保持标识稳定：** 导出必须原样保留每条记录的 `id` 与附件 `filePath`，不得重新生成；这是附件跨设备识别为「相同」并复用的前提（详见 §12.3.3）。
29. **导入安全与原子性：** 先准备后切换（临时目录解压 → 校验 → 准备附件 → 最后替换数据库）；导入前自动备份（失败中止）+ 二次确认；校验 schema 版本与 SQLite 完整性；失败整体回滚；导入成功后清理孤儿附件且不误删新库引用文件；防 zip 路径穿越（详见 §12.3.5）。

---

# 17. AI 开发助手必须遵守的架构约束

AI 开发助手在开发过程中必须遵守：

### 17.1 分层约束

- UI 组件不能直接访问数据库。
- Domain 层不能依赖 Vue。
- 业务逻辑不能散落在 Controller 中。
- ORM 查询不能随意写入 UI 或业务组件。
- 外部 API 通过适配器接入。

### 17.2 模块约束

- 模块有明确的职责边界。
- 不允许跨模块随意修改其他模块的数据。
- 跨模块操作需要通过明确的服务或接口。
- 不要建立不必要的循环依赖。

### 17.3 数据约束

- 数据结构变化必须有迁移。
- 业务数据与 UI 状态分离。
- 原始数据与 AI 派生数据分离。
- 文件和数据库元数据分开管理。
- 删除操作必须考虑关联数据。

### 17.4 扩展约束

- 新增功能优先复用已有基础设施。
- 不为了未来需求提前实现功能。
- 不为了抽象而抽象。
- 不允许未经讨论就替换核心技术栈。
- 如果架构调整会影响多个模块，应先说明影响范围并取得用户确认。

### 17.5 文档约束

每次重要架构变更后：

- 更新本文件。
- 检查 PRD 是否需要同步。
- 检查 UI_DESIGN.md 是否需要同步。
- 必要时记录 Architecture Decision Record（ADR）。
- 明确区分已确定决策、建议和待确认事项。

---

# 18. v0.2 实际实施范围

虽然底层架构考虑完整项目，但当前只实施必要部分。

| 架构能力 | v0.2 是否实现 |
|---|---|
| Vue + TypeScript 前端 | 是 |
| Node.js API 服务 | 是 |
| SQLite 数据库 | 是 |
| Drizzle ORM | 是 |
| 数据库迁移 | 是 |
| Repository 基础结构 | 是 |
| Calendar 模块 | 是 |
| Journal 模块 | 是 |
| DateMarker | 是 |
| DateNote（日期笔记，≤30 字符） | 是（v0.2） |
| 本地图片存储 | 是 |
| 数据导入导出（zip，覆盖语义） | 是（v0.2） |
| 统一 API Client | 是 |
| 输入验证 | 是 |
| 基础日志与错误处理 | 是 |
| 基础自动化测试 | 是 |
| AI Provider Adapter | 暂不实现 |
| AI Memory | 暂不实现 |
| SQLite FTS | 暂不实现 |
| Vision Board | 暂不实现 |
| Goals / Projects / Tasks | 暂不实现 |
| Time Tracking | 暂不实现 |
| 云同步 | 暂不实现 |
| 向量检索 | 暂不实现 |
| 自动定时备份与恢复 | 暂不实现（导入前的自动备份属导入流程，见 §12.3.5） |

需要注意：v0.2 不实现某个功能，不等于不考虑它未来应当属于哪个模块。

但不能仅仅为了预留接口，就创建没有实际用途的复杂代码。

---

# 19. 架构验收标准

架构验收不只是检查功能能否运行，还需要确认：

**v0.1 基线（已验收）：**

- [x] 前后端职责分离。
- [x] 前后端使用 TypeScript。
- [x] 前端通过 API 访问后端。
- [x] 后端使用 SQLite 持久化。
- [x] Drizzle ORM 管理数据库结构。
- [x] 数据库迁移可以正常执行。
- [x] Calendar 与 Journal 业务逻辑保持独立。
- [x] 业务逻辑与 UI 组件分离。
- [x] Repository 不与业务规则混合。
- [x] 图片与数据库元数据独立保存。
- [x] 删除日记时正确处理附件。
- [x] 应用重启后数据仍然存在。
- [x] 错误处理和日志机制可用。
- [x] 重要业务规则有自动化测试。
- [x] 没有提前引入不必要的分布式基础设施。
- [x] 后续新增模块不需要重写整个应用基础架构。

**v0.2 新增验收项（✅ 已实现并验证，2026-12-25）：**

- [x] DateNote 数据模型对齐 `date_marker`（`date` 唯一），与日记、颜色标记相互独立。
- [x] DateNote 30 字符限制在前端 `maxlength=30` 与后端 Zod 双层生效，超长提交被拒绝。
- [x] 导出包包含 `manifest` / `database.sqlite` / `attachments/`，并原样保留记录 `id` 与附件 `filePath`。
- [x] 导入采用数据库整体替换 + 附件复用（覆盖语义），不做逐条合并或按 `date`/`id` 对齐 diff。
- [x] 附件复用判据为 `filePath + fileSize`；「同 `filePath` 同 `fileSize` 异内容」标记为已知边界，不作为 PASS 用例（TEST R09）。
- [x] 导入前自动备份（失败中止）+ 二次确认 + schema 版本校验 + SQLite 完整性校验。
- [x] 导入失败整体回滚，不产生半套数据；导入成功清理孤儿附件且不误删新库引用文件。
- [x] 路径安全：拒绝非法 `filePath` 与 zip 路径穿越，解压不得写出附件目录之外。

---

# 20. 最终架构原则

Daylight 的技术架构应当服务于一个长期存在的个人生活系统，而不是某一个短期迭代。

因此：

1. **功能可以逐步增加，核心架构不应反复推倒重来。**
2. **数据应该长期保存，并且能够追溯、迁移和扩展。**
3. **原始生活记录必须独立于 AI 派生信息。**
4. **AI 应当通过受控的业务接口理解和操作 Daylight，而不是绕过应用直接操作数据库。**
5. **本地优先是基础设计原则，而不是临时 MVP 限制。**
6. **模块化单体优先于过早的微服务化。**
7. **架构预留不等于提前实现。**

Daylight 的最终目标是成为一个能够持续记录、理解和陪伴用户人生的系统。

底层架构必须能够承载这个长期目标，同时保持每一个当前版本都足够简单、稳定和可维护。