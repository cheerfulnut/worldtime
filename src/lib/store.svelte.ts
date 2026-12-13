// App state shared by both windows. Settings live in localStorage (per machine) and every
// change is broadcast so the strip and the expanded view always agree.

import { DEFAULT_PLACES, isPlaceOrder, makePlace, newId, orderPlaces, type Place, type PlaceOrder, type PlaceSeed } from './places';
import { MINUTE, isValidZone, offsetMinutes, zoneCityName } from './time';
import { devParams, emitAppEvent, inTauri, onAppEvent, windowLabel, type Mode } from './platform';
import { isPaletteId, type PaletteId } from './sky';
import { defaultTempUnit, type TempUnit } from './weather';

export type Theme = 'system' | 'light' | 'dark';
export type TextSize = 'normal' | 'large';

export interface Settings {
  places: Place[];
  homeId: string;
  /** Show places as arranged, or sorted west to east / east to west (arranged order is kept). */
  order: PlaceOrder;
  hour12: boolean;
  theme: Theme;
  palette: PaletteId;
  textSize: TextSize;
  stripOnTop: boolean;
  hotkey: boolean;
  /** Show the weather (from Open-Meteo) in the strip and beside each place. */
  weather: boolean;
  tempUnit: TempUnit;
}

const KEY = 'worldtime.settings.v1';

export function systemZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function systemHour12(): boolean {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
  } catch {
    return false;
  }
}

/** Same offsets in January and July: close enough to call two zones equivalent for "home". */
function sameRules(a: string, b: string): boolean {
  const y = new Date().getUTCFullYear();
  return [0, 6].every((m) => {
    const t = Date.UTC(y, m, 15);
    return offsetMinutes(a, t) === offsetMinutes(b, t);
  });
}

export function defaultSettings(): Settings {
  const places = DEFAULT_PLACES.map(makePlace);
  const sys = systemZone();
  let home = places.find((p) => p.tz === sys) ?? places.find((p) => sameRules(p.tz, sys));
  if (!home) {
    home = makePlace({ name: zoneCityName(sys), subtitle: 'Local time', tz: sys, lat: null, lon: null });
    places.unshift(home);
  }
  return {
    places,
    homeId: home.id,
    order: 'manual',
    hour12: systemHour12(),
    theme: 'system',
    palette: 'sky',
    textSize: 'normal',
    stripOnTop: true,
    hotkey: true,
    weather: true,
    tempUnit: defaultTempUnit(navigator.language || 'en-US'),
  };
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

export function sanitizePlace(x: unknown): Place | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const tz = str(o.tz);
  if (!tz || !isValidZone(tz)) return null;
  const name = str(o.name)?.trim() || zoneCityName(tz);
  const subtitle = str(o.subtitle) ?? '';
  return {
    id: str(o.id) || newId(),
    name,
    subtitle,
    tz,
    lat: num(o.lat),
    lon: num(o.lon),
    origName: str(o.origName) ?? name,
    origSubtitle: str(o.origSubtitle) ?? subtitle,
  };
}

function sanitizePlaces(list: unknown[]): Place[] {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const raw of list) {
    const p = sanitizePlace(raw);
    if (!p) continue;
    if (seen.has(p.id)) p.id = newId();
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

export function sanitizeSettings(raw: unknown): Settings {
  const s = defaultSettings();
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.places)) s.places = sanitizePlaces(o.places);
    if (typeof o.homeId === 'string') s.homeId = o.homeId;
    if (isPlaceOrder(o.order)) s.order = o.order;
    if (typeof o.hour12 === 'boolean') s.hour12 = o.hour12;
    if (o.theme === 'system' || o.theme === 'light' || o.theme === 'dark') s.theme = o.theme;
    if (isPaletteId(o.palette)) s.palette = o.palette;
    if (o.textSize === 'normal' || o.textSize === 'large') s.textSize = o.textSize;
    if (typeof o.stripOnTop === 'boolean') s.stripOnTop = o.stripOnTop;
    if (typeof o.hotkey === 'boolean') s.hotkey = o.hotkey;
    if (typeof o.weather === 'boolean') s.weather = o.weather;
    if (o.tempUnit === 'f' || o.tempUnit === 'c') s.tempUnit = o.tempUnit;
  }
  if (!s.places.some((p) => p.id === s.homeId)) s.homeId = s.places[0]?.id ?? '';
  return s;
}

function load(): Settings {
  let s: Settings;
  try {
    const raw = localStorage.getItem(KEY);
    s = raw ? sanitizeSettings(JSON.parse(raw)) : defaultSettings();
  } catch {
    s = defaultSettings();
  }
  if (!inTauri) {
    const theme = devParams.get('theme');
    if (theme === 'light' || theme === 'dark') s.theme = theme;
    if (devParams.has('hour12')) s.hour12 = devParams.get('hour12') === '1';
    if (devParams.get('size') === 'large') s.textSize = 'large';
    const order = devParams.get('order');
    if (isPlaceOrder(order)) s.order = order;
    const temp = devParams.get('temp');
    if (temp === 'f' || temp === 'c') s.tempUnit = temp;
    const weather = devParams.get('weather');
    if (weather) s.weather = weather !== 'off';
    const palette = devParams.get('palette');
    if (isPaletteId(palette)) s.palette = palette;
    const home = devParams.get('home');
    const match = home && s.places.find((p) => p.name.toLowerCase() === home.toLowerCase());
    if (match) s.homeId = match.id;
  }
  return s;
}

export const settings: Settings = $state(load());

let lastSaved = '';
$effect.root(() => {
  $effect(() => {
    const json = JSON.stringify(settings);
    if (json === lastSaved) return;
    lastSaved = json;
    try {
      localStorage.setItem(KEY, json);
    } catch {
      /* storage full or unavailable */
    }
    void emitAppEvent('settings-changed', { from: windowLabel });
  });
});

void onAppEvent<{ from: string }>('settings-changed', (p) => {
  if (p.from === windowLabel) return;
  Object.assign(settings, load());
  lastSaved = JSON.stringify(settings);
});

// --- Clock ---------------------------------------------------------------------------------------

const floorMinute = (t: number) => Math.floor(t / MINUTE) * MINUTE;
const fixedNow = devParams.get('now') ? Date.parse(devParams.get('now')!) : NaN;

/** Current time, ticking once per minute (frozen when previewing with ?now=). */
export const clock = $state({ now: floorMinute(Number.isFinite(fixedNow) ? fixedNow : Date.now()) });
if (!Number.isFinite(fixedNow)) {
  setInterval(() => {
    const n = floorMinute(Date.now());
    if (n !== clock.now) clock.now = n;
  }, 1000);
}

// --- Theme ---------------------------------------------------------------------------------------

const media = matchMedia('(prefers-color-scheme: dark)');
const system = $state({ dark: media.matches });
media.addEventListener('change', (e) => (system.dark = e.matches));

export function isDark(): boolean {
  return settings.theme === 'dark' || (settings.theme === 'system' && system.dark);
}

// --- Per-window UI state ---------------------------------------------------------------------------

export const ui = $state({
  settingsOpen: false,
  updateVersion: '',
  updating: false,
  updateError: '',
  mode: 'expanded' as Mode,
});

// --- Places --------------------------------------------------------------------------------------

const localFallback = makePlace({ name: zoneCityName(systemZone()), subtitle: 'Local time', tz: systemZone(), lat: null, lon: null });

export function homePlace(): Place {
  return settings.places.find((p) => p.id === settings.homeId) ?? settings.places[0] ?? localFallback;
}

export function addPlace(seed: PlaceSeed): void {
  const p = makePlace(seed);
  settings.places.push(p);
  if (settings.places.length === 1) settings.homeId = p.id;
}

export function removePlace(id: string): void {
  const i = settings.places.findIndex((p) => p.id === id);
  if (i < 0) return;
  settings.places.splice(i, 1);
  if (settings.homeId === id) settings.homeId = settings.places[0]?.id ?? '';
}

export function setHome(id: string): void {
  settings.homeId = id;
}

export function renamePlace(id: string, name: string, subtitle: string): void {
  const p = settings.places.find((x) => x.id === id);
  if (!p) return;
  p.name = name.trim() || p.origName;
  p.subtitle = subtitle.trim();
}

export function movePlace(id: string, toIndex: number): void {
  const from = settings.places.findIndex((p) => p.id === id);
  if (from < 0 || from === toIndex) return;
  const [item] = settings.places.splice(from, 1);
  settings.places.splice(toIndex, 0, item);
}

/** Places in the order they are shown (sorted by where they are, if that's switched on). */
export function orderedPlaces(): Place[] {
  const t = clock.now;
  return orderPlaces(settings.places, settings.order, (p) => offsetMinutes(p.tz, t));
}

/** Makes the order on show the arranged order, and stops sorting (so it can be rearranged by hand). */
export function keepShownOrder(): void {
  if (settings.order === 'manual') return;
  const shown = orderedPlaces();
  settings.places.splice(0, settings.places.length, ...shown);
  settings.order = 'manual';
}

export function exportJson(): string {
  return JSON.stringify(
    { app: 'WorldTime', format: 1, homeId: settings.homeId, places: $state.snapshot(settings.places) },
    null,
    2,
  );
}

/** Replaces the place list with one from an exported file. Returns how many places were loaded. */
export function importJson(text: string): number {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a WorldTime place list.");
  }
  const o = raw as Record<string, unknown> | null;
  if (!o || !Array.isArray(o.places)) throw new Error("That file isn't a WorldTime place list.");
  const places = sanitizePlaces(o.places);
  if (!places.length) throw new Error('No usable places were found in that file.');
  settings.places = places;
  settings.homeId = places.some((p) => p.id === o.homeId) ? (o.homeId as string) : places[0].id;
  return places.length;
}

export function restoreDefaults(): void {
  const d = defaultSettings();
  settings.places = d.places;
  settings.homeId = d.homeId;
}
