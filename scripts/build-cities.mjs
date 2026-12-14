// Builds src/lib/data/cities.json from GeoNames dumps (CC BY 4.0, https://www.geonames.org/).
//
// Usage: node scripts/build-cities.mjs <dir containing cities15000.txt, admin1CodesASCII.txt, countryInfo.txt>
//
// Download from https://download.geonames.org/export/dump/ :
//   cities15000.zip (unzip it), admin1CodesASCII.txt, countryInfo.txt
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-cities.mjs <geonames dir>');
  process.exit(1);
}
const MIN_POP = 50_000;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src', 'lib', 'data', 'cities.json');

const lines = (f) =>
  readFileSync(join(src, f), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'));

// Country names
const countries = {};
for (const l of lines('countryInfo.txt')) {
  const c = l.split('\t');
  countries[c[0]] = c[4];
}

// First-level regions (states, prefectures...). Only US codes are postal abbreviations worth searching.
const admin1 = new Map();
for (const l of lines('admin1CodesASCII.txt')) {
  const [code, name] = l.split('\t');
  admin1.set(code, name);
}

const zoneOk = new Map();
const validZone = (tz) => {
  if (!zoneOk.has(tz)) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      zoneOk.set(tz, true);
    } catch {
      zoneOk.set(tz, false);
    }
  }
  return zoneOk.get(tz);
};

const rows = [];
let dropped = 0;
for (const l of lines('cities15000.txt')) {
  const c = l.split('\t');
  const [, name, , , lat, lon, , fcode, cc, , a1] = c;
  const pop = Number(c[14]);
  const tz = c[17];
  if (!(pop >= MIN_POP || fcode === 'PPLC')) continue;
  if (!tz || !validZone(tz)) {
    dropped++;
    continue;
  }
  const region = admin1.get(`${cc}.${a1}`) ?? '';
  const abbr = cc === 'US' ? a1 : '';
  rows.push({ name, region, abbr, cc, lat: +(+lat).toFixed(2), lon: +(+lon).toFixed(2), tz, pop });
}
rows.sort((a, b) => b.pop - a.pop);

const zones = [];
const zoneIdx = new Map();
const regions = [];
const regionIdx = new Map();
const idx = (list, map, key) => {
  if (!map.has(key)) {
    map.set(key, list.length);
    list.push(key);
  }
  return map.get(key);
};

const cities = rows.map((r) => [
  r.name,
  r.region ? idx(regions, regionIdx, r.abbr ? `${r.region}|${r.abbr}` : r.region) : -1,
  r.cc,
  r.lat,
  r.lon,
  idx(zones, zoneIdx, r.tz),
  r.pop,
]);

const usedCountries = {};
for (const r of rows) usedCountries[r.cc] = countries[r.cc] ?? r.cc;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify({
    source: 'GeoNames (CC BY 4.0) https://www.geonames.org/',
    countries: usedCountries,
    regions,
    zones,
    cities,
  }),
);
console.log(`${cities.length} cities, ${zones.length} zones, ${regions.length} regions (dropped ${dropped} with unknown zones) -> ${out}`);
