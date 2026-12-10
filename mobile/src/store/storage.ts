import { requireOptionalNativeModule } from 'expo';
import { AppLanguage, SUPPORTED_LANGUAGES } from '../i18n/translations';
import { ThemeMode } from '../theme/colors';
import { TVProtocol } from '../api/tv/types';

const SETTINGS_FILENAME = 'teleremo_settings_v1.json';

export interface PersistedSettings {
  language?: AppLanguage;
  theme?: ThemeMode;
  serverIp?: string;
  savedTokens?: Record<string, string>;
  tvIp?: string;
  tvProtocol?: TVProtocol | '';
}

interface LegacyFileSystemModule {
  documentDirectory: string | null;
  getInfoAsync?: (fileUri: string, options?: Record<string, unknown>) => Promise<{ exists: boolean }>;
  readAsStringAsync?: (fileUri: string, options?: Record<string, unknown>) => Promise<string>;
  writeAsStringAsync?: (
    fileUri: string,
    contents: string,
    options?: Record<string, unknown>
  ) => Promise<void>;
}

function getFileSystemTarget(): { fs: LegacyFileSystemModule; uri: string } | null {
  try {
    const fs = requireOptionalNativeModule<LegacyFileSystemModule>('ExponentFileSystem');
    if (
      !fs ||
      !fs.documentDirectory ||
      typeof fs.readAsStringAsync !== 'function' ||
      typeof fs.writeAsStringAsync !== 'function'
    ) {
      return null;
    }
    const baseDir = fs.documentDirectory.replace(/\/*$/, '') + '/';
    return { fs, uri: `${baseDir}${SETTINGS_FILENAME}` };
  } catch {
    return null;
  }
}

const VALID_LANGS = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

export async function loadPersistedSettings(): Promise<PersistedSettings> {
  const target = getFileSystemTarget();
  if (!target) return {};

  try {
    if (typeof target.fs.getInfoAsync === 'function') {
      const info = await target.fs.getInfoAsync(target.uri, {});
      if (!info?.exists) return {};
    }

    const raw = await target.fs.readAsStringAsync!(target.uri, {});
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const result: PersistedSettings = {};
    if (typeof parsed.language === 'string' && VALID_LANGS.has(parsed.language as AppLanguage)) {
      result.language = parsed.language as AppLanguage;
    }
    if (parsed.theme === 'light' || parsed.theme === 'dark') {
      result.theme = parsed.theme;
    }
    if (typeof parsed.serverIp === 'string') {
      result.serverIp = parsed.serverIp;
    }
    if (parsed.savedTokens && typeof parsed.savedTokens === 'object') {
      result.savedTokens = parsed.savedTokens;
    }
    if (typeof parsed.tvIp === 'string') {
      result.tvIp = parsed.tvIp;
    }
    if (
      parsed.tvProtocol === '' ||
      parsed.tvProtocol === 'samsung' ||
      parsed.tvProtocol === 'samsung_encrypted' ||
      parsed.tvProtocol === 'samsung_legacy' ||
      parsed.tvProtocol === 'lg' ||
      parsed.tvProtocol === 'androidtv' ||
      parsed.tvProtocol === 'roku'
    ) {
      result.tvProtocol = parsed.tvProtocol;
    }
    return result;
  } catch {
    return {};
  }
}

export async function savePersistedSettings(data: PersistedSettings): Promise<void> {
  const target = getFileSystemTarget();
  if (!target) return;

  try {
    await target.fs.writeAsStringAsync!(target.uri, JSON.stringify(data), {});
  } catch {
    // Ignore write errors
  }
}
