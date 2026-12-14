import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Clock,
  Coins,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { computeYearAnalytics, type MonthSummary } from '../lib/analytics';
import { formatDurationUk, formatMoney, formatShiftsCountUk } from '../lib/time';
import type { DayRecord } from '../types';

type ChartMetric = 'earnings' | 'hours';

interface AnalyticsViewProps {
  year: number;
  records: Record<string, DayRecord>;
  currency: string;
  isConfigured: boolean;
  isSyncingHistory: boolean;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onSyncAllHistory: () => void;
  onOpenSettings: () => void;
  onGoToCalendar: () => void;
}

export function AnalyticsView({
  year,
  records,
  currency,
  isConfigured,
  isSyncingHistory,
  onSelectMonth,
  onSyncAllHistory,
  onOpenSettings,
  onGoToCalendar,
}: AnalyticsViewProps) {
  const [metric, setMetric] = useState<ChartMetric>('earnings');
  const analytics = useMemo(() => computeYearAnalytics(records, year), [records, year]);

  const defaultMonthIdx =
    analytics.latestWorkedMonth?.monthIndex ??
    analytics.bestMonth?.monthIndex ??
    new Date().getMonth();

  const [focusedMonthIdx, setFocusedMonthIdx] = useState<number>(defaultMonthIdx);

  useEffect(() => {
    setFocusedMonthIdx(defaultMonthIdx);
  }, [year, defaultMonthIdx]);

  const activeMonth: MonthSummary =
    analytics.months[focusedMonthIdx] ?? analytics.months[0];

  const maxBarValue = useMemo(() => {
    const vals = analytics.months.map((m) =>
      metric === 'earnings' ? m.earnings : m.minutes / 60
    );
    return Math.max(...vals, 1);
  }, [analytics.months, metric]);

  const avgBarValue =
    metric === 'earnings'
      ? analytics.avgMonthlyEarnings
      : analytics.avgMonthlyMinutes / 60;

  const avgLineBottomPct =
    analytics.workedMonthsCount > 0
      ? Math.min(96, Math.max(4, (avgBarValue / maxBarValue) * 100))
      : 0;

  const workedMonthsDesc = useMemo(
    () =>
      analytics.months
        .filter((m) => m.shiftCount > 0 || m.dstCount > 0)
        .slice()
        .reverse(),
    [analytics.months]
  );

  const maxWeekdayMinutes = useMemo(
    () => Math.max(...analytics.weekdays.map((w) => w.minutes), 1),
    [analytics.weekdays]
  );

  const topWeekdayIdx = useMemo(() => {
    let topIdx = -1;
    let topVal = 0;
    for (const wd of analytics.weekdays) {
      if (wd.earnings > topVal) {
        topVal = wd.earnings;
        topIdx = wd.weekdayIndex;
      }
    }
    return topIdx;
  }, [analytics.weekdays]);

  const activeMonthVal =
    metric === 'earnings'
      ? formatMoney(activeMonth.earnings, currency)
      : formatDurationUk(activeMonth.minutes);

  return (
    <main className="liquid-scroll relative z-10 flex-1 overflow-y-auto px-2.5 pt-0.5 pb-4 safe-bottom space-y-3">
      {/* Unconfigured callout */}
      {!isConfigured && (
        <section className="liquid-glass rounded-[26px] p-4 flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Повна історія з Google Таблиці
            </h2>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
              Підключи Google-таблицю, щоб автоматично завантажити всі попередні місяці та бачити повну аналітику за рік.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="liquid-btn-blue min-h-11 px-4 rounded-2xl text-xs font-bold self-start"
          >
            Підключити Google Sheets
          </button>
        </section>
      )}

      {/* 2x2 Hero KPI Grid */}
      <section aria-label="Ключові показники за рік" className="grid grid-cols-2 gap-2.5">
        {/* Card 1: Total Earnings + MoM delta */}
        <div className="liquid-glass rounded-[24px] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Заробіток ({year})
            </span>
            <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="tabular text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-300 truncate">
            {formatMoney(analytics.totalEarnings, currency)}
          </div>
          <div className="flex items-center gap-1 text-[11px] font-bold">
            {analytics.momDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full ${
                  analytics.momDeltaPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-500/15 text-rose-800 dark:text-rose-200'
                }`}
              >
                {analytics.momDeltaPct >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
                )}
                {analytics.momDeltaPct >= 0 ? `+${analytics.momDeltaPct}%` : `${analytics.momDeltaPct}%`} до попер. міс.
              </span>
            ) : (
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                {analytics.workedMonthsCount > 0 ? 'За наявними даними' : 'Поки без змін'}
              </span>
            )}
          </div>
        </div>

        {/* Card 2: Total Hours + Shifts */}
        <div className="liquid-glass rounded-[24px] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Відпрацьовано
            </span>
            <Clock className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="tabular text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white truncate">
            {formatDurationUk(analytics.totalMinutes)}
          </div>
          <div className="tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {formatShiftsCountUk(analytics.totalShifts)} · {analytics.totalDst} DST
          </div>
        </div>

        {/* Card 3: Avg per active month */}
        <div className="liquid-glass rounded-[24px] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Середнє / місяць
            </span>
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="tabular text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
            {formatMoney(analytics.avgMonthlyEarnings, currency)}
          </div>
          <div className="tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {formatDurationUk(analytics.avgMonthlyMinutes)} ({analytics.workedMonthsCount} міс.)
          </div>
        </div>

        {/* Card 4: Avg per shift & effective rate */}
        <div className="liquid-glass rounded-[24px] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Середня зміна
            </span>
            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="tabular text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
            {formatMoney(analytics.avgShiftEarnings, currency)}
          </div>
          <div className="tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {formatDurationUk(analytics.avgShiftMinutes)} · {analytics.effectiveHourlyRate} {currency}/год
          </div>
        </div>
      </section>

      {/* Interactive 12-month Bar Chart */}
      <section className="liquid-content-surface rounded-[28px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              Динаміка по місяцях
            </h2>
            <p className="tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {analytics.workedMonthsCount > 0
                ? `Середнє: ${
                    metric === 'earnings'
                      ? formatMoney(analytics.avgMonthlyEarnings, currency)
                      : formatDurationUk(analytics.avgMonthlyMinutes)
                  }`
                : 'Натисни стовпчик для деталей'}
            </p>
          </div>

          <div
            role="group"
            aria-label="Показник графіка"
            className="liquid-pill p-1 rounded-full flex items-center gap-1 shrink-0"
          >
            <button
              type="button"
              aria-pressed={metric === 'earnings'}
              onClick={() => setMetric('earnings')}
              className={`min-h-8 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                metric === 'earnings'
                  ? 'liquid-btn-emerald'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              Заробіток
            </button>
            <button
              type="button"
              aria-pressed={metric === 'hours'}
              onClick={() => setMetric('hours')}
              className={`min-h-8 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                metric === 'hours'
                  ? 'liquid-btn-blue'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              Години
            </button>
          </div>
        </div>

        {/* Selected Month Live Readout Banner */}
        <div className="liquid-glass rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
              <span>{activeMonth.labelFull}</span>
              {analytics.bestMonth?.monthIndex === activeMonth.monthIndex &&
                activeMonth.earnings > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                    Топ
                  </span>
                )}
            </div>
            <div className="tabular text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {formatShiftsCountUk(activeMonth.shiftCount)} · {formatDurationUk(activeMonth.minutes)}
            </div>
          </div>

          <div className="tabular text-sm font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
            {activeMonthVal}
          </div>
        </div>

        {/* 12-bar accessible chart with average line */}
        <div className="relative pt-3 pb-1">
          {analytics.workedMonthsCount > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-slate-500/45 dark:border-slate-300/35 z-0"
              style={{ bottom: `calc(1.6rem + ${avgLineBottomPct * 0.72}%)` }}
            />
          )}

          <div className="relative z-10 grid grid-cols-12 gap-1 items-end h-36">
            {analytics.months.map((m) => {
              const rawVal = metric === 'earnings' ? m.earnings : m.minutes / 60;
              const pct = rawVal > 0 ? Math.max(10, Math.round((rawVal / maxBarValue) * 100)) : 4;
              const isSelected = focusedMonthIdx === m.monthIndex;
              const isBest =
                analytics.bestMonth?.monthIndex === m.monthIndex && m.earnings > 0;

              let barStyle = 'bg-slate-300/60 dark:bg-slate-700/50';
              if (rawVal > 0) {
                if (isSelected) {
                  barStyle =
                    'bg-gradient-to-t from-blue-600 to-sky-400 shadow-[0_0_12px_rgba(59,130,246,0.45)]';
                } else if (isBest) {
                  barStyle =
                    'bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.35)]';
                } else {
                  barStyle =
                    'bg-gradient-to-t from-sky-500/70 to-blue-400/55 dark:from-sky-500/60 dark:to-blue-400/45';
                }
              }

              return (
                <button
                  key={m.yearMonth}
                  type="button"
                  onClick={() => setFocusedMonthIdx(m.monthIndex)}
                  onFocus={() => setFocusedMonthIdx(m.monthIndex)}
                  aria-pressed={isSelected}
                  aria-label={`${m.labelFull}: ${formatMoney(m.earnings, currency)}, ${formatDurationUk(m.minutes)}, ${formatShiftsCountUk(m.shiftCount)}`}
                  className="h-full flex flex-col items-center justify-end gap-1.5 group rounded-lg focus-visible:outline-offset-0"
                >
                  <div className="w-full flex-1 flex items-end justify-center px-0.5">
                    <div
                      className={`w-full max-w-[18px] rounded-t-lg transition-all duration-200 ${barStyle} ${
                        isSelected ? 'ring-2 ring-white/80 dark:ring-sky-200/80' : ''
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold leading-none ${
                      isSelected
                        ? 'text-blue-700 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m.labelShort}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Empty state if year has zero worked shifts */}
      {analytics.totalShifts === 0 ? (
        <section className="liquid-content-surface rounded-[28px] p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full liquid-pill flex items-center justify-center text-blue-600 dark:text-sky-400">
            <BarChart3 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              За {year} рік поки немає змін
            </h3>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isConfigured
                ? 'Синхронізуй усі місяці з Google Sheets або додай зміну вручну в календарі.'
                : 'Додай робочі зміни в календарі або підключи Google Sheets для завантаження історії.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {isConfigured && (
              <button
                type="button"
                onClick={onSyncAllHistory}
                disabled={isSyncingHistory}
                className="liquid-btn-emerald min-h-11 px-4 rounded-2xl text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isSyncingHistory ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Синхронізувати з таблиці</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToCalendar}
              className="liquid-btn-blue min-h-11 px-4 rounded-2xl text-xs font-bold flex items-center gap-1.5"
            >
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
              <span>Перейти в календар</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Weekday Distribution Card */}
          <section className="liquid-glass rounded-[28px] p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              По днях тижня
            </h2>
            <div className="space-y-2">
              {analytics.weekdays.map((wd) => {
                const widthPct =
                  wd.minutes > 0 ? Math.max(6, Math.round((wd.minutes / maxWeekdayMinutes) * 100)) : 0;
                const isTop = wd.weekdayIndex === topWeekdayIdx && wd.earnings > 0;
                return (
                  <div key={wd.label} className="flex items-center gap-2.5 text-xs">
                    <span
                      className={`w-6 font-bold shrink-0 ${
                        wd.weekdayIndex === 5
                          ? 'text-blue-700 dark:text-sky-300'
                          : wd.weekdayIndex === 6
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {wd.label}
                    </span>

                    <div className="flex-1 h-2.5 rounded-full bg-slate-900/[0.08] dark:bg-white/10 overflow-hidden">
                      {widthPct > 0 && (
                        <div
                          className={`h-full rounded-full ${
                            isTop
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                              : 'bg-gradient-to-r from-blue-500 to-sky-400'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      )}
                    </div>

                    <div className="tabular text-right w-32 shrink-0 flex items-center justify-end gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {formatDurationUk(wd.minutes)}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatMoney(wd.earnings, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Monthly Breakdown Table (also serves as accessible data table) */}
          <section className="liquid-content-surface rounded-[28px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-900/[0.08] dark:border-white/10 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Місяці {year} року
              </h2>
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Натисни місяць, щоб відкрити
              </span>
            </div>

            <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.08]">
              {workedMonthsDesc.map((m) => {
                const isBest =
                  analytics.bestMonth?.monthIndex === m.monthIndex && m.earnings > 0;
                return (
                  <button
                    key={m.yearMonth}
                    type="button"
                    onClick={() => onSelectMonth(m.year, m.monthIndex)}
                    className="w-full min-h-14 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/55 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span className="truncate">{m.labelFull}</span>
                        {isBest && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold shrink-0">
                            Макс
                          </span>
                        )}
                      </div>
                      <div className="tabular text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                        {formatShiftsCountUk(m.shiftCount)} · {m.dstCount} DST
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="tabular text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                          {formatMoney(m.earnings, currency)}
                        </div>
                        <div className="tabular text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {formatDurationUk(m.minutes)}
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-500 dark:text-slate-400"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
