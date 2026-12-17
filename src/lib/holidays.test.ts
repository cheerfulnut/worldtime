import { describe, expect, it } from 'vitest';
import { holidayArea, holidaysOn, intlTimezoneAdapter } from './holidays';

describe('which holidays apply', () => {
  it('finds the state where the data has its own holidays', () => {
    expect(holidayArea('US', 'Louisiana', 'LA')).toEqual({ country: 'US', state: 'LA' });
    expect(holidayArea('US', 'Hawaii', 'HI')).toEqual({ country: 'US', state: 'HI' });
    expect(holidayArea('AU', 'New South Wales')).toEqual({ country: 'AU', state: 'NSW' });
  });

  it('falls back to the country', () => {
    expect(holidayArea('JP', 'Tokyo')).toEqual({ country: 'JP' });
    expect(holidayArea('SG', '')).toEqual({ country: 'SG' });
    expect(holidayArea('us', 'Nowhere')).toEqual({ country: 'US' });
  });

  it('gives up on countries it has no data for', () => {
    expect(holidayArea('XX', '')).toBeNull();
  });
});

describe('holidays on a day', () => {
  it('knows state holidays', () => {
    expect(holidaysOn({ country: 'US', state: 'LA' }, { y: 2027, m: 2, d: 9 })).toEqual(['Mardi Gras']);
    expect(holidaysOn({ country: 'US', state: 'TX' }, { y: 2027, m: 2, d: 9 })).toEqual([]);
    expect(holidaysOn({ country: 'US', state: 'HI' }, { y: 2027, m: 3, d: 26 })).toHaveLength(2);
  });

  it('knows holidays that move each year', () => {
    expect(holidaysOn({ country: 'AU', state: 'NSW' }, { y: 2027, m: 3, d: 29 })).toEqual(['Easter Monday']);
    expect(holidaysOn({ country: 'SG' }, { y: 2027, m: 3, d: 26 })).toEqual(['Good Friday']);
    expect(holidaysOn({ country: 'SG' }, { y: 2027, m: 2, d: 6 })).toEqual(['Chinese New Year']);
  });

  it('works out equinoxes in Japan time, with the Monday off when one falls on a Sunday', () => {
    // The 2027 March equinox is 20:24 UTC on the 20th: already the 21st in Tokyo.
    expect(holidaysOn({ country: 'JP' }, { y: 2027, m: 3, d: 20 })).toEqual([]);
    expect(holidaysOn({ country: 'JP' }, { y: 2027, m: 3, d: 21 })).toEqual(['Spring Equinox Day']);
    expect(holidaysOn({ country: 'JP' }, { y: 2027, m: 3, d: 22 })).toHaveLength(1);
    expect(holidaysOn({ country: 'JP' }, { y: 2026, m: 3, d: 20 })).toEqual(['Spring Equinox Day']);
  });

  it('leaves out observances and ordinary days', () => {
    expect(holidaysOn({ country: 'US' }, { y: 2027, m: 2, d: 14 })).toEqual([]); // Valentine's Day
    expect(holidaysOn({ country: 'US' }, { y: 2027, m: 3, d: 3 })).toEqual([]);
  });
});

describe('time zones for the holiday rules', () => {
  it('reads and writes fixed offsets', () => {
    expect(intlTimezoneAdapter.fromTimezone(new Date(Date.UTC(2027, 2, 20, 20, 24, 30)), '+09:00')).toEqual({
      year: 2027,
      month: 3,
      day: 21,
      hour: 5,
      minute: 24,
      second: 30,
    });
    expect(intlTimezoneAdapter.toTimezone('2027-03-21 00:00', '+09:00').getTime()).toBe(Date.UTC(2027, 2, 20, 15));
    expect(intlTimezoneAdapter.toTimezone('2027-03-21 00:00:00', '-05:30').getTime()).toBe(Date.UTC(2027, 2, 21, 5, 30));
  });

  it('reads and writes zone names, through daylight saving', () => {
    expect(intlTimezoneAdapter.toTimezone('2027-03-14 03:00', 'America/Chicago').getTime()).toBe(Date.UTC(2027, 2, 14, 8));
    expect(intlTimezoneAdapter.toTimezone('2027-03-13 00:00', 'America/Chicago').getTime()).toBe(Date.UTC(2027, 2, 13, 6));
    expect(intlTimezoneAdapter.fromTimezone(new Date(Date.UTC(2027, 2, 29, 0, 30)), 'Australia/Sydney')).toMatchObject({
      year: 2027,
      month: 3,
      day: 29,
      hour: 11,
      minute: 30,
    });
  });
});
