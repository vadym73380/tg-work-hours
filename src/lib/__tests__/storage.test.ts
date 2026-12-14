import { describe, expect, it } from 'vitest';
import { deserializeMonthBucket, serializeMonthBucket } from '../storage';
import type { DayRecord } from '../../types';

describe('storage compact serialization', () => {
  it('round-trips a full 31-day month with shifts, notes, and DST/ND under 4096 bytes', () => {
    const monthRecords: Record<string, DayRecord> = {};

    for (let day = 1; day <= 31; day++) {
      const dd = String(day).padStart(2, '0');
      const date = `2026-12-${dd}`;
      monthRecords[date] = {
        date,
        shift: {
          start: '07:00',
          end: day % 5 === 0 ? '05:30' : '19:00',
          nextDay: day % 5 === 0,
          rate: 33,
          uwagi: day % 3 === 0 ? 'Зміна ок' : '',
        },
        availability: day % 2 === 0 ? 'DST' : 'ND',
        syncStatus: 'synced',
        updatedAt: 1797283262000 + day,
      };
    }

    const serialized = serializeMonthBucket(monthRecords);
    const byteLength = new TextEncoder().encode(serialized).length;

    expect(byteLength).toBeLessThan(4096);

    const restored = deserializeMonthBucket('2026-12', serialized);
    expect(Object.keys(restored)).toHaveLength(31);
    expect(restored['2026-12-05']).toEqual({
      date: '2026-12-05',
      shift: {
        start: '07:00',
        end: '05:30',
        nextDay: true,
        rate: 33,
        uwagi: '',
      },
      availability: 'ND',
      syncStatus: 'synced',
      updatedAt: 1797283262005,
    });
    expect(restored['2026-12-06']?.shift?.uwagi).toBe('Зміна ок');
    expect(restored['2026-12-06']?.availability).toBe('DST');
  });
});
