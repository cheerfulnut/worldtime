// Builds the hour-cells of one row: 24, or 23 or 25 on a day home's clocks change. Column i is the
// same instant in every row (home midnight + i hours), so a vertical slice is one moment worldwide.

import { HOUR, MINUTE, MONTHS, WEEKDAYS, formatHour, offsetMinutes, sameYMD, zonedParts } from './time';
import { sunAt } from './sun';
import { gradient, skyColor, type PaletteId } from './sky';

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
  /** Lettering colour with the best contrast on this cell. */
  ink: string;
  /** True for dark cells (white lettering). */
  dark: boolean;
}

export interface RibbonOptions {
  hour12: boolean;
  dark: boolean;
  lat: number | null;
  lon: number | null;
  palette?: PaletteId;
}

/** Real coordinates when known; otherwise a point on the equator matching the zone's offset. */
export function placeCoords(tz: string, lat: number | null, lon: number | null, t: number): [number, number] {
  if (lat != null && lon != null) return [lat, lon];
  return [0, offsetMinutes(tz, t) / 4];
}

export function buildRibbon(tz: string, t0: number, o: RibbonOptions, hours = 24): Cell[] {
  const [lat, lon] = placeCoords(tz, o.lat, o.lon, t0);
  const color = (t: number) => skyColor(sunAt(t, lat, lon), o.dark, o.palette);
  const cells: Cell[] = [];
  let prev = zonedParts(tz, t0 - HOUR);
  let cStart = color(t0);
  for (let i = 0; i < hours; i++) {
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
      segEnd: i === hours - 1 || !sameYMD(p, next),
      month: MONTHS[p.m - 1].toUpperCase(),
      day: p.d,
      weekday: WEEKDAYS[p.wd].toUpperCase(),
      bg: gradient([cStart.css, cMid.css, cEnd.css]),
      ink: cMid.ink,
      dark: cMid.inkLight,
    });
    prev = p;
    cStart = cEnd;
  }
  return cells;
}
