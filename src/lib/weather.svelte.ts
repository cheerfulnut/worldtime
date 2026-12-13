// Fetches and keeps the weather for every place. One request covers all places; the result is kept
// in localStorage (shared by both windows) so the weather shows at once on start-up and survives a
// spell offline. Whichever window notices the data is getting old refreshes it, and tells the other.

import { clock, settings } from './store.svelte';
import { devParams, emitAppEvent, inTauri, onAppEvent, windowLabel } from './platform';
import { MINUTE, HOUR } from './time';
import {
  coordKey,
  demoForecast,
  forecastUrl,
  parseForecasts,
  sanitizeForecast,
  STALE_AFTER,
  type Forecast,
} from './weather';
import type { Place } from './places';

const KEY = 'worldtime.weather.v1';
const LOCK = 'worldtime.weather.lock';
/** Fetch again once the data is this old. */
const REFRESH = 30 * MINUTE;
/** How often to look whether it is time to fetch. */
const CHECK_EVERY = 5 * MINUTE;
/** Wait at least this long after a failed attempt (longer if Open-Meteo asks us to slow down). */
const RETRY_AFTER = 5 * MINUTE;
/** A larger list is fetched in a few requests, to keep each address a sensible length. */
const BATCH = 25;

const demo = !inTauri && devParams.get('weather') === 'demo';

let data = $state.raw<Record<string, Forecast>>({});

/** Last fetch problem, for Settings (empty when all is well). */
export const weatherStatus = $state({ error: '', fetching: false });

/** The forecast for a place, if there is one. Reactive: reading it in a component tracks updates. */
export function forecastFor(place: Pick<Place, 'lat' | 'lon'>): Forecast | null {
  if (place.lat == null || place.lon == null) return null;
  if (demo) return demoForecast(place.lat, place.lon, clock.now);
  return data[coordKey(place.lat, place.lon)] ?? null;
}

function wantedCoords(): [number, number][] {
  const seen = new Map<string, [number, number]>();
  for (const p of settings.places) {
    if (p.lat == null || p.lon == null) continue;
    seen.set(coordKey(p.lat, p.lon), [p.lat, p.lon]);
  }
  return [...seen.values()];
}

function loadCache(): void {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: Record<string, Forecast> = {};
    for (const [k, v] of Object.entries(raw)) {
      const f = sanitizeForecast(v);
      if (f) out[k] = f;
    }
    data = out;
  } catch {
    /* nothing usable stored */
  }
}

function saveCache(next: Record<string, Forecast>): void {
  data = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable: keep it in memory */
  }
  void emitAppEvent('weather-changed', { from: windowLabel });
}

/** Both windows may decide to fetch at the same moment; a short-lived note in storage lets one go first. */
function takeLock(now: number): boolean {
  try {
    const until = Number(localStorage.getItem(LOCK));
    if (until > now) return false;
    localStorage.setItem(LOCK, String(now + MINUTE));
  } catch {
    /* no storage: just go ahead */
  }
  return true;
}

function releaseLock(): void {
  try {
    localStorage.removeItem(LOCK);
  } catch {
    /* ignore */
  }
}

let notBefore = 0;

async function refresh(): Promise<void> {
  if (demo || !settings.weather || weatherStatus.fetching) return;
  const now = Date.now();
  if (now < notBefore) return;
  loadCache(); // the other window may have fetched already
  const wanted = wantedCoords();
  const age = (c: [number, number]) => now - (data[coordKey(...c)]?.at ?? 0);
  if (!wanted.some((c) => age(c) > REFRESH)) return;
  if (!takeLock(now)) return;
  // Fetch what is due, plus anything half-way there, so places stay in step and share one request.
  const due = wanted.filter((c) => age(c) > REFRESH / 2);
  weatherStatus.fetching = true;
  try {
    const next: Record<string, Forecast> = {};
    // Keep only places still on the list (and data not too old to show).
    for (const c of wanted) {
      const k = coordKey(...c);
      if (data[k] && now - data[k].at < STALE_AFTER) next[k] = data[k];
    }
    for (let i = 0; i < due.length; i += BATCH) {
      const batch = due.slice(i, i + BATCH);
      const res = await fetch(forecastUrl(batch), { cache: 'no-store' });
      if (res.status === 429) {
        // Over the free limit: back off for a good while.
        notBefore = Date.now() + HOUR;
        throw new Error('Open-Meteo asked WorldTime to wait a while.');
      }
      if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}.`);
      const forecasts = parseForecasts(await res.json(), batch.length, Date.now());
      batch.forEach((c, j) => {
        const f = forecasts[j];
        if (f) next[coordKey(...c)] = f;
      });
    }
    saveCache(next);
    weatherStatus.error = '';
  } catch (e) {
    notBefore = Math.max(notBefore, Date.now() + RETRY_AFTER);
    weatherStatus.error = e instanceof Error ? e.message : String(e);
    console.warn('Weather update failed:', e);
  } finally {
    weatherStatus.fetching = false;
    releaseLock();
  }
}

loadCache();

void onAppEvent<{ from: string }>('weather-changed', (p) => {
  if (p.from !== windowLabel) loadCache();
});

if (!demo) {
  setInterval(() => void refresh(), CHECK_EVERY);
  addEventListener('online', () => {
    notBefore = 0;
    void refresh();
  });

  // Soon after start-up, when weather is switched on, and when places are added.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect.root(() => {
    $effect(() => {
      void settings.weather;
      void wantedCoords().map((c) => c.join()).join(';');
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 1500);
    });
  });
}
