import type {
  AppSettings,
  DayRecord,
  GasPingResponse,
  GasReadResponse,
  GasReadRow,
  GasUpsertEntry,
  GasUpsertResponse,
} from '../types';
import { normalizeHHMM, parseTimeToMinutes } from './time';

const NETWORK_ERROR_HELP =
  'Не вдалося зʼєднатися з Google Apps Script (Load failed). Перевір у розгортанні скрипта: 1) «Хто має доступ» = «Усі» (Anyone); 2) URL закінчується на /exec; 3) після змін створено «Нову версію».';

const GET_UPSERT_CHUNK_SIZE = 15;

function assertConfigured(settings: AppSettings): string {
  const url = settings.gasUrl.trim();
  if (!url) {
    throw new Error('Не вказано URL Google Apps Script у налаштуваннях.');
  }
  if (/\/dev(?:\?.*)?$/i.test(url)) {
    throw new Error(
      'URL закінчується на /dev (тестовий режим). Скопіюй робочий URL, який закінчується на /exec, із «Розгорнути → Керування розгортаннями».'
    );
  }
  return url;
}

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  );
}

function formatGasError(err: unknown): Error {
  if (isNetworkFailure(err)) {
    return new Error(NETWORK_ERROR_HELP);
  }
  return err instanceof Error ? err : new Error(String(err));
}

async function parseGasJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: помилка зв'язку з Google Sheets`);
  }

  let data: (T & { ok?: boolean; error?: string }) | null = null;
  try {
    data = (await response.json()) as T & { ok?: boolean; error?: string };
  } catch {
    throw new Error(
      'Google Apps Script повернув не JSON (перевір, чи доступ виставлено як «Усі» / Anyone і чи URL закінчується на /exec).'
    );
  }

  if (data && data.ok === false) {
    throw new Error(data.error || 'Помилка Google Apps Script');
  }
  return data;
}

async function getGas<T>(
  url: string,
  params: Record<string, string | number | boolean | undefined>
): Promise<T> {
  const target = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      target.searchParams.set(key, String(value));
    }
  }

  try {
    const response = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
    });
    return await parseGasJson<T>(response);
  } catch (err) {
    throw formatGasError(err);
  }
}

async function postGas<T>(url: string, body: Record<string, unknown>): Promise<T> {
  // Use text/plain to avoid CORS preflight (OPTIONS),
  // and credentials: 'omit' so Safari/WKWebView Google cookie redirects don't fail CORS.
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    credentials: 'omit',
    headers: {
      'Content-Type': 'text/plain',
    },
    body: JSON.stringify(body),
  });

  return parseGasJson<T>(response);
}

export async function pingSheets(settings: AppSettings): Promise<GasPingResponse> {
  const url = assertConfigured(settings);
  return getGas<GasPingResponse>(url, {
    action: 'ping',
    token: settings.gasToken.trim(),
    sheetName: settings.sheetName.trim() || undefined,
  });
}

export async function readMonthFromSheets(
  settings: AppSettings,
  year: number,
  month1Based: number
): Promise<GasReadResponse> {
  const url = assertConfigured(settings);
  return getGas<GasReadResponse>(url, {
    action: 'read',
    token: settings.gasToken.trim(),
    year,
    month: month1Based,
    sheetName: settings.sheetName.trim() || undefined,
  });
}

export async function readAllHistoryFromSheets(
  settings: AppSettings
): Promise<GasReadResponse> {
  const url = assertConfigured(settings);
  const explicitSheet = settings.sheetName.trim();
  return getGas<GasReadResponse>(url, {
    action: 'read',
    token: settings.gasToken.trim(),
    allSheets: !explicitSheet ? 'true' : undefined,
    onlyPopulated: 'true',
    sheetName: explicitSheet || undefined,
  });
}

export async function upsertEntriesToSheets(
  settings: AppSettings,
  entries: GasUpsertEntry[]
): Promise<GasUpsertResponse> {
  const url = assertConfigured(settings);
  if (entries.length === 0) {
    return { ok: true, updated: 0, notFound: [] };
  }

  const token = settings.gasToken.trim();
  const sheetName = settings.sheetName.trim() || undefined;

  try {
    return await postGas<GasUpsertResponse>(url, {
      action: 'upsert',
      token,
      sheetName,
      entries,
    });
  } catch (err) {
    if (!isNetworkFailure(err)) {
      throw err;
    }

    // Fallback for Telegram WKWebView / Safari when POST 302 redirect triggers Load failed
    let totalUpdated = 0;
    const allNotFound: string[] = [];
    let lastSheetName: string | undefined;

    for (let i = 0; i < entries.length; i += GET_UPSERT_CHUNK_SIZE) {
      const chunk = entries.slice(i, i + GET_UPSERT_CHUNK_SIZE);
      const res = await getGas<GasUpsertResponse>(url, {
        action: 'upsert',
        token,
        sheetName,
        payload: JSON.stringify({ entries: chunk }),
      });
      totalUpdated += res.updated ?? 0;
      if (res.notFound?.length) {
        allNotFound.push(...res.notFound);
      }
      if (res.sheetName) {
        lastSheetName = res.sheetName;
      }
    }

    return {
      ok: true,
      sheetName: lastSheetName,
      updated: totalUpdated,
      notFound: allNotFound,
    };
  }
}

export interface BuildUpsertOptions {
  includeAvailability?: boolean;
  clearShift?: boolean;
}

/**
 * Converts a local DayRecord into a minimal Google Apps Script upsert payload.
 * Leaves `availability` undefined unless explicitly dirty or requested,
 * so unrelated edits never overwrite column C (DST / ND).
 */
export function buildUpsertEntry(
  record: DayRecord,
  options: BuildUpsertOptions = {}
): GasUpsertEntry {
  const entry: GasUpsertEntry = {
    date: record.date,
  };

  if (options.clearShift) {
    entry.clearShift = true;
    entry.od = '';
    entry.do = '';
    entry.uwagi = '';
  } else if (record.shift) {
    entry.od = normalizeHHMM(record.shift.start);
    entry.do = normalizeHHMM(record.shift.end);
    entry.uwagi = record.shift.uwagi ?? '';
  }

  if (options.includeAvailability || record.availabilityDirty) {
    entry.availability = record.availability ?? '';
  }

  return entry;
}

function detectNextDay(od: string, doTime: string): boolean {
  try {
    const startMin = parseTimeToMinutes(od);
    const endMin = parseTimeToMinutes(doTime);
    return endMin < startMin;
  } catch {
    return false;
  }
}

export interface MergeImportedOptions {
  preservePendingLocal?: boolean;
}

/**
 * Merges rows imported from Google Sheets into local DayRecords.
 * Preserves existing per-day rate when a shift already exists locally.
 * When `preservePendingLocal` is true, keeps unsynced local `pending` edits intact.
 */
export function mergeImportedRows(
  existingRecords: Record<string, DayRecord>,
  rows: GasReadRow[],
  defaultRate: number,
  options: MergeImportedOptions = {}
): Record<string, DayRecord> {
  const next: Record<string, DayRecord> = { ...existingRecords };
  const now = Date.now();

  for (const row of rows) {
    const existing = next[row.date];
    if (options.preservePendingLocal && existing?.syncStatus === 'pending') {
      continue;
    }

    const od = row.od ? normalizeHHMM(row.od) : '';
    const doTime = row.do ? normalizeHHMM(row.do) : '';
    const uwagi = row.uwagi ?? '';
    const availability = row.availability === 'DST' || row.availability === 'ND' ? row.availability : undefined;

    const hasShiftInSheet = Boolean(od && doTime);

    if (!hasShiftInSheet && !availability && !uwagi && !existing) {
      continue;
    }

    const rate = existing?.shift?.rate ?? defaultRate;

    const updatedRecord: DayRecord = {
      date: row.date,
      syncStatus: 'synced',
      availabilityDirty: false,
      updatedAt: now,
    };

    if (hasShiftInSheet) {
      updatedRecord.shift = {
        start: od,
        end: doTime,
        nextDay: detectNextDay(od, doTime),
        rate,
        uwagi,
      };
    }

    if (availability) {
      updatedRecord.availability = availability;
    }

    next[row.date] = updatedRecord;
  }

  return next;
}
