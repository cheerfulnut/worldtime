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
    .map((p, i) => ({ p, i, off: offsetOf(p) }))
    .sort((a, b) => {
      const byLon = a.p.lon != null && b.p.lon != null ? a.p.lon - b.p.lon : 0;
      return dir * (a.off - b.off || byLon) || a.i - b.i;
    })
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
