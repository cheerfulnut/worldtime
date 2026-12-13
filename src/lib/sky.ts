// Maps the sun's elevation to a sky colour: deep night -> blue hour -> dawn rose / dusk coral
// -> golden hour -> soft daylight. Colours are OKLCH so the blends stay smooth and even.

import type { Sun } from './sun';

type LCH = [l: number, c: number, h: number];
interface Stop {
  e: number;
  rise: LCH;
  set: LCH;
}

const LIGHT: Stop[] = [
  { e: -18, rise: [0.3, 0.055, 268], set: [0.3, 0.055, 268] },
  { e: -12, rise: [0.36, 0.07, 272], set: [0.35, 0.07, 276] },
  { e: -6, rise: [0.5, 0.09, 288], set: [0.47, 0.1, 300] },
  { e: -2, rise: [0.66, 0.1, 330], set: [0.62, 0.12, 345] },
  { e: 1, rise: [0.8, 0.1, 45], set: [0.75, 0.13, 32] },
  { e: 5, rise: [0.89, 0.085, 80], set: [0.86, 0.105, 62] },
  { e: 12, rise: [0.95, 0.045, 92], set: [0.945, 0.055, 86] },
  { e: 30, rise: [0.972, 0.03, 95], set: [0.972, 0.03, 95] },
];

const DARK: Stop[] = [
  { e: -18, rise: [0.29, 0.055, 270], set: [0.29, 0.055, 270] },
  { e: -12, rise: [0.33, 0.065, 274], set: [0.325, 0.065, 278] },
  { e: -6, rise: [0.4, 0.08, 290], set: [0.385, 0.09, 302] },
  { e: -2, rise: [0.52, 0.1, 330], set: [0.5, 0.115, 345] },
  { e: 1, rise: [0.65, 0.105, 45], set: [0.62, 0.125, 32] },
  { e: 5, rise: [0.74, 0.095, 75], set: [0.715, 0.115, 58] },
  { e: 12, rise: [0.79, 0.07, 84], set: [0.78, 0.08, 78] },
  { e: 30, rise: [0.82, 0.06, 88], set: [0.82, 0.06, 88] },
];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function lerpHue(a: number, b: number, k: number) {
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return (((a + d * k) % 360) + 360) % 360;
}

export interface SkyColor {
  css: string;
  l: number;
}

// Small "sun" dots in the strip need stronger colours than whole ribbons do.
const ORB: Stop[] = [
  { e: -18, rise: [0.38, 0.08, 270], set: [0.38, 0.08, 270] },
  { e: -6, rise: [0.52, 0.12, 292], set: [0.5, 0.13, 302] },
  { e: -1, rise: [0.7, 0.14, 15], set: [0.66, 0.16, 20] },
  { e: 3, rise: [0.79, 0.15, 55], set: [0.74, 0.17, 45] },
  { e: 10, rise: [0.84, 0.16, 80], set: [0.82, 0.16, 72] },
  { e: 30, rise: [0.87, 0.16, 88], set: [0.87, 0.16, 88] },
];

export function orbColor(sun: Sun): string {
  return interpolate(ORB, sun).css;
}

export function skyColor(sun: Sun, dark: boolean): SkyColor {
  return interpolate(dark ? DARK : LIGHT, sun);
}

function interpolate(stops: Stop[], sun: Sun): SkyColor {
  const e = Math.max(stops[0].e, Math.min(stops[stops.length - 1].e, sun.elev));
  let i = 0;
  while (i < stops.length - 2 && e > stops[i + 1].e) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const k = (e - a.e) / (b.e - a.e);
  const ca = sun.rising ? a.rise : a.set;
  const cb = sun.rising ? b.rise : b.set;
  const l = lerp(ca[0], cb[0], k);
  const c = lerp(ca[1], cb[1], k);
  const h = lerpHue(ca[2], cb[2], k);
  return { css: `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`, l };
}

/** Text on a sky colour: light lettering at night, dark lettering by day. */
export function isDarkSky(l: number, dark: boolean): boolean {
  return l < (dark ? 0.6 : 0.62);
}
