import React, { useState } from 'react';
import {
  ArrowRight,
  Bus,
  CalendarDays,
  CalendarPlus,
  Car,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  FileText,
  MapPin,
  Plane,
  Plus,
  Share2,
  TrainFront,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { DayLog, TransportMode, Trip, TripScope, TripStatus } from '../types/travel';
import {
  formatCompactINR,
  formatINR,
  formatRelativeDays,
  formatRoute,
  getCostPerDay,
  getDaysUntil,
  getLatestFare,
  getTrackedSpend,
} from '../utils/format';
import { computeSplitSummary } from '../utils/splitMath';
import { TripDayLogSection } from './TripDayLogSection';

interface ItineraryTabProps {
  trips: Trip[];
  onAddTrip: () => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (trip: Trip) => void;
  onAddCountry: (tripId: string, country: string) => void;
  onRemoveCountry: (tripId: string, country: string) => void;
  onJumpToFlights: (tripId: string) => void;
  onJumpToChecklist: (tripId: string) => void;
  onJumpToSplit: (tripId: string) => void;
  onUpdateTripJournal: (tripId: string, journal: DayLog[]) => void;
  onExportIcs: (trip: Trip) => void;
  onShareTrip: (trip: Trip) => void;
}

const STATUS_BADGE: Record<TripStatus, { label: string; className: string }> = {
  planning: {
    label: 'Planning',
    className: 'bg-[#FAF8F5] text-[#6B7280] border-[#E5E7EB]',
  },
  watching: {
    label: 'Watching',
    className: 'bg-[#0F766E]/8 text-[#0F766E] border-[#0F766E]/20',
  },
  booked: {
    label: 'Booked',
    className: 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/20',
  },
  completed: {
    label: 'Completed',
    className: 'bg-[#15803D]/12 text-[#15803D] border-[#15803D]/25',
  },
};

export const ItineraryTab: React.FC<ItineraryTabProps> = ({
  trips,
  onAddTrip,
  onEditTrip,
  onDeleteTrip,
  onAddCountry,
  onRemoveCountry,
  onJumpToFlights,
  onJumpToChecklist,
  onJumpToSplit,
  onUpdateTripJournal,
  onExportIcs,
  onShareTrip,
}) => {
  const [scopeFilter, setScopeFilter] = useState<'all' | TripScope>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TripStatus>('all');
  const [addingCountryFor, setAddingCountryFor] = useState<string | null>(null);
  const [countryDraft, setCountryDraft] = useState('');

  const sortedTrips = [...trips].sort((a, b) => a.departDate.localeCompare(b.departDate));
  const intlCount = trips.filter((t) => (t.scope || 'international') === 'international').length;
  const domesticCount = trips.filter((t) => t.scope === 'domestic').length;

  const scopedTrips =
    scopeFilter === 'all'
      ? sortedTrips
      : sortedTrips.filter((t) => (t.scope || 'international') === scopeFilter);

  const filteredTrips =
    statusFilter === 'all' ? scopedTrips : scopedTrips.filter((t) => t.status === statusFilter);

  const uniqueCountries = new Set(
    scopedTrips.flatMap((t) => t.countries.map((c) => c.toLowerCase()))
  ).size;
  const totalDays = scopedTrips.reduce((sum, t) => sum + t.days, 0);
  const totalBudget = scopedTrips.reduce((sum, t) => sum + t.budget, 0);

  // Next upcoming trip
  const nextTrip = scopedTrips.find((t) => {
    const days = getDaysUntil(t.departDate);
    return t.status !== 'completed' && days !== null && days >= 0;
  });
  const nextTripRel = nextTrip ? formatRelativeDays(nextTrip.departDate) : null;
  const nextTripLatest = nextTrip ? getLatestFare(nextTrip) : null;
  const nextTripDelta = nextTrip && nextTripLatest ? nextTripLatest.price - nextTrip.targetFare : null;

  const handleConfirmAddCountry = (tripId: string) => {
    const clean = countryDraft.trim();
    if (!clean) {
      setAddingCountryFor(null);
      return;
    }
    onAddCountry(tripId, clean);
    setCountryDraft('');
    setAddingCountryFor(null);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Editorial overview hero */}
      <section className="card-editorial-soft p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              2027 Solo Season
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#111827] sm:text-2xl">
              Your route, mapped out.
            </h2>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E]">
            <Compass className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2">
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-lg font-extrabold tabular-nums text-[#111827]">{scopedTrips.length}</p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Trips</p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-lg font-extrabold tabular-nums text-[#0F766E]">{uniqueCountries}</p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">
              {scopeFilter === 'domestic' ? 'Region' : 'Countries'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-lg font-extrabold tabular-nums text-[#111827]">{totalDays}</p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Days</p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-[15px] leading-7 font-extrabold tabular-nums text-[#111827]">
              {formatCompactINR(totalBudget)}
            </p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Budget</p>
          </div>
        </div>

        {/* Scope switcher: All / International / Local (India) */}
        <div className="mt-3.5 grid grid-cols-3 gap-1 rounded-2xl border border-[#E5E7EB] bg-[#FAF8F5] p-1">
          {(
            [
              { id: 'all', label: `All (${trips.length})` },
              { id: 'international', label: `Intl (${intlCount})` },
              { id: 'domestic', label: `India (${domesticCount})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setScopeFilter(opt.id)}
              className={`rounded-xl py-1.5 text-xs font-bold transition ${
                scopeFilter === opt.id
                  ? 'bg-white text-[#111827] shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Next Up Countdown Strip */}
        {nextTrip && nextTripRel && (
          <div className="mt-3.5 flex items-center justify-between gap-3 rounded-2xl border border-[#0F766E]/20 bg-[#0F766E]/[0.045] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[#0F766E] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  {nextTripRel}
                </span>
                <span className="truncate text-xs font-bold text-[#111827]">{nextTrip.title}</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
                {nextTrip.countries.join(', ')}
                {nextTripLatest && nextTripDelta !== null ? (
                  <>
                    {' '}· Latest fare{' '}
                    <strong className={nextTripDelta <= 0 ? 'text-[#15803D]' : 'text-[#C2410C]'}>
                      {formatINR(nextTripLatest.price)}
                    </strong>
                  </>
                ) : null}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToFlights(nextTrip.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white border border-[#E5E7EB] px-2.5 py-1.5 text-[11px] font-bold text-[#0F766E] shadow-2xs transition hover:border-[#0F766E]/40"
            >
              Fares
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </section>

      {/* Filter rail */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(['all', 'watching', 'planning', 'booked', 'completed'] as const).map((key) => {
          const active = statusFilter === key;
          const count = key === 'all' ? scopedTrips.length : scopedTrips.filter((t) => t.status === key).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                active
                  ? 'border-[#0F766E] bg-[#0F766E] text-white shadow-sm'
                  : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#0F766E]/40 hover:text-[#111827]'
              }`}
            >
              {key} <span className={active ? 'text-white/80' : 'text-[#9CA3AF]'}>({count})</span>
            </button>
          );
        })}
      </div>

      {/* Timeline list */}
      {filteredTrips.length === 0 ? (
        <div className="card-editorial p-8 text-center">
          <MapPin className="mx-auto h-7 w-7 text-[#6B7280]/60" />
          <p className="mt-2 text-sm font-bold text-[#111827]">No trips match this filter</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Switch filters or add a new trip to keep building your 2027 route.
          </p>
          <button
            type="button"
            onClick={onAddTrip}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Trip / Country
          </button>
        </div>
      ) : (
        <div className="relative space-y-3.5 pl-4 sm:pl-5">
          {/* Vertical timeline line */}
          <div
            className="absolute left-[5px] top-4 bottom-4 w-[2px] rounded-full bg-gradient-to-b from-[#0F766E]/45 via-[#E5E7EB] to-[#E5E7EB]"
            aria-hidden="true"
          />

          {filteredTrips.map((trip) => {
            const latestFare = getLatestFare(trip);
            const delta = latestFare ? latestFare.price - trip.targetFare : null;
            const doneCount = trip.checklist.filter((c) => c.done).length;
            const totalItems = trip.checklist.length;
            const pct = totalItems > 0 ? Math.round((doneCount / totalItems) * 100) : 0;
            const spent = getTrackedSpend(trip);
            const perDay = getCostPerDay(trip.budget, trip.days);
            const daysUntil = getDaysUntil(trip.departDate);
            const splitSummary =
              trip.split && trip.split.expenses.length > 0
                ? computeSplitSummary(trip.split)
                : null;
            const mySplitBalance =
              splitSummary && trip.split
                ? splitSummary.balances.find((b) => b.memberId === trip.split?.members[0]?.id)
                : null;
            const badge = STATUS_BADGE[trip.status];
            const mode: TransportMode = trip.transportMode || 'flight';
            const RouteIcon =
              mode === 'bus' ? Bus : mode === 'train' ? TrainFront : mode === 'road' ? Car : Plane;
            const fareLabel =
              mode === 'bus'
                ? 'Target Bus Fare'
                : mode === 'train'
                  ? 'Target Train Fare'
                  : mode === 'road'
                    ? 'Fuel / Road Est.'
                    : 'Target Flight Fare';
            const firstPlace = trip.scope === 'domestic' ? trip.title : trip.countries[0] || trip.title;
            const countdownLabel =
              trip.status === 'completed' || daysUntil === null
                ? null
                : daysUntil === 0
                  ? `Today — ${firstPlace}`
                  : daysUntil === 1
                    ? `1 day to ${firstPlace}`
                    : daysUntil > 1
                      ? `${daysUntil} days to ${firstPlace}`
                      : null;

            return (
              <article key={trip.id} className="relative">
                {/* Timeline node dot */}
                <span
                  className={`absolute -left-[15px] top-6 h-3 w-3 rounded-full border-2 border-[#FAF8F5] shadow-sm sm:-left-[19px] ${
                    trip.status === 'booked' || trip.status === 'completed'
                      ? 'bg-[#15803D]'
                      : trip.status === 'watching'
                        ? 'bg-[#0F766E]'
                        : 'bg-[#9CA3AF]'
                  }`}
                  aria-hidden="true"
                />

                <div className="card-editorial p-4 transition hover:border-[#D1D5DB]">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F5] border border-[#E5E7EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#111827]">
                          <CalendarDays className="h-3 w-3 text-[#0F766E]" />
                          {trip.travelWindow} · {trip.days}d
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {trip.scope === 'domestic' && (
                          <span className="rounded-full border border-[#C2410C]/20 bg-[#C2410C]/8 px-2 py-0.5 text-[10.5px] font-semibold text-[#C2410C]">
                            Local · India
                          </span>
                        )}
                        <span className="rounded-full bg-[#FAF8F5] border border-[#E5E7EB]/80 px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#6B7280]">
                          {formatCompactINR(perDay)}/day
                        </span>
                        {countdownLabel && (
                          <span className="rounded-full bg-[#0F766E]/8 border border-[#0F766E]/18 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E]">
                            {countdownLabel}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-lg font-bold tracking-tight text-[#111827]">
                        {trip.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onExportIcs(trip)}
                        aria-label={`Export ${trip.title} calendar (.ics)`}
                        title="Add to Calendar (.ics)"
                        className="rounded-xl p-1.5 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#0F766E]"
                      >
                        <CalendarPlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareTrip(trip)}
                        aria-label={`Share ${trip.title} read-only link`}
                        title="Share read-only link"
                        className="rounded-xl p-1.5 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#0F766E]"
                      >
                        <Share2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTrip(trip)}
                        aria-label={`Edit ${trip.title}`}
                        className="rounded-xl p-1.5 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#0F766E]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTrip(trip)}
                        aria-label={`Delete ${trip.title}`}
                        className="rounded-xl p-1.5 text-[#6B7280] transition hover:bg-[#C2410C]/8 hover:text-[#C2410C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Country pills with inline add/remove */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {trip.countries.map((country) => (
                      <span
                        key={country}
                        className="group inline-flex items-center gap-1 rounded-full border border-[#0F766E]/18 bg-[#0F766E]/6 pl-2.5 pr-1.5 py-0.5 text-[11.5px] font-semibold text-[#0F766E]"
                      >
                        {country}
                        {trip.countries.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveCountry(trip.id, country)}
                            aria-label={`Remove ${country} from ${trip.title}`}
                            className="rounded-full p-0.5 text-[#0F766E]/60 transition hover:bg-[#0F766E]/15 hover:text-[#C2410C]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}

                    {addingCountryFor === trip.id ? (
                      <span className="inline-flex items-center gap-1">
                        <input
                          type="text"
                          value={countryDraft}
                          onChange={(e) => setCountryDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmAddCountry(trip.id);
                            }
                            if (e.key === 'Escape') {
                              setAddingCountryFor(null);
                              setCountryDraft('');
                            }
                          }}
                          placeholder="Country..."
                          autoFocus
                          className="w-28 rounded-full border border-[#0F766E] bg-white px-2.5 py-0.5 text-[11.5px] text-[#111827] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmAddCountry(trip.id)}
                          className="rounded-full bg-[#0F766E] px-2 py-0.5 text-[10.5px] font-semibold text-white"
                        >
                          Add
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCountryFor(trip.id);
                          setCountryDraft('');
                        }}
                        className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-[#D1D5DB] px-2 py-0.5 text-[11px] font-medium text-[#6B7280] transition hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        <Plus className="h-3 w-3" /> {trip.scope === 'domestic' ? 'Stop' : 'Country'}
                      </button>
                    )}
                  </div>

                  {/* Route strip */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#111827]">
                      <RouteIcon className="h-3.5 w-3.5 text-[#0F766E]" />
                      {formatRoute(trip)}
                    </span>
                    {latestFare && delta !== null ? (
                      <button
                        type="button"
                        onClick={() => onJumpToFlights(trip.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          delta <= 0
                            ? 'bg-[#15803D]/12 text-[#15803D]'
                            : 'bg-[#C2410C]/10 text-[#C2410C]'
                        }`}
                      >
                        {delta <= 0 ? (
                          <TrendingDown className="h-3 w-3" />
                        ) : (
                          <TrendingUp className="h-3 w-3" />
                        )}
                        {formatINR(latestFare.price)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onJumpToFlights(trip.id)}
                        className="text-[11px] font-semibold text-[#0F766E] hover:underline"
                      >
                        Track fare →
                      </button>
                    )}
                  </div>

                  {/* Target vs Budget row */}
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[#E5E7EB]/70 bg-white px-3 py-2">
                      <p className="text-[10.5px] font-medium text-[#6B7280]">{fareLabel}</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#111827]">
                        {formatINR(trip.targetFare)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E5E7EB]/70 bg-white px-3 py-2">
                      <p className="text-[10.5px] font-medium text-[#6B7280]">
                        {spent > 0 ? `Budget (${formatCompactINR(spent)} spent)` : 'Total Trip Budget'}
                      </p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#111827]">
                        {formatINR(trip.budget)}
                      </p>
                    </div>
                  </div>

                  {/* Live Group Split Strip (auto-updated when bills are added) */}
                  {splitSummary && mySplitBalance && (
                    <button
                      type="button"
                      onClick={() => onJumpToSplit(trip.id)}
                      className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-[#0F766E]/20 bg-[#0F766E]/[0.045] px-3 py-2 text-left text-xs transition hover:border-[#0F766E]/40"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
                        <Users className="h-3.5 w-3.5 text-[#0F766E]" />
                        Group Total: <strong className="tabular-nums">{formatINR(splitSummary.totalSpend)}</strong>
                      </span>
                      <span className="font-bold tabular-nums text-[#0F766E]">
                        Your share: {formatINR(mySplitBalance.share)} →
                      </span>
                    </button>
                  )}

                  {/* Highlights & Visa note */}
                  {(trip.highlights || trip.visaNote) && (
                    <div className="mt-3 space-y-1.5 text-xs leading-relaxed">
                      {trip.highlights && (
                        <p className="text-[#374151]">{trip.highlights}</p>
                      )}
                      {trip.visaNote && (
                        <p className="flex items-start gap-1.5 rounded-xl bg-[#FAF8F5] px-2.5 py-2 text-[11.5px] text-[#6B7280]">
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                          <span>{trip.visaNote}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Quick Links */}
                  {trip.links && trip.links.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {trip.links.map((lnk) => (
                        <a
                          key={lnk.id}
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] transition hover:border-[#0F766E]/40 hover:bg-[#0F766E]/5"
                        >
                          {lnk.label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Checklist bar */}
                  <button
                    type="button"
                    onClick={() => onJumpToChecklist(trip.id)}
                    className="mt-3 block w-full text-left"
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span className="inline-flex items-center gap-1 text-[#6B7280]">
                        <CheckCircle2 className={`h-3.5 w-3.5 ${pct === 100 && totalItems > 0 ? 'text-[#15803D]' : 'text-[#0F766E]'}`} />
                        Bucket list: {doneCount}/{totalItems}
                      </span>
                      <span className="font-semibold tabular-nums text-[#111827]">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]/80">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct === 100 && totalItems > 0 ? 'bg-[#15803D]' : 'bg-[#0F766E]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>

                  {/* Day-by-Day Log (Places to Visit, Eat, To-do, Highlights) */}
                  <TripDayLogSection
                    trip={trip}
                    onUpdateJournal={onUpdateTripJournal}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
