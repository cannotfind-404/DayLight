import type { DbHandle } from './client.js';

// 数据库连接提供者：持有当前 {sqlite, db} 句柄，供 Repository / Service 通过 getter
// 间接访问。导入换库后调用 swap 替换句柄，所有依赖方自动使用新连接（方法体零改动）。
//
// 生命周期约定（对应 PLAN_v0.2 决策 1 / A1）：
// - swap 只替换句柄引用；调用方负责在 swap 前关闭旧连接、并已对新库执行 runMigrations；
// - close 关闭「当前」连接（关停或换库前调用）。
export class DatabaseProvider {
  private handle: DbHandle;

  constructor(handle: DbHandle) {
    this.handle = handle;
  }

  get db(): DbHandle['db'] {
    return this.handle.db;
  }

  get sqlite(): DbHandle['sqlite'] {
    return this.handle.sqlite;
  }

  // 替换当前句柄；旧句柄必须已由调用方关闭，新句柄必须已通过迁移
  swap(handle: DbHandle): void {
    this.handle = handle;
  }

  // 关闭当前数据库连接
  close(): void {
    this.handle.sqlite.close();
  }
}