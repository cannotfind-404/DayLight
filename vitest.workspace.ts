import { defineWorkspace } from 'vitest/config';

// Monorepo 测试聚合：根级 `vitest run` 会按子项目加载各自配置，
// 使 apps/web 的 `@/` 别名等在根级运行时正确解析。
// 各子包独立运行（如 `npx vitest` 在 apps/web 下）仍使用各自的 vitest.config.ts。
export default defineWorkspace(['apps/web', 'apps/server', 'packages/contracts']);