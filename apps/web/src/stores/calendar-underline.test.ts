// 日历 store 的日期横线数据层测试（A5）：横线与既有标记共用同一次范围拉取、
// 已覆盖范围不重复请求、加载失败不阻断渲染并走 notice 提示、本地同步方法行为。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';

const mocks = vi.hoisted(() => ({
  listJournalDates: vi.fn(),
  listDateMarkers: vi.fn(),
  listDateNotes: vi.fn(),
  listDateUnderlineMarkers: vi.fn(),
  noticeError: vi.fn(),
}));

vi.mock('@/api/journal', () => ({ listJournalDates: mocks.listJournalDates }));
vi.mock('@/api/date-marker', () => ({ listDateMarkers: mocks.listDateMarkers }));
vi.mock('@/api/date-note', () => ({ listDateNotes: mocks.listDateNotes }));
vi.mock('@/api/date-underline-marker', () => ({
  listDateUnderlineMarkers: mocks.listDateUnderlineMarkers,
}));
// notice 内部依赖 window.setTimeout，node 测试环境无 window，整体替换为纯 mock。
vi.mock('@/stores/notice', () => ({
  useNoticeStore: () => ({
    error: mocks.noticeError,
    info: vi.fn(),
    push: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

import { useCalendarStore } from './calendar';

// 等待 watch 回调（微任务队列）与 loadMarkers 的 await 链跑完。
async function flush(): Promise<void> {
  await nextTick();
  await nextTick();
  await nextTick();
}

describe('calendar store date underlines', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mocks.listJournalDates.mockResolvedValue([]);
    mocks.listDateMarkers.mockResolvedValue([]);
    mocks.listDateNotes.mockResolvedValue([]);
    mocks.listDateUnderlineMarkers.mockResolvedValue([]);
  });

  it('loads underlines in the same range request as journals, markers and notes', async () => {
    mocks.listDateUnderlineMarkers.mockResolvedValue([
      { id: 'u1', date: '2026-12-05', color: 'sage', createdAt: '2026-12-05T10:00:00.000Z' },
    ]);

    const store = useCalendarStore();
    store.setViewport(1200, 800);
    await flush();

    // 四类标记共用一次范围拉取：各调用一次，且参数完全一致（不产生额外重复请求）。
    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(1);
    expect(mocks.listDateUnderlineMarkers.mock.calls[0]).toEqual(
      mocks.listJournalDates.mock.calls[0],
    );
    expect(mocks.listDateUnderlineMarkers.mock.calls[0]).toEqual(
      mocks.listDateMarkers.mock.calls[0],
    );
    expect(mocks.listDateUnderlineMarkers.mock.calls[0]).toEqual(
      mocks.listDateNotes.mock.calls[0],
    );

    const [from, to] = mocks.listDateUnderlineMarkers.mock.calls[0] as [string, string];
    expect(from.endsWith('-01-01')).toBe(true);
    expect(to.endsWith('-12-31')).toBe(true);

    expect(store.dateUnderlines.get('2026-12-05')).toBe('sage');
    expect(store.dateUnderlines.size).toBe(1);
  });

  it('does not refetch an already covered range when panning inside it', async () => {
    const store = useCalendarStore();
    store.setViewport(1200, 800);
    await flush();

    // 已加载范围内小幅平移：renderYears 重新计算，但范围仍被覆盖，应命中缓存跳过请求。
    store.panBy(0, -10);
    await flush();
    store.panBy(0, 10);
    await flush();

    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(1);
    expect(mocks.listJournalDates).toHaveBeenCalledTimes(1);
  });

  it('widens the requested range only when the render window actually grows', async () => {
    const store = useCalendarStore();
    store.setViewport(1200, 800);
    await flush();
    const [firstFrom, firstTo] = mocks.listDateUnderlineMarkers.mock.calls[0] as [
      string,
      string,
    ];

    // 视口变窄 → 适配缩放变小 → 可见年份变多，属于范围扩大，此时重新请求是正确的。
    store.setViewport(600, 800);
    await flush();

    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(2);
    const [secondFrom, secondTo] = mocks.listDateUnderlineMarkers.mock.calls[1] as [
      string,
      string,
    ];
    // 范围只扩不减：新范围必须包含旧范围。
    expect(secondFrom <= firstFrom).toBe(true);
    expect(secondTo >= firstTo).toBe(true);
  });

  it('does not block calendar rendering on load failure and reports via notice', async () => {
    mocks.listDateUnderlineMarkers.mockRejectedValueOnce(new Error('横线加载失败'));

    const store = useCalendarStore();
    store.setViewport(1200, 800);
    await flush();

    // 画布照常可用：渲染窗口仍然有年份，选中日期等状态不受影响。
    expect(store.renderYears.length).toBeGreaterThan(0);
    expect(store.dateUnderlines.size).toBe(0);
    expect(mocks.noticeError).toHaveBeenCalledTimes(1);
    expect(mocks.noticeError).toHaveBeenCalledWith('横线加载失败');

    // 失败后不标记范围已加载，后续视口变化可重新请求自愈。
    mocks.listDateUnderlineMarkers.mockResolvedValue([
      { id: 'u1', date: '2026-12-05', color: 'blue', createdAt: '2026-12-05T10:00:00.000Z' },
    ]);
    store.refreshMarkers();
    await flush();
    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(2);
    expect(store.dateUnderlines.get('2026-12-05')).toBe('blue');
  });

  it('refreshMarkers refetches underlines together with the other markers', async () => {
    const store = useCalendarStore();
    store.setViewport(1200, 800);
    await flush();
    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(1);

    store.refreshMarkers();
    await flush();

    expect(mocks.listDateUnderlineMarkers).toHaveBeenCalledTimes(2);
    expect(mocks.listDateMarkers).toHaveBeenCalledTimes(2);
    expect(mocks.listDateNotes).toHaveBeenCalledTimes(2);
  });

  it('keeps local underline state in sync via setDateUnderline / unsetDateUnderline', () => {
    const store = useCalendarStore();

    store.setDateUnderline('2026-12-05', 'lavender');
    expect(store.dateUnderlines.get('2026-12-05')).toBe('lavender');

    store.setDateUnderline('2026-12-05', 'rose');
    expect(store.dateUnderlines.get('2026-12-05')).toBe('rose');
    expect(store.dateUnderlines.size).toBe(1);

    store.unsetDateUnderline('2026-12-05');
    expect(store.dateUnderlines.has('2026-12-05')).toBe(false);
    expect(store.dateUnderlines.size).toBe(0);
  });

  it('stores underlines separately from colour markers', () => {
    const store = useCalendarStore();

    store.markDateMarker('2026-12-06', 'terracotta');
    store.setDateUnderline('2026-12-06', 'sage');

    expect(store.dateMarkers.get('2026-12-06')).toBe('terracotta');
    expect(store.dateUnderlines.get('2026-12-06')).toBe('sage');

    store.unmarkDateMarker('2026-12-06');
    expect(store.dateMarkers.has('2026-12-06')).toBe(false);
    expect(store.dateUnderlines.get('2026-12-06')).toBe('sage');
  });
});