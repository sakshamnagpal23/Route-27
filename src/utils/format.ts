import type { Trip } from '../types/travel';
import { cleanAirportCode, getAirportOptions } from './deepLinks';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return inrFormatter.format(Math.round(amount));
}

export function formatCompactINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 2)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  }
  return `${sign}₹${abs}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatRelativeDays(isoDate: string): string {
  const diffDays = getDaysUntil(isoDate);
  if (diffDays === null) return '';
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1) return `In ${diffDays} days`;
  if (diffDays === -1) return 'Yesterday';
  return `${Math.abs(diffDays)} days ago`;
}

export function getDaysUntil(isoDate: string): number | null {
  if (!isoDate) return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatRoute(
  trip: Pick<Trip, 'origin' | 'destinations' | 'isRoundTrip' | 'transportMode'>
): string {
  const isFlight = !trip.transportMode || trip.transportMode === 'flight';
  if (!isFlight) {
    const orig = (trip.origin || 'Delhi').trim();
    const dests = trip.destinations.map((d) => d.trim()).filter(Boolean);
    if (dests.length === 0) return orig;
    if (dests.length === 1 && trip.isRoundTrip) return `${orig} ⇄ ${dests[0]}`;
    if (dests.length === 1) return `${orig} → ${dests[0]}`;
    const chain = [orig, ...dests];
    if (trip.isRoundTrip) chain.push(orig);
    return chain.join(' → ');
  }

  const origin = cleanAirportCode(trip.origin || 'DEL', 'DEL');
  const dests = trip.destinations
    .map((d) => {
      const opts = getAirportOptions(d);
      if (opts.length > 1) return opts.join(' / ');
      if (opts.length === 1) return opts[0];
      return cleanAirportCode(d, '');
    })
    .filter(Boolean);

  if (dests.length === 0) return origin;
  if (dests.length === 1 && trip.isRoundTrip) {
    return `${origin} ⇄ ${dests[0]}`;
  }
  if (dests.length === 1 && !trip.isRoundTrip) {
    return `${origin} → ${dests[0]}`;
  }
  const chain = [origin, ...dests];
  if (trip.isRoundTrip) chain.push(origin);
  return chain.join(' → ');
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getLatestFare(trip: Trip) {
  if (trip.fareLogs.length === 0) return null;
  const sorted = [...trip.fareLogs].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1];
}

export function getLowestFare(trip: Trip) {
  if (trip.fareLogs.length === 0) return null;
  return trip.fareLogs.reduce((min, item) => (item.price < min.price ? item : min), trip.fareLogs[0]);
}

export function getTrackedSpend(trip: Trip): number {
  return trip.expenses.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0);
}

export function getSortedFareLogs(trip: Trip) {
  return [...trip.fareLogs].sort((a, b) => a.date.localeCompare(b.date));
}

export function getCostPerDay(budget: number, days: number): number {
  if (!Number.isFinite(budget) || !days || days <= 0) return 0;
  return Math.round(budget / days);
}

export function formatBackupAge(isoTimestamp?: string): string {
  if (!isoTimestamp) return 'Not backed up yet';
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return 'Not backed up yet';
  const mins = Math.floor((Date.now() - parsed) / 60000);
  if (mins < 2) return 'Backed up just now';
  if (mins < 60) return `Backed up ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Backed up ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Backed up ${days}d ago`;
}

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  nepal: 'NPR',
  oman: 'OMR',
  azerbaijan: 'AZN',
  georgia: 'GEL',
  armenia: 'AMD',
  uzbekistan: 'UZS',
  kazakhstan: 'KZT',
  kyrgyzstan: 'KGS',
  philippines: 'PHP',
  hungary: 'HUF',
  austria: 'EUR',
  czechia: 'CZK',
  'czech republic': 'CZK',
  china: 'CNY',
  japan: 'JPY',
  germany: 'EUR',
  france: 'EUR',
  italy: 'EUR',
  spain: 'EUR',
  portugal: 'EUR',
  greece: 'EUR',
  netherlands: 'EUR',
  usa: 'USD',
  'united states': 'USD',
};

export function getDestinationCurrencyCode(countries: string[]): string | null {
  for (const c of countries) {
    const code = COUNTRY_TO_CURRENCY[c.trim().toLowerCase()];
    if (code) return code;
  }
  return null;
}
