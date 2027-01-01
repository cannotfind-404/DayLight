// 日历画布几何常量与坐标模型。
// 所有尺寸为固定常量，以 ui-mockup.html 为视觉基准推导并锁定；同时注入为 CSS 变量，
// 保证坐标计算（JS）与渲染（CSS）读取同一套值，不发生漂移。
//
// 推导（scale = 1，单位 px）：
//   YEAR_BLOCK_WIDTH = 1008
//   MONTH_CARD_WIDTH = (1008 - 2*24) / 3 = 320   （3 列 + 2 个间距 24）
//   月卡内容宽 = 320 - 2*16(padding) - 2*1(border) = 286
//   DAY_CELL = 40  →  7*40 + 6*1(gap) = 286
//   日期网格高 = 6*40 + 5*1 = 245
//   月卡高 = 16+1(border) + 18(标题) + 12 + 19(星期行) + 8 + 245(网格) + 16+1 = 336
//   年块高 = 34(标题行) + 24 + (4*336 + 3*24) = 1474
//   年块间距 YEAR_GAP = 72  →  纵向步长 stride = 1474 + 72 = 1546

/** 坐标原点年份（避免大数值）：yearTop(year) 相对该年计算。 */
export const BASE_YEAR = 1900;

/** 年份块宽度（含 3 列月卡 + 间距），固定，不随视口变化。 */
export const YEAR_BLOCK_WIDTH = 1008;

/** 月卡之间的间距（--sp-xl）。 */
export const MONTH_GAP = 24;

/** 月卡外边尺寸。 */
export const MONTH_CARD_WIDTH = 320;
export const MONTH_CARD_HEIGHT = 336;

/** 单个日期格边长（正方形）。 */
export const DAY_CELL = 40;
/** 日期格之间的间距。 */
export const DAY_GAP = 1;

/** 年份标题行高度（与工具栏图标按钮 34px 对齐）。 */
export const YEAR_TITLE_HEIGHT = 34;
/** 年份标题与月历网格之间的间距（--sp-xl）。 */
export const YEAR_TITLE_MARGIN_BOTTOM = 24;

/** 年份块内容高度（标题行 + 间距 + 4×3 月卡网格）。 */
export const YEAR_BLOCK_HEIGHT =
  YEAR_TITLE_HEIGHT + YEAR_TITLE_MARGIN_BOTTOM + 4 * MONTH_CARD_HEIGHT + 3 * MONTH_GAP;

/** 相邻年份块之间的视觉间隔。 */
export const YEAR_GAP = 72;

/** 画布左右留白：年块不贴视口边缘，两侧呼吸空间（px，scale=1）。 */
export const CANVAS_MARGIN_X = 32;

/** 纵向步长：相邻年份块顶部之间的距离。 */
export const YEAR_STRIDE = YEAR_BLOCK_HEIGHT + YEAR_GAP;

/** 缩放范围。 */
export const MIN_SCALE = 0.25;
export const MAX_SCALE = 4;

/** 渲染窗口在可见年份上/下各多渲染的缓冲年数。 */
export const RENDER_BUFFER_YEARS = 1;

/** 极端年份兜底（日常不会触及），避免坐标计算发散。 */
export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

/** 某年份块顶部在画布（scale=1）中的 Y 坐标。 */
export function yearTop(year: number): number {
  return (year - BASE_YEAR) * YEAR_STRIDE;
}

/** 某年份块垂直中心在画布（scale=1）中的 Y 坐标。 */
export function yearCenterCanvasY(year: number): number {
  return yearTop(year) + YEAR_BLOCK_HEIGHT / 2;
}

/** 横线基准厚度（scale=1，屏幕与画布同值）。 */
export const UNDERLINE_THICKNESS_BASE = 2;
/** 屏幕厚度下限：缩放到很小时仍保持 2px，避免这一信息彻底消失。 */
export const UNDERLINE_THICKNESS_MIN = 2;
/** 屏幕厚度上限：放大时最多 4px，避免变成粗色块。 */
export const UNDERLINE_THICKNESS_MAX = 4;
/** 横线距日期格底边的距离（画布 px，§6.8「距底边 3px」）。 */
export const UNDERLINE_BOTTOM_OFFSET = 3;
/** 日期格底部为横线带恒定预留的高度（画布 px = 2px 线 + 3px 底距）。 */
export const UNDERLINE_BAND_HEIGHT = UNDERLINE_THICKNESS_BASE + UNDERLINE_BOTTOM_OFFSET;

/**
 * 日期横线厚度（UI_DESIGN §6.8）：基准 2px，随日期格缩放，但屏幕厚度钳制在 [2px, 4px]。
 * 画布整体由 CSS transform: scale() 缩放，因此「屏幕厚度」= 画布厚度 × scale。
 * 要让屏幕厚度落在 [2, 4]，画布厚度必须写成 clamp(2*scale, 2, 4) / scale：
 *   scale = 1    → 2/1   = 2px 画布 → 2px 屏幕（§6.8 的基准值）
 *   scale = 0.25 → 2/0.25 = 8px 画布 → 2px 屏幕（缩到很小仍不消失）
 *   scale = 2    → 4/2   = 2px 画布 → 4px 屏幕（放大到上限后不再变粗）
 *   scale = 4    → 4/4   = 1px 画布 → 4px 屏幕
 * 返回值单位为画布 px（scale=1 时的坐标系），供 CSS 变量 --cal-underline-thickness 使用。
 */
export function underlineThickness(scale: number): number {
  const screen = Math.max(
    UNDERLINE_THICKNESS_MIN,
    Math.min(UNDERLINE_THICKNESS_MAX, UNDERLINE_THICKNESS_BASE * scale),
  );
  return screen / scale;
}

/**
 * 月卡内「日期网格」左上角相对月卡左上角的偏移（px，scale=1）。
 * 与 MonthCard.vue 样式锁定一致：
 *   Y = padding(16) + border(1) + 月标题(18) + 月标题下边距(12) + 星期行(19) + 星期行下边距(8) = 74
 *   X = padding(16) + border(1) = 17
 */
export const MONTH_DAYS_GRID_OFFSET_Y = 16 + 1 + 18 + 12 + 19 + 8; // 74
export const MONTH_DAYS_GRID_OFFSET_X = 16 + 1; // 17

/**
 * 某月某日的日期格中心在画布（scale=1）中的坐标。
 * 月卡位于年块内 4×3 网格（monthRow/ monthCol）；日格位于月卡内 6×7 网格（row/col）。
 * 用于「回到今天」时把视口精确居中到今天的日期格，而非年块中心。
 */
export function dateCellCenterCanvas(
  year: number,
  month: number, // 1-12
  day: number,
): { x: number; y: number } {
  const firstWd = new Date(year, month - 1, 1).getDay(); // 0=周日，与 dates.ts 一致
  const cellIndex = firstWd + (day - 1); // 在 42 格中的下标（含前置填充）
  const row = Math.floor(cellIndex / 7);
  const col = cellIndex % 7;

  const monthRow = Math.floor((month - 1) / 3); // 0-3
  const monthCol = (month - 1) % 3; // 0-2

  const gridTop = yearTop(year) + YEAR_TITLE_HEIGHT + YEAR_TITLE_MARGIN_BOTTOM;
  const monthCardY = gridTop + monthRow * (MONTH_CARD_HEIGHT + MONTH_GAP);
  const monthCardX = monthCol * (MONTH_CARD_WIDTH + MONTH_GAP);

  const y = monthCardY + MONTH_DAYS_GRID_OFFSET_Y + row * (DAY_CELL + DAY_GAP) + DAY_CELL / 2;
  const x =
    CANVAS_MARGIN_X +
    monthCardX +
    MONTH_DAYS_GRID_OFFSET_X +
    col * (DAY_CELL + DAY_GAP) +
    DAY_CELL / 2;
  return { x, y };
}

/** 画布（scale=1）Y 坐标对应的年份（取其所在年块，向下取整）。 */
export function canvasYToYear(y: number): number {
  return Math.floor(y / YEAR_STRIDE) + BASE_YEAR;
}

/** 根据视口状态计算需要渲染的连续年份区间 [from, to]（含缓冲）。 */
export function renderYearRange(args: {
  panY: number;
  scale: number;
  viewportHeight: number;
  buffer?: number;
}): [number, number] {
  const { panY, scale, viewportHeight } = args;
  const buf = args.buffer ?? RENDER_BUFFER_YEARS;
  const topCanvasY = -panY / scale;
  const bottomCanvasY = (viewportHeight - panY) / scale;
  const from = canvasYToYear(topCanvasY) - buf;
  const to = canvasYToYear(bottomCanvasY) + buf;
  return [Math.max(MIN_YEAR, from), Math.min(MAX_YEAR, to)];
}

/** 把当前视口中心所在的画布 Y 换算成年份（用于「上/下一年」的基准）。 */
export function viewportCenterYear(panY: number, scale: number, viewportHeight: number): number {
  const centerCanvasY = (viewportHeight / 2 - panY) / scale;
  return canvasYToYear(centerCanvasY);
}

/**
 * 缩放时锚定某个屏幕坐标：给定旧 scale 与锚点的屏幕坐标，算出切换到 nextScale 后，
 * 使该锚点仍映射到同一屏幕坐标所需的 pan。用于「缩放不产生位移」。
 * 屏幕/画布坐标关系：screen = canvas * scale + pan。
 */
export function zoomPanToAnchor(args: {
  scale: number;
  nextScale: number;
  panX: number;
  panY: number;
  anchorScreenX: number;
  anchorScreenY: number;
}): { panX: number; panY: number } {
  const canvasX = (args.anchorScreenX - args.panX) / args.scale;
  const canvasY = (args.anchorScreenY - args.panY) / args.scale;
  return {
    panX: args.anchorScreenX - canvasX * args.nextScale,
    panY: args.anchorScreenY - canvasY * args.nextScale,
  };
}

/**
 * 两个触点的中点（同一坐标系即可），用于双指捏合缩放的锚点。
 * 传入视口相对坐标时，返回值即相对视口的锚点，可直接交给 zoomAt。
 */
export function touchMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** 两个触点之间的欧氏距离，用于双指捏合的缩放因子（当前距离 / 上一帧距离）。 */
export function touchDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 将几何常量注入为 :root CSS 变量，供组件样式引用。 */
export function injectGeometryCssVars(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vars: Record<string, string | number> = {
    '--cal-canvas-margin-x': CANVAS_MARGIN_X,
    '--cal-year-block-width': YEAR_BLOCK_WIDTH,
    '--cal-year-block-height': YEAR_BLOCK_HEIGHT,
    '--cal-year-gap': YEAR_GAP,
    '--cal-year-stride': YEAR_STRIDE,
    '--cal-year-title-height': YEAR_TITLE_HEIGHT,
    '--cal-month-gap': MONTH_GAP,
    '--cal-month-card-width': MONTH_CARD_WIDTH,
    '--cal-month-card-height': MONTH_CARD_HEIGHT,
    '--cal-day-cell': DAY_CELL,
    '--cal-day-gap': DAY_GAP,
    '--cal-underline-bottom-offset': UNDERLINE_BOTTOM_OFFSET,
    '--cal-underline-band': UNDERLINE_BAND_HEIGHT,
  };
  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, typeof v === 'number' ? `${v}px` : v);
  }
}