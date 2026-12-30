import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Edit3,
  Link2,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ExpenseCategory,
  SplitExpense,
  SplitMode,
  SplitSettlement,
  Trip,
  TripSplit,
} from '../types/travel';
import { fetchSharedSplit, publishSharedSplit, revokeSharedSplit, updateSharedSplit } from '../utils/api';
import { getActiveCurrency } from '../utils/currency';
import { formatINR, formatShortDate, generateId, getTodayISO } from '../utils/format';
import {
  computeSplitSummary,
  describeSplitParticipants,
  formatSplitShareText,
} from '../utils/splitMath';

interface GroupSplitSectionProps {
  trips: Trip[];
  focusTripId?: string | null;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onUpdateTripSplit: (tripId: string, split: TripSplit) => void;
  onSyncSplitShareToBudget: (tripId: string, shareAmount: number) => void;
  onNotify: (msg: string) => void;
}

const SPLIT_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'flights', label: 'Flights' },
  { value: 'stays', label: 'Stays' },
  { value: 'transit', label: 'Cab / Transit' },
  { value: 'food', label: 'Food' },
  { value: 'activities', label: 'Activities' },
  { value: 'visas', label: 'Visas' },
  { value: 'other', label: 'Other' },
];

function createEmptySplit(): TripSplit {
  return {
    members: [{ id: 'm_you', name: 'You' }],
    expenses: [],
    settlements: [],
  };
}

export const GroupSplitSection: React.FC<GroupSplitSectionProps> = ({
  trips,
  focusTripId,
  isSignedIn,
  onRequestSignIn,
  onUpdateTripSplit,
  onSyncSplitShareToBudget,
  onNotify,
}) => {
  const sortedTrips = useMemo(
    () => [...trips].sort((a, b) => a.departDate.localeCompare(b.departDate)),
    [trips]
  );

  const [selectedTripId, setSelectedTripId] = useState<string>(
    focusTripId || sortedTrips[0]?.id || ''
  );
  const [liveBusy, setLiveBusy] = useState(false);

  useEffect(() => {
    if (focusTripId) {
      setSelectedTripId(focusTripId);
    }
  }, [focusTripId]);
  const activeTrip = sortedTrips.find((t) => t.id === selectedTripId) || sortedTrips[0];
  const split: TripSplit = activeTrip?.split || createEmptySplit();

  const [memberInput, setMemberInput] = useState('');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('flights');
  const [date, setDate] = useState(getTodayISO());
  const [paidBy, setPaidBy] = useState<string>('');
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [exactShares, setExactShares] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [settleView, setSettleView] = useState<'simplified' | 'direct'>('simplified');

  const formRef = useRef<HTMLFormElement | null>(null);

  if (!activeTrip) {
    return (
      <div className="card-editorial p-8 text-center">
        <Users className="mx-auto h-7 w-7 text-[#6B7280]/60" />
        <p className="mt-2 text-sm font-bold text-[#111827]">No trips yet</p>
        <p className="mt-1 text-xs text-[#6B7280]">Add a trip first to split group expenses.</p>
      </div>
    );
  }

  const effectivePayer =
    paidBy && split.members.some((m) => m.id === paidBy)
      ? paidBy
      : split.members[0]?.id || 'm_you';

  const effectiveParticipants =
    participantIds.filter((id) => split.members.some((m) => m.id === id)).length > 0
      ? participantIds.filter((id) => split.members.some((m) => m.id === id))
      : split.members.map((m) => m.id);

  const summary = computeSplitSummary(split);
  const myBalance = summary.balances.find((b) => b.memberId === split.members[0]?.id);
  const memberName = (id: string) => split.members.find((m) => m.id === id)?.name || 'Unknown';
  const syncedExpense = activeTrip.expenses.find((e) => e.id === `exp_split_sync_${activeTrip.id}`);

  const commitSplit = (next: TripSplit) => {
    onUpdateTripSplit(activeTrip.id, next);
    if (next.sharedSplitCode) {
      updateSharedSplit(next.sharedSplitCode, next, next.sharedSplitVersion)
        .then((res) => {
          if (res.version) {
            onUpdateTripSplit(activeTrip.id, { ...next, sharedSplitVersion: res.version });
          } else if (res.conflict?.split) {
            onUpdateTripSplit(activeTrip.id, {
              ...res.conflict.split,
              autoSyncToBudget: next.autoSyncToBudget,
              sharedSplitCode: next.sharedSplitCode,
              sharedSplitVersion: res.conflict.version,
            });
            onNotify('Updated with latest bill from your group');
          }
        })
        .catch(() => {
          // Offline — will push next time Pull/Publish runs
        });
    }
  };

  const handleCreateLiveLink = async () => {
    if (!isSignedIn) {
      onNotify('Sign in first to create a live invite link');
      onRequestSignIn();
      return;
    }
    setLiveBusy(true);
    try {
      const res = await publishSharedSplit({
        tripId: activeTrip.id,
        tripTitle: activeTrip.title,
        currencyCode: getActiveCurrency().code,
        split,
      });
      onUpdateTripSplit(activeTrip.id, {
        ...split,
        sharedSplitCode: res.shareCode,
        sharedSplitVersion: res.version,
      });
      const url = res.shareUrl || `${window.location.origin}/?split=${res.shareCode}`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${activeTrip.title} — Live Group Split`,
            text: `Add your expenses to our ${activeTrip.title} split here:`,
            url,
          });
          onNotify('Live group link shared!');
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      await navigator.clipboard?.writeText(url);
      onNotify('Live invite link copied!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create link');
    } finally {
      setLiveBusy(false);
    }
  };

  const handlePullLatest = async () => {
    if (!split.sharedSplitCode) return;
    setLiveBusy(true);
    try {
      const res = await fetchSharedSplit(split.sharedSplitCode);
      if (res.split) {
        onUpdateTripSplit(activeTrip.id, {
          ...res.split,
          autoSyncToBudget: split.autoSyncToBudget,
          sharedSplitCode: res.shareCode,
          sharedSplitVersion: res.version,
        });
        onNotify('Pulled latest group bills!');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not refresh split');
    } finally {
      setLiveBusy(false);
    }
  };

  const handleRevokeLiveLink = async () => {
    setLiveBusy(true);
    try {
      await revokeSharedSplit(activeTrip.id);
      onUpdateTripSplit(activeTrip.id, {
        ...split,
        sharedSplitCode: undefined,
        sharedSplitVersion: undefined,
      });
      onNotify('Invite link revoked');
    } catch {
      onNotify('Could not revoke link');
    } finally {
      setLiveBusy(false);
    }
  };

  const resetForm = () => {
    setEditingExpenseId(null);
    setTitle('');
    setAmount('');
    setCategory('flights');
    setDate(getTodayISO());
    setPaidBy('');
    setSplitMode('equal');
    setParticipantIds([]);
    setExactShares({});
    setFormError(null);
  };

  const startEditExpense = (exp: SplitExpense) => {
    setEditingExpenseId(exp.id);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setDate(exp.date);
    setPaidBy(exp.paidBy);
    setSplitMode(exp.splitMode);
    setParticipantIds(exp.participantIds);
    const sharesDraft: Record<string, string> = {};
    if (exp.exactShares) {
      for (const [mId, val] of Object.entries(exp.exactShares)) {
        sharesDraft[mId] = String(val);
      }
    }
    setExactShares(sharesDraft);
    setFormError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const name = memberInput.trim();
    if (!name) return;
    if (split.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
      setMemberInput('');
      return;
    }
    const newMember = { id: generateId('mem'), name };
    const nextMembers = [...split.members, newMember];
    commitSplit({ ...split, members: nextMembers });
    setParticipantIds((prev) =>
      prev.length > 0 ? [...prev, newMember.id] : nextMembers.map((m) => m.id)
    );
    setMemberInput('');
    onNotify(`Added ${name} to group`);
  };

  const handleRemoveMember = (memberId: string) => {
    if (split.members.length <= 1) return;
    const usedInExpense = split.expenses.some(
      (e) =>
        e.paidBy === memberId ||
        e.participantIds.includes(memberId) ||
        (e.exactShares && memberId in e.exactShares)
    );
    const usedInSettlement = split.settlements.some(
      (s) => s.fromId === memberId || s.toId === memberId
    );
    if (usedInExpense || usedInSettlement) {
      onNotify('Delete expenses involving this person first');
      return;
    }
    commitSplit({
      ...split,
      members: split.members.filter((m) => m.id !== memberId),
    });
  };

  const toggleParticipant = (memberId: string) => {
    const current = effectiveParticipants;
    if (current.includes(memberId)) {
      if (current.length <= 1) return;
      setParticipantIds(current.filter((id) => id !== memberId));
    } else {
      setParticipantIds([...current, memberId]);
    }
  };

  const numericAmount = Math.round(Number(amount) || 0);
  const exactTotal = split.members.reduce(
    (sum, m) => sum + (Number(exactShares[m.id]) || 0),
    0
  );
  const exactDiff = numericAmount - exactTotal;

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter what this expense was for.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError(`Enter a valid amount in ${getActiveCurrency().symbol}.`);
      return;
    }

    let finalExactShares: Record<string, number> | undefined;
    if (splitMode === 'exact') {
      if (Math.abs(exactDiff) > 1) {
        setFormError(
          `Custom shares must add up to ${formatINR(numericAmount)} (${exactDiff > 0 ? `${formatINR(exactDiff)} left` : `${formatINR(-exactDiff)} over`}).`
        );
        return;
      }
      finalExactShares = {};
      for (const m of split.members) {
        const val = Math.round(Number(exactShares[m.id]) || 0);
        if (val > 0) finalExactShares[m.id] = val;
      }
    }

    const updatedExp: SplitExpense = {
      id: editingExpenseId || generateId('sp'),
      title: title.trim(),
      amount: numericAmount,
      category,
      date: date || getTodayISO(),
      paidBy: effectivePayer,
      splitMode,
      participantIds: effectiveParticipants,
      exactShares: finalExactShares,
    };

    const nextExpenses = editingExpenseId
      ? split.expenses.map((item) => (item.id === editingExpenseId ? updatedExp : item))
      : [...split.expenses, updatedExp];

    commitSplit({ ...split, expenses: nextExpenses });
    onNotify(editingExpenseId ? 'Shared expense updated' : 'Shared expense added');
    resetForm();
  };

  const handleMarkSettled = (fromId: string, toId: string, settleAmount: number) => {
    const newStl: SplitSettlement = {
      id: generateId('stl'),
      fromId,
      toId,
      amount: settleAmount,
      date: getTodayISO(),
      note: 'Marked paid',
    };
    commitSplit({ ...split, settlements: [...split.settlements, newStl] });
    onNotify(`Recorded ${formatINR(settleAmount)} payment`);
  };

  const handleCopySummary = async () => {
    const text = formatSplitShareText(activeTrip.title, split, settleView);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Split summary copied!');
    } catch {
      onNotify('Could not copy automatically');
    }
  };

  const handleShareSummary = async () => {
    const text = formatSplitShareText(activeTrip.title, split, settleView);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Split Summary — ${activeTrip.title}`,
          text,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopySummary();
  };

  const handleSyncToBudget = () => {
    if (!myBalance || myBalance.share <= 0) {
      onNotify('Add a shared expense first to sync your share');
      return;
    }
    onSyncSplitShareToBudget(activeTrip.id, myBalance.share);
  };

  return (
    <div className="space-y-4">
      {/* Trip Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {sortedTrips.map((t) => {
          const active = t.id === activeTrip.id;
          const count = t.split?.expenses.length || 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTripId(t.id);
                resetForm();
              }}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#6B7280]'
              }`}
            >
              {t.title} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Group Totals Hero */}
      <section className="card-editorial-soft p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              Group Split · {activeTrip.title}
            </p>
            <h3 className="mt-1 text-2xl font-extrabold tabular-nums text-[#111827]">
              {formatINR(summary.totalSpend)}
            </h3>
            <p className="text-xs text-[#6B7280]">
              {split.members.length} {split.members.length === 1 ? 'person' : 'people'} ·{' '}
              {split.expenses.length} shared {split.expenses.length === 1 ? 'bill' : 'bills'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleShareSummary}
              aria-label="Share split summary"
              title="Share to WhatsApp / Messages"
              className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#115E59]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              aria-label="Copy split summary"
              title="Copy summary"
              className="inline-flex items-center justify-center rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#0F766E] hover:border-[#0F766E]/40"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {myBalance && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  {myBalance.name}&apos;s Share
                </p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#111827]">
                  {formatINR(myBalance.share)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB]/80 bg-[#FAF8F5] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  {myBalance.net > 1 ? 'Gets Back' : myBalance.net < -1 ? 'You Owe' : 'Balance'}
                </p>
                <p
                  className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                    myBalance.net > 1
                      ? 'text-[#15803D]'
                      : myBalance.net < -1
                        ? 'text-[#C2410C]'
                        : 'text-[#6B7280]'
                  }`}
                >
                  {Math.abs(myBalance.net) <= 1 ? 'Settled' : formatINR(Math.abs(myBalance.net))}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0F766E]/20 bg-[#0F766E]/[0.05] px-3 py-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111827]">
                <input
                  type="checkbox"
                  checked={Boolean(split.autoSyncToBudget)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    commitSplit({ ...split, autoSyncToBudget: checked });
                    onNotify(
                      checked
                        ? 'Auto-sync ON — Trip card & Budget update live'
                        : 'Auto-sync OFF — manual sync only'
                    );
                  }}
                  className="h-4 w-4 rounded accent-[#0F766E]"
                />
                <span>Auto-link to Trip & Budget</span>
              </label>

              {!split.autoSyncToBudget && myBalance.share > 0 && (
                <button
                  type="button"
                  onClick={handleSyncToBudget}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#115E59]"
                >
                  <RefreshCw className="h-3 w-3" />
                  {syncedExpense ? 'Update Now' : 'Sync Now'}
                </button>
              )}
              {split.autoSyncToBudget && (
                <span className="rounded-full bg-[#15803D]/12 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                  Live{syncedExpense ? ` · ${formatINR(syncedExpense.amount)}` : ''}
                </span>
              )}
            </div>

            {/* Live Collaborative Invite Link for friends (Monica, Nitisha, etc.) */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-2.5 space-y-2">
              {split.sharedSplitCode ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-bold text-[#15803D]">
                      <Link2 className="h-3.5 w-3.5" />
                      Live Group Link Active
                    </span>
                    <button
                      type="button"
                      disabled={liveBusy}
                      onClick={handleRevokeLiveLink}
                      className="text-[10.5px] font-semibold text-[#C2410C] hover:underline"
                    >
                      Revoke
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={liveBusy}
                      onClick={handleCreateLiveLink}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <Share2 className="h-3 w-3" />
                      Share Link
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}/?split=${split.sharedSplitCode}`;
                        await navigator.clipboard?.writeText(url);
                        onNotify('Invite link copied!');
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#111827]"
                    >
                      <Copy className="h-3 w-3 text-[#0F766E]" />
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={liveBusy}
                      onClick={handlePullLatest}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F766E]"
                    >
                      <RefreshCw className={`h-3 w-3 ${liveBusy ? 'animate-spin' : ''}`} />
                      Pull Latest
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  disabled={liveBusy}
                  onClick={handleCreateLiveLink}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#0F766E]/25 bg-white px-3 py-2 text-[11.5px] font-bold text-[#0F766E] transition hover:bg-[#0F766E]/6"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {liveBusy ? 'Creating...' : 'Invite Friends (Live Shared Link)'}
                </button>
              )}
              <p className="text-[10px] leading-snug text-[#6B7280]">
                Friends with this secret link can add &amp; edit only this trip&apos;s shared bills — your other trips stay private.
              </p>
            </div>
          </>
        )}
      </section>

      {/* Group Members */}
      <section className="card-editorial p-4 space-y-2.5">
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
          <Users className="h-3.5 w-3.5 text-[#0F766E]" />
          Travel Group
        </p>
        <div className="flex flex-wrap gap-1.5">
          {split.members.map((m, idx) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/20 bg-[#0F766E]/8 pl-2.5 pr-1.5 py-1 text-xs font-semibold text-[#0F766E]"
            >
              {m.name}
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m.id)}
                  aria-label={`Remove ${m.name}`}
                  className="rounded-full p-0.5 hover:bg-[#0F766E]/15 hover:text-[#C2410C]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
        <form onSubmit={handleAddMember} className="flex gap-2">
          <input
            type="text"
            value={memberInput}
            onChange={(e) => setMemberInput(e.target.value)}
            placeholder="Add friend (e.g., Aarav, Maya)..."
            className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Settle Up (Simplified Minimum Payments vs Direct Pairwise) */}
      {split.expenses.length > 0 && (() => {
        const activeTransfers =
          settleView === 'direct' ? summary.pairwiseSettlements : summary.settlements;
        return (
          <section className="card-editorial p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#111827]">Who Pays Whom</h4>
              <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] p-0.5 text-[10.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setSettleView('simplified')}
                  className={`rounded-md px-2 py-1 transition ${
                    settleView === 'simplified'
                      ? 'bg-white text-[#0F766E] shadow-2xs'
                      : 'text-[#6B7280]'
                  }`}
                >
                  Simplified
                </button>
                <button
                  type="button"
                  onClick={() => setSettleView('direct')}
                  className={`rounded-md px-2 py-1 transition ${
                    settleView === 'direct'
                      ? 'bg-white text-[#0F766E] shadow-2xs'
                      : 'text-[#6B7280]'
                  }`}
                >
                  Direct
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              {settleView === 'simplified'
                ? 'Fewest transfers total — cancels loops automatically (same net amount for everyone).'
                : 'Exact pair-by-pair balance based directly on who paid for whom.'}
            </p>
            {activeTransfers.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#15803D]/25 bg-[#15803D]/8 px-3 py-2.5 text-xs font-semibold text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" />
                All settled up! Nobody owes anything.
              </div>
            ) : (
              <div className="space-y-2">
                {activeTransfers.map((s) => (
                  <div
                    key={`${s.fromId}-${s.toId}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-[#C2410C] truncate">{s.fromName}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                      <span className="font-bold text-[#15803D] truncate">{s.toName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-extrabold tabular-nums text-[#111827]">
                        {formatINR(s.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleMarkSettled(s.fromId, s.toId, s.amount)}
                        className="rounded-lg bg-[#15803D] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#166534]"
                      >
                        Mark Paid
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-[#E5E7EB]/80 pt-2.5 space-y-1">
              {summary.balances.map((b) => (
                <div key={b.memberId} className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[#6B7280]">
                    <strong className="text-[#111827]">{b.name}</strong> · paid {formatINR(b.paid)} · share {formatINR(b.share)}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      b.net > 1 ? 'text-[#15803D]' : b.net < -1 ? 'text-[#C2410C]' : 'text-[#6B7280]'
                    }`}
                  >
                    {Math.abs(b.net) <= 1 ? formatINR(0) : `${b.net > 0 ? '+' : '-'}${formatINR(Math.abs(b.net))}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Add / Edit Shared Expense Form */}
      <form ref={formRef} onSubmit={handleSubmitExpense} className="card-editorial p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#111827]">
            {editingExpenseId ? 'Edit Shared Expense' : 'Add Shared Expense'}
          </p>
          {editingExpenseId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#6B7280] hover:text-[#111827]"
            >
              Cancel Edit
            </button>
          )}
        </div>
        {formError && (
          <p className="rounded-xl bg-[#C2410C]/10 px-3 py-2 text-xs font-semibold text-[#C2410C]">
            {formError}
          </p>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Flights, Volvo bus, Cafe bill"
            className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
          />
          <input
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Total bill in ${getActiveCurrency().code}`}
            className="rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-2 text-xs font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-0.5 block text-[10px] font-medium text-[#6B7280]">Paid by</label>
            <select
              value={effectivePayer}
              onChange={(e) => setPaidBy(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-2 text-xs font-semibold text-[#111827] outline-none focus:border-[#0F766E]"
            >
              {split.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-medium text-[#6B7280]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-xs text-[#111827] outline-none focus:border-[#0F766E]"
            >
              {SPLIT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-medium text-[#6B7280]">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-2 py-2 text-[11px] text-[#111827] outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-1">
          <button
            type="button"
            onClick={() => setSplitMode('equal')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              splitMode === 'equal' ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
            }`}
          >
            Split Equally
          </button>
          <button
            type="button"
            onClick={() => setSplitMode('exact')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              splitMode === 'exact' ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
            }`}
          >
            Exact Amounts
          </button>
        </div>

        {splitMode === 'equal' ? (
          <div className="space-y-1.5">
            <p className="text-[11px] text-[#6B7280]">
              Split between ({effectiveParticipants.length} selected
              {numericAmount > 0 && effectiveParticipants.length > 0
                ? ` · ${formatINR(numericAmount / effectiveParticipants.length)} each`
                : ''}
              ):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {split.members.map((m) => {
                const checked = effectiveParticipants.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleParticipant(m.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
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
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#6B7280]">Enter each person&apos;s exact share:</span>
              <span
                className={`font-bold tabular-nums ${
                  Math.abs(exactDiff) <= 1 && numericAmount > 0 ? 'text-[#15803D]' : 'text-[#C2410C]'
                }`}
              >
                {numericAmount <= 0
                  ? 'Enter bill total'
                  : Math.abs(exactDiff) <= 1
                    ? 'Exact match ✓'
                    : exactDiff > 0
                      ? `${formatINR(exactDiff)} left`
                      : `${formatINR(-exactDiff)} over`}
              </span>
            </div>
            <div className="space-y-1.5">
              {split.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111827]">{m.name}</span>
                  <input
                    type="number"
                    min={0}
                    value={exactShares[m.id] || ''}
                    onChange={(e) =>
                      setExactShares((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    placeholder="0"
                    className="w-28 rounded-lg border border-[#E5E7EB] bg-[#FAF8F5] px-2.5 py-1.5 text-right text-xs font-bold tabular-nums text-[#111827] outline-none focus:border-[#0F766E]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59]"
        >
          <Plus className="h-4 w-4" />
          {editingExpenseId ? 'Save Changes' : 'Add Shared Expense'}
        </button>
      </form>

      {/* Activity Feed */}
      {(split.expenses.length > 0 || split.settlements.length > 0) && (
        <section className="card-editorial p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-[#111827]">Group Activity</h4>
          <ul className="space-y-1.5">
            {[...split.settlements].reverse().map((stl) => (
              <li
                key={stl.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#15803D]/20 bg-[#15803D]/[0.05] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#15803D]">
                    {memberName(stl.fromId)} paid {memberName(stl.toId)}
                  </p>
                  <p className="text-[10.5px] text-[#6B7280]">
                    Settlement · {formatShortDate(stl.date)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold tabular-nums text-[#15803D]">
                    {formatINR(stl.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      commitSplit({
                        ...split,
                        settlements: split.settlements.filter((s) => s.id !== stl.id),
                      })
                    }
                    aria-label="Delete settlement"
                    className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
            {[...split.expenses]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((exp) => (
                <li
                  key={exp.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    editingExpenseId === exp.id
                      ? 'border-[#0F766E] bg-[#0F766E]/[0.05]'
                      : 'border-[#E5E7EB]/80 bg-[#FAF8F5]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#111827]">{exp.title}</p>
                    <p className="text-[10.5px] text-[#6B7280]">
                      Paid by <strong className="text-[#111827]">{memberName(exp.paidBy)}</strong> ·{' '}
                      {describeSplitParticipants(exp, split)} · {formatShortDate(exp.date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="mr-1 font-bold tabular-nums text-[#111827]">
                      {formatINR(exp.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditExpense(exp)}
                      aria-label={`Edit ${exp.title}`}
                      className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#0F766E]/10 hover:text-[#0F766E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingExpenseId === exp.id) resetForm();
                        commitSplit({
                          ...split,
                          expenses: split.expenses.filter((item) => item.id !== exp.id),
                        });
                      }}
                      aria-label="Delete shared expense"
                      className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#C2410C]/10 hover:text-[#C2410C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
};
