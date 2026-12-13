import { describe, expect, it } from 'vitest';
import { DEFAULT_PLACES, orderPlaces } from './places';
import { offsetMinutes } from './time';

const WINTER = Date.UTC(2026, 11, 13, 3, 28);
const names = (list: { name: string }[]) => list.map((p) => p.name);
const off = (t: number) => (p: { tz: string }) => offsetMinutes(p.tz, t);

describe('orderPlaces', () => {
  it('keeps the arranged order when manual', () => {
    expect(names(orderPlaces(DEFAULT_PLACES, 'manual', off(WINTER)))).toEqual(names(DEFAULT_PLACES));
  });

  it('sorts west to east by offset, then by longitude', () => {
    expect(names(orderPlaces(DEFAULT_PLACES, 'west', off(WINTER)))).toEqual([
      'Honolulu',
      'Newport Beach',
      // Same zone: Austin (97.7°W) is west of Louisiana (91.2°W).
      'Austin',
      'Louisiana',
      'UTC',
      'Singapore',
      'Tokyo',
      'Sydney',
    ]);
  });

  it('sorts east to west as the exact reverse', () => {
    const west = names(orderPlaces(DEFAULT_PLACES, 'west', off(WINTER)));
    expect(names(orderPlaces(DEFAULT_PLACES, 'east', off(WINTER)))).toEqual([...west].reverse());
  });

  it('keeps the arranged order for ties without coordinates', () => {
    const list = [
      { name: 'B', tz: 'UTC', lon: null },
      { name: 'A', tz: 'Etc/UTC', lon: null },
    ];
    expect(names(orderPlaces(list, 'west', off(WINTER)))).toEqual(['B', 'A']);
    expect(names(orderPlaces(list, 'east', off(WINTER)))).toEqual(['B', 'A']);
  });

  it('follows daylight saving', () => {
    // In January Sydney (UTC+11) is ahead of Brisbane (UTC+10); in July both are UTC+10, so
    // longitude decides and Brisbane (153.0°E) comes after Sydney (151.2°E).
    const list = [
      { name: 'Brisbane', tz: 'Australia/Brisbane', lon: 153.03 },
      { name: 'Sydney', tz: 'Australia/Sydney', lon: 151.21 },
    ];
    expect(names(orderPlaces(list, 'west', off(Date.UTC(2026, 0, 15))))).toEqual(['Brisbane', 'Sydney']);
    expect(names(orderPlaces(list, 'west', off(Date.UTC(2026, 6, 15))))).toEqual(['Sydney', 'Brisbane']);
  });

  it('does not change the list it was given', () => {
    const list = [...DEFAULT_PLACES];
    orderPlaces(list, 'west', off(WINTER));
    expect(list).toEqual(DEFAULT_PLACES);
  });
});
