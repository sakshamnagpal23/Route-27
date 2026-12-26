import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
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
  Trip,
  TripSplit,
} from './types/travel';
import { createStarterState } from './data/starterData';
import { loadState, saveState } from './utils/storage';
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

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [saveFailed, setSaveFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tripToDelete, setTripToDelete] = useState<Trip | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [sharedTripPreview, setSharedTripPreview] = useState<Trip | null>(null);
  const [focusFlightTripId, setFocusFlightTripId] = useState<string | null>(null);
  const [focusChecklistTripId, setFocusChecklistTripId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);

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

  // Auto-save to localStorage on every state update and surface failures
  useEffect(() => {
    const ok = saveState(state);
    setSaveFailed(!ok);
  }, [state]);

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

  // Budget Expenses, Currency Rates & Group Split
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
    showToast('Reset to 2027 starter data');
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
              <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[#0F766E] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                INR ₹
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
            focusTripId={focusFlightTripId}
            onClearFocus={clearFlightFocus}
            onAddFareLog={handleAddFareLog}
            onDeleteFareLog={handleDeleteFareLog}
            onUpdateLegDate={handleUpdateLegDate}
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
        onChangeTheme={setTheme}
        onClose={() => setSettingsOpen(false)}
        onUpdateOrigin={handleUpdateOrigin}
        onBackupCompleted={handleBackupCompleted}
        onClearSampleFares={handleClearSampleFares}
        onImportState={handleImportState}
        onRequestReset={() => setConfirmResetOpen(true)}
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
        title="Reset to 2027 Starter Data?"
        message="This replaces your current trips and checklists with the 6 default 2027 trips (14 countries). Consider exporting a JSON backup first."
        confirmLabel="Reset Data"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}

export default App;
