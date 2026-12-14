import { describe, expect, it } from 'vitest';
import { computeYearAnalytics } from '../analytics';
import type { DayRecord } from '../../types';

describe('computeYearAnalytics', () => {
  it('handles empty records safely without NaN or division by zero', () => {
    const res = computeYearAnalytics({}, 2026);
    expect(res.totalMinutes).toBe(0);
    expect(res.totalEarnings).toBe(0);
    expect(res.totalShifts).toBe(0);
    expect(res.workedMonthsCount).toBe(0);
    expect(res.avgMonthlyEarnings).toBe(0);
    expect(res.avgShiftMinutes).toBe(0);
    expect(res.effectiveHourlyRate).toBe(0);
    expect(res.bestMonth).toBeNull();
    expect(res.latestWorkedMonth).toBeNull();
    expect(res.momDeltaPct).toBeNull();
    expect(res.months).toHaveLength(12);
    expect(res.weekdays).toHaveLength(7);
    expect(res.availableYears).toEqual([2026]);
  });

  it('aggregates multi-month earnings, averages, MoM delta, and weekday breakdown', () => {
    const records: Record<string, DayRecord> = {
      '2025-12-20': {
        date: '2025-12-20',
        shift: { start: '07:00', end: '17:00', nextDay: false, rate: 30, uwagi: '' },
        syncStatus: 'synced',
        updatedAt: 1,
      },
      '2026-10-10': {
        date: '2026-10-10', // Saturday
        shift: { start: '08:00', end: '18:00', nextDay: false, rate: 33, uwagi: '' },
        availability: 'DST',
        syncStatus: 'synced',
        updatedAt: 2,
      },
      '2026-11-15': {
        date: '2026-11-15', // Sunday
        shift: { start: '07:00', end: '19:00', nextDay: false, rate: 33, uwagi: '' },
        availability: 'DST',
        syncStatus: 'synced',
        updatedAt: 3,
      },
      '2026-12-14': {
        date: '2026-12-14', // Monday
        shift: { start: '07:00', end: '19:00', nextDay: false, rate: 33, uwagi: '' },
        availability: 'ND',
        syncStatus: 'synced',
        updatedAt: 4,
      },
      '2026-12-15': {
        date: '2026-12-15', // Tuesday
        shift: { start: '07:00', end: '19:00', nextDay: false, rate: 33, uwagi: '' },
        availability: 'DST',
        syncStatus: 'synced',
        updatedAt: 5,
      },
    };

    const res = computeYearAnalytics(records, 2026);
    expect(res.availableYears).toEqual([2025, 2026]);
    expect(res.workedMonthsCount).toBe(3); // Oct, Nov, Dec
    expect(res.totalShifts).toBe(4);
    expect(res.totalMinutes).toBe((10 + 12 + 12 + 12) * 60);
    expect(res.totalEarnings).toBe(330 + 396 + 792); // 1518
    expect(res.totalDst).toBe(3);
    expect(res.avgMonthlyEarnings).toBe(506); // 1518 / 3
    expect(res.effectiveHourlyRate).toBe(33);
    expect(res.bestMonth?.yearMonth).toBe('2026-12');
    expect(res.bestMonth?.earnings).toBe(792);
    expect(res.latestWorkedMonth?.yearMonth).toBe('2026-12');
    // Dec (792) vs Nov (396) => +100%
    expect(res.momDeltaPct).toBe(100);

    // Weekday breakdown: Monday (idx 0) = 12h, Tuesday (idx 1) = 12h, Saturday (idx 5) = 10h, Sunday (idx 6) = 12h
    expect(res.weekdays[0].minutes).toBe(720);
    expect(res.weekdays[1].minutes).toBe(720);
    expect(res.weekdays[5].minutes).toBe(600);
    expect(res.weekdays[6].minutes).toBe(720);
  });
});
