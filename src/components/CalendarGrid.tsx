import { buildMonthGrid } from '../lib/calendar';
import { formatCompactRange, formatFullDateUk } from '../lib/time';
import type { DayRecord } from '../types';

const WEEKDAY_LABELS = [
  { label: 'Пн', kind: 'work' },
  { label: 'Вт', kind: 'work' },
  { label: 'Ср', kind: 'work' },
  { label: 'Чт', kind: 'work' },
  { label: 'Пт', kind: 'work' },
  { label: 'Сб', kind: 'sat' },
  { label: 'Нд', kind: 'sun' },
] as const;

interface CalendarGridProps {
  year: number;
  monthIndex: number;
  records: Record<string, DayRecord>;
  selectedDate: string | null;
  quickAvailMode: boolean;
  onSelectDay: (isoDate: string) => void;
}

export function CalendarGrid({
  year,
  monthIndex,
  records,
  selectedDate,
  quickAvailMode,
  onSelectDay,
}: CalendarGridProps) {
  const cells = buildMonthGrid(year, monthIndex);
  const weeks = cells.length / 7;

  return (
    <div className="relative z-10 flex-1 mx-2.5 my-0.5 flex flex-col min-h-0 rounded-[28px] liquid-content-surface overflow-hidden">
      {/* Frosted weekday header */}
      <div className="grid grid-cols-7 border-b border-slate-900/[0.08] dark:border-white/10 bg-white/40 dark:bg-white/[0.04] shrink-0">
        {WEEKDAY_LABELS.map((wd) => (
          <div
            key={wd.label}
            className={`py-2 text-center text-[11px] font-bold tracking-wider uppercase ${
              wd.kind === 'sat'
                ? 'text-blue-700 dark:text-sky-300'
                : wd.kind === 'sun'
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {wd.label}
          </div>
        ))}
      </div>

      {/* Month days grid */}
      <div
        className="flex-1 grid grid-cols-7 min-h-0"
        style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}
      >
        {cells.map((cell, idx) => {
          const rec = records[cell.date];
          const isSelected = selectedDate === cell.date;
          const isLastCol = (idx + 1) % 7 === 0;
          const isLastRow = idx >= (weeks - 1) * 7;

          let bgClass =
            'bg-transparent hover:bg-white/55 active:bg-white/75 dark:hover:bg-white/[0.07] dark:active:bg-white/[0.12]';
          if (cell.isSaturday) {
            bgClass =
              'bg-sky-500/[0.06] hover:bg-sky-500/[0.12] active:bg-sky-500/[0.18] dark:bg-sky-400/[0.07] dark:hover:bg-sky-400/[0.13]';
          } else if (cell.isSunday) {
            bgClass =
              'bg-rose-500/[0.06] hover:bg-rose-500/[0.12] active:bg-rose-500/[0.18] dark:bg-rose-400/[0.07] dark:hover:bg-rose-400/[0.13]';
          }

          let dayNumColor = 'text-slate-900 dark:text-slate-50';
          if (!cell.inCurrentMonth) {
            dayNumColor = 'text-slate-400 dark:text-slate-500';
          } else if (cell.isSaturday) {
            dayNumColor = 'text-blue-700 dark:text-sky-300';
          } else if (cell.isSunday) {
            dayNumColor = 'text-rose-700 dark:text-rose-300';
          }

          const { day, monthGenitive } = formatFullDateUk(cell.date);
          const ariaParts = [`${day} ${monthGenitive}`];
          if (rec?.shift) {
            ariaParts.push(`зміна ${rec.shift.start}–${rec.shift.end}`);
          }
          if (rec?.availability) {
            ariaParts.push(rec.availability);
          }

          return (
            <button
              key={cell.date}
              type="button"
              aria-current={cell.isToday ? 'date' : undefined}
              aria-label={ariaParts.join(', ')}
              onClick={() => onSelectDay(cell.date)}
              className={`relative flex flex-col items-stretch justify-start p-1 text-left transition-colors duration-150 overflow-hidden ${
                !isLastCol ? 'border-r border-slate-900/[0.07] dark:border-white/[0.08]' : ''
              } ${
                !isLastRow ? 'border-b border-slate-900/[0.07] dark:border-white/[0.08]' : ''
              } ${bgClass} ${
                isSelected
                  ? 'ring-2 ring-inset ring-blue-600 dark:ring-sky-400 bg-blue-500/[0.12] dark:bg-sky-400/[0.14] z-10'
                  : ''
              } ${quickAvailMode ? 'cursor-pointer' : ''}`}
            >
              {/* Top row: Day number + Availability badge */}
              <div className="flex items-start justify-between gap-0.5 w-full min-w-0">
                <span
                  className={`tabular inline-flex items-center justify-center text-xs font-bold leading-none shrink-0 ${
                    cell.isToday
                      ? 'w-5 h-5 rounded-full bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_2px_10px_rgba(244,63,94,0.5)] ring-1 ring-white/60'
                      : `px-0.5 pt-0.5 ${dayNumColor}`
                  }`}
                >
                  {cell.day}
                </span>

                {rec?.availability && (
                  <span
                    className={`text-[9px] font-bold px-1 py-0.5 rounded-md leading-none tracking-tight whitespace-nowrap shrink-0 ${
                      rec.availability === 'DST'
                        ? 'bg-emerald-500/20 text-emerald-900 dark:bg-emerald-400/25 dark:text-emerald-100 border border-emerald-600/30 dark:border-emerald-400/35'
                        : 'bg-rose-500/20 text-rose-900 dark:bg-rose-400/25 dark:text-rose-100 border border-rose-600/30 dark:border-rose-400/35'
                    }`}
                  >
                    {rec.availability}
                  </span>
                )}
              </div>

              {/* Worked shift pill — primary visual anchor */}
              {rec?.shift && (
                <div
                  className={`mt-1 w-full rounded-lg bg-gradient-to-r from-amber-500/28 to-orange-500/18 dark:from-amber-400/28 dark:to-orange-400/14 border border-amber-600/35 dark:border-amber-400/35 shadow-[inset_2.5px_0_0_rgba(217,119,6,0.95)] px-1 py-0.5 ${
                    !cell.inCurrentMonth ? 'opacity-55' : ''
                  }`}
                >
                  <div className="tabular text-[10px] leading-tight font-extrabold text-slate-950 dark:text-amber-50 whitespace-nowrap overflow-hidden text-ellipsis">
                    {formatCompactRange(rec.shift.start, rec.shift.end, rec.shift.nextDay)}
                  </div>
                </div>
              )}

              {/* Bottom micro-indicators */}
              {(rec?.shift?.uwagi || rec?.syncStatus === 'pending' || rec?.syncStatus === 'error') && (
                <div className="mt-auto pt-0.5 flex items-center justify-end gap-1 w-full">
                  {rec?.shift?.uwagi && (
                    <span
                      title={rec.shift.uwagi}
                      className="w-1.5 h-1.5 rounded-full bg-sky-500 shadow-[0_0_5px_rgba(14,165,233,0.75)]"
                    />
                  )}
                  {rec?.syncStatus === 'pending' && (
                    <span
                      title="Очікує експорту"
                      className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_5px_rgba(245,158,11,0.75)]"
                    />
                  )}
                  {rec?.syncStatus === 'error' && (
                    <span
                      title={rec.lastError || 'Помилка експорту'}
                      className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-[0_0_5px_rgba(244,63,94,0.85)]"
                    />
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
