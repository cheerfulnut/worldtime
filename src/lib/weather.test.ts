import { describe, expect, it } from 'vitest';
import { HOUR, MINUTE } from './time';
import {
  conditionsAt,
  conditionsOver,
  coordKey,
  defaultTempUnit,
  isTempUnit,
  demoForecast,
  describeCode,
  formatTemp,
  forecastUrl,
  rangeOver,
  rangeText,
  parseForecasts,
  sanitizeForecast,
  showConditions,
  showSpan,
  STALE_AFTER,
  type Forecast,
} from './weather';

const T0 = Date.UTC(2026, 11, 13, 0, 0); // midnight GMT

/** A response shaped like Open-Meteo's for one place: 6 hours from T0. */
function sample(extra: Record<string, unknown> = {}) {
  const s = T0 / 1000;
  return {
    latitude: 21.33,
    longitude: -157.89,
    current: { time: s + 2 * 3600 + 900, interval: 900, temperature_2m: 21.7, weather_code: 51 },
    hourly: {
      time: [0, 1, 2, 3, 4, 5].map((h) => s + h * 3600),
      temperature_2m: [20, 20.5, 21, 22, 23.4, null],
      weather_code: [0, 2, 3, 61, 95, 3],
      precipitation_probability: [0, 5, 10, 60, 80, 20],
    },
    ...extra,
  };
}

function parsed(at = T0): Forecast {
  return parseForecasts(sample(), 1, at)[0]!;
}

describe('both units at once', () => {
  it('says which is which', () => {
    const c = { temp: 22.2, code: 61, pop: 40, feels: 25, forecast: false };
    expect(showConditions(c, 'fc')).toMatchObject({
      temp: '72°F',
      alt: '22°C',
      label: 'Light rain, 72°F (22°C), feels like 77°F (25°C) · 40% chance of rain or snow',
    });
    expect(showConditions(c, 'c')).toMatchObject({ temp: '22°', alt: null });
  });

  it('puts the chosen one first', () => {
    const c = { temp: 22.2, code: 61, pop: null, feels: 25, forecast: false };
    expect(showConditions(c, 'cf')).toMatchObject({
      temp: '22°C',
      alt: '72°F',
      label: 'Light rain, 22°C (72°F), feels like 25°C (77°F)',
    });
    expect(showSpan({ code: 2, lo: 17.8, hi: 21.7, pop: null }, 'cf')).toMatchObject({ temp: '18–22°C', alt: '64–71°F' });
    expect(rangeText({ lo: 17.8, hi: 25 }, 'cf')).toBe('Today: high 25°C (77°F), low 18°C (64°F)');
  });

  it('gives a range in each, even when one rounds to a single degree', () => {
    expect(showSpan({ code: 2, lo: -5, hi: -1, pop: null }, 'fc')).toMatchObject({
      temp: '23–30°F',
      alt: '−5–−1°C',
      label: 'Partly cloudy, 23° to 30°F (−5° to −1°C)',
    });
    expect(showSpan({ code: 2, lo: 19.7, hi: 20.3, pop: null }, 'fc')).toMatchObject({ temp: '67–69°F', alt: '20°C' });
  });

  it('is a choice that can be saved', () => {
    expect(['f', 'c', 'fc', 'cf', 'ff', null].map(isTempUnit)).toEqual([true, true, true, true, false, false]);
  });
});

describe('units', () => {
  it('picks Fahrenheit for US locales and Celsius elsewhere', () => {
    expect(defaultTempUnit('en-US')).toBe('f');
    expect(defaultTempUnit('en')).toBe('f'); // "en" alone means US English
    expect(defaultTempUnit('es-US')).toBe('f');
    expect(defaultTempUnit('en-GB')).toBe('c');
    expect(defaultTempUnit('ja-JP')).toBe('c');
    expect(defaultTempUnit('ja')).toBe('c');
    expect(defaultTempUnit('not a locale!')).toBe('c');
  });

  it('rounds temperatures and converts to Fahrenheit', () => {
    expect(formatTemp(21.7, 'c')).toBe('22°');
    expect(formatTemp(0, 'f')).toBe('32°');
    expect(formatTemp(-40, 'f')).toBe('−40°');
    expect(formatTemp(-0.4, 'c')).toBe('0°');
  });
});

describe('weather codes', () => {
  it('describes known codes', () => {
    expect(describeCode(0)).toMatchObject({ label: 'Clear', icon: 'clear', wet: false });
    expect(describeCode(63)).toMatchObject({ label: 'Rain', icon: 'rain', wet: true });
    expect(describeCode(95)).toMatchObject({ icon: 'thunder', wet: true });
  });

  it('falls back to the nearest code below an unknown one', () => {
    expect(describeCode(62).label).toBe('Light rain');
    expect(describeCode(-5).label).toBe('Clear');
  });
});

describe('reading Open-Meteo responses', () => {
  it('asks for every place in one request', () => {
    const url = new URL(forecastUrl([[21.31, -157.86], [35.69, 139.69]]));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('21.31,35.69');
    expect(url.searchParams.get('longitude')).toBe('-157.86,139.69');
    expect(url.searchParams.get('timeformat')).toBe('unixtime');
  });

  it('reads hourly data and current conditions, skipping empty hours', () => {
    const f = parsed();
    expect(f.times).toHaveLength(5);
    expect(f.times[0]).toBe(T0);
    expect(f.temp).toEqual([20, 20.5, 21, 22, 23.4]);
    expect(f.pop[3]).toBe(60);
    expect(f.now).toEqual({ t: T0 + 2 * HOUR + 15 * MINUTE, temp: 21.7, code: 51 });
  });

  it('reads a list of places in order, with null for unusable ones', () => {
    const list = parseForecasts([sample(), { nonsense: true }], 2, T0);
    expect(list[0]?.times).toHaveLength(5);
    expect(list[1]).toBeNull();
  });

  it('reports an error response', () => {
    expect(() => parseForecasts({ error: true, reason: 'Latitude must be in range' }, 1, T0)).toThrow(/Latitude/);
  });

  it('round-trips through storage and rejects damaged data', () => {
    const f = parsed();
    expect(sanitizeForecast(JSON.parse(JSON.stringify(f)))).toEqual(f);
    expect(sanitizeForecast({ ...f, temp: f.temp.slice(1) })).toBeNull();
    expect(sanitizeForecast({ ...f, times: ['x', ...f.times.slice(1)] })).toBeNull();
    expect(sanitizeForecast(null)).toBeNull();
  });

  it('keys places by coordinates rounded to two decimals', () => {
    expect(coordKey(21.3069, -157.8583)).toBe('21.31,-157.86');
  });
});

describe('the weather at an instant', () => {
  const f = parsed(T0 + 2 * HOUR);
  const now = T0 + 2 * HOUR + 20 * MINUTE;

  it('uses the latest report for now', () => {
    expect(conditionsAt(f, now, now)).toEqual({ temp: 21.7, code: 51, pop: 10, feels: null, forecast: false });
  });

  it('uses the nearest forecast hour for other times', () => {
    expect(conditionsAt(f, T0 + 3 * HOUR + 20 * MINUTE, now)).toMatchObject({ code: 61, temp: 22, forecast: true });
    expect(conditionsAt(f, T0 + 3 * HOUR + 40 * MINUTE, now)).toMatchObject({ code: 95, forecast: true });
  });

  it('shows nothing outside the forecast or when the data is too old', () => {
    expect(conditionsAt(f, T0 - 2 * HOUR, now)).toBeNull();
    expect(conditionsAt(f, T0 + 9 * HOUR, now)).toBeNull();
    expect(conditionsAt(f, now, f.at + STALE_AFTER + MINUTE)).toBeNull();
    expect(conditionsAt(null, now, now)).toBeNull();
  });

  it('falls back to the forecast when the latest report is old', () => {
    const later = T0 + 4 * HOUR;
    expect(conditionsAt(f, later, later)).toMatchObject({ code: 95, forecast: true });
  });
});

describe('the weather across a stretch of time', () => {
  const f = parsed();

  it('gives the most notable conditions and the temperature range', () => {
    expect(conditionsOver(f, T0 + HOUR, T0 + 3 * HOUR, T0)).toEqual({ code: 61, lo: 20.5, hi: 22, pop: 60 });
  });

  it('is null outside the forecast', () => {
    expect(conditionsOver(f, T0 + 10 * HOUR, T0 + 12 * HOUR, T0)).toBeNull();
  });
});

describe('wording', () => {
  it('describes conditions for tooltips', () => {
    const w = showConditions({ temp: 22.2, code: 61, pop: 40, feels: null, forecast: true }, 'f');
    expect(w).toMatchObject({ icon: 'rain', temp: '72°', wet: true, pop: 40 });
    expect(w.label).toBe('Forecast: Light rain, 72°F · 40% chance of rain or snow');
  });

  it('leaves out small chances of rain', () => {
    const w = showConditions({ temp: 30, code: 0, pop: 10, feels: null, forecast: false }, 'c');
    expect(w.pop).toBeNull();
    expect(w.label).toBe('Clear, 30°C');
  });

  it('gives a range across a stretch of time', () => {
    expect(showSpan({ code: 63, lo: 17.8, hi: 21.7, pop: 50 }, 'f')).toMatchObject({
      temp: '64–71°',
      label: 'Rain at times, 64° to 71°F · 50% chance of rain or snow',
    });
    expect(showSpan({ code: 2, lo: 20, hi: 20.2, pop: null }, 'c').temp).toBe('20°');
  });
});

describe('demo weather', () => {
  it('covers two days back to a week ahead, hour by hour', () => {
    const now = T0 + 5 * HOUR + 17 * MINUTE;
    const f = demoForecast(35.69, 139.69, now);
    expect(f.times).toHaveLength(240);
    expect(f.times[1] - f.times[0]).toBe(HOUR);
    expect(conditionsAt(f, now - 47 * HOUR, now)).not.toBeNull();
    expect(conditionsAt(f, now + 7 * 24 * HOUR, now)).not.toBeNull();
  });
});

describe('hours missing from a forecast', () => {
  // 0h, 1h, then a gap where 2h should be, then 3h and 4h.
  const f: Forecast = {
    at: 0,
    now: null,
    times: [0, 1, 3, 4].map((h) => h * HOUR),
    temp: [1, 2, 4, 5],
    code: [0, 0, 0, 0],
    pop: [null, null, null, null],
  };

  it('still finds the hours after the gap', () => {
    expect(conditionsAt(f, 4 * HOUR, 0)?.temp).toBe(5);
    expect(conditionsAt(f, 3 * HOUR - 20 * MINUTE, 0)?.temp).toBe(4);
  });

  it('shows nothing for the missing hour itself', () => {
    expect(conditionsAt(f, 2 * HOUR, 0)).toBeNull();
  });
});

describe('the most notable weather', () => {
  const over = (codes: number[]) =>
    conditionsOver(
      { at: 0, now: null, times: codes.map((_, i) => i * HOUR), temp: codes.map(() => 10), code: codes, pop: codes.map(() => null) },
      0,
      codes.length * HOUR,
      0,
    )?.code;

  it('goes by how much it matters, not by the WMO number', () => {
    expect(over([65, 80])).toBe(65); // heavy rain over (lighter) showers
    expect(over([80, 61])).toBe(80); // showers over light rain
    expect(over([75, 81])).toBe(75); // heavy snow over showers
    expect(over([3, 56, 63])).toBe(56); // freezing drizzle over rain
    expect(over([67, 95])).toBe(95); // thunderstorms over everything
  });
});

describe('small formatting details', () => {
  it('writes below-zero ranges with a minus sign', () => {
    expect(showSpan({ code: 0, lo: -5, hi: -1, pop: null }, 'c').temp).toBe('−5–−1°');
  });

  it('never keys or asks for "-0.00"', () => {
    expect(coordKey(-0.001, 0.001)).toBe('0.00,0.00');
    expect(new URL(forecastUrl([[-0.001, -0.004]])).searchParams.get('latitude')).toBe('0.00');
  });
});

describe('feels-like temperatures', () => {
  const withFeels = () =>
    sample({
      current: { time: T0 / 1000 + 2 * 3600 + 900, interval: 900, temperature_2m: 28, apparent_temperature: 33.1, weather_code: 2 },
      hourly: {
        time: [0, 1, 2].map((h) => T0 / 1000 + h * 3600),
        temperature_2m: [27, 28, 29],
        apparent_temperature: [27.5, null, 35],
        weather_code: [2, 2, 2],
      },
    });

  it('asks for them', () => {
    const url = new URL(forecastUrl([[21.31, -157.86]]));
    expect(url.searchParams.get('current')).toContain('apparent_temperature');
    expect(url.searchParams.get('hourly')).toContain('apparent_temperature');
  });

  it('reads them, now and hour by hour, and keeps them through storage', () => {
    const f = parseForecasts(withFeels(), 1, T0)[0]!;
    expect(f.now?.feels).toBe(33.1);
    expect(f.feels).toEqual([27.5, null, 35]);
    expect(sanitizeForecast(JSON.parse(JSON.stringify(f)))).toEqual(f);
    expect(conditionsAt(f, T0 + 2 * HOUR + 15 * MINUTE, T0 + 2 * HOUR + 15 * MINUTE)?.feels).toBe(33.1);
    expect(conditionsAt(f, T0 + 2 * HOUR, T0 + 5 * HOUR)?.feels).toBe(35);
  });

  it('copes with data stored before feels-like was asked for', () => {
    const old = sanitizeForecast({ at: T0, now: { t: T0, temp: 20, code: 0 }, times: [T0], temp: [20], code: [0], pop: [null] });
    expect(old?.feels).toEqual([null]);
    expect(conditionsAt(old, T0, T0)?.feels).toBeNull();
  });

  it('mentions them only when they differ enough', () => {
    const c = { temp: 28, code: 2, pop: null, forecast: false };
    expect(showConditions({ ...c, feels: 33 }, 'f').label).toBe('Partly cloudy, 82°F, feels like 91°');
    expect(showConditions({ ...c, feels: 29.5 }, 'f').label).toBe('Partly cloudy, 82°F, feels like 85°');
    expect(showConditions({ ...c, feels: 29 }, 'f').label).toBe('Partly cloudy, 82°F');
    expect(showConditions({ ...c, feels: 30 }, 'c').label).toBe('Partly cloudy, 28°C, feels like 30°');
    expect(showConditions({ ...c, feels: 29 }, 'c').label).toBe('Partly cloudy, 28°C');
    expect(showConditions({ ...c, feels: -4, temp: 2 }, 'c').label).toBe('Partly cloudy, 2°C, feels like −4°');
  });
});

describe('the high and low for a day', () => {
  const day = (hours: number, start = T0): Forecast => ({
    at: T0,
    now: null,
    times: Array.from({ length: hours }, (_, i) => start + i * HOUR),
    temp: Array.from({ length: hours }, (_, i) => 10 + Math.sin(i / 4) * 5),
    code: Array(hours).fill(0),
    pop: Array(hours).fill(null),
  });

  it('takes the lowest and highest hour of the day', () => {
    const r = rangeOver(day(48), T0, T0 + 24 * HOUR, T0);
    expect(r?.hi).toBeCloseTo(15, 1);
    expect(r?.lo).toBeCloseTo(5, 1);
    expect(rangeText({ lo: 17.8, hi: 25 }, 'f')).toBe('Today: high 77°, low 64°');
    expect(rangeText({ lo: 17.8, hi: 25 }, 'fc')).toBe('Today: high 77°F (25°C), low 64°F (18°C)');
  });

  it('gives no range for a day the forecast only partly covers', () => {
    expect(rangeOver(day(12), T0, T0 + 24 * HOUR, T0)).toBeNull();
    expect(rangeOver(day(20), T0, T0 + 24 * HOUR, T0)).not.toBeNull();
    expect(rangeOver(day(48), T0, T0 + 24 * HOUR, T0 + STALE_AFTER + HOUR)).toBeNull();
  });
});
