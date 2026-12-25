export interface TimezoneOption {
  value: string;
  label: string;
  keywords: string;
}

export const TIMEZONE_OPTIONS: readonly TimezoneOption[] = [
  {
    value: 'GMT',
    label: 'GMT — United Kingdom, Ireland',
    keywords: 'London United Kingdom Ireland Dublin Greenwich'
  },
  {
    value: 'WET',
    label: 'WET — Portugal, Canary Islands',
    keywords: 'Lisbon Portugal Canary Islands'
  },
  {
    value: 'CET',
    label: 'CET — Central Europe',
    keywords:
      'Madrid Spain Paris France Berlin Germany Rome Italy Amsterdam Netherlands Brussels Belgium Zurich Switzerland Vienna Austria Warsaw Poland Prague Stockholm Sweden Oslo Norway Copenhagen Denmark'
  },
  {
    value: 'EET',
    label: 'EET — Eastern Europe',
    keywords:
      'Athens Greece Helsinki Finland Bucharest Romania Sofia Bulgaria Kyiv Ukraine Tallinn Riga Vilnius'
  },
  { value: 'MSK', label: 'MSK — Moscow', keywords: 'Moscow Russia' },
  { value: 'GST', label: 'GST — Gulf', keywords: 'Dubai United Arab Emirates Abu Dhabi Oman' },
  { value: 'IST', label: 'IST — India', keywords: 'India Mumbai Delhi Bangalore' },
  { value: 'SGT', label: 'SGT — Singapore', keywords: 'Singapore' },
  {
    value: 'CST',
    label: 'CST — China, or Central US',
    keywords: 'China Beijing Shanghai Chicago Dallas Mexico Central'
  },
  { value: 'JST', label: 'JST — Japan', keywords: 'Japan Tokyo' },
  {
    value: 'AEST',
    label: 'AEST — Eastern Australia',
    keywords: 'Australia Sydney Melbourne Brisbane'
  },
  { value: 'NZST', label: 'NZST — New Zealand', keywords: 'New Zealand Auckland Wellington' },
  {
    value: 'EST',
    label: 'EST — Eastern US & Canada',
    keywords: 'New York Toronto Miami Boston Eastern United States Canada'
  },
  {
    value: 'MST',
    label: 'MST — Mountain US & Canada',
    keywords: 'Denver Phoenix Calgary Mountain United States Canada'
  },
  {
    value: 'PST',
    label: 'PST — Pacific US & Canada',
    keywords: 'Los Angeles San Francisco Seattle Vancouver Pacific United States Canada'
  },
  { value: 'COT', label: 'COT — Colombia', keywords: 'Colombia Bogota Medellin' },
  { value: 'PET', label: 'PET — Peru', keywords: 'Peru Lima' },
  { value: 'CLT', label: 'CLT — Chile', keywords: 'Chile Santiago' },
  { value: 'ART', label: 'ART — Argentina', keywords: 'Argentina Buenos Aires' },
  { value: 'BRT', label: 'BRT — Brasília', keywords: 'Brazil Sao Paulo Rio de Janeiro Brasilia' }
];

const COUNTRY_TIMEZONE: Record<string, string> = {
  GB: 'GMT',
  IE: 'GMT',
  PT: 'WET',
  ES: 'CET',
  FR: 'CET',
  DE: 'CET',
  IT: 'CET',
  NL: 'CET',
  BE: 'CET',
  LU: 'CET',
  CH: 'CET',
  AT: 'CET',
  PL: 'CET',
  CZ: 'CET',
  SK: 'CET',
  HU: 'CET',
  SI: 'CET',
  HR: 'CET',
  RS: 'CET',
  SE: 'CET',
  NO: 'CET',
  DK: 'CET',
  GR: 'EET',
  FI: 'EET',
  EE: 'EET',
  LV: 'EET',
  LT: 'EET',
  RO: 'EET',
  BG: 'EET',
  UA: 'EET',
  AE: 'GST',
  OM: 'GST',
  IN: 'IST',
  SG: 'SGT',
  CN: 'CST',
  JP: 'JST',
  NZ: 'NZST',
  CO: 'COT',
  PE: 'PET',
  CL: 'CLT',
  AR: 'ART'
};

export function suggestedTimezone(countryCode: string | null | undefined): string | null {
  return (countryCode && COUNTRY_TIMEZONE[countryCode]) || null;
}

export function timezoneOptions(
  current: string | null | undefined,
  suggested: string | null
): TimezoneOption[] {
  const options = TIMEZONE_OPTIONS.map((option) =>
    option.value === suggested ? { ...option, label: `${option.label} (suggested)` } : option
  );
  const ordered = [
    ...options.filter((option) => option.value === suggested),
    ...options.filter((option) => option.value !== suggested)
  ];
  if (current && !TIMEZONE_OPTIONS.some((option) => option.value === current)) {
    return [{ value: current, label: current, keywords: '' }, ...ordered];
  }
  return ordered;
}
