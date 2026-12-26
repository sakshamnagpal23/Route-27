import React, { useState } from 'react';
import { Compass, LogIn, Plane, Sparkles } from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '../utils/currency';

interface OnboardingModalProps {
  open: boolean;
  onComplete: (options: {
    name: string;
    homeAirport: string;
    currency: string;
    includeSamples: boolean;
  }) => void;
  onOpenLogin: () => void;
}

const AIRPORT_PRESETS = [
  { code: 'HKG', city: 'Hong Kong', currency: 'HKD' },
  { code: 'DEL', city: 'Delhi', currency: 'INR' },
  { code: 'BOM', city: 'Mumbai', currency: 'INR' },
  { code: 'SIN', city: 'Singapore', currency: 'SGD' },
  { code: 'LHR', city: 'London', currency: 'GBP' },
  { code: 'DXB', city: 'Dubai', currency: 'AED' },
  { code: 'TYO', city: 'Tokyo', currency: 'JPY' },
  { code: 'JFK', city: 'New York', currency: 'USD' },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onComplete,
  onOpenLogin,
}) => {
  const [name, setName] = useState('');
  const [homeAirport, setHomeAirport] = useState('HKG');
  const [currency, setCurrency] = useState('HKD');
  const [includeSamples, setIncludeSamples] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete({
      name: name.trim(),
      homeAirport: (homeAirport.trim().toUpperCase() || 'HKG').slice(0, 5),
      currency,
      includeSamples,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/45 backdrop-blur-xs sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl max-h-[94vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Route 27"
      >
        <div className="border-b border-[#E5E7EB] bg-white px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="Route 27" className="h-9 w-9 rounded-xl shadow-xs" />
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-[#111827]">
                  Welcome to Route 27
                </h2>
                <p className="text-[11.5px] text-[#6B7280]">Your personal travel command center.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-1.5 text-[11px] font-bold text-[#0F766E] hover:border-[#0F766E]/40"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">
              Your Name <span className="font-normal text-[#6B7280]">(optional)</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Alex"
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
              <Plane className="h-3.5 w-3.5 text-[#0F766E]" />
              Home Airport
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {AIRPORT_PRESETS.map((p) => {
                const active = homeAirport === p.code;
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => {
                      setHomeAirport(p.code);
                      setCurrency(p.currency);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#0F766E]/40'
                    }`}
                  >
                    {p.code} · {p.city}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={homeAirport}
              onChange={(e) => setHomeAirport(e.target.value.toUpperCase())}
              maxLength={5}
              placeholder="HKG, DEL, LHR..."
              className="w-32 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-bold uppercase tracking-wider text-[#111827] outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">Home Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#111827] outline-none focus:border-[#0F766E]"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIncludeSamples(false)}
              className={`rounded-2xl border p-3 text-left transition ${
                !includeSamples
                  ? 'border-[#0F766E] bg-[#0F766E]/[0.06]'
                  : 'border-[#E5E7EB] bg-white'
              }`}
            >
              <Compass className="h-4 w-4 text-[#0F766E]" />
              <p className="mt-1.5 text-xs font-bold text-[#111827]">Start Fresh</p>
              <p className="mt-0.5 text-[10.5px] text-[#6B7280]">Blank planner ready for your trips.</p>
            </button>
            <button
              type="button"
              onClick={() => setIncludeSamples(true)}
              className={`rounded-2xl border p-3 text-left transition ${
                includeSamples
                  ? 'border-[#0F766E] bg-[#0F766E]/[0.06]'
                  : 'border-[#E5E7EB] bg-white'
              }`}
            >
              <Sparkles className="h-4 w-4 text-[#0F766E]" />
              <p className="mt-1.5 text-xs font-bold text-[#111827]">Sample Trips</p>
              <p className="mt-0.5 text-[10.5px] text-[#6B7280]">6 international 2027 templates.</p>
            </button>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#0F766E] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#115E59]"
          >
            Start Planning
          </button>

          <p className="text-center text-[10.5px] text-[#6B7280]">
            Works 100% offline. Create a free account anytime to sync across devices.
          </p>
        </div>
      </form>
    </div>
  );
};
