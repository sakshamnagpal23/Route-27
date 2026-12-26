export type TripStatus = 'planning' | 'watching' | 'booked' | 'completed';

export type TripScope = 'international' | 'domestic';

export type TransportMode = 'flight' | 'bus' | 'train' | 'road';

export type FlightCabin = 'economy' | 'premium' | 'business' | 'first';

export interface FlightTaken {
  id: string;
  airline: string;
  flightNumber: string; // e.g., CX 695
  from: string; // IATA
  to: string; // IATA
  date: string; // YYYY-MM-DD
  price: number; // in user's home currency
  seat?: string;
  cabin?: FlightCabin;
  bookingRef?: string;
  notes?: string;
}

export type ExpenseCategory =
  | 'flights'
  | 'stays'
  | 'transit'
  | 'food'
  | 'visas'
  | 'activities'
  | 'other';

export interface FareLog {
  id: string;
  price: number;
  date: string; // YYYY-MM-DD
  airline: string;
  stops: string;
  notes?: string;
  isSample?: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  category?: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
}

export interface TripLink {
  id: string;
  label: string;
  url: string;
}

export type DaySpotType = 'visit' | 'eat' | 'todo' | 'stay';

export interface DaySpot {
  id: string;
  name: string;
  type: DaySpotType;
  done: boolean;
}

export interface DayLog {
  id: string;
  dayNumber: number;
  date?: string; // YYYY-MM-DD
  title?: string;
  highlight?: string;
  spots: DaySpot[];
}

// Group Expense Splitter (Splitwise / GPay Groups style)
export interface SplitMember {
  id: string;
  name: string;
}

export type SplitMode = 'equal' | 'exact';

export interface SplitExpense {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  paidBy: string; // memberId
  splitMode: SplitMode;
  participantIds: string[]; // memberIds included in equal split
  exactShares?: Record<string, number>; // memberId -> INR amount (when splitMode === 'exact')
  notes?: string;
}

export interface SplitSettlement {
  id: string;
  fromId: string; // debtor memberId
  toId: string; // creditor memberId
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface TripSplit {
  members: SplitMember[];
  expenses: SplitExpense[];
  settlements: SplitSettlement[];
  autoSyncToBudget?: boolean;
  sharedSplitCode?: string;
  sharedSplitVersion?: number;
}

export interface Trip {
  id: string;
  title: string;
  scope?: TripScope; // defaults to 'international' for backward compatibility
  transportMode?: TransportMode; // defaults to 'flight'
  countries: string[];
  origin: string;
  destinations: string[];
  isRoundTrip: boolean;
  travelWindow: string;
  departDate: string; // YYYY-MM-DD
  returnDate: string; // YYYY-MM-DD
  days: number;
  targetFare: number;
  budget: number;
  visaNote: string;
  highlights: string;
  status: TripStatus;
  fareLogs: FareLog[];
  checklist: ChecklistItem[];
  expenses: ExpenseItem[];
  legDates?: Record<string, string>; // key: leg index string ("0", "1", ...) -> YYYY-MM-DD
  links?: TripLink[];
  split?: TripSplit;
  journal?: DayLog[];
}

export interface CurrencyRate {
  code: string;
  name: string;
  rateToINR: number; // 1 unit of foreign currency = rateToINR INR
}

export interface AppState {
  version: number;
  defaultOrigin: string;
  defaultCurrency: string; // e.g. 'INR', 'HKD', 'USD'
  profileName?: string;
  onboardingCompleted: boolean;
  trips: Trip[];
  flightsTaken: FlightTaken[];
  globalChecklist: ChecklistItem[];
  installBannerDismissed: boolean;
  lastUpdated: string;
  lastBackupAt?: string;
  currencyRates: CurrencyRate[];
}

export type ActiveTab = 'itinerary' | 'flights' | 'checklists' | 'budget';
