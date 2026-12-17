import { beforeAll, describe, expect, it } from 'vitest';
import data from './data/cities.json';
import { isZoneName, nearestCity, normalize, search, setCatalog } from './catalog';

beforeAll(() => {
  setCatalog(data as unknown as Parameters<typeof setCatalog>[0]);
});

describe('place search', () => {
  it('finds the default places', () => {
    expect(search('honolulu')[0]).toMatchObject({ name: 'Honolulu', tz: 'Pacific/Honolulu' });
    expect(search('austin tx')[0]).toMatchObject({ name: 'Austin', tz: 'America/Chicago', subtitle: 'Texas, United States' });
    expect(search('newport beach')[0]).toMatchObject({ name: 'Newport Beach', tz: 'America/Los_Angeles' });
    expect(search('tokyo')[0]).toMatchObject({ tz: 'Asia/Tokyo' });
    expect(search('singapore')[0]).toMatchObject({ tz: 'Asia/Singapore' });
    expect(search('sydney')[0]).toMatchObject({ tz: 'Australia/Sydney' });
  });

  it('finds places by state or country', () => {
    expect(search('louisiana')[0].tz).toBe('America/Chicago');
    expect(search('japan')[0].name).toBe('Tokyo');
  });

  it('understands time-zone abbreviations', () => {
    expect(search('EST')[0]).toMatchObject({ kind: 'zone', tz: 'America/New_York' });
    expect(search('utc')[0]).toMatchObject({ kind: 'zone', tz: 'UTC' });
    expect(search('jst')[0].tz).toBe('Asia/Tokyo');
  });

  it('ignores accents and case', () => {
    expect(search('SAO PAULO')[0].tz).toBe('America/Sao_Paulo');
    expect(search('zürich')[0].tz).toBe('Europe/Zurich');
  });

  it('returns nothing for nonsense', () => {
    expect(search('qqqzzzx')).toEqual([]);
    expect(search('   ')).toEqual([]);
  });
});

describe('typing without special letters', () => {
  it('matches letters that have no separate accent', () => {
    expect(normalize('Łódź')).toBe('lodz');
    expect(normalize('Tromsø')).toBe('tromso');
    expect(normalize('Straße')).toBe('strasse');
    expect(search('lodz')[0]?.name).toBe('Łódź');
  });

  it('finds places by their IANA time zone name', () => {
    expect(search('Asia/Tokyo')[0]?.tz).toBe('Asia/Tokyo');
    expect(search('America/New_York')[0]?.tz).toBe('America/New_York');
  });
});

describe('placing a point on the map', () => {
  it('finds the country and state of the nearest city', () => {
    expect(nearestCity(30.45, -91.19)).toEqual({ cc: 'US', region: 'Louisiana', regionAbbr: 'LA' });
    expect(nearestCity(21.31, -157.86)).toMatchObject({ cc: 'US', regionAbbr: 'HI' });
    expect(nearestCity(-33.87, 151.21)).toMatchObject({ cc: 'AU', region: 'New South Wales' });
    expect(nearestCity(1.29, 103.85)?.cc).toBe('SG');
    expect(nearestCity(35.69, 139.69)?.cc).toBe('JP');
  });

  it('places nothing far out at sea', () => {
    expect(nearestCity(0, -140)).toBeNull();
  });

  it('tells time zones from places', () => {
    expect(isZoneName('Eastern Time')).toBe(true);
    expect(isZoneName('UTC')).toBe(true);
    expect(isZoneName('Austin')).toBe(false);
  });
});
