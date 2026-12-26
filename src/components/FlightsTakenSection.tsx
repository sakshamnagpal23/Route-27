import React, { useRef, useState } from 'react';
import { Edit3, PlaneTakeoff, Plus, Trash2 } from 'lucide-react';
import type { FlightCabin, FlightTaken } from '../types/travel';
import { getActiveCurrency } from '../utils/currency';
import { formatCompactINR, formatINR, formatShortDate, generateId, getTodayISO } from '../utils/format';

interface FlightsTakenSectionProps {
  flights: FlightTaken[];
  defaultOrigin: string;
  onSaveFlight: (flight: FlightTaken) => void;
  onDeleteFlight: (flightId: string) => void;
}

const CABIN_LABELS: Record<FlightCabin, string> = {
  economy: 'Economy',
  premium: 'Premium Eco',
  business: 'Business',
  first: 'First',
};

export const FlightsTakenSection: React.FC<FlightsTakenSectionProps> = ({
  flights,
  defaultOrigin,
  onSaveFlight,
  onDeleteFlight,
}) => {
  const [formOpen, setFormOpen] = useState(flights.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [airline, setAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [from, setFrom] = useState(defaultOrigin || 'DEL');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [price, setPrice] = useState('');
  const [seat, setSeat] = useState('');
  const [cabin, setCabin] = useState<FlightCabin>('economy');
  const [bookingRef, setBookingRef] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const curr = getActiveCurrency();

  const sortedFlights = [...flights].sort((a, b) => b.date.localeCompare(a.date));
  const uniqueAirports = new Set(flights.flatMap((f) => [f.from.toUpperCase(), f.to.toUpperCase()]).filter(Boolean)).size;
  const totalSpent = flights.reduce((sum, f) => sum + (Number.isFinite(f.price) ? f.price : 0), 0);

  const resetForm = () => {
    setEditingId(null);
    setAirline('');
    setFlightNumber('');
    setFrom(defaultOrigin || 'DEL');
    setTo('');
    setDate(getTodayISO());
    setPrice('');
    setSeat('');
    setCabin('economy');
    setBookingRef('');
    setNotes('');
    setError(null);
  };

  const handleEdit = (flt: FlightTaken) => {
    setEditingId(flt.id);
    setAirline(flt.airline);
    setFlightNumber(flt.flightNumber);
    setFrom(flt.from);
    setTo(flt.to);
    setDate(flt.date);
    setPrice(flt.price > 0 ? String(flt.price) : '');
    setSeat(flt.seat || '');
    setCabin(flt.cabin || 'economy');
    setBookingRef(flt.bookingRef || '');
    setNotes(flt.notes || '');
    setFormOpen(true);
    setError(null);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fromCode = from.trim().toUpperCase();
    const toCode = to.trim().toUpperCase();
    if (!fromCode || !toCode) {
      setError('Enter both departure and arrival airports.');
      return;
    }

    onSaveFlight({
      id: editingId || generateId('flt'),
      airline: airline.trim() || 'Airline',
      flightNumber: flightNumber.trim().toUpperCase(),
      from: fromCode,
      to: toCode,
      date: date || getTodayISO(),
      price: Math.max(0, Math.round(Number(price) || 0)),
      seat: seat.trim().toUpperCase() || undefined,
      cabin,
      bookingRef: bookingRef.trim().toUpperCase() || undefined,
      notes: notes.trim() || undefined,
    });

    resetForm();
    setFormOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Stats Banner */}
      <section className="card-editorial-soft p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              Flight Logbook
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#111827]">
              Flights you&apos;ve taken.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (formOpen && !editingId) {
                setFormOpen(false);
              } else {
                resetForm();
                setFormOpen(true);
              }
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#115E59]"
          >
            <Plus className="h-3.5 w-3.5" />
            {formOpen && !editingId ? 'Close' : 'Log Flight'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-lg font-extrabold tabular-nums text-[#111827]">{flights.length}</p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Flights</p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-lg font-extrabold tabular-nums text-[#0F766E]">{uniqueAirports}</p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Airports</p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-2.5 py-2.5 text-center">
            <p className="text-[15px] leading-7 font-extrabold tabular-nums text-[#111827]">
              {formatCompactINR(totalSpent)}
            </p>
            <p className="text-[10.5px] font-medium text-[#6B7280]">Spent</p>
          </div>
        </div>
      </section>

      {/* Add / Edit Flight Form */}
      {formOpen && (
        <form ref={formRef} onSubmit={handleSubmit} className="card-editorial p-4 space-y-3 animate-fade-in">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#111827]">
              {editingId ? 'Edit Flight' : 'Log a Flight Taken'}
            </p>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormOpen(false);
                }}
                className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
              >
                Cancel
              </button>
            )}
          </div>
          {error && (
            <p className="rounded-xl bg-[#C2410C]/10 px-3 py-2 text-xs font-semibold text-[#C2410C]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">From (IATA) *</label>
              <input
                type="text"
                value={from}
                onChange={(e) => setFrom(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="HKG"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-bold uppercase tracking-wider text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">To (IATA) *</label>
              <input
                type="text"
                value={to}
                onChange={(e) => setTo(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="HND"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-bold uppercase tracking-wider text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Airline</label>
              <input
                type="text"
                value={airline}
                onChange={(e) => setAirline(e.target.value)}
                placeholder="Cathay Pacific, IndiGo..."
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Flight #</label>
              <input
                type="text"
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                placeholder="CX 542"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold uppercase text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-[11px] text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">
                Price ({curr.code})
              </label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Seat</label>
              <input
                type="text"
                value={seat}
                onChange={(e) => setSeat(e.target.value.toUpperCase())}
                placeholder="14A"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs uppercase text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Cabin</label>
              <select
                value={cabin}
                onChange={(e) => setCabin(e.target.value as FlightCabin)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
              >
                <option value="economy">Economy</option>
                <option value="premium">Premium Economy</option>
                <option value="business">Business</option>
                <option value="first">First</option>
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[10.5px] font-medium text-[#6B7280]">Booking Ref (PNR)</label>
              <input
                type="text"
                value={bookingRef}
                onChange={(e) => setBookingRef(e.target.value.toUpperCase())}
                placeholder="Optional"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs uppercase text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (window view, lounge, delay...)"
            className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
          />

          <button
            type="submit"
            className="w-full rounded-xl bg-[#0F766E] py-2.5 text-xs font-bold text-white hover:bg-[#115E59]"
          >
            {editingId ? 'Save Changes' : 'Save Flight to Logbook'}
          </button>
        </form>
      )}

      {/* Logged flights list */}
      {sortedFlights.length === 0 ? (
        <div className="card-editorial p-8 text-center">
          <PlaneTakeoff className="mx-auto h-7 w-7 text-[#6B7280]/60" />
          <p className="mt-2 text-sm font-bold text-[#111827]">No flights logged yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Keep a permanent record of every route, flight number, seat, and fare you flew.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sortedFlights.map((flt) => (
            <article key={flt.id} className="card-editorial p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-base font-extrabold tracking-wide text-[#111827]">
                      {flt.from} <span className="text-[#0F766E]">→</span> {flt.to}
                    </span>
                    {flt.flightNumber && (
                      <span className="rounded-md border border-[#E5E7EB] bg-[#FAF8F5] px-1.5 py-0.5 text-[10.5px] font-bold text-[#0F766E]">
                        {flt.flightNumber}
                      </span>
                    )}
                    {flt.cabin && flt.cabin !== 'economy' && (
                      <span className="rounded-md bg-[#0F766E]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                        {CABIN_LABELS[flt.cabin]}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    <strong className="text-[#111827]">{flt.airline}</strong> · {formatShortDate(flt.date)}
                    {flt.seat ? ` · Seat ${flt.seat}` : ''}
                    {flt.bookingRef ? ` · Ref ${flt.bookingRef}` : ''}
                  </p>
                  {flt.notes && <p className="mt-1 text-[11.5px] text-[#6B7280]">{flt.notes}</p>}
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  {flt.price > 0 && (
                    <span className="text-sm font-extrabold tabular-nums text-[#111827]">
                      {formatINR(flt.price)}
                    </span>
                  )}
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleEdit(flt)}
                      aria-label={`Edit ${flt.from} to ${flt.to}`}
                      className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#FAF8F5] hover:text-[#0F766E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFlight(flt.id)}
                      aria-label={`Delete ${flt.from} to ${flt.to}`}
                      className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
