import en from './en.json';
import bn from './bn.json';

export type Locale = 'en' | 'bn';
export type TranslationKey = keyof typeof en;

const dictionaries: Record<Locale, Record<string, string>> = {
  en,
  bn,
};

export function isLocale(value: string | undefined): value is Locale {
  return value === 'en' || value === 'bn';
}

export function t(
  locale: Locale,
  key: TranslationKey | string,
  params?: Record<string, string | number>
): string {
  const dict = dictionaries[locale] ?? dictionaries.en;
  let template = dict[key] ?? dictionaries.en[key] ?? key;
  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      template = template.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }
  return template;
}

export function getAllKeys(locale: Locale): string[] {
  return Object.keys(dictionaries[locale]).sort();
}

export { en, bn };
