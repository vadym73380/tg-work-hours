import type { DayRecord } from '../types';
import { calculateEarnings, calculateShiftMinutes, formatMonthTitleUk, toYearMonth } from './time';

const MONTHS_SHORT_UK = [
  'Січ',
  'Лют',
  'Бер',
  'Кві',
  'Тра',
  'Чер',
  'Лип',
  'Сер',
  'Вер',
  'Жов',
  'Лис',
  'Гру',
] as const;

const WEEKDAYS_MON_FIRST_UK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] as const;

export interface MonthSummary {
  year: number;
  monthIndex: number;
  yearMonth: string;
  labelShort: string;
  labelFull: string;
  minutes: number;
  earnings: number;
  shiftCount: number;
  dstCount: number;
  ndCount: number;
}

export interface WeekdaySummary {
  weekdayIndex: number;
  label: string;
  minutes: number;
  earnings: number;
  shiftCount: number;
}

export interface YearAnalytics {
  year: number;
  months: MonthSummary[];
  workedMonthsCount: number;
  totalMinutes: number;
  totalEarnings: number;
  totalShifts: number;
  totalDst: number;
  avgMonthlyEarnings: number;
  avgMonthlyMinutes: number;
  avgShiftMinutes: number;
  avgShiftEarnings: number;
  effectiveHourlyRate: number;
  bestMonth: MonthSummary | null;
  latestWorkedMonth: MonthSummary | null;
  momDeltaPct: number | null;
  weekdays: WeekdaySummary[];
  availableYears: number[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes full-year earnings, worked hours, MoM dynamics, and weekday breakdown
 * from stored DayRecords without mutating input state.
 */
export function computeYearAnalytics(
  records: Record<string, DayRecord>,
  year: number
): YearAnalytics {
  const months: MonthSummary[] = Array.from({ length: 12 }, (_, monthIndex) => ({
    year,
    monthIndex,
    yearMonth: toYearMonth(year, monthIndex),
    labelShort: MONTHS_SHORT_UK[monthIndex],
    labelFull: formatMonthTitleUk(year, monthIndex),
    minutes: 0,
    earnings: 0,
    shiftCount: 0,
    dstCount: 0,
    ndCount: 0,
  }));

  const weekdays: WeekdaySummary[] = WEEKDAYS_MON_FIRST_UK.map((label, weekdayIndex) => ({
    weekdayIndex,
    label,
    minutes: 0,
    earnings: 0,
    shiftCount: 0,
  }));

  const yearsSet = new Set<number>([year]);

  for (const [date, rec] of Object.entries(records)) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) continue;

    const recYear = Number(match[1]);
    const recMonthIdx = Number(match[2]) - 1;
    const recDay = Number(match[3]);
    if (recMonthIdx < 0 || recMonthIdx > 11) continue;

    if (rec.shift || rec.availability) {
      yearsSet.add(recYear);
    }

    if (recYear !== year) continue;

    const m = months[recMonthIdx];
    if (rec.availability === 'DST') m.dstCount++;
    if (rec.availability === 'ND') m.ndCount++;

    if (rec.shift) {
      const mins = calculateShiftMinutes(rec.shift.start, rec.shift.end, rec.shift.nextDay);
      const earn = calculateEarnings(mins, rec.shift.rate);

      m.minutes += mins;
      m.earnings = round2(m.earnings + earn);
      m.shiftCount++;

      const dt = new Date(recYear, recMonthIdx, recDay);
      const monIdx = (dt.getDay() + 6) % 7;
      const wd = weekdays[monIdx];
      wd.minutes += mins;
      wd.earnings = round2(wd.earnings + earn);
      wd.shiftCount++;
    }
  }

  let totalMinutes = 0;
  let totalEarnings = 0;
  let totalShifts = 0;
  let totalDst = 0;
  let bestMonth: MonthSummary | null = null;
  let latestWorkedMonth: MonthSummary | null = null;

  const workedMonths: MonthSummary[] = [];

  for (const m of months) {
    totalMinutes += m.minutes;
    totalEarnings = round2(totalEarnings + m.earnings);
    totalShifts += m.shiftCount;
    totalDst += m.dstCount;

    if (m.shiftCount > 0) {
      workedMonths.push(m);
      latestWorkedMonth = m;
      if (!bestMonth || m.earnings > bestMonth.earnings) {
        bestMonth = m;
      }
    }
  }

  const workedMonthsCount = workedMonths.length;
  const avgMonthlyEarnings = workedMonthsCount > 0 ? round2(totalEarnings / workedMonthsCount) : 0;
  const avgMonthlyMinutes = workedMonthsCount > 0 ? Math.round(totalMinutes / workedMonthsCount) : 0;
  const avgShiftMinutes = totalShifts > 0 ? Math.round(totalMinutes / totalShifts) : 0;
  const avgShiftEarnings = totalShifts > 0 ? round2(totalEarnings / totalShifts) : 0;
  const effectiveHourlyRate = totalMinutes > 0 ? round2(totalEarnings / (totalMinutes / 60)) : 0;

  let momDeltaPct: number | null = null;
  if (workedMonths.length >= 2) {
    const curr = workedMonths[workedMonths.length - 1];
    const prev = workedMonths[workedMonths.length - 2];
    if (prev.earnings > 0) {
      momDeltaPct = Math.round(((curr.earnings - prev.earnings) / prev.earnings) * 100);
    }
  }

  const availableYears = Array.from(yearsSet).sort((a, b) => a - b);

  return {
    year,
    months,
    workedMonthsCount,
    totalMinutes,
    totalEarnings,
    totalShifts,
    totalDst,
    avgMonthlyEarnings,
    avgMonthlyMinutes,
    avgShiftMinutes,
    avgShiftEarnings,
    effectiveHourlyRate,
    bestMonth,
    latestWorkedMonth,
    momDeltaPct,
    weekdays,
    availableYears,
  };
}
