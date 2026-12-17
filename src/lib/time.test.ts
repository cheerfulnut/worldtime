import { describe, expect, it } from 'vitest';
import {
  MINUTE,
  addDays,
  clockChangeNear,
  clockChanges,
  dayName,
  formatDuration,
  formatOffset,
  formatSpan,
  formatRelative,
  formatTime,
  offsetMinutes,
  zoneAbbr,
  zonedMidnight,
  zonedParts,
  zonedTimeOn,
  type YMD,
} from './time';
import { buildRibbon } from './ribbon';
import { sunAt } from './sun';

// The moment in the reference screenshot: Sun 13 Dec 2026, 03:28 UTC.
const T = Date.UTC(2026, 11, 13, 3, 28);
const SUMMER = Date.UTC(2026, 6, 1);

describe('offsets', () => {
  it('handles whole, half and three-quarter hour zones', () => {
    expect(offsetMinutes('Asia/Tokyo', T)).toBe(540);
    expect(offsetMinutes('Asia/Kolkata', T)).toBe(330);
    expect(offsetMinutes('Asia/Kathmandu', T)).toBe(345);
    expect(offsetMinutes('Pacific/Honolulu', T)).toBe(-600);
    expect(offsetMinutes('UTC', T)).toBe(0);
  });

  it('follows daylight saving in both hemispheres', () => {
    expect(offsetMinutes('America/Chicago', T)).toBe(-360);
    expect(offsetMinutes('America/Chicago', SUMMER)).toBe(-300);
    expect(offsetMinutes('Australia/Sydney', T)).toBe(660);
    expect(offsetMinutes('Australia/Sydney', SUMMER)).toBe(600);
    expect(offsetMinutes('Pacific/Honolulu', SUMMER)).toBe(-600);
  });

  it('switches exactly at the US spring-forward instant', () => {
    const t = Date.UTC(2026, 2, 8, 8, 0); // 2am CST, Mar 8 2026
    expect(offsetMinutes('America/Chicago', t - MINUTE)).toBe(-360);
    expect(offsetMinutes('America/Chicago', t)).toBe(-300);
  });
});

describe('zonedParts', () => {
  it('matches the reference screenshot', () => {
    expect(zonedParts('Asia/Tokyo', T)).toMatchObject({ y: 2026, m: 12, d: 13, h: 12, min: 28, wd: 0 });
    expect(zonedParts('America/Los_Angeles', T)).toMatchObject({ d: 12, h: 19, min: 28, wd: 6 });
    expect(zonedParts('Asia/Kolkata', T)).toMatchObject({ h: 8, min: 58 });
    expect(zonedParts('Australia/Sydney', T)).toMatchObject({ d: 13, h: 14, min: 28 });
  });

  it('crosses the date line correctly', () => {
    // Honolulu is still on Saturday when Tokyo is on Sunday.
    expect(zonedParts('Pacific/Honolulu', T)).toMatchObject({ d: 12, h: 17, wd: 6 });
  });

  it('reports midnight as hour 0', () => {
    expect(zonedParts('UTC', Date.UTC(2026, 0, 1)).h).toBe(0);
  });
});

describe('zonedMidnight', () => {
  it('finds local midnight', () => {
    expect(zonedMidnight('Asia/Tokyo', { y: 2026, m: 12, d: 13 })).toBe(Date.UTC(2026, 11, 12, 15));
    expect(zonedMidnight('America/Chicago', { y: 2026, m: 12, d: 13 })).toBe(Date.UTC(2026, 11, 13, 6));
  });

  it('works on daylight-saving change days', () => {
    expect(zonedMidnight('America/Chicago', { y: 2026, m: 3, d: 8 })).toBe(Date.UTC(2026, 2, 8, 6));
    expect(zonedMidnight('America/Chicago', { y: 2026, m: 11, d: 1 })).toBe(Date.UTC(2026, 10, 1, 5));
  });

  it('adds days across month and year ends', () => {
    expect(addDays({ y: 2026, m: 12, d: 31 }, 1)).toEqual({ y: 2027, m: 1, d: 1 });
    expect(addDays({ y: 2026, m: 3, d: 1 }, -1)).toEqual({ y: 2026, m: 2, d: 28 });
  });
});

describe('formatting', () => {
  it('formats offsets', () => {
    expect(formatOffset(540)).toBe('+9');
    expect(formatOffset(-300)).toBe('−5');
    expect(formatOffset(330)).toBe('+5:30');
    expect(formatOffset(0)).toBe('±0');
  });

  it('formats relative times', () => {
    expect(formatRelative(0)).toBe('now');
    expect(formatRelative(5.5 * 60 * MINUTE)).toBe('in 5h 30m');
    expect(formatRelative(-2 * 60 * MINUTE)).toBe('2h ago');
    expect(formatRelative(27 * 60 * MINUTE)).toBe('in 1d 3h');
  });

  it('formats 12 and 24 hour clocks', () => {
    expect(formatTime({ h: 0, min: 5 }, true)).toEqual({ main: '12:05', period: 'am' });
    expect(formatTime({ h: 13, min: 0 }, true)).toEqual({ main: '1:00', period: 'pm' });
    expect(formatTime({ h: 9, min: 7 }, false)).toEqual({ main: '09:07', period: '' });
  });

  it('formats durations', () => {
    expect(formatDuration(150 * MINUTE)).toBe('2h 30m');
    expect(formatDuration(45 * MINUTE)).toBe('45m');
    expect(formatDuration(180 * MINUTE)).toBe('3h');
  });

  it('formats a selected span in each zone', () => {
    const a = Date.UTC(2026, 11, 13, 14, 0);
    const b = Date.UTC(2026, 11, 13, 16, 30);
    expect(formatSpan('UTC', a, b, true)).toMatchObject({ time: '2:00 – 4:30 pm', date: 'Sun, Dec 13', crossesMidnight: false });
    expect(formatSpan('UTC', a, b, false).time).toBe('14:00 – 16:30');
    // The same span runs from Sunday night into Monday in Tokyo.
    expect(formatSpan('Asia/Tokyo', a, b, true)).toMatchObject({
      time: '11:00 pm – 1:30 am',
      date: 'Sun 13 – Mon 14',
      crossesMidnight: true,
    });
    // Ending exactly at midnight stays on the starting day.
    expect(formatSpan('UTC', Date.UTC(2026, 11, 13, 22), Date.UTC(2026, 11, 14), true)).toMatchObject({
      time: '10:00 pm – 12:00 am',
      date: 'Sun, Dec 13',
    });
  });

  it('names zones', () => {
    expect(zoneAbbr('America/Chicago', T)).toBe('CST');
    expect(zoneAbbr('America/Chicago', SUMMER)).toBe('CDT');
    expect(zoneAbbr('Pacific/Honolulu', T)).toBe('HST');
    expect(zoneAbbr('Asia/Tokyo', T)).toBe('JST');
    expect(zoneAbbr('Asia/Singapore', T)).toBe('SGT');
    expect(zoneAbbr('Australia/Sydney', T)).toBe('AEDT');
    expect(zoneAbbr('Asia/Kolkata', T)).toBe('IST');
    expect(zoneAbbr('Europe/London', SUMMER)).toBe('BST');
    expect(zoneAbbr('UTC', T)).toBe('UTC');
  });
});

describe('ribbon', () => {
  const t0 = Date.UTC(2026, 11, 13);
  const opts = { hour12: false, dark: false, lat: null, lon: null };

  it('starts the home row with a date marker', () => {
    const cells = buildRibbon('UTC', t0, opts);
    expect(cells).toHaveLength(24);
    expect(cells[0]).toMatchObject({ marker: true, day: 13, weekday: 'SUN', month: 'DEC' });
    expect(cells.filter((c) => c.marker)).toHaveLength(1);
    expect(cells[5].label).toBe('5');
    expect(cells[23].segEnd).toBe(true);
  });

  it('shows minutes for half-hour zones and starts the new day mid-row', () => {
    const cells = buildRibbon('Asia/Kolkata', t0, opts);
    expect(cells[0]).toMatchObject({ label: '5', sub: '30' });
    const m = cells.findIndex((c) => c.marker);
    expect(m).toBe(19); // 19:00 UTC = 00:30 on the 14th in India
    expect(cells[m]).toMatchObject({ day: 14, weekday: 'MON', segStart: true });
    expect(cells[m - 1].segEnd).toBe(true);
  });

  it('uses 12-hour labels when asked', () => {
    const cells = buildRibbon('UTC', t0, { ...opts, hour12: true });
    expect(cells[12]).toMatchObject({ label: '12', sub: 'pm' });
    expect(cells[13].label).toBe('1');
  });

  it('paints night darker than day', () => {
    const cells = buildRibbon('Asia/Tokyo', t0, { ...opts, lat: 35.69, lon: 139.69 });
    // t0 is 9am in Tokyo; cell 15 is midnight there.
    expect(cells[3].dark).toBe(false);
    expect(cells[15].dark).toBe(true);
  });
});

describe('sun', () => {
  it('is high at noon and far below at midnight in Tokyo', () => {
    expect(sunAt(Date.UTC(2026, 11, 13, 2, 45), 35.69, 139.69).elev).toBeGreaterThan(25);
    expect(sunAt(Date.UTC(2026, 11, 13, 15, 0), 35.69, 139.69).elev).toBeLessThan(-40);
  });

  it('rises around 5:40am in Sydney in mid-December', () => {
    const before = sunAt(Date.UTC(2026, 11, 12, 18, 25), -33.87, 151.21);
    const after = sunAt(Date.UTC(2026, 11, 12, 18, 55), -33.87, 151.21);
    expect(before.elev).toBeLessThan(0);
    expect(after.elev).toBeGreaterThan(0);
    expect(after.rising).toBe(true);
  });
});

describe('days when the clocks change', () => {
  const local = (tz: string, t: number) => {
    const p = zonedParts(tz, t);
    return `${p.m}/${p.d} ${p.h}:${String(p.min).padStart(2, '0')}`;
  };

  it('starts the day at the jump where midnight is skipped', () => {
    expect(local('America/Santiago', zonedMidnight('America/Santiago', { y: 2026, m: 9, d: 6 }))).toBe('9/6 1:00');
    expect(local('America/Havana', zonedMidnight('America/Havana', { y: 2026, m: 3, d: 8 }))).toBe('3/8 1:00');
    expect(local('America/Chicago', zonedMidnight('America/Chicago', { y: 2026, m: 3, d: 8 }))).toBe('3/8 0:00');
  });

  it('finds a time of day by the clock, across a change earlier that day', () => {
    const spring: YMD = { y: 2026, m: 3, d: 8 };
    const autumn: YMD = { y: 2026, m: 11, d: 1 };
    expect(local('America/Chicago', zonedTimeOn('America/Chicago', spring, 15 * 60))).toBe('3/8 15:00');
    expect(local('America/Chicago', zonedTimeOn('America/Chicago', autumn, 15 * 60))).toBe('11/1 15:00');
  });

  it('builds 25 hours for the day the clocks go back, and 23 for the day they go forward', () => {
    const hoursOn = (d: YMD) => (zonedMidnight('America/Chicago', addDays(d, 1)) - zonedMidnight('America/Chicago', d)) / 3_600_000;
    const ribbon = (d: YMD) =>
      buildRibbon('America/Chicago', zonedMidnight('America/Chicago', d), { hour12: false, dark: false, lat: 41.88, lon: -87.63 }, hoursOn(d));
    const autumn = ribbon({ y: 2026, m: 11, d: 1 });
    expect(autumn).toHaveLength(25);
    expect(autumn.slice(1, 3).map((c) => c.label)).toEqual(['1', '1']);
    expect(autumn.at(-1)?.label).toBe('23');
    const spring = ribbon({ y: 2026, m: 3, d: 8 });
    expect(spring).toHaveLength(23);
    expect(spring.at(-1)?.label).toBe('23');
  });

  it('says a whole-day selection runs from 12:00 am to 12:00 am', () => {
    const start = Date.UTC(2026, 11, 13);
    expect(formatSpan('UTC', start, start + 24 * 3_600_000, true).time).toBe('12:00 am – 12:00 am');
  });
});

describe('clock changes', () => {
  it('finds daylight saving starting and ending, to the minute', () => {
    // 2:00 am CST on the second Sunday in March; 3:00 am AEDT on the first Sunday in April.
    expect(clockChanges('America/Chicago', Date.UTC(2027, 2, 10), Date.UTC(2027, 2, 20))).toEqual([
      { at: Date.UTC(2027, 2, 14, 8), before: -360, after: -300 },
    ]);
    expect(clockChanges('Australia/Sydney', Date.UTC(2027, 3, 1), Date.UTC(2027, 3, 10))).toEqual([
      { at: Date.UTC(2027, 3, 3, 16), before: 660, after: 600 },
    ]);
  });

  it('finds half-hour changes and changes at midnight', () => {
    expect(clockChanges('Australia/Lord_Howe', Date.UTC(2027, 3, 1), Date.UTC(2027, 3, 10))).toEqual([
      { at: Date.UTC(2027, 3, 3, 15), before: 660, after: 630 },
    ]);
    expect(clockChanges('America/Santiago', Date.UTC(2027, 8, 1), Date.UTC(2027, 8, 10))).toEqual([
      { at: Date.UTC(2027, 8, 5, 4), before: -240, after: -180 },
    ]);
  });

  it('finds nothing where the clocks never change', () => {
    expect(clockChanges('Pacific/Honolulu', Date.UTC(2027, 0, 1), Date.UTC(2028, 0, 1))).toEqual([]);
    expect(clockChanges('UTC', Date.UTC(2027, 0, 1), Date.UTC(2028, 0, 1))).toEqual([]);
  });

  it('points out a change from six days before until the end of its day', () => {
    const sydney = Date.UTC(2027, 3, 3, 16);
    // Monday 29 March in Sydney (six days before): yes. Sunday 28 March (seven days): not yet.
    expect(clockChangeNear('Australia/Sydney', Date.UTC(2027, 2, 29, 0, 30))?.at).toBe(sydney);
    expect(clockChangeNear('Australia/Sydney', Date.UTC(2027, 2, 28, 0, 30))).toBeNull();
    // On the day, after it happened (10:00 am): still. The next day: gone.
    expect(clockChangeNear('Australia/Sydney', Date.UTC(2027, 3, 4, 0))?.at).toBe(sydney);
    expect(clockChangeNear('Australia/Sydney', Date.UTC(2027, 3, 5, 0))).toBeNull();
    expect(clockChangeNear('Pacific/Honolulu', Date.UTC(2027, 2, 12))).toBeNull();
  });
});

describe('day names', () => {
  const mon: YMD = { y: 2027, m: 3, d: 29 };
  it('says today, tomorrow or yesterday, else the weekday', () => {
    expect(dayName(mon, mon)).toBe('Today');
    expect(dayName(addDays(mon, 1), mon)).toBe('Tomorrow');
    expect(dayName(addDays(mon, -1), mon)).toBe('Yesterday');
    expect(dayName(addDays(mon, 2), mon)).toBe('Wednesday');
    expect(dayName({ y: 2028, m: 1, d: 1 }, { y: 2027, m: 12, d: 31 })).toBe('Tomorrow');
  });
});
