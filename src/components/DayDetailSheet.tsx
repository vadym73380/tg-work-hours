import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  calculateEarnings,
  calculateShiftMinutes,
  formatDurationUk,
  formatFullDateUk,
  formatMoney,
} from '../lib/time';
import type { Availability, DayRecord } from '../types';

interface DayDetailSheetProps {
  isoDate: string;
  record?: DayRecord;
  currency: string;
  isConfigured: boolean;
  onClose: () => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onSetAvailability: (avail: Availability | undefined) => void;
  onEditShift: () => void;
  onDeleteShift: () => void;
  onExportDay: () => void;
}

export function DayDetailSheet({
  isoDate,
  record,
  currency,
  isConfigured,
  onClose,
  onPrevDay,
  onNextDay,
  onSetAvailability,
  onEditShift,
  onDeleteShift,
  onExportDay,
}: DayDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { day, monthGenitive, weekdayShort, year } = formatFullDateUk(isoDate);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const shift = record?.shift;
  const minutes = shift ? calculateShiftMinutes(shift.start, shift.end, shift.nextDay) : 0;
  const earnings = shift ? calculateEarnings(minutes, shift.rate) : 0;
  const availability = record?.availability;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/35 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-detail-title"
        className="animate-sheet-in w-full sm:max-w-md liquid-glass-strong rounded-t-[32px] sm:rounded-[32px] overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top grabber handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-2 sm:pt-4 pb-3 border-b border-slate-900/[0.08] dark:border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onPrevDay();
              }}
              aria-label="Попередній день"
              className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="px-2">
              <h2
                id="day-detail-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight"
              >
                {day} {monthGenitive},{' '}
                <span className="text-blue-600 dark:text-sky-400">{weekdayShort}</span>
              </h2>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{year}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onNextDay();
              }}
              aria-label="Наступний день"
              className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="liquid-scroll p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Availability segmented control (Column C) */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
              Доступність (колонка C у таблиці)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={availability === 'DST'}
                onClick={() => onSetAvailability('DST')}
                className={`min-h-11 px-2 rounded-2xl text-xs font-bold transition-colors ${
                  availability === 'DST'
                    ? 'liquid-btn-emerald'
                    : 'liquid-pill text-slate-800 dark:text-slate-100'
                }`}
              >
                DST (Доступний)
              </button>
              <button
                type="button"
                aria-pressed={availability === 'ND'}
                onClick={() => onSetAvailability('ND')}
                className={`min-h-11 px-2 rounded-2xl text-xs font-bold transition-colors ${
                  availability === 'ND'
                    ? 'bg-gradient-to-b from-rose-500 to-rose-600 text-white border border-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_8px_18px_-4px_rgba(244,63,94,0.45)]'
                    : 'liquid-pill text-slate-800 dark:text-slate-100'
                }`}
              >
                ND (Недоступний)
              </button>
              <button
                type="button"
                aria-pressed={!availability}
                onClick={() => onSetAvailability(undefined)}
                className={`min-h-11 px-2 rounded-2xl text-xs font-bold transition-colors ${
                  !availability
                    ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                    : 'liquid-pill text-slate-700 dark:text-slate-200'
                }`}
              >
                Не вказано
              </button>
            </div>
          </div>

          {/* Shift card */}
          {shift ? (
            <div className="liquid-glass rounded-3xl overflow-hidden">
              <div className="bg-sky-500/12 dark:bg-sky-400/12 px-4 py-2.5 flex items-center justify-between border-b border-white/40 dark:border-white/10">
                <span className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  Робоча зміна
                </span>
                {record?.syncStatus === 'synced' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Синхронізовано
                  </span>
                )}
                {record?.syncStatus === 'pending' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Очікує експорту
                  </span>
                )}
                {record?.syncStatus === 'error' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" /> Помилка експорту
                  </span>
                )}
              </div>

              <div className="p-4 shadow-[inset_4px_0_0_rgba(217,119,6,0.95)]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="tabular text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>
                        {shift.start} – {shift.end}
                      </span>
                      {shift.nextDay && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/15 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200 border border-indigo-500/25">
                          +1 день
                        </span>
                      )}
                    </div>
                    <div className="tabular text-xs font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                      {shift.rate} {currency} / год
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="tabular text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatDurationUk(minutes)}
                    </div>
                    <div className="tabular text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      {formatMoney(earnings, currency)}
                    </div>
                  </div>
                </div>

                {shift.uwagi && (
                  <div className="mt-3 rounded-2xl bg-white/60 dark:bg-white/[0.06] border border-white/70 dark:border-white/10 px-3 py-2 text-xs text-slate-800 dark:text-slate-100">
                    <span className="font-bold text-slate-600 dark:text-slate-300">Uwagi: </span>
                    {shift.uwagi}
                  </div>
                )}

                {record?.syncStatus === 'error' && record.lastError && (
                  <div className="mt-2.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200 bg-rose-500/15 border border-rose-500/25 rounded-xl px-3 py-2">
                    {record.lastError}
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onEditShift}
                    className="liquid-btn-blue flex-1 min-h-11 flex items-center justify-center gap-1.5 px-3 rounded-2xl text-xs font-bold"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Редагувати</span>
                  </button>

                  {isConfigured && (
                    <button
                      type="button"
                      onClick={onExportDay}
                      title="Експортувати цей день у Google Sheets"
                      className="liquid-btn-emerald min-h-11 flex items-center justify-center gap-1.5 px-3 rounded-2xl text-xs font-bold"
                    >
                      <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>В таблицю</span>
                    </button>
                  )}

                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label="Видалити зміну"
                      className="liquid-pill w-11 h-11 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        onDeleteShift();
                      }}
                      className="min-h-11 px-3 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 text-white text-xs font-bold shadow-md"
                    >
                      Видалити?
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onEditShift}
              className="liquid-glass w-full py-6 px-4 rounded-3xl flex flex-col items-center justify-center gap-2 text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-white/[0.08] transition-colors"
            >
              <div className="liquid-btn-blue w-11 h-11 rounded-full flex items-center justify-center">
                <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
              </div>
              <span className="text-sm font-bold">Додати робочу зміну</span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Години OD / DO, ставка та Uwagi
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
