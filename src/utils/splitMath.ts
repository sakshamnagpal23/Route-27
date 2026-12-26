import type { TripSplit } from '../types/travel';
import { formatINR } from './format';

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
  settlements: SuggestedSettlement[];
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
        if (member) member.share += share;
      }
    } else {
      const validIds = exp.participantIds.filter((id) => byId.has(id));
      const targets = validIds.length > 0 ? validIds : split.members.map((m) => m.id);
      if (targets.length > 0) {
        const evenShare = amount / targets.length;
        for (const id of targets) {
          const member = byId.get(id);
          if (member) member.share += evenShare;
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
  };
}

export function formatSplitShareText(tripTitle: string, split: TripSplit): string {
  const summary = computeSplitSummary(split);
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
  if (summary.settlements.length > 0) {
    lines.push('', 'Settle up:');
    for (const s of summary.settlements) {
      lines.push(`- ${s.fromName} → ${s.toName}: ${formatINR(s.amount)}`);
    }
  } else {
    lines.push('', 'Everyone is settled up!');
  }
  return lines.join('\n');
}
