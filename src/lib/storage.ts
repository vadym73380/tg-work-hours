import type { AppSettings, Availability, DayRecord, SyncStatus } from '../types';
import { cloudGetItem, cloudGetKeys, cloudSetItem } from './telegram';

const SETTINGS_KEY = 'wh_settings_v1';
const MONTH_KEY_PREFIX = 'wh_m_';

interface CompactShift {
  s: string;
  e: string;
  n?: 1;
  r: number;
  u?: string;
}

interface CompactDay {
  s?: CompactShift;
  a?: Availability;
  d?: 1;
  y?: SyncStatus;
  t?: number;
}

function getEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return env?.[key] ?? '';
  } catch {
    return '';
  }
}

export function getDefaultSettings(): AppSettings {
  const rawRate = Number(getEnv('VITE_DEFAULT_RATE'));
  return {
    defaultRate: Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 33,
    currency: 'zł',
    gasUrl: getEnv('VITE_GAS_URL').trim(),
    gasToken: getEnv('VITE_GAS_TOKEN').trim(),
    sheetName: getEnv('VITE_SHEET_NAME').trim(),
    autoExport: true,
  };
}

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  const ls = getLocalStorage();
  if (!ls) return defaults;

  try {
    const raw = ls.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      defaultRate:
        typeof parsed.defaultRate === 'number' && parsed.defaultRate > 0
          ? parsed.defaultRate
          : defaults.defaultRate,
      currency: typeof parsed.currency === 'string' && parsed.currency ? parsed.currency : defaults.currency,
      gasUrl: typeof parsed.gasUrl === 'string' ? parsed.gasUrl : defaults.gasUrl,
      gasToken: typeof parsed.gasToken === 'string' ? parsed.gasToken : defaults.gasToken,
      sheetName: typeof parsed.sheetName === 'string' ? parsed.sheetName : defaults.sheetName,
      autoExport: typeof parsed.autoExport === 'boolean' ? parsed.autoExport : defaults.autoExport,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  const json = JSON.stringify(settings);
  const ls = getLocalStorage();
  if (ls) {
    try {
      ls.setItem(SETTINGS_KEY, json);
    } catch {
      // Ignore quota error
    }
  }
  void cloudSetItem(SETTINGS_KEY, json);
}

/**
 * Serializes a single month's records (keys YYYY-MM-DD) into a compact JSON string.
 * Designed to fit well under Telegram CloudStorage's 4096-byte value limit.
 */
export function serializeMonthBucket(records: Record<string, DayRecord>): string {
  const compact: Record<string, CompactDay> = {};

  for (const [date, rec] of Object.entries(records)) {
    const hasPendingOrError = rec.syncStatus === 'pending' || rec.syncStatus === 'error';
    if (!rec.shift && !rec.availability && !rec.availabilityDirty && !hasPendingOrError) {
      continue;
    }

    const dayKey = date.slice(8, 10);
    const entry: CompactDay = {};

    if (rec.shift) {
      entry.s = {
        s: rec.shift.start,
        e: rec.shift.end,
        r: rec.shift.rate,
      };
      if (rec.shift.nextDay) entry.s.n = 1;
      if (rec.shift.uwagi) entry.s.u = rec.shift.uwagi;
    }

    if (rec.availability) entry.a = rec.availability;
    if (rec.availabilityDirty) entry.d = 1;
    if (rec.syncStatus && rec.syncStatus !== 'local') entry.y = rec.syncStatus;
    if (rec.updatedAt) entry.t = rec.updatedAt;

    compact[dayKey] = entry;
  }

  return JSON.stringify(compact);
}

export function deserializeMonthBucket(yearMonth: string, json: string): Record<string, DayRecord> {
  const result: Record<string, DayRecord> = {};
  if (!json) return result;

  try {
    const parsed = JSON.parse(json) as Record<string, CompactDay>;
    for (const [dayKey, item] of Object.entries(parsed)) {
      const date = dayKey.length === 2 ? `${yearMonth}-${dayKey}` : dayKey;
      const rec: DayRecord = {
        date,
        syncStatus: item.y ?? 'local',
        updatedAt: item.t ?? 0,
      };
      if (item.s) {
        rec.shift = {
          start: item.s.s,
          end: item.s.e,
          nextDay: item.s.n === 1,
          rate: item.s.r,
          uwagi: item.s.u ?? '',
        };
      }
      if (item.a === 'DST' || item.a === 'ND') {
        rec.availability = item.a;
      }
      if (item.d === 1) {
        rec.availabilityDirty = true;
      }
      result[date] = rec;
    }
  } catch {
    return {};
  }

  return result;
}

export function loadAllLocalRecords(): Record<string, DayRecord> {
  const ls = getLocalStorage();
  if (!ls) return {};

  const merged: Record<string, DayRecord> = {};
  for (let i = 0; i < ls.length; i++) {
    const key = ls.key(i);
    if (!key || !key.startsWith(MONTH_KEY_PREFIX)) continue;
    const yearMonth = key.slice(MONTH_KEY_PREFIX.length);
    const raw = ls.getItem(key);
    if (!raw) continue;
    Object.assign(merged, deserializeMonthBucket(yearMonth, raw));
  }
  return merged;
}

export function saveMonthRecords(yearMonth: string, allRecords: Record<string, DayRecord>): void {
  const monthRecords: Record<string, DayRecord> = {};
  const prefix = `${yearMonth}-`;
  for (const [date, rec] of Object.entries(allRecords)) {
    if (date.startsWith(prefix)) {
      monthRecords[date] = rec;
    }
  }

  const serialized = serializeMonthBucket(monthRecords);
  const key = `${MONTH_KEY_PREFIX}${yearMonth}`;

  const ls = getLocalStorage();
  if (ls) {
    try {
      ls.setItem(key, serialized);
    } catch {
      // Ignore quota error
    }
  }

  void cloudSetItem(key, serialized);
}

/**
 * Persists all affected month buckets (or explicitly targeted months)
 * to both localStorage and Telegram CloudStorage.
 */
export function saveRecordsByMonths(
  allRecords: Record<string, DayRecord>,
  targetYearMonths?: Iterable<string>
): string[] {
  const months = new Set<string>(targetYearMonths ?? []);
  if (!targetYearMonths) {
    for (const date of Object.keys(allRecords)) {
      if (date.length >= 7) {
        months.add(date.slice(0, 7));
      }
    }
  }

  const sorted = Array.from(months).sort();
  for (const ym of sorted) {
    saveMonthRecords(ym, allRecords);
  }
  return sorted;
}

/**
 * Hydrates records & settings from Telegram.WebApp.CloudStorage,
 * keeping whichever record per date has a newer `updatedAt` timestamp.
 */
export async function hydrateFromTelegramCloud(
  currentRecords: Record<string, DayRecord>
): Promise<{ records: Record<string, DayRecord>; settings: AppSettings | null }> {
  const keys = await cloudGetKeys();
  if (keys.length === 0) {
    return { records: currentRecords, settings: null };
  }

  let cloudSettings: AppSettings | null = null;
  if (keys.includes(SETTINGS_KEY)) {
    const rawSettings = await cloudGetItem(SETTINGS_KEY);
    if (rawSettings) {
      try {
        const parsed = JSON.parse(rawSettings) as Partial<AppSettings>;
        const base = getDefaultSettings();
        cloudSettings = {
          defaultRate: parsed.defaultRate && parsed.defaultRate > 0 ? parsed.defaultRate : base.defaultRate,
          currency: parsed.currency || base.currency,
          gasUrl: parsed.gasUrl ?? base.gasUrl,
          gasToken: parsed.gasToken ?? base.gasToken,
          sheetName: parsed.sheetName ?? base.sheetName,
          autoExport: parsed.autoExport ?? base.autoExport,
        };
      } catch {
        cloudSettings = null;
      }
    }
  }

  const nextRecords: Record<string, DayRecord> = { ...currentRecords };
  const monthKeys = keys.filter((k) => k.startsWith(MONTH_KEY_PREFIX));

  await Promise.all(
    monthKeys.map(async (key) => {
      const yearMonth = key.slice(MONTH_KEY_PREFIX.length);
      const raw = await cloudGetItem(key);
      if (!raw) return;
      const cloudMonth = deserializeMonthBucket(yearMonth, raw);
      for (const [date, cloudRec] of Object.entries(cloudMonth)) {
        const localRec = nextRecords[date];
        if (!localRec || cloudRec.updatedAt > localRec.updatedAt) {
          nextRecords[date] = cloudRec;
        }
      }
      // Mirror merged month back to localStorage
      const ls = getLocalStorage();
      if (ls) {
        try {
          ls.setItem(key, serializeMonthBucket(
            Object.fromEntries(
              Object.entries(nextRecords).filter(([d]) => d.startsWith(`${yearMonth}-`))
            )
          ));
        } catch {
          // Ignore
        }
      }
    })
  );

  return { records: nextRecords, settings: cloudSettings };
}
