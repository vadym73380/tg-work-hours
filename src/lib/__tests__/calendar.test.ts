import { describe, expect, it } from 'vitest';
import { buildMonthGrid } from '../calendar';

describe('calendar grid', () => {
  it('builds December 2026 from Monday 2026-11-30 to Sunday 2027-01-03 (35 cells)', () => {
    const cells = buildMonthGrid(2026, 11, '2026-12-14');

    expect(cells).toHaveLength(35);
    expect(cells[0]).toMatchObject({
      date: '2026-11-30',
      day: 30,
      inCurrentMonth: false,
      isSaturday: false,
      isSunday: false,
    });
    expect(cells[cells.length - 1]).toMatchObject({
      date: '2027-01-03',
      day: 3,
      inCurrentMonth: false,
      isSaturday: false,
      isSunday: true,
    });

    const todayCell = cells.find((c) => c.date === '2026-12-14');
    expect(todayCell).toMatchObject({
      day: 14,
      inCurrentMonth: true,
      isToday: true,
      isSaturday: false,
      isSunday: false,
    });

    const dec12 = cells.find((c) => c.date === '2026-12-12');
    expect(dec12).toMatchObject({
      day: 12,
      inCurrentMonth: true,
      isSaturday: true,
      isSunday: false,
    });
  });
});
