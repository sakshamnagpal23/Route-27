import React, { useEffect, useState } from 'react';
import { Calendar, CheckSquare, Globe2, Link2, Plane, Plus, X } from 'lucide-react';
import type { ChecklistItem, TransportMode, Trip, TripLink, TripScope, TripStatus } from '../types/travel';
import { getActiveCurrency } from '../utils/currency';
import { generateId } from '../utils/format';

interface TripFormModalProps {
  open: boolean;
  defaultOrigin: string;
  editingTrip: Trip | null;
  onClose: () => void;
  onSave: (trip: Trip) => void;
}

const STATUS_OPTIONS: { value: TripStatus; label: string }[] = [
  { value: 'planning', label: 'Planning' },
  { value: 'watching', label: 'Watching Fares' },
  { value: 'booked', label: 'Booked' },
  { value: 'completed', label: 'Completed' },
];

export const TripFormModal: React.FC<TripFormModalProps> = ({
  open,
  defaultOrigin,
  editingTrip,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<TripScope>('international');
  const [transportMode, setTransportMode] = useState<TransportMode>('flight');
  const [countries, setCountries] = useState<string[]>([]);
  const [countryInput, setCountryInput] = useState('');
  const [origin, setOrigin] = useState(defaultOrigin);
  const [destinationsText, setDestinationsText] = useState('');
  const [isRoundTrip, setIsRoundTrip] = useState(true);
  const [travelWindow, setTravelWindow] = useState('');
  const [departDate, setDepartDate] = useState('2027-04-10');
  const [returnDate, setReturnDate] = useState('2027-04-18');
  const [days, setDays] = useState('8');
  const [targetFare, setTargetFare] = useState('30000');
  const [budget, setBudget] = useState('80000');
  const [visaNote, setVisaNote] = useState('');
  const [highlights, setHighlights] = useState('');
  const [status, setStatus] = useState<TripStatus>('planning');
  const [initialChecklist, setInitialChecklist] = useState<string[]>([]);
  const [checklistInput, setChecklistInput] = useState('');
  const [links, setLinks] = useState<TripLink[]>([]);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTrip) {
      setTitle(editingTrip.title);
      setScope(editingTrip.scope === 'domestic' ? 'domestic' : 'international');
      setTransportMode(editingTrip.transportMode || 'flight');
      setCountries(editingTrip.countries);
      setOrigin(editingTrip.origin);
      setDestinationsText(editingTrip.destinations.join(', '));
      setIsRoundTrip(editingTrip.isRoundTrip);
      setTravelWindow(editingTrip.travelWindow);
      setDepartDate(editingTrip.departDate);
      setReturnDate(editingTrip.returnDate);
      setDays(String(editingTrip.days));
      setTargetFare(String(editingTrip.targetFare));
      setBudget(String(editingTrip.budget));
      setVisaNote(editingTrip.visaNote);
      setHighlights(editingTrip.highlights);
      setStatus(editingTrip.status);
      setInitialChecklist([]);
      setLinks(editingTrip.links || []);
    } else {
      setTitle('');
      setScope('international');
      setTransportMode('flight');
      setCountries([]);
      setOrigin(defaultOrigin || 'DEL');
      setDestinationsText('');
      setIsRoundTrip(true);
      setTravelWindow('Jul 2027');
      setDepartDate('2027-07-10');
      setReturnDate('2027-07-18');
      setDays('8');
      setTargetFare('28000');
      setBudget('75000');
      setVisaNote('');
      setHighlights('');
      setStatus('planning');
      setInitialChecklist([]);
      setLinks([]);
    }
    setCountryInput('');
    setChecklistInput('');
    setLinkLabel('');
    setLinkUrl('');
    setError(null);
  }, [open, editingTrip, defaultOrigin]);

  if (!open) return null;

  const addCountryTag = (raw?: string) => {
    const text = (raw ?? countryInput).trim();
    if (!text) return;
    const parts = text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...countries];
    for (const part of parts) {
      if (!next.some((c) => c.toLowerCase() === part.toLowerCase())) {
        next.push(part);
      }
    }
    setCountries(next);
    setCountryInput('');
  };

  const removeCountryTag = (index: number) => {
    setCountries((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addChecklistSeed = () => {
    const text = checklistInput.trim();
    if (!text) return;
    setInitialChecklist((prev) => [...prev, text]);
    setChecklistInput('');
  };

  const addQuickLink = () => {
    const label = linkLabel.trim();
    let url = linkUrl.trim();
    if (!label || !url) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    setLinks((prev) => [...prev, { id: generateId('lnk'), label, url }]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a trip title.');
      return;
    }

    const finalCountries = [...countries];
    if (countryInput.trim()) {
      for (const part of countryInput.split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!finalCountries.some((c) => c.toLowerCase() === part.toLowerCase())) {
          finalCountries.push(part);
        }
      }
    }

    if (finalCountries.length === 0) {
      setError('Add at least one country for this trip.');
      return;
    }

    const parsedDests = destinationsText
      .split(',')
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean);

    if (parsedDests.length === 0) {
      setError('Enter at least one destination airport code (e.g. SGN or HAN, DAD).');
      return;
    }

    const extraItems: ChecklistItem[] = initialChecklist.map((text) => ({
      id: generateId('chk'),
      text,
      done: false,
    }));

    const pendingItem = checklistInput.trim();
    if (pendingItem) {
      extraItems.push({ id: generateId('chk'), text: pendingItem, done: false });
    }

    const finalLinks = [...links];
    if (linkLabel.trim() && linkUrl.trim()) {
      const normalizedUrl = /^https?:\/\//i.test(linkUrl.trim())
        ? linkUrl.trim()
        : `https://${linkUrl.trim()}`;
      finalLinks.push({ id: generateId('lnk'), label: linkLabel.trim(), url: normalizedUrl });
    }

    const savedTrip: Trip = {
      id: editingTrip ? editingTrip.id : generateId('trip'),
      title: trimmedTitle,
      scope,
      transportMode,
      countries: finalCountries,
      origin: transportMode === 'flight' ? (origin.trim().toUpperCase() || defaultOrigin || 'DEL').slice(0, 5) : (origin.trim() || 'Delhi'),
      destinations: transportMode === 'flight' ? parsedDests : destinationsText.split(',').map((d) => d.trim()).filter(Boolean),
      isRoundTrip,
      travelWindow: travelWindow.trim() || '2027',
      departDate: departDate || '2027-07-10',
      returnDate: isRoundTrip ? (returnDate || departDate || '2027-07-18') : departDate || '2027-07-10',
      days: Math.max(1, Number(days) || 1),
      targetFare: Math.max(0, Math.round(Number(targetFare) || 0)),
      budget: Math.max(0, Math.round(Number(budget) || 0)),
      visaNote: visaNote.trim(),
      highlights: highlights.trim(),
      status,
      fareLogs: editingTrip ? editingTrip.fareLogs : [],
      checklist: editingTrip ? [...editingTrip.checklist, ...extraItems] : extraItems,
      expenses: editingTrip ? editingTrip.expenses : [],
      legDates: editingTrip?.legDates,
      links: finalLinks,
      split: editingTrip?.split,
      journal: editingTrip?.journal,
    };

    onSave(savedTrip);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={editingTrip ? 'Edit trip' : 'Add new trip'}
      >
        {/* Sheet Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white/95 px-5 py-4 backdrop-blur-md">
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              {editingTrip ? 'Edit Trip' : 'Add Trip / Country'}
            </h2>
            <p className="text-[11.5px] text-[#6B7280]">
              {editingTrip ? 'Update route, budget, countries, or notes.' : 'Plan a single or multi-country solo adventure.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-2 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-[#C2410C]/25 bg-[#C2410C]/8 px-3.5 py-2.5 text-xs font-medium text-[#C2410C]">
              {error}
            </div>
          )}

          {/* Scope Toggle: International vs Local (India) */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-1">
            <button
              type="button"
              onClick={() => setScope('international')}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                scope === 'international'
                  ? 'bg-[#0F766E] text-white shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              International
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('domestic');
                if (countries.length === 0) setCountries(['India']);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                scope === 'domestic'
                  ? 'bg-[#0F766E] text-white shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Local (India)
            </button>
          </div>

          {/* Title & Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#111827]">Trip Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Vietnam Coastal Run"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TripStatus)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Country Tags */}
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
              <Globe2 className="h-3.5 w-3.5 text-[#0F766E]" />
              Countries * <span className="font-normal text-[#6B7280]">(multi-country supported)</span>
            </label>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-2 focus-within:border-[#0F766E] focus-within:ring-2 focus-within:ring-[#0F766E]/15">
              {countries.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {countries.map((country, idx) => (
                    <span
                      key={`${country}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/20 bg-[#0F766E]/8 px-2.5 py-1 text-xs font-semibold text-[#0F766E]"
                    >
                      {country}
                      <button
                        type="button"
                        onClick={() => removeCountryTag(idx)}
                        className="rounded-full p-0.5 hover:bg-[#0F766E]/15"
                        aria-label={`Remove ${country}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={countryInput}
                  onChange={(e) => setCountryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addCountryTag();
                    }
                  }}
                  placeholder="Type country & press Enter (e.g., Vietnam)"
                  className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none"
                />
                <button
                  type="button"
                  onClick={() => addCountryTag()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F5] px-2.5 py-1 text-xs font-semibold text-[#0F766E] border border-[#E5E7EB] hover:bg-[#0F766E]/10"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>
          </div>

          {/* Route & Transport Mode */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                <Plane className="h-3.5 w-3.5 text-[#0F766E]" />
                Travel Mode & Route
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#6B7280]">
                <input
                  type="checkbox"
                  checked={isRoundTrip}
                  onChange={(e) => setIsRoundTrip(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F766E]"
                />
                Round-trip
              </label>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-1">
              {(['flight', 'bus', 'train', 'road'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTransportMode(m)}
                  className={`rounded-lg py-1.5 text-[11px] font-bold capitalize transition ${
                    transportMode === m
                      ? 'bg-white text-[#111827] shadow-2xs'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">Origin</label>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) =>
                    setOrigin(transportMode === 'flight' ? e.target.value.toUpperCase() : e.target.value)
                  }
                  placeholder={transportMode === 'flight' ? 'DEL' : 'Delhi'}
                  className={`w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-bold text-[#111827] outline-none focus:border-[#0F766E] ${
                    transportMode === 'flight' ? 'uppercase tracking-wider' : ''
                  }`}
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">
                  {transportMode === 'flight'
                    ? 'Destination IATA(s) — use `/` for alternates'
                    : 'Destination(s), comma-separated'}
                </label>
                <input
                  type="text"
                  value={destinationsText}
                  onChange={(e) =>
                    setDestinationsText(
                      transportMode === 'flight' ? e.target.value.toUpperCase() : e.target.value
                    )
                  }
                  placeholder={transportMode === 'flight' ? 'HAN, DAD, SGN or CEB/MNL' : 'Bir'}
                  className={`w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-semibold text-[#111827] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E] ${
                    transportMode === 'flight' ? 'uppercase tracking-wide' : ''
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Dates & Duration */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
              <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
              Travel Window & Dates (used for deep links)
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">Window / Month</label>
                <input
                  type="text"
                  value={travelWindow}
                  onChange={(e) => setTravelWindow(e.target.value)}
                  placeholder="Late Oct – Nov 2027"
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">Days</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-semibold text-[#111827] outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>
            <div className={`grid gap-2.5 ${isRoundTrip ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">Departure Date</label>
                <input
                  type="date"
                  value={departDate}
                  onChange={(e) => setDepartDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#111827] outline-none focus:border-[#0F766E]"
                />
              </div>
              {isRoundTrip && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#6B7280]">Return Date</label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#111827] outline-none focus:border-[#0F766E]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Target Fare & Total Budget */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">
                {transportMode === 'bus'
                  ? `Target Bus Fare (${getActiveCurrency().symbol})`
                  : transportMode === 'train'
                    ? `Target Train Fare (${getActiveCurrency().symbol})`
                    : transportMode === 'road'
                      ? `Fuel / Road Est. (${getActiveCurrency().symbol})`
                      : `Target Flight Fare (${getActiveCurrency().symbol})`}
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={targetFare}
                onChange={(e) => setTargetFare(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#111827] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">
                Total Trip Budget ({getActiveCurrency().symbol})
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#111827] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>
          </div>

          {/* Visa Note & Highlights */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">Visa & Entry Note</label>
            <input
              type="text"
              value={visaNote}
              onChange={(e) => setVisaNote(e.target.value)}
              placeholder="e.g., e-Visa 14 days prior, passport 6m validity..."
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Route & Accommodation Highlights
            </label>
            <textarea
              rows={2}
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Hostel hubs, scenic train legs, key neighborhoods..."
              className="w-full resize-none rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
            />
          </div>

          {/* Quick Links / Portals */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-2.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
              <Link2 className="h-3.5 w-3.5 text-[#0F766E]" />
              Quick Links (e-Visa, Rail, Bookings)
            </span>
            {links.length > 0 && (
              <div className="space-y-1.5">
                {links.map((lnk) => (
                  <div
                    key={lnk.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#111827]">{lnk.label}</span>
                      <span className="ml-1.5 truncate text-[11px] text-[#6B7280]">{lnk.url}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLinks((prev) => prev.filter((item) => item.id !== lnk.id))}
                      aria-label={`Remove ${lnk.label}`}
                      className="text-[#6B7280] hover:text-[#C2410C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Label (e.g., e-Visa)"
                className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
              />
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={addQuickLink}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E]/8"
              >
                Add
              </button>
            </div>
          </div>

          {/* Checklist seed items */}
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
              <CheckSquare className="h-3.5 w-3.5 text-[#0F766E]" />
              {editingTrip ? 'Add More Checklist Items' : 'Initial Checklist / Bucket-List Items'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={checklistInput}
                onChange={(e) => setChecklistInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChecklistSeed();
                  }
                }}
                placeholder="e.g., Book sleeper train Hanoi → Hue"
                className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#0F766E]"
              />
              <button
                type="button"
                onClick={addChecklistSeed}
                className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E]/8"
              >
                Add
              </button>
            </div>
            {initialChecklist.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {initialChecklist.map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-[#111827]"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => setInitialChecklist((prev) => prev.filter((_, i) => i !== idx))}
                      className="ml-2 text-[#6B7280] hover:text-[#C2410C]"
                      aria-label="Remove checklist item"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 py-3.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-semibold text-[#111827] transition hover:bg-[#FAF8F5]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#115E59]"
          >
            {editingTrip ? 'Save Changes' : 'Create Trip'}
          </button>
        </div>
      </form>
    </div>
  );
};
