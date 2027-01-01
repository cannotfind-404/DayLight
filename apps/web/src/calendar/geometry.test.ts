import { describe, expect, it } from 'vitest';
import {
  BASE_YEAR,
  CANVAS_MARGIN_X,
  DAY_CELL,
  DAY_GAP,
  MAX_SCALE,
  MAX_YEAR,
  MIN_SCALE,
  MIN_YEAR,
  MONTH_CARD_WIDTH,
  MONTH_DAYS_GRID_OFFSET_X,
  MONTH_DAYS_GRID_OFFSET_Y,
  MONTH_GAP,
  RENDER_BUFFER_YEARS,
  UNDERLINE_BAND_HEIGHT,
  UNDERLINE_BOTTOM_OFFSET,
  UNDERLINE_THICKNESS_BASE,
  UNDERLINE_THICKNESS_MAX,
  UNDERLINE_THICKNESS_MIN,
  YEAR_BLOCK_HEIGHT,
  YEAR_BLOCK_WIDTH,
  YEAR_GAP,
  YEAR_STRIDE,
  YEAR_TITLE_HEIGHT,
  YEAR_TITLE_MARGIN_BOTTOM,
  canvasYToYear,
  dateCellCenterCanvas,
  renderYearRange,
  touchDistance,
  touchMidpoint,
  underlineThickness,
  viewportCenterYear,
  zoomPanToAnchor,
  yearCenterCanvasY,
  yearTop,
} from './geometry';

describe('geometry constants (visual model locks)', () => {
  it('derived dimensions match the ui-mockup derivation', () => {
    expect(YEAR_BLOCK_HEIGHT).toBe(
      YEAR_TITLE_HEIGHT + YEAR_TITLE_MARGIN_BOTTOM + 4 * 336 + 3 * MONTH_GAP,
    );
    expect(YEAR_BLOCK_HEIGHT).toBe(1474);
    expect(YEAR_STRIDE).toBe(YEAR_BLOCK_HEIGHT + YEAR_GAP);
    expect(YEAR_STRIDE).toBe(1546);
    expect(3 * MONTH_CARD_WIDTH + 2 * MONTH_GAP).toBe(YEAR_BLOCK_WIDTH);
    expect(YEAR_BLOCK_WIDTH).toBe(1008);
  });

  it('scale range is sane and positive', () => {
    expect(MIN_SCALE).toBeGreaterThan(0);
    expect(MIN_SCALE).toBeLessThan(1);
    expect(MAX_SCALE).toBeGreaterThan(1);
  });

  it('month grid offsets match the style derivation', () => {
    expect(MONTH_DAYS_GRID_OFFSET_Y).toBe(16 + 1 + 18 + 12 + 19 + 8);
    expect(MONTH_DAYS_GRID_OFFSET_X).toBe(16 + 1);
  });
});

describe('yearTop / yearCenterCanvasY', () => {
  it('BASE_YEAR sits at canvas y=0', () => {
    expect(yearTop(BASE_YEAR)).toBe(0);
  });

  it('yearTop is linear with YEAR_STRIDE (including negative years)', () => {
    expect(yearTop(BASE_YEAR + 1)).toBe(YEAR_STRIDE);
    expect(yearTop(BASE_YEAR - 1)).toBe(-YEAR_STRIDE);
    expect(yearTop(BASE_YEAR + 5)).toBe(5 * YEAR_STRIDE);
  });

  it('yearCenterCanvasY is half a block below the top', () => {
    expect(yearCenterCanvasY(BASE_YEAR)).toBe(YEAR_BLOCK_HEIGHT / 2);
    expect(yearCenterCanvasY(2026)).toBe(yearTop(2026) + YEAR_BLOCK_HEIGHT / 2);
  });
});

describe('canvasYToYear', () => {
  it('maps y=0 to BASE_YEAR', () => {
    expect(canvasYToYear(0)).toBe(BASE_YEAR);
  });

  it('the next block starts exactly at the next year, with floor inside a block', () => {
    expect(canvasYToYear(YEAR_STRIDE)).toBe(BASE_YEAR + 1);
    expect(canvasYToYear(YEAR_STRIDE - 1)).toBe(BASE_YEAR);
    expect(canvasYToYear(YEAR_STRIDE * 2.7)).toBe(BASE_YEAR + 2);
  });

  it('handles negative y (years before BASE_YEAR)', () => {
    expect(canvasYToYear(-1)).toBe(BASE_YEAR - 1);
    expect(canvasYToYear(-YEAR_STRIDE)).toBe(BASE_YEAR - 1);
  });
});

describe('viewportCenterYear', () => {
  it('returns BASE_YEAR when the viewport center is at its block top (scale 1)', () => {
    // (viewportHeight/2 - panY)/scale === 0  =>  panY === viewportHeight/2
    expect(viewportCenterYear(400, 1, 800)).toBe(BASE_YEAR);
  });

  it('returns the year whose block center aligns with the viewport center', () => {
    const year = 2026;
    const target = yearCenterCanvasY(year);
    const panY = 400 - target; // scale=1, viewportHeight=800
    expect(viewportCenterYear(panY, 1, 800)).toBe(year);
  });
});

describe('renderYearRange', () => {
  it('covers visible years plus a buffer on each side', () => {
    // panY=0, scale=1, vh=YEAR_STRIDE → visible canvas y in [0, YEAR_STRIDE]
    // top → BASE_YEAR, bottom → BASE_YEAR+1, default buffer 1
    const [from, to] = renderYearRange({ panY: 0, scale: 1, viewportHeight: YEAR_STRIDE });
    expect(from).toBe(BASE_YEAR - RENDER_BUFFER_YEARS);
    expect(to).toBe(BASE_YEAR + 1 + RENDER_BUFFER_YEARS);
  });

  it('respects an explicit buffer of 0', () => {
    const [from, to] = renderYearRange({
      panY: 0,
      scale: 1,
      viewportHeight: YEAR_STRIDE,
      buffer: 0,
    });
    expect(from).toBe(BASE_YEAR);
    expect(to).toBe(BASE_YEAR + 1);
  });

  it('clamps to MIN_YEAR / MAX_YEAR at the extremes', () => {
    // panY 很大为正 → 视口顶部对应画布很靠上（负 y）→ from 撞 MIN_YEAR
    const [from] = renderYearRange({ panY: 1e9, scale: 1, viewportHeight: 100 });
    expect(from).toBe(MIN_YEAR);
    // panY 很大为负 → 视口底部对应画布很靠下（正大 y）→ to 撞 MAX_YEAR
    const [, to] = renderYearRange({ panY: -1e9, scale: 1, viewportHeight: 100 });
    expect(to).toBe(MAX_YEAR);
  });

  it('zooming out widens the rendered year range', () => {
    const wide = renderYearRange({ panY: 0, scale: 0.5, viewportHeight: 800 });
    const narrow = renderYearRange({ panY: 0, scale: 2, viewportHeight: 800 });
    expect(wide[1] - wide[0]).toBeGreaterThan(narrow[1] - narrow[0]);
  });
});

describe('dateCellCenterCanvas', () => {
  it('is deterministic for the same date', () => {
    const a = dateCellCenterCanvas(2026, 6, 15);
    const b = dateCellCenterCanvas(2026, 6, 15);
    expect(a).toEqual(b);
  });

  it('keeps x within the year block (with horizontal margin)', () => {
    for (const m of [1, 6, 12]) {
      for (const d of [1, 15, 28]) {
        const { x } = dateCellCenterCanvas(2026, m, d);
        expect(x).toBeGreaterThanOrEqual(CANVAS_MARGIN_X);
        expect(x).toBeLessThanOrEqual(CANVAS_MARGIN_X + YEAR_BLOCK_WIDTH);
      }
    }
  });

  it('consecutive days either advance x in the same row or wrap to the next row', () => {
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d < 28; d++) {
        const a = dateCellCenterCanvas(2026, m, d);
        const b = dateCellCenterCanvas(2026, m, d + 1);
        const sameRow = Math.abs(b.y - a.y) < 1e-6;
        if (sameRow) {
          expect(b.x - a.x).toBeCloseTo(DAY_CELL + DAY_GAP, 5);
        } else {
          expect(b.y - a.y).toBeCloseTo(DAY_CELL + DAY_GAP, 5);
          expect(b.x).toBeLessThan(a.x);
        }
      }
    }
  });

  it('y is non-decreasing as month increases within a year', () => {
    let prev = -Infinity;
    for (let m = 1; m <= 12; m++) {
      const { y } = dateCellCenterCanvas(2026, m, 1);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
  });
});

describe('zoomPanToAnchor', () => {
  it('keeps the anchor screen point mapped to the same canvas point', () => {
    const scale = 1;
    const nextScale = 0.8;
    const panX = 120;
    const panY = -500;
    const anchorScreenX = 400;
    const anchorScreenY = 300;
    const beforeX = (anchorScreenX - panX) / scale;
    const beforeY = (anchorScreenY - panY) / scale;
    const p = zoomPanToAnchor({ scale, nextScale, panX, panY, anchorScreenX, anchorScreenY });
    expect((anchorScreenX - p.panX) / nextScale).toBeCloseTo(beforeX, 10);
    expect((anchorScreenY - p.panY) / nextScale).toBeCloseTo(beforeY, 10);
  });

  it('zooming in pushes pan away from the anchor so the anchor stays put', () => {
    const p = zoomPanToAnchor({
      scale: 1,
      nextScale: 2,
      panX: 0,
      panY: 0,
      anchorScreenX: 100,
      anchorScreenY: 50,
    });
    // 锚点画布坐标 (100,50) 在 scale=2 时映射到屏幕需要 pan = anchor - canvas*2
    expect(p.panX).toBeCloseTo(-100, 10);
    expect(p.panY).toBeCloseTo(-50, 10);
  });

  it('identity scale change leaves pan unchanged', () => {
    const p = zoomPanToAnchor({
      scale: 1,
      nextScale: 1,
      panX: 7,
      panY: -3,
      anchorScreenX: 10,
      anchorScreenY: 20,
    });
    expect(p.panX).toBeCloseTo(7, 10);
    expect(p.panY).toBeCloseTo(-3, 10);
  });
});

describe('touchMidpoint / touchDistance (pinch geometry)', () => {
  it('midpoint averages both touch points', () => {
    expect(touchMidpoint({ x: 0, y: 0 }, { x: 100, y: 50 })).toEqual({ x: 50, y: 25 });
    expect(touchMidpoint({ x: -20, y: 10 }, { x: 20, y: 30 })).toEqual({ x: 0, y: 20 });
  });

  it('distance is the euclidean distance', () => {
    expect(touchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(touchDistance({ x: 10, y: 10 }, { x: 13, y: 14 })).toBe(5);
  });

  it('distance is zero for coincident points (guards pinch division by zero)', () => {
    expect(touchDistance({ x: 7, y: 7 }, { x: 7, y: 7 })).toBe(0);
  });
});

describe('underlineThickness (UI_DESIGN §6.8 scaling rule)', () => {
  it('is the 2px baseline at scale 1', () => {
    expect(UNDERLINE_THICKNESS_BASE).toBe(2);
    expect(UNDERLINE_THICKNESS_MIN).toBe(2);
    expect(UNDERLINE_THICKNESS_MAX).toBe(4);
    expect(underlineThickness(1)).toBe(2);
  });

  it('keeps the on-screen thickness within [2, 4] across the whole zoom range', () => {
    // 画布由 transform: scale() 缩放，屏幕厚度 = 画布厚度 × scale。
    // 逐档扫过 [MIN_SCALE, MAX_SCALE]，屏幕厚度必须始终落在 [2, 4]，
    // 即「缩到很小仍保持 2px，放大最多 4px」。
    for (let scale = MIN_SCALE; scale <= MAX_SCALE; scale += 0.05) {
      const screen = underlineThickness(scale) * scale;
      expect(screen).toBeGreaterThanOrEqual(UNDERLINE_THICKNESS_MIN - 1e-9);
      expect(screen).toBeLessThanOrEqual(UNDERLINE_THICKNESS_MAX + 1e-9);
    }
  });

  it('does not shrink below 2px on screen at the minimum zoom', () => {
    // 回归点：若直接用固定 2px 画布厚度，缩到 0.25 后屏幕上只有 0.5px，横线等于消失。
    expect(underlineThickness(MIN_SCALE) * MIN_SCALE).toBeCloseTo(2, 10);
    expect(underlineThickness(MIN_SCALE)).toBeCloseTo(2 / MIN_SCALE, 10);
  });

  it('stops growing at 4px on screen beyond scale 2', () => {
    expect(underlineThickness(2) * 2).toBeCloseTo(4, 10);
    expect(underlineThickness(3) * 3).toBeCloseTo(4, 10);
    expect(underlineThickness(MAX_SCALE) * MAX_SCALE).toBeCloseTo(4, 10);
    // 画布厚度随 scale 增大而变小，屏幕厚度恒定 4px。
    expect(underlineThickness(3)).toBeLessThan(underlineThickness(2));
  });

  it('scales with the cell while below the upper bound', () => {
    // scale ∈ [1, 2] 区间内屏幕厚度随缩放线性增长（2 → 4），此时画布厚度恒为 2px。
    for (const scale of [1, 1.2, 1.5, 1.8, 2]) {
      expect(underlineThickness(scale)).toBeCloseTo(2, 10);
      expect(underlineThickness(scale) * scale).toBeCloseTo(2 * scale, 10);
    }
  });

  it('reserves a 5px band (2px line + 3px bottom offset)', () => {
    expect(UNDERLINE_BOTTOM_OFFSET).toBe(3);
    expect(UNDERLINE_BAND_HEIGHT).toBe(UNDERLINE_THICKNESS_BASE + UNDERLINE_BOTTOM_OFFSET);
    expect(UNDERLINE_BAND_HEIGHT).toBe(5);
  });
});