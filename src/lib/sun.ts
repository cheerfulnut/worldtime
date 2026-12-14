// Approximate solar position (good to a fraction of a degree), used to paint each hour
// with the real daylight of that city on that date.

const RAD = Math.PI / 180;

export interface Sun {
  /** Elevation of the sun above the horizon, in degrees. */
  elev: number;
  /** True before local solar noon (sun climbing), false after. */
  rising: boolean;
  /**
   * How far through today's daylight the sun is: −1 at sunrise, 0 at solar noon, +1 at
   * sunset (held at ±1 overnight). Tells morning, midday and afternoon apart.
   */
  day: number;
}

export type Phase = 'night' | 'dawn' | 'morning' | 'midday' | 'afternoon' | 'evening';

export const PHASE_LABEL: Record<Phase, string> = {
  night: 'Night',
  dawn: 'Dawn',
  morning: 'Morning',
  midday: 'Midday',
  afternoon: 'Afternoon',
  evening: 'Evening',
};

/** Part of the day, from the sun: dawn and evening span sunrise and sunset (±6°). */
export function phaseOf(sun: Sun): Phase {
  if (sun.elev < -6) return 'night';
  if (sun.elev < 6) return sun.rising ? 'dawn' : 'evening';
  if (Math.abs(sun.day) <= 0.3) return 'midday';
  return sun.day < 0 ? 'morning' : 'afternoon';
}

export function sunAt(t: number, lat: number, lon: number): Sun {
  const d = t / 86_400_000 + 2440587.5 - 2451545.0; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude (deg)
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * RAD; // obliquity
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24; // hours
  let H = (gmst * 15 + lon) * RAD - ra; // hour angle
  H = ((((H + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const latR = lat * RAD;
  // Clamped: rounding can push the sine a hair past ±1 with the sun straight overhead, and asin would give NaN.
  const sinElev = Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(H);
  const elev = Math.asin(Math.max(-1, Math.min(1, sinElev))) / RAD;
  // Hour angle of sunset (−0.833° allows for refraction and the sun's disc). Midnight sun:
  // daylight spans the whole turn. Polar night: no daylight arc at all.
  const cosH0 = (Math.sin(-0.833 * RAD) - Math.sin(latR) * Math.sin(dec)) / (Math.cos(latR) * Math.cos(dec));
  const H0 = cosH0 <= -1 ? Math.PI : cosH0 >= 1 ? 1e-9 : Math.acos(cosH0);
  return { elev, rising: H < 0, day: Math.max(-1, Math.min(1, H / H0)) };
}
