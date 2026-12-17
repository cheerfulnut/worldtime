// Time-zone math built on the IANA database that ships inside the browser engine (Intl).
// Everything is offline and follows daylight-saving rules automatically.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface YMD {
  y: number;
  m: number; // 1-12
  d: number;
}

export interface ZonedParts extends YMD {
  h: number; // 0-23
  min: number;
  wd: number; // 0 = Sunday
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
    });
    formatters.set(tz, f);
  }
  return f;
}

const partsCache = new Map<string, ZonedParts>();

/** Local calendar/clock fields of instant `t` (ms) in zone `tz`, at minute precision. */
export function zonedParts(tz: string, t: number): ZonedParts {
  const minute = Math.floor(t / MINUTE);
  const key = `${tz}|${minute}`;
  const hit = partsCache.get(key);
  if (hit) return hit;
  const p: Record<string, string> = {};
  for (const part of partsFormatter(tz).formatToParts(minute * MINUTE)) p[part.type] = part.value;
  const r: ZonedParts = {
    y: +p.year,
    m: +p.month,
    d: +p.day,
    h: +p.hour % 24,
    min: +p.minute,
    wd: WEEKDAYS.indexOf(p.weekday),
  };
  if (partsCache.size > 20_000) partsCache.clear();
  partsCache.set(key, r);
  return r;
}

export function isValidZone(tz: string): boolean {
  try {
    partsFormatter(tz);
    return true;
  } catch {
    return false;
  }
}

/** UTC offset of `tz` at instant `t`, in minutes (e.g. +540 for Tokyo, -300 for New York in winter). */
export function offsetMinutes(tz: string, t: number): number {
  const p = zonedParts(tz, t);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  return Math.round((asUtc - Math.floor(t / MINUTE) * MINUTE) / MINUTE);
}

/** The instant local midnight starts `date` in `tz` (or the first valid moment, if midnight is skipped by DST). */
export function zonedMidnight(tz: string, date: YMD): number {
  const base = Date.UTC(date.y, date.m - 1, date.d);
  let t = base - offsetMinutes(tz, base) * MINUTE;
  t = base - offsetMinutes(tz, t) * MINUTE;
  // Where the clocks jump forward at midnight (Santiago, Havana), the guess above lands an hour
  // early, in the evening before. The day then starts at the jump, which is midnight by the old offset.
  if (compareYMD(zonedParts(tz, t), date) < 0) t = base - offsetMinutes(tz, t) * MINUTE;
  return t;
}

/** The instant the clocks in `tz` read `minutes` past midnight on `date` (as the clock reads, not as time elapses). */
export function zonedTimeOn(tz: string, date: YMD, minutes: number): number {
  const start = zonedMidnight(tz, date);
  const t = start + minutes * MINUTE;
  // Correct for a daylight-saving change earlier that day.
  return t - (offsetMinutes(tz, t) - offsetMinutes(tz, start)) * MINUTE;
}

// --- Clock changes (daylight saving starting or ending, or a zone changing its offset) ------------

export interface ClockChange {
  /** The first instant on the new offset (ms). */
  at: number;
  /** UTC offsets before and after, in minutes. */
  before: number;
  after: number;
}

/** No zone changes its clocks twice within this long, so checking at this step finds every change. */
const CHANGE_STEP = 6 * HOUR;

/** The clock changes in `tz` from `from` up to `to` (ms), to the minute. */
export function clockChanges(tz: string, from: number, to: number): ClockChange[] {
  const out: ClockChange[] = [];
  let a = Math.floor(from / MINUTE);
  const end = Math.ceil(to / MINUTE);
  let offA = offsetMinutes(tz, a * MINUTE);
  while (a < end) {
    const b = Math.min(a + CHANGE_STEP / MINUTE, end);
    const offB = offsetMinutes(tz, b * MINUTE);
    if (offB !== offA) {
      // Narrow it down to the minute: `lo` is still on the old offset, `hi` already on the new one.
      let lo = a;
      let hi = b;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (offsetMinutes(tz, mid * MINUTE) === offA) lo = mid;
        else hi = mid;
      }
      out.push({ at: hi * MINUTE, before: offA, after: offsetMinutes(tz, hi * MINUTE) });
    }
    a = b;
    offA = offB;
  }
  return out;
}

const nearbyCache = new Map<string, ClockChange | null>();

/**
 * A clock change in `tz` worth pointing out on the local day of instant `t`: one later that day or
 * in the six days after (so its weekday alone says which day), or one earlier that same day.
 */
export function clockChangeNear(tz: string, t: number): ClockChange | null {
  const day = ymdOf(tz, t);
  const key = `${tz}|${day.y}-${day.m}-${day.d}`;
  const hit = nearbyCache.get(key);
  if (hit !== undefined) return hit;
  const found = clockChanges(tz, zonedMidnight(tz, day), zonedMidnight(tz, addDays(day, 7)))[0] ?? null;
  if (nearbyCache.size > 2_000) nearbyCache.clear();
  nearbyCache.set(key, found);
  return found;
}

export function ymdOf(tz: string, t: number): YMD {
  const p = zonedParts(tz, t);
  return { y: p.y, m: p.m, d: p.d };
}

export function addDays(date: YMD, n: number): YMD {
  const dt = new Date(Date.UTC(date.y, date.m - 1, date.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export function sameYMD(a: YMD, b: YMD): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

export function compareYMD(a: YMD, b: YMD): number {
  return Math.sign(Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d));
}

export function weekdayOf(date: YMD): number {
  return new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay();
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "+9", "−5", "+5:30", "±0" */
export function formatOffset(min: number): string {
  if (min === 0) return '±0';
  const sign = min > 0 ? '+' : '−';
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return m ? `${sign}${h}:${pad(m)}` : `${sign}${h}`;
}

/** UTC offset as "UTC+9", "UTC−3:30", "UTC" */
export function formatUtcOffset(min: number): string {
  return min === 0 ? 'UTC' : `UTC${formatOffset(min)}`;
}

export function formatTime(p: { h: number; min: number }, hour12: boolean): { main: string; period: string } {
  if (!hour12) return { main: `${pad(p.h)}:${pad(p.min)}`, period: '' };
  return { main: `${p.h % 12 || 12}:${pad(p.min)}`, period: p.h < 12 ? 'am' : 'pm' };
}

export function formatHour(h: number, hour12: boolean): string {
  return hour12 ? String(h % 12 || 12) : String(h);
}

/** "Sun, Dec 13" */
export function formatDate(p: YMD & { wd?: number }): string {
  const wd = p.wd ?? weekdayOf(p);
  return `${WEEKDAYS[wd]}, ${MONTHS[p.m - 1]} ${p.d}`;
}

/** "Today", "Tomorrow", "Yesterday", or else the weekday ("Thursday"): how `date` reads on `today`. */
export function dayName(date: YMD, today: YMD): string {
  const diff = Math.round((Date.UTC(date.y, date.m - 1, date.d) - Date.UTC(today.y, today.m - 1, today.d)) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return LONG_WEEKDAYS[weekdayOf(date)];
}

/** "in 5h 30m", "2h ago", "in 1d 3h", "now" */
export function formatRelative(diffMs: number): string {
  const total = Math.round(Math.abs(diffMs) / MINUTE);
  if (total === 0) return 'now';
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m && !d) parts.push(`${m}m`);
  const s = parts.join(' ');
  return diffMs > 0 ? `in ${s}` : `${s} ago`;
}

/** "2h 30m", "45m", "3h" */
export function formatDuration(ms: number): string {
  const total = Math.round(Math.abs(ms) / MINUTE);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return [h ? `${h}h` : '', m || !h ? `${m}m` : ''].filter(Boolean).join(' ');
}

export interface SpanText {
  /** "9:00 – 11:30 am", "11:30 am – 1:00 pm", "09:00 – 11:30" */
  time: string;
  /** Start and end times separately, for styled display. */
  from: { main: string; period: string };
  to: { main: string; period: string };
  /** "Sun, Dec 13", or "Sat 12 – Sun 13" when the span crosses midnight there. */
  date: string;
  crossesMidnight: boolean;
}

/** How the span [a, b) reads in one time zone. */
export function formatSpan(tz: string, a: number, b: number, hour12: boolean): SpanText {
  const pa = zonedParts(tz, a);
  const pb = zonedParts(tz, b);
  const from = formatTime(pa, hour12);
  const to = formatTime(pb, hour12);
  // "9:00 – 11:30 am", but a whole day keeps both: "12:00 am – 12:00 am".
  if (from.period === to.period && from.main !== to.main) from.period = '';
  // A span that ends exactly at midnight still belongs to the day it started on.
  const crossesMidnight = !sameYMD(pa, zonedParts(tz, b - 1));
  const join = (t: { main: string; period: string }) => (t.period ? `${t.main} ${t.period}` : t.main);
  return {
    time: `${join(from)} – ${join(to)}`,
    from,
    to,
    date: crossesMidnight ? `${WEEKDAYS[pa.wd]} ${pa.d} – ${WEEKDAYS[pb.wd]} ${pb.d}` : formatDate(pa),
    crossesMidnight,
  };
}

// --- Zone abbreviations ------------------------------------------------------------------------

// Intl only knows abbreviations for some zones, and which ones depends on the locale.
// Try a few English locales, then fall back to a small table, then to "UTC+X".
const ABBR_LOCALES = ['en-US', 'en-GB', 'en-AU', 'en-IN', 'en-NZ'];
const ABBR_TABLE: Record<string, [std: string, dst?: string]> = {
  'Asia/Tokyo': ['JST'],
  'Asia/Seoul': ['KST'],
  'Asia/Singapore': ['SGT'],
  'Asia/Kuala_Lumpur': ['MYT'],
  'Asia/Hong_Kong': ['HKT'],
  'Asia/Macau': ['CST'],
  'Asia/Shanghai': ['CST'],
  'Asia/Taipei': ['CST'],
  'Asia/Manila': ['PHT'],
  'Asia/Bangkok': ['ICT'],
  'Asia/Ho_Chi_Minh': ['ICT'],
  'Asia/Jakarta': ['WIB'],
  'Asia/Dubai': ['GST'],
  'Asia/Kathmandu': ['NPT'],
  'Asia/Karachi': ['PKT'],
  'Asia/Jerusalem': ['IST', 'IDT'],
  'America/Sao_Paulo': ['BRT'],
  'America/Argentina/Buenos_Aires': ['ART'],
  'America/Bogota': ['COT'],
  'America/Lima': ['PET'],
  'America/Mexico_City': ['CST'],
  'Europe/Moscow': ['MSK'],
  'Europe/Istanbul': ['TRT'],
  'Africa/Johannesburg': ['SAST'],
  'Africa/Nairobi': ['EAT'],
  'Africa/Lagos': ['WAT'],
  'Africa/Cairo': ['EET', 'EEST'],
};
const abbrCache = new Map<string, string>();
const looksNumeric = /^(GMT|UTC)[+\-−]/;

export function zoneAbbr(tz: string, t: number): string {
  const off = offsetMinutes(tz, t);
  const key = `${tz}|${off}`;
  const hit = abbrCache.get(key);
  if (hit) return hit;
  let found = '';
  for (const loc of ABBR_LOCALES) {
    try {
      const name = new Intl.DateTimeFormat(loc, { timeZone: tz, timeZoneName: 'short' })
        .formatToParts(t)
        .find((p) => p.type === 'timeZoneName')?.value;
      if (name && !looksNumeric.test(name)) {
        found = name;
        break;
      }
    } catch {
      /* unsupported locale */
    }
  }
  if (!found) {
    const row = ABBR_TABLE[tz];
    if (row) {
      const jan = offsetMinutes(tz, Date.UTC(new Date(t).getUTCFullYear(), 0, 1));
      const jul = offsetMinutes(tz, Date.UTC(new Date(t).getUTCFullYear(), 6, 1));
      const isDst = off !== Math.min(jan, jul) && jan !== jul;
      found = (isDst && row[1]) || row[0];
    }
  }
  if (!found) found = formatUtcOffset(off);
  abbrCache.set(key, found);
  return found;
}

/** "America/New_York" -> "New York" */
export function zoneCityName(tz: string): string {
  const last = tz.split('/').pop() ?? tz;
  return last.replace(/_/g, ' ');
}
