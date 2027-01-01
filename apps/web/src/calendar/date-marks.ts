// 「标记与笔记」三项（颜色标记 / 日期横线 / 日期笔记）的保存编排。
//
// 抽成纯函数模块的两个原因：
// 1. 三条硬规则（只提交改动项、三项并行提交、部分失败按项区分）必须能被单元测试锁住。
//    前端测试环境是 node、没有组件测试依赖，逻辑留在 .vue 里就测不到。
// 2. 这三条规则只应有一处实现：写进组件后，任何一次 UI 调整都可能悄悄把「并行」改回「串行」、
//    或把「部分失败」变成「整体回滚」，而类型检查不会报错。
//
// 本模块不碰 store、不碰 DOM，只负责「发请求 + 分类结果」，本地同步由调用方按 saved 列表执行。
import { DATE_NOTE_MAX_LENGTH, type MarkerColor } from '@daylight/contracts';
import { ApiError } from '@/api/error';

export type DateMarkKind = 'color' | 'underline' | 'note';

// 三项的中文名：Toast 文案按项拼接，名称必须与 UI_DESIGN §7.6 的称呼一致
export const DATE_MARK_LABELS: Record<DateMarkKind, string> = {
  color: '颜色标记',
  underline: '日期横线',
  note: '日期笔记',
};

// 三项的暂存值/已保存值：颜色与横线用 null 表示「无」，笔记用空串表示「无」
export interface DateMarkValues {
  color: MarkerColor | null;
  underline: MarkerColor | null;
  note: string;
}

// 提交依赖：以函数形式注入，便于测试替身，也避免模块直接耦合 api 层
export interface DateMarkDeps {
  upsertMarker(date: string, color: MarkerColor): Promise<unknown>;
  deleteMarker(date: string): Promise<unknown>;
  upsertUnderline(date: string, color: MarkerColor): Promise<unknown>;
  deleteUnderline(date: string): Promise<unknown>;
  upsertNote(date: string, content: string): Promise<unknown>;
}

export interface DateMarkSaveOutcome {
  saved: DateMarkKind[];
  failed: Array<{ kind: DateMarkKind; error: unknown }>;
}

// 计算哪几项需要提交：值与已保存一致即跳过，因此「仅横线改动」只会发出横线请求。
export function changedKinds(saved: DateMarkValues, draft: DateMarkValues): DateMarkKind[] {
  const kinds: DateMarkKind[] = [];
  if (saved.color !== draft.color) kinds.push('color');
  if (saved.underline !== draft.underline) kinds.push('underline');
  if (saved.note !== draft.note) kinds.push('note');
  return kinds;
}

// 单项提交：设置为具体值走 PUT，清除走 DELETE。
// 颜色/横线在「原本就没有」时不需要删除请求（changedKinds 已排除该情况，这里再兜一次底，避免无谓 404）。
async function submitKind(
  date: string,
  saved: DateMarkValues,
  draft: DateMarkValues,
  kind: DateMarkKind,
  deps: DateMarkDeps,
): Promise<void> {
  switch (kind) {
    case 'color':
      if (draft.color === null) {
        if (saved.color !== null) await deps.deleteMarker(date);
      } else {
        await deps.upsertMarker(date, draft.color);
      }
      return;
    case 'underline':
      if (draft.underline === null) {
        if (saved.underline !== null) await deps.deleteUnderline(date);
      } else {
        await deps.upsertUnderline(date, draft.underline);
      }
      return;
    case 'note':
      // 空内容交给后端按「清空」语义处理（删除该日期笔记），前端不额外分支
      await deps.upsertNote(date, draft.note);
      return;
  }
}

// 保存三项：只提交改动项，且三项并行发出（UI_DESIGN §7.6：三项相互独立，无跨项事务依赖）。
// 用 allSettled 而非 all：任一失败不能连累其余两项，否则「部分失败」根本不会发生。
export async function saveDateMarks(
  date: string,
  saved: DateMarkValues,
  draft: DateMarkValues,
  deps: DateMarkDeps,
): Promise<DateMarkSaveOutcome> {
  const kinds = changedKinds(saved, draft);
  if (kinds.length === 0) return { saved: [], failed: [] };

  const settled = await Promise.allSettled(
    kinds.map((kind) => submitKind(date, saved, draft, kind, deps)),
  );

  const outcome: DateMarkSaveOutcome = { saved: [], failed: [] };
  settled.forEach((result, index) => {
    const kind = kinds[index];
    if (result.status === 'fulfilled') {
      outcome.saved.push(kind);
    } else {
      outcome.failed.push({ kind, error: result.reason });
    }
  });
  return outcome;
}

// 是否「笔记超长」这类可给出具体原因的校验失败
function isNoteTooLong(kind: DateMarkKind, error: unknown): boolean {
  return kind === 'note' && error instanceof ApiError && error.code === 'VALIDATION_ERROR';
}

// 把保存结果转成 Toast 文案与类型（UI_DESIGN §7.6：结果反馈必须具体到项，不用笼统的「保存失败」）
export function saveOutcomeNotice(outcome: DateMarkSaveOutcome): {
  kind: 'success' | 'error';
  message: string;
} {
  const { saved, failed } = outcome;

  // 全部成功
  if (failed.length === 0) {
    return { kind: 'success', message: '已保存标记与笔记' };
  }

  // 全部失败：给出失败原因；笔记超长属可精确解释的校验失败，直接说明上限
  if (saved.length === 0) {
    const only = failed[0];
    if (isNoteTooLong(only.kind, only.error)) {
      return { kind: 'error', message: `笔记不能超过 ${DATE_NOTE_MAX_LENGTH} 个字符` };
    }
    return { kind: 'error', message: '保存失败，请重试' };
  }

  // 部分失败：逐项点名，例如「颜色标记、日期笔记已保存；日期横线保存失败，请重试」
  const savedText = saved.map((k) => DATE_MARK_LABELS[k]).join('、');
  const failedText = failed.map((f) => `${DATE_MARK_LABELS[f.kind]}保存失败`).join('、');
  return { kind: 'error', message: `${savedText}已保存；${failedText}，请重试` };
}