// Approximate solar position (good to a fraction of a degree), used to paint each hour
// with the real daylight of that city on that date.

const RAD = Math.PI / 180;

export interface Sun {
  /** Elevation of the sun above the horizon, in degrees. */
  elev: number;
  /** True before local solar noon (sun climbing), false after. */
  rising: boolean;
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
  const elev =
    Math.asin(Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(H)) / RAD;
  return { elev, rising: H < 0 };
}
