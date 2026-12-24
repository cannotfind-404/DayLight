// 标记色 → CSS 变量映射的守卫测试：
// 1) 映射必须覆盖 contracts 中全部标记色（漏一个会让色块/背景变透明）；
// 2) 每个引用的 CSS 变量必须在 tokens.css 中真实存在（防止变量名拼写漂移，
//    因为 CSS 变量不存在时浏览器不报错，只会静默失效）。
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MARKER_COLORS } from '@daylight/contracts';
import { MARKER_COLOR_VARS } from './markers';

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