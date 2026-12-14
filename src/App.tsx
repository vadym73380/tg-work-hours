import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { CalendarGrid } from './components/CalendarGrid';
import { DayDetailSheet } from './components/DayDetailSheet';
import { Header, type AppTab } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { ShiftEditorModal } from './components/ShiftEditorModal';
import { SummaryFooter } from './components/SummaryFooter';
import {
  buildUpsertEntry,
  mergeImportedRows,
  readAllHistoryFromSheets,
  readMonthFromSheets,
  upsertEntriesToSheets,
} from './lib/sheetsClient';
import {
  hydrateFromTelegramCloud,
  loadAllLocalRecords,
  loadSettings,
  saveMonthRecords,
  saveRecordsByMonths,
  saveSettings,
} from './lib/storage';
import {
  getInitialTheme,
  haptic,
  initTelegramApp,
  setThemePreference,
  type ThemeMode,
} from './lib/telegram';
import {
  calculateEarnings,
  calculateShiftMinutes,
  formatShiftsCountUk,
  getTodayIso,
  shiftIsoDate,
  toYearMonth,
} from './lib/time';
import type { AppSettings, Availability, DayRecord, GasUpsertEntry, Shift } from './types';

interface ToastState {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const now = new Date();
  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const [records, setRecords] = useState<Record<string, DayRecord>>(() => loadAllLocalRecords());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickAvailMode, setQuickAvailMode] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isSyncingHistory, setIsSyncingHistory] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const historySyncInFlightRef = useRef(false);

  const showToast = useCallback((kind: ToastState['kind'], message: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const syncAllHistory = useCallback(
    async (overrideSettings?: AppSettings, options?: { silent?: boolean }) => {
      const targetSettings = overrideSettings ?? settingsRef.current;
      if (!targetSettings.gasUrl.trim()) {
        if (!options?.silent) {
          showToast('info', 'Спочатку підключи Google Apps Script у налаштуваннях');
          setSettingsOpen(true);
        }
        return;
      }

      if (historySyncInFlightRef.current) return;
      historySyncInFlightRef.current = true;
      setIsSyncingHistory(true);

      try {
        const res = await readAllHistoryFromSheets(targetSettings);
        const rows = res.rows ?? [];
        const merged = mergeImportedRows(
          recordsRef.current,
          rows,
          targetSettings.defaultRate,
          { preservePendingLocal: true }
        );

        const affectedMonths = new Set<string>();
        let shiftRowsCount = 0;
        for (const r of rows) {
          if (r.date && r.date.length >= 7) {
            affectedMonths.add(r.date.slice(0, 7));
          }
          if (r.od && r.do) shiftRowsCount++;
        }

        recordsRef.current = merged;
        setRecords(merged);
        if (affectedMonths.size > 0) {
          saveRecordsByMonths(merged, affectedMonths);
        }

        if (!options?.silent) {
          haptic('success');
          if (rows.length === 0) {
            showToast('info', 'У таблиці поки немає заповнених змін або DST/ND');
          } else {
            showToast(
              'success',
              `Синхронізовано ${affectedMonths.size} міс. (${formatShiftsCountUk(shiftRowsCount)})`
            );
          }
        } else if (shiftRowsCount > 0) {
          showToast(
            'success',
            `Історію оновлено: ${affectedMonths.size} міс. (${formatShiftsCountUk(shiftRowsCount)})`
          );
        }
      } catch (err) {
        if (!options?.silent) {
          haptic('error');
          const msg = err instanceof Error ? err.message : 'Помилка синхронізації історії';
          showToast('error', msg);
        }
      } finally {
        historySyncInFlightRef.current = false;
        setIsSyncingHistory(false);
      }
    },
    [showToast]
  );

  // Init Telegram WebApp, hydrate from CloudStorage, and auto-sync history if configured
  useEffect(() => {
    const cleanup = initTelegramApp();
    void hydrateFromTelegramCloud(recordsRef.current).then(
      ({ records: merged, settings: cloudSettings }) => {
        recordsRef.current = merged;
        setRecords(merged);

        let effectiveSettings = settingsRef.current;
        if (cloudSettings) {
          effectiveSettings = {
            ...cloudSettings,
            gasUrl: cloudSettings.gasUrl || effectiveSettings.gasUrl,
            gasToken: cloudSettings.gasToken || effectiveSettings.gasToken,
            sheetName: cloudSettings.sheetName || effectiveSettings.sheetName,
          };
          settingsRef.current = effectiveSettings;
          setSettings(effectiveSettings);
        }

        if (effectiveSettings.gasUrl.trim()) {
          void syncAllHistory(effectiveSettings, { silent: true });
        }
      }
    );
    return cleanup;
  }, [syncAllHistory]);

  const currentYearMonth = toYearMonth(viewYear, viewMonth);
  const isConfigured = Boolean(settings.gasUrl.trim());

  const monthStats = useMemo(() => {
    const prefix = `${currentYearMonth}-`;
    let totalMinutes = 0;
    let totalEarnings = 0;
    let pendingCount = 0;
    let errorCount = 0;

    for (const [date, rec] of Object.entries(records)) {
      if (!date.startsWith(prefix)) continue;
      if (rec.shift) {
        const mins = calculateShiftMinutes(rec.shift.start, rec.shift.end, rec.shift.nextDay);
        totalMinutes += mins;
        totalEarnings += calculateEarnings(mins, rec.shift.rate);
      }
      if (rec.syncStatus === 'pending') pendingCount++;
      if (rec.syncStatus === 'error') errorCount++;
    }

    return { totalMinutes, totalEarnings, pendingCount, errorCount };
  }, [records, currentYearMonth]);

  const commitMonthRecords = (yearMonth: string, nextRecords: Record<string, DayRecord>) => {
    recordsRef.current = nextRecords;
    setRecords(nextRecords);
    saveMonthRecords(yearMonth, nextRecords);
  };

  const syncSingleEntry = async (
    date: string,
    entry: GasUpsertEntry,
    successMessage: string
  ) => {
    if (!settings.gasUrl.trim()) return;
    try {
      const res = await upsertEntriesToSheets(settings, [entry]);
      const ym = date.slice(0, 7);
      const latest = recordsRef.current[date];
      if (!latest) return;

      if (res.notFound && res.notFound.includes(date)) {
        const next = {
          ...recordsRef.current,
          [date]: {
            ...latest,
            syncStatus: 'error' as const,
            lastError: `Дату ${date} не знайдено в таблиці`,
          },
        };
        commitMonthRecords(ym, next);
        haptic('error');
        showToast('error', `Дату ${date} не знайдено в Google-таблиці`);
        return;
      }

      const next = {
        ...recordsRef.current,
        [date]: {
          ...latest,
          availabilityDirty: false,
          syncStatus: 'synced' as const,
          lastError: undefined,
        },
      };
      commitMonthRecords(ym, next);
      haptic('success');
      showToast('success', successMessage);
    } catch (err) {
      const ym = date.slice(0, 7);
      const latest = recordsRef.current[date];
      if (!latest) return;
      const msg = err instanceof Error ? err.message : 'Помилка експорту';
      const next = {
        ...recordsRef.current,
        [date]: {
          ...latest,
          syncStatus: 'error' as const,
          lastError: msg,
        },
      };
      commitMonthRecords(ym, next);
      haptic('error');
      showToast('error', `Збережено локально, але не експортовано: ${msg}`);
    }
  };

  const handleSaveShift = async (payload: {
    isoDate: string;
    shift: Shift;
    availabilityChoice: 'keep' | Availability | 'clear';
  }) => {
    const { isoDate, shift, availabilityChoice } = payload;
    const prev = recordsRef.current[isoDate];
    const shouldAuto = Boolean(settings.gasUrl.trim() && settings.autoExport);

    let nextAvailability = prev?.availability;
    let includeAvailability = Boolean(prev?.availabilityDirty);

    if (availabilityChoice === 'DST' || availabilityChoice === 'ND') {
      nextAvailability = availabilityChoice;
      includeAvailability = true;
    } else if (availabilityChoice === 'clear') {
      nextAvailability = undefined;
      includeAvailability = true;
    }

    const updatedRecord: DayRecord = {
      date: isoDate,
      shift,
      availability: nextAvailability,
      availabilityDirty: includeAvailability,
      syncStatus: shouldAuto ? 'pending' : settings.gasUrl.trim() ? 'pending' : 'local',
      updatedAt: Date.now(),
    };

    const next = { ...recordsRef.current, [isoDate]: updatedRecord };
    commitMonthRecords(isoDate.slice(0, 7), next);
    setEditingDate(null);
    setSelectedDate(isoDate);
    haptic('light');

    if (shouldAuto) {
      const entry = buildUpsertEntry(updatedRecord, { includeAvailability });
      await syncSingleEntry(isoDate, entry, 'Збережено та експортовано в Google Sheets');
    } else {
      showToast('info', 'Зміну збережено');
    }
  };

  const handleDeleteShift = async (isoDate: string) => {
    const prev = recordsRef.current[isoDate];
    if (!prev?.shift) return;

    const shouldAuto = Boolean(settings.gasUrl.trim() && settings.autoExport);
    const updatedRecord: DayRecord = {
      date: isoDate,
      shift: undefined,
      availability: prev.availability,
      availabilityDirty: prev.availabilityDirty,
      syncStatus: settings.gasUrl.trim() ? 'pending' : 'local',
      updatedAt: Date.now(),
    };

    const next = { ...recordsRef.current, [isoDate]: updatedRecord };
    commitMonthRecords(isoDate.slice(0, 7), next);
    haptic('medium');

    if (shouldAuto) {
      const entry = buildUpsertEntry(updatedRecord, { clearShift: true });
      await syncSingleEntry(isoDate, entry, 'Зміну видалено з таблиці');
    } else {
      showToast('info', 'Зміну видалено');
    }
  };

  const handleSetAvailability = async (isoDate: string, availability: Availability | undefined) => {
    const prev = recordsRef.current[isoDate];
    const shouldAuto = Boolean(settings.gasUrl.trim() && settings.autoExport);

    const updatedRecord: DayRecord = {
      date: isoDate,
      shift: prev?.shift,
      availability,
      availabilityDirty: true,
      syncStatus: settings.gasUrl.trim() ? 'pending' : 'local',
      updatedAt: Date.now(),
    };

    const next = { ...recordsRef.current, [isoDate]: updatedRecord };
    commitMonthRecords(isoDate.slice(0, 7), next);
    haptic('selection');

    if (shouldAuto) {
      const entry = buildUpsertEntry(updatedRecord, { includeAvailability: true });
      await syncSingleEntry(
        isoDate,
        entry,
        availability ? `Доступність ${availability} експортовано` : 'Доступність очищено в таблиці'
      );
    }
  };

  const handleSelectDay = (isoDate: string) => {
    if (quickAvailMode) {
      const curr = recordsRef.current[isoDate]?.availability;
      const nextAvail: Availability | undefined =
        curr === undefined ? 'DST' : curr === 'DST' ? 'ND' : undefined;
      void handleSetAvailability(isoDate, nextAvail);
      return;
    }

    haptic('selection');
    setSelectedDate(isoDate);
  };

  const handleExportSingleDay = async (isoDate: string) => {
    if (!settings.gasUrl.trim()) {
      setSettingsOpen(true);
      return;
    }
    const rec = recordsRef.current[isoDate];
    if (!rec) return;

    const entry = buildUpsertEntry(rec, {
      includeAvailability: Boolean(rec.availability || rec.availabilityDirty),
      clearShift: !rec.shift,
    });
    await syncSingleEntry(isoDate, entry, 'День експортовано в Google Sheets');
  };

  const handleExportMonth = async () => {
    if (!settings.gasUrl.trim()) {
      showToast('info', 'Спочатку підключи Google Apps Script у налаштуваннях');
      setSettingsOpen(true);
      return;
    }

    const prefix = `${currentYearMonth}-`;
    const entries: GasUpsertEntry[] = [];
    const targetDates: string[] = [];

    for (const [date, rec] of Object.entries(recordsRef.current)) {
      if (!date.startsWith(prefix)) continue;
      const hasShift = Boolean(rec.shift);
      const hasAvail = Boolean(rec.availability || rec.availabilityDirty);
      const isUnsynced = rec.syncStatus === 'pending' || rec.syncStatus === 'error';

      if (!hasShift && !hasAvail && !isUnsynced) continue;

      targetDates.push(date);
      entries.push(
        buildUpsertEntry(rec, {
          includeAvailability: hasAvail,
          clearShift: !hasShift && isUnsynced,
        })
      );
    }

    if (entries.length === 0) {
      showToast('info', 'У цьому місяці немає записів для експорту');
      return;
    }

    setIsExporting(true);
    try {
      const res = await upsertEntriesToSheets(settings, entries);
      const notFoundSet = new Set(res.notFound ?? []);
      const next = { ...recordsRef.current };

      for (const date of targetDates) {
        const rec = next[date];
        if (!rec) continue;
        if (notFoundSet.has(date)) {
          next[date] = {
            ...rec,
            syncStatus: 'error',
            lastError: 'Дату не знайдено в таблиці',
          };
        } else {
          next[date] = {
            ...rec,
            availabilityDirty: false,
            syncStatus: 'synced',
            lastError: undefined,
          };
        }
      }

      commitMonthRecords(currentYearMonth, next);
      haptic('success');

      if (notFoundSet.size > 0) {
        showToast(
          'info',
          `Експортовано: ${res.updated ?? 0}. Не знайдено дат у таблиці: ${notFoundSet.size}`
        );
      } else {
        showToast(
          'success',
          `Успішно експортовано записів: ${res.updated ?? entries.length} (${res.sheetName ?? 'Google Sheets'})`
        );
      }
    } catch (err) {
      haptic('error');
      const msg = err instanceof Error ? err.message : 'Помилка експорту';
      showToast('error', msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportMonth = async () => {
    if (!settings.gasUrl.trim()) {
      showToast('info', 'Спочатку підключи Google Apps Script у налаштуваннях');
      setSettingsOpen(true);
      return;
    }

    setIsImporting(true);
    try {
      const res = await readMonthFromSheets(settings, viewYear, viewMonth + 1);
      const rows = res.rows ?? [];
      const merged = mergeImportedRows(recordsRef.current, rows, settings.defaultRate, {
        preservePendingLocal: true,
      });
      commitMonthRecords(currentYearMonth, merged);
      haptic('success');
      showToast('success', `Імпортовано з "${res.sheetName ?? 'таблиці'}": ${rows.length} дн.`);
    } catch (err) {
      haptic('error');
      const msg = err instanceof Error ? err.message : 'Помилка імпорту';
      showToast('error', msg);
    } finally {
      setIsImporting(false);
    }
  };

  const handlePrevMonth = () => {
    haptic('selection');
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    haptic('selection');
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    haptic('selection');
  };

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    setThemePreference(nextTheme);
    haptic('selection');
  };

  const handleSaveSettings = (next: AppSettings) => {
    const prev = settingsRef.current;
    const connectionChanged =
      next.gasUrl !== prev.gasUrl ||
      next.gasToken !== prev.gasToken ||
      next.sheetName !== prev.sheetName;

    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);

    if (connectionChanged && next.gasUrl.trim()) {
      showToast('info', 'Налаштування збережено, завантажую попередні місяці...');
      void syncAllHistory(next);
    } else {
      showToast('success', 'Налаштування збережено');
    }
  };

  const isCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  return (
    <div className="liquid-canvas h-dvh w-full overflow-hidden">
      <div className="relative z-10 h-dvh w-full max-w-md sm:max-w-lg mx-auto flex flex-col overflow-hidden">
        <Header
          activeTab={activeTab}
          year={viewYear}
          monthIndex={viewMonth}
          isCurrentMonth={isCurrentMonth}
          quickAvailMode={quickAvailMode}
          isImporting={isImporting}
          isSyncingHistory={isSyncingHistory}
          isConfigured={isConfigured}
          theme={theme}
          onChangeTab={(tab) => {
            haptic('selection');
            setActiveTab(tab);
          }}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onPrevYear={() => {
            haptic('selection');
            setViewYear((y) => y - 1);
          }}
          onNextYear={() => {
            haptic('selection');
            setViewYear((y) => y + 1);
          }}
          onJumpToday={handleJumpToday}
          onSetQuickAvail={(enabled) => {
            haptic('selection');
            setQuickAvailMode(enabled);
          }}
          onToggleTheme={handleToggleTheme}
          onImportMonth={() => void handleImportMonth()}
          onSyncAllHistory={() => void syncAllHistory()}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {activeTab === 'calendar' ? (
          <>
            <CalendarGrid
              year={viewYear}
              monthIndex={viewMonth}
              records={records}
              selectedDate={selectedDate}
              quickAvailMode={quickAvailMode}
              onSelectDay={handleSelectDay}
            />

            <SummaryFooter
              totalMinutes={monthStats.totalMinutes}
              totalEarnings={monthStats.totalEarnings}
              currency={settings.currency}
              pendingCount={monthStats.pendingCount}
              errorCount={monthStats.errorCount}
              isConfigured={isConfigured}
              isExporting={isExporting}
              onExportMonth={handleExportMonth}
              onQuickAdd={() => {
                haptic('light');
                const fallbackDate = isCurrentMonth
                  ? getTodayIso()
                  : `${currentYearMonth}-01`;
                setEditingDate(selectedDate ?? fallbackDate);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </>
        ) : (
          <AnalyticsView
            year={viewYear}
            records={records}
            currency={settings.currency}
            isConfigured={isConfigured}
            isSyncingHistory={isSyncingHistory}
            onSelectMonth={(y, m) => {
              haptic('selection');
              setViewYear(y);
              setViewMonth(m);
              setActiveTab('calendar');
            }}
            onSyncAllHistory={() => void syncAllHistory()}
            onOpenSettings={() => setSettingsOpen(true)}
            onGoToCalendar={() => {
              haptic('selection');
              setActiveTab('calendar');
            }}
          />
        )}
      </div>

      {selectedDate && !editingDate && (
        <DayDetailSheet
          isoDate={selectedDate}
          record={records[selectedDate]}
          currency={settings.currency}
          isConfigured={isConfigured}
          onClose={() => setSelectedDate(null)}
          onPrevDay={() => setSelectedDate((d) => (d ? shiftIsoDate(d, -1) : null))}
          onNextDay={() => setSelectedDate((d) => (d ? shiftIsoDate(d, 1) : null))}
          onSetAvailability={(avail) => void handleSetAvailability(selectedDate, avail)}
          onEditShift={() => setEditingDate(selectedDate)}
          onDeleteShift={() => void handleDeleteShift(selectedDate)}
          onExportDay={() => void handleExportSingleDay(selectedDate)}
        />
      )}

      {editingDate && (
        <ShiftEditorModal
          isoDate={editingDate}
          existingRecord={records[editingDate]}
          defaultRate={settings.defaultRate}
          currency={settings.currency}
          onCancel={() => setEditingDate(null)}
          onSave={(payload) => void handleSaveShift(payload)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSaveSettings={handleSaveSettings}
          onConnectionVerified={(draft) => {
            void syncAllHistory(draft);
          }}
          onImportMonth={() => void handleImportMonth()}
          onExportMonth={() => void handleExportMonth()}
          onSyncAllHistory={() => void syncAllHistory()}
        />
      )}

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] pointer-events-none">
          <div className="animate-toast-in liquid-glass-strong rounded-full px-3.5 py-2 flex items-center gap-2 shadow-xl">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                toast.kind === 'success'
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]'
                  : toast.kind === 'error'
                    ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]'
                    : 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)]'
              }`}
            />
            <span className="text-xs font-bold text-slate-900 dark:text-white text-center">
              {toast.message}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
