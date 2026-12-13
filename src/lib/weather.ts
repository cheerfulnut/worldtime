// Weather for each place, from Open-Meteo (https://open-meteo.com, data CC BY 4.0): conditions now
// plus an hourly forecast, so scrubbing the timeline shows the weather expected at that time.
// Everything here is plain data and maths; fetching and caching live in weather.svelte.ts.

import { HOUR, MINUTE } from './time';

export type TempUnit = 'f' | 'c';

export const ATTRIBUTION = 'Weather data by Open-Meteo.com';
export const ATTRIBUTION_URL = 'https://open-meteo.com/';

/** Countries that use Fahrenheit day to day. */
const FAHRENHEIT_REGIONS = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH']);

/** °F for US-style locales, °C everywhere else. */
export function defaultTempUnit(locale: string): TempUnit {
  let region: string | undefined;
  try {
    region = new Intl.Locale(locale).maximize().region;
  } catch {
    region = locale.split(/[-_]/)[1];
  }
  return region && FAHRENHEIT_REGIONS.has(region.toUpperCase()) ? 'f' : 'c';
}

export function formatTemp(celsius: number, unit: TempUnit): string {
  const v = unit === 'f' ? (celsius * 9) / 5 + 32 : celsius;
  // Math.round(-0.4) is -0, which prints as "0" but avoid it anyway.
  return `${Math.round(v) || 0}°`;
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
}

// WMO weather interpretation codes, as used by Open-Meteo.
const CODES: Record<number, CodeInfo> = {
  0: { label: 'Clear', icon: 'clear', wet: false },
  1: { label: 'Mostly clear', icon: 'clear', wet: false },
  2: { label: 'Partly cloudy', icon: 'partly', wet: false },
  3: { label: 'Cloudy', icon: 'cloudy', wet: false },
  45: { label: 'Fog', icon: 'fog', wet: false },
  48: { label: 'Icy fog', icon: 'fog', wet: false },
  51: { label: 'Light drizzle', icon: 'drizzle', wet: true },
  53: { label: 'Drizzle', icon: 'drizzle', wet: true },
  55: { label: 'Heavy drizzle', icon: 'drizzle', wet: true },
  56: { label: 'Freezing drizzle', icon: 'freezing', wet: true },
  57: { label: 'Freezing drizzle', icon: 'freezing', wet: true },
  61: { label: 'Light rain', icon: 'rain', wet: true },
  63: { label: 'Rain', icon: 'rain', wet: true },
  65: { label: 'Heavy rain', icon: 'rain', wet: true },
  66: { label: 'Freezing rain', icon: 'freezing', wet: true },
  67: { label: 'Freezing rain', icon: 'freezing', wet: true },
  71: { label: 'Light snow', icon: 'snow', wet: true },
  73: { label: 'Snow', icon: 'snow', wet: true },
  75: { label: 'Heavy snow', icon: 'snow', wet: true },
  77: { label: 'Snow', icon: 'snow', wet: true },
  80: { label: 'Showers', icon: 'showers', wet: true },
  81: { label: 'Showers', icon: 'showers', wet: true },
  82: { label: 'Heavy showers', icon: 'showers', wet: true },
  85: { label: 'Snow showers', icon: 'snow', wet: true },
  86: { label: 'Heavy snow showers', icon: 'snow', wet: true },
  95: { label: 'Thunderstorms', icon: 'thunder', wet: true },
  96: { label: 'Thunderstorms with hail', icon: 'thunder', wet: true },
  99: { label: 'Thunderstorms with hail', icon: 'thunder', wet: true },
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
  /** Conditions now (the source refreshes these every 15 minutes). */
  now: { t: number; temp: number; code: number } | null;
  /** Start of each hour (ms), hour by hour, from two days ago to about a week ahead. */
  times: number[];
  /** °C */
  temp: number[];
  code: number[];
  /** Chance of rain or snow (%), where the source gives one. */
  pop: (number | null)[];
}

export interface Conditions {
  /** °C */
  temp: number;
  code: number;
  pop: number | null;
  /** From the hourly forecast (or recent history), not the latest report. */
  forecast: boolean;
}

export interface SpanConditions {
  /** The most notable weather across the stretch (the highest WMO code). */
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

/** Index of the hour nearest `t`, or -1 when `t` is outside the forecast. */
function hourIndex(f: Forecast, t: number): number {
  if (!f.times.length) return -1;
  const i = Math.round((t - f.times[0]) / HOUR);
  if (i < 0 || i >= f.times.length) return -1;
  // Hours are contiguous in practice; check rather than trust it.
  if (Math.abs(f.times[i] - t) <= HOUR / 2) return i;
  let best = -1;
  for (let j = 0; j < f.times.length; j++) {
    if (Math.abs(f.times[j] - t) <= HOUR / 2 && (best < 0 || Math.abs(f.times[j] - t) < Math.abs(f.times[best] - t))) best = j;
  }
  return best;
}

/** The weather at instant `t`, as known at `now`. Null if there's no usable data for then. */
export function conditionsAt(f: Forecast | null | undefined, t: number, now: number): Conditions | null {
  if (!f || now - f.at > STALE_AFTER) return null;
  const i = hourIndex(f, t);
  const pop = i >= 0 ? f.pop[i] ?? null : null;
  if (f.now && Math.abs(t - now) <= NOW_WINDOW && now - f.now.t <= NOW_FRESH) {
    return { temp: f.now.temp, code: f.now.code, pop, forecast: false };
  }
  if (i < 0) return null;
  return { temp: f.temp[i], code: f.code[i], pop, forecast: true };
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
    out.code = Math.max(out.code, f.code[i]);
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
  /** "72°", or "64–71°" across a stretch of time */
  temp: string;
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

export function showConditions(c: Conditions, unit: TempUnit): ShownWeather {
  const info = describeCode(c.code);
  const temp = formatTemp(c.temp, unit);
  const pop = c.pop != null && c.pop >= POP_WORTH_SAYING ? Math.round(c.pop) : null;
  return {
    icon: info.icon,
    temp,
    label: `${c.forecast ? 'Forecast: ' : ''}${info.label}, ${temp}${unit.toUpperCase()}${popText(c.pop)}`,
    wet: info.wet,
    pop,
  };
}

export function showSpan(c: SpanConditions, unit: TempUnit): ShownWeather {
  const info = describeCode(c.code);
  const lo = formatTemp(c.lo, unit);
  const hi = formatTemp(c.hi, unit);
  const temp = lo === hi ? hi : `${lo.slice(0, -1)}–${hi}`;
  const pop = c.pop != null && c.pop >= POP_WORTH_SAYING ? Math.round(c.pop) : null;
  return {
    icon: info.icon,
    temp,
    label: `${info.label}${info.wet ? ' at times' : ''}, ${lo === hi ? hi : `${lo} to ${hi}`}${unit.toUpperCase()}${popText(c.pop)}`,
    wet: info.wet,
    pop,
  };
}

// --- Talking to Open-Meteo -------------------------------------------------------------------------

export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

/** Coordinates rounded to about a kilometre: the key a forecast is stored under. */
export function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

/** One request for several places. Each place counts as one call against the free limit. */
export function forecastUrl(coords: readonly (readonly [number, number])[]): string {
  const q = new URLSearchParams({
    latitude: coords.map(([lat]) => lat.toFixed(2)).join(','),
    longitude: coords.map(([, lon]) => lon.toFixed(2)).join(','),
    current: 'temperature_2m,weather_code',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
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
  const f: Forecast = { at, now: null, times: [], temp: [], code: [], pop: [] };
  const pops: unknown[] = Array.isArray(h.precipitation_probability) ? h.precipitation_probability : [];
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
  }
  const c = o.current;
  if (c && isNum(c.time) && isNum(c.temperature_2m) && isNum(c.weather_code)) {
    f.now = { t: c.time * 1000, temp: c.temperature_2m, code: c.weather_code };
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
  const pop = Array.isArray(o.pop) && o.pop.length === n ? o.pop.map((p) => (isNum(p) ? p : null)) : Array(n).fill(null);
  const nw = o.now as Record<string, unknown> | null;
  const now = nw && isNum(nw.t) && isNum(nw.temp) && isNum(nw.code) ? { t: nw.t, temp: nw.temp, code: nw.code } : null;
  return { at: o.at, now, times: o.times as number[], temp: o.temp as number[], code: o.code as number[], pop };
}

// --- Demo weather for previews --------------------------------------------------------------------

/** Made-up but plausible weather for any place, for browser previews and screenshots (?weather=demo). */
export function demoForecast(lat: number, lon: number, around: number): Forecast {
  const start = Math.floor(around / HOUR) * HOUR - 48 * HOUR;
  // Warmer towards the equator; a gentle daily swing peaking mid-afternoon, local solar time.
  const base = 29 - Math.abs(lat) * 0.42;
  const seed = Math.abs(Math.round(lat * 7 + lon * 13));
  const pattern = [0, 1, 2, 3, 61, 3, 2, 80, 2, 45, 63, 1, 95, 2, 71, 0];
  const f: Forecast = { at: around, now: null, times: [], temp: [], code: [], pop: [] };
  for (let i = 0; i < 240; i++) {
    const t = start + i * HOUR;
    const solarHour = (((t / HOUR + lon / 15) % 24) + 24) % 24;
    const swing = Math.cos(((solarHour - 15) / 24) * 2 * Math.PI) * 5;
    let code = pattern[(seed + Math.floor(i / 5)) % pattern.length];
    // Snow only where it's cold enough.
    if (code === 71 && base > 6) code = 63;
    f.times.push(t);
    f.temp.push(Math.round((base + swing) * 10) / 10);
    f.code.push(code);
    f.pop.push(describeCode(code).wet ? 40 + ((seed + i) % 5) * 10 : (seed + i) % 3 === 0 ? 10 : 0);
  }
  return f;
}
