import type {
  AppState,
  CurrencyRate,
  DayLog,
  DaySpotType,
  ExpenseCategory,
  ExpenseItem,
  FareLog,
  SplitExpense,
  SplitSettlement,
  Trip,
  TripSplit,
} from '../types/travel';
import { BIR_NYE_TRIP, createStarterState, DEFAULT_CURRENCY_RATES } from '../data/starterData';
import { cleanAirportCode } from './deepLinks';
import { syncSplitShareIntoTrip } from './splitMath';

export const STORAGE_KEY = 'route27_state_v1';

const VALID_CATEGORIES = new Set<ExpenseCategory>([
  'flights',
  'stays',
  'transit',
  'food',
  'visas',
  'activities',
  'other',
]);

function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toPositiveOrZero(value: unknown, fallback = 0): number {
  return Math.max(0, toFiniteNumber(value, fallback));
}

function quarantineCorruptRaw(raw: string): void {
  try {
    localStorage.setItem(`route27_state_corrupt_${Date.now()}`, raw);
  } catch {
    // Ignore quota failure when saving corrupt backup copy
  }
}

export function loadState(): AppState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createStarterState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.trips)) {
      quarantineCorruptRaw(raw);
      return createStarterState();
    }

    const trips: Trip[] = [];
    parsed.trips.forEach((entry, index) => {
      try {
        trips.push(normalizeTrip(entry, index));
      } catch {
        // Skip only malformed trip instead of wiping everything
      }
    });

    if (trips.length === 0 && parsed.trips.length > 0) {
      quarantineCorruptRaw(raw);
      return createStarterState();
    }

    // One-time non-destructive addition/upgrade of Bir NYE trip for existing users
    const birFlagKey = 'route27_added_bir_v1';
    try {
      const existingBirIdx = trips.findIndex((t) => t.id === BIR_NYE_TRIP.id);
      if (existingBirIdx === -1 && !localStorage.getItem(birFlagKey)) {
        trips.unshift(BIR_NYE_TRIP);
        localStorage.setItem(birFlagKey, '1');
      } else if (existingBirIdx !== -1 && trips[existingBirIdx].transportMode === 'flight' && trips[existingBirIdx].destinations[0] === 'DHM') {
        trips[existingBirIdx] = {
          ...trips[existingBirIdx],
          transportMode: 'bus',
          origin: 'Delhi',
          destinations: ['Bir'],
          targetFare: Math.round(4915 / 3),
        };
      }
      // One-time enable auto-sync for Bir NYE so group bills flow into Trip Budget automatically
      const birSyncFlagKey = 'route27_bir_autosync_v1';
      const birNowIdx = trips.findIndex((t) => t.id === BIR_NYE_TRIP.id);
      if (birNowIdx !== -1 && trips[birNowIdx].split && !localStorage.getItem(birSyncFlagKey)) {
        const nextSplit = { ...trips[birNowIdx].split!, autoSyncToBudget: true };
        trips[birNowIdx] = syncSplitShareIntoTrip(trips[birNowIdx], nextSplit);
        localStorage.setItem(birSyncFlagKey, '1');
      }
      // One-time seed Day 1 & Day 2 journal for Bir NYE
      const birJournalFlagKey = 'route27_bir_journal_v1';
      if (birNowIdx !== -1 && !trips[birNowIdx].journal?.length && !localStorage.getItem(birJournalFlagKey)) {
        trips[birNowIdx] = {
          ...trips[birNowIdx],
          journal: BIR_NYE_TRIP.journal,
        };
        localStorage.setItem(birJournalFlagKey, '1');
      }
    } catch {
      // Ignore storage error
    }

    return {
      version: 2,
      defaultOrigin:
        typeof parsed.defaultOrigin === 'string' && parsed.defaultOrigin.trim()
          ? parsed.defaultOrigin.trim().toUpperCase()
          : 'DEL',
      trips,
      globalChecklist: Array.isArray(parsed.globalChecklist) ? parsed.globalChecklist : [],
      installBannerDismissed: Boolean(parsed.installBannerDismissed),
      lastUpdated: typeof parsed.lastUpdated === 'string' ? parsed.lastUpdated : new Date().toISOString(),
      lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : undefined,
      currencyRates: normalizeCurrencyRates(parsed.currencyRates),
    };
  } catch {
    if (raw) {
      quarantineCorruptRaw(raw);
    }
    return createStarterState();
  }
}

export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function normalizeCurrencyRates(raw: unknown): CurrencyRate[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CURRENCY_RATES;
  const valid = raw
    .filter((item): item is CurrencyRate => Boolean(item && typeof item === 'object' && typeof item.code === 'string'))
    .map((item) => ({
      code: item.code.toUpperCase(),
      name: typeof item.name === 'string' ? item.name : item.code.toUpperCase(),
      rateToINR: Math.max(0.0001, toFiniteNumber(item.rateToINR, 1)),
    }));
  return valid.length > 0 ? valid : DEFAULT_CURRENCY_RATES;
}

function normalizeFareLogs(raw: unknown): FareLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l): l is Partial<FareLog> => Boolean(l && typeof l === 'object'))
    .map((l, idx) => ({
      id: typeof l.id === 'string' && l.id ? l.id : `fare_${idx}_${Date.now()}`,
      price: toPositiveOrZero(l.price, 0),
      date: typeof l.date === 'string' ? l.date : new Date().toISOString().slice(0, 10),
      airline: typeof l.airline === 'string' ? l.airline : 'Mixed Airlines',
      stops: typeof l.stops === 'string' ? l.stops : '1 stop',
      notes: typeof l.notes === 'string' ? l.notes : undefined,
      isSample: Boolean(l.isSample),
    }))
    .filter((l) => l.price > 0);
}

function normalizeExpenses(raw: unknown): ExpenseItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Partial<ExpenseItem> => Boolean(e && typeof e === 'object'))
    .map((e, idx) => ({
      id: typeof e.id === 'string' && e.id ? e.id : `exp_${idx}_${Date.now()}`,
      title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : 'Expense',
      amount: toPositiveOrZero(e.amount, 0),
      category:
        typeof e.category === 'string' && VALID_CATEGORIES.has(e.category as ExpenseCategory)
          ? (e.category as ExpenseCategory)
          : 'other',
      date: typeof e.date === 'string' ? e.date : new Date().toISOString().slice(0, 10),
    }))
    .filter((e) => e.amount > 0);
}

function normalizeSplit(raw: unknown): TripSplit | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<TripSplit>;
  const members = Array.isArray(obj.members)
    ? obj.members
        .filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string' && m.name.trim())
        .map((m) => ({ id: m.id, name: m.name.trim() }))
    : [];
  const memberIds = new Set(members.map((m) => m.id));

  const expenses: SplitExpense[] = Array.isArray(obj.expenses)
    ? obj.expenses
        .filter((e) => e && typeof e === 'object')
        .map((e, idx) => {
          const exactShares: Record<string, number> = {};
          if (e.exactShares && typeof e.exactShares === 'object') {
            for (const [k, v] of Object.entries(e.exactShares)) {
              const num = toPositiveOrZero(v, 0);
              if (num > 0) exactShares[k] = num;
            }
          }
          const participantIds = Array.isArray(e.participantIds)
            ? e.participantIds.filter((id): id is string => typeof id === 'string' && memberIds.has(id))
            : [];
          return {
            id: typeof e.id === 'string' && e.id ? e.id : `sp_${idx}_${Date.now()}`,
            title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : 'Shared Expense',
            amount: toPositiveOrZero(e.amount, 0),
            category:
              typeof e.category === 'string' && VALID_CATEGORIES.has(e.category as ExpenseCategory)
                ? (e.category as ExpenseCategory)
                : 'other',
            date: typeof e.date === 'string' ? e.date : new Date().toISOString().slice(0, 10),
            paidBy: typeof e.paidBy === 'string' ? e.paidBy : members[0]?.id || '',
            splitMode: (e.splitMode === 'exact' ? 'exact' : 'equal') as 'equal' | 'exact',
            participantIds,
            exactShares: e.splitMode === 'exact' ? exactShares : undefined,
            notes: typeof e.notes === 'string' ? e.notes : undefined,
          };
        })
        .filter((e) => e.amount > 0 && memberIds.has(e.paidBy))
    : [];

  const settlements: SplitSettlement[] = Array.isArray(obj.settlements)
    ? obj.settlements
        .filter((s) => s && typeof s === 'object')
        .map((s, idx) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `stl_${idx}_${Date.now()}`,
          fromId: typeof s.fromId === 'string' ? s.fromId : '',
          toId: typeof s.toId === 'string' ? s.toId : '',
          amount: toPositiveOrZero(s.amount, 0),
          date: typeof s.date === 'string' ? s.date : new Date().toISOString().slice(0, 10),
          note: typeof s.note === 'string' ? s.note : undefined,
        }))
        .filter((s) => s.amount > 0 && memberIds.has(s.fromId) && memberIds.has(s.toId) && s.fromId !== s.toId)
    : [];

  return {
    members,
    expenses,
    settlements,
    autoSyncToBudget: Boolean(obj.autoSyncToBudget),
  };
}

function normalizeJournal(raw: unknown): DayLog[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const validTypes = new Set<DaySpotType>(['visit', 'eat', 'todo', 'stay']);
  return raw
    .filter((d): d is Partial<DayLog> => Boolean(d && typeof d === 'object'))
    .map((d, idx) => ({
      id: typeof d.id === 'string' && d.id ? d.id : `day_${idx}_${Date.now()}`,
      dayNumber: Math.max(1, Math.round(toFiniteNumber(d.dayNumber, idx + 1))),
      date: typeof d.date === 'string' ? d.date : undefined,
      title: typeof d.title === 'string' ? d.title : undefined,
      highlight: typeof d.highlight === 'string' ? d.highlight : undefined,
      spots: Array.isArray(d.spots)
        ? d.spots
            .filter((s) => s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim())
            .map((s, sIdx) => ({
              id: typeof s.id === 'string' && s.id ? s.id : `spt_${sIdx}_${Date.now()}`,
              name: s.name.trim(),
              type:
                typeof s.type === 'string' && validTypes.has(s.type as DaySpotType)
                  ? (s.type as DaySpotType)
                  : 'visit',
              done: Boolean(s.done),
            }))
        : [],
    }));
}

function migrateLegDates(
  rawLegDates: Record<string, string> | undefined,
  origin: string,
  destinations: string[],
  isRoundTrip: boolean
): Record<string, string> | undefined {
  if (!rawLegDates || typeof rawLegDates !== 'object') return undefined;
  const orig = cleanAirportCode(origin || 'DEL', 'DEL');
  const destCodes = destinations.map((d) => cleanAirportCode(d, 'KTM')).filter(Boolean);
  const chain = isRoundTrip ? [orig, ...destCodes, orig] : [orig, ...destCodes];
  const migrated: Record<string, string> = {};

  for (let i = 0; i < chain.length - 1; i++) {
    const idxKey = String(i);
    const legacyKey = `${chain[i]}-${chain[i + 1]}`;
    if (typeof rawLegDates[idxKey] === 'string' && rawLegDates[idxKey]) {
      migrated[idxKey] = rawLegDates[idxKey];
    } else if (typeof rawLegDates[legacyKey] === 'string' && rawLegDates[legacyKey]) {
      migrated[idxKey] = rawLegDates[legacyKey];
    }
  }

  return Object.keys(migrated).length > 0 ? migrated : undefined;
}

export function normalizeTrip(trip: Partial<Trip>, index: number): Trip {
  if (!trip || typeof trip !== 'object') {
    throw new Error('Invalid trip entry');
  }
  const origin = (typeof trip.origin === 'string' && trip.origin.trim() ? trip.origin : 'DEL').toUpperCase();
  const destinations = Array.isArray(trip.destinations)
    ? trip.destinations.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
    : [];
  const isRoundTrip = trip.isRoundTrip !== false;

  const countries = Array.isArray(trip.countries)
    ? trip.countries.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];
  const inferredDomestic =
    countries.length > 0 && countries.every((c) => c.trim().toLowerCase() === 'india');
  const scope =
    trip.scope === 'domestic' || trip.scope === 'international'
      ? trip.scope
      : inferredDomestic
        ? 'domestic'
        : 'international';

  const transportMode =
    trip.transportMode === 'bus' ||
    trip.transportMode === 'train' ||
    trip.transportMode === 'road' ||
    trip.transportMode === 'flight'
      ? trip.transportMode
      : 'flight';

  return {
    id: typeof trip.id === 'string' && trip.id ? trip.id : `trip_${index}_${Date.now()}`,
    title: typeof trip.title === 'string' && trip.title.trim() ? trip.title.trim() : 'Untitled Trip',
    scope,
    transportMode,
    countries,
    origin,
    destinations,
    isRoundTrip,
    travelWindow: typeof trip.travelWindow === 'string' && trip.travelWindow ? trip.travelWindow : '2027',
    departDate: typeof trip.departDate === 'string' && trip.departDate ? trip.departDate : '2027-01-15',
    returnDate: typeof trip.returnDate === 'string' && trip.returnDate ? trip.returnDate : '2027-01-22',
    days: Math.max(1, Math.round(toFiniteNumber(trip.days, 7))),
    targetFare: Math.round(toPositiveOrZero(trip.targetFare, 0)),
    budget: Math.round(toPositiveOrZero(trip.budget, 0)),
    visaNote: typeof trip.visaNote === 'string' ? trip.visaNote : '',
    highlights: typeof trip.highlights === 'string' ? trip.highlights : '',
    status:
      trip.status === 'watching' || trip.status === 'booked' || trip.status === 'completed'
        ? trip.status
        : 'planning',
    fareLogs: normalizeFareLogs(trip.fareLogs),
    checklist: Array.isArray(trip.checklist) ? trip.checklist : [],
    expenses: normalizeExpenses(trip.expenses),
    legDates: migrateLegDates(trip.legDates, origin, destinations, isRoundTrip),
    links: Array.isArray(trip.links) ? trip.links : [],
    split: normalizeSplit(trip.split),
    journal: normalizeJournal(trip.journal),
  };
}

export function exportStateAsJSON(state: AppState): void {
  const payload = JSON.stringify(state, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `route-27-backup-${dateStamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareBackupJSON(state: AppState): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const payload = JSON.stringify(state, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `route-27-backup-${dateStamp}.json`;
  const file = new File([payload], fileName, { type: 'application/json' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: 'Route 27 Travel Backup',
        text: `Route 27 backup (${dateStamp})`,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      throw err;
    }
  }

  exportStateAsJSON(state);
  return 'downloaded';
}

export function validateAndParseImport(rawText: string): AppState {
  const parsed = JSON.parse(rawText) as Partial<AppState>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must be a valid JSON object.');
  }
  if (!Array.isArray(parsed.trips)) {
    throw new Error('Backup JSON is missing the "trips" list.');
  }

  const trips: Trip[] = [];
  parsed.trips.forEach((entry, index) => {
    try {
      trips.push(normalizeTrip(entry, index));
    } catch {
      // Skip malformed entry
    }
  });

  return {
    version: 2,
    defaultOrigin:
      typeof parsed.defaultOrigin === 'string' && parsed.defaultOrigin.trim()
        ? parsed.defaultOrigin.trim().toUpperCase()
        : 'DEL',
    trips,
    globalChecklist: Array.isArray(parsed.globalChecklist) ? parsed.globalChecklist : [],
    installBannerDismissed: Boolean(parsed.installBannerDismissed),
    lastUpdated: new Date().toISOString(),
    // Preserve imported backup timestamp or leave undefined (never fake "just now")
    lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : undefined,
    currencyRates: normalizeCurrencyRates(parsed.currencyRates),
  };
}
