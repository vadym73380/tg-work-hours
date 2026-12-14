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

function assertConfigured(settings: AppSettings): string {
  const url = settings.gasUrl.trim();
  if (!url) {
    throw new Error('Не вказано URL Google Apps Script у налаштуваннях.');
  }
  return url;
}

async function postGas<T>(url: string, body: Record<string, unknown>): Promise<T> {
  // CRITICAL: Use text/plain;charset=utf-8 to avoid CORS preflight (OPTIONS),
  // which Google Apps Script Web Apps do not support.
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: помилка зв'язку з Google Sheets`);
  }

  const data = (await response.json()) as T & { ok?: boolean; error?: string };
  if (data && data.ok === false) {
    throw new Error(data.error || 'Помилка Google Apps Script');
  }
  return data;
}

export async function pingSheets(settings: AppSettings): Promise<GasPingResponse> {
  const url = assertConfigured(settings);
  return postGas<GasPingResponse>(url, {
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
  return postGas<GasReadResponse>(url, {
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
  return postGas<GasReadResponse>(url, {
    action: 'read',
    token: settings.gasToken.trim(),
    allSheets: !explicitSheet,
    onlyPopulated: true,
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

  return postGas<GasUpsertResponse>(url, {
    action: 'upsert',
    token: settings.gasToken.trim(),
    sheetName: settings.sheetName.trim() || undefined,
    entries,
  });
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
