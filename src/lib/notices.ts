// What the strip says about a place beyond its time and weather: clocks about to change there, and
// public holidays. Plain wording only; the clock changes come from time.ts, holidays from holidays.ts.

import {
  HOUR,
  LONG_MONTHS,
  LONG_WEEKDAYS,
  MINUTE,
  WEEKDAYS,
  clockChangeNear,
  formatTime,
  offsetMinutes,
  sameYMD,
  ymdOf,
  zonedParts,
} from './time';

interface Named {
  name: string;
  tz: string;
}

/** Zones that change on the same night do so within this long of each other. */
const SETTLE = 12 * HOUR;

export interface ClockNotice {
  /** For the tile: "+1h Sun", "−1h today". */
  short: string;
  /** Clocks go forward (they lose an hour) rather than back. */
  forward: boolean;
  /** Sentences for the tooltip. */
  lines: string[];
}

/** "1 hour", "2 hours", "30 minutes", "1 hour 30 minutes" */
export function hoursText(minutes: number): string {
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m || !h) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  return parts.join(' ');
}

/** "1h", "30m", "1h 30m" */
function shortAmount(minutes: number): string {
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
}

/** "10 hours ahead of UTC", "5 hours behind Tokyo", "the same time as UTC" */
function gapText(gap: number, home: string): string {
  if (gap === 0) return `the same time as ${home}`;
  return `${hoursText(gap)} ${gap > 0 ? 'ahead of' : 'behind'} ${home}`;
}

/** How the gap was before, said as briefly as the sentence allows: "11", "10 hours 30 minutes", "1 hour ahead". */
function previousGap(before: number, after: number): string {
  if (before && after && Math.sign(before) === Math.sign(after)) {
    return before % 60 === 0 && after % 60 === 0 ? String(Math.abs(before) / 60) : hoursText(before);
  }
  return before === 0 ? 'the same time' : `${hoursText(before)} ${before > 0 ? 'ahead' : 'behind'}`;
}

/**
 * The notice for clocks changing in `place` around instant `t`: from six days before the change until
 * the end of the day it happens. The tooltip also says how the gap to `home` changes, if it does.
 */
export function clockNotice(place: Named, home: Named | null, t: number, hour12: boolean): ClockNotice | null {
  const c = clockChangeNear(place.tz, t);
  if (!c) return null;
  const forward = c.after > c.before;
  const verb = forward ? 'forward' : 'back';
  const amount = hoursText(c.after - c.before);
  // The moment of the change as the clocks read just before it: "2:00 am", when they jump to 3:00.
  const wall = new Date(c.at + c.before * MINUTE);
  const clock = formatTime({ h: wall.getUTCHours(), min: wall.getUTCMinutes() }, hour12);
  const when = clock.period ? `${clock.main} ${clock.period}` : clock.main;
  const day = zonedParts(place.tz, c.at);
  const today = sameYMD(day, ymdOf(place.tz, t));
  const past = c.at <= t;

  const lines = [
    past
      ? `Clocks went ${verb} ${amount} at ${when} today.`
      : today
        ? `Clocks go ${verb} ${amount} at ${when} today.`
        : `Clocks go ${verb} ${amount} on ${LONG_WEEKDAYS[day.wd]}, ${LONG_MONTHS[day.m - 1]} ${day.d} at ${when}.`,
  ];
  if (home) {
    // Home's clocks may change the same night, a few hours apart (Austin and Newport Beach), or it
    // may be this very place: then the gap ends up as it was, and isn't worth a line. So compare it
    // half a day either side of the change, not just across it.
    const before = c.before - offsetMinutes(home.tz, c.at - SETTLE);
    const after = c.after - offsetMinutes(home.tz, c.at + SETTLE);
    if (before !== after) {
      const now = gapText(after, home.name);
      const was = previousGap(before, after);
      lines.push(past ? `${place.name} is now ${now}, not ${was}.` : `After that, ${place.name} is ${now}, not ${was}.`);
    }
  }
  return {
    short: `${forward ? '+' : '−'}${shortAmount(c.after - c.before)} ${today ? 'today' : WEEKDAYS[day.wd]}`,
    forward,
    lines,
  };
}

/** "Easter Monday, a public holiday"; "Good Friday and Prince Kuhio Day, public holidays". Null for none. */
export function holidayText(names: readonly string[]): string | null {
  const list = [...new Set(names)];
  if (!list.length) return null;
  if (list.length === 1) return `${list[0]}, a public holiday`;
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}, public holidays`;
}
