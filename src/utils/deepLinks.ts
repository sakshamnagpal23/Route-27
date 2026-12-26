import type { Trip } from '../types/travel';
import { getActiveCurrency } from './currency';

const CITY_TO_IATA: Record<string, string> = {
  // India
  delhi: 'DEL',
  'new delhi': 'DEL',
  mumbai: 'BOM',
  bombay: 'BOM',
  bengaluru: 'BLR',
  bangalore: 'BLR',
  hyderabad: 'HYD',
  chennai: 'MAA',
  kolkata: 'CCU',
  goa: 'GOI',
  jaipur: 'JAI',
  kochi: 'COK',
  ahmedabad: 'AMD',
  pune: 'PNQ',
  srinagar: 'SXR',
  leh: 'IXL',
  bir: 'DHM',
  dharamshala: 'DHM',
  mcleodganj: 'DHM',
  gaggal: 'DHM',
  chandigarh: 'IXC',
  shimla: 'SLV',
  kullu: 'KUU',
  manali: 'KUU',
  bhuntar: 'KUU',
  // South & Southeast Asia
  kathmandu: 'KTM',
  pokhara: 'PKR',
  colombo: 'CMB',
  male: 'MLE',
  bangkok: 'BKK',
  phuket: 'HKT',
  'chiang mai': 'CNX',
  singapore: 'SIN',
  'kuala lumpur': 'KUL',
  bali: 'DPS',
  denpasar: 'DPS',
  jakarta: 'CGK',
  cebu: 'CEB',
  manila: 'MNL',
  hanoi: 'HAN',
  'ho chi minh': 'SGN',
  saigon: 'SGN',
  'da nang': 'DAD',
  siem: 'SAI',
  // Middle East & Caucasus
  dubai: 'DXB',
  'abu dhabi': 'AUH',
  sharjah: 'SHJ',
  doha: 'DOH',
  muscat: 'MCT',
  baku: 'GYD',
  tbilisi: 'TBS',
  yerevan: 'EVN',
  istanbul: 'IST',
  // Central Asia
  tashkent: 'TAS',
  samarkand: 'SKD',
  almaty: 'ALA',
  astana: 'NQZ',
  bishkek: 'FRU',
  // Europe
  budapest: 'BUD',
  vienna: 'VIE',
  prague: 'PRG',
  london: 'LHR',
  paris: 'CDG',
  amsterdam: 'AMS',
  rome: 'FCO',
  milan: 'MXP',
  zurich: 'ZRH',
  munich: 'MUC',
  frankfurt: 'FRA',
  berlin: 'BER',
  // East Asia
  beijing: 'PEK',
  shanghai: 'PVG',
  osaka: 'KIX',
  tokyo: 'TYO',
  kyoto: 'KIX',
  seoul: 'ICN',
  'hong kong': 'HKG',
  taipei: 'TPE',
};

function toSkyscannerDate(isoDate: string): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const [, year, month, day] = match;
  return `${year.slice(2)}${month}${day}`;
}

function extractSingleAirportCode(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) return '';

  // 1. Prefer an explicit code inside parentheses, e.g., "Kathmandu (KTM)"
  const parenMatch = trimmed.match(/\(([A-Za-z]{3})\)/);
  if (parenMatch) {
    return parenMatch[1].toUpperCase();
  }

  // 2. Accept a bare 3-letter token (exact whole token), e.g., "DEL" or "KTM"
  if (/^[A-Za-z]{3}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  // 3. Look up known city names (exact match first, then substring)
  const lower = trimmed.toLowerCase();
  if (CITY_TO_IATA[lower]) {
    return CITY_TO_IATA[lower];
  }
  for (const [city, code] of Object.entries(CITY_TO_IATA)) {
    if (lower.includes(city)) {
      return code;
    }
  }

  // 4. Standalone 3-letter uppercase token surrounded by spaces/punctuation (e.g., "DEL airport")
  const standaloneUpper = trimmed.match(/\b([A-Z]{3})\b/);
  if (standaloneUpper) {
    return standaloneUpper[1];
  }

  // 5. No confident IATA match — return uppercased short fallback
  return '';
}

export function getAirportOptions(raw: string): string[] {
  const parts = raw
    .split('/')
    .map((p) => extractSingleAirportCode(p))
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)) : [];
}

export function cleanAirportCode(raw: string, fallback = 'DEL'): string {
  const options = getAirportOptions(raw);
  if (options.length > 0) return options[0];
  const stripped = raw.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return stripped ? stripped.slice(0, 3) : fallback;
}

export interface FlightLegLink {
  key: string; // leg index string ("0", "1", ...)
  label: string;
  from: string;
  to: string;
  date: string;
  googleUrl: string;
  skyscannerUrl: string;
}

export interface DeepLinkResult {
  googleFlightsUrl: string;
  skyscannerUrl: string;
  primaryFrom: string;
  primaryTo: string;
  isMultiCity: boolean;
  primaryIsFirstLegOnly: boolean;
  legs: FlightLegLink[];
}

export function buildFlightDeepLinks(
  trip: Trip,
  selectedAirports?: Record<number, string>
): DeepLinkResult {
  const origin = cleanAirportCode(trip.origin || 'DEL', 'DEL');
  const rawDests = trip.destinations
    .map((d, idx) => {
      const options = getAirportOptions(d);
      const chosen = selectedAirports?.[idx];
      if (chosen && options.includes(chosen)) return chosen;
      return options[0] || cleanAirportCode(d, 'KTM');
    })
    .filter(Boolean);

  const firstDest = rawDests[0] || 'KTM';
  const lastDest = rawDests[rawDests.length - 1] || firstDest;
  const isMultiCity = rawDests.length > 1;
  const isOneWayMultiCity = isMultiCity && !trip.isRoundTrip;

  const dep = trip.departDate || '2027-01-12';
  const ret = trip.returnDate || dep;
  const skyDep = toSkyscannerDate(dep);
  const skyRet = toSkyscannerDate(ret);

  let googleQuery: string;
  if (isMultiCity && trip.isRoundTrip) {
    googleQuery = `Flights from ${origin} to ${firstDest} on ${dep} returning from ${lastDest} to ${origin} on ${ret}`;
  } else if (isOneWayMultiCity) {
    const stopsList = [origin, ...rawDests].join(' to ');
    googleQuery = `One way multi-city flights ${stopsList} starting ${dep}`;
  } else if (trip.isRoundTrip) {
    googleQuery = `Flights from ${origin} to ${firstDest} on ${dep} through ${ret}`;
  } else {
    googleQuery = `One way flights from ${origin} to ${firstDest} on ${dep}`;
  }

  const curr = getActiveCurrency();
  const currQuery = `currency=${curr.code}&locale=${curr.skyLocale}&market=${curr.market}&adults=1`;

  const googleFlightsUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(googleQuery)}&curr=${curr.code}&hl=en`;

  const skyscannerUrl =
    isMultiCity && trip.isRoundTrip
      ? `https://www.skyscanner.net/transport/d/${origin.toLowerCase()}/${dep}/${firstDest.toLowerCase()}/${lastDest.toLowerCase()}/${ret}/${origin.toLowerCase()}/?${currQuery}`
      : trip.isRoundTrip
        ? `https://www.skyscanner.net/transport/flights/${origin.toLowerCase()}/${firstDest.toLowerCase()}/${skyDep}/${skyRet}/?${currQuery}`
        : `https://www.skyscanner.net/transport/flights/${origin.toLowerCase()}/${firstDest.toLowerCase()}/${skyDep}/?${currQuery}`;

  const legs: FlightLegLink[] = [];
  if (isMultiCity) {
    const chain = trip.isRoundTrip ? [origin, ...rawDests, origin] : [origin, ...rawDests];
    const totalLegs = chain.length - 1;
    const depMs = Date.parse(dep);
    const retMs = Date.parse(ret);
    // Only interpolate leg dates across depart->return for round trips
    const canInterpolate =
      trip.isRoundTrip &&
      Number.isFinite(depMs) &&
      Number.isFinite(retMs) &&
      retMs > depMs &&
      totalLegs > 1;

    for (let i = 0; i < totalLegs; i++) {
      const from = chain[i];
      const to = chain[i + 1];
      const key = String(i);
      const legacyKey = `${from}-${to}`;
      let defaultLegDate = dep;
      if (i === totalLegs - 1 && trip.isRoundTrip) {
        defaultLegDate = ret;
      } else if (canInterpolate) {
        const fraction = i / totalLegs;
        const estimated = new Date(depMs + fraction * (retMs - depMs));
        defaultLegDate = estimated.toISOString().slice(0, 10);
      }
      const legDate = trip.legDates?.[key] || trip.legDates?.[legacyKey] || defaultLegDate;
      const legSkyDate = toSkyscannerDate(legDate);
      legs.push({
        key,
        label: `${from} → ${to}`,
        from,
        to,
        date: legDate,
        googleUrl: `https://www.google.com/travel/flights?q=${encodeURIComponent(
          `One way flights from ${from} to ${to} on ${legDate}`
        )}&curr=${curr.code}&hl=en`,
        skyscannerUrl: `https://www.skyscanner.net/transport/flights/${from.toLowerCase()}/${to.toLowerCase()}/${legSkyDate}/?${currQuery}`,
      });
    }
  }

  return {
    googleFlightsUrl,
    skyscannerUrl,
    primaryFrom: origin,
    primaryTo: firstDest,
    isMultiCity,
    primaryIsFirstLegOnly: isOneWayMultiCity,
    legs,
  };
}
