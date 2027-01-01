// 日历 UI 状态：仅管理前端展示状态（不入库）。服务器数据始终以 API 返回结果为准。
// 模型：纵向连续多年画布，年块绝对定位，panX/panY/scale 描述视口；renderYears 由视口反推。
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import {
  MAX_SCALE,
  MIN_SCALE,
  renderYearRange,
  viewportCenterYear,
  yearCenterCanvasY,
  yearTop,
  YEAR_BLOCK_WIDTH,
  dateCellCenterCanvas,
  CANVAS_MARGIN_X,
  zoomPanToAnchor,
} from '@/calendar/geometry';
import { parseDate, todayStr } from '@/calendar/dates';
import { listJournalDates } from '@/api/journal';
import { listDateMarkers } from '@/api/date-marker';
import { listDateNotes } from '@/api/date-note';
import { listDateUnderlineMarkers } from '@/api/date-underline-marker';
import { useNoticeStore } from '@/stores/notice';
import type { MarkerColor } from '@daylight/contracts';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const useCalendarStore = defineStore('calendar', () => {
  // 画布平移（屏幕 px，应用于 scale 之前）
  const panX = ref(0);
  const panY = ref(0);
  const scale = ref(1);
  const selectedDate = ref<string | null>(null);
  // 用户点选序号：仅当用户主动点击日期格时递增，用于窄屏下打开日记浮层。
  // 与 selectedDate 分离，避免「重复点击已选中日期」时值不变、watch 无法触发的问题。
  const selectionSeq = ref(0);

  // 视口尺寸由画布组件在挂载 / resize 时回写
  const viewportW = ref(0);
  const viewportH = ref(0);

  // 缩放适配模式（UI_DESIGN §8.3「默认跟随 + 介入锁定」）：
  // true 时视口宽度变化自动按新宽度 fit（上限 1）；用户主动缩放后置 false，锁定当前缩放。
  const isFitMode = ref(true);

  let tweenRaf = 0;

  // —— 标记数据（仅显示层；添加/修改/删除操作入口在阶段 G6）——
  const journalDates = ref<Set<string>>(new Set()); // 存在正常日记的日期集合
  const dateMarkers = ref<Map<string, MarkerColor>>(new Map()); // 手动颜色标记 date -> color
  const dateNotes = ref<Map<string, string>>(new Map()); // 日期笔记 date -> content（仅非空笔记）
  const dateUnderlines = ref<Map<string, MarkerColor>>(new Map()); // 日期横线 date -> color

  // 已加载的标记数据范围（日期字符串字典序 == 时间序，可安全比较）
  let loadedFrom: string | null = null;
  let loadedTo: string | null = null;
  let loadSeq = 0;

  // —— 派生 ——
  const renderYears = computed<number[]>(() => {
    if (viewportH.value <= 0) return [];
    const [from, to] = renderYearRange({
      panY: panY.value,
      scale: scale.value,
      viewportHeight: viewportH.value,
    });
    const out: number[] = [];
    for (let y = from; y <= to; y++) out.push(y);
    return out;
  });

  const centerYear = computed(() =>
    viewportCenterYear(panY.value, scale.value, viewportH.value),
  );

  // —— 视口 ——
  function setViewport(w: number, h: number) {
    viewportW.value = w;
    viewportH.value = h;
    // fit 模式下按新视口宽度重新适配缩放（拖三栏 / 改窗口宽度实时跟随）；
    // 非 fit 模式仅做横向边界钳制，保持用户锁定的缩放与平移。纵向始终不响应。
    if (isFitMode.value) {
      setScale(fitScale());
    }
    clampPanX();
  }

  // 内容总宽度 = 左右留白 + 年块宽度（含留白，使两侧呼吸空间始终可见）
  function contentWidth(): number {
    return (YEAR_BLOCK_WIDTH + 2 * CANVAS_MARGIN_X) * scale.value;
  }

  // 默认适配缩放：让含留白的年块完整放入当前视口宽度，上限 1（不主动放大）。
  // 用于首屏初始化与「重置」，保证画布默认完整可见；用户后续可自由缩放。
  function fitScale(): number {
    if (viewportW.value <= 0) return 1;
    const natural = YEAR_BLOCK_WIDTH + 2 * CANVAS_MARGIN_X;
    return clamp(viewportW.value / natural, MIN_SCALE, 1);
  }

  // 横向钳制：保证年块至少有一部分在视口内（竖向由渲染窗口保证永不空白）
  function clampPanX() {
    const cw = contentWidth();
    if (viewportW.value <= 0) return;
    if (cw <= viewportW.value) {
      panX.value = Math.round((viewportW.value - cw) / 2);
      return;
    }
    const min = viewportW.value - cw;
    panX.value = clamp(panX.value, min, 0);
  }

  // —— 选择 ——
  function selectDate(date: string) {
    selectedDate.value = date;
  }
  // 用户点击日期格专用：选中日期并递增点选序号（供窄屏打开日记浮层使用）。
  function selectDateFromGrid(date: string) {
    selectedDate.value = date;
    selectionSeq.value++;
  }
  function clearSelection() {
    selectedDate.value = null;
  }

  // —— 缩放（焦点跟随指针，指针坐标为相对视口的屏幕坐标）——
  function zoomAt(screenX: number, screenY: number, factor: number) {
    cancelTween();
    const next = clamp(scale.value * factor, MIN_SCALE, MAX_SCALE);
    if (next === scale.value) return;
    isFitMode.value = false; // 用户主动缩放 → 退出自动适配，锁定当前缩放
    const cx = (screenX - panX.value) / scale.value;
    const cy = (screenY - panY.value) / scale.value;
    scale.value = next;
    panX.value = screenX - cx * next;
    panY.value = screenY - cy * next;
    clampPanX();
  }

  function setScale(next: number) {
    cancelTween();
    const clamped = clamp(next, MIN_SCALE, MAX_SCALE);
    if (clamped === scale.value) {
      clampPanX();
      return;
    }
    // 锚定视口中心：缩放前后，视口中心对应的画布坐标保持不变，避免「拖宽度→缩放→位移」。
    // 视口尺寸未就绪时退化为「仅改 scale + 横向钳制」，避免除零。
    if (viewportW.value > 0 && viewportH.value > 0) {
      const p = zoomPanToAnchor({
        scale: scale.value,
        nextScale: clamped,
        panX: panX.value,
        panY: panY.value,
        anchorScreenX: viewportW.value / 2,
        anchorScreenY: viewportH.value / 2,
      });
      scale.value = clamped;
      panX.value = p.panX;
      panY.value = p.panY;
    } else {
      scale.value = clamped;
    }
    clampPanX();
  }

  // —— 平移（屏幕 px 增量）——
  function panBy(dx: number, dy: number) {
    cancelTween();
    panX.value += dx;
    panY.value += dy;
    clampPanX();
  }

  // 直接设置（用于 tween 结束对齐 / 初始化定位）
  function setPan(x: number, y: number) {
    panX.value = x;
    panY.value = y;
    clampPanX();
  }

  // —— rAF 缓动导航（panY/panX 实时更新 → renderYears 每帧跟随 → 无空白）——
  function cancelTween() {
    if (tweenRaf) {
      cancelAnimationFrame(tweenRaf);
      tweenRaf = 0;
    }
  }

  function tweenTo(target: { panX?: number; panY?: number }, duration = 360) {
    cancelTween();
    const startX = panX.value;
    const startY = panY.value;
    const endX = target.panX ?? startX;
    const endY = target.panY ?? startY;
    const startTs = performance.now();
    const step = (now: number) => {
      const t = clamp((now - startTs) / duration, 0, 1);
      const e = easeInOutCubic(t);
      panX.value = startX + (endX - startX) * e;
      panY.value = startY + (endY - startY) * e;
      if (t < 1) {
        tweenRaf = requestAnimationFrame(step);
      } else {
        tweenRaf = 0;
        clampPanX();
      }
    };
    tweenRaf = requestAnimationFrame(step);
  }

  // 把某年份的中心对齐到视口中心（屏幕坐标）
  function centerYearOnScreen(year: number, animate = true) {
    const targetCanvasY = yearCenterCanvasY(year);
    const targetPanY = viewportH.value / 2 - targetCanvasY * scale.value;
    const cw = contentWidth();
    const targetPanX =
      cw <= viewportW.value
        ? (viewportW.value - cw) / 2
        : clamp(panX.value, viewportW.value - cw, 0);
    if (animate) tweenTo({ panX: targetPanX, panY: targetPanY });
    else setPan(targetPanX, targetPanY);
  }

  // 把某个日期格的中心对齐到视口中心（精确到日，而非年块中心）
  function centerDateOnScreen(date: string, animate = true) {
    const parsed = parseDate(date);
    if (!parsed) return;
    const { x, y } = dateCellCenterCanvas(parsed.y, parsed.m, parsed.d);
    const targetPanY = viewportH.value / 2 - y * scale.value;
    const cw = contentWidth();
    const targetPanX =
      cw <= viewportW.value
        ? (viewportW.value - cw) / 2
        : clamp(viewportW.value / 2 - x * scale.value, viewportW.value - cw, 0);
    if (animate) tweenTo({ panX: targetPanX, panY: targetPanY });
    else setPan(targetPanX, targetPanY);
  }

  // 上/下一年：基于当前视口中心年份，定位到 ±1，不改变选中日期
  function goToPrevYear() {
    centerYearOnScreen(centerYear.value - 1);
  }
  function goToNextYear() {
    centerYearOnScreen(centerYear.value + 1);
  }

  // 重置视图：恢复默认缩放（适配视口宽度）、选中今天、并把今天日期格精确居中到视口
  function resetView() {
    isFitMode.value = true; // 重置恢复自动适配
    const today = todayStr();
    selectDate(today);
    setScale(fitScale());
    centerDateOnScreen(today);
  }

  // 初始化：定位并选中今天（无动画）
  function initToToday() {
    const today = todayStr();
    selectedDate.value = today;
    const y = Number(today.slice(0, 4));
    // 视口尺寸尚未就绪时，由 setViewport 触发的 clampPanX 兜底；这里先给合理初值
    panX.value = 0;
    panY.value = -yearTop(y); // 年块顶部对齐视口顶部，让今天所在年块进入视野
    scale.value = 1;
  }

  // —— 标记加载：按渲染窗口覆盖的年份范围请求，范围只扩不减，已覆盖则跳过 ——
  // 日记日期、颜色标记、日期笔记、日期横线共用同一次范围拉取（同一个 Promise.all），
  // 因此切换年份 / 缩放 / 平移只在范围扩大时各发一次请求，不产生重复请求。
  async function loadMarkers(): Promise<void> {
    const years = renderYears.value;
    if (years.length === 0) return;
    const from = `${years[0]}-01-01`;
    const to = `${years[years.length - 1]}-12-31`;

    if (loadedFrom !== null && loadedTo !== null && from >= loadedFrom && to <= loadedTo) {
      return; // 当前窗口已被已加载范围覆盖，无需重复请求
    }

    const nextFrom = loadedFrom !== null && loadedFrom < from ? loadedFrom : from;
    const nextTo = loadedTo !== null && loadedTo > to ? loadedTo : to;

    const seq = ++loadSeq;
    try {
      const [journals, markers, notes, underlines] = await Promise.all([
        listJournalDates(nextFrom, nextTo),
        listDateMarkers(nextFrom, nextTo),
        listDateNotes(nextFrom, nextTo),
        listDateUnderlineMarkers(nextFrom, nextTo),
      ]);
      if (seq !== loadSeq) return; // 已有更新的请求，丢弃过期响应

      journalDates.value = new Set(journals);
      const map = new Map<string, MarkerColor>();
      for (const m of markers) map.set(m.date, m.color);
      dateMarkers.value = map;
      // 只保留非空内容，空串视为无笔记（与后端「空即清空」语义一致）
      const noteMap = new Map<string, string>();
      for (const n of notes) {
        if (n.content.trim() !== '') noteMap.set(n.date, n.content);
      }
      dateNotes.value = noteMap;
      const underlineMap = new Map<string, MarkerColor>();
      for (const u of underlines) underlineMap.set(u.date, u.color);
      dateUnderlines.value = underlineMap;
      loadedFrom = nextFrom;
      loadedTo = nextTo;
    } catch (err) {
      // 加载失败不阻断日历渲染（画布照常绘制，仅缺标记层），错误经既有 notice 提示。
      // 刻意不更新 loadedFrom / loadedTo，使后续视口变化能重新发起请求自愈。
      if (seq !== loadSeq) return; // 过期请求的失败不打扰用户
      useNoticeStore().error(err instanceof Error ? err.message : '日历标记加载失败');
    }
  }

  // 渲染窗口变化时按需加载标记（内部判断是否已覆盖，不会频繁发请求）
  watch(renderYears, () => {
    void loadMarkers();
  });

  // —— 标记写操作后的本地同步（G6）：先乐观更新让 UI 即时响应，再强制重拉与服务端对齐 ——
  function markDateMarker(date: string, color: MarkerColor): void {
    dateMarkers.value.set(date, color);
  }
  function unmarkDateMarker(date: string): void {
    dateMarkers.value.delete(date);
  }
  function addJournalDate(date: string): void {
    journalDates.value.add(date);
  }
  function removeJournalDate(date: string): void {
    journalDates.value.delete(date);
  }
  // 日期笔记写操作后的本地同步：空内容视为清空，保证日历格即时反映保存结果。
  function setDateNote(date: string, content: string): void {
    if (content.trim() === '') {
      dateNotes.value.delete(date);
    } else {
      dateNotes.value.set(date, content);
    }
  }
  function clearDateNote(date: string): void {
    dateNotes.value.delete(date);
  }
  // 日期横线写操作后的本地同步：与颜色标记分开存储，互不影响。
  function setDateUnderline(date: string, color: MarkerColor): void {
    dateUnderlines.value.set(date, color);
  }
  function unsetDateUnderline(date: string): void {
    dateUnderlines.value.delete(date);
  }
  // 忽略「已覆盖」缓存，按当前渲染窗口重新拉取标记（写操作后与服务端对齐）
  function refreshMarkers(): void {
    loadedFrom = null;
    loadedTo = null;
    void loadMarkers();
  }

  return {
    panX,
    panY,
    scale,
    selectedDate,
    journalDates,
    dateMarkers,
    dateNotes,
    dateUnderlines,
    viewportW,
    viewportH,
    isFitMode,
    renderYears,
    centerYear,
    setViewport,
    selectDate,
    selectDateFromGrid,
    selectionSeq,
    clearSelection,
    zoomAt,
    setScale,
    panBy,
    setPan,
    cancelTween,
    centerYearOnScreen,
    centerDateOnScreen,
    goToPrevYear,
    goToNextYear,
    resetView,
    fitScale,
    initToToday,
    markDateMarker,
    unmarkDateMarker,
    addJournalDate,
    removeJournalDate,
    setDateNote,
    clearDateNote,
    setDateUnderline,
    unsetDateUnderline,
    refreshMarkers,
  };
});