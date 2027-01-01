// 标记色枚举 → CSS 变量映射。
// 日历格荧光笔背景（MonthCard）与编辑区色块（MarkerNotePanel）共用这一份定义，
// 避免两处各写一套导致变量名漂移——CSS 变量不存在时不会报错，只会静默失效。
// 色值唯一定义点在 styles/tokens.css 的 --mark-* 系列。
//
// 横线用同一套枚举的第二组变量：粉彩色是为大面积背景挑选的，画成 2px 细线几乎看不见，
// 因此横线渲染与选择器预览统一使用加深一档的 --mark-underline-*（UI_DESIGN §6.8）。
// 加深只发生在渲染层，数据库与接口仍只存颜色标识。
import { MARKER_COLORS, type MarkerColor } from '@daylight/contracts';

export const MARKER_COLOR_VARS: Record<MarkerColor, string> = {
  terracotta: 'var(--mark-terracotta)',
  sage: 'var(--mark-sage)',
  blue: 'var(--mark-blue)',
  rose: 'var(--mark-rose)',
  lavender: 'var(--mark-lavender)',
};

export const MARKER_UNDERLINE_COLOR_VARS: Record<MarkerColor, string> = {
  terracotta: 'var(--mark-underline-terracotta)',
  sage: 'var(--mark-underline-sage)',
  blue: 'var(--mark-underline-blue)',
  rose: 'var(--mark-underline-rose)',
  lavender: 'var(--mark-underline-lavender)',
};

// 横线选择器的选项（UI_DESIGN §7.6）：6 项 =「无」+ 五色，第一项为「无」。
// 放在这里而不是组件内，是为了让「6 项、顺序、预览色取自哪组变量」可被单测锁住，
// 组件只负责渲染与点击。
export interface UnderlineOption {
  color: MarkerColor | null;
  label: string;
  cssVar: string;
}

export const UNDERLINE_OPTIONS: UnderlineOption[] = [
  { color: null, label: '无横线', cssVar: 'transparent' },
  ...MARKER_COLORS.map((color) => ({
    color,
    label: `横线 ${color}`,
    cssVar: MARKER_UNDERLINE_COLOR_VARS[color],
  })),
];

// 横线单选：再次点击已选中的同一项即取消（等价于「无」），避免为取消操作单独放按钮。
// 每日期最多一条横线（PRD §3.1.6-C），因此这里是单选而非可叠加的集合。
export function toggleUnderline(
  current: MarkerColor | null,
  picked: MarkerColor | null,
): MarkerColor | null {
  return current === picked ? null : picked;
}