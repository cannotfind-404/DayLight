# Daylight

Local-first 的个人生活管理系统。以年度日历为载体，记录每一天的文字与图片，数据完全保存在本地。

当前版本：**v0.3（需求与技术设计已确认，待开发）**——新增独立的日期横线标记，以及“Excel 按日期导入 + 二级分类配色 + 选中日期 U 型展示”的只读时间线。本版不提供任何时间记录编辑操作，实施顺序为先横线、后时间线。v0.1 已归档至 [history/v0.1](./docs/history/v0.1/)；v0.2（DateNote 日期笔记 + 全量数据导入导出）已交付并归档至 [history/v0.2](./docs/history/v0.2/)。v0.3 技术设计已更新，开发计划及 UI 设计复制稿尚待更新；需求与技术基线分别见 [PRD_v0.3.md](./docs/PRD_v0.3.md) 和 [TECH_DESIGN_v0.3.md](./docs/TECH_DESIGN_v0.3.md)。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3 + TypeScript + Vite |
| 后端 | Node.js + Express + TypeScript |
| 数据库 | SQLite（better-sqlite3，WAL 模式）+ Drizzle ORM |
| 文件存储 | 本地文件系统（附件相对路径 `YYYY/MM/{uuid}.{ext}`） |
| 测试 | Vitest（contracts / server / web） |
| 架构 | npm workspaces monorepo + 分层架构（Presentation / Application / Domain / Infrastructure） |

## 仓库结构

```
daylight/
├── apps/
│   ├── server/        # 后端服务（Express + SQLite + Drizzle）
│   └── web/           # 前端应用（Vue 3 + Vite）
├── packages/
│   └── contracts/     # 前后端共享的 API 类型与 Zod schema
├── docs/              # 产品与技术文档（PRD / PLAN / TECH / UI 设计 / DATA_MODEL / TEST / ui-mockup.html，旧版归档于 history/）
└── AGENTS.md          # 开发协作规范
```

## 快速开始

环境要求：Node.js 24.19.0（见根目录 `.nvmrc`）、npm。

```bash
# 安装依赖（monorepo，根目录执行一次即可）
npm install

# 同时启动前端与后端开发服务器
npm run dev
#   前端：http://localhost:5173  （/api 代理到后端）
#   后端：http://127.0.0.1:3001
```

单独运行：

```bash
npm run dev:server   # 仅后端（tsx watch，热重载）
npm run dev:web      # 仅前端（vite）
```

### 常用命令

| 命令 | 说明 |
|---|---|
| `npm test` | 运行全部测试（contracts / server / web） |
| `npm run type-check` | 全工作区类型检查（contracts / server / web） |
| `npm run build` | 构建后端与前端产物 |

后端工作区内也可单独执行（在 `apps/server` 下）：`npm run test`、`npm run test:watch`、`npm run build`、`npm run type-check`。

测试规范与已知陷阱见 [docs/TEST.md](./docs/TEST.md)。

## 数据目录

默认数据落在项目根目录 `data/` 下：

- `data/database/daylight.db` — SQLite 数据库（含 WAL 模式）
- `data/attachments/` — 图片附件物理文件（按 `YYYY/MM/` 分目录）
- `data/logs/` — 日志

可通过环境变量覆盖：`DAYLIGHT_DATA_DIR`（数据根目录）、`PORT`（后端端口，默认 3001）、`DAYLIGHT_HOST`（监听地址，默认 `127.0.0.1`）。

> 附件在数据库中只保存**相对路径**，实际文件由后端用数据目录拼接读写，因此数据目录整体迁移后仍可正常访问。

## 文档索引

开始任何开发前，先阅读相关文档：

- 产品理念：[docs/LIFE.md](./docs/LIFE.md)
- 产品需求：[docs/PRD_v0.3.md](./docs/PRD_v0.3.md)
- 技术架构：[docs/TECH_DESIGN_v0.3.md](./docs/TECH_DESIGN_v0.3.md)（已包含 v0.3 新增技术设计，功能待实现）
- UI 设计：[docs/UI_DESIGN_v0.3.md](./docs/UI_DESIGN_v0.3.md)（当前为 v0.2 复制稿，新增设计待补充）
- 数据模型：[docs/DATA_MODEL.md](./docs/DATA_MODEL.md)（稳定单份，以当前代码为唯一事实依据）
- 测试规范：[docs/TEST.md](./docs/TEST.md)（稳定单份）
- 上版测试用例：[docs/TEST_v0.2.md](./docs/TEST_v0.2.md)（v0.2 特有：数据导入/导出与 DateNote 的详细测试用例）
- 时间线 Excel 格式：[docs/TIMELINE_EXCEL_FORMAT.md](./docs/TIMELINE_EXCEL_FORMAT.md)
- 开发计划与进度：[docs/PLAN_v0.3.md](./docs/PLAN_v0.3.md)（当前为 v0.2 复制稿，待重新制定）
- 视觉参考：[docs/ui-mockup.html](./docs/ui-mockup.html)
- 协作规范：[AGENTS.md](./AGENTS.md)

## 开发约定

- 数据库结构变更必须通过 **Migration**（`drizzle-kit`）管理，禁止直接改表。
- UI 不直接访问数据库，业务逻辑与 UI 分离。
- 遵循 TypeScript Strict Mode，避免 `any`。
- 每完成一个任务或阶段，同步更新 `docs/PLAN_v0.3.md` 的验收 checklist 与进度日志。
- 不提前实现未来功能，不进行没有实际必要的抽象。

## 提交规范

每次提交（commit）前，提交信息必须以 `[类型]` 前缀开头，后用空格接简短描述。

| 前缀 | 含义 |
|---|---|
| `[ADD]` | 新增功能、代码、文件或接口 |
| `[FIX]` | 修复缺陷 / bug |
| `[DOCS]` | 文档变更（PRD / PLAN / 设计文档等） |
| `[CHORE]` | 工程杂项与收尾（验收清单、归档、配置、测试修复等） |

多个前缀可叠加表示「类别 + 动作」，例如 `[DOCS][ADD]`。

示例（取自仓库 Git 历史）：

- `[ADD] D6 后端 附件读取端点`
- `[FIX] 修复日历放大模糊的 bug`
- `[DOCS] 建立多电脑协同工作的统一环境配置约束`
- `[CHORE] v0.1 收尾：验收清单全勾选 + PLAN 归档 + 根级测试修复`