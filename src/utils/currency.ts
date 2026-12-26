export interface CurrencyMeta {
  code: string;
  symbol: string;
  label: string;
  locale: string;
  market: string; // Skyscanner market code
  skyLocale: string; // Skyscanner locale
  defaultOrigin: string;
  rateToINR: number; // rough offline baseline for starter conversion
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee', locale: 'en-IN', market: 'IN', skyLocale: 'en-IN', defaultOrigin: 'DEL', rateToINR: 1 },
  { code: 'HKD', symbol: 'HK$', label: 'Hong Kong Dollar', locale: 'en-HK', market: 'HK', skyLocale: 'en-GB', defaultOrigin: 'HKG', rateToINR: 10.9 },
  { code: 'USD', symbol: '$', label: 'US Dollar', locale: 'en-US', market: 'US', skyLocale: 'en-US', defaultOrigin: 'JFK', rateToINR: 85.0 },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar', locale: 'en-SG', market: 'SG', skyLocale: 'en-GB', defaultOrigin: 'SIN', rateToINR: 63.5 },
  { code: 'GBP', symbol: '£', label: 'British Pound', locale: 'en-GB', market: 'UK', skyLocale: 'en-GB', defaultOrigin: 'LHR', rateToINR: 107.0 },
  { code: 'EUR', symbol: '€', label: 'Euro', locale: 'en-IE', market: 'DE', skyLocale: 'en-GB', defaultOrigin: 'FRA', rateToINR: 92.0 },
  { code: 'AED', symbol: 'AED', label: 'UAE Dirham', locale: 'en-AE', market: 'AE', skyLocale: 'en-GB', defaultOrigin: 'DXB', rateToINR: 23.1 },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen', locale: 'ja-JP', market: 'JP', skyLocale: 'en-GB', defaultOrigin: 'TYO', rateToINR: 0.56 },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar', locale: 'en-AU', market: 'AU', skyLocale: 'en-GB', defaultOrigin: 'SYD', rateToINR: 54.0 },
  { code: 'CAD', symbol: 'C$', label: 'Canadian Dollar', locale: 'en-CA', market: 'CA', skyLocale: 'en-US', defaultOrigin: 'YYZ', rateToINR: 60.5 },
  { code: 'THB', symbol: '฿', label: 'Thai Baht', locale: 'th-TH', market: 'TH', skyLocale: 'en-GB', defaultOrigin: 'BKK', rateToINR: 2.45 },
];

export function getCurrencyMeta(code?: string): CurrencyMeta {
  const upper = (code || 'INR').toUpperCase();
  return SUPPORTED_CURRENCIES.find((c) => c.code === upper) || SUPPORTED_CURRENCIES[0];
}

let activeCurrencyCode = 'INR';
let cachedFormatter: Intl.NumberFormat | null = null;
let cachedForCode = '';

export function setActiveCurrency(code: string): void {
  const meta = getCurrencyMeta(code);
  activeCurrencyCode = meta.code;
  if (cachedForCode !== meta.code) {
    cachedFormatter = new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      maximumFractionDigits: 0,
    });
    cachedForCode = meta.code;
  }
}

export function getActiveCurrency(): CurrencyMeta {
  return getCurrencyMeta(activeCurrencyCode);
}

export function formatMoney(amount: number, overrideCode?: string): string {
  if (!Number.isFinite(amount)) {
    return `${getCurrencyMeta(overrideCode || activeCurrencyCode).symbol}0`;
  }
  if (overrideCode && overrideCode.toUpperCase() !== activeCurrencyCode) {
    const meta = getCurrencyMeta(overrideCode);
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      maximumFractionDigits: 0,
    }).format(Math.round(amount));
  }
  if (!cachedFormatter || cachedForCode !== activeCurrencyCode) {
    setActiveCurrency(activeCurrencyCode);
  }
  return cachedFormatter!.format(Math.round(amount));
}

export function formatCompactMoney(amount: number, overrideCode?: string): string {
  if (!Number.isFinite(amount)) {
    return `${getCurrencyMeta(overrideCode || activeCurrencyCode).symbol}0`;
  }
  const meta = getCurrencyMeta(overrideCode || activeCurrencyCode);
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  const sym = meta.code === 'AED' ? 'AED ' : meta.symbol;

  if (meta.code === 'INR') {
    if (abs >= 100000) {
      return `${sign}${sym}${(abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 2)}L`;
    }
    if (abs >= 1000) {
      return `${sign}${sym}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
    }
    return `${sign}${sym}${abs}`;
  }

  if (abs >= 1_000_000) {
    return `${sign}${sym}${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (abs >= 1000) {
    return `${sign}${sym}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  }
  return `${sign}${sym}${abs}`;
}
