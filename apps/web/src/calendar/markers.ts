// 标记色枚举 → CSS 变量映射。
// 日历格荧光笔背景（MonthCard）与编辑区色块（MarkerNotePanel）共用这一份定义，
// 避免两处各写一套导致变量名漂移——CSS 变量不存在时不会报错，只会静默失效。
// 色值唯一定义点在 styles/tokens.css 的 --mark-* 系列。
import type { MarkerColor } from '@daylight/contracts';

export const MARKER_COLOR_VARS: Record<MarkerColor, string> = {
  terracotta: 'var(--mark-terracotta)',
  sage: 'var(--mark-sage)',
  blue: 'var(--mark-blue)',
  rose: 'var(--mark-rose)',
  lavender: 'var(--mark-lavender)',
};