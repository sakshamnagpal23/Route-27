import React, { useEffect, useRef, useState } from 'react';
import {
  Bus,
  Car,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plane,
  Plus,
  Search,
  TrainFront,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { FareLog, FlightTaken, Trip } from '../types/travel';
import { buildFlightDeepLinks, getAirportOptions } from '../utils/deepLinks';
import { getActiveCurrency } from '../utils/currency';
import {
  formatINR,
  formatRoute,
  formatShortDate,
  generateId,
  getLatestFare,
  getLowestFare,
  getSortedFareLogs,
  getTodayISO,
} from '../utils/format';
import { FareSparkline } from './FareSparkline';
import { FlightsTakenSection } from './FlightsTakenSection';

interface FlightsTabProps {
  trips: Trip[];
  flightsTaken: FlightTaken[];
  defaultOrigin: string;
  focusTripId: string | null;
  onClearFocus: () => void;
  onAddFareLog: (tripId: string, log: FareLog) => void;
  onDeleteFareLog: (tripId: string, logId: string) => void;
  onUpdateLegDate: (tripId: string, legKey: string, date: string) => void;
  onSaveFlightTaken: (flight: FlightTaken) => void;
  onDeleteFlightTaken: (flightId: string) => void;
}

export const FlightsTab: React.FC<FlightsTabProps> = ({
  trips,
  flightsTaken,
  defaultOrigin,
  focusTripId,
  onClearFocus,
  onAddFareLog,
  onDeleteFareLog,
  onUpdateLegDate,
  onSaveFlightTaken,
  onDeleteFlightTaken,
}) => {
  const [subTab, setSubTab] = useState<'watch' | 'taken'>('watch');
  const [loggingTripId, setLoggingTripId] = useState<string | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [expandedLegs, setExpandedLegs] = useState<Record<string, boolean>>({});
  const [selectedAirports, setSelectedAirports] = useState<Record<string, Record<number, string>>>({});
  const [filterMode, setFilterMode] = useState<'all' | 'deals' | 'over'>('all');

  // Log form fields
  const [price, setPrice] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [airline, setAirline] = useState('');
  const [stops, setStops] = useState('Non-stop');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (focusTripId && cardRefs.current[focusTripId]) {
      cardRefs.current[focusTripId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onClearFocus();
    }
  }, [focusTripId, onClearFocus]);

  const sortedTrips = [...trips].sort((a, b) => a.departDate.localeCompare(b.departDate));

  const dealsCount = sortedTrips.filter((t) => {
    const latest = getLatestFare(t);
    return latest && latest.price <= t.targetFare;
  }).length;

  const overCount = sortedTrips.filter((t) => {
    const latest = getLatestFare(t);
    return latest && latest.price > t.targetFare;
  }).length;

  const visibleTrips = sortedTrips.filter((t) => {
    if (filterMode === 'all') return true;
    const latest = getLatestFare(t);
    if (!latest) return false;
    return filterMode === 'deals' ? latest.price <= t.targetFare : latest.price > t.targetFare;
  });

  const openLogForm = (trip: Trip) => {
    if (loggingTripId === trip.id) {
      setLoggingTripId(null);
      return;
    }
    const latest = getLatestFare(trip);
    setLoggingTripId(trip.id);
    setPrice(latest ? String(latest.price) : String(trip.targetFare));
    setDate(getTodayISO());
    setAirline(latest?.airline || '');
    setStops(latest?.stops || '1 stop');
    setNotes('');
    setFormError(null);
  };

  const handleSaveLog = (e: React.FormEvent, tripId: string) => {
    e.preventDefault();
    const numericPrice = Math.round(Number(price));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError(`Enter a valid fare in ${getActiveCurrency().code}.`);
      return;
    }
    const newLog: FareLog = {
      id: generateId('fare'),
      price: numericPrice,
      date: date || getTodayISO(),
      airline: airline.trim() || 'Mixed Airlines',
      stops: stops.trim() || '1 stop',
      notes: notes.trim() || undefined,
      isSample: false,
    };
    onAddFareLog(tripId, newLog);
    setLoggingTripId(null);
    setFormError(null);
    setExpandedHistory((prev) => ({ ...prev, [tripId]: true }));
  };

  const selectAltAirport = (tripId: string, destIdx: number, code: string) => {
    setSelectedAirports((prev) => ({
      ...prev,
      [tripId]: {
        ...(prev[tripId] || {}),
        [destIdx]: code,
      },
    }));
  };

  const activeCurr = getActiveCurrency();

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Sub-tab switch: Fare Watch vs Flights Taken */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5E7EB] bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setSubTab('watch')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'watch'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          Fare Watch
        </button>
        <button
          type="button"
          onClick={() => setSubTab('taken')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            subTab === 'taken'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Plane className="h-3.5 w-3.5" />
          Flights Taken ({flightsTaken.length})
        </button>
      </div>

      {subTab === 'taken' ? (
        <FlightsTakenSection
          flights={flightsTaken}
          defaultOrigin={defaultOrigin}
          onSaveFlight={onSaveFlightTaken}
          onDeleteFlight={onDeleteFlightTaken}
        />
      ) : (
        <>
          {/* Header banner explaining Zero-API-Key flow */}
          <section className="card-editorial-soft p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                  Zero-API-Key Tracker
                </p>
                <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#111827]">
                  Live links. Real logs.
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                  Tap Google Flights or Skyscanner for live {activeCurr.code} fares, switch alternate hubs, edit leg dates, and log what you see.
                </p>
              </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E]">
            <Search className="h-5 w-5" />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filterMode === 'all'
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-[#E5E7EB] bg-[#FAF8F5] text-[#6B7280]'
            }`}
          >
            All Routes ({sortedTrips.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('deals')}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filterMode === 'deals'
                ? 'border-[#15803D] bg-[#15803D] text-white'
                : 'border-[#15803D]/25 bg-[#15803D]/8 text-[#15803D]'
            }`}
          >
            Under Target ({dealsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('over')}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filterMode === 'over'
                ? 'border-[#C2410C] bg-[#C2410C] text-white'
                : 'border-[#C2410C]/25 bg-[#C2410C]/8 text-[#C2410C]'
            }`}
          >
            Above Target ({overCount})
          </button>
        </div>
      </section>

      {visibleTrips.length === 0 ? (
        <div className="card-editorial p-8 text-center">
          <Plane className="mx-auto h-7 w-7 text-[#6B7280]/60" />
          <p className="mt-2 text-sm font-bold text-[#111827]">No routes in this view</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Log live fares on your trips to compare them against your targets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTrips.map((trip) => {
            const mode = trip.transportMode || 'flight';
            const isFlight = mode === 'flight';
            const ModeIcon =
              mode === 'bus' ? Bus : mode === 'train' ? TrainFront : mode === 'road' ? Car : Plane;
            const tripAirportChoices = selectedAirports[trip.id];
            const links = buildFlightDeepLinks(trip, tripAirportChoices);
            const slashStops = isFlight
              ? trip.destinations
                  .map((raw, idx) => ({ idx, options: getAirportOptions(raw) }))
                  .filter((s) => s.options.length > 1)
              : [];

            const latest = getLatestFare(trip);
            const lowest = getLowestFare(trip);
            const sortedLogs = getSortedFareLogs(trip).reverse();
            const delta = latest ? latest.price - trip.targetFare : null;
            const isUnder = delta !== null && delta <= 0;
            const isFormOpen = loggingTripId === trip.id;
            const showHistory = Boolean(expandedHistory[trip.id]);
            const showLegs = Boolean(expandedLegs[trip.id]);

            return (
              <article
                key={trip.id}
                ref={(el) => {
                  cardRefs.current[trip.id] = el;
                }}
                className="card-editorial p-4 space-y-3.5"
              >
                {/* Route header & Delta badge */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-bold text-[#111827]">{trip.title}</h3>
                      <span className="text-xs text-[#6B7280]">· {trip.travelWindow}</span>
                    </div>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#0F766E]">
                      <ModeIcon className="h-3.5 w-3.5" />
                      {formatRoute(trip)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B7280]">
                      {trip.countries.join(', ')} · {formatShortDate(trip.departDate)}
                      {trip.isRoundTrip ? ` – ${formatShortDate(trip.returnDate)}` : ' (One-way)'}
                    </p>
                  </div>

                  {/* Delta badge */}
                  <div className="shrink-0 text-right">
                    <p className="text-[10.5px] font-medium text-[#6B7280]">
                      Target {formatINR(trip.targetFare)}
                    </p>
                    {latest ? (
                      <p className="text-lg font-extrabold leading-tight tabular-nums text-[#111827]">
                        {formatINR(latest.price)}
                      </p>
                    ) : (
                      <p className="text-xs font-semibold text-[#9CA3AF]">No log yet</p>
                    )}
                    {delta !== null && (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                          isUnder
                            ? 'bg-[#15803D]/12 text-[#15803D]'
                            : 'bg-[#C2410C]/10 text-[#C2410C]'
                        }`}
                      >
                        {isUnder ? (
                          <TrendingDown className="h-3 w-3" />
                        ) : (
                          <TrendingUp className="h-3 w-3" />
                        )}
                        {delta === 0
                          ? 'Right at target'
                          : `${formatINR(Math.abs(delta))} ${delta < 0 ? 'below' : 'above'} target`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Alternate airport switcher for slash routes */}
                {slashStops.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2 text-[11px]">
                    <span className="font-semibold text-[#6B7280]">Search hub:</span>
                    {slashStops.map(({ idx, options }) => {
                      const active = tripAirportChoices?.[idx] || options[0];
                      return (
                        <div key={idx} className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5">
                          {options.map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => selectAltAirport(trip.id, idx, code)}
                              className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold transition ${
                                active === code
                                  ? 'bg-[#0F766E] text-white'
                                  : 'text-[#6B7280] hover:text-[#111827]'
                              }`}
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Inline SVG Sparkline */}
                <FareSparkline logs={trip.fareLogs} targetFare={trip.targetFare} />

                {/* Low / Latest airline strip */}
                {latest && lowest && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                    <span className="inline-flex items-center gap-1.5">
                      <span>
                        Latest: <strong className="text-[#111827]">{latest.airline}</strong> ({latest.stops})
                      </span>
                      {latest.isSample && (
                        <span className="rounded bg-[#FAF8F5] border border-[#E5E7EB] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                          Sample
                        </span>
                      )}
                    </span>
                    <span>
                      Best logged: <strong className="tabular-nums text-[#15803D]">{formatINR(lowest.price)}</strong>
                    </span>
                  </div>
                )}

                {/* Live Deep Links + Log Price CTA */}
                {isFlight && links.primaryIsFirstLegOnly && (
                  <p className="text-[10.5px] font-medium text-[#6B7280]">
                    Note: One-way multi-city route — Skyscanner opens first leg ({links.primaryFrom} → {links.primaryTo}); use individual legs below for each hop.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {isFlight ? (
                    <>
                      <a
                        href={links.googleFlightsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        Google Flights
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                      <a
                        href={links.skyscannerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        {links.primaryIsFirstLegOnly ? 'Skyscanner (1st leg)' : 'Skyscanner'}
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                    </>
                  ) : mode === 'bus' ? (
                    <>
                      <a
                        href="https://www.redbus.in/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        redBus
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                      <a
                        href="https://www.makemytrip.com/bus-tickets/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        MMT Bus
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                    </>
                  ) : (
                    <>
                      <a
                        href="https://www.irctc.co.in/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        {mode === 'train' ? 'IRCTC' : 'Google Maps'}
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(`${trip.origin} to ${trip.destinations[0] || ''} ${mode}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/50 hover:bg-[#0F766E]/6"
                      >
                        Search {mode}
                        <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openLogForm(trip)}
                    className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#115E59]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isFormOpen ? 'Close Form' : 'Log Price'}
                  </button>
                </div>

                {/* Multi-city individual leg deep links with editable leg dates */}
                {links.isMultiCity && links.legs.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedLegs((prev) => ({ ...prev, [trip.id]: !prev[trip.id] }))
                      }
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#0F766E] hover:underline"
                    >
                      {showLegs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      {showLegs ? 'Hide' : 'Individual'} route legs & dates ({links.legs.length})
                    </button>
                    {showLegs && (
                      <div className="mt-2 space-y-1.5">
                        {links.legs.map((leg) => (
                          <div
                            key={leg.key}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#111827]">{leg.label}</span>
                              <input
                                type="date"
                                value={leg.date}
                                onChange={(e) => onUpdateLegDate(trip.id, leg.key, e.target.value)}
                                aria-label={`Date for ${leg.label}`}
                                className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#111827] outline-none focus:border-[#0F766E]"
                              />
                            </div>
                            <span className="flex items-center gap-2.5">
                              <a
                                href={leg.googleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[#0F766E] hover:underline"
                              >
                                GF ↗
                              </a>
                              <a
                                href={leg.skyscannerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[#0F766E] hover:underline"
                              >
                                Sky ↗
                              </a>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Fast inline "Log Price" form */}
                {isFormOpen && (
                  <form
                    onSubmit={(e) => handleSaveLog(e, trip.id)}
                    className="animate-fade-in space-y-2.5 rounded-2xl border border-[#0F766E]/25 bg-[#0F766E]/[0.03] p-3.5"
                  >
                    <p className="text-xs font-bold text-[#111827]">Log live fare you just saw</p>
                    {formError && (
                      <p className="text-[11px] font-semibold text-[#C2410C]">{formError}</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                          Price ({activeCurr.symbol}) *
                        </label>
                        <input
                          type="number"
                          min={100}
                          required
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          placeholder="14500"
                          className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                          Date Checked
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111827] outline-none focus:border-[#0F766E]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                          Airline
                        </label>
                        <input
                          type="text"
                          value={airline}
                          onChange={(e) => setAirline(e.target.value)}
                          placeholder="IndiGo, Qatar..."
                          className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                        />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                          Stops
                        </label>
                        <select
                          value={stops}
                          onChange={(e) => setStops(e.target.value)}
                          className="w-full rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                        >
                          <option value="Non-stop">Non-stop</option>
                          <option value="1 stop">1 stop</option>
                          <option value="2+ stops">2+ stops</option>
                          <option value="Mixed / Open jaw">Mixed / Open jaw</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                        Notes (optional)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Carry-on only, 2h layover in DOH..."
                        className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setLoggingTripId(null)}
                        className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#6B7280]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                      >
                        Save Fare
                      </button>
                    </div>
                  </form>
                )}

                {/* Fare history toggle */}
                {sortedLogs.length > 0 && (
                  <div className="border-t border-[#E5E7EB]/80 pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistory((prev) => ({ ...prev, [trip.id]: !prev[trip.id] }))
                      }
                      className="flex w-full items-center justify-between text-[11.5px] font-semibold text-[#6B7280] hover:text-[#111827]"
                    >
                      <span>Logged Fare History ({sortedLogs.length})</span>
                      {showHistory ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {showHistory && (
                      <div className="mt-2 space-y-1.5">
                        {sortedLogs.map((log) => {
                          const under = log.price <= trip.targetFare;
                          return (
                            <div
                              key={log.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB]/70 bg-[#FAF8F5] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-1.5 font-semibold text-[#111827]">
                                  <span
                                    className={`tabular-nums ${
                                      under ? 'text-[#15803D]' : 'text-[#C2410C]'
                                    }`}
                                  >
                                    {formatINR(log.price)}
                                  </span>
                                  <span className="text-[11px] font-normal text-[#6B7280]">
                                    · {log.airline} · {log.stops}
                                  </span>
                                  {log.isSample && (
                                    <span className="rounded bg-white border border-[#E5E7EB] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[#6B7280]">
                                      Sample
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10.5px] text-[#6B7280]">
                                  {formatShortDate(log.date)}
                                  {log.notes ? ` — ${log.notes}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteFareLog(trip.id, log.id)}
                                aria-label="Delete fare log"
                                className="rounded-lg p-1.5 text-[#9CA3AF] transition hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
};
