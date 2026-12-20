import { describe, expect, it } from 'vitest';
import { bestGrid, findScreen, intoRows, sanitizeSavedScreen, saveScreen, screenPlace } from './screens';

const area = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const screen = (name: string, x: number, y: number, width: number, height: number) => ({
  name,
  ...area(x, y, width, height),
  work: area(x, y, width, height),
});
const laptop = screen('\\\\.\\DISPLAY1', 0, 0, 1920, 1080);
const tiny = screen('\\\\.\\DISPLAY2', 300, 1080, 1280, 400);

describe('findScreen', () => {
  const saved = saveScreen(tiny);

  it('remembers only what identifies the monitor', () => {
    expect(saved).toEqual({ name: '\\\\.\\DISPLAY2', width: 1280, height: 400 });
  });

  it('finds the monitor again, wherever it now stands', () => {
    expect(findScreen(saved, [laptop, { ...tiny, x: -1280, y: 0 }])?.x).toBe(-1280);
  });

  it('finds it after Windows renames it, or it is turned on its side', () => {
    expect(findScreen(saved, [laptop, { ...tiny, name: '\\\\.\\DISPLAY5' }])?.width).toBe(1280);
    expect(findScreen(saved, [laptop, { ...tiny, width: 400, height: 1280 }])?.height).toBe(1280);
  });

  it('never settles for another monitor, even one that took over its name', () => {
    expect(findScreen(saved, [laptop])).toBeNull();
    expect(findScreen(saved, [{ ...laptop, name: tiny.name }])).toBeNull();
    expect(findScreen(null, [laptop, tiny])).toBeNull();
  });

  it('tells twins apart by name', () => {
    const twin = { ...tiny, name: '\\\\.\\DISPLAY3', x: 2000 };
    expect(findScreen(saveScreen(twin), [tiny, twin])).toBe(twin);
  });
});

describe('sanitizeSavedScreen', () => {
  it('keeps a sound entry and drops anything else', () => {
    expect(sanitizeSavedScreen({ ...tiny, extra: 1 })).toEqual(saveScreen(tiny));
    for (const bad of [null, 'x', {}, { name: 'a', width: 0, height: 5 }, { name: 'a', width: 1.5, height: 5 }, { name: 1, width: 5, height: 5 }]) {
      expect(sanitizeSavedScreen(bad)).toBeNull();
    }
  });
});

describe('screenPlace', () => {
  it('describes each monitor by where it stands', () => {
    const all = [laptop, tiny];
    expect(screenPlace(laptop, all)).toBe('Main screen');
    expect(screenPlace(tiny, all)).toBe('Below main');
    expect(screenPlace(area(978, -1440, 2560, 1440), all)).toBe('Above main');
    expect(screenPlace(area(1920, 400, 1280, 400), all)).toBe('Right of main');
    expect(screenPlace(area(-1280, 900, 1280, 400), all)).toBe('Left of main');
  });
});

describe('bestGrid', () => {
  const grid = (count: number, w: number, h: number) => bestGrid(count, w, h, 8, 3.2, 2);

  it('uses two rows of seven places on a 1280 × 400 screen, and one column on its side', () => {
    expect(grid(7, 1280, 400).rows).toEqual([4, 3]);
    expect(grid(7, 400, 1280).rows).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  it('places every tile, and each fits', () => {
    for (const [w, h] of [[1280, 400], [400, 1280], [1067, 333], [1920, 1080]]) {
      for (let count = 1; count <= 40; count++) {
        const { rows, size } = grid(count, w, h);
        expect(rows.reduce((a, b) => a + b, 0)).toBe(count);
        expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1);
        expect(Math.max(...rows) * (size * 3.2 + 8) - 8).toBeLessThanOrEqual(w + 1e-6);
        expect(rows.length * (size * 2 + 8) - 8).toBeLessThanOrEqual(h + 1e-6);
      }
    }
  });

  it('copes with nothing to show, or no room', () => {
    expect(grid(0, 1280, 400)).toEqual({ rows: [], size: 0 });
    expect(grid(3, 0, 0)).toEqual({ rows: [], size: 0 });
  });
});

describe('intoRows', () => {
  it('splits in order', () => {
    expect(intoRows([1, 2, 3, 4, 5, 6, 7], [4, 3])).toEqual([[1, 2, 3, 4], [5, 6, 7]]);
  });
});
