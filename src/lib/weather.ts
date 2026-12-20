// Weather for each place, from Open-Meteo (https://open-meteo.com, data CC BY 4.0): conditions now
// plus an hourly forecast, so scrubbing the timeline shows the weather expected at that time.
// Everything here is plain data and maths; fetching and caching live in weather.svelte.ts.

import { HOUR, MINUTE } from './time';

type Scale = 'f' | 'c';
/** How temperatures are shown: in °F, in °C, or in both with the main one first. */
export type TempUnit = Scale | 'fc' | 'cf';

export function isTempUnit(v: unknown): v is TempUnit {
  return v === 'f' || v === 'c' || v === 'fc' || v === 'cf';
}

/** The units to show: the main one, and the other where both are wanted. */
const scalesOf = (unit: TempUnit) => [...unit] as [Scale, Scale?];
/** Whether temperatures take up two lines. */
export const showsBothUnits = (unit: TempUnit) => unit.length > 1;

export const ATTRIBUTION = 'Weather data by Open-Meteo.com';
export const ATTRIBUTION_URL = 'https://open-meteo.com/';

/** Countries that use Fahrenheit day to day. */
const FAHRENHEIT_REGIONS = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH']);

/** °F for US-style locales, °C everywhere else. */
export function defaultTempUnit(locale: string): Scale {
  let region: string | undefined;
  try {
    region = new Intl.Locale(locale).maximize().region;
  } catch {
    region = locale.split(/[-_]/)[1];
  }
  return region && FAHRENHEIT_REGIONS.has(region.toUpperCase()) ? 'f' : 'c';
}

const inScale = (celsius: number, scale: Scale) => Math.round(scale === 'f' ? (celsius * 9) / 5 + 32 : celsius);

export function formatTemp(celsius: number, scale: Scale): string {
  const v = inScale(celsius, scale);
  // A true minus sign reads better than a hyphen, above all in a range ("−5–−1°"). (`|| 0` turns -0 into 0.)
  return `${v < 0 ? `−${-v}` : v || 0}°`;
}

// --- Conditions ------------------------------------------------------------------------------------

/** Picks the icon. "clear" uses the part-of-day icon (sun, moon, sunrise, sunset). */
export type WeatherIcon =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'showers'
  | 'freezing'
  | 'snow'
  | 'thunder';

interface CodeInfo {
  label: string;
  icon: WeatherIcon;
  /** Rain, snow or storms: worth pointing out. */
  wet: boolean;
  /** How much it matters, for picking what to show across a stretch of time (higher wins). */
  rank: number;
}

// WMO weather interpretation codes, as used by Open-Meteo. The codes themselves aren't in order of
// severity (80, showers, is above 65, heavy rain), hence the separate rank: heavier beats lighter,
// then ice and snow beat rain.
const CODES: Record<number, CodeInfo> = {
  0: { label: 'Clear', icon: 'clear', wet: false, rank: 0 },
  1: { label: 'Mostly clear', icon: 'clear', wet: false, rank: 1 },
  2: { label: 'Partly cloudy', icon: 'partly', wet: false, rank: 2 },
  3: { label: 'Cloudy', icon: 'cloudy', wet: false, rank: 3 },
  45: { label: 'Fog', icon: 'fog', wet: false, rank: 4 },
  48: { label: 'Icy fog', icon: 'fog', wet: false, rank: 5 },
  51: { label: 'Light drizzle', icon: 'drizzle', wet: true, rank: 10 },
  53: { label: 'Drizzle', icon: 'drizzle', wet: true, rank: 11 },
  55: { label: 'Heavy drizzle', icon: 'drizzle', wet: true, rank: 12 },
  61: { label: 'Light rain', icon: 'rain', wet: true, rank: 20 },
  80: { label: 'Showers', icon: 'showers', wet: true, rank: 21 },
  71: { label: 'Light snow', icon: 'snow', wet: true, rank: 22 },
  85: { label: 'Snow showers', icon: 'snow', wet: true, rank: 23 },
  77: { label: 'Snow', icon: 'snow', wet: true, rank: 24 },
  63: { label: 'Rain', icon: 'rain', wet: true, rank: 30 },
  81: { label: 'Showers', icon: 'showers', wet: true, rank: 31 },
  73: { label: 'Snow', icon: 'snow', wet: true, rank: 32 },
  65: { label: 'Heavy rain', icon: 'rain', wet: true, rank: 40 },
  82: { label: 'Heavy showers', icon: 'showers', wet: true, rank: 41 },
  75: { label: 'Heavy snow', icon: 'snow', wet: true, rank: 42 },
  86: { label: 'Heavy snow showers', icon: 'snow', wet: true, rank: 43 },
  // Ice on the roads matters even when light.
  56: { label: 'Freezing drizzle', icon: 'freezing', wet: true, rank: 44 },
  57: { label: 'Freezing drizzle', icon: 'freezing', wet: true, rank: 45 },
  66: { label: 'Freezing rain', icon: 'freezing', wet: true, rank: 46 },
  67: { label: 'Freezing rain', icon: 'freezing', wet: true, rank: 47 },
  95: { label: 'Thunderstorms', icon: 'thunder', wet: true, rank: 50 },
  96: { label: 'Thunderstorms with hail', icon: 'thunder', wet: true, rank: 51 },
  99: { label: 'Thunderstorms with hail', icon: 'thunder', wet: true, rank: 52 },
};

export function describeCode(code: number): CodeInfo {
  if (CODES[code]) return CODES[code];
  // An unknown code: fall back to the nearest known one below it.
  const known = Object.keys(CODES)
    .map(Number)
    .filter((c) => c <= code);
  return CODES[known.length ? Math.max(...known) : 0];
}

// --- Forecast data ---------------------------------------------------------------------------------

export interface Forecast {
  /** When it was fetched (ms). */
  at: number;
  /** Conditions now (the source refreshes these every 15 minutes). `feels` is °C, as `temp`. */
  now: { t: number; temp: number; code: number; feels?: number } | null;
  /** Start of each hour (ms), hour by hour, from two days ago to about a week ahead. */
  times: number[];
  /** °C */
  temp: number[];
  code: number[];
  /** Chance of rain or snow (%), where the source gives one. */
  pop: (number | null)[];
  /** Feels-like temperature (°C), allowing for wind and humidity. Missing from data kept by older versions. */
  feels?: (number | null)[];
}

export interface Conditions {
  /** °C */
  temp: number;
  code: number;
  pop: number | null;
  /** Feels-like temperature (°C), where known. */
  feels: number | null;
  /** From the hourly forecast (or recent history), not the latest report. */
  forecast: boolean;
}

/** The lowest and highest temperature over a day (°C). */
export interface DayRange {
  lo: number;
  hi: number;
}

export interface SpanConditions {
  /** The most notable weather across the stretch. */
  code: number;
  lo: number;
  hi: number;
  pop: number | null;
}

/** Forecasts this old aren't shown at all. */
export const STALE_AFTER = 24 * HOUR;
/** "Now" uses the latest report while it is this fresh... */
const NOW_FRESH = 90 * MINUTE;
/** ...and the instant on show is this close to the present. */
const NOW_WINDOW = 20 * MINUTE;

/** Index of the hour nearest `t`, or -1 when no hour in the forecast is within half an hour of it. */
function hourIndex(f: Forecast, t: number): number {
  const { times } = f;
  const n = times.length;
  if (!n || t < times[0] - HOUR / 2 || t > times[n - 1] + HOUR / 2) return -1;
  // Hours are contiguous in practice, so try the obvious one first.
  const guess = Math.round((t - times[0]) / HOUR);
  if (guess < n && Math.abs(times[guess] - t) <= HOUR / 2) return guess;
  // An hour is missing somewhere: find the first hour at or after `t`, then take the nearer neighbour.
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  const best = lo > 0 && t - times[lo - 1] <= Math.abs(times[lo] - t) ? lo - 1 : lo;
  return Math.abs(times[best] - t) <= HOUR / 2 ? best : -1;
}

/** The weather at instant `t`, as known at `now`. Null if there's no usable data for then. */
export function conditionsAt(f: Forecast | null | undefined, t: number, now: number): Conditions | null {
  if (!f || now - f.at > STALE_AFTER) return null;
  const i = hourIndex(f, t);
  const pop = i >= 0 ? f.pop[i] ?? null : null;
  if (f.now && Math.abs(t - now) <= NOW_WINDOW && now - f.now.t <= NOW_FRESH) {
    return { temp: f.now.temp, code: f.now.code, pop, feels: f.now.feels ?? null, forecast: false };
  }
  if (i < 0) return null;
  return { temp: f.temp[i], code: f.code[i], pop, feels: f.feels?.[i] ?? null, forecast: true };
}

/**
 * The lowest and highest temperature from `a` to `b` (the instants a local day starts and ends).
 * Null unless the forecast covers most of that day: a day cut short at either end of the forecast
 * would give a misleading range.
 */
export function rangeOver(f: Forecast | null | undefined, a: number, b: number, now: number): DayRange | null {
  if (!f || now - f.at > STALE_AFTER || b <= a) return null;
  let lo = Infinity;
  let hi = -Infinity;
  let hours = 0;
  for (let i = 0; i < f.times.length; i++) {
    const t = f.times[i];
    if (t < a || t >= b) continue;
    lo = Math.min(lo, f.temp[i]);
    hi = Math.max(hi, f.temp[i]);
    hours++;
  }
  return hours >= ((b - a) / HOUR) * 0.75 ? { lo, hi } : null;
}

/** The weather across [a, b): its most notable conditions, lowest and highest temperature. */
export function conditionsOver(f: Forecast | null | undefined, a: number, b: number, now: number): SpanConditions | null {
  if (!f || now - f.at > STALE_AFTER || b <= a) return null;
  let out: SpanConditions | null = null;
  for (let i = 0; i < f.times.length; i++) {
    // Each hourly value stands for the hour around it.
    const t = f.times[i];
    if (t + HOUR / 2 <= a || t - HOUR / 2 >= b) continue;
    const pop = f.pop[i];
    if (!out) {
      out = { code: f.code[i], lo: f.temp[i], hi: f.temp[i], pop: pop ?? null };
      continue;
    }
    if (describeCode(f.code[i]).rank > describeCode(out.code).rank) out.code = f.code[i];
    out.lo = Math.min(out.lo, f.temp[i]);
    out.hi = Math.max(out.hi, f.temp[i]);
    if (pop != null) out.pop = Math.max(out.pop ?? 0, pop);
  }
  return out;
}

// --- Wording ---------------------------------------------------------------------------------------

/** Weather ready to show: an icon, a short temperature and a sentence for tooltips and screen readers. */
export interface ShownWeather {
  icon: WeatherIcon;
  /** "72°", or "64–71°" across a stretch of time. With both units, the first: "72°F". */
  temp: string;
  /** With both units, the second: "22°C". Otherwise null. */
  alt: string | null;
  /** "Light rain, 72°F · 40% chance of rain" */
  label: string;
  /** Rain, snow or storms. */
  wet: boolean;
  /** Chance of rain or snow worth mentioning (%), else null. */
  pop: number | null;
}

/** Below this, a chance of rain isn't mentioned. */
const POP_WORTH_SAYING = 20;

function popText(pop: number | null): string {
  return pop != null && pop >= POP_WORTH_SAYING ? ` · ${Math.round(pop)}% chance of rain or snow` : '';
}

/** A feels-like temperature is mentioned when it is at least this far from the real one (°F or °C, as shown). */
const FEELS_WORTH_SAYING: Record<Scale, number> = { f: 3, c: 2 };

/** For display: `temp`, and `alt` when both units are shown (each then says which it is). */
function shownTemps(unit: TempUnit, text: (scale: Scale) => string): Pick<ShownWeather, 'temp' | 'alt'> {
  const [main, other] = scalesOf(unit);
  const named = (s: Scale) => text(s) + s.toUpperCase();
  return other ? { temp: named(main), alt: named(other) } : { temp: text(main), alt: null };
}

/** For a sentence: "72°F", or "72°F (22°C)". */
function sayTemps(unit: TempUnit, text: (scale: Scale) => string): string {
  const [main, other] = scalesOf(unit).map((s) => s && text(s) + s.toUpperCase());
  return other ? `${main} (${other})` : main!;
}

/** The same where one unit needs no letter: "72°", or "72°F (22°C)". */
function sayTemp(unit: TempUnit, celsius: number): string {
  const text = (s: Scale) => formatTemp(celsius, s);
  return showsBothUnits(unit) ? sayTemps(unit, text) : text(scalesOf(unit)[0]);
}

/** ", feels like 91°" when it feels noticeably warmer or colder than it is, else "". */
function feelsText(temp: number, feels: number | null, unit: TempUnit): string {
  const [scale] = scalesOf(unit);
  if (feels == null || Math.abs(inScale(feels, scale) - inScale(temp, scale)) < FEELS_WORTH_SAYING[scale]) return '';
  return `, feels like ${sayTemp(unit, feels)}`;
}

export function showConditions(c: Conditions, unit: TempUnit): ShownWeather {
  const info = describeCode(c.code);
  const temp = (s: Scale) => formatTemp(c.temp, s);
  const pop = c.pop != null && c.pop >= POP_WORTH_SAYING ? Math.round(c.pop) : null;
  return {
    icon: info.icon,
    ...shownTemps(unit, temp),
    label: `${c.forecast ? 'Forecast: ' : ''}${info.label}, ${sayTemps(unit, temp)}${feelsText(c.temp, c.feels, unit)}${popText(c.pop)}`,
    wet: info.wet,
    pop,
  };
}

export function showSpan(c: SpanConditions, unit: TempUnit): ShownWeather {
  const info = describeCode(c.code);
  const range = (between: (lo: string, hi: string) => string) => (s: Scale) => {
    const [lo, hi] = [formatTemp(c.lo, s), formatTemp(c.hi, s)];
    return lo === hi ? hi : between(lo, hi);
  };
  const pop = c.pop != null && c.pop >= POP_WORTH_SAYING ? Math.round(c.pop) : null;
  return {
    icon: info.icon,
    ...shownTemps(unit, range((lo, hi) => `${lo.slice(0, -1)}–${hi}`)),
    label: `${info.label}${info.wet ? ' at times' : ''}, ${sayTemps(unit, range((lo, hi) => `${lo} to ${hi}`))}${popText(c.pop)}`,
    wet: info.wet,
    pop,
  };
}

/** "Today: high 77°, low 64°" */
export function rangeText(r: DayRange, unit: TempUnit): string {
  return `Today: high ${sayTemp(unit, r.hi)}, low ${sayTemp(unit, r.lo)}`;
}

// --- Talking to Open-Meteo -------------------------------------------------------------------------

export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

/** A coordinate to two decimal places (about a kilometre), never "-0.00". */
const coord = (v: number) => (Math.round(v * 100) / 100 || 0).toFixed(2);

/** Coordinates rounded to about a kilometre: the key a forecast is stored under. */
export function coordKey(lat: number, lon: number): string {
  return `${coord(lat)},${coord(lon)}`;
}

/** One request for several places. Each place counts as one call against the free limit. */
export function forecastUrl(coords: readonly (readonly [number, number])[]): string {
  const q = new URLSearchParams({
    latitude: coords.map(([lat]) => coord(lat)).join(','),
    longitude: coords.map(([, lon]) => coord(lon)).join(','),
    current: 'temperature_2m,apparent_temperature,weather_code',
    hourly: 'temperature_2m,apparent_temperature,weather_code,precipitation_probability',
    timeformat: 'unixtime',
    timezone: 'GMT',
    past_days: '2',
    forecast_days: '8',
  });
  return `${FORECAST_ENDPOINT}?${q}`;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseOne(x: unknown, at: number): Forecast | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, any>;
  const h = o.hourly;
  if (!h || !Array.isArray(h.time) || !Array.isArray(h.temperature_2m) || !Array.isArray(h.weather_code)) return null;
  const f: Forecast = { at, now: null, times: [], temp: [], code: [], pop: [], feels: [] };
  const pops: unknown[] = Array.isArray(h.precipitation_probability) ? h.precipitation_probability : [];
  const feels: unknown[] = Array.isArray(h.apparent_temperature) ? h.apparent_temperature : [];
  for (let i = 0; i < h.time.length; i++) {
    const t = h.time[i];
    const temp = h.temperature_2m[i];
    const code = h.weather_code[i];
    // Hours past the end of a model's range come back empty.
    if (!isNum(t) || !isNum(temp) || !isNum(code)) continue;
    f.times.push(t * 1000);
    f.temp.push(temp);
    f.code.push(code);
    const pop = pops[i];
    f.pop.push(isNum(pop) ? pop : null);
    const fl = feels[i];
    f.feels!.push(isNum(fl) ? fl : null);
  }
  const c = o.current;
  if (c && isNum(c.time) && isNum(c.temperature_2m) && isNum(c.weather_code)) {
    f.now = { t: c.time * 1000, temp: c.temperature_2m, code: c.weather_code };
    if (isNum(c.apparent_temperature)) f.now.feels = c.apparent_temperature;
  }
  return f.times.length || f.now ? f : null;
}

/** Reads a response: one forecast per place asked for, in the same order (null where unusable). */
export function parseForecasts(json: unknown, count: number, at: number): (Forecast | null)[] {
  if (json && typeof json === 'object' && (json as { error?: unknown }).error) {
    throw new Error(String((json as { reason?: unknown }).reason ?? 'Open-Meteo returned an error'));
  }
  const list = Array.isArray(json) ? json : [json];
  return Array.from({ length: count }, (_, i) => parseOne(list[i], at));
}

/** A stored forecast, checked (it comes back from localStorage). */
export function sanitizeForecast(x: unknown): Forecast | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (!isNum(o.at) || !Array.isArray(o.times) || !Array.isArray(o.temp) || !Array.isArray(o.code)) return null;
  const n = o.times.length;
  if (o.temp.length !== n || o.code.length !== n) return null;
  if (![o.times, o.temp, o.code].every((a) => (a as unknown[]).every(isNum))) return null;
  const optional = (a: unknown) => (Array.isArray(a) && a.length === n ? a.map((v) => (isNum(v) ? v : null)) : Array(n).fill(null));
  const nw = o.now as Record<string, unknown> | null;
  const now: Forecast['now'] = nw && isNum(nw.t) && isNum(nw.temp) && isNum(nw.code) ? { t: nw.t, temp: nw.temp, code: nw.code } : null;
  if (now && nw && isNum(nw.feels)) now.feels = nw.feels;
  return {
    at: o.at,
    now,
    times: o.times as number[],
    temp: o.temp as number[],
    code: o.code as number[],
    pop: optional(o.pop),
    feels: optional(o.feels),
  };
}

// --- Demo weather for previews --------------------------------------------------------------------

/** Made-up but plausible weather for any place, for browser previews and screenshots (?weather=demo). */
export function demoForecast(lat: number, lon: number, around: number): Forecast {
  const start = Math.floor(around / HOUR) * HOUR - 48 * HOUR;
  // Warmer towards the equator; a gentle daily swing peaking mid-afternoon, local solar time.
  const base = 29 - Math.abs(lat) * 0.42;
  const seed = Math.abs(Math.round(lat * 7 + lon * 13));
  const pattern = [0, 1, 2, 3, 61, 3, 2, 80, 2, 45, 63, 1, 95, 2, 71, 0];
  const f: Forecast = { at: around, now: null, times: [], temp: [], code: [], pop: [], feels: [] };
  for (let i = 0; i < 240; i++) {
    const t = start + i * HOUR;
    const solarHour = (((t / HOUR + lon / 15) % 24) + 24) % 24;
    const swing = Math.cos(((solarHour - 15) / 24) * 2 * Math.PI) * 5;
    let code = pattern[(seed + Math.floor(i / 5)) % pattern.length];
    // Snow only where it's cold enough.
    if (code === 71 && base > 6) code = 63;
    const temp = Math.round((base + swing) * 10) / 10;
    f.times.push(t);
    f.temp.push(temp);
    // Muggy heat feels hotter, and cold feels colder in the wind.
    f.feels!.push(Math.round((temp > 24 ? temp + (temp - 24) * 0.8 : temp < 10 ? temp - (10 - temp) * 0.4 : temp) * 10) / 10);
    f.code.push(code);
    f.pop.push(describeCode(code).wet ? 40 + ((seed + i) % 5) * 10 : (seed + i) % 3 === 0 ? 10 : 0);
  }
  return f;
}
