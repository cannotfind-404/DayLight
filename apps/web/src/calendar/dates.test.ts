import { describe, expect, it } from 'vitest';
import {
  buildMonthGrid,
  daysInMonth,
  firstWeekday,
  pad2,
  parseDate,
  todayStr,
  weekdayLabel,
} from './dates';

describe('pad2', () => {
  it('zero-pads single digits', () => {
    expect(pad2(1)).toBe('01');
    expect(pad2(9)).toBe('09');
  });

  it('keeps two-digit numbers unchanged', () => {
    expect(pad2(12)).toBe('12');
  });
});

describe('parseDate (pure regex, no Date / no timezone)', () => {
  it('parses a valid YYYY-MM-DD', () => {
    expect(parseDate('2026-12-31')).toEqual({ y: 2026, m: 12, d: 31 });
  });

  it('returns null for malformed input', () => {
    expect(parseDate('2026/12/31')).toBeNull();
    expect(parseDate('2026-1-1')).toBeNull();
    expect(parseDate('')).toBeNull();
    expect(parseDate('not-a-date')).toBeNull();
  });

  it('passes values through verbatim without constructing a Date (no timezone normalization)', () => {
    // parseDate never calls new Date(), so a date string can never be shifted
    // by UTC parsing (the classic "2026-12-31 → 2026-12-30 in negative TZ" bug).
    expect(parseDate('2026-13-40')).toEqual({ y: 2026, m: 13, d: 40 });
  });
});

describe('todayStr (local timezone, not UTC)', () => {
  it('has YYYY-MM-DD shape and round-trips through parseDate', () => {
    const t = todayStr();
    expect(t).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parseDate(t)).not.toBeNull();
  });

  it('uses local date getters (differs from toISOString near midnight in non-UTC zones)', () => {
    const d = new Date();
    const local = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    expect(todayStr()).toBe(local);
  });
});

describe('daysInMonth', () => {
  it('returns correct lengths including leap-year February', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
});

describe('firstWeekday', () => {
  it('returns 0..6 consistent with Date#getDay (0=Sunday)', () => {
    for (const m of [1, 6, 12]) {
      const wd = firstWeekday(2026, m);
      expect(wd).toBeGreaterThanOrEqual(0);
      expect(wd).toBeLessThanOrEqual(6);
      expect(wd).toBe(new Date(2026, m - 1, 1).getDay());
    }
  });
});

describe('buildMonthGrid', () => {
  it('always returns a fixed 42-cell grid (constant month-card height)', () => {
    for (let m = 1; m <= 12; m++) {
      expect(buildMonthGrid(2026, m)).toHaveLength(42);
    }
  });

  it('has exactly daysInMonth in-month cells for a non-leap February', () => {
    const grid = buildMonthGrid(2026, 2);
    expect(grid.filter((c) => c.inMonth)).toHaveLength(28);
    expect(grid.filter((c) => !c.inMonth)).toHaveLength(14);
  });

  it('places the first in-month cell at firstWeekday, preceded by previous-month days', () => {
    const grid = buildMonthGrid(2026, 1);
    const firstInMonth = grid.findIndex((c) => c.inMonth);
    expect(firstInMonth).toBe(firstWeekday(2026, 1));
    for (let i = 0; i < firstInMonth; i++) {
      expect(grid[i].inMonth).toBe(false);
      expect(grid[i].date.startsWith('2025-12')).toBe(true);
    }
  });

  it('fills trailing cells with the next month and crosses the year boundary', () => {
    const grid = buildMonthGrid(2025, 12);
    const lastInMonth = grid.map((c) => c.inMonth).lastIndexOf(true);
    for (let i = lastInMonth + 1; i < 42; i++) {
      expect(grid[i].inMonth).toBe(false);
      expect(grid[i].date.startsWith('2026-01')).toBe(true);
    }
  });

  it('produces strictly increasing dates across the whole grid', () => {
    const grid = buildMonthGrid(2026, 3);
    for (let i = 1; i < grid.length; i++) {
      expect(grid[i].date > grid[i - 1].date).toBe(true);
    }
  });
});

describe('weekdayLabel', () => {
  it('maps 0..6 to Chinese weekday names', () => {
    expect(weekdayLabel(0)).toBe('日');
    expect(weekdayLabel(1)).toBe('一');
    expect(weekdayLabel(6)).toBe('六');
  });

  it('returns an empty string out of range', () => {
    expect(weekdayLabel(7)).toBe('');
    expect(weekdayLabel(-1)).toBe('');
  });
});