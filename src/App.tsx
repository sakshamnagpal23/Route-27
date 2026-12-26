import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Cloud,
  Compass,
  Plane,
  Plus,
  RefreshCw,
  Settings,
  Wallet,
} from 'lucide-react';
import type {
  ActiveTab,
  AppState,
  DayLog,
  ExpenseItem,
  FareLog,
  FlightTaken,
  Trip,
  TripSplit,
} from './types/travel';
import { createBlankState, createStarterState } from './data/starterData';
import { loadState, normalizeState, saveState } from './utils/storage';
import { getCurrencyMeta, setActiveCurrency } from './utils/currency';
import {
  fetchCurrentSession,
  logoutAccount,
  pushCloudState,
  type AuthResponse,
  type CloudUser,
} from './utils/api';
import { generateId, getTodayISO } from './utils/format';
import { getSplitSyncExpenseId, syncSplitShareIntoTrip } from './utils/splitMath';
import { downloadTripIcs } from './utils/calendar';
import { copyShareTripUrl, parseSharedTripFromHash } from './utils/shareTrip';
import { InstallBanner } from './components/InstallBanner';
import { ItineraryTab } from './components/ItineraryTab';
import { FlightsTab } from './components/FlightsTab';
import { ChecklistsTab } from './components/ChecklistsTab';
import { BudgetTab } from './components/BudgetTab';
import { TripFormModal } from './components/TripFormModal';
import { SettingsDrawer, type ThemePreference } from './components/SettingsDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SharedTripModal } from './components/SharedTripModal';
import { OnboardingModal } from './components/OnboardingModal';
import { AuthModal } from './components/AuthModal';
import { SharedSplitModal } from './components/SharedSplitModal';

const THEME_KEY = 'route27_theme';

function loadThemePreference(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore storage error
  }
  return 'light';
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'itinerary', label: 'Itinerary', icon: Compass },
  { id: 'flights', label: 'Flights', icon: Plane },
  { id: 'checklists', label: 'Checklists', icon: CheckSquare },
  { id: 'budget', label: 'Budget', icon: Wallet },
];

function mergeLocalWithCloud(local: AppState, cloud: AppState): { merged: AppState; addedLocalItems: number } {
  const cloudTripIds = new Set(cloud.trips.map((t) => t.id));
  const missingLocalTrips = local.trips.filter((t) => !cloudTripIds.has(t.id));

  const cloudFlightIds = new Set(cloud.flightsTaken.map((f) => f.id));
  const missingLocalFlights = local.flightsTaken.filter((f) => !cloudFlightIds.has(f.id));

  const addedLocalItems = missingLocalTrips.length + missingLocalFlights.length;
  if (addedLocalItems === 0) {
    return { merged: cloud, addedLocalItems: 0 };
  }

  return {
    merged: {
      ...cloud,
      trips: [...missingLocalTrips, ...cloud.trips],
      flightsTaken: [...missingLocalFlights, ...cloud.flightsTaken],
      lastUpdated: new Date().toISOString(),
    },
    addedLocalItems,
  };
}

export function App() {
  const [state, setState] = useState<AppState>(() => {
    const loaded = loadState();
    setActiveCurrency(loaded.defaultCurrency);
    return loaded;
  });

  // Keep active currency synced before any child renders formatted money
  setActiveCurrency(state.defaultCurrency);
  const activeCurrencyMeta = getCurrencyMeta(state.defaultCurrency);

  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [saveFailed, setSaveFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [tripToDelete, setTripToDelete] = useState<Trip | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmStartFreshOpen, setConfirmStartFreshOpen] = useState(false);
  const [sharedTripPreview, setSharedTripPreview] = useState<Trip | null>(null);
  const [sharedSplitCode, setSharedSplitCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('split');
      return code && /^[a-zA-Z0-9_-]{8,40}$/.test(code) ? code : null;
    } catch {
      return null;
    }
  });
  const [focusFlightTripId, setFocusFlightTripId] = useState<string | null>(null);
  const [focusChecklistTripId, setFocusChecklistTripId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);

  const skipNextCloudPushRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  // Apply theme preference to root element
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = theme;
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  // Check URL hash for read-only shared trip link (#trip=...)
  useEffect(() => {
    const checkHash = () => {
      const parsed = parseSharedTripFromHash(window.location.hash);
      if (parsed) {
        setSharedTripPreview(parsed);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Auto-check existing cloud session once on mount
  useEffect(() => {
    let active = true;
    fetchCurrentSession().then((session) => {
      if (!active || !session?.user) return;
      setCloudUser(session.user);
      if (session.state) {
        const cloudNormalized = normalizeState(session.state);
        const cloudTime = Date.parse(session.updatedAt || cloudNormalized.lastUpdated || '');
        const localTime = Date.parse(state.lastUpdated || '');
        if (
          !state.onboardingCompleted ||
          (Number.isFinite(cloudTime) && (!Number.isFinite(localTime) || cloudTime > localTime))
        ) {
          skipNextCloudPushRef.current = true;
          setState(cloudNormalized);
        }
      }
      setSyncStatus('synced');
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save to localStorage on every state update and surface failures
  useEffect(() => {
    const ok = saveState(state);
    setSaveFailed(!ok);
  }, [state]);

  // Debounced cloud sync when signed in
  useEffect(() => {
    if (!cloudUser) return;
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      setSyncStatus('syncing');
      pushCloudState(state)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }, 1200);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, cloudUser]);

  // Listen for service worker update notifications
  useEffect(() => {
    const onSwUpdate = (event: Event) => {
      const custom = event as CustomEvent<ServiceWorker>;
      if (custom.detail) {
        setSwWaitingWorker(custom.detail);
      }
    };
    window.addEventListener('route27-sw-update', onSwUpdate);
    return () => window.removeEventListener('route27-sw-update', onSwUpdate);
  }, []);

  // Ephemeral toast timer
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => ({
      ...updater(prev),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  // Onboarding
  const handleCompleteOnboarding = (options: {
    name: string;
    homeAirport: string;
    currency: string;
    includeSamples: boolean;
  }) => {
    setActiveCurrency(options.currency);
    const fresh = createBlankState({
      profileName: options.name,
      defaultOrigin: options.homeAirport,
      defaultCurrency: options.currency,
      includeSampleTrips: options.includeSamples,
      onboardingCompleted: true,
    });
    setState(fresh);
    showToast(`Welcome${options.name ? `, ${options.name}` : ''}! Home set to ${options.homeAirport}`);
  };

  // Cloud Auth handlers
  const handleAuthenticated = (
    res: AuthResponse,
    mode: 'login' | 'register',
    uploadedLocal: boolean
  ) => {
    setCloudUser(res.user);
    setAuthModalOpen(false);
    setSyncStatus('synced');

    if (mode === 'login' && res.state) {
      const cloudNormalized = normalizeState(res.state);
      const { merged, addedLocalItems } = mergeLocalWithCloud(state, cloudNormalized);
      if (addedLocalItems > 0) {
        // Keep unique local trips/flights (like Bir) and sync the merged state back to cloud
        setState(merged);
        showToast(`Signed in & merged ${addedLocalItems} local item${addedLocalItems === 1 ? '' : 's'}`);
      } else {
        skipNextCloudPushRef.current = true;
        setState(cloudNormalized);
        showToast(`Signed in as ${res.user.name}`);
      }
    } else if (mode === 'login') {
      // Cloud account had no saved state yet -> keep local data and sync it up
      updateState((prev) => ({
        ...prev,
        profileName: res.user.name,
        onboardingCompleted: true,
      }));
      showToast(`Signed in & uploaded local data`);
    } else {
      updateState((prev) => ({
        ...prev,
        profileName: res.user.name,
        onboardingCompleted: true,
      }));
      showToast(
        uploadedLocal
          ? `Account created & data uploaded!`
          : `Welcome, ${res.user.name}!`
      );
    }
  };

  const handleLogout = async () => {
    try {
      await logoutAccount();
    } catch {
      // Clear local session indicator anyway
    }
    setCloudUser(null);
    setSyncStatus('idle');
    showToast('Signed out (local copy kept on device)');
  };

  const handleSyncNow = async () => {
    if (!cloudUser) return;
    setSyncStatus('syncing');
    try {
      await pushCloudState(state);
      setSyncStatus('synced');
      showToast('Synced to cloud');
    } catch {
      setSyncStatus('error');
      showToast('Sync failed — check connection');
    }
  };

  // Trip CRUD
  const handleOpenAddTrip = () => {
    setEditingTrip(null);
    setTripModalOpen(true);
  };

  const handleOpenEditTrip = (trip: Trip) => {
    setEditingTrip(trip);
    setTripModalOpen(true);
  };

  const handleSaveTrip = (savedTrip: Trip) => {
    updateState((prev) => {
      const exists = prev.trips.some((t) => t.id === savedTrip.id);
      return {
        ...prev,
        trips: exists
          ? prev.trips.map((t) => (t.id === savedTrip.id ? savedTrip : t))
          : [...prev.trips, savedTrip],
      };
    });
    setTripModalOpen(false);
    setEditingTrip(null);
    showToast(editingTrip ? `Updated ${savedTrip.title}` : `Added ${savedTrip.title}`);
  };

  const handleImportSharedTrip = (trip: Trip) => {
    const imported: Trip = {
      ...trip,
      id: generateId('trip'),
    };
    updateState((prev) => ({
      ...prev,
      onboardingCompleted: true,
      trips: [...prev.trips, imported],
    }));
    setSharedTripPreview(null);
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    showToast(`Saved ${imported.title} to your trips`);
  };

  const handleCloseSharedPreview = () => {
    setSharedTripPreview(null);
    if (window.location.hash.startsWith('#trip=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  };

  const handleConfirmDeleteTrip = () => {
    if (!tripToDelete) return;
    const title = tripToDelete.title;
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.filter((t) => t.id !== tripToDelete.id),
    }));
    setTripToDelete(null);
    showToast(`Deleted ${title}`);
  };

  const handleAddCountry = (tripId: string, country: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => {
        if (t.id !== tripId) return t;
        if (t.countries.some((c) => c.toLowerCase() === country.toLowerCase())) return t;
        return { ...t, countries: [...t.countries, country] };
      }),
    }));
    showToast(`Added ${country}`);
  };

  const handleRemoveCountry = (tripId: string, country: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => {
        if (t.id !== tripId || t.countries.length <= 1) return t;
        return { ...t, countries: t.countries.filter((c) => c !== country) };
      }),
    }));
  };

  const handleExportIcs = (trip: Trip) => {
    downloadTripIcs(trip);
    showToast(`Downloaded calendar for ${trip.title}`);
  };

  const handleShareTrip = async (trip: Trip) => {
    try {
      const mode = await copyShareTripUrl(trip);
      showToast(mode === 'shared' ? 'Shared trip link' : 'Shareable link copied!');
    } catch {
      showToast('Could not copy share link');
    }
  };

  // Fare logs & per-leg dates
  const handleAddFareLog = (tripId: string, log: FareLog) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId ? { ...t, fareLogs: [...t.fareLogs, log] } : t
      ),
    }));
    showToast('Fare snapshot saved');
  };

  const handleDeleteFareLog = (tripId: string, logId: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? { ...t, fareLogs: t.fareLogs.filter((l) => l.id !== logId) }
          : t
      ),
    }));
  };

  const handleUpdateLegDate = (tripId: string, legKey: string, date: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              legDates: {
                ...(t.legDates || {}),
                [legKey]: date,
              },
            }
          : t
      ),
    }));
  };

  // Flights Taken Logbook
  const handleSaveFlightTaken = (flight: FlightTaken) => {
    updateState((prev) => {
      const exists = prev.flightsTaken.some((f) => f.id === flight.id);
      return {
        ...prev,
        flightsTaken: exists
          ? prev.flightsTaken.map((f) => (f.id === flight.id ? flight : f))
          : [...prev.flightsTaken, flight],
      };
    });
    showToast(`Saved ${flight.from} → ${flight.to}`);
  };

  const handleDeleteFlightTaken = (flightId: string) => {
    updateState((prev) => ({
      ...prev,
      flightsTaken: prev.flightsTaken.filter((f) => f.id !== flightId),
    }));
    showToast('Deleted flight log');
  };

  // Trip Checklists
  const handleToggleTripItem = (tripId: string, itemId: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              checklist: t.checklist.map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item
              ),
            }
          : t
      ),
    }));
  };

  const handleAddTripItem = (tripId: string, text: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              checklist: [...t.checklist, { id: generateId('chk'), text, done: false }],
            }
          : t
      ),
    }));
  };

  const handleAddTripItemsBulk = (tripId: string, texts: string[]) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              checklist: [
                ...t.checklist,
                ...texts.map((text) => ({ id: generateId('chk'), text, done: false })),
              ],
            }
          : t
      ),
    }));
    showToast(`Added ${texts.length} packing items`);
  };

  const handleDeleteTripItem = (tripId: string, itemId: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? { ...t, checklist: t.checklist.filter((item) => item.id !== itemId) }
          : t
      ),
    }));
  };

  // Global Checklist
  const handleToggleGlobalItem = (itemId: string) => {
    updateState((prev) => ({
      ...prev,
      globalChecklist: prev.globalChecklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item
      ),
    }));
  };

  const handleAddGlobalItem = (text: string, category: string) => {
    updateState((prev) => ({
      ...prev,
      globalChecklist: [
        ...prev.globalChecklist,
        { id: generateId('glb'), text, done: false, category },
      ],
    }));
  };

  const handleDeleteGlobalItem = (itemId: string) => {
    updateState((prev) => ({
      ...prev,
      globalChecklist: prev.globalChecklist.filter((item) => item.id !== itemId),
    }));
  };

  // Budget Expenses, Currency Rates, Group Split & Journal
  const handleAddExpense = (tripId: string, expense: ExpenseItem) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId ? { ...t, expenses: [...t.expenses, expense] } : t
      ),
    }));
    showToast('Expense logged');
  };

  const handleDeleteExpense = (tripId: string, expenseId: string) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId
          ? { ...t, expenses: t.expenses.filter((e) => e.id !== expenseId) }
          : t
      ),
    }));
  };

  const handleUpdateCurrencyRate = (code: string, rateToINR: number) => {
    updateState((prev) => ({
      ...prev,
      currencyRates: prev.currencyRates.map((c) =>
        c.code === code ? { ...c, rateToINR } : c
      ),
    }));
    showToast(`Updated ${code} rate`);
  };

  const handleUpdateTripSplit = (tripId: string, split: TripSplit) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === tripId ? syncSplitShareIntoTrip(t, split) : t
      ),
    }));
  };

  const handleUpdateTripJournal = (tripId: string, journal: DayLog[]) => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => (t.id === tripId ? { ...t, journal } : t)),
    }));
  };

  const handleSyncSplitShareToBudget = (tripId: string, shareAmount: number) => {
    const syncId = getSplitSyncExpenseId(tripId);
    const rounded = Math.round(shareAmount);
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => {
        if (t.id !== tripId) return t;
        const exists = t.expenses.some((e) => e.id === syncId);
        const syncedItem: ExpenseItem = {
          id: syncId,
          title: 'Group Split (My Share)',
          amount: rounded,
          category: 'other',
          date: getTodayISO(),
        };
        return {
          ...t,
          expenses: exists
            ? t.expenses.map((e) => (e.id === syncId ? syncedItem : e))
            : [...t.expenses, syncedItem],
        };
      }),
    }));
    showToast('Synced your share to Budget');
  };

  // Settings
  const handleUpdateOrigin = (origin: string) => {
    updateState((prev) => ({ ...prev, defaultOrigin: origin }));
  };

  const handleUpdateCurrency = (currency: string) => {
    setActiveCurrency(currency);
    updateState((prev) => ({ ...prev, defaultCurrency: currency }));
  };

  const handleBackupCompleted = () => {
    updateState((prev) => ({ ...prev, lastBackupAt: new Date().toISOString() }));
  };

  const handleClearSampleFares = () => {
    updateState((prev) => ({
      ...prev,
      trips: prev.trips.map((t) => ({
        ...t,
        fareLogs: t.fareLogs.filter((l) => !l.isSample),
      })),
    }));
    showToast('Cleared sample fare logs');
  };

  const handleImportState = (imported: AppState) => {
    setState(imported);
    showToast('Backup restored');
  };

  const handleConfirmReset = () => {
    setState(createStarterState());
    setConfirmResetOpen(false);
    setSettingsOpen(false);
    showToast('Reset to sample trips');
  };

  const handleConfirmStartFresh = () => {
    const fresh = createBlankState({
      defaultOrigin: state.defaultOrigin,
      defaultCurrency: state.defaultCurrency,
      includeSampleTrips: false,
      onboardingCompleted: false,
    });
    setState(fresh);
    setConfirmStartFreshOpen(false);
    setSettingsOpen(false);
  };

  const handleCloseSharedSplit = () => {
    setSharedSplitCode(null);
    const params = new URLSearchParams(window.location.search);
    if (params.has('split')) {
      params.delete('split');
      const nextQuery = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
      );
    }
  };

  const handleDismissInstall = () => {
    updateState((prev) => ({ ...prev, installBannerDismissed: true }));
  };

  const handleApplySwUpdate = () => {
    if (!swWaitingWorker) return;
    swWaitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setSwWaitingWorker(null);
  };

  const handleJumpToFlights = (tripId: string) => {
    setFocusFlightTripId(tripId);
    setActiveTab('flights');
  };

  const handleJumpToChecklist = (tripId: string) => {
    setFocusChecklistTripId(tripId);
    setActiveTab('checklists');
  };

  const handleJumpToSplit = (tripId: string) => {
    setActiveTab('budget');
    window.dispatchEvent(new CustomEvent('route27-open-split', { detail: tripId }));
  };

  const clearFlightFocus = useCallback(() => setFocusFlightTripId(null), []);
  const clearChecklistFocus = useCallback(() => setFocusChecklistTripId(null), []);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111827] flex flex-col">
      {/* Sticky Frosted-Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB]/85 bg-[#FAF8F5]/82 backdrop-blur-xl pt-safe">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt="Route 27"
              className="h-8 w-8 shrink-0 rounded-xl shadow-sm"
            />
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-[#111827]">
                Route 27
              </h1>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Change home airport or currency"
                className="shrink-0 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[#0F766E] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-[#0F766E]/40"
              >
                {activeCurrencyMeta.code} {activeCurrencyMeta.symbol}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (cloudUser) {
                  setSettingsOpen(true);
                } else {
                  setAuthModalMode('login');
                  setAuthModalOpen(true);
                }
              }}
              aria-label={cloudUser ? `Signed in as ${cloudUser.name}` : 'Sign in for cloud sync'}
              title={cloudUser ? `Synced as ${cloudUser.name}` : 'Sign in / Create account'}
              className={`relative flex h-9 w-9 items-center justify-center rounded-xl border bg-white shadow-xs transition ${
                cloudUser
                  ? 'border-[#15803D]/35 text-[#15803D]'
                  : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#0F766E]/40 hover:text-[#111827]'
              }`}
            >
              <Cloud className="h-4.5 w-4.5" />
              {cloudUser && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#15803D]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings and backups"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#6B7280] shadow-xs transition hover:border-[#0F766E]/40 hover:text-[#111827]"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={handleOpenAddTrip}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#0F766E] px-3 sm:px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#115E59] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span className="hidden sm:inline">Add Trip</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-28">
        {saveFailed && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#C2410C]/35 bg-[#C2410C]/10 px-4 py-3 text-xs font-semibold text-[#C2410C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Could not save to device storage (storage may be full or blocked). Export a JSON backup from Settings so you don&apos;t lose changes.
            </span>
          </div>
        )}

        {swWaitingWorker && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#0F766E]/25 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold text-[#111827]">
              A new version of Route 27 is ready.
            </p>
            <button
              type="button"
              onClick={handleApplySwUpdate}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        )}

        <InstallBanner
          dismissed={state.installBannerDismissed}
          onDismiss={handleDismissInstall}
        />

        {activeTab === 'itinerary' && (
          <ItineraryTab
            trips={state.trips}
            onAddTrip={handleOpenAddTrip}
            onEditTrip={handleOpenEditTrip}
            onDeleteTrip={(trip) => setTripToDelete(trip)}
            onAddCountry={handleAddCountry}
            onRemoveCountry={handleRemoveCountry}
            onJumpToFlights={handleJumpToFlights}
            onJumpToChecklist={handleJumpToChecklist}
            onJumpToSplit={handleJumpToSplit}
            onUpdateTripJournal={handleUpdateTripJournal}
            onExportIcs={handleExportIcs}
            onShareTrip={handleShareTrip}
          />
        )}

        {activeTab === 'flights' && (
          <FlightsTab
            trips={state.trips}
            flightsTaken={state.flightsTaken}
            defaultOrigin={state.defaultOrigin}
            focusTripId={focusFlightTripId}
            onClearFocus={clearFlightFocus}
            onAddFareLog={handleAddFareLog}
            onDeleteFareLog={handleDeleteFareLog}
            onUpdateLegDate={handleUpdateLegDate}
            onSaveFlightTaken={handleSaveFlightTaken}
            onDeleteFlightTaken={handleDeleteFlightTaken}
          />
        )}

        {activeTab === 'checklists' && (
          <ChecklistsTab
            trips={state.trips}
            globalChecklist={state.globalChecklist}
            focusTripId={focusChecklistTripId}
            onClearFocus={clearChecklistFocus}
            onToggleTripItem={handleToggleTripItem}
            onAddTripItem={handleAddTripItem}
            onAddTripItemsBulk={handleAddTripItemsBulk}
            onDeleteTripItem={handleDeleteTripItem}
            onToggleGlobalItem={handleToggleGlobalItem}
            onAddGlobalItem={handleAddGlobalItem}
            onDeleteGlobalItem={handleDeleteGlobalItem}
          />
        )}

        {activeTab === 'budget' && (
          <BudgetTab
            trips={state.trips}
            currencyRates={state.currencyRates}
            isSignedIn={Boolean(cloudUser)}
            onRequestSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onUpdateCurrencyRate={handleUpdateCurrencyRate}
            onUpdateTripSplit={handleUpdateTripSplit}
            onSyncSplitShareToBudget={handleSyncSplitShareToBudget}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB]/90 bg-[#FFFFFF]/90 backdrop-blur-xl pb-safe"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 px-2 pt-1.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center gap-1 rounded-xl py-1.5 transition ${
                  active ? 'text-[#0F766E]' : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 h-[3px] w-8 rounded-full bg-[#0F766E]"
                    aria-hidden="true"
                  />
                )}
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Ephemeral Toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4">
          <div className="animate-fade-in rounded-full border border-[#E5E7EB] bg-[#111827] px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* Modals & Drawers */}
      <OnboardingModal
        open={!state.onboardingCompleted && !cloudUser && !authModalOpen && !sharedTripPreview && !sharedSplitCode}
        onComplete={handleCompleteOnboarding}
        onOpenLogin={() => {
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
      />

      <SharedSplitModal
        shareCode={sharedSplitCode}
        onClose={handleCloseSharedSplit}
        onNotify={showToast}
      />

      <AuthModal
        open={authModalOpen}
        currentState={state}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <TripFormModal
        open={tripModalOpen}
        defaultOrigin={state.defaultOrigin}
        editingTrip={editingTrip}
        onClose={() => {
          setTripModalOpen(false);
          setEditingTrip(null);
        }}
        onSave={handleSaveTrip}
      />

      <SettingsDrawer
        open={settingsOpen}
        state={state}
        theme={theme}
        cloudUser={cloudUser}
        syncStatus={syncStatus}
        onChangeTheme={setTheme}
        onClose={() => setSettingsOpen(false)}
        onUpdateOrigin={handleUpdateOrigin}
        onUpdateCurrency={handleUpdateCurrency}
        onOpenAuth={() => {
          setSettingsOpen(false);
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
        onLogout={handleLogout}
        onSyncNow={handleSyncNow}
        onBackupCompleted={handleBackupCompleted}
        onClearSampleFares={handleClearSampleFares}
        onImportState={handleImportState}
        onStartFresh={() => setConfirmStartFreshOpen(true)}
        onRequestReset={() => setConfirmResetOpen(true)}
      />

      <ConfirmDialog
        open={confirmStartFreshOpen}
        title="Start Fresh?"
        message="This clears local data on this device and opens the Welcome Setup so you can pick your own home airport, currency, and trips."
        confirmLabel="Start Fresh"
        onConfirm={handleConfirmStartFresh}
        onCancel={() => setConfirmStartFreshOpen(false)}
      />

      <SharedTripModal
        trip={sharedTripPreview}
        onClose={handleCloseSharedPreview}
        onImport={handleImportSharedTrip}
      />

      <ConfirmDialog
        open={Boolean(tripToDelete)}
        title="Delete Trip?"
        message={`This will remove "${tripToDelete?.title || ''}" along with its fare logs, checklist items, and logged expenses.`}
        confirmLabel="Delete Trip"
        onConfirm={handleConfirmDeleteTrip}
        onCancel={() => setTripToDelete(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset to Sample Trips?"
        message="This replaces your current trips and checklists with the 6 default international 2027 templates. Consider exporting a JSON backup first."
        confirmLabel="Reset Data"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}

export default App;
