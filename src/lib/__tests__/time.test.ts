import { describe, expect, it } from 'vitest';
import {
  calculateEarnings,
  calculateShiftMinutes,
  formatCompactRange,
  formatDurationUk,
  formatFullDateUk,
  formatMoney,
  formatMonthTitleUk,
  parseTimeToMinutes,
} from '../time';

describe('time calculations and formatting', () => {
  it('parses valid 24-hour times and rejects invalid inputs', () => {
    expect(parseTimeToMinutes('07:00')).toBe(420);
    expect(parseTimeToMinutes('18:30')).toBe(1110);
    expect(() => parseTimeToMinutes('25:00')).toThrow();
    expect(() => parseTimeToMinutes('abc')).toThrow();
  });

  it('calculates shift duration and earnings accurately (Screenshot 1 & 2 match)', () => {
    // Dec 12: 07:00 - 18:30 -> 11h 30m = 690 min -> 379.5 zł at 33 zł/h
    const dec12Mins = calculateShiftMinutes('07:00', '18:30', false);
    expect(dec12Mins).toBe(690);
    expect(calculateEarnings(dec12Mins, 33)).toBe(379.5);
    expect(formatDurationUk(dec12Mins)).toBe('11 год 30 хв');

    // Sum of Dec 4 (12-19:30 = 7.5h), Dec 5 (7-19:30 = 12.5h), Dec 6 (7-17:30 = 10.5h),
    // Dec 7 (7-19 = 12h), Dec 12 (7-18:30 = 11.5h) => 54h => 1782 zł
    const shifts = [
      ['12:00', '19:30'],
      ['07:00', '19:30'],
      ['07:00', '17:30'],
      ['07:00', '19:00'],
      ['07:00', '18:30'],
    ] as const;

    const totalMinutes = shifts.reduce(
      (sum, [s, e]) => sum + calculateShiftMinutes(s, e, false),
      0
    );
    expect(totalMinutes).toBe(54 * 60);
    expect(calculateEarnings(totalMinutes, 33)).toBe(1782);
    expect(formatDurationUk(totalMinutes)).toBe('54 год');
    expect(formatMoney(1782, 'zł')).toBe('1 782 zł');
    expect(formatMoney(379.5, 'zł')).toBe('379.5 zł');
  });

  it('handles overnight shifts with nextDay=true and rejects invalid non-overnight ranges', () => {
    expect(calculateShiftMinutes('22:00', '06:00', true)).toBe(480);
    expect(calculateShiftMinutes('22:00', '06:00', false)).toBe(0);
    expect(calculateShiftMinutes('07:00', '07:00', false)).toBe(0);
  });

  it('formats compact ranges cleanly', () => {
    expect(formatCompactRange('07:00', '18:30')).toBe('7–18:30');
    expect(formatCompactRange('12:00', '19:30')).toBe('12–19:30');
    expect(formatCompactRange('07:00', '19:00')).toBe('7–19');
    expect(formatCompactRange('22:00', '06:00', true)).toBe('22–6⁺¹');
  });

  it('formats Ukrainian month titles and full dates', () => {
    expect(formatMonthTitleUk(2026, 11)).toBe('Грудень 2026');
    expect(formatFullDateUk('2026-12-12')).toEqual({
      day: 12,
      monthGenitive: 'Грудня',
      weekdayShort: 'Сб',
      year: 2026,
    });
  });
});
