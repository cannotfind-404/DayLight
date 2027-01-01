// 「标记与笔记」Tab 横线选择器的接线守卫（A7）。
// 前端测试环境是 node、没有组件测试依赖，所以这里以组件源码为断言对象，锁住几条
// 「改错了类型检查也不会报」的接线规则；纯逻辑（选项、切换、保存编排）已在
// markers.test.ts 与 date-marks.test.ts 里做行为测试，此处只验组件确实用了它们。
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it } from 'vitest';

const PANEL = readFileSync(
  fileURLToPath(new URL('./MarkerNotePanel.vue', import.meta.url)),
  'utf8',
);

function styleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  expect(match, `style block for ${selector} not found`).not.toBeNull();
  return match![1];
}

describe('underline selector wiring (UI_DESIGN §7.6)', () => {
  it('renders all six options from the shared list and toggles through the shared helper', () => {
    expect(PANEL).toContain('UNDERLINE_OPTIONS');
    expect(PANEL).toContain('v-for="op in UNDERLINE_OPTIONS"');
    // 单选可取消的语义只应有一处实现，组件不得自己写一遍三元判断。
    expect(PANEL).toContain('toggleUnderline(stagedUnderline.value, color)');
  });

  it('marks the active option with accent outline and aria-pressed', () => {
    expect(PANEL).toContain('active: stagedUnderline === op.color');
    expect(PANEL).toContain(':aria-pressed="stagedUnderline === op.color"');
    expect(styleBlock(PANEL, '.underline-swatch.active')).toMatch(
      /border-color:\s*var\(--color-accent\)/,
    );
  });

  it('draws the preview as a rounded rectangle, not a circle', () => {
    // 矩形 + 内部横线用于与上方的圆形颜色标记区分（§7.6 明文要求）。
    const block = styleBlock(PANEL, '.underline-swatch');
    expect(block).toMatch(/width:\s*36px/);
    expect(block).toMatch(/height:\s*26px/);
    expect(block).toMatch(/border-radius:\s*10px/);
    expect(block).not.toMatch(/border-radius:\s*50%/);
    // 「无」项：虚线边框、内部无横线。
    expect(styleBlock(PANEL, '.underline-swatch.none')).toMatch(/border-style:\s*dashed/);
    expect(PANEL).toContain('v-if="op.color !== null"');
  });

  it('keeps the preview line identical to the calendar cell rule', () => {
    // 所见即所得：距底边 3px、宽 60% 居中、厚 2px，与 MonthCard 的 .day-rule 同几何。
    const preview = styleBlock(PANEL, '.underline-preview');
    expect(preview).toMatch(/bottom:\s*3px/);
    expect(preview).toMatch(/left:\s*50%/);
    expect(preview).toMatch(/transform:\s*translateX\(-50%\)/);
    expect(preview).toMatch(/width:\s*60%/);
    expect(preview).toMatch(/height:\s*2px/);
  });

  it('wraps on narrow sidebars instead of scrolling horizontally', () => {
    const list = styleBlock(PANEL, '.underlines');
    expect(list).toMatch(/flex-wrap:\s*wrap/);
    expect(list).toMatch(/gap:\s*6px/);
    expect(list).not.toMatch(/overflow-x/);
    expect(PANEL).not.toMatch(/overflow-x:\s*(auto|scroll)/);
  });
});

describe('three items share one save action', () => {
  it('keeps a single save button for colour, underline and note', () => {
    // 三项共用同一个按钮（PRD §3.3 / UI_DESIGN §7.6），不能给横线单独加按钮。
    const buttons = PANEL.match(/<BaseButton/g) ?? [];
    expect(buttons).toHaveLength(1);
    expect(PANEL).toContain('@click="save"');
  });

  it('goes through the shared orchestration instead of hand-rolled per-item awaits', () => {
    expect(PANEL).toContain('saveDateMarks(');
    expect(PANEL).toContain('saveOutcomeNotice(');
    // 旧实现是串行 await + 整体 catch；串行会让首个失败阻断后续项，也不符合 §7.6 的并行要求。
    expect(PANEL).not.toMatch(/await upsertDateMarker\(/);
    expect(PANEL).not.toMatch(/await upsertDateNote\(/);
    expect(PANEL).not.toMatch(/await upsertDateUnderlineMarker\(/);
  });

  it('syncs the store only for the items that actually saved', () => {
    // 部分失败时失败项必须保持服务端旧值，这样 isDirty 仍为真、用户输入不被清空。
    expect(PANEL).toMatch(/for \(const kind of outcome\.saved\)/);
    expect(PANEL).toContain('calendar.setDateUnderline(d, stagedUnderline.value)');
    expect(PANEL).toContain('calendar.unsetDateUnderline(d)');
  });

  it('refreshes the calendar only when at least one item saved', () => {
    expect(PANEL).toMatch(/if \(outcome\.saved\.length > 0\) calendar\.refreshMarkers\(\)/);
  });
});

describe('staged underline lifecycle', () => {
  it('is part of isDirty so the save button reacts to underline-only changes', () => {
    expect(PANEL).toMatch(
      /stagedUnderline\.value !== savedUnderline\.value/,
    );
  });

  it('resets together with the other items when the selected date changes', () => {
    // 验收项 4：切换日期时横线暂存随之重置，不把 A 日期的横线带到 B 日期。
    expect(PANEL).toMatch(/watch\(date, resetStaged, \{ immediate: true \}\)/);
    expect(PANEL).toMatch(/stagedUnderline\.value = savedUnderline\.value/);
    // 外部数据刷新时同样跟随（仅在本地无改动时）。
    expect(PANEL).toMatch(/watch\(\[savedColor, savedUnderline, savedNote\]/);
  });

  it('reads the underline baseline from the calendar store', () => {
    expect(PANEL).toContain('calendar.dateUnderlines.get(date.value)');
  });
});