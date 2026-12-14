import { getTodayIso, toIsoDate } from './time';

export interface CalendarCell {
  date: string;
  day: number;
  inCurrentMonth: boolean;
  isSaturday: boolean;
  isSunday: boolean;
  isToday: boolean;
}

/**
 * Builds a Monday-to-Sunday calendar grid for the given year & 0-based monthIndex.
 * Always contains whole weeks (35 or 42 cells).
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  todayIso: string = getTodayIso()
): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert JS getDay() (0=Sun..6=Sat) to Monday-based index (0=Mon..6=Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalUsed = startOffset + daysInMonth;
  const totalCells = Math.ceil(totalUsed / 7) * 7;

  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    const cellYear = dt.getFullYear();
    const cellMonth = dt.getMonth();
    const cellDay = dt.getDate();
    const date = toIsoDate(cellYear, cellMonth, cellDay);
    const jsDay = dt.getDay();

    cells.push({
      date,
      day: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === monthIndex,
      isSaturday: jsDay === 6,
      isSunday: jsDay === 0,
      isToday: date === todayIso,
    });
  }

  return cells;
}
