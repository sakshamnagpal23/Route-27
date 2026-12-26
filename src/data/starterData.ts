import type { AppState, ChecklistItem, CurrencyRate, Trip } from '../types/travel';
import { getCurrencyMeta } from '../utils/currency';

export const DEFAULT_CURRENCY_RATES: CurrencyRate[] = [
  { code: 'USD', name: 'US Dollar', rateToINR: 85.0 },
  { code: 'HKD', name: 'Hong Kong Dollar', rateToINR: 10.9 },
  { code: 'EUR', name: 'Euro', rateToINR: 92.0 },
  { code: 'GBP', name: 'British Pound', rateToINR: 107.0 },
  { code: 'SGD', name: 'Singapore Dollar', rateToINR: 63.5 },
  { code: 'JPY', name: 'Japanese Yen', rateToINR: 0.56 },
  { code: 'CNY', name: 'Chinese Yuan', rateToINR: 11.7 },
  { code: 'THB', name: 'Thai Baht', rateToINR: 2.45 },
  { code: 'PHP', name: 'Philippine Peso', rateToINR: 1.48 },
  { code: 'NPR', name: 'Nepalese Rupee', rateToINR: 0.625 },
  { code: 'OMR', name: 'Omani Rial', rateToINR: 221.0 },
  { code: 'AZN', name: 'Azerbaijani Manat', rateToINR: 50.0 },
  { code: 'GEL', name: 'Georgian Lari', rateToINR: 31.0 },
  { code: 'AMD', name: 'Armenian Dram', rateToINR: 0.22 },
  { code: 'UZS', name: 'Uzbek Som', rateToINR: 0.0067 },
  { code: 'KZT', name: 'Kazakh Tenge', rateToINR: 0.17 },
  { code: 'KGS', name: 'Kyrgyz Som', rateToINR: 0.98 },
  { code: 'HUF', name: 'Hungarian Forint', rateToINR: 0.23 },
  { code: 'CZK', name: 'Czech Koruna', rateToINR: 3.65 },
  { code: 'AED', name: 'UAE Dirham', rateToINR: 23.1 },
  { code: 'AUD', name: 'Australian Dollar', rateToINR: 54.0 },
  { code: 'CAD', name: 'Canadian Dollar', rateToINR: 60.5 },
];

export const DEFAULT_GLOBAL_CHECKLIST: ChecklistItem[] = [
  { id: 'g_1', text: 'Verify passport validity (6+ months beyond return) & blank pages', done: false, category: 'Documents' },
  { id: 'g_2', text: 'Buy annual multi-trip travel & medical insurance', done: false, category: 'Insurance' },
  { id: 'g_3', text: 'Keep zero-forex debit/credit card + backup card separate', done: false, category: 'Money' },
  { id: 'g_4', text: 'Set up global/regional eSIM plan (Airalo / Nomad / local SIM)', done: false, category: 'Connectivity' },
  { id: 'g_5', text: 'Set Google Flights & Skyscanner price alerts for target windows', done: false, category: 'Flights' },
  { id: 'g_6', text: 'Store encrypted scans of passport, visas & policies offline', done: false, category: 'Documents' },
  { id: 'g_7', text: 'Pack universal GaN adapter (65W) + 20,000mAh power bank', done: false, category: 'Gear' },
  { id: 'g_8', text: 'Share itinerary summary & emergency contacts with family', done: false, category: 'Safety' },
];

function convertSampleFromINR(inrAmount: number, currencyCode: string): number {
  const meta = getCurrencyMeta(currencyCode);
  if (meta.code === 'INR') return inrAmount;
  const raw = inrAmount / meta.rateToINR;
  if (raw >= 5000) return Math.round(raw / 500) * 500;
  if (raw >= 500) return Math.round(raw / 50) * 50;
  return Math.round(raw / 10) * 10;
}

export function createSampleTrips(origin = 'DEL', currencyCode = 'INR'): Trip[] {
  const o = (origin || 'DEL').trim().toUpperCase();
  const c = (currencyCode || 'INR').trim().toUpperCase();
  const m = (inr: number) => convertSampleFromINR(inr, c);

  return [
    {
      id: 'trip_himalayas_2027',
      title: 'Himalayas',
      scope: 'international',
      transportMode: 'flight',
      countries: ['Nepal'],
      origin: o,
      destinations: ['KTM'],
      isRoundTrip: true,
      travelWindow: 'Jan 2027',
      departDate: '2027-01-14',
      returnDate: '2027-01-22',
      days: 8,
      targetFare: m(15500),
      budget: m(48000),
      visaNote: 'Check Nepal visa / visa-on-arrival requirements for your passport.',
      highlights: 'Kathmandu heritage walk, Bhaktapur pottery squares, Pokhara lakeside, Sarangkot sunrise & Nagarkot ridge.',
      status: 'watching',
      fareLogs: [
        { id: 'f_np_1', price: m(17200), date: '2026-11-18', airline: 'Sample Carrier', stops: 'Non-stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_np_2', price: m(16100), date: '2026-12-02', airline: 'Sample Carrier', stops: 'Non-stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_np_3', price: m(14200), date: '2026-12-19', airline: 'Sample Carrier', stops: 'Non-stop', notes: 'Morning slot drop', isSample: true },
      ],
      checklist: [
        { id: 'c_np_1', text: 'Sunrise at Sarangkot overlooking Annapurna range', done: false },
        { id: 'c_np_2', text: 'Wander Durbar Square & Boudhanath Stupa in Kathmandu', done: false },
        { id: 'c_np_3', text: 'Try Newari khaja set & momo crawl in Patan', done: false },
      ],
      expenses: [],
      links: [{ id: 'l_np_1', label: 'Nepal Tourism', url: 'https://ntb.gov.np/' }],
    },
    {
      id: 'trip_arabia_caucasus_2027',
      title: 'Arabia + Caucasus',
      scope: 'international',
      transportMode: 'flight',
      countries: ['Oman', 'Azerbaijan', 'Georgia', 'Armenia'],
      origin: o,
      destinations: ['MCT', 'GYD', 'TBS', 'EVN'],
      isRoundTrip: true,
      travelWindow: 'Mar 2027',
      departDate: '2027-03-11',
      returnDate: '2027-03-23',
      days: 12,
      targetFare: m(38000),
      budget: m(95000),
      visaNote: 'Verify e-Visa / entry rules for Oman, Azerbaijan (ASAN), Georgia & Armenia.',
      highlights: 'Muscat Mutrah Souq & Wadi Shab, Baku Flame Towers & Old City, Tbilisi sulfur baths & Kazbegi day trip, Yerevan Cascade.',
      status: 'watching',
      fareLogs: [
        { id: 'f_ac_1', price: m(42500), date: '2026-11-22', airline: 'Multi-carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_ac_2', price: m(39800), date: '2026-12-20', airline: 'Multi-carrier', stops: '1 stop', notes: 'Open jaw', isSample: true },
      ],
      checklist: [
        { id: 'c_ac_1', text: 'Swim through the cave pool at Wadi Shab, Oman', done: false },
        { id: 'c_ac_2', text: 'Night walk through Old City & Flame Towers in Baku', done: false },
        { id: 'c_ac_3', text: 'Day trip to Gergeti Trinity Church (Kazbegi)', done: false },
      ],
      expenses: [],
      legDates: { '0': '2027-03-11', '1': '2027-03-14', '2': '2027-03-17', '3': '2027-03-20', '4': '2027-03-23' },
      links: [
        { id: 'l_ac_1', label: 'ASAN e-Visa (AZ)', url: 'https://evisa.gov.az/en/' },
        { id: 'l_ac_2', label: 'Georgia e-Visa', url: 'https://www.evisa.gov.ge/GeoVisa/' },
        { id: 'l_ac_3', label: 'Armenia e-Visa', url: 'https://evisa.mfa.am/' },
      ],
    },
    {
      id: 'trip_silk_road_2027',
      title: 'Silk Road',
      scope: 'international',
      transportMode: 'flight',
      countries: ['Uzbekistan', 'Kazakhstan', 'Kyrgyzstan'],
      origin: o,
      destinations: ['TAS', 'ALA', 'FRU'],
      isRoundTrip: true,
      travelWindow: 'May 2027',
      departDate: '2027-05-06',
      returnDate: '2027-05-17',
      days: 11,
      targetFare: m(32000),
      budget: m(75000),
      visaNote: 'Check e-Visa requirements for Uzbekistan, Kazakhstan & Kyrgyzstan.',
      highlights: 'Tashkent metro art, Samarkand Registan by Afrosiyob bullet train, Almaty Big Lake & Charyn Canyon, Bishkek.',
      status: 'planning',
      fareLogs: [
        { id: 'f_sr_1', price: m(34800), date: '2026-11-28', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_sr_2', price: m(31200), date: '2026-12-16', airline: 'Sample Carrier', stops: '1 stop', notes: 'Price dip alert', isSample: true },
      ],
      checklist: [
        { id: 'c_sr_1', text: 'Book Afrosiyob high-speed rail Tashkent ↔ Samarkand', done: false },
        { id: 'c_sr_2', text: 'Blue-hour photos at Registan Square', done: false },
        { id: 'c_sr_3', text: 'Download Yandex Go & 2GIS offline maps', done: false },
      ],
      expenses: [],
      legDates: { '0': '2027-05-06', '1': '2027-05-10', '2': '2027-05-14', '3': '2027-05-17' },
      links: [
        { id: 'l_sr_1', label: 'Uzbekistan e-Visa', url: 'https://e-visa.gov.uz/' },
        { id: 'l_sr_2', label: 'Uzbek Railways', url: 'https://eticket.railway.uz/en/home' },
      ],
    },
    {
      id: 'trip_islands_2027',
      title: 'Islands',
      scope: 'international',
      transportMode: 'flight',
      countries: ['Philippines'],
      origin: o,
      destinations: ['CEB / MNL'],
      isRoundTrip: true,
      travelWindow: 'Jun 2027',
      departDate: '2027-06-10',
      returnDate: '2027-06-19',
      days: 9,
      targetFare: m(35000),
      budget: m(90000),
      visaNote: 'Submit free eTravel portal QR code within 72h prior to arrival.',
      highlights: 'Cebu Moalboal sardine run, Kawasan canyoneering, Siquijor scooter loop or El Nido/Coron island hopping.',
      status: 'planning',
      fareLogs: [
        { id: 'f_ph_1', price: m(38900), date: '2026-12-01', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_ph_2', price: m(36500), date: '2026-12-18', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
      ],
      checklist: [
        { id: 'c_ph_1', text: 'Submit free eTravel QR registration 72h before flight', done: false },
        { id: 'c_ph_2', text: 'Book island-hopping tour or Moalboal sardine swim', done: false },
      ],
      expenses: [],
      links: [{ id: 'l_ph_1', label: 'PH eTravel Portal', url: 'https://etravel.gov.ph/' }],
    },
    {
      id: 'trip_europe_2027',
      title: 'Europe',
      scope: 'international',
      transportMode: 'flight',
      countries: ['Hungary', 'Austria', 'Czechia'],
      origin: o,
      destinations: ['BUD', 'VIE', 'PRG'],
      isRoundTrip: true,
      travelWindow: 'Sep 2027',
      departDate: '2027-09-09',
      returnDate: '2027-09-20',
      days: 11,
      targetFare: m(48000),
      budget: m(118000),
      visaNote: 'Check Schengen entry/ETIAS rules for your passport.',
      highlights: 'Budapest Danube cruise & thermal baths, Vienna museums & coffeehouses, Prague Charles Bridge dawn walk.',
      status: 'planning',
      fareLogs: [
        { id: 'f_eu_1', price: m(54500), date: '2026-11-25', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_eu_2', price: m(51800), date: '2026-12-14', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
      ],
      checklist: [
        { id: 'c_eu_1', text: 'Reserve RegioJet / ÖBB trains: BUD → VIE → PRG', done: false },
        { id: 'c_eu_2', text: 'Thermal soak at Szechenyi Baths, Budapest', done: false },
      ],
      expenses: [],
      legDates: { '0': '2027-09-09', '1': '2027-09-13', '2': '2027-09-16', '3': '2027-09-20' },
      links: [
        { id: 'l_eu_1', label: 'ÖBB Rail (Austria)', url: 'https://www.oebb.at/en/' },
        { id: 'l_eu_2', label: 'RegioJet', url: 'https://regiojet.com/' },
      ],
    },
    {
      id: 'trip_east_asia_2027',
      title: 'East Asia',
      scope: 'international',
      transportMode: 'flight',
      countries: ['China', 'Japan'],
      origin: o,
      destinations: ['PEK/PVG', 'KIX/TYO'],
      isRoundTrip: true,
      travelWindow: 'Late Oct – Nov 2027',
      departDate: '2027-10-25',
      returnDate: '2027-11-04',
      days: 10,
      targetFare: m(52000),
      budget: m(115000),
      visaNote: 'Check Japan & China entry/transit visa rules for your passport.',
      highlights: 'Beijing Great Wall (Mutianyu) or Shanghai Bund, autumn foliage in Kyoto, Osaka street food & Tokyo.',
      status: 'planning',
      fareLogs: [
        { id: 'f_ea_1', price: m(58900), date: '2026-11-30', airline: 'Sample Carrier', stops: '1 stop', notes: 'Starter benchmark', isSample: true },
        { id: 'f_ea_2', price: m(56200), date: '2026-12-17', airline: 'Sample Carrier', stops: '1 stop', notes: 'Open jaw option', isSample: true },
      ],
      checklist: [
        { id: 'c_ea_1', text: 'Set up Alipay & WeChat Pay for China', done: false },
        { id: 'c_ea_2', text: 'Add Suica/ICOCA transit card to phone wallet', done: false },
      ],
      expenses: [],
      links: [{ id: 'l_ea_1', label: 'Visit Japan Web', url: 'https://www.vjw.digital.go.jp/' }],
    },
  ];
}

export function createBlankState(options?: {
  profileName?: string;
  defaultOrigin?: string;
  defaultCurrency?: string;
  includeSampleTrips?: boolean;
  onboardingCompleted?: boolean;
}): AppState {
  const defaultOrigin = (options?.defaultOrigin || 'DEL').trim().toUpperCase();
  const defaultCurrency = (options?.defaultCurrency || 'INR').trim().toUpperCase();
  return {
    version: 3,
    defaultOrigin,
    defaultCurrency,
    profileName: options?.profileName?.trim() || undefined,
    onboardingCompleted: options?.onboardingCompleted ?? false,
    installBannerDismissed: false,
    lastUpdated: new Date().toISOString(),
    currencyRates: DEFAULT_CURRENCY_RATES,
    trips: options?.includeSampleTrips ? createSampleTrips(defaultOrigin, defaultCurrency) : [],
    flightsTaken: [],
    globalChecklist: DEFAULT_GLOBAL_CHECKLIST,
  };
}

export function createStarterState(): AppState {
  return createBlankState({
    defaultOrigin: 'DEL',
    defaultCurrency: 'INR',
    includeSampleTrips: true,
    onboardingCompleted: true,
  });
}
