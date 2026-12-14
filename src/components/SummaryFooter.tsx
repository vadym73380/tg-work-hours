import { ArrowRight, Clock, Coins, FileSpreadsheet, Loader2, Plus } from 'lucide-react';
import { formatDurationUk, formatMoney } from '../lib/time';

interface SummaryFooterProps {
  totalMinutes: number;
  totalEarnings: number;
  currency: string;
  pendingCount: number;
  errorCount: number;
  isConfigured: boolean;
  isExporting: boolean;
  onExportMonth: () => void;
  onQuickAdd: () => void;
  onOpenSettings: () => void;
}

export function SummaryFooter({
  totalMinutes,
  totalEarnings,
  currency,
  pendingCount,
  errorCount,
  isConfigured,
  isExporting,
  onExportMonth,
  onQuickAdd,
  onOpenSettings,
}: SummaryFooterProps) {
  const unsyncedCount = pendingCount + errorCount;

  let statusText = 'Синхронізовано з Google Sheets';
  let dotClass = 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]';
  let textClass = 'text-emerald-800 dark:text-emerald-300';

  if (errorCount > 0) {
    statusText = `Помилка експорту: ${errorCount}`;
    dotClass = 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]';
    textClass = 'text-rose-700 dark:text-rose-300';
  } else if (pendingCount > 0) {
    statusText = `Очікує експорту: ${pendingCount}`;
    dotClass = 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.8)]';
    textClass = 'text-amber-800 dark:text-amber-200';
  }

  return (
    <footer className="relative z-10 shrink-0 mx-2.5 mt-1 mb-2 safe-bottom">
      <div className="liquid-glass-strong rounded-[28px] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        {/* Left: KPI summary + interactive setup/sync status */}
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs">
            <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span className="text-slate-600 dark:text-slate-300">Години:</span>
            <span className="tabular font-bold text-sm text-slate-900 dark:text-white truncate">
              {formatDurationUk(totalMinutes)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="text-slate-600 dark:text-slate-300">Заробіток:</span>
            <span className="tabular font-extrabold text-sm text-emerald-700 dark:text-emerald-300 truncate">
              {formatMoney(totalEarnings, currency)}
            </span>
          </div>

          {!isConfigured ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-sky-300 hover:underline pt-0.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
              <span>Підключити Sheets</span>
              <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <div className={`flex items-center gap-1.5 text-[11px] font-semibold truncate ${textClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
              <span className="truncate">{statusText}</span>
            </div>
          )}
        </div>

        {/* Right: Specular Liquid Glass Action Buttons (>= 44px touch targets, 8px gap) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportMonth}
            disabled={isExporting}
            className="liquid-btn-emerald min-h-11 px-4 rounded-2xl flex items-center gap-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-65"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Експорт</span>
            {unsyncedCount > 0 && !isExporting && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                {unsyncedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onQuickAdd}
            aria-label="Додати робочу зміну"
            className="liquid-btn-blue w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
