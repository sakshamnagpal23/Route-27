import React, { useState } from 'react';
import {
  Bed,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  MapPin,
  NotebookPen,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { DayLog, DaySpot, DaySpotType, Trip } from '../types/travel';
import { formatShortDate, generateId } from '../utils/format';

interface TripDayLogSectionProps {
  trip: Trip;
  onUpdateJournal: (tripId: string, journal: DayLog[]) => void;
}

const SPOT_META: Record<
  DaySpotType,
  { label: string; icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  visit: {
    label: 'Visit',
    icon: MapPin,
    badgeClass: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/20',
  },
  eat: {
    label: 'Eat',
    icon: Utensils,
    badgeClass: 'bg-[#D97706]/10 text-[#B45309] border-[#D97706]/25',
  },
  todo: {
    label: 'To-do',
    icon: CheckSquare,
    badgeClass: 'bg-[#FAF8F5] text-[#6B7280] border-[#E5E7EB]',
  },
  stay: {
    label: 'Stay',
    icon: Bed,
    badgeClass: 'bg-[#0284C7]/10 text-[#0369A1] border-[#0284C7]/20',
  },
};

function addDaysISO(isoDate: string, offsetDays: number): string | undefined {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offsetDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TripDayLogSection: React.FC<TripDayLogSectionProps> = ({
  trip,
  onUpdateJournal,
}) => {
  const [open, setOpen] = useState(false);
  const [spotDrafts, setSpotDrafts] = useState<Record<string, string>>({});
  const [spotTypes, setSpotTypes] = useState<Record<string, DaySpotType>>({});
  const [editingHighlightFor, setEditingHighlightFor] = useState<string | null>(null);
  const [highlightDraft, setHighlightDraft] = useState('');

  const journal = trip.journal || [];
  const totalSpots = journal.reduce((sum, d) => sum + d.spots.length, 0);
  const doneSpots = journal.reduce((sum, d) => sum + d.spots.filter((s) => s.done).length, 0);

  const commit = (next: DayLog[]) => {
    onUpdateJournal(trip.id, next);
  };

  const handleAddDay = () => {
    const nextDayNum = journal.length > 0 ? Math.max(...journal.map((d) => d.dayNumber)) + 1 : 1;
    const nextDate = addDaysISO(trip.departDate, nextDayNum - 1);
    const newDay: DayLog = {
      id: generateId('day'),
      dayNumber: nextDayNum,
      date: nextDate,
      title: `Day ${nextDayNum}`,
      highlight: '',
      spots: [],
    };
    commit([...journal, newDay]);
  };

  const handleDeleteDay = (dayId: string) => {
    commit(journal.filter((d) => d.id !== dayId));
  };

  const handleAddSpot = (e: React.FormEvent, dayId: string) => {
    e.preventDefault();
    const name = (spotDrafts[dayId] || '').trim();
    if (!name) return;
    const type: DaySpotType = spotTypes[dayId] || 'visit';
    const newSpot: DaySpot = {
      id: generateId('spt'),
      name,
      type,
      done: false,
    };
    commit(
      journal.map((d) => (d.id === dayId ? { ...d, spots: [...d.spots, newSpot] } : d))
    );
    setSpotDrafts((prev) => ({ ...prev, [dayId]: '' }));
    try {
      navigator.vibrate?.(10);
    } catch {
      // No-op where unsupported
    }
  };

  const handleToggleSpot = (dayId: string, spotId: string) => {
    try {
      navigator.vibrate?.(10);
    } catch {
      // No-op where unsupported
    }
    commit(
      journal.map((d) =>
        d.id === dayId
          ? {
              ...d,
              spots: d.spots.map((s) => (s.id === spotId ? { ...s, done: !s.done } : s)),
            }
          : d
      )
    );
  };

  const handleDeleteSpot = (dayId: string, spotId: string) => {
    commit(
      journal.map((d) =>
        d.id === dayId ? { ...d, spots: d.spots.filter((s) => s.id !== spotId) } : d
      )
    );
  };

  const handleSaveHighlight = (dayId: string) => {
    commit(
      journal.map((d) =>
        d.id === dayId ? { ...d, highlight: highlightDraft.trim() } : d
      )
    );
    setEditingHighlightFor(null);
    setHighlightDraft('');
  };

  return (
    <div className="mt-2.5 border-t border-[#E5E7EB]/75 pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-[11.5px] font-semibold text-[#6B7280] transition hover:text-[#111827]"
      >
        <span className="inline-flex items-center gap-1.5">
          <NotebookPen className="h-3.5 w-3.5 text-[#0F766E]" />
          Day-by-Day Log
          {journal.length > 0 && (
            <span className="rounded-full border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#111827]">
              {journal.length}d · {doneSpots}/{totalSpots}
            </span>
          )}
        </span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="mt-2.5 animate-fade-in space-y-2.5">
          {journal.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAF8F5] px-3 py-4 text-center text-xs text-[#6B7280]">
              Track places to visit, cafés to eat at, and each day&apos;s highlight as you go.
            </div>
          ) : (
            journal
              .slice()
              .sort((a, b) => a.dayNumber - b.dayNumber)
              .map((day) => {
                const activeType = spotTypes[day.id] || 'visit';
                const isEditingHl = editingHighlightFor === day.id;

                return (
                  <div
                    key={day.id}
                    className="rounded-2xl border border-[#E5E7EB]/85 bg-[#FAF8F5]/75 p-3 space-y-2"
                  >
                    {/* Day header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111827]">
                          Day {day.dayNumber}
                          {day.date ? (
                            <span className="font-medium text-[#6B7280]">
                              {' '}· {formatShortDate(day.date)}
                            </span>
                          ) : null}
                          {day.title && day.title !== `Day ${day.dayNumber}` ? (
                            <span className="font-semibold text-[#0F766E]"> — {day.title}</span>
                          ) : null}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDay(day.id)}
                        aria-label={`Delete Day ${day.dayNumber}`}
                        className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Highlight of the day */}
                    {isEditingHl ? (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={highlightDraft}
                          onChange={(e) => setHighlightDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveHighlight(day.id);
                            if (e.key === 'Escape') setEditingHighlightFor(null);
                          }}
                          placeholder="Highlight of the day..."
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-[#0F766E] bg-white px-2.5 py-1 text-[11.5px] text-[#111827] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveHighlight(day.id)}
                          className="rounded-lg bg-[#0F766E] px-2.5 py-1 text-[10.5px] font-bold text-white"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHighlightFor(day.id);
                          setHighlightDraft(day.highlight || '');
                        }}
                        className="flex w-full items-start gap-1.5 rounded-xl border border-[#E5E7EB]/70 bg-white px-2.5 py-1.5 text-left text-[11px] transition hover:border-[#0F766E]/40"
                      >
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#D97706]" />
                        <span className={day.highlight ? 'text-[#111827]' : 'text-[#9CA3AF]'}>
                          {day.highlight || 'Tap to add highlight of the day...'}
                        </span>
                      </button>
                    )}

                    {/* Spots / To-dos / Food */}
                    {day.spots.length > 0 && (
                      <ul className="space-y-1">
                        {day.spots.map((spot) => {
                          const meta = SPOT_META[spot.type] || SPOT_META.visit;
                          const Icon = meta.icon;
                          return (
                            <li
                              key={spot.id}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11.5px] transition ${
                                spot.done
                                  ? 'border-[#15803D]/20 bg-[#15803D]/[0.04]'
                                  : 'border-[#E5E7EB]/80 bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleSpot(day.id, spot.id)}
                                aria-label={spot.done ? 'Mark undone' : 'Mark done'}
                                className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
                                  spot.done
                                    ? 'border-[#15803D] bg-[#15803D] text-white'
                                    : 'border-[#D1D5DB] bg-white hover:border-[#0F766E]'
                                }`}
                              >
                                {spot.done && <Check className="h-3 w-3 stroke-[3]" />}
                              </button>
                              <span
                                className={`inline-flex shrink-0 items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold ${meta.badgeClass}`}
                              >
                                <Icon className="h-2.5 w-2.5" />
                                {meta.label}
                              </span>
                              <span
                                onClick={() => handleToggleSpot(day.id, spot.id)}
                                className={`min-w-0 flex-1 cursor-pointer truncate ${
                                  spot.done ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                                }`}
                              >
                                {spot.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteSpot(day.id, spot.id)}
                                aria-label={`Remove ${spot.name}`}
                                className="rounded p-0.5 text-[#9CA3AF] hover:text-[#C2410C]"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Quick add spot form */}
                    <form onSubmit={(e) => handleAddSpot(e, day.id)} className="flex gap-1.5 pt-0.5">
                      <select
                        value={activeType}
                        onChange={(e) =>
                          setSpotTypes((prev) => ({
                            ...prev,
                            [day.id]: e.target.value as DaySpotType,
                          }))
                        }
                        aria-label="Entry type"
                        className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1.5 text-[10.5px] font-semibold text-[#111827] outline-none focus:border-[#0F766E]"
                      >
                        <option value="visit">Visit</option>
                        <option value="eat">Eat</option>
                        <option value="todo">To-do</option>
                        <option value="stay">Stay</option>
                      </select>
                      <input
                        type="text"
                        value={spotDrafts[day.id] || ''}
                        onChange={(e) =>
                          setSpotDrafts((prev) => ({ ...prev, [day.id]: e.target.value }))
                        }
                        placeholder="Add spot, café, or task..."
                        className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E]"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-0.5 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#115E59]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </form>
                  </div>
                );
              })
          )}

          <button
            type="button"
            onClick={handleAddDay}
            className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[#0F766E]/35 bg-[#0F766E]/[0.04] px-3 py-2 text-xs font-semibold text-[#0F766E] transition hover:bg-[#0F766E]/10"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Day {journal.length > 0 ? Math.max(...journal.map((d) => d.dayNumber)) + 1 : 1}
          </button>
        </div>
      )}
    </div>
  );
};
