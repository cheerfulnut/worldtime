// Public holidays for each place. The holiday rules and the city list (which tells the country and
// state a place is in) are large, so they load in the background on first use, and holidays appear
// once they have.

import { ensureCatalog, isZoneName, nearestCity } from './catalog';
import type { Place } from './places';
import { ymdOf } from './time';
import type { HolidayArea } from './holidays';

type HolidaysModule = typeof import('./holidays');

let mod = $state.raw<HolidaysModule | null>(null);
let started = false;

function load(): void {
  if (started) return;
  started = true;
  Promise.all([import('./holidays'), ensureCatalog()]).then(
    ([m]) => (mod = m),
    // Both are part of the app itself, so this is a bug rather than bad luck: don't keep retrying.
    (e) => console.warn('Holidays unavailable:', e),
  );
}

/** By coordinates: places at the same spot share a calendar. */
const areas = new Map<string, HolidayArea | null>();

function areaFor(m: HolidaysModule, place: Pick<Place, 'lat' | 'lon' | 'origName'>): HolidayArea | null {
  // A bare time zone ("Eastern Time", "UTC") isn't in any one country.
  if (place.lat == null || place.lon == null || isZoneName(place.origName)) return null;
  const key = `${place.lat},${place.lon}`;
  let area = areas.get(key);
  if (area === undefined) {
    const city = nearestCity(place.lat, place.lon);
    area = city ? m.holidayArea(city.cc, city.region, city.regionAbbr) : null;
    areas.set(key, area);
  }
  return area;
}

/**
 * The public holidays at `place` on its local day at instant `t`: names, or an empty list (also
 * while the holiday data is still loading). Reactive: holidays appear once it has loaded.
 */
export function holidaysFor(place: Pick<Place, 'tz' | 'lat' | 'lon' | 'origName'>, t: number): string[] {
  const m = mod;
  if (!m) {
    load();
    return [];
  }
  const area = areaFor(m, place);
  return area ? m.holidaysOn(area, ymdOf(place.tz, t)) : [];
}
