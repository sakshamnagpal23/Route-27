import type { Trip } from '../types/travel';
import { formatRoute } from './format';

function toIcsDate(isoDate: string): string {
  const clean = isoDate.replace(/-/g, '');
  if (/^\d{8}$/.test(clean)) return clean;
  return '20270101';
}

function nextDayIcs(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return toIcsDate(isoDate);
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildTripIcs(trip: Trip): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const route = formatRoute(trip);
  const summaryBase = `${trip.title} (${trip.countries.join(', ')})`;
  const description = [
    `Route: ${route}`,
    trip.visaNote ? `Visa: ${trip.visaNote}` : '',
    trip.highlights ? `Highlights: ${trip.highlights}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Route 27//Solo Travel Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${trip.id}-depart@route27`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${toIcsDate(trip.departDate)}`,
    `DTEND;VALUE=DATE:${nextDayIcs(trip.departDate)}`,
    `SUMMARY:${escapeIcsText(`Depart: ${summaryBase}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
  ];

  if (trip.isRoundTrip && trip.returnDate && trip.returnDate !== trip.departDate) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${trip.id}-return@route27`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(trip.returnDate)}`,
      `DTEND;VALUE=DATE:${nextDayIcs(trip.returnDate)}`,
      `SUMMARY:${escapeIcsText(`Return: ${summaryBase}`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadTripIcs(trip: Trip): void {
  const content = buildTripIcs(trip);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = trip.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
  anchor.href = url;
  anchor.download = `route27-${slug}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
