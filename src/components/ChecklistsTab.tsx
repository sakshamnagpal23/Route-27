import React, { useEffect, useState } from 'react';
import { Backpack, Check, CheckSquare, Globe2, Plus, Trash2 } from 'lucide-react';
import type { ChecklistItem, Trip } from '../types/travel';
import { PACKING_PRESETS } from '../data/packingPresets';

interface ChecklistsTabProps {
  trips: Trip[];
  globalChecklist: ChecklistItem[];
  focusTripId: string | null;
  onClearFocus: () => void;
  onToggleTripItem: (tripId: string, itemId: string) => void;
  onAddTripItem: (tripId: string, text: string) => void;
  onAddTripItemsBulk: (tripId: string, texts: string[]) => void;
  onDeleteTripItem: (tripId: string, itemId: string) => void;
  onToggleGlobalItem: (itemId: string) => void;
  onAddGlobalItem: (text: string, category: string) => void;
  onDeleteGlobalItem: (itemId: string) => void;
}

const GLOBAL_CATEGORIES = ['Documents', 'Insurance', 'Money', 'Connectivity', 'Flights', 'Transit', 'Gear', 'Safety'];

export const ChecklistsTab: React.FC<ChecklistsTabProps> = ({
  trips,
  globalChecklist,
  focusTripId,
  onClearFocus,
  onToggleTripItem,
  onAddTripItem,
  onAddTripItemsBulk,
  onDeleteTripItem,
  onToggleGlobalItem,
  onAddGlobalItem,
  onDeleteGlobalItem,
}) => {
  const [subTab, setSubTab] = useState<'trips' | 'global'>('trips');
  const [selectedTripId, setSelectedTripId] = useState<string>('all');
  const [newItemDrafts, setNewItemDrafts] = useState<Record<string, string>>({});
  const [globalDraft, setGlobalDraft] = useState('');
  const [globalCategory, setGlobalCategory] = useState('Documents');

  useEffect(() => {
    if (focusTripId) {
      setSubTab('trips');
      setSelectedTripId(focusTripId);
      onClearFocus();
    }
  }, [focusTripId, onClearFocus]);

  const sortedTrips = [...trips].sort((a, b) => a.departDate.localeCompare(b.departDate));
  const shownTrips =
    selectedTripId === 'all'
      ? sortedTrips
      : sortedTrips.filter((t) => t.id === selectedTripId);

  const totalTripItems = trips.reduce((sum, t) => sum + t.checklist.length, 0);
  const doneTripItems = trips.reduce((sum, t) => sum + t.checklist.filter((c) => c.done).length, 0);
  const totalGlobalItems = globalChecklist.length;
  const doneGlobalItems = globalChecklist.filter((c) => c.done).length;

  const overallTotal = totalTripItems + totalGlobalItems;
  const overallDone = doneTripItems + doneGlobalItems;
  const overallPct = overallTotal > 0 ? Math.round((overallDone / overallTotal) * 100) : 0;

  const handleTripAdd = (e: React.FormEvent, tripId: string) => {
    e.preventDefault();
    const text = (newItemDrafts[tripId] || '').trim();
    if (!text) return;
    onAddTripItem(tripId, text);
    setNewItemDrafts((prev) => ({ ...prev, [tripId]: '' }));
  };

  const handleGlobalAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const text = globalDraft.trim();
    if (!text) return;
    onAddGlobalItem(text, globalCategory);
    setGlobalDraft('');
  };

  const triggerHaptic = () => {
    try {
      navigator.vibrate?.(10);
    } catch {
      // Unsupported browser/device
    }
  };

  const applyPreset = (trip: Trip, presetItems: string[]) => {
    const existing = new Set(trip.checklist.map((i) => i.text.trim().toLowerCase()));
    const fresh = presetItems.filter((item) => !existing.has(item.trim().toLowerCase()));
    if (fresh.length > 0) {
      onAddTripItemsBulk(trip.id, fresh);
      triggerHaptic();
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Progress Overview */}
      <section className="card-editorial-soft p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              Prep & Bucket Lists
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#111827]">
              {overallDone} of {overallTotal} ready
            </h2>
          </div>
          <span
            className={`rounded-2xl px-3 py-1.5 text-sm font-extrabold tabular-nums ${
              overallPct === 100 && overallTotal > 0
                ? 'bg-[#15803D]/12 text-[#15803D]'
                : 'bg-[#0F766E]/10 text-[#0F766E]'
            }`}
          >
            {overallPct}%
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              overallPct === 100 && overallTotal > 0 ? 'bg-[#15803D]' : 'bg-[#0F766E]'
            }`}
            style={{ width: `${overallPct}%` }}
          />
        </div>

        {/* Sub-tab switch */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5E7EB] bg-[#FAF8F5] p-1">
          <button
            type="button"
            onClick={() => setSubTab('trips')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              subTab === 'trips'
                ? 'bg-white text-[#111827] shadow-sm'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5 text-[#0F766E]" />
            Per-Trip ({doneTripItems}/{totalTripItems})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('global')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              subTab === 'global'
                ? 'bg-white text-[#111827] shadow-sm'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5 text-[#0F766E]" />
            Global Prep ({doneGlobalItems}/{totalGlobalItems})
          </button>
        </div>
      </section>

      {subTab === 'trips' ? (
        <div className="space-y-4">
          {/* Trip selector pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedTripId('all')}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                selectedTripId === 'all'
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#6B7280]'
              }`}
            >
              All Trips
            </button>
            {sortedTrips.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTripId(t.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  selectedTripId === t.id
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>

          {shownTrips.map((trip) => {
            const done = trip.checklist.filter((c) => c.done).length;
            const total = trip.checklist.length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;

            return (
              <article key={trip.id} className="card-editorial p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#111827]">{trip.title}</h3>
                    <p className="text-[11.5px] text-[#6B7280]">
                      {trip.countries.join(', ')} · {trip.travelWindow}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      pct === 100 && total > 0
                        ? 'bg-[#15803D]/12 text-[#15803D]'
                        : 'bg-[#FAF8F5] text-[#111827] border border-[#E5E7EB]'
                    }`}
                  >
                    {done}/{total}
                  </span>
                </div>

                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]/80">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      pct === 100 && total > 0 ? 'bg-[#15803D]' : 'bg-[#0F766E]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Items */}
                <ul className="mt-3 space-y-1.5">
                  {trip.checklist.length === 0 ? (
                    <li className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAF8F5] px-3 py-3 text-center text-xs text-[#6B7280]">
                      No items yet — add your first bucket-list idea below.
                    </li>
                  ) : (
                    trip.checklist.map((item) => (
                      <li
                        key={item.id}
                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                          item.done
                            ? 'border-[#15803D]/20 bg-[#15803D]/[0.04]'
                            : 'border-[#E5E7EB]/80 bg-[#FAF8F5]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic();
                            onToggleTripItem(trip.id, item.id);
                          }}
                          aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            item.done
                              ? 'border-[#15803D] bg-[#15803D] text-white'
                              : 'border-[#D1D5DB] bg-white hover:border-[#0F766E]'
                          }`}
                        >
                          {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </button>
                        <span
                          onClick={() => {
                            triggerHaptic();
                            onToggleTripItem(trip.id, item.id);
                          }}
                          className={`flex-1 cursor-pointer text-[13px] leading-snug ${
                            item.done ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                          }`}
                        >
                          {item.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteTripItem(trip.id, item.id)}
                          aria-label="Delete item"
                          className="rounded-lg p-1 text-[#9CA3AF] transition hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))
                  )}
                </ul>

                {/* One-tap packing presets */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#6B7280]">
                    <Backpack className="h-3 w-3 text-[#0F766E]" />
                    Pack preset:
                  </span>
                  {PACKING_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(trip, preset.items)}
                      className="rounded-full border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0F766E] transition hover:border-[#0F766E]/40 hover:bg-[#0F766E]/8"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>

                {/* Add item */}
                <form onSubmit={(e) => handleTripAdd(e, trip.id)} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={newItemDrafts[trip.id] || ''}
                    onChange={(e) =>
                      setNewItemDrafts((prev) => ({ ...prev, [trip.id]: e.target.value }))
                    }
                    placeholder="Add bucket-list item or task..."
                    className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#115E59]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </form>
              </article>
            );
          })}
        </div>
      ) : (
        <article className="card-editorial p-4 space-y-3">
          <div>
            <h3 className="text-base font-bold text-[#111827]">Global Year-Round Prep</h3>
            <p className="text-xs text-[#6B7280]">
              Passport, insurance, eSIMs, forex & rail alerts across all 2027 trips.
            </p>
          </div>

          <ul className="space-y-1.5">
            {globalChecklist.map((item) => (
              <li
                key={item.id}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  item.done
                    ? 'border-[#15803D]/20 bg-[#15803D]/[0.04]'
                    : 'border-[#E5E7EB]/80 bg-[#FAF8F5]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic();
                    onToggleGlobalItem(item.id);
                  }}
                  aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                    item.done
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#D1D5DB] bg-white hover:border-[#0F766E]'
                  }`}
                >
                  {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </button>
                <div
                  onClick={() => {
                    triggerHaptic();
                    onToggleGlobalItem(item.id);
                  }}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <p
                    className={`text-[13px] leading-snug ${
                      item.done ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                    }`}
                  >
                    {item.text}
                  </p>
                  {item.category && (
                    <span className="mt-1 inline-block rounded-full border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6B7280]">
                      {item.category}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteGlobalItem(item.id)}
                  aria-label="Delete global prep item"
                  className="rounded-lg p-1 text-[#9CA3AF] transition hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          {/* Add global prep item */}
          <form onSubmit={handleGlobalAdd} className="space-y-2 border-t border-[#E5E7EB]/80 pt-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={globalDraft}
                onChange={(e) => setGlobalDraft(e.target.value)}
                placeholder="Add global prep essential..."
                className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E]"
              />
              <select
                value={globalCategory}
                onChange={(e) => setGlobalCategory(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-medium text-[#111827] outline-none focus:border-[#0F766E]"
              >
                {GLOBAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#115E59]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add to Global Prep
            </button>
          </form>
        </article>
      )}
    </div>
  );
};
