import { isValidZone, zoneCityName } from './time';

export interface Place {
  id: string;
  /** Display name; can be renamed (e.g. "AUS" -> "Austin"). */
  name: string;
  subtitle: string;
  /** IANA time zone, e.g. "America/Chicago". */
  tz: string;
  /** Coordinates for real sunrise/sunset colouring; null for pure time zones like UTC. */
  lat: number | null;
  lon: number | null;
  /** What it was called when added, so a rename can be undone. */
  origName: string;
  origSubtitle: string;
}

export type PlaceSeed = Pick<Place, 'name' | 'subtitle' | 'tz' | 'lat' | 'lon'>;

export const DEFAULT_PLACES: PlaceSeed[] = [
  { name: 'Honolulu', subtitle: 'Hawaii, United States', tz: 'Pacific/Honolulu', lat: 21.31, lon: -157.86 },
  { name: 'Louisiana', subtitle: 'United States', tz: 'America/Chicago', lat: 30.45, lon: -91.19 },
  { name: 'Austin', subtitle: 'Texas, United States', tz: 'America/Chicago', lat: 30.27, lon: -97.74 },
  { name: 'Tokyo', subtitle: 'Japan', tz: 'Asia/Tokyo', lat: 35.69, lon: 139.69 },
  { name: 'Newport Beach', subtitle: 'California, United States', tz: 'America/Los_Angeles', lat: 33.62, lon: -117.93 },
  { name: 'UTC', subtitle: 'Coordinated Universal Time', tz: 'UTC', lat: null, lon: null },
  { name: 'Singapore', subtitle: 'Singapore', tz: 'Asia/Singapore', lat: 1.29, lon: 103.85 },
  { name: 'Sydney', subtitle: 'New South Wales, Australia', tz: 'Australia/Sydney', lat: -33.87, lon: 151.21 },
];

/** How places are listed: in the order they were arranged, or by where they are on the globe. */
export type PlaceOrder = 'manual' | 'west' | 'east';

export function isPlaceOrder(v: unknown): v is PlaceOrder {
  return v === 'manual' || v === 'west' || v === 'east';
}

/**
 * Places in display order. "west" puts the earliest clock (furthest west) first: by UTC offset at
 * instant `t`, then by longitude within a zone. Ties keep the arranged order.
 */
export function orderPlaces<P extends Pick<Place, 'lon'>>(
  places: readonly P[],
  order: PlaceOrder,
  offsetOf: (p: P) => number,
): P[] {
  if (order === 'manual') return [...places];
  const dir = order === 'east' ? -1 : 1;
  return places
    .map((p, i) => {
      const off = offsetOf(p);
      // A place without coordinates (like UTC) stands where its offset would put it: 15° an hour.
      return { p, i, off, lon: p.lon ?? off / 4 };
    })
    .sort((a, b) => dir * (a.off - b.off || a.lon - b.lon) || a.i - b.i)
    .map((x) => x.p);
}

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export function makePlace(seed: PlaceSeed): Place {
  return { id: newId(), ...seed, origName: seed.name, origSubtitle: seed.subtitle };
}

// --- Checking places that come from storage or a file -------------------------------------------

/** More places than anyone would keep: a list beyond this (say, a doctored file) is cut short. */
export const MAX_PLACES = 100;
/** Text longer than this is cut (well past the 40 and 60 characters renaming allows). */
const MAX_TEXT = 120;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const text = (v: unknown) => str(v)?.slice(0, MAX_TEXT) ?? null;

export function sanitizePlace(x: unknown): Place | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const tz = str(o.tz);
  if (!tz || tz.length > 64 || !isValidZone(tz)) return null;
  const name = text(o.name)?.trim() || zoneCityName(tz);
  const subtitle = text(o.subtitle) ?? '';
  // Coordinates come as a pair on the globe, or not at all (a bad one would spoil the weather requests).
  let lat = num(o.lat);
  let lon = num(o.lon);
  if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) lat = lon = null;
  const id = str(o.id);
  return {
    id: id && id.length <= 64 ? id : newId(),
    name,
    subtitle,
    tz,
    lat,
    lon,
    origName: text(o.origName) ?? name,
    origSubtitle: text(o.origSubtitle) ?? subtitle,
  };
}

/** Checks a list of places (from storage or a file): bad entries are dropped, repeated ids renewed. */
export function sanitizePlaces(list: unknown[]): Place[] {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const raw of list) {
    if (out.length >= MAX_PLACES) break;
    const p = sanitizePlace(raw);
    if (!p) continue;
    if (seen.has(p.id)) p.id = newId();
    seen.add(p.id);
    out.push(p);
  }
  return out;
}
