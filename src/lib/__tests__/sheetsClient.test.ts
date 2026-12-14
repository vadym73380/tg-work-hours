import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildUpsertEntry,
  mergeImportedRows,
  pingSheets,
  readAllHistoryFromSheets,
  readMonthFromSheets,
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

  it('uses GET with credentials: omit for ping and readMonth (WKWebView/Safari safe)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, spreadsheetName: 'ADN - Vadym Sonin', sheets: ['2026'] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await pingSheets(baseSettings);
    await readMonthFromSheets(baseSettings, 2026, 12);

    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [pingUrl, pingInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedPing = new URL(pingUrl);
    expect(pingInit.method).toBe('GET');
    expect(pingInit.credentials).toBe('omit');
    expect(parsedPing.searchParams.get('action')).toBe('ping');
    expect(parsedPing.searchParams.get('token')).toBe('secret-123');
    expect(parsedPing.searchParams.get('sheetName')).toBe('2026');

    const [readUrl, readInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const parsedRead = new URL(readUrl);
    expect(readInit.method).toBe('GET');
    expect(readInit.credentials).toBe('omit');
    expect(parsedRead.searchParams.get('action')).toBe('read');
    expect(parsedRead.searchParams.get('year')).toBe('2026');
    expect(parsedRead.searchParams.get('month')).toBe('12');
  });

  it('rejects /dev test deployment URLs with a clear Ukrainian message', async () => {
    await expect(
      pingSheets({
        ...baseSettings,
        gasUrl: 'https://script.google.com/macros/s/demo-id/dev',
      })
    ).rejects.toThrow('/exec');
  });

  it('sends POST requests with text/plain and credentials: omit for upsert', async () => {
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
    expect(init.credentials).toBe('omit');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain' });
    expect(JSON.parse(String(init.body))).toMatchObject({
      action: 'upsert',
      token: 'secret-123',
      sheetName: '2026',
    });
  });

  it('falls back to GET upsert with payload when POST fails with WKWebView Load failed', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Load failed'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, sheetName: '2026', updated: 1, notFound: [] }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const res = await upsertEntriesToSheets(baseSettings, [
      { date: '2026-12-12', od: '07:00', do: '18:30', uwagi: 'OK' },
    ]);

    expect(res).toMatchObject({ ok: true, updated: 1, notFound: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [fallbackUrl, fallbackInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const parsed = new URL(fallbackUrl);
    expect(fallbackInit.method).toBe('GET');
    expect(fallbackInit.credentials).toBe('omit');
    expect(parsed.searchParams.get('action')).toBe('upsert');
    expect(parsed.searchParams.get('token')).toBe('secret-123');
    expect(JSON.parse(parsed.searchParams.get('payload') || '{}')).toEqual({
      entries: [{ date: '2026-12-12', od: '07:00', do: '18:30', uwagi: 'OK' }],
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

  it('requests full historical sync via GET across sheets and preserves pending local edits', async () => {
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
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('omit');
    expect(parsed.searchParams.get('action')).toBe('read');
    expect(parsed.searchParams.get('token')).toBe('secret-123');
    expect(parsed.searchParams.get('allSheets')).toBe('true');
    expect(parsed.searchParams.get('onlyPopulated')).toBe('true');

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
    expect(merged['2026-10-05']?.shift?.start).toBe('07:00');
    expect(merged['2026-10-05']?.syncStatus).toBe('synced');
    expect(merged['2026-12-14']?.shift?.start).toBe('07:00');
    expect(merged['2026-12-14']?.shift?.uwagi).toBe('New local');
    expect(merged['2026-12-14']?.syncStatus).toBe('pending');
  });
});
