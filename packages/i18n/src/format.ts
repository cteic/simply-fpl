import type { SupportedLocale } from './locale-registry';

const INTL_LOCALE: Record<SupportedLocale, string> = {
  en: 'en-GB',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ja: 'ja-JP',
};

export function formatNumber(
  value: number,
  locale: SupportedLocale,
  fractionDigits?: number
): string {
  const options =
    fractionDigits === undefined
      ? undefined
      : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits };
  return new Intl.NumberFormat(INTL_LOCALE[locale], options).format(value);
}

function englishOrdinalSuffix(value: number): string {
  const lastTwo = Math.abs(value) % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'th';
  const last = lastTwo % 10;
  if (last === 1) return 'st';
  if (last === 2) return 'nd';
  if (last === 3) return 'rd';
  return 'th';
}

function ordinalSuffix(value: number, locale: SupportedLocale): string {
  if (locale === 'en') return englishOrdinalSuffix(value);
  if (locale === 'fr') return Math.abs(value) === 1 ? 'er' : 'e';
  if (locale === 'de') return '.';
  if (locale === 'es') return '.º';
  return '';
}

export function formatOrdinal(value: number, locale: SupportedLocale): string {
  return `${value}${ordinalSuffix(value, locale)}`;
}

export function formatDate(
  date: Date,
  locale: SupportedLocale,
  options?: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], options).format(date);
}

export function formatRelativeTime(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  locale: SupportedLocale
): string {
  return new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: 'auto' }).format(value, unit);
}
