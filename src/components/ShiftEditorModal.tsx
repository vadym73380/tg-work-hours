import { useEffect, useMemo, useState } from 'react';
import { Moon, X } from 'lucide-react';
import {
  calculateEarnings,
  calculateShiftMinutes,
  formatDurationUk,
  formatFullDateUk,
  formatMoney,
  parseTimeToMinutes,
} from '../lib/time';
import type { Availability, DayRecord, Shift } from '../types';

const PRESETS = [
  { label: '07:00–19:00', start: '07:00', end: '19:00', nextDay: false },
  { label: '07:00–18:30', start: '07:00', end: '18:30', nextDay: false },
  { label: '12:00–19:30', start: '12:00', end: '19:30', nextDay: false },
  { label: '07:00–17:30', start: '07:00', end: '17:30', nextDay: false },
] as const;

interface ShiftEditorModalProps {
  isoDate: string;
  existingRecord?: DayRecord;
  defaultRate: number;
  currency: string;
  onCancel: () => void;
  onSave: (payload: {
    isoDate: string;
    shift: Shift;
    availabilityChoice: 'keep' | 'DST' | 'ND' | 'clear';
  }) => void;
}

export function ShiftEditorModal({
  isoDate,
  existingRecord,
  defaultRate,
  currency,
  onCancel,
  onSave,
}: ShiftEditorModalProps) {
  const existingShift = existingRecord?.shift;
  const [start, setStart] = useState(existingShift?.start ?? '07:00');
  const [end, setEnd] = useState(existingShift?.end ?? '19:00');
  const [nextDay, setNextDay] = useState(existingShift?.nextDay ?? false);
  const [rateStr, setRateStr] = useState(String(existingShift?.rate ?? defaultRate));
  const [uwagi, setUwagi] = useState(existingShift?.uwagi ?? '');
  const [availChoice, setAvailChoice] = useState<'keep' | Availability | 'clear'>('keep');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const { day, monthGenitive, weekdayShort, year } = formatFullDateUk(isoDate);

  const numericRate = Number(rateStr.replace(',', '.'));
  const validRate = Number.isFinite(numericRate) && numericRate >= 0 ? numericRate : 0;

  const isEndBeforeStart = useMemo(() => {
    try {
      return parseTimeToMinutes(end) <= parseTimeToMinutes(start);
    } catch {
      return false;
    }
  }, [start, end]);

  const durationMinutes = useMemo(
    () => calculateShiftMinutes(start, end, nextDay),
    [start, end, nextDay]
  );

  const earnings = useMemo(
    () => calculateEarnings(durationMinutes, validRate),
    [durationMinutes, validRate]
  );

  const handleEndChange = (newEnd: string) => {
    setEnd(newEnd);
    setError('');
    try {
      if (parseTimeToMinutes(newEnd) < parseTimeToMinutes(start)) {
        setNextDay(true);
      }
    } catch {
      // Ignore partial input
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!start || !end) {
      setError('Вкажіть час початку і завершення зміни.');
      return;
    }

    if (!nextDay && isEndBeforeStart) {
      setError('Час закінчення має бути пізніше початку. Якщо зміна через північ — увімкніть «Наступний день».');
      return;
    }

    if (durationMinutes <= 0) {
      setError('Тривалість зміни має бути більшою за 0 хвилин.');
      return;
    }

    if (!Number.isFinite(numericRate) || numericRate < 0) {
      setError('Вкажіть коректну погодинну ставку.');
      return;
    }

    onSave({
      isoDate,
      shift: {
        start,
        end,
        nextDay,
        rate: numericRate,
        uwagi: uwagi.trim(),
      },
      availabilityChoice: availChoice,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 backdrop-blur-md"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-editor-title"
        className="animate-sheet-in w-full sm:max-w-md liquid-glass-strong rounded-t-[32px] sm:rounded-[32px] overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top grabber */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-2 sm:pt-4 pb-3 border-b border-slate-900/[0.08] dark:border-white/10">
          <div>
            <h2
              id="shift-editor-title"
              className="text-base font-extrabold text-slate-900 dark:text-white"
            >
              {existingShift ? 'Редагувати зміну' : 'Нова робоча зміна'}
            </h2>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {day} {monthGenitive}, {weekdayShort} {year}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Закрити"
            className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="liquid-scroll p-4 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Quick presets */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
              Швидкий вибір
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const active = start === p.start && end === p.end && nextDay === p.nextDay;
                return (
                  <button
                    key={p.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStart(p.start);
                      setEnd(p.end);
                      setNextDay(p.nextDay);
                      setError('');
                    }}
                    className={`tabular min-h-9 px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                      active
                        ? 'liquid-btn-blue'
                        : 'liquid-pill text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time inputs + live duration */}
          <div className="liquid-glass rounded-3xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Робочі години
              </span>
              <span className="tabular px-2.5 py-0.5 rounded-full bg-sky-500/15 dark:bg-sky-400/20 text-sky-900 dark:text-sky-100 border border-sky-500/30 text-xs font-extrabold whitespace-nowrap">
                {formatDurationUk(durationMinutes)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Початок (OD)
                </span>
                <input
                  type="time"
                  value={start}
                  onChange={(e) => {
                    setStart(e.target.value);
                    setError('');
                  }}
                  className="liquid-input tabular w-full min-h-11 rounded-2xl px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Кінець (DO)
                </span>
                <input
                  type="time"
                  value={end}
                  onChange={(e) => handleEndChange(e.target.value)}
                  className="liquid-input tabular w-full min-h-11 rounded-2xl px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
                />
              </label>
            </div>

            {/* Next day toggle */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl bg-indigo-500/15 dark:bg-indigo-400/20 flex items-center justify-center text-indigo-700 dark:text-indigo-300"
                  aria-hidden="true"
                >
                  <Moon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Наступний день (Next Day)
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Нічна зміна з переходом через північ
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={nextDay}
                aria-label="Наступний день"
                onClick={() => {
                  setNextDay((prev) => !prev);
                  setError('');
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border transition-colors ${
                  nextDay
                    ? 'bg-indigo-500 border-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.45)]'
                    : 'bg-slate-300/90 dark:bg-slate-700/90 border-white/40 dark:border-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                    nextDay ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Rate & Earnings preview */}
            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-900/[0.08] dark:border-white/10">
              <label className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ставка ({currency}/год):
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={rateStr}
                  onChange={(e) => setRateStr(e.target.value)}
                  className="liquid-input tabular w-20 min-h-10 rounded-2xl px-2.5 py-1.5 text-sm font-bold text-slate-900 dark:text-white text-center"
                />
              </label>

              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Заробіток
                </div>
                <div className="tabular text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                  {formatMoney(earnings, currency)}
                </div>
              </div>
            </div>
          </div>

          {/* Optional Availability update */}
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              Доступність (колонка C — за бажанням)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'keep', label: 'Без змін' },
                  { id: 'DST', label: 'DST' },
                  { id: 'ND', label: 'ND' },
                  { id: 'clear', label: 'Очистити' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={availChoice === opt.id}
                  onClick={() => setAvailChoice(opt.id)}
                  className={`min-h-10 px-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-colors ${
                    availChoice === opt.id
                      ? 'liquid-btn-blue'
                      : 'liquid-pill text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Uwagi */}
          <label className="block">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              Нотатка (Uwagi → колонка I)
            </span>
            <textarea
              rows={2}
              value={uwagi}
              onChange={(e) => setUwagi(e.target.value)}
              placeholder="Наприклад: додаткові обов'язки або коментар..."
              className="liquid-input w-full rounded-2xl px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-500/15 border border-rose-500/35 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="liquid-pill flex-1 min-h-11 px-4 rounded-2xl text-slate-800 dark:text-slate-100 text-sm font-bold"
            >
              Скасувати
            </button>
            <button
              type="submit"
              className="liquid-btn-blue flex-1 min-h-11 px-4 rounded-2xl text-sm font-bold"
            >
              Зберегти
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
