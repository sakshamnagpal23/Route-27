import React, { useState } from 'react';
import { Cloud, Lock, Mail, User, X } from 'lucide-react';
import type { AppState } from '../types/travel';
import { loginAccount, registerAccount, type AuthResponse } from '../utils/api';

interface AuthModalProps {
  open: boolean;
  currentState: AppState;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (response: AuthResponse, mode: 'login' | 'register', uploadedLocal: boolean) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  currentState,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState(currentState.profileName || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [uploadLocal, setUploadLocal] = useState(currentState.trips.length > 0 || currentState.flightsTaken.length > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const hasLocalData = currentState.trips.length > 0 || currentState.flightsTaken.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await registerAccount({
          name: name.trim(),
          email: email.trim(),
          password,
          initialState: uploadLocal ? { ...currentState, profileName: name.trim() || currentState.profileName, onboardingCompleted: true } : undefined,
        });
        onAuthenticated(res, 'register', uploadLocal);
      } else {
        const res = await loginAccount({
          email: email.trim(),
          password,
        });
        onAuthenticated(res, 'login', false);
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/45 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Route 27 Cloud Account"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                {mode === 'login' ? 'Sign In' : 'Create Free Account'}
              </h2>
              <p className="text-[11px] text-[#6B7280]">Sync trips & flights across devices</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="rounded-xl p-1.5 text-[#6B7280] hover:bg-[#FAF8F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E5E7EB] bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                mode === 'login' ? 'bg-[#0F766E] text-white' : 'text-[#6B7280]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                mode === 'register' ? 'bg-[#0F766E] text-white' : 'text-[#6B7280]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <p className="rounded-xl border border-[#C2410C]/25 bg-[#C2410C]/10 px-3 py-2 text-xs font-semibold text-[#C2410C]">
              {error}
            </p>
          )}

          {mode === 'register' && (
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#111827]">
                <User className="h-3.5 w-3.5 text-[#0F766E]" />
                Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#0F766E]"
              />
            </div>
          )}

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#111827]">
              <Mail className="h-3.5 w-3.5 text-[#0F766E]" />
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#111827]">
              <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
              Password
            </label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] outline-none focus:border-[#0F766E]"
            />
          </div>

          {mode === 'register' && hasLocalData && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#0F766E]/20 bg-[#0F766E]/[0.05] px-3 py-2.5 text-[11.5px] text-[#111827]">
              <input
                type="checkbox"
                checked={uploadLocal}
                onChange={(e) => setUploadLocal(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#0F766E]"
              />
              <span>
                Upload this device&apos;s data ({currentState.trips.length} trips
                {currentState.flightsTaken.length > 0 ? `, ${currentState.flightsTaken.length} flights` : ''}) to my new account
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#0F766E] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#115E59] disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>

          <p className="text-center text-[10.5px] text-[#6B7280]">
            Stored privately in Cloudflare D1. Offline edits still save locally first.
          </p>
        </div>
      </form>
    </div>
  );
};
