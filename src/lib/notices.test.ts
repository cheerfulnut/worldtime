import { describe, expect, it } from 'vitest';
import { clockNotice, holidayText, hoursText } from './notices';

const UTC = { name: 'UTC', tz: 'UTC' };
const SYDNEY = { name: 'Sydney', tz: 'Australia/Sydney' };
const LOUISIANA = { name: 'Louisiana', tz: 'America/Chicago' };
const AUSTIN = { name: 'Austin', tz: 'America/Chicago' };
const NEWPORT = { name: 'Newport Beach', tz: 'America/Los_Angeles' };

describe('clock change notices', () => {
  it('warns of clocks going back, with the new gap to home', () => {
    // Monday 29 March 2027, 11:30 am in Sydney.
    expect(clockNotice(SYDNEY, UTC, Date.UTC(2027, 2, 29, 0, 30), true)).toEqual({
      short: '−1h Sun',
      forward: false,
      lines: ['Clocks go back 1 hour on Sunday, April 4 at 3:00 am.', 'After that, Sydney is 10 hours ahead of UTC, not 11.'],
    });
  });

  it('warns of clocks going forward, in 24-hour time', () => {
    // Friday 12 March 2027, 9:00 am in Louisiana.
    expect(clockNotice(LOUISIANA, UTC, Date.UTC(2027, 2, 12, 15), false)).toEqual({
      short: '+1h Sun',
      forward: true,
      lines: ['Clocks go forward 1 hour on Sunday, March 14 at 02:00.', 'After that, Louisiana is 5 hours behind UTC, not 6.'],
    });
  });

  it('says "today" on the day itself, before and after the change', () => {
    // 1:00 am, then 10:00 am, on Sunday 4 April in Sydney.
    const before = clockNotice(SYDNEY, UTC, Date.UTC(2027, 3, 3, 14), true);
    expect(before?.short).toBe('−1h today');
    expect(before?.lines).toEqual(['Clocks go back 1 hour at 3:00 am today.', 'After that, Sydney is 10 hours ahead of UTC, not 11.']);
    const after = clockNotice(SYDNEY, UTC, Date.UTC(2027, 3, 4, 0), true);
    expect(after?.short).toBe('−1h today');
    expect(after?.lines).toEqual(['Clocks went back 1 hour at 3:00 am today.', 'Sydney is now 10 hours ahead of UTC, not 11.']);
  });

  it('leaves out the gap when home changes the same night', () => {
    const t = Date.UTC(2027, 2, 12, 15);
    expect(clockNotice(LOUISIANA, AUSTIN, t, true)?.lines).toEqual(['Clocks go forward 1 hour on Sunday, March 14 at 2:00 am.']);
    // Two hours apart (2:00 am in each zone), but the gap is the same once both have changed.
    expect(clockNotice(NEWPORT, AUSTIN, t, true)?.lines).toHaveLength(1);
    expect(clockNotice(UTC, SYDNEY, t, true)).toBeNull();
  });

  it('handles half-hour changes and changes at midnight', () => {
    const lordHowe = clockNotice({ name: 'Lord Howe Island', tz: 'Australia/Lord_Howe' }, SYDNEY, Date.UTC(2027, 2, 30), true);
    expect(lordHowe?.short).toBe('−30m Sun');
    // Sydney goes back a whole hour the same night, so the two end up half an hour apart.
    expect(lordHowe?.lines).toEqual([
      'Clocks go back 30 minutes on Sunday, April 4 at 2:00 am.',
      'After that, Lord Howe Island is 30 minutes ahead of Sydney, not the same time.',
    ]);
    const santiago = clockNotice({ name: 'Santiago', tz: 'America/Santiago' }, UTC, Date.UTC(2027, 8, 3), true);
    expect(santiago?.short).toBe('+1h Sun');
    expect(santiago?.lines[0]).toBe('Clocks go forward 1 hour on Sunday, September 5 at 12:00 am.');
  });

  it('says nothing when no change is near', () => {
    expect(clockNotice(SYDNEY, UTC, Date.UTC(2027, 5, 1), true)).toBeNull();
    expect(clockNotice({ name: 'Honolulu', tz: 'Pacific/Honolulu' }, UTC, Date.UTC(2027, 2, 12), true)).toBeNull();
  });
});

describe('wording', () => {
  it('spells out lengths of time', () => {
    expect(hoursText(60)).toBe('1 hour');
    expect(hoursText(-600)).toBe('10 hours');
    expect(hoursText(30)).toBe('30 minutes');
    expect(hoursText(330)).toBe('5 hours 30 minutes');
  });

  it('names holidays', () => {
    expect(holidayText([])).toBeNull();
    expect(holidayText(['Easter Monday'])).toBe('Easter Monday, a public holiday');
    expect(holidayText(['Good Friday', 'Prince Kuhio Day'])).toBe('Good Friday and Prince Kuhio Day, public holidays');
    expect(holidayText(['A', 'B', 'C', 'A'])).toBe('A, B and C, public holidays');
  });
});
