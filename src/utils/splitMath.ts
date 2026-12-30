import type { ExpenseItem, SplitExpense, Trip, TripSplit } from '../types/travel';
import { formatINR, getTodayISO } from './format';

export interface MemberBalance {
  memberId: string;
  name: string;
  paid: number;
  share: number;
  settledOut: number;
  settledIn: number;
  net: number; // positive = gets back, negative = owes
}

export interface SuggestedSettlement {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface SplitSummary {
  totalSpend: number;
  balances: MemberBalance[];
  settlements: SuggestedSettlement[]; // Simplified (minimum transfers)
  pairwiseSettlements: SuggestedSettlement[]; // Direct (exact between each pair)
}

export function computeSplitSummary(split: TripSplit): SplitSummary {
  const byId = new Map<string, MemberBalance>();
  for (const m of split.members) {
    byId.set(m.id, {
      memberId: m.id,
      name: m.name,
      paid: 0,
      share: 0,
      settledOut: 0,
      settledIn: 0,
      net: 0,
    });
  }

  // Track exact pairwise debts: key "A||B" (A < B), positive means A owes B
  const pairwiseNet = new Map<string, number>();
  const addPairDebt = (debtorId: string, creditorId: string, amount: number) => {
    if (!debtorId || !creditorId || debtorId === creditorId || amount <= 0) return;
    const [a, b] = debtorId < creditorId ? [debtorId, creditorId] : [creditorId, debtorId];
    const key = `${a}||${b}`;
    const delta = debtorId === a ? amount : -amount;
    pairwiseNet.set(key, (pairwiseNet.get(key) || 0) + delta);
  };

  let totalSpend = 0;

  for (const exp of split.expenses) {
    const amount = Number.isFinite(exp.amount) && exp.amount > 0 ? exp.amount : 0;
    if (amount <= 0) continue;
    const payer = byId.get(exp.paidBy);
    if (!payer) continue;

    totalSpend += amount;
    payer.paid += amount;

    if (exp.splitMode === 'exact' && exp.exactShares) {
      for (const [mId, rawShare] of Object.entries(exp.exactShares)) {
        const share = Number.isFinite(rawShare) && rawShare > 0 ? rawShare : 0;
        const member = byId.get(mId);
        if (member) {
          member.share += share;
          addPairDebt(mId, exp.paidBy, share);
        }
      }
    } else {
      const validIds = exp.participantIds.filter((id) => byId.has(id));
      const targets = validIds.length > 0 ? validIds : split.members.map((m) => m.id);
      if (targets.length > 0) {
        const evenShare = amount / targets.length;
        for (const id of targets) {
          const member = byId.get(id);
          if (member) {
            member.share += evenShare;
            addPairDebt(id, exp.paidBy, evenShare);
          }
        }
      }
    }
  }

  for (const stl of split.settlements) {
    const amt = Number.isFinite(stl.amount) && stl.amount > 0 ? stl.amount : 0;
    if (amt <= 0) continue;
    const from = byId.get(stl.fromId);
    const to = byId.get(stl.toId);
    if (from && to && from.memberId !== to.memberId) {
      from.settledOut += amt;
      to.settledIn += amt;
      // Paying reduces debtor's debt to creditor
      addPairDebt(to.memberId, from.memberId, amt);
    }
  }

  const balances: MemberBalance[] = [];
  for (const b of byId.values()) {
    const paid = Math.round(b.paid);
    const share = Math.round(b.share);
    const settledOut = Math.round(b.settledOut);
    const settledIn = Math.round(b.settledIn);
    // net > 0 means member should receive money; net < 0 means member owes money
    const net = Math.round(b.paid - b.share + b.settledOut - b.settledIn);
    balances.push({ ...b, paid, share, settledOut, settledIn, net });
  }

  // Build exact pairwise transfers (no global netting / loop simplification)
  const pairwiseSettlements: SuggestedSettlement[] = [];
  for (const [key, rawVal] of pairwiseNet.entries()) {
    const rounded = Math.round(rawVal);
    if (Math.abs(rounded) <= 1) continue;
    const [aId, bId] = key.split('||');
    const aName = byId.get(aId)?.name || 'Unknown';
    const bName = byId.get(bId)?.name || 'Unknown';
    if (rounded > 0) {
      pairwiseSettlements.push({
        fromId: aId,
        fromName: aName,
        toId: bId,
        toName: bName,
        amount: rounded,
      });
    } else {
      pairwiseSettlements.push({
        fromId: bId,
        fromName: bName,
        toId: aId,
        toName: aName,
        amount: -rounded,
      });
    }
  }
  pairwiseSettlements.sort((x, y) => y.amount - x.amount);

  // Greedy debt simplification (minimum number of transfers)
  const debtors = balances
    .filter((b) => b.net < -1)
    .map((b) => ({ id: b.memberId, name: b.name, amt: -b.net }))
    .sort((a, b) => b.amt - a.amt);

  const creditors = balances
    .filter((b) => b.net > 1)
    .map((b) => ({ id: b.memberId, name: b.name, amt: b.net }))
    .sort((a, b) => b.amt - a.amt);

  const settlements: SuggestedSettlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const transfer = Math.round(Math.min(d.amt, c.amt));
    if (transfer > 0) {
      settlements.push({
        fromId: d.id,
        fromName: d.name,
        toId: c.id,
        toName: c.name,
        amount: transfer,
      });
    }
    d.amt -= transfer;
    c.amt -= transfer;
    if (d.amt <= 1) i++;
    if (c.amt <= 1) j++;
  }

  return {
    totalSpend: Math.round(totalSpend),
    balances,
    settlements,
    pairwiseSettlements,
  };
}

export function describeSplitParticipants(exp: SplitExpense, split: TripSplit): string {
  const nameOf = (id: string) => split.members.find((m) => m.id === id)?.name || 'Unknown';
  if (exp.splitMode === 'exact' && exp.exactShares) {
    const entries = Object.entries(exp.exactShares).filter(([, v]) => Number(v) > 0);
    if (entries.length === 0) return 'exact split';
    return `for ${entries.map(([id, v]) => `${nameOf(id)} ${formatINR(Number(v))}`).join(', ')}`;
  }
  const names = exp.participantIds
    .filter((id) => split.members.some((m) => m.id === id))
    .map(nameOf);
  if (names.length === 0 || names.length === split.members.length) {
    return names.length === 1 ? `for ${names[0]}` : `split all ${split.members.length}`;
  }
  if (names.length === 1) return `for ${names[0]}`;
  if (names.length === 2) return `for ${names[0]} & ${names[1]}`;
  return `for ${names.join(', ')}`;
}

export function formatSplitShareText(
  tripTitle: string,
  split: TripSplit,
  mode: 'simplified' | 'direct' = 'simplified'
): string {
  const summary = computeSplitSummary(split);
  const transfers = mode === 'direct' ? summary.pairwiseSettlements : summary.settlements;
  const lines: string[] = [
    `Route 27 Split Summary — ${tripTitle}`,
    `Total group spend: ${formatINR(summary.totalSpend)}`,
    '',
    'Balances:',
    ...summary.balances.map((b) => {
      if (Math.abs(b.net) <= 1) return `- ${b.name}: settled`;
      return `- ${b.name}: ${b.net > 0 ? `gets back ${formatINR(b.net)}` : `owes ${formatINR(-b.net)}`} (paid ${formatINR(b.paid)})`;
    }),
  ];
  if (transfers.length > 0) {
    lines.push('', mode === 'direct' ? 'Settle up (direct between each pair):' : 'Settle up (fewest transfers):');
    for (const s of transfers) {
      lines.push(`- ${s.fromName} → ${s.toName}: ${formatINR(s.amount)}`);
    }
  } else {
    lines.push('', 'Everyone is settled up!');
  }
  return lines.join('\n');
}

export function getSplitSyncExpenseId(tripId: string): string {
  return `exp_split_sync_${tripId}`;
}

export function syncSplitShareIntoTrip(trip: Trip, split: TripSplit): Trip {
  if (!split.autoSyncToBudget) {
    return { ...trip, split };
  }
  const syncId = getSplitSyncExpenseId(trip.id);
  const summary = computeSplitSummary(split);
  const myBalance = summary.balances.find((b) => b.memberId === split.members[0]?.id);
  const share = myBalance ? Math.max(0, Math.round(myBalance.share)) : 0;

  if (share <= 0) {
    return {
      ...trip,
      split,
      expenses: trip.expenses.filter((e) => e.id !== syncId),
    };
  }

  const syncedItem: ExpenseItem = {
    id: syncId,
    title: 'Group Split (My Share)',
    amount: share,
    category: 'other',
    date: getTodayISO(),
  };

  const exists = trip.expenses.some((e) => e.id === syncId);
  return {
    ...trip,
    split,
    expenses: exists
      ? trip.expenses.map((e) => (e.id === syncId ? syncedItem : e))
      : [...trip.expenses, syncedItem],
  };
}
