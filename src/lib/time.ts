const MONTHS_NOMINATIVE_UK = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
] as const;

const MONTHS_GENITIVE_UK = [
  'Січня',
  'Лютого',
  'Березня',
  'Квітня',
  'Травня',
  'Червня',
  'Липня',
  'Серпня',
  'Вересня',
  'Жовтня',
  'Листопада',
  'Грудня',
] as const;

/** Indexed by JS Date.getDay(): 0 = Sunday .. 6 = Saturday */
const WEEKDAYS_SHORT_UK = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] as const;

/**
 * Parses a "HH:MM" 24-hour string into total minutes from midnight.
 * Throws if format or range is invalid.
 */
export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Invalid time format: "${hhmm}"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Time out of range: "${hhmm}"`);
  }
  return hours * 60 + minutes;
}

/**
 * Normalizes "7:00" -> "07:00". Returns original trimmed string if invalid.
 */
export function normalizeHHMM(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm.trim();
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return hhmm.trim();
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Calculates shift duration in minutes.
 * If nextDay is true, adds 24h when end <= start (or always crosses midnight).
 * If nextDay is false and end <= start, returns 0.
 */
export function calculateShiftMinutes(start: string, end: string, nextDay: boolean): number {
  let startMin: number;
  let endMin: number;
  try {
    startMin = parseTimeToMinutes(start);
    endMin = parseTimeToMinutes(end);
  } catch {
    return 0;
  }

  if (nextDay) {
    return endMin <= startMin ? endMin + 24 * 60 - startMin : endMin + 24 * 60 - startMin;
  }

  if (endMin <= startMin) {
    return 0;
  }
  return endMin - startMin;
}

/**
 * Calculates earnings rounded to 2 decimal places.
 */
export function calculateEarnings(minutes: number, rate: number): number {
  if (minutes <= 0 || rate <= 0 || !Number.isFinite(rate)) return 0;
  return Math.round((minutes / 60) * rate * 100) / 100;
}

/**
 * Formats duration in Ukrainian: e.g. "54 год", "11 год 30 хв", "0 год".
 */
export function formatDurationUk(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (mins === 0) {
    return `${hours} год`;
  }
  if (hours === 0) {
    return `${mins} хв`;
  }
  return `${hours} год ${mins} хв`;
}

function formatCompactPart(hhmm: string): string {
  const norm = normalizeHHMM(hhmm);
  const match = /^(\d{2}):(\d{2})$/.exec(norm);
  if (!match) return hhmm;
  const h = String(Number(match[1]));
  const m = match[2];
  return m === '00' ? h : `${h}:${m}`;
}

/**
 * Formats a compact shift label for calendar cells:
 * 07:00–18:30 -> "7–18:30"
 * 12:00–19:30 -> "12–19:30"
 * 07:00–19:00 -> "7–19"
 * 22:00–06:00 (nextDay) -> "22–6⁺¹"
 */
export function formatCompactRange(start: string, end: string, nextDay = false): string {
  const s = formatCompactPart(start);
  const e = formatCompactPart(end);
  return `${s}–${e}${nextDay ? '⁺¹' : ''}`;
}

/**
 * Formats money cleanly: e.g. 1782 -> "1 782 zł", 379.5 -> "379.5 zł".
 */
export function formatMoney(amount: number, currency = 'zł'): string {
  const rounded = Math.round(amount * 100) / 100;
  const [intPart, decPart] = String(rounded).split('.');
  const withSpaces = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const numStr = decPart ? `${withSpaces}.${decPart}` : withSpaces;
  return `${numStr} ${currency}`;
}

export function formatMonthTitleUk(year: number, monthIndex: number): string {
  const name = MONTHS_NOMINATIVE_UK[monthIndex] ?? '';
  return `${name} ${year}`;
}

export function formatShiftsCountUk(count: number): string {
  const safe = Math.abs(Math.trunc(count));
  const mod10 = safe % 10;
  const mod100 = safe % 100;
  if (mod10 === 1 && mod100 !== 11) return `${safe} зміна`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${safe} зміни`;
  return `${safe} змін`;
}

export function formatFullDateUk(isoDate: string): {
  day: number;
  monthGenitive: string;
  weekdayShort: string;
  year: number;
} {
  const [yStr, mStr, dStr] = isoDate.split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const day = Number(dStr);
  const dt = new Date(year, monthIndex, day);
  return {
    day,
    monthGenitive: MONTHS_GENITIVE_UK[monthIndex] ?? '',
    weekdayShort: WEEKDAYS_SHORT_UK[dt.getDay()] ?? '',
    year,
  };
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function toYearMonth(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}
