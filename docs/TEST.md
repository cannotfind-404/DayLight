# 测试规范（TEST.md）

> 本文件记录 Daylight 项目的测试约定，以及「不写下来就会忘、且会反复踩」的已知陷阱。目标是让测试稳定、可重复、定位快。不是 vitest 通用教程。

## 1. 运行方式

测试框架：**vitest**，根级 `vitest.workspace.ts` 聚合三个工作区（`apps/server`、`apps/web`、`packages/contracts`）。主体是后端测试；`apps/web` 目前只有纯逻辑单测（`calendar/geometry`、`calendar/dates`、`calendar/markers`、`stores/calendar`），`packages/contracts` 有 `contracts.test.ts`（Zod schema 校验）。

| 命令 | 位置 | 作用 |
|---|---|---|
| `npm test` | 仓库根目录 | 全量运行三个工作区的测试（推荐日常使用） |
| `npm run test` | `apps/server` | 同上，仅 server 工作区 |
| `npm run test:watch` | `apps/server` | 监听模式，开发时持续重跑 |
| `npx vitest run <文件路径>` | `apps/server` | 只跑指定文件，调试用 |

单文件调试示例（在 `apps/server` 下）：

```bash
npx vitest run src/modules/journal/drizzle-journal.repository.test.ts
```

## 2. 测试文件约定

- 命名：`*.test.ts`，与被测代码同目录或就近放置。
- 后端测试统一位于 `apps/server/src/**` 下；前端纯逻辑单测位于 `apps/web/src/**`（`apps/web/vitest.config.ts` 的 `include` 为 `src/**/*.test.ts`）；`packages/contracts` 的 schema 测试位于 `packages/contracts/src/`。
- **生产构建不包含测试**：`apps/server/tsconfig.build.json` 已排除 `src/**/*.test.ts` 与 `src/test/**`，因此测试代码不会进入 `dist/`。
- 测试辅助工具放在 `apps/server/src/test/`（如 `test-db.ts`）。

## 3. 数据库测试（强制模式）—— 最容易踩坑的部分

**必须**使用 `apps/server/src/test/test-db.ts` 中的 `TestDatabase` 类，并遵循「单文件单实例」模式：

```typescript
describe('XxxRepository', () => {
  let tdb: TestDatabase;
  let repo: XxxRepository;

  beforeAll(() => {
    tdb = new TestDatabase();          // 整个文件只创建一次 drizzle 实例
    repo = new XxxRepository(tdb.db);
  });

  afterAll(() => tdb.close());
  beforeEach(() => tdb.reset());      // 每个测试前清空表，保证隔离
});
```

- `TestDatabase` 内部是 `:memory:` SQLite + 自动执行迁移，`reset()` 用 `DELETE` 清空业务表。
- `TestDatabase` 同时暴露原始 `sqlite` 句柄（`tdb.sqlite`），排查时可直接 `tdb.sqlite.prepare(...).all()` 验证真实表状态。

### ⚠️ 已知陷阱：禁止每个测试新建 drizzle 实例

**现象**：在 `vitest` 下，如果每个 `beforeEach` 都新建一个 drizzle 实例（即使是全新的 `:memory:` 库），drizzle 的 relational query API（`db.query.journal.findFirst` 等）会出现**跨实例 prepared-statement 缓存污染**——写入成功后立即查询返回 `undefined`，但用原始 `better-sqlite3` 句柄直接查能读到数据。单文件运行、`tsx` 独立脚本运行都正常，只有 vitest 多实例连续运行时偶发。

**根因**：drizzle 对相同 schema 的查询有进程级缓存，多实例反复创建/关闭导致缓存与实际连接错位。生产环境全程单实例，不受影响。

**结论**：每个测试文件**只创建一个** drizzle 实例，测试间用 `reset()` 清表。**不要**写 `beforeEach(() => { const db = createTestDb()... })` 这种每测新建实例的模式。

## 4. 断言精度注意

`updatedAt` 等时间戳用 `new Date().toISOString()` 生成，**同一毫秒内 create 与 update 可能得到相同值**。需要断言「时间发生了变化」时，先等待一个 tick：

```typescript
await new Promise((r) => setTimeout(r, 2));
```

否则 `expect(updated.updatedAt).not.toBe(created.updatedAt)` 会偶发失败。

## 5. 文件系统测试隔离

涉及真实文件读写的测试（如 `LocalFileStorage`）：

- 用 `os.tmpdir()` 下的随机目录（`daylight-xxx-test-${randomUUID()}`）作为根，**不要**写到项目 `data/` 下，避免污染真实数据。
- `beforeAll` 创建目录，`afterAll` 用 `rmSync(..., { recursive: true, force: true })` 清理。
- 若每个测试需要干净状态，`beforeEach` 清空附件子目录。

## 6. 测试分层约定

- **Repository 层**：只测数据语义（CRUD、软删除/恢复/彻底删除、唯一约束、查询过滤），不测业务规则。
- **Service 层**（v0.1 计划的阶段 D 起，非 v0.3 的阶段 D）：测业务规则（如「同一天最多一篇」、恢复冲突判定、附件清理流程），Repository 用真实内存库或 mock 二选一，保持单一职责。
- **前端纯逻辑层**：只测不依赖 DOM 的纯函数与 store（几何换算、日期计算、标记映射等），不引入组件挂载测试与快照测试。
- **不做**：不在 Repository 测试里混入业务断言，不在 Service 测试里重复覆盖 Repository 已验证的数据语义。

## 7. 新增测试的检查清单

加新测试前确认：

1. 是否用了 `TestDatabase` 单实例模式（数据库相关）？
2. 断言时间变化时是否加了 2ms 等待？
3. 文件测试是否在临时目录、是否清理？
4. 是否与现有测试文件风格一致（`describe/it/expect` 从 `vitest` 显式导入，不依赖 globals）？
5. 跑完整套测试至少 3 轮确认无偶发失败：`for ($i=1; $i -le 3; $i++) { npm test }`（PowerShell）。