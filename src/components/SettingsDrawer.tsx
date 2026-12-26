import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  Eraser,
  Globe2,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Plane,
  RefreshCw,
  RotateCcw,
  Share,
  Share2,
  ShieldCheck,
  Sun,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppState } from '../types/travel';
import type { CloudUser } from '../utils/api';
import { SUPPORTED_CURRENCIES } from '../utils/currency';
import { formatBackupAge } from '../utils/format';
import { exportStateAsJSON, shareBackupJSON, validateAndParseImport } from '../utils/storage';

export type ThemePreference = 'light' | 'dark' | 'system';

interface SettingsDrawerProps {
  open: boolean;
  state: AppState;
  theme: ThemePreference;
  cloudUser: CloudUser | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onChangeTheme: (theme: ThemePreference) => void;
  onClose: () => void;
  onUpdateOrigin: (origin: string) => void;
  onUpdateCurrency: (currency: string) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSyncNow: () => void;
  onBackupCompleted: () => void;
  onClearSampleFares: () => void;
  onImportState: (imported: AppState) => void;
  onStartFresh: () => void;
  onRequestReset: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  state,
  theme,
  cloudUser,
  syncStatus,
  onChangeTheme,
  onClose,
  onUpdateOrigin,
  onUpdateCurrency,
  onOpenAuth,
  onLogout,
  onSyncNow,
  onBackupCompleted,
  onClearSampleFares,
  onImportState,
  onStartFresh,
  onRequestReset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [originDraft, setOriginDraft] = useState(state.defaultOrigin);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setOriginDraft(state.defaultOrigin);
      setFeedback(null);
    }
  }, [open, state.defaultOrigin]);

  if (!open) return null;

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const sampleFareCount = state.trips.reduce(
    (sum, t) => sum + t.fareLogs.filter((l) => l.isSample).length,
    0
  );

  const handleSaveOrigin = () => {
    const cleaned = originDraft.trim().toUpperCase().slice(0, 5) || 'DEL';
    setOriginDraft(cleaned);
    onUpdateOrigin(cleaned);
    setFeedback({ type: 'success', message: `Default origin set to ${cleaned}.` });
  };

  const handleExport = () => {
    exportStateAsJSON(state);
    onBackupCompleted();
    setFeedback({ type: 'success', message: 'JSON backup downloaded safely.' });
  };

  const handleShareBackup = async () => {
    try {
      const mode = await shareBackupJSON(state);
      if (mode === 'cancelled') return;
      onBackupCompleted();
      setFeedback({
        type: 'success',
        message: mode === 'shared' ? 'Backup shared cleanly.' : 'JSON backup downloaded safely.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Could not share backup. Try Export JSON instead.',
      });
    }
  };

  const handleClearSamples = () => {
    onClearSampleFares();
    setFeedback({
      type: 'success',
      message: `Removed ${sampleFareCount} starter benchmark fare logs.`,
    });
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateAndParseImport(text);
      onImportState(parsed);
      setFeedback({
        type: 'success',
        message: `Imported ${parsed.trips.length} trips & ${parsed.globalChecklist.length} prep items.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not read backup file.',
      });
    } finally {
      event.target.value = '';
    }
  };

  const totalCountries = new Set(state.trips.flatMap((t) => t.countries.map((c) => c.toLowerCase()))).size;
  const backupAgeLabel = formatBackupAge(state.lastBackupAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/35 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Route 27 Settings"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-5 py-4 backdrop-blur-md">
          <div>
            <h2 className="text-base font-bold text-[#111827]">Settings & Backup</h2>
            <p className="text-[11.5px] text-[#6B7280]">
              {state.trips.length} trips · {totalCountries} countries · Saved locally
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#111827]"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-[#15803D]/25 bg-[#15803D]/8 text-[#15803D]'
                  : 'border-[#C2410C]/25 bg-[#C2410C]/8 text-[#C2410C]'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Cloud Account & Sync */}
          <div className="card-editorial p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
                  <Cloud className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#111827]">
                    {cloudUser ? cloudUser.name : 'Cloud Account & Sync'}
                  </p>
                  <p className="truncate text-xs text-[#6B7280]">
                    {cloudUser
                      ? `${cloudUser.email} · ${
                          syncStatus === 'syncing'
                            ? 'Syncing...'
                            : syncStatus === 'error'
                              ? 'Offline / retry'
                              : 'Synced'
                        }`
                      : 'Sign in to sync trips, flights & splits across devices.'}
                  </p>
                </div>
              </div>
            </div>

            {cloudUser ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FAF8F5]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#6B7280]" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In / Create Free Account
              </button>
            )}
          </div>

          {/* Local status */}
          <div className="card-editorial flex items-start gap-3 p-4">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
              {isOnline ? <ShieldCheck className="h-4.5 w-4.5" /> : <WifiOff className="h-4.5 w-4.5" />}
            </div>
            <div>
              <p className="text-sm font-semibold text-[#111827]">100% Offline-Ready & Private</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">
                Fonts, icons, and data are bundled locally — zero API keys or logins. Status:{' '}
                <strong className={isOnline ? 'text-[#15803D]' : 'text-[#C2410C]'}>
                  {isOnline ? 'Online' : 'Offline Mode'}
                </strong>
                .
              </p>
            </div>
          </div>

          {/* Appearance / Theme */}
          <div className="card-editorial p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              Appearance
            </p>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-1">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'Auto', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                    theme === id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#0F766E]" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Default origin airport & currency */}
          <div className="card-editorial p-4 space-y-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                <Plane className="h-3.5 w-3.5 text-[#0F766E]" />
                Default Home Airport
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={originDraft}
                  onChange={(e) => setOriginDraft(e.target.value.toUpperCase())}
                  maxLength={5}
                  placeholder="DEL"
                  className="w-28 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-sm font-bold uppercase tracking-wider text-[#111827] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15"
                />
                <button
                  type="button"
                  onClick={handleSaveOrigin}
                  className="rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#115E59]"
                >
                  Save Default
                </button>
              </div>
            </div>

            <div className="border-t border-[#E5E7EB]/80 pt-3">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                <Globe2 className="h-3.5 w-3.5 text-[#0F766E]" />
                Home Currency
              </label>
              <select
                value={state.defaultCurrency}
                onChange={(e) => {
                  onUpdateCurrency(e.target.value);
                  setFeedback({ type: 'success', message: `Currency switched to ${e.target.value}.` });
                }}
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#111827] outline-none focus:border-[#0F766E]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Updates all cards, charts, splits & Google Flights/Skyscanner deep links.
              </p>
            </div>
          </div>

          {/* Backup & Restore */}
          <div className="card-editorial space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                Data Backup & Restore
              </p>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  state.lastBackupAt
                    ? 'bg-[#15803D]/10 text-[#15803D]'
                    : 'bg-[#C2410C]/10 text-[#C2410C]'
                }`}
              >
                {backupAgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#115E59]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleShareBackup}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#0F766E]/25 bg-[#0F766E]/8 px-3 py-2.5 text-xs font-semibold text-[#0F766E] transition hover:bg-[#0F766E]/15"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share Backup
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#111827] transition hover:bg-[#FAF8F5]"
            >
              <Upload className="h-3.5 w-3.5 text-[#0F766E]" />
              Import Backup (JSON)
            </button>

            {sampleFareCount > 0 && (
              <button
                type="button"
                onClick={handleClearSamples}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#6B7280] transition hover:border-[#111827]/30 hover:text-[#111827]"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Starter Fare Samples ({sampleFareCount})
              </button>
            )}

            <button
              type="button"
              onClick={onStartFresh}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#111827] transition hover:border-[#0F766E]/40"
            >
              <Globe2 className="h-3.5 w-3.5 text-[#0F766E]" />
              Start Fresh (Run Welcome Setup)
            </button>

            <button
              type="button"
              onClick={onRequestReset}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#C2410C]/25 bg-[#C2410C]/5 px-4 py-2 text-xs font-semibold text-[#C2410C] transition hover:bg-[#C2410C]/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Sample Trips
            </button>
          </div>

          {/* Home screen tip */}
          <div className="card-editorial p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              Add to Home Screen
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
              <strong className="text-[#111827]">iPhone / Safari:</strong> Tap{' '}
              <Share className="inline h-3.5 w-3.5 text-[#0F766E]" /> Share → <em>Add to Home Screen</em>.
              <br />
              <strong className="text-[#111827]">Android / Chrome:</strong> Open menu (⋮) → <em>Install app</em> or <em>Add to Home screen</em>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
