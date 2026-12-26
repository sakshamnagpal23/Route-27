import React from 'react';
import { CalendarDays, Download, ExternalLink, FileText, Plane, X } from 'lucide-react';
import type { Trip } from '../types/travel';
import { formatINR, formatRoute, formatShortDate } from '../utils/format';

interface SharedTripModalProps {
  trip: Trip | null;
  onClose: () => void;
  onImport: (trip: Trip) => void;
}

export const SharedTripModal: React.FC<SharedTripModalProps> = ({ trip, onClose, onImport }) => {
  if (!trip) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl max-h-[88vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Shared Trip Preview"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-4">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#0F766E]">
              Shared Itinerary (Read-Only)
            </p>
            <h2 className="text-base font-bold text-[#111827]">{trip.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shared preview"
            className="rounded-xl p-2 text-[#6B7280] hover:bg-[#FAF8F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {trip.countries.map((c) => (
              <span
                key={c}
                className="rounded-full border border-[#0F766E]/20 bg-[#0F766E]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]"
              >
                {c}
              </span>
            ))}
          </div>

          <div className="card-editorial p-3.5 space-y-2">
            <p className="flex items-center gap-1.5 font-bold text-[#111827]">
              <Plane className="h-3.5 w-3.5 text-[#0F766E]" />
              {formatRoute(trip)}
            </p>
            <p className="flex items-center gap-1.5 text-[#6B7280]">
              <CalendarDays className="h-3.5 w-3.5 text-[#0F766E]" />
              {trip.travelWindow} · {trip.days} days ({formatShortDate(trip.departDate)}
              {trip.isRoundTrip ? ` – ${formatShortDate(trip.returnDate)}` : ' one-way'})
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E5E7EB]/80 px-3 py-2">
                <p className="text-[10px] text-[#6B7280]">Target Fare</p>
                <p className="text-sm font-bold tabular-nums text-[#111827]">{formatINR(trip.targetFare)}</p>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E5E7EB]/80 px-3 py-2">
                <p className="text-[10px] text-[#6B7280]">Trip Budget</p>
                <p className="text-sm font-bold tabular-nums text-[#111827]">{formatINR(trip.budget)}</p>
              </div>
            </div>
          </div>

          {trip.highlights && (
            <div className="card-editorial p-3.5">
              <p className="font-bold text-[#111827] mb-1">Highlights</p>
              <p className="leading-relaxed text-[#6B7280]">{trip.highlights}</p>
            </div>
          )}

          {trip.visaNote && (
            <p className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-[#6B7280]">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
              <span>{trip.visaNote}</span>
            </p>
          )}

          {trip.checklist.length > 0 && (
            <div className="card-editorial p-3.5 space-y-1.5">
              <p className="font-bold text-[#111827]">Bucket List ({trip.checklist.length})</p>
              <ul className="space-y-1 text-[#6B7280]">
                {trip.checklist.map((item) => (
                  <li key={item.id}>• {item.text}</li>
                ))}
              </ul>
            </div>
          )}

          {trip.links && trip.links.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {trip.links.map((lnk) => (
                <a
                  key={lnk.id}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E]"
                >
                  {lnk.label}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-5 py-3.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onImport(trip)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Download className="h-3.5 w-3.5" />
            Save to My Route 27
          </button>
        </div>
      </div>
    </div>
  );
};
