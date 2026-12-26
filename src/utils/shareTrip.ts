import type { Trip } from '../types/travel';
import { normalizeTrip } from './storage';

const HASH_PREFIX = '#trip=';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildShareableTripUrl(trip: Trip): string {
  const snapshot = {
    title: trip.title,
    countries: trip.countries,
    origin: trip.origin,
    destinations: trip.destinations,
    isRoundTrip: trip.isRoundTrip,
    travelWindow: trip.travelWindow,
    departDate: trip.departDate,
    returnDate: trip.returnDate,
    days: trip.days,
    targetFare: trip.targetFare,
    budget: trip.budget,
    visaNote: trip.visaNote,
    highlights: trip.highlights,
    status: trip.status,
    checklist: trip.checklist.map((c) => ({ id: c.id, text: c.text, done: false })),
    links: trip.links || [],
  };
  const encoded = toBase64Url(JSON.stringify(snapshot));
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${base}${HASH_PREFIX}${encoded}`;
}

export function parseSharedTripFromHash(hash: string): Trip | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const encoded = hash.slice(HASH_PREFIX.length).trim();
  if (!encoded) return null;
  try {
    const json = fromBase64Url(encoded);
    const parsed = JSON.parse(json) as Partial<Trip>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.title !== 'string') {
      return null;
    }
    return normalizeTrip(
      {
        ...parsed,
        id: `shared_${Date.now().toString(36)}`,
        fareLogs: [],
        expenses: [],
      },
      0
    );
  } catch {
    return null;
  }
}

export async function copyShareTripUrl(trip: Trip): Promise<'shared' | 'copied'> {
  const url = buildShareableTripUrl(trip);
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${trip.title} — Route 27`,
        text: `Check out my ${trip.title} itinerary (${trip.countries.join(', ')})`,
        url,
      });
      return 'shared';
    } catch {
      // Fall through to clipboard copy
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(url);
  }
  return 'copied';
}
