import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Receipt,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type { CurrencyRate, ExpenseCategory, ExpenseItem, Trip, TripSplit } from '../types/travel';
import { getActiveCurrency } from '../utils/currency';
import {
  formatCompactINR,
  formatINR,
  formatShortDate,
  generateId,
  getCostPerDay,
  getDestinationCurrencyCode,
  getLatestFare,
  getTodayISO,
  getTrackedSpend,
} from '../utils/format';
import { GroupSplitSection } from './GroupSplitSection';

interface BudgetTabProps {
  trips: Trip[];
  currencyRates: CurrencyRate[];
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onAddExpense: (tripId: string, expense: ExpenseItem) => void;
  onDeleteExpense: (tripId: string, expenseId: string) => void;
  onUpdateCurrencyRate: (code: string, rateToINR: number) => void;
  onUpdateTripSplit: (tripId: string, split: TripSplit) => void;
  onSyncSplitShareToBudget: (tripId: string, shareAmount: number) => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: { value: ExpenseCategory; label: string; color: string }[] = [
  { value: 'flights', label: 'Flights', color: '#0F766E' },
  { value: 'stays', label: 'Stays', color: '#0284C7' },
  { value: 'transit', label: 'Transit', color: '#15803D' },
  { value: 'food', label: 'Food', color: '#D97706' },
  { value: 'visas', label: 'Visas', color: '#C2410C' },
  { value: 'activities', label: 'Activities', color: '#7C3AED' },
  { value: 'other', label: 'Other', color: '#6B7280' },
];

export const BudgetTab: React.FC<BudgetTabProps> = ({
  trips,
  currencyRates,
  isSignedIn,
  onRequestSignIn,
  onAddExpense,
  onDeleteExpense,
  onUpdateCurrencyRate,
  onUpdateTripSplit,
  onSyncSplitShareToBudget,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<'overview' | 'split'>('overview');
  const [splitTripId, setSplitTripId] = useState<string | null>(null);
  const [expandedTripId, setExpandedTripId] = useState<string | null>(null);

  useEffect(() => {
    const openSplit = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail) setSplitTripId(custom.detail);
      setViewMode('split');
    };
    window.addEventListener('route27-open-split', openSplit);
    return () => window.removeEventListener('route27-open-split', openSplit);
  }, []);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('flights');
  const [date, setDate] = useState(getTodayISO());

  // Offline currency converter state
  const [selectedCode, setSelectedCode] = useState(currencyRates[0]?.code || 'USD');
  const [foreignAmount, setForeignAmount] = useState('100');
  const [reverseMode, setReverseMode] = useState(false); // false: foreign -> INR, true: INR -> foreign
  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState('');

  const sortedTrips = [...trips].sort((a, b) => a.departDate.localeCompare(b.departDate));

  const totalBudget = trips.reduce((sum, t) => sum + t.budget, 0);
  const totalDays = trips.reduce((sum, t) => sum + t.days, 0);
  const totalFlightTargets = trips.reduce((sum, t) => sum + t.targetFare, 0);
  const totalTrackedSpend = trips.reduce((sum, t) => sum + getTrackedSpend(t), 0);
  const remaining = totalBudget - totalTrackedSpend;
  const maxTripBudget = Math.max(...trips.map((t) => Math.max(t.budget, getTrackedSpend(t), 1)), 1);

  const estLiveFlightTotal = trips.reduce((sum, t) => {
    const latest = getLatestFare(t);
    return sum + (latest ? latest.price : t.targetFare);
  }, 0);
  const flightDelta = estLiveFlightTotal - totalFlightTargets;

  // Category spend totals
  const categoryTotals = CATEGORIES.map((cat) => {
    const total = trips.reduce(
      (sum, t) =>
        sum +
        t.expenses
          .filter((e) => e.category === cat.value)
          .reduce((s, e) => s + e.amount, 0),
      0
    );
    return { ...cat, total };
  }).filter((c) => c.total > 0);

  const activeHome = getActiveCurrency();
  const homeToINR = activeHome.rateToINR > 0 ? activeHome.rateToINR : 1;

  const activeCurrency =
    currencyRates.find((c) => c.code === selectedCode) || currencyRates[0];
  const effectiveForeignToHome = activeCurrency ? activeCurrency.rateToINR / homeToINR : 1;
  const numericInput = Number(foreignAmount) || 0;
  const convertedValue = activeCurrency
    ? reverseMode
      ? effectiveForeignToHome > 0
        ? numericInput / effectiveForeignToHome
        : 0
      : numericInput * effectiveForeignToHome
    : 0;

  const handleToggle = (tripId: string) => {
    if (expandedTripId === tripId) {
      setExpandedTripId(null);
      return;
    }
    setExpandedTripId(tripId);
    setTitle('');
    setAmount('');
    setCategory('flights');
    setDate(getTodayISO());
  };

  const handleSubmitExpense = (e: React.FormEvent, tripId: string) => {
    e.preventDefault();
    const numeric = Math.round(Number(amount));
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    onAddExpense(tripId, {
      id: generateId('exp'),
      title: title.trim(),
      amount: numeric,
      category,
      date: date || getTodayISO(),
    });
    setTitle('');
    setAmount('');
  };

  const handleSaveRate = () => {
    const numeric = Number(rateDraft);
    if (!activeCurrency || !Number.isFinite(numeric) || numeric <= 0) {
      setEditingRate(false);
      return;
    }
    onUpdateCurrencyRate(activeCurrency.code, numeric * homeToINR);
    setEditingRate(false);
  };

  const formatInDestCurrency = (homeAmount: number, countries: string[]): string | null => {
    const code = getDestinationCurrencyCode(countries);
    if (!code || code === activeHome.code) return null;
    const rateObj = currencyRates.find((r) => r.code === code);
    if (!rateObj || rateObj.rateToINR <= 0) return null;
    const local = (homeAmount * homeToINR) / rateObj.rateToINR;
    const formatted =
      local >= 1000
        ? Math.round(local).toLocaleString('en-IN')
        : local.toLocaleString('en-IN', { maximumFractionDigits: local >= 100 ? 0 : 1 });
    return `≈ ${formatted} ${code}`;
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Sub-tab switch: Overview vs Splitwise-style Group Split */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5E7EB] bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setViewMode('overview')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            viewMode === 'overview'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          Budget Overview
        </button>
        <button
          type="button"
          onClick={() => setViewMode('split')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            viewMode === 'split'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Group Split
        </button>
      </div>

      {viewMode === 'split' ? (
        <GroupSplitSection
          trips={trips}
          focusTripId={splitTripId}
          isSignedIn={isSignedIn}
          onRequestSignIn={onRequestSignIn}
          onUpdateTripSplit={onUpdateTripSplit}
          onSyncSplitShareToBudget={onSyncSplitShareToBudget}
          onNotify={onNotify}
        />
      ) : (
        <>
          {/* Annual Summary Hero */}
      <section className="card-editorial-soft p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              2027 Annual Budget
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-[#111827]">
              {formatINR(totalBudget)}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {trips.length} trips · {totalDays > 0 ? `${formatINR(getCostPerDay(totalBudget, totalDays))}/day avg` : ''} ·{' '}
              {totalBudget > 0 ? Math.round((totalFlightTargets / totalBudget) * 100) : 0}% target flights
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E]">
            <Wallet className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Tracked</p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#111827]">
              {formatCompactINR(totalTrackedSpend)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Remaining</p>
            <p
              className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                remaining >= 0 ? 'text-[#15803D]' : 'text-[#C2410C]'
              }`}
            >
              {formatCompactINR(remaining)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Flights</p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#0F766E]">
              {formatCompactINR(totalFlightTargets)}
            </p>
          </div>
        </div>

        {/* Live fare projection strip */}
        <div className="mt-3 flex items-center justify-between rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2 text-xs">
          <span className="text-[#6B7280]">Logged fares vs target total</span>
          <span
            className={`font-bold tabular-nums ${
              flightDelta <= 0 ? 'text-[#15803D]' : 'text-[#C2410C]'
            }`}
          >
            {flightDelta === 0
              ? 'On target'
              : `${flightDelta < 0 ? '-' : '+'}${formatINR(Math.abs(flightDelta))}`}
          </span>
        </div>
      </section>

      {/* Category Breakdown Stacked Bar (when spend exists) */}
      {totalTrackedSpend > 0 && categoryTotals.length > 0 && (
        <section className="card-editorial p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#111827]">Tracked Spend by Category</h3>
            <span className="text-xs font-bold tabular-nums text-[#111827]">
              {formatINR(totalTrackedSpend)}
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#FAF8F5]">
            {categoryTotals.map((cat) => (
              <div
                key={cat.value}
                title={`${cat.label}: ${formatINR(cat.total)}`}
                style={{
                  width: `${Math.max(2, (cat.total / totalTrackedSpend) * 100)}%`,
                  backgroundColor: cat.color,
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px]">
            {categoryTotals.map((cat) => (
              <span key={cat.value} className="inline-flex items-center gap-1.5 text-[#6B7280]">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cat.color }} />
                {cat.label}
                <strong className="tabular-nums text-[#111827]">{formatCompactINR(cat.total)}</strong>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Visual Planned vs Tracked SVG Breakdown */}
      <section className="card-editorial p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#111827]">Planned vs. Tracked Spend</h3>
          <div className="flex items-center gap-3 text-[10.5px] font-medium text-[#6B7280]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#E5E7EB]" /> Planned
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#0F766E]" /> Flight
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Spent
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {sortedTrips.map((trip) => {
            const spent = getTrackedSpend(trip);
            const isOver = spent > trip.budget;
            const plannedPct = Math.max(4, Math.round((trip.budget / maxTripBudget) * 100));
            const flightPct = Math.min(plannedPct, Math.round((trip.targetFare / maxTripBudget) * 100));
            const spentPct = Math.min(100, Math.round((spent / maxTripBudget) * 100));
            const perDay = getCostPerDay(trip.budget, trip.days);

            return (
              <div key={trip.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-[#111827]">
                    {trip.title}{' '}
                    <span className="font-normal text-[#6B7280]">
                      · {formatCompactINR(perDay)}/d
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] font-medium text-[#6B7280]">
                    <strong className={isOver ? 'text-[#C2410C]' : 'text-[#111827]'}>
                      {formatCompactINR(spent)}
                    </strong>{' '}
                    / {formatCompactINR(trip.budget)}
                  </span>
                </div>
                <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#FAF8F5] border border-[#E5E7EB]/60">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#E5E7EB]/90"
                    style={{ width: `${plannedPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#0F766E]/28"
                    style={{ width: `${flightPct}%` }}
                  />
                  {spent > 0 && (
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full transition-all duration-300 ${
                        isOver ? 'bg-[#C2410C]' : 'bg-[#15803D]'
                      }`}
                      style={{ width: `${Math.max(2, spentPct)}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Offline Manual Currency Converter */}
      {activeCurrency && (
        <section className="card-editorial p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#111827]">Offline Currency Converter</h3>
              <p className="text-[11px] text-[#6B7280]">
                1 {activeCurrency.code} ≈ {activeHome.symbol}
                {effectiveForeignToHome.toLocaleString('en-US', { maximumFractionDigits: effectiveForeignToHome >= 10 ? 2 : 4 })}{' '}
                · Editable manual rate
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRateDraft(String(Number(effectiveForeignToHome.toFixed(effectiveForeignToHome >= 10 ? 2 : 4))));
                setEditingRate((prev) => !prev);
              }}
              className="rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:border-[#0F766E]/40"
            >
              {editingRate ? 'Close' : 'Edit Rate'}
            </button>
          </div>

          {editingRate && (
            <div className="flex items-center gap-2 rounded-xl border border-[#0F766E]/25 bg-[#0F766E]/[0.04] p-2.5">
              <span className="text-xs font-semibold text-[#111827]">
                1 {activeCurrency.code} = {activeHome.symbol}
              </span>
              <input
                type="number"
                step="any"
                min="0.0001"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                className="w-24 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={handleSaveRate}
                className="ml-auto rounded-lg bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white"
              >
                Save
              </button>
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
                  {reverseMode ? `${activeHome.code} ${activeHome.symbol}` : activeCurrency.code}
                </span>
                {!reverseMode && (
                  <select
                    value={selectedCode}
                    onChange={(e) => setSelectedCode(e.target.value)}
                    aria-label="Select currency"
                    className="bg-transparent text-[10.5px] font-bold text-[#0F766E] outline-none"
                  >
                    {currencyRates.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="number"
                value={foreignAmount}
                onChange={(e) => setForeignAmount(e.target.value)}
                className="mt-0.5 w-full bg-transparent text-base font-extrabold tabular-nums text-[#111827] outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setReverseMode((prev) => !prev)}
              aria-label="Swap conversion direction"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#0F766E] transition hover:bg-[#0F766E]/8"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <div className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
                  {reverseMode ? activeCurrency.code : `${activeHome.code} ${activeHome.symbol}`}
                </span>
                {reverseMode && (
                  <select
                    value={selectedCode}
                    onChange={(e) => setSelectedCode(e.target.value)}
                    aria-label="Select currency"
                    className="bg-transparent text-[10.5px] font-bold text-[#0F766E] outline-none"
                  >
                    {currencyRates.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <p className="mt-0.5 truncate text-base font-extrabold tabular-nums text-[#0F766E]">
                {reverseMode
                  ? `${convertedValue.toLocaleString('en-IN', { maximumFractionDigits: convertedValue >= 100 ? 0 : 2 })} ${activeCurrency.code}`
                  : formatINR(convertedValue)}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Per-Trip Expense Logger */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold text-[#111827]">Log Actual Expenses</h3>
          <span className="text-[11px] text-[#6B7280]">Tap a trip to add spend</span>
        </div>

        {sortedTrips.map((trip) => {
          const spent = getTrackedSpend(trip);
          const diff = trip.budget - spent;
          const isOpen = expandedTripId === trip.id;

          return (
            <article key={trip.id} className="card-editorial overflow-hidden">
              <button
                type="button"
                onClick={() => handleToggle(trip.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#FAF8F5]/60"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#111827]">
                    <span className="truncate">{trip.title}</span>
                    {trip.scope === 'domestic' && (
                      <span className="shrink-0 rounded-full border border-[#C2410C]/20 bg-[#C2410C]/8 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#C2410C]">
                        India
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    {trip.expenses.length} logged ·{' '}
                    {diff >= 0 ? `${formatINR(diff)} left` : `${formatINR(Math.abs(diff))} over budget`}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <p
                      className={`text-sm font-extrabold tabular-nums ${
                        diff < 0 ? 'text-[#C2410C]' : 'text-[#111827]'
                      }`}
                    >
                      {formatINR(spent)}
                    </p>
                    <p className="text-[10.5px] tabular-nums text-[#6B7280]">
                      of {formatINR(trip.budget)}
                    </p>
                    {formatInDestCurrency(trip.budget, trip.countries) && (
                      <p className="text-[10px] tabular-nums text-[#0F766E]">
                        {formatInDestCurrency(trip.budget, trip.countries)}
                      </p>
                    )}
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#6B7280]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="animate-fade-in border-t border-[#E5E7EB]/80 bg-[#FAF8F5]/65 p-4 space-y-3">
                  <form
                    onSubmit={(e) => handleSubmitExpense(e, trip.id)}
                    className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-white p-3"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                      <Receipt className="h-3.5 w-3.5 text-[#0F766E]" />
                      Add expense for {trip.title}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Return flight, e-Visa fee"
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                      />
                      <input
                        type="number"
                        required
                        min={1}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder={`Amount in ${getActiveCurrency().code}`}
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                      />
                      <button
                        type="submit"
                        className="ml-auto inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Log Spend
                      </button>
                    </div>
                  </form>

                  {trip.expenses.length === 0 ? (
                    <p className="py-2 text-center text-xs text-[#6B7280]">
                      No expenses tracked yet for {trip.title}.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {[...trip.expenses]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map((exp) => (
                          <li
                            key={exp.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB]/80 bg-white px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#111827]">{exp.title}</p>
                              <p className="text-[10.5px] capitalize text-[#6B7280]">
                                {exp.category} · {formatShortDate(exp.date)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <span className="block font-bold tabular-nums text-[#111827]">
                                  {formatINR(exp.amount)}
                                </span>
                                {formatInDestCurrency(exp.amount, trip.countries) && (
                                  <span className="block text-[9.5px] tabular-nums text-[#6B7280]">
                                    {formatInDestCurrency(exp.amount, trip.countries)}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteExpense(trip.id, exp.id)}
                                aria-label="Delete expense"
                                className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
        </>
      )}
    </div>
  );
};
