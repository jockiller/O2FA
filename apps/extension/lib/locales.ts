export const SUPPORTED_LOCALES = ['en', 'zh-CN', 'ja', 'ko', 'ru', 'es', 'fr', 'de', 'pt-BR'] as const;

export type Locale = typeof SUPPORTED_LOCALES[number];
export type LanguagePreference = 'auto' | Locale;

export const LANGUAGE_OPTIONS: ReadonlyArray<{ value: Locale; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'zh-CN', label: '简体中文' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
  { value: 'ru', label: 'Русский' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
];

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || SUPPORTED_LOCALES.some((locale) => locale === value);
}

export function localeFromLanguageTag(language = 'en'): Locale {
  const normalized = language.trim().toLowerCase();
  if (normalized.startsWith('zh')) return 'zh-CN';
  if (normalized.startsWith('pt')) return 'pt-BR';
  const primary = normalized.split('-')[0];
  return SUPPORTED_LOCALES.find((locale) => locale.toLowerCase() === primary) ?? 'en';
}
