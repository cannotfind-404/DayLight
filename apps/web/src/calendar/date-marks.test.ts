// 「标记与笔记」保存编排的单元测试（A7）。
// 覆盖验收项：只提交改动项（仅横线改动只发横线请求）、三项一次保存、并行且互不连累、
// 部分失败按项区分提示、失败项不清空（本地同步只作用于成功项）。
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/error';
import {
  changedKinds,
  DATE_MARK_LABELS,
  saveDateMarks,
  saveOutcomeNotice,
  type DateMarkDeps,
  type DateMarkValues,
} from './date-marks';

const DATE = '2026-12-05';

function makeDeps() {
  return {
    upsertMarker: vi.fn().mockResolvedValue({}),
    deleteMarker: vi.fn().mockResolvedValue({}),
    upsertUnderline: vi.fn().mockResolvedValue({}),
    deleteUnderline: vi.fn().mockResolvedValue({}),
    upsertNote: vi.fn().mockResolvedValue({}),
  } satisfies DateMarkDeps;
}

const EMPTY: DateMarkValues = { color: null, underline: null, note: '' };

describe('changedKinds', () => {
  it('returns nothing when the draft equals the saved values', () => {
    expect(changedKinds(EMPTY, { ...EMPTY })).toEqual([]);
  });

  it('reports only the items that actually differ', () => {
    expect(changedKinds(EMPTY, { ...EMPTY, underline: 'sage' })).toEqual(['underline']);
    expect(changedKinds(EMPTY, { ...EMPTY, color: 'rose' })).toEqual(['color']);
    expect(changedKinds(EMPTY, { ...EMPTY, note: '一句话' })).toEqual(['note']);
    expect(changedKinds(EMPTY, { color: 'rose', underline: 'blue', note: '一句话' })).toEqual([
      'color',
      'underline',
      'note',
    ]);
  });

  it('treats clearing an existing value as a change and an absent value as no change', () => {
    const saved: DateMarkValues = { color: 'rose', underline: 'sage', note: '旧笔记' };
    expect(changedKinds(saved, { color: null, underline: null, note: '' })).toEqual([
      'color',
      'underline',
      'note',
    ]);
    // 原本就没有值时再选「无」不算改动，不应发出任何请求。
    expect(changedKinds(EMPTY, { ...EMPTY })).toEqual([]);
  });
});

describe('saveDateMarks', () => {
  it('sends only the underline request when only the underline changed', async () => {
    const deps = makeDeps();
    const outcome = await saveDateMarks(DATE, EMPTY, { ...EMPTY, underline: 'sage' }, deps);

    expect(deps.upsertUnderline).toHaveBeenCalledTimes(1);
    expect(deps.upsertUnderline).toHaveBeenCalledWith(DATE, 'sage');
    // 未改动的颜色与笔记不得产生请求（验收项：仅横线改动时也只提交横线请求）。
    expect(deps.upsertMarker).not.toHaveBeenCalled();
    expect(deps.deleteMarker).not.toHaveBeenCalled();
    expect(deps.upsertNote).not.toHaveBeenCalled();
    expect(outcome).toEqual({ saved: ['underline'], failed: [] });
  });

  it('submits all three items on a single save and issues no request when nothing changed', async () => {
    const deps = makeDeps();
    const outcome = await saveDateMarks(
      DATE,
      EMPTY,
      { color: 'terracotta', underline: 'blue', note: '记一句' },
      deps,
    );

    expect(outcome.saved).toEqual(['color', 'underline', 'note']);
    expect(deps.upsertMarker).toHaveBeenCalledWith(DATE, 'terracotta');
    expect(deps.upsertUnderline).toHaveBeenCalledWith(DATE, 'blue');
    expect(deps.upsertNote).toHaveBeenCalledWith(DATE, '记一句');

    // 无改动时不发任何请求（保存按钮此时本就禁用，这里锁住底层行为）。
    const noop = makeDeps();
    expect(await saveDateMarks(DATE, EMPTY, { ...EMPTY }, noop)).toEqual({
      saved: [],
      failed: [],
    });
    expect(noop.upsertMarker).not.toHaveBeenCalled();
  });

  it('clears existing values with DELETE instead of PUTting a null colour', async () => {
    const deps = makeDeps();
    const saved: DateMarkValues = { color: 'rose', underline: 'sage', note: '旧笔记' };
    await saveDateMarks(DATE, saved, { color: null, underline: null, note: '' }, deps);

    expect(deps.deleteMarker).toHaveBeenCalledWith(DATE);
    expect(deps.deleteUnderline).toHaveBeenCalledWith(DATE);
    expect(deps.upsertMarker).not.toHaveBeenCalled();
    expect(deps.upsertUnderline).not.toHaveBeenCalled();
    // 笔记清空走既有 PUT 空内容语义（后端删除并返回 null），前端不另开 DELETE。
    expect(deps.upsertNote).toHaveBeenCalledWith(DATE, '');
  });

  it('runs the three submissions in parallel rather than one after another', async () => {
    // 并行是 UI_DESIGN §7.6 的明文要求：串行会让总耗时叠加，且首个失败会阻断后续项。
    const order: string[] = [];
    const pending = new Map<string, () => void>();
    const gate = (name: string) =>
      vi.fn(
        () =>
          new Promise<void>((resolve) => {
            order.push(name);
            pending.set(name, resolve);
          }),
      );
    const deps: DateMarkDeps = {
      upsertMarker: gate('marker'),
      deleteMarker: vi.fn(),
      upsertUnderline: gate('underline'),
      deleteUnderline: vi.fn(),
      upsertNote: gate('note'),
    };

    const promise = saveDateMarks(
      DATE,
      EMPTY,
      { color: 'sage', underline: 'rose', note: '记一句' },
      deps,
    );
    // 三个请求必须都已发出（而非等第一个 resolve 后才发第二个）。
    expect(order).toEqual(['marker', 'underline', 'note']);
    pending.forEach((resolve) => resolve());
    const outcome = await promise;
    expect(outcome.saved).toEqual(['color', 'underline', 'note']);
  });

  it('reports partial failure per item and never rolls back the successful ones', async () => {
    const deps = makeDeps();
    deps.upsertUnderline.mockRejectedValue(new ApiError('INTERNAL_ERROR', 'boom', 500));

    const outcome = await saveDateMarks(
      DATE,
      EMPTY,
      { color: 'terracotta', underline: 'sage', note: '记一句' },
      deps,
    );

    // 横线失败不影响另外两项：它们照常提交成功。
    expect(outcome.saved).toEqual(['color', 'note']);
    expect(outcome.failed.map((f) => f.kind)).toEqual(['underline']);
    expect(deps.upsertMarker).toHaveBeenCalledTimes(1);
    expect(deps.upsertNote).toHaveBeenCalledTimes(1);
  });

  it('collects every failure without throwing when all three fail', async () => {
    const deps = makeDeps();
    deps.upsertMarker.mockRejectedValue(new Error('net'));
    deps.upsertUnderline.mockRejectedValue(new Error('net'));
    deps.upsertNote.mockRejectedValue(new Error('net'));

    const outcome = await saveDateMarks(
      DATE,
      EMPTY,
      { color: 'rose', underline: 'blue', note: '记一句' },
      deps,
    );

    // allSettled 保证函数本身不抛：调用方不需要 try/catch 也能拿到完整结果。
    expect(outcome.saved).toEqual([]);
    expect(outcome.failed.map((f) => f.kind)).toEqual(['color', 'underline', 'note']);
  });
});

describe('saveOutcomeNotice', () => {
  it('reports plain success when all items are saved', () => {
    expect(saveOutcomeNotice({ saved: ['color', 'underline', 'note'], failed: [] })).toEqual({
      kind: 'success',
      message: '已保存标记与笔记',
    });
  });

  it('names both the saved and the failed items on partial failure', () => {
    const notice = saveOutcomeNotice({
      saved: ['color', 'note'],
      failed: [{ kind: 'underline', error: new Error('net') }],
    });
    // UI_DESIGN §7.6 的例子：颜色标记、日期笔记已保存；日期横线保存失败，请重试
    expect(notice.kind).toBe('error');
    expect(notice.message).toBe('颜色标记、日期笔记已保存；日期横线保存失败，请重试');
  });

  it('lists several failed items in order', () => {
    const notice = saveOutcomeNotice({
      saved: ['note'],
      failed: [
        { kind: 'color', error: new Error('net') },
        { kind: 'underline', error: new Error('net') },
      ],
    });
    expect(notice.message).toBe(
      '日期笔记已保存；颜色标记保存失败、日期横线保存失败，请重试',
    );
  });

  it('explains the note length limit when the only failure is an over-long note', () => {
    const notice = saveOutcomeNotice({
      saved: [],
      failed: [
        { kind: 'note', error: new ApiError('VALIDATION_ERROR', 'too long', 400) },
      ],
    });
    expect(notice).toEqual({ kind: 'error', message: '笔记不能超过 30 个字符' });
  });

  it('falls back to a generic reason for other all-failed cases', () => {
    expect(
      saveOutcomeNotice({
        saved: [],
        failed: [{ kind: 'underline', error: new ApiError('INTERNAL_ERROR', 'boom', 500) }],
      }),
    ).toEqual({ kind: 'error', message: '保存失败，请重试' });
  });

  it('uses the same item names as the panel copy', () => {
    expect(DATE_MARK_LABELS).toEqual({
      color: '颜色标记',
      underline: '日期横线',
      note: '日期笔记',
    });
  });
});