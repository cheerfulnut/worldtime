// Public holidays, worked out offline by the date-holidays library
// (https://github.com/commenthol/date-holidays: code ISC, holiday data CC BY-SA 4.0).
// Only public holidays count, the days offices and schools close, not observances.
// This file is loaded on first use (holidays.svelte.ts), as the holiday data is large.

import Holidays from 'date-holidays';
import { normalize } from './catalog';
import { MINUTE, zonedParts, zonedTimeOn, type YMD } from './time';

// --- Time zones ------------------------------------------------------------------------------------

/** "+09:00" → 540; null for a zone name. */
function fixedOffset(tz: string): number | null {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(tz);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null;
}

/**
 * How date-holidays turns local times into instants and back. Its browser build expects the Temporal
 * API, which not every WebView has; this uses Intl, like the rest of WorldTime. Some rules give a
 * fixed offset instead of a zone ("the March equinox at +09:00" for Japan).
 */
export const intlTimezoneAdapter = {
  /** "2027-03-21 00:00" (or with seconds) as the clocks read in `timezone`, as an instant. */
  toTimezone(dateStr: string, timezone: string): Date {
    const m = /^(-?\d+)-(\d+)-(\d+)(?:[ T](\d+):(\d+)(?::(\d+))?)?/.exec(dateStr);
    if (!m) return new Date(NaN);
    const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0));
    const off = fixedOffset(timezone);
    if (off != null) return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - off * MINUTE);
    return new Date(zonedTimeOn(timezone, { y, m: mo, d }, h * 60 + mi) + s * 1000);
  },
  /** What the clocks read in `timezone` at instant `date`. */
  fromTimezone(date: Date, timezone: string) {
    const t = date.getTime();
    const off = fixedOffset(timezone);
    if (off != null) {
      const u = new Date(t + off * MINUTE);
      return {
        year: u.getUTCFullYear(),
        month: u.getUTCMonth() + 1,
        day: u.getUTCDate(),
        hour: u.getUTCHours(),
        minute: u.getUTCMinutes(),
        second: u.getUTCSeconds(),
      };
    }
    const p = zonedParts(timezone, t);
    return { year: p.y, month: p.m, day: p.d, hour: p.h, minute: p.min, second: date.getUTCSeconds() };
  },
};

const OPTIONS = { languages: ['en'], timezoneAdapter: intlTimezoneAdapter };

// --- Which holidays apply --------------------------------------------------------------------------

/** A holiday calendar: a country (ISO code, "US") and, where the data has its own for it, a state ("LA"). */
export interface HolidayArea {
  country: string;
  state?: string;
}

let lookup: Holidays | null = null;

/**
 * The holiday calendar for a place in country `cc`, in the region (state, province...) called
 * `region`, or with the postal code `regionAbbr` (US states). Null where there's no data for the country.
 */
export function holidayArea(cc: string, region: string, regionAbbr = ''): HolidayArea | null {
  lookup ??= new Holidays(OPTIONS);
  const country = cc.toUpperCase();
  if (!lookup.getCountries('en')[country]) return null;
  const states = lookup.getStates(country, 'en') ?? {};
  const want = normalize(region);
  const state =
    (regionAbbr && regionAbbr.toUpperCase() in states ? regionAbbr.toUpperCase() : undefined) ??
    Object.keys(states).find((code) => want && normalize(states[code]) === want);
  return state ? { country, state } : { country };
}

// --- Holidays on a day -----------------------------------------------------------------------------

/** Per calendar and year: holiday names by date ("2027-03-29"). */
const years = new Map<string, Map<string, string[]>>();

const pad = (n: number) => String(n).padStart(2, '0');

/** The names of the public holidays on `date` (as the calendar there reads), if any. */
export function holidaysOn(area: HolidayArea, date: YMD): string[] {
  const key = `${area.country}|${area.state ?? ''}|${date.y}`;
  let days = years.get(key);
  if (!days) {
    days = new Map();
    try {
      const hd = area.state ? new Holidays(area.country, area.state, OPTIONS) : new Holidays(area.country, OPTIONS);
      for (const h of hd.getHolidays(date.y)) {
        if (h.type !== 'public') continue;
        const day = h.date.slice(0, 10);
        const names = days.get(day) ?? [];
        if (!names.includes(h.name)) names.push(h.name);
        days.set(day, names);
      }
    } catch (e) {
      console.warn('Holidays unavailable for', area, e);
    }
    years.set(key, days);
  }
  return days.get(`${date.y}-${pad(date.m)}-${pad(date.d)}`) ?? [];
}
