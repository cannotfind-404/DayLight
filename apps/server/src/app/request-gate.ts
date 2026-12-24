import { EventEmitter } from 'node:events';

export type GateMode = 'idle' | 'exporting' | 'importing';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isWriteMethod(method: string): boolean {
  return WRITE_METHODS.has(method.toUpperCase());
}

// 请求门禁（三态：idle / exporting / importing），控制业务请求与独占维护操作之间的并发。
//
// 语义（对应 PLAN_v0.2 §9.3）：
// - idle：业务请求全部放行并计数；
// - exporting：阻断「写」请求，放行「读」；进入前等待在途写请求排空；
// - importing：阻断全部业务请求；进入前等待所有在途业务请求排空。
//
// 关键不变量：
// - 独占操作（exporting / importing）互斥；acquire 返回「一次性」释放函数；
// - 业务请求登记 begin 返回「幂等」释放函数，finish / close 各调用一次也只扣减一次；
// - 被阻断的请求不会被计数（它们被立即拒绝，不进入在途计数）。
export class RequestGate {
  private mode: GateMode = 'idle';
  private active = 0;
  private activeWrites = 0;
  private readonly emitter = new EventEmitter();

  get current(): GateMode {
    return this.mode;
  }

  // 业务请求是否应被当前模式阻断（不计数，调用方直接拒绝）
  isBlocked(method: string): boolean {
    if (this.mode === 'importing') return true;
    if (this.mode === 'exporting') return isWriteMethod(method);
    return false;
  }

  // 放行后的业务请求登记；返回幂等的释放函数
  begin(method: string): () => void {
    const isWrite = isWriteMethod(method);
    this.active += 1;
    if (isWrite) this.activeWrites += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active -= 1;
      if (isWrite) this.activeWrites -= 1;
      this.emitter.emit('change');
    };
  }

  // 进入独占模式：先等当前独占操作退出，再等相应在途请求排空；返回一次性释放函数。
  // 返回后即处于该模式（新请求被阻断），调用方完成维护后必须调用释放函数回到 idle。
  // 用 while 而非无条件 await：idle 时同步置位，避免两个并发 acquire 同时通过 idle 检查。
  async acquire(mode: 'exporting' | 'importing'): Promise<() => void> {
    while (this.mode !== 'idle') {
      await this.waitFor(() => this.mode === 'idle');
    }
    this.mode = mode;
    await this.waitFor(() =>
      mode === 'importing' ? this.active === 0 : this.activeWrites === 0,
    );
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.mode = 'idle';
      this.emitter.emit('change');
    };
  }

  private waitFor(predicate: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      const check = (): void => {
        if (predicate()) {
          resolve();
        } else {
          this.emitter.once('change', check);
        }
      };
      check();
    });
  }
}