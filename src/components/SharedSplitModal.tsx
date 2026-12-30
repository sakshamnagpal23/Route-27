import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ExpenseCategory, SplitExpense, SplitMode, SplitSettlement, TripSplit } from '../types/travel';
import { fetchSharedSplit, updateSharedSplit } from '../utils/api';
import { formatMoney } from '../utils/currency';
import { formatShortDate, generateId, getTodayISO } from '../utils/format';
import {
  computeSplitSummary,
  describeSplitParticipants,
  formatSplitShareText,
} from '../utils/splitMath';

interface SharedSplitModalProps {
  shareCode: string | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'flights', label: 'Flights' },
  { value: 'stays', label: 'Stays' },
  { value: 'transit', label: 'Bus / Cab' },
  { value: 'food', label: 'Food' },
  { value: 'activities', label: 'Activities' },
  { value: 'other', label: 'Other' },
];

export const SharedSplitModal: React.FC<SharedSplitModalProps> = ({
  shareCode,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tripTitle, setTripTitle] = useState('');
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [split, setSplit] = useState<TripSplit | null>(null);
  const [version, setVersion] = useState<number>(1);
  const [activeMemberId, setActiveMemberId] = useState<string>('');

  // Form fields
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [date, setDate] = useState(getTodayISO());
  const [paidBy, setPaidBy] = useState('');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [exactShares, setExactShares] = useState<Record<string, string>>({});
  const [settleView, setSettleView] = useState<'simplified' | 'direct'>('simplified');

  const loadRemote = async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSharedSplit(code);
      if (data.split) {
        setTripTitle(data.tripTitle);
        setCurrencyCode(data.currencyCode || 'INR');
        setSplit(data.split);
        setVersion(data.version || 1);
        setActiveMemberId((prev) =>
          prev && data.split?.members.some((m) => m.id === prev)
            ? prev
            : data.split?.members[0]?.id || ''
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shared split.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!shareCode) return;
    loadRemote(shareCode);
  }, [shareCode]);

  if (!shareCode) return null;

  const money = (amt: number) => formatMoney(amt, currencyCode);

  const saveRemoteSplit = async (nextSplit: TripSplit, toastMsg: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await updateSharedSplit(shareCode, nextSplit, version);
      if (res.conflict?.split) {
        setSplit(res.conflict.split);
        setVersion(res.conflict.version);
        setError(res.error || 'Someone just updated this split. Refreshed — please try again.');
        return false;
      }
      setSplit(nextSplit);
      if (typeof res.version === 'number') setVersion(res.version);
      onNotify(toastMsg);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmount('');
    setCategory('food');
    setDate(getTodayISO());
    setPaidBy(activeMemberId);
    setSplitMode('equal');
    setParticipantIds([]);
    setExactShares({});
  };

  const startEdit = (exp: SplitExpense) => {
    setEditingId(exp.id);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setDate(exp.date);
    setPaidBy(exp.paidBy);
    setSplitMode(exp.splitMode);
    setParticipantIds(exp.participantIds);
    const shares: Record<string, string> = {};
    if (exp.exactShares) {
      for (const [k, v] of Object.entries(exp.exactShares)) shares[k] = String(v);
    }
    setExactShares(shares);
  };

  const summary = split ? computeSplitSummary(split) : null;
  const memberName = (id: string) => split?.members.find((m) => m.id === id)?.name || 'Unknown';
  const effectivePayer =
    paidBy && split?.members.some((m) => m.id === paidBy)
      ? paidBy
      : activeMemberId || split?.members[0]?.id || '';
  const effectiveParticipants =
    split && participantIds.filter((id) => split.members.some((m) => m.id === id)).length > 0
      ? participantIds.filter((id) => split.members.some((m) => m.id === id))
      : split?.members.map((m) => m.id) || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!split) return;
    const numeric = Math.round(Number(amount) || 0);
    if (!title.trim() || numeric <= 0) {
      setError('Enter a bill title and valid amount.');
      return;
    }

    let finalExact: Record<string, number> | undefined;
    if (splitMode === 'exact') {
      const sum = split.members.reduce((acc, m) => acc + (Number(exactShares[m.id]) || 0), 0);
      if (Math.abs(numeric - sum) > 1) {
        setError(`Custom shares must add up to ${money(numeric)}.`);
        return;
      }
      finalExact = {};
      for (const m of split.members) {
        const val = Math.round(Number(exactShares[m.id]) || 0);
        if (val > 0) finalExact[m.id] = val;
      }
    }

    const exp: SplitExpense = {
      id: editingId || generateId('sp'),
      title: title.trim(),
      amount: numeric,
      category,
      date: date || getTodayISO(),
      paidBy: effectivePayer,
      splitMode,
      participantIds: effectiveParticipants,
      exactShares: finalExact,
    };

    const nextExpenses = editingId
      ? split.expenses.map((x) => (x.id === editingId ? exp : x))
      : [...split.expenses, exp];

    const ok = await saveRemoteSplit(
      { ...split, expenses: nextExpenses },
      editingId ? 'Updated shared bill' : 'Added shared bill!'
    );
    if (ok) resetForm();
  };

  const handleMarkPaid = async (fromId: string, toId: string, settleAmt: number) => {
    if (!split) return;
    const stl: SplitSettlement = {
      id: generateId('stl'),
      fromId,
      toId,
      amount: settleAmt,
      date: getTodayISO(),
      note: 'Marked paid',
    };
    await saveRemoteSplit(
      { ...split, settlements: [...split.settlements, stl] },
      `Marked ${money(settleAmt)} paid`
    );
  };

  const handleCopy = async () => {
    if (!split) return;
    try {
      await navigator.clipboard.writeText(formatSplitShareText(tripTitle, split, settleView));
      onNotify('Summary copied!');
    } catch {
      onNotify('Could not copy summary');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/45 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg animate-sheet-up rounded-t-3xl border border-[#E5E7EB] bg-[#FAF8F5] shadow-2xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Live Shared Group Split"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-5 w-5 shrink-0 text-[#0F766E]" />
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#0F766E]">
                Live Group Split · Shared Link
              </p>
              <h2 className="truncate text-base font-bold text-[#111827]">
                {tripTitle || 'Loading...'}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => loadRemote(shareCode)}
              aria-label="Refresh shared split"
              className="rounded-xl p-2 text-[#6B7280] hover:bg-[#FAF8F5] hover:text-[#0F766E]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shared split"
              className="rounded-xl p-2 text-[#6B7280] hover:bg-[#FAF8F5]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {error && (
            <p className="rounded-xl border border-[#C2410C]/25 bg-[#C2410C]/10 px-3 py-2 text-xs font-semibold text-[#C2410C]">
              {error}
            </p>
          )}

          {loading && !split ? (
            <div className="card-editorial p-8 text-center text-xs text-[#6B7280]">
              Loading live group split...
            </div>
          ) : split && summary ? (
            <>
              {/* Total + Copy */}
              <div className="card-editorial p-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    Total Group Spend
                  </p>
                  <p className="text-2xl font-extrabold tabular-nums text-[#111827]">
                    {money(summary.totalSpend)}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    Only this trip&apos;s shared bills are visible here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#0F766E]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>

              {/* Pick who you are */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#6B7280]">You are:</span>
                {split.members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setActiveMemberId(m.id);
                      if (!editingId) setPaidBy(m.id);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      activeMemberId === m.id
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {/* Who pays whom */}
              {(() => {
                const activeTransfers =
                  settleView === 'direct' ? summary.pairwiseSettlements : summary.settlements;
                return (
                  <div className="card-editorial p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#111827]">Who Pays Whom</p>
                      <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] p-0.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSettleView('simplified')}
                          className={`rounded-md px-2 py-0.5 ${
                            settleView === 'simplified' ? 'bg-white text-[#0F766E] shadow-2xs' : 'text-[#6B7280]'
                          }`}
                        >
                          Simplified
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettleView('direct')}
                          className={`rounded-md px-2 py-0.5 ${
                            settleView === 'direct' ? 'bg-white text-[#0F766E] shadow-2xs' : 'text-[#6B7280]'
                          }`}
                        >
                          Direct
                        </button>
                      </div>
                    </div>
                    <p className="text-[10.5px] text-[#6B7280]">
                      {settleView === 'simplified'
                        ? 'Fewest transfers total (same net amount for everyone).'
                        : 'Exact balance between each pair of friends.'}
                    </p>
                    {activeTransfers.length === 0 ? (
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                        <CheckCircle2 className="h-4 w-4" /> All settled up!
                      </p>
                    ) : (
                      activeTransfers.map((s) => (
                        <div
                          key={`${s.fromId}-${s.toId}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <strong className="text-[#C2410C] truncate">{s.fromName}</strong>
                            <ArrowRight className="h-3 w-3 shrink-0 text-[#6B7280]" />
                            <strong className="text-[#15803D] truncate">{s.toName}</strong>
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <strong className="tabular-nums text-[#111827]">{money(s.amount)}</strong>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleMarkPaid(s.fromId, s.toId, s.amount)}
                              className="rounded-lg bg-[#15803D] px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50"
                            >
                              Paid
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );
              })()}

              {/* Add / Edit Bill */}
              <form onSubmit={handleSubmit} className="card-editorial p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#111827]">
                    {editingId ? 'Edit Bill' : 'Add a Shared Bill'}
                  </p>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-[11px] font-semibold text-[#6B7280]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Café, cab, hostel..."
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={`Amount (${currencyCode})`}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={effectivePayer}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-xs font-semibold text-[#111827]"
                  >
                    {split.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        Paid: {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-xs text-[#111827]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-[10.5px] text-[#111827]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {split.members.map((m) => {
                    const checked = effectiveParticipants.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (splitMode !== 'equal') setSplitMode('equal');
                          if (checked && effectiveParticipants.length > 1) {
                            setParticipantIds(effectiveParticipants.filter((id) => id !== m.id));
                          } else if (!checked) {
                            setParticipantIds([...effectiveParticipants, m.id]);
                          }
                        }}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          checked
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                            : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {m.name}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#0F766E] py-2.5 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Bill to Group'}
                </button>
              </form>

              {/* Activity */}
              <div className="card-editorial p-4 space-y-1.5">
                <p className="text-xs font-bold text-[#111827]">Bills ({split.expenses.length})</p>
                {[...split.expenses]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#111827]">{exp.title}</p>
                        <p className="text-[10.5px] text-[#6B7280]">
                          {memberName(exp.paidBy)} paid · {describeSplitParticipants(exp, split)} · {formatShortDate(exp.date)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <strong className="mr-1 tabular-nums text-[#111827]">{money(exp.amount)}</strong>
                        <button
                          type="button"
                          onClick={() => startEdit(exp)}
                          aria-label="Edit bill"
                          className="rounded p-1 text-[#9CA3AF] hover:text-[#0F766E]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            saveRemoteSplit(
                              {
                                ...split,
                                expenses: split.expenses.filter((x) => x.id !== exp.id),
                              },
                              'Deleted bill'
                            )
                          }
                          aria-label="Delete bill"
                          className="rounded p-1 text-[#9CA3AF] hover:text-[#C2410C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
