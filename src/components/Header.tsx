import {
  BarChart3,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../lib/telegram';
import { formatMonthTitleUk } from '../lib/time';

export type AppTab = 'calendar' | 'analytics';

interface HeaderProps {
  activeTab: AppTab;
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  quickAvailMode: boolean;
  isImporting: boolean;
  isSyncingHistory: boolean;
  isConfigured: boolean;
  theme: ThemeMode;
  onChangeTab: (tab: AppTab) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onPrevYear: () => void;
  onNextYear: () => void;
  onJumpToday: () => void;
  onSetQuickAvail: (enabled: boolean) => void;
  onToggleTheme: () => void;
  onImportMonth: () => void;
  onSyncAllHistory: () => void;
  onOpenSettings: () => void;
}

export function Header({
  activeTab,
  year,
  monthIndex,
  isCurrentMonth,
  quickAvailMode,
  isImporting,
  isSyncingHistory,
  isConfigured,
  theme,
  onChangeTab,
  onPrevMonth,
  onNextMonth,
  onPrevYear,
  onNextYear,
  onJumpToday,
  onSetQuickAvail,
  onToggleTheme,
  onImportMonth,
  onSyncAllHistory,
  onOpenSettings,
}: HeaderProps) {
  const isAnalytics = activeTab === 'analytics';
  const busyImportOrSync = isAnalytics ? isSyncingHistory : isImporting;

  return (
    <header className="relative z-10 shrink-0 px-2.5 pt-2 pb-1.5 space-y-2 safe-top">
      {/* Row 1: Period switcher + Primary Utility Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="liquid-pill h-11 rounded-full px-1 flex items-center gap-0.5 min-w-0">
          <button
            type="button"
            onClick={isAnalytics ? onPrevYear : onPrevMonth}
            aria-label={isAnalytics ? 'Попередній рік' : 'Попередній місяць'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onJumpToday}
            title={isCurrentMonth ? 'Поточний період' : 'Повернутись до поточного періоду'}
            className="min-w-0 px-2.5 h-10 rounded-full text-[15px] font-bold tracking-tight text-slate-900 dark:text-white hover:bg-white/50 dark:hover:bg-white/10 transition-colors whitespace-nowrap truncate"
          >
            {isAnalytics ? `${year} рік` : formatMonthTitleUk(year, monthIndex)}
          </button>

          <button
            type="button"
            onClick={isAnalytics ? onNextYear : onNextMonth}
            aria-label={isAnalytics ? 'Наступний рік' : 'Наступний місяць'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 hover:bg-white/60 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Світла тема' : 'Темна тема'}
            aria-label={theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
            className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center text-slate-800 dark:text-amber-300"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={isAnalytics ? onSyncAllHistory : onImportMonth}
            disabled={busyImportOrSync}
            title={
              isAnalytics
                ? 'Синхронізувати всі попередні місяці з Google Sheets'
                : 'Імпортувати місяць з Google Sheets'
            }
            aria-label={
              isAnalytics
                ? 'Синхронізувати всі попередні місяці'
                : 'Імпортувати місяць з Google Sheets'
            }
            className="liquid-pill w-11 h-11 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 disabled:opacity-60"
          >
            {isAnalytics ? (
              <RefreshCw
                className={`w-4 h-4 ${isSyncingHistory ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`}
                aria-hidden="true"
              />
            ) : (
              <Download
                className={`w-4 h-4 ${isImporting ? 'animate-bounce text-blue-600 dark:text-blue-400' : ''}`}
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Налаштування"
            aria-label="Налаштування"
            className="liquid-pill relative w-11 h-11 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            {!isConfigured && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] ring-2 ring-white/90 dark:ring-slate-900"
              />
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Main Tab Switcher (Календар / Аналітика) + Contextual Action Pill */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Розділи додатка"
          className="liquid-pill p-1 rounded-full flex items-center gap-1 min-w-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calendar'}
            onClick={() => onChangeTab('calendar')}
            className={`min-h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              activeTab === 'calendar'
                ? 'liquid-btn-blue'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Календар</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            onClick={() => onChangeTab('analytics')}
            className={`min-h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              activeTab === 'analytics'
                ? 'liquid-btn-blue'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white/40 dark:hover:bg-white/10'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Аналітика</span>
          </button>
        </div>

        {activeTab === 'calendar' ? (
          <button
            type="button"
            aria-pressed={quickAvailMode}
            onClick={() => onSetQuickAvail(!quickAvailMode)}
            className={`min-h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              quickAvailMode
                ? 'liquid-btn-emerald'
                : 'liquid-pill text-slate-800 dark:text-slate-100'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>DST / ND</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={isConfigured ? onSyncAllHistory : onOpenSettings}
            disabled={isSyncingHistory}
            className="liquid-pill min-h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ${
                isSyncingHistory ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>{isConfigured ? 'Синхр. все' : 'Підключити'}</span>
          </button>
        )}
      </div>

      {activeTab === 'calendar' && quickAvailMode && (
        <div className="liquid-glass-strong rounded-2xl px-3 py-2 flex items-center justify-between gap-2 border-emerald-500/45 bg-emerald-500/15 dark:bg-emerald-500/20">
          <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-50">
            Швидке маркування: натискай дні (<span className="font-extrabold">DST → ND → скинути</span>)
          </span>
          <button
            type="button"
            onClick={() => onSetQuickAvail(false)}
            className="liquid-btn-emerald min-h-8 px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0"
          >
            Готово
          </button>
        </div>
      )}
    </header>
  );
}
