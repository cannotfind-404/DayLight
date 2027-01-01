// 标记色 → CSS 变量映射的守卫测试：
// 1) 映射必须覆盖 contracts 中全部标记色（漏一个会让色块/背景变透明）；
// 2) 每个引用的 CSS 变量必须在 tokens.css 中真实存在（防止变量名拼写漂移，
//    因为 CSS 变量不存在时浏览器不报错，只会静默失效）。
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MARKER_COLORS } from '@daylight/contracts';
import {
  MARKER_COLOR_VARS,
  MARKER_UNDERLINE_COLOR_VARS,
  UNDERLINE_OPTIONS,
  toggleUnderline,
} from './markers';

const TOKENS_CSS = readFileSync(
  fileURLToPath(new URL('../styles/tokens.css', import.meta.url)),
  'utf8',
);

describe('MARKER_COLOR_VARS', () => {
  it('covers every marker color declared in contracts', () => {
    expect(Object.keys(MARKER_COLOR_VARS).sort()).toEqual([...MARKER_COLORS].sort());
  });

  it('references only CSS variables actually defined in tokens.css', () => {
    for (const color of MARKER_COLORS) {
      const value = MARKER_COLOR_VARS[color];
      const varName = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
      expect(varName, `unexpected value format for "${color}": ${value}`).toBeDefined();
      expect(TOKENS_CSS, `missing --mark-* definition for "${color}"`).toContain(`${varName}:`);
    }
  });
});

describe('MARKER_UNDERLINE_COLOR_VARS', () => {
  it('covers every marker color declared in contracts', () => {
    expect(Object.keys(MARKER_UNDERLINE_COLOR_VARS).sort()).toEqual([...MARKER_COLORS].sort());
  });

  it('references only CSS variables actually defined in tokens.css', () => {
    for (const color of MARKER_COLORS) {
      const value = MARKER_UNDERLINE_COLOR_VARS[color];
      const varName = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
      expect(varName, `unexpected value format for "${color}": ${value}`).toBeDefined();
      expect(TOKENS_CSS, `missing --mark-underline-* definition for "${color}"`).toContain(
        `${varName}:`,
      );
    }
  });

  it('matches the deepened rendering colours declared in UI_DESIGN §6.8', () => {
    // 加深色是设计文档的硬约定：改了 tokens.css 的色值就必须同步文档，反之亦然。
    // 这里把 §6.8 表格抄成断言，防止「改了变量没人发现视觉已经不符合规范」。
    const expected: Record<string, string> = {
      terracotta: '#D99077',
      sage: '#8FB79B',
      blue: '#7FA3BF',
      rose: '#D48E96',
      lavender: '#9E8CBF',
    };
    for (const color of MARKER_COLORS) {
      const varName = /^var\((--[\w-]+)\)$/.exec(MARKER_UNDERLINE_COLOR_VARS[color])?.[1];
      expect(varName).toBeDefined();
      expect(TOKENS_CSS.toUpperCase()).toContain(
        `${varName}: ${expected[color]}`.toUpperCase(),
      );
    }
  });

  it('uses a distinct variable set from the highlighter background colours', () => {
    for (const color of MARKER_COLORS) {
      expect(MARKER_UNDERLINE_COLOR_VARS[color]).not.toBe(MARKER_COLOR_VARS[color]);
    }
  });
});

describe('UNDERLINE_OPTIONS (UI_DESIGN §7.6 selector)', () => {
  it('has exactly six options with "none" first', () => {
    expect(UNDERLINE_OPTIONS).toHaveLength(6);
    expect(UNDERLINE_OPTIONS[0].color).toBeNull();
    expect(UNDERLINE_OPTIONS[0].cssVar).toBe('transparent');
  });

  it('covers every marker colour exactly once, in contracts order', () => {
    expect(UNDERLINE_OPTIONS.slice(1).map((o) => o.color)).toEqual([...MARKER_COLORS]);
  });

  it('previews with the deepened variables used by the calendar cell', () => {
    for (const option of UNDERLINE_OPTIONS) {
      if (option.color === null) continue;
      expect(option.cssVar).toBe(MARKER_UNDERLINE_COLOR_VARS[option.color]);
      expect(TOKENS_CSS).toContain(`${option.cssVar.slice(4, -1)}:`);
    }
  });
});

describe('toggleUnderline', () => {
  it('selects a colour when nothing is selected', () => {
    expect(toggleUnderline(null, 'sage')).toBe('sage');
  });

  it('switches to another colour while keeping a single selection', () => {
    expect(toggleUnderline('sage', 'rose')).toBe('rose');
  });

  it('cancels the selection when the same item is clicked again', () => {
    // 再次点击已选中项即取消（等价于「无」），验收项 1 的「可取消」由这一条锁住。
    expect(toggleUnderline('sage', 'sage')).toBeNull();
  });

  it('stays cleared when "none" is clicked while already cleared', () => {
    expect(toggleUnderline(null, null)).toBeNull();
  });

  it('clears an existing colour when "none" is clicked', () => {
    expect(toggleUnderline('blue', null)).toBeNull();
  });
});