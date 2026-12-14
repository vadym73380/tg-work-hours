export type Availability = 'DST' | 'ND';

export type SyncStatus = 'synced' | 'pending' | 'error' | 'local';

export interface Shift {
  /** Start time in 24-hour HH:MM format */
  start: string;
  /** End time in 24-hour HH:MM format */
  end: string;
  /** True when shift crosses midnight into the next calendar day */
  nextDay: boolean;
  /** Hourly rate in currency units (e.g. 33 zł) */
  rate: number;
  /** Optional note exported to Google Sheets column I (Uwagi) */
  uwagi: string;
}

export interface DayRecord {
  /** ISO date YYYY-MM-DD */
  date: string;
  shift?: Shift;
  availability?: Availability;
  /** True when availability was changed/cleared locally and should be written to col C */
  availabilityDirty?: boolean;
  syncStatus: SyncStatus;
  lastError?: string;
  updatedAt: number;
}

export interface AppSettings {
  defaultRate: number;
  currency: string;
  gasUrl: string;
  gasToken: string;
  sheetName: string;
  autoExport: boolean;
}

export interface GasPingResponse {
  ok: boolean;
  error?: string;
  spreadsheetName?: string;
  sheets?: string[];
  timezone?: string;
}

export interface GasReadRow {
  date: string;
  od: string;
  do: string;
  uwagi: string;
  availability: Availability | '';
  row: number;
}

export interface GasReadResponse {
  ok: boolean;
  error?: string;
  sheetName?: string;
  sheetsRead?: string[];
  rows?: GasReadRow[];
}

export interface GasUpsertEntry {
  date: string;
  od?: string;
  do?: string;
  uwagi?: string;
  availability?: Availability | '';
  clearShift?: boolean;
}

export interface GasUpsertResponse {
  ok: boolean;
  error?: string;
  sheetName?: string;
  updated?: number;
  notFound?: string[];
}
