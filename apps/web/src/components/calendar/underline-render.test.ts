// 日期横线渲染的守卫测试（A6）。
// 前端没有 DOM 测试环境（vitest environment: node，未引入 @vue/test-utils），
// 因此这里以「源码 + 样式」为断言对象，锁住 UI_DESIGN §6.8 的几条硬约定：
//   位置/宽度/厚度/圆角、底部恒定预留、渲染色走共享变量、横线与圆点的共存前提、
//   以及 prop 从 store 到 MonthCard 的透传链（漏一层就静默不渲染）。
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it } from 'vitest';

function read(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');
}

const MONTH_CARD = read('./MonthCard.vue');
const YEAR_BLOCK = read('./YearBlock.vue');
const CALENDAR_CANVAS = read('./CalendarCanvas.vue');

// 取出某个选择器对应的样式块（形如 `.day-rule { ... }`），用于断言具体属性。
function styleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  expect(match, `style block for ${selector} not found`).not.toBeNull();
  return match![1];
}

describe('MonthCard underline rendering (UI_DESIGN §6.8)', () => {
  it('declares the dateUnderlines prop and renders .day-rule only for in-month cells', () => {
    expect(MONTH_CARD).toContain('dateUnderlines: Map<string, MarkerColor>');
    // 非本月填充格不渲染横线，与日期数字、笔记的处理一致。
    expect(MONTH_CARD).toMatch(
      /v-if="underlineStyle\(cell\.date, cell\.inMonth\)"[\s\S]*?class="day-rule"/,
    );
    // 渲染色必须取共享变量，不能在组件里另写一套色值。
    expect(MONTH_CARD).toContain('MARKER_UNDERLINE_COLOR_VARS');
    expect(MONTH_CARD).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
  });

  it('places the rule 3px above the cell bottom, 60% wide and horizontally centred', () => {
    const block = styleBlock(MONTH_CARD, '.day-rule');
    expect(block).toMatch(/position:\s*absolute/);
    expect(block).toMatch(/bottom:\s*var\(--cal-underline-bottom-offset\)/);
    expect(block).toMatch(/width:\s*60%/);
    expect(block).toMatch(/left:\s*50%/);
    expect(block).toMatch(/transform:\s*translateX\(-50%\)/);
  });

  it('takes thickness from the scale-aware variable instead of a fixed px value', () => {
    const block = styleBlock(MONTH_CARD, '.day-rule');
    expect(block).toMatch(/height:\s*var\(--cal-underline-thickness\)/);
    // 关键回归点：写死 2px 会让缩放到 0.25 时屏幕上只剩 0.5px，横线等于消失。
    expect(block).not.toMatch(/height:\s*\d+px/);
    // 圆角取厚度一半：scale=1 时正好是 §6.8 要求的 1px，其它缩放保持胶囊形。
    expect(block).toMatch(/border-radius:\s*calc\(var\(--cal-underline-thickness\)\s*\/\s*2\)/);
  });

  it('always reserves the bottom band regardless of whether a rule is drawn', () => {
    const day = styleBlock(MONTH_CARD, '.day');
    // 恒定预留（而非「有横线才留」）是「同月内有/无横线内容不跳动」的根因保证。
    expect(day).toMatch(/padding-bottom:\s*var\(--cal-underline-band\)/);
    const hasNote = styleBlock(MONTH_CARD, '.day.has-note');
    // 旧版为日记圆点预留 8px；v0.3 圆点停用后收窄到横线带高度，笔记带因此多出 3px。
    expect(hasNote).toMatch(/padding:\s*1px 2px var\(--cal-underline-band\)/);
    expect(hasNote).not.toMatch(/8px/);
  });

  it('keeps the journal dot implementation intact but disabled', () => {
    // §6.4：实现、样式、数据全部保留，仅通过常量关闭，改回 true 即可恢复。
    expect(MONTH_CARD).toContain('const SHOW_JOURNAL_DOT = false;');
    expect(styleBlock(MONTH_CARD, '.journal-dot')).toMatch(/border-radius:\s*50%/);
  });

  it('keeps the journal dot clear of the rule when re-enabled', () => {
    // 验收项：SHOW_JOURNAL_DOT 改回 true 后圆点恢复且不与横线重叠。
    // 横线占底边 3–5px；圆点抬到 var(--cal-underline-band)+1px（=6px）起、高 4px，
    // 即 6–10px，与横线之间留 1px 间隙，同时圆点带由 .day.has-dot 追加预留。
    const dot = styleBlock(MONTH_CARD, '.journal-dot');
    expect(dot).toMatch(/bottom:\s*calc\(var\(--cal-underline-band\)\s*\+\s*1px\)/);
    expect(dot).not.toMatch(/bottom:\s*3px/);
    const band = styleBlock(MONTH_CARD, '.day.has-dot');
    expect(band).toMatch(/padding-bottom:\s*calc\(var\(--cal-underline-band\)\s*\+\s*5px\)/);
    // 圆点带只在常量启用时出现，关闭时底部空间只剩横线带，默认布局不受影响。
    expect(MONTH_CARD).toMatch(/'has-dot':\s*SHOW_JOURNAL_DOT/);
  });

  it('draws the rule above the highlighter background but leaves the selection ring on top', () => {
    // 荧光笔背景是 .day 的 background（最底层）；横线是 .day 的子元素（其上）；
    // 选中描边是 .day 的 inset box-shadow（不填充背景，不与横线区域重叠）。
    const selected = styleBlock(MONTH_CARD, '.day.selected');
    expect(selected).toMatch(/box-shadow:\s*inset 0 0 0 2px var\(--color-accent\)/);
    expect(selected).not.toMatch(/background:\s*var\(--color-accent\)/);
    // 横线距底边 3px、厚 2px（scale=1），选中描边只占 0–2px，两者不重叠。
    const rule = styleBlock(MONTH_CARD, '.day-rule');
    expect(rule).not.toMatch(/z-index/);
  });
});

describe('underline props are threaded from store to MonthCard', () => {
  it('YearBlock declares and forwards dateUnderlines', () => {
    expect(YEAR_BLOCK).toContain('dateUnderlines: Map<string, MarkerColor>');
    expect(YEAR_BLOCK).toContain(':date-underlines="dateUnderlines"');
  });

  it('CalendarCanvas forwards the store map and publishes the thickness variable', () => {
    expect(CALENDAR_CANVAS).toContain(':date-underlines="store.dateUnderlines"');
    expect(CALENDAR_CANVAS).toContain('underlineThickness(store.scale)');
    // 厚度变量在画布根节点下发，MonthCard 的 .day-rule 通过继承读取。
    expect(CALENDAR_CANVAS).toContain("'--cal-underline-thickness'");
  });
});