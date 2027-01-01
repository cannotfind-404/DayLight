// 日历 store 视口缩放锚定测试：拖动三栏改宽度触发 fit 缩放时，视口中心对应的
// 画布坐标应保持不变（B1 回归），不能因 scale 变化产生位移。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCalendarStore } from './calendar';

// 标记加载涉及网络请求，node 测试环境无后端，mock 掉避免误发请求。
vi.mock('@/api/journal', () => ({
  listJournalDates: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/api/date-marker', () => ({
  listDateMarkers: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/api/date-note', () => ({
  listDateNotes: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/api/date-underline-marker', () => ({
  listDateUnderlineMarkers: vi.fn().mockResolvedValue([]),
}));

describe('calendar store viewport anchoring', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('changing viewport width (fit re-scale) does not drift the vertical viewport center', () => {
    const store = useCalendarStore();
    const h = 800;
    const w1 = 900; // < natural width → scale < 1
    const w2 = 1200; // > natural width → scale 钳制为 1

    store.setViewport(w1, h);
    const cy1 = (store.viewportH / 2 - store.panY) / store.scale;

    store.setViewport(w2, h);
    const cy2 = (store.viewportH / 2 - store.panY) / store.scale;

    expect(cy1).toBeCloseTo(cy2, 10);
  });

  it('keeps the horizontal viewport center anchored too (content stays centered in fit mode)', () => {
    const store = useCalendarStore();
    const h = 800;
    const w1 = 900;
    const w2 = 1200;

    store.setViewport(w1, h);
    const cx1 = (store.viewportW / 2 - store.panX) / store.scale;

    store.setViewport(w2, h);
    const cx2 = (store.viewportW / 2 - store.panX) / store.scale;

    expect(cx1).toBeCloseTo(cx2, 10);
  });
});