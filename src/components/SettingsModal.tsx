import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Wifi,
  X,
} from 'lucide-react';
import { pingSheets } from '../lib/sheetsClient';
import type { AppSettings } from '../types';

interface SettingsModalProps {
  settings: AppSettings;
  onClose: () => void;
  onSaveSettings: (next: AppSettings) => void;
  onConnectionVerified?: (draft: AppSettings) => void;
  onImportMonth: () => void;
  onExportMonth: () => void;
  onSyncAllHistory: () => void;
}

export function SettingsModal({
  settings,
  onClose,
  onSaveSettings,
  onConnectionVerified,
  onImportMonth,
  onExportMonth,
  onSyncAllHistory,
}: SettingsModalProps) {
  const [defaultRateStr, setDefaultRateStr] = useState(String(settings.defaultRate));
  const [currency, setCurrency] = useState(settings.currency);
  const [gasUrl, setGasUrl] = useState(settings.gasUrl);
  const [gasToken, setGasToken] = useState(settings.gasToken);
  const [sheetName, setSheetName] = useState(settings.sheetName);
  const [autoExport, setAutoExport] = useState(settings.autoExport);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [showGuide, setShowGuide] = useState(!settings.gasUrl);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const buildDraft = (): AppSettings => {
    const parsedRate = Number(defaultRateStr.replace(',', '.'));
    return {
      defaultRate: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 33,
      currency: currency.trim() || 'zł',
      gasUrl: gasUrl.trim(),
      gasToken: gasToken.trim(),
      sheetName: sheetName.trim(),
      autoExport,
    };
  };

  const handleTestConnection = async () => {
    const draft = buildDraft();
    setTesting(true);
    setTestResult(null);
    try {
      const res = await pingSheets(draft);
      onSaveSettings(draft);
      const sheetsList = res.sheets?.length ? res.sheets.join(', ') : '—';
      setTestResult({
        ok: true,
        text: `Підключено до "${res.spreadsheetName ?? 'Google Sheets'}". Аркуші: ${sheetsList}. Запускаю синхронізацію...`,
      });
      onConnectionVerified?.(draft);
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Не вдалося підключитися',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(buildDraft());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="animate-sheet-in w-full sm:max-w-lg liquid-glass-strong rounded-t-[32px] sm:rounded-[32px] overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-slate-900/20 dark:bg-white/25" />
        </div>

        <div className="flex items-center justify-between px-4 pt-2 sm:pt-4 pb-3 border-b border-slate-900/[0.08] dark:border-white/10">
          <h2
            id="settings-modal-title"
            className="text-base font-extrabold text-slate-900 dark:text-white"
          >
            Налаштування та Google Sheets
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="liquid-pill w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="liquid-scroll p-4 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Rate & Currency */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Ставка за замовчуванням
              </span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={defaultRateStr}
                onChange={(e) => setDefaultRateStr(e.target.value)}
                className="liquid-input tabular w-full min-h-11 rounded-2xl px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Валюта
              </span>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="liquid-input w-full min-h-11 rounded-2xl px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
              />
            </label>
          </div>

          {/* Auto-export toggle */}
          <div className="liquid-glass flex items-center justify-between gap-3 rounded-2xl p-3">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Авто-експорт при збереженні
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Одразу записувати зміну та DST/ND у Google Sheets
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoExport}
              aria-label="Авто-експорт при збереженні"
              onClick={() => setAutoExport((v) => !v)}
              className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border transition-colors ${
                autoExport
                  ? 'bg-emerald-500 border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                  : 'bg-slate-300/90 dark:bg-slate-700/90 border-white/40 dark:border-white/15'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                  autoExport ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* GAS connection */}
          <div className="space-y-3">
            <label className="block">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Google Apps Script Web App URL
              </span>
              <input
                type="url"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="liquid-input w-full min-h-11 rounded-2xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  API-токен (API_SECRET)
                </span>
                <input
                  type="password"
                  value={gasToken}
                  onChange={(e) => setGasToken(e.target.value)}
                  placeholder="Ваш секретний токен"
                  className="liquid-input w-full min-h-11 rounded-2xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Назва аркуша (необов'язково)
                </span>
                <input
                  type="text"
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  placeholder="Авто за роком або 1-й аркуш"
                  className="liquid-input w-full min-h-11 rounded-2xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          {/* Connection test + manual batch actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || !gasUrl.trim()}
              className="liquid-pill w-full min-h-11 flex items-center justify-center gap-2 px-3 rounded-2xl disabled:opacity-50 text-xs font-bold text-slate-900 dark:text-slate-100"
            >
              {testing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Wifi className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              )}
              <span>Перевірити з'єднання з таблицею</span>
            </button>

            {testResult && (
              <div
                role="status"
                className={`rounded-2xl px-3 py-2 text-xs font-semibold flex items-start gap-2 border ${
                  testResult.ok
                    ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-500/35'
                    : 'bg-rose-500/15 text-rose-900 dark:text-rose-200 border-rose-500/35'
                }`}
              >
                {testResult.ok && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{testResult.text}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveSettings(buildDraft());
                  onClose();
                  onImportMonth();
                }}
                disabled={!gasUrl.trim()}
                className="liquid-pill min-h-11 flex items-center justify-center gap-1.5 px-3 rounded-2xl text-sky-800 dark:text-sky-300 text-xs font-bold disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Імпорт місяця</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveSettings(buildDraft());
                  onClose();
                  onExportMonth();
                }}
                disabled={!gasUrl.trim()}
                className="liquid-pill min-h-11 flex items-center justify-center gap-1.5 px-3 rounded-2xl text-emerald-800 dark:text-emerald-300 text-xs font-bold disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Експорт місяця</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onSaveSettings(buildDraft());
                onClose();
                onSyncAllHistory();
              }}
              disabled={!gasUrl.trim()}
              className="liquid-pill w-full min-h-11 flex items-center justify-center gap-1.5 px-3 rounded-2xl text-indigo-800 dark:text-indigo-200 text-xs font-bold disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Синхронізувати всі попередні місяці</span>
            </button>
          </div>

          {/* Collapsible quick setup guide */}
          <div className="liquid-glass rounded-2xl overflow-hidden">
            <button
              type="button"
              aria-expanded={showGuide}
              onClick={() => setShowGuide((v) => !v)}
              className="w-full min-h-11 flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <span>Як підключити таблицю «ADN - Vadym Sonin»</span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            {showGuide && (
              <ol className="px-3.5 pb-3.5 space-y-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 list-decimal list-inside leading-relaxed">
                <li>
                  Відкрий <span className="font-mono font-bold text-slate-900 dark:text-white">script.google.com</span> (або в таблиці «Розширення → Apps Script») і встав код із <span className="font-mono font-bold">google-apps-script/Code.gs</span>.
                </li>
                <li>
                  Вкажи <span className="font-mono font-bold">SPREADSHEET_ID</span> (з URL таблиці) та придумай свій <span className="font-mono font-bold">API_SECRET</span>.
                </li>
                <li>
                  Натисни «Розгорнути → Нове розгортання → Веб-додаток»: виконувати від імені <b>Я</b>, доступ — <b>Усі</b>.
                </li>
                <li>
                  Скопіюй URL веб-додатку та токен у поля вище і натисни «Перевірити з'єднання».
                </li>
              </ol>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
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
