// Offline place search: ~12k cities (GeoNames, CC BY 4.0) plus common time-zone names and
// abbreviations. The city file is loaded on first use so start-up stays instant.

import type { PlaceSeed } from './places';

export interface CatalogEntry extends PlaceSeed {
  kind: 'city' | 'zone';
  pop: number;
}

interface CitiesData {
  countries: Record<string, string>;
  regions: string[];
  zones: string[];
  cities: [name: string, region: number, cc: string, lat: number, lon: number, zone: number, pop: number][];
}

// [abbreviations, name, IANA zone, lat, lon, subtitle]
const ZONES: [string, string, string, number | null, number | null, string][] = [
  ['utc gmt z zulu', 'UTC', 'UTC', null, null, 'Coordinated Universal Time'],
  ['et est edt', 'Eastern Time', 'America/New_York', 40.71, -74.01, 'United States & Canada'],
  ['ct cst cdt', 'Central Time', 'America/Chicago', 41.88, -87.63, 'United States & Canada'],
  ['mt mst mdt', 'Mountain Time', 'America/Denver', 39.74, -104.99, 'United States & Canada'],
  ['mst', 'Arizona Time', 'America/Phoenix', 33.45, -112.07, 'Mountain Standard Time, no daylight saving'],
  ['pt pst pdt', 'Pacific Time', 'America/Los_Angeles', 34.05, -118.24, 'United States & Canada'],
  ['akst akdt', 'Alaska Time', 'America/Anchorage', 61.22, -149.9, 'United States'],
  ['hst', 'Hawaii Time', 'Pacific/Honolulu', 21.31, -157.86, 'United States'],
  ['ast adt', 'Atlantic Time', 'America/Halifax', 44.65, -63.57, 'Canada'],
  ['nst ndt', 'Newfoundland Time', 'America/St_Johns', 47.56, -52.71, 'Canada'],
  ['gmt bst', 'UK Time', 'Europe/London', 51.51, -0.13, 'United Kingdom'],
  ['cet cest', 'Central European Time', 'Europe/Paris', 48.86, 2.35, 'Europe'],
  ['eet eest', 'Eastern European Time', 'Europe/Athens', 37.98, 23.73, 'Europe'],
  ['wet west', 'Western European Time', 'Europe/Lisbon', 38.72, -9.14, 'Europe'],
  ['msk', 'Moscow Time', 'Europe/Moscow', 55.76, 37.62, 'Russia'],
  ['ist', 'India Standard Time', 'Asia/Kolkata', 28.61, 77.21, 'India'],
  ['pkt', 'Pakistan Time', 'Asia/Karachi', 24.86, 67.01, 'Pakistan'],
  ['gst', 'Gulf Standard Time', 'Asia/Dubai', 25.2, 55.27, 'United Arab Emirates'],
  ['ict', 'Indochina Time', 'Asia/Bangkok', 13.76, 100.5, 'Thailand & Vietnam'],
  ['wib', 'Western Indonesia Time', 'Asia/Jakarta', -6.21, 106.85, 'Indonesia'],
  ['sgt', 'Singapore Time', 'Asia/Singapore', 1.29, 103.85, 'Singapore'],
  ['hkt', 'Hong Kong Time', 'Asia/Hong_Kong', 22.32, 114.17, 'Hong Kong'],
  ['cst', 'China Standard Time', 'Asia/Shanghai', 31.23, 121.47, 'China'],
  ['pht', 'Philippine Time', 'Asia/Manila', 14.6, 120.98, 'Philippines'],
  ['kst', 'Korea Standard Time', 'Asia/Seoul', 37.57, 126.98, 'South Korea'],
  ['jst', 'Japan Standard Time', 'Asia/Tokyo', 35.69, 139.69, 'Japan'],
  ['awst', 'Australian Western Time', 'Australia/Perth', -31.95, 115.86, 'Australia'],
  ['acst acdt', 'Australian Central Time', 'Australia/Adelaide', -34.93, 138.6, 'Australia'],
  ['aest aedt', 'Australian Eastern Time', 'Australia/Sydney', -33.87, 151.21, 'Australia'],
  ['nzst nzdt', 'New Zealand Time', 'Pacific/Auckland', -36.85, 174.76, 'New Zealand'],
  ['brt', 'Brasília Time', 'America/Sao_Paulo', -23.55, -46.63, 'Brazil'],
  ['art', 'Argentina Time', 'America/Argentina/Buenos_Aires', -34.6, -58.38, 'Argentina'],
  ['sast', 'South Africa Time', 'Africa/Johannesburg', -26.2, 28.05, 'South Africa'],
  ['eat', 'East Africa Time', 'Africa/Nairobi', -1.29, 36.82, 'East Africa'],
  ['wat', 'West Africa Time', 'Africa/Lagos', 6.52, 3.38, 'West Africa'],
];

// Letters that don't come apart into a plain letter and an accent, spelled the way people type them.
const FOLD: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th', ı: 'i', ħ: 'h' };

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[łøđðßæœþıħ]/g, (c) => FOLD[c])
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface Indexed {
  e: CatalogEntry;
  name: string;
  nameWords: string[];
  regionWords: string[];
  regionAbbr: string;
  /** The state, province or prefecture, as named in the data ("Texas", "New South Wales"). */
  region: string;
  countryWords: string[];
  cc: string;
  zoneAbbrs: string[];
  /** Words of the IANA zone, so "Asia/Tokyo" or "America/New_York" can be typed in. */
  zoneWords: string[];
}

let index: Indexed[] | null = null;
let loading: Promise<void> | null = null;

export function buildIndex(data: CitiesData): Indexed[] {
  const out: Indexed[] = [];
  for (const [abbrs, name, tz, lat, lon, subtitle] of ZONES) {
    const n = normalize(name);
    out.push({
      e: { kind: 'zone', name, subtitle, tz, lat, lon, pop: 0 },
      name: n,
      nameWords: n.split(' '),
      regionWords: [],
      regionAbbr: '',
      region: '',
      countryWords: normalize(subtitle).split(' '),
      cc: '',
      zoneAbbrs: abbrs.split(' '),
      zoneWords: normalize(tz).split(' '),
    });
  }
  for (const [name, ri, cc, lat, lon, zi, pop] of data.cities) {
    const [regionName = '', regionAbbr = ''] = ri >= 0 ? data.regions[ri].split('|') : [];
    const country = data.countries[cc] ?? cc;
    const showRegion = regionName && normalize(regionName) !== normalize(name) && regionName !== country;
    const n = normalize(name);
    out.push({
      e: {
        kind: 'city',
        name,
        subtitle: showRegion ? `${regionName}, ${country}` : country,
        tz: data.zones[zi],
        lat,
        lon,
        pop,
      },
      name: n,
      nameWords: n.split(' '),
      regionWords: normalize(regionName).split(' ').filter(Boolean),
      regionAbbr: regionAbbr.toLowerCase(),
      region: regionName,
      countryWords: normalize(country).split(' '),
      cc: cc.toLowerCase(),
      zoneAbbrs: [],
      zoneWords: normalize(data.zones[zi]).split(' '),
    });
  }
  return out;
}

export function setCatalog(data: CitiesData) {
  index = buildIndex(data);
}

export function ensureCatalog(): Promise<void> {
  if (index) return Promise.resolve();
  loading ??= import('./data/cities.json').then(
    (mod) => setCatalog(mod.default as unknown as CitiesData),
    (err) => {
      loading = null; // try again next time rather than failing for good
      throw err;
    },
  );
  return loading;
}

const ZONE_NAMES = new Set(ZONES.map((z) => z[1]));

/** A time zone from the list above ("Eastern Time", "UTC") rather than a place on the map. */
export function isZoneName(name: string): boolean {
  return ZONE_NAMES.has(name);
}

/** Further than this from any city in the catalog, a point isn't placed in a country. */
const NEAREST_MAX_KM = 100;

/**
 * The country (ISO code) and region (state, province...) of the catalogued city nearest a point, so
 * a place can be placed without trusting its name, which may have been changed. Needs the catalog
 * loaded (ensureCatalog); null before that, or out at sea.
 */
export function nearestCity(lat: number, lon: number): { cc: string; region: string; regionAbbr: string } | null {
  if (!index) return null;
  // Close enough to flat over 100 km: degrees of longitude shrink towards the poles.
  const squeeze = Math.cos((lat * Math.PI) / 180);
  let best: Indexed | null = null;
  let bestD = Infinity;
  for (const it of index) {
    if (it.e.kind !== 'city' || it.e.lat == null || it.e.lon == null) continue;
    const dLat = it.e.lat - lat;
    let dLon = Math.abs(it.e.lon - lon);
    if (dLon > 180) dLon = 360 - dLon;
    const d = dLat * dLat + (dLon * squeeze) ** 2;
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  if (!best || Math.sqrt(bestD) * 111.2 > NEAREST_MAX_KM) return null;
  return { cc: best.cc.toUpperCase(), region: best.region, regionAbbr: best.regionAbbr.toUpperCase() };
}

function tokenScore(it: Indexed, tok: string): number {
  if (it.zoneAbbrs.includes(tok)) return 500;
  // Zone names ("Japan Standard Time") should rank below the cities they cover ("Tokyo, Japan").
  if (it.e.kind === 'zone') return it.nameWords.some((w) => w.startsWith(tok)) || it.zoneWords.includes(tok) ? 30 : 0;
  if (it.nameWords.includes(tok)) return 120;
  if (it.nameWords.some((w) => w.startsWith(tok))) return 90;
  if (tok.length === 2 && (it.regionAbbr === tok || it.cc === tok)) return 60;
  if (it.regionWords.some((w) => w.startsWith(tok))) return 50;
  if (it.countryWords.some((w) => w.startsWith(tok))) return 45;
  if (tok.length >= 3 && it.name.includes(tok)) return 20;
  if (it.zoneWords.includes(tok)) return 15;
  return 0;
}

export function search(query: string, limit = 8): CatalogEntry[] {
  if (!index) return [];
  const q = normalize(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const scored: [number, CatalogEntry][] = [];
  for (const it of index) {
    let score = 0;
    let ok = true;
    for (const tok of tokens) {
      const s = tokenScore(it, tok);
      if (!s) {
        ok = false;
        break;
      }
      score += s;
    }
    if (!ok) continue;
    if (it.name === q) score += 400;
    else if (it.name.startsWith(q) && it.e.kind === 'city') score += 150;
    score += Math.log10(Math.max(it.e.pop, 10)) * 12;
    scored.push([score, it.e]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, limit).map((s) => s[1]);
}
