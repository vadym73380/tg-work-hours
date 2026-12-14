export type HapticType = 'light' | 'medium' | 'success' | 'error' | 'selection';

interface TelegramCloudStorage {
  getItem: (key: string, cb: (err: Error | null, value?: string) => void) => void;
  setItem: (key: string, value: string, cb?: (err: Error | null, stored?: boolean) => void) => void;
  getKeys: (cb: (err: Error | null, keys?: string[]) => void) => void;
}

interface TelegramWebApp {
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  colorScheme?: 'light' | 'dark';
  onEvent?: (eventType: string, cb: () => void) => void;
  offEvent?: (eventType: string, cb: () => void) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
  CloudStorage?: TelegramCloudStorage;
  initDataUnsafe?: {
    user?: {
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Telegram?.WebApp;
}

const THEME_STORAGE_KEY = 'wh_theme_v1';

export type ThemeMode = 'light' | 'dark';

export function isInsideTelegram(): boolean {
  const wa = getWebApp();
  return Boolean(wa && (wa.CloudStorage || wa.initDataUnsafe?.user));
}

export function getInitialTheme(): ThemeMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors
  }

  const waScheme = getWebApp()?.colorScheme;
  if (waScheme === 'light' || waScheme === 'dark') {
    return waScheme;
  }

  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }

  return 'light';
}

export function applyThemeClass(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
}

export function setThemePreference(mode: ThemeMode): void {
  applyThemeClass(mode);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function initTelegramApp(): () => void {
  const wa = getWebApp();
  applyThemeClass(getInitialTheme());

  if (!wa) return () => {};

  try {
    wa.ready?.();
    wa.expand?.();
    wa.disableVerticalSwipes?.();
  } catch {
    // Ignore errors on older Telegram clients
  }

  const onThemeChanged = () => {
    // Respect explicit manual override if set; otherwise follow Telegram theme
    try {
      const manual = window.localStorage?.getItem(THEME_STORAGE_KEY);
      if (manual === 'light' || manual === 'dark') return;
    } catch {
      // Ignore
    }
    if (wa.colorScheme === 'light' || wa.colorScheme === 'dark') {
      applyThemeClass(wa.colorScheme);
    }
  };

  wa.onEvent?.('themeChanged', onThemeChanged);
  return () => {
    wa.offEvent?.('themeChanged', onThemeChanged);
  };
}

export function haptic(type: HapticType): void {
  const hf = getWebApp()?.HapticFeedback;
  if (!hf) return;

  try {
    if (type === 'selection') {
      hf.selectionChanged?.();
    } else if (type === 'success' || type === 'error') {
      hf.notificationOccurred?.(type);
    } else {
      hf.impactOccurred?.(type);
    }
  } catch {
    // Safe no-op
  }
}

export function cloudGetItem(key: string): Promise<string | null> {
  const cs = getWebApp()?.CloudStorage;
  if (!cs) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      cs.getItem(key, (err, value) => {
        if (err || value === undefined || value === '') {
          resolve(null);
          return;
        }
        resolve(value);
      });
    } catch {
      resolve(null);
    }
  });
}

export function cloudSetItem(key: string, value: string): Promise<boolean> {
  const cs = getWebApp()?.CloudStorage;
  if (!cs) return Promise.resolve(false);

  return new Promise((resolve) => {
    try {
      cs.setItem(key, value, (err, stored) => {
        resolve(!err && Boolean(stored));
      });
    } catch {
      resolve(false);
    }
  });
}

export function cloudGetKeys(): Promise<string[]> {
  const cs = getWebApp()?.CloudStorage;
  if (!cs) return Promise.resolve([]);

  return new Promise((resolve) => {
    try {
      cs.getKeys((err, keys) => {
        if (err || !Array.isArray(keys)) {
          resolve([]);
          return;
        }
        resolve(keys);
      });
    } catch {
      resolve([]);
    }
  });
}
