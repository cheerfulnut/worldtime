// Builds the 24 hour-cells of one row. Column i is the same instant in every row
// (home midnight + i hours), so a vertical slice through the board is one moment worldwide.

import { HOUR, MINUTE, MONTHS, WEEKDAYS, formatHour, offsetMinutes, sameYMD, zonedParts } from './time';
import { sunAt } from './sun';
import { isDarkSky, skyColor } from './sky';

export interface Cell {
  t: number;
  label: string;
  sub: string;
  /** First hour of a new local day: shows the date instead of the hour. */
  marker: boolean;
  segStart: boolean;
  segEnd: boolean;
  month: string;
  day: number;
  weekday: string;
  bg: string;
  dark: boolean;
}

export interface RibbonOptions {
  hour12: boolean;
  dark: boolean;
  lat: number | null;
  lon: number | null;
}

/** Real coordinates when known; otherwise a point on the equator matching the zone's offset. */
export function placeCoords(tz: string, lat: number | null, lon: number | null, t: number): [number, number] {
  if (lat != null && lon != null) return [lat, lon];
  return [0, offsetMinutes(tz, t) / 4];
}

export function buildRibbon(tz: string, t0: number, o: RibbonOptions): Cell[] {
  const [lat, lon] = placeCoords(tz, o.lat, o.lon, t0);
  const color = (t: number) => skyColor(sunAt(t, lat, lon), o.dark);
  const cells: Cell[] = [];
  let prev = zonedParts(tz, t0 - HOUR);
  let cStart = color(t0);
  for (let i = 0; i < 24; i++) {
    const t = t0 + i * HOUR;
    const p = zonedParts(tz, t);
    const next = zonedParts(tz, t + HOUR);
    const newDay = i > 0 && !sameYMD(p, prev);
    const cMid = color(t + 30 * MINUTE);
    const cEnd = color(t + HOUR);
    const mm = p.min ? String(p.min).padStart(2, '0') : '';
    const period = o.hour12 && (p.h === 12 || i === 0) ? (p.h < 12 ? 'am' : 'pm') : '';
    cells.push({
      t,
      label: formatHour(p.h, o.hour12),
      sub: [mm, period].filter(Boolean).join(' '),
      marker: newDay || (i === 0 && p.h === 0),
      segStart: i === 0 || newDay,
      segEnd: i === 23 || !sameYMD(p, next),
      month: MONTHS[p.m - 1].toUpperCase(),
      day: p.d,
      weekday: WEEKDAYS[p.wd].toUpperCase(),
      bg: `linear-gradient(to right in oklch, ${cStart.css}, ${cMid.css}, ${cEnd.css})`,
      dark: isDarkSky(cMid.l, o.dark),
    });
    prev = p;
    cStart = cEnd;
  }
  return cells;
}
