// 日期工具：本地时区，避免 toISOString 的 UTC 偏移。

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 本地时区今天的 YYYY-MM-DD。 */
export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDate(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** month 为 1-12。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** 该月 1 号是星期几，0=周日。 */
export function firstWeekday(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

export interface DayCell {
  date: string; // YYYY-MM-DD
  day: number;
  inMonth: boolean; // 属于当前月；false 表示填充用的相邻月日期（降低视觉权重）
}

/**
 * 构造某月的 6×7 = 42 格日历网格。
 * 始终 6 行以保证月卡高度恒定（坐标模型依赖固定高度）。
 * 前置/后置的不属于本月的日期用相邻月真实日期填充（inMonth=false），而非留空。
 */
export function buildMonthGrid(year: number, month: number): DayCell[] {
  const cells: DayCell[] = [];
  const firstWd = firstWeekday(year, month);
  const daysCur = daysInMonth(year, month);
  const daysPrev = daysInMonth(year, month - 1); // month=1 时自动变成上一年 12 月

  // 前置：上月末尾
  for (let i = firstWd - 1; i >= 0; i--) {
    const d = daysPrev - i;
    const prevDate = new Date(year, month - 2, d); // month-1 的上个月
    cells.push({
      date: `${prevDate.getFullYear()}-${pad2(prevDate.getMonth() + 1)}-${pad2(prevDate.getDate())}`,
      day: d,
      inMonth: false,
    });
  }
  // 本月
  for (let d = 1; d <= daysCur; d++) {
    cells.push({ date: `${year}-${pad2(month)}-${pad2(d)}`, day: d, inMonth: true });
  }
  // 后置：下月开头，补齐到 42 格
  let nextDay = 1;
  const nextDate = new Date(year, month, 1); // month 的下个月
  while (cells.length < 42) {
    cells.push({
      date: `${nextDate.getFullYear()}-${pad2(nextDate.getMonth() + 1)}-${pad2(nextDay)}`,
      day: nextDay,
      inMonth: false,
    });
    nextDay++;
  }
  return cells;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export function weekdayLabel(wd: number): string {
  return WEEKDAYS[wd] ?? '';
}