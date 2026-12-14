import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildUpsertEntry,
  mergeImportedRows,
  readAllHistoryFromSheets,
  upsertEntriesToSheets,
} from '../sheetsClient';
import type { AppSettings, DayRecord } from '../../types';

const baseSettings: AppSettings = {
  defaultRate: 33,
  currency: 'zł',
  gasUrl: 'https://script.google.com/macros/s/demo-id/exec',
  gasToken: 'secret-123',
  sheetName: '2026',
  autoExport: true,
};

describe('sheetsClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends POST requests with text/plain;charset=utf-8 to avoid CORS preflight', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, updated: 1, notFound: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await upsertEntriesToSheets(baseSettings, [
      { date: '2026-12-12', od: '07:00', do: '18:30', uwagi: '' },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(baseSettings.gasUrl);
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('follow');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain;charset=utf-8' });
    expect(JSON.parse(String(init.body))).toMatchObject({
      action: 'upsert',
      token: 'secret-123',
      sheetName: '2026',
    });
  });

  it('omits availability unless dirty/included and sets clearShift on delete', () => {
    const rec: DayRecord = {
      date: '2026-12-12',
      shift: {
        start: '7:00',
        end: '18:30',
        nextDay: false,
        rate: 33,
        uwagi: 'Тест',
      },
      availability: 'ND',
      availabilityDirty: false,
      syncStatus: 'pending',
      updatedAt: 100,
    };

    const shiftOnly = buildUpsertEntry(rec);
    expect(shiftOnly).toEqual({
      date: '2026-12-12',
      od: '07:00',
      do: '18:30',
      uwagi: 'Тест',
    });
    expect(shiftOnly).not.toHaveProperty('availability');

    const cleared = buildUpsertEntry(
      { ...rec, shift: undefined, availabilityDirty: true },
      { clearShift: true }
    );
    expect(cleared).toEqual({
      date: '2026-12-12',
      clearShift: true,
      od: '',
      do: '',
      uwagi: '',
      availability: 'ND',
    });
  });

  it('merges imported rows preserving local custom rate and detecting overnight shifts', () => {
    const existing: Record<string, DayRecord> = {
      '2026-12-05': {
        date: '2026-12-05',
        shift: { start: '07:00', end: '19:30', nextDay: false, rate: 40, uwagi: '' },
        syncStatus: 'synced',
        updatedAt: 1,
      },
    };

    const merged = mergeImportedRows(
      existing,
      [
        {
          date: '2026-12-05',
          od: '07:00',
          do: '19:30',
          uwagi: 'Субота',
          availability: 'ND',
          row: 363,
        },
        {
          date: '2026-12-10',
          od: '22:00',
          do: '06:00',
          uwagi: '',
          availability: 'DST',
          row: 368,
        },
      ],
      33
    );

    expect(merged['2026-12-05']?.shift?.rate).toBe(40);
    expect(merged['2026-12-05']?.shift?.uwagi).toBe('Субота');
    expect(merged['2026-12-05']?.availability).toBe('ND');

    expect(merged['2026-12-10']?.shift?.rate).toBe(33);
    expect(merged['2026-12-10']?.shift?.nextDay).toBe(true);
    expect(merged['2026-12-10']?.availability).toBe('DST');
  });

  it('requests full historical sync across sheets and preserves pending local edits', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        sheetName: '2026',
        sheetsRead: ['2026'],
        rows: [
          {
            date: '2026-10-05',
            od: '07:00',
            do: '19:00',
            uwagi: '',
            availability: 'DST',
            row: 280,
          },
          {
            date: '2026-12-14',
            od: '08:00',
            do: '16:00',
            uwagi: 'Old',
            availability: 'ND',
            row: 372,
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const noSheetSettings = { ...baseSettings, sheetName: '' };
    const res = await readAllHistoryFromSheets(noSheetSettings);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      action: 'read',
      token: 'secret-123',
      allSheets: true,
      onlyPopulated: true,
    });

    const localPending: Record<string, DayRecord> = {
      '2026-12-14': {
        date: '2026-12-14',
        shift: { start: '07:00', end: '19:00', nextDay: false, rate: 35, uwagi: 'New local' },
        availability: 'DST',
        syncStatus: 'pending',
        updatedAt: 999,
      },
    };

    const merged = mergeImportedRows(localPending, res.rows ?? [], 33, {
      preservePendingLocal: true,
    });
    // Historical October row imported cleanly
    expect(merged['2026-10-05']?.shift?.start).toBe('07:00');
    expect(merged['2026-10-05']?.syncStatus).toBe('synced');
    // Pending local edit on Dec 14 preserved
    expect(merged['2026-12-14']?.shift?.start).toBe('07:00');
    expect(merged['2026-12-14']?.shift?.uwagi).toBe('New local');
    expect(merged['2026-12-14']?.syncStatus).toBe('pending');
  });
});
