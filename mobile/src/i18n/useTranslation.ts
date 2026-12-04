import { useCallback } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { AppLanguage, SUPPORTED_LANGUAGES, translations } from './translations';

type TranslationDict = (typeof translations)[AppLanguage];

function resolvePath(obj: unknown, path: string): string {
  const parts = path.split('.');
  let current: any = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return path;
    }
  }
  return typeof current === 'string' ? current : path;
}

export const useTranslation = () => {
  const language = useSelector((state: RootState) => state.settings.language);
  const dict: TranslationDict = translations[language] || translations.en;

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      let text = resolvePath(dict, key);
      if (params) {
        for (const [paramKey, value] of Object.entries(params)) {
          text = text.replace(`{${paramKey}}`, String(value));
        }
      }
      return text;
    },
    [dict]
  );

  return {
    t,
    language,
    languages: SUPPORTED_LANGUAGES,
  };
};
