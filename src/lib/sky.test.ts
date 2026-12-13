import { describe, expect, it } from 'vitest';
import { PALETTE_IDS, colorDistance, contrast, hasDayColors, luminance, skyColor, tileSky, type PaletteId } from './sky';
import { phaseOf, sunAt } from './sun';

// Real skies: nine latitudes, four seasons, every ten minutes of the day.
const LATS = [-66, -50, -35, -20, 0, 20, 35, 50, 66];
const DATES = [Date.UTC(2026, 2, 20), Date.UTC(2026, 5, 21), Date.UTC(2026, 8, 22), Date.UTC(2026, 11, 21)];
const MIN = 60_000;

function* moments() {
  for (const lat of LATS) for (const t0 of DATES) for (let t = t0; t < t0 + 1440 * MIN; t += 10 * MIN) yield { lat, t };
}

// Hour labels are ordinary-size text, so WCAG AA asks for 4.5:1 and AAA for 7:1.
const required = (id: PaletteId) => (id === 'contrast' ? 7 : 4.5);

describe('colour maths', () => {
  it('gives WCAG luminance for black, white and grey', () => {
    expect(luminance([0, 0, 0])).toBeCloseTo(0, 4);
    expect(luminance([1, 0, 0])).toBeCloseTo(1, 3);
    expect(contrast(1, 0)).toBeCloseTo(21, 1);
  });
});

describe('parts of the day', () => {
  // Tokyo, 20 March 2026 (UTC+9): sunrise about 5:45, sunset about 17:55.
  const at = (h: number, m = 0) => sunAt(Date.UTC(2026, 2, 19, h - 9 + 24, m), 35.69, 139.69);
  it('names each part of a Tokyo day', () => {
    expect(phaseOf(at(2))).toBe('night');
    expect(phaseOf(at(5, 40))).toBe('dawn');
    expect(phaseOf(at(8, 30))).toBe('morning');
    expect(phaseOf(at(11, 45))).toBe('midday');
    expect(phaseOf(at(15))).toBe('afternoon');
    expect(phaseOf(at(18))).toBe('evening');
    expect(phaseOf(at(21))).toBe('night');
  });

  it('tracks progress through daylight from −1 to +1', () => {
    expect(at(11, 45).day).toBeCloseTo(0, 1);
    expect(at(5, 46).day).toBeLessThan(-0.95);
    expect(at(17, 52).day).toBeGreaterThan(0.95);
  });
});

describe('palettes', () => {
  for (const id of PALETTE_IDS) {
    for (const dark of [false, true]) {
      const theme = dark ? 'dark' : 'light';

      it(`${id} (${theme}) keeps hour labels readable everywhere, all year`, () => {
        let worst = Infinity;
        for (const { lat, t } of moments()) worst = Math.min(worst, skyColor(sunAt(t, lat, 0), dark, id).contrast);
        expect(worst).toBeGreaterThanOrEqual(required(id));
      });

      it(`${id} (${theme}) keeps strip tiles readable`, () => {
        let worst = Infinity;
        for (const { lat, t } of moments()) {
          const tile = tileSky((x) => sunAt(x, lat, 0), t, dark, id);
          // Below AA the tile must ask for a halo behind its lettering.
          if (tile.contrast < 4.5) expect(tile.halo).toBe(true);
          worst = Math.min(worst, tile.contrast);
        }
        // A tile shows a little before and after now, so around sunrise its lettering can sit
        // over both darker and lighter colour. Even there, without the halo, it stays above 2.5:1.
        expect(worst).toBeGreaterThanOrEqual(id === 'contrast' ? 7 : 2.5);
      }, 20_000);

      it(`${id} (${theme}) makes night darker than midday`, () => {
        const night = skyColor(sunAt(Date.UTC(2026, 2, 20, 0), 35, 0), dark, id).l;
        const day = skyColor(sunAt(Date.UTC(2026, 2, 20, 12), 35, 0), dark, id).l;
        expect(day - night).toBeGreaterThan(0.15);
      });
    }
  }

  it('gives morning, midday and afternoon their own colours in the themed palettes', () => {
    const c = (h: number, id: PaletteId) => skyColor(sunAt(Date.UTC(2026, 2, 20, h), 35, 0), false, id);
    for (const id of PALETTE_IDS.filter(hasDayColors)) {
      expect(colorDistance(c(8, id), c(12, id))).toBeGreaterThan(0.02);
      expect(colorDistance(c(12, id), c(16, id))).toBeGreaterThan(0.02);
    }
  });

  it('gets lighter steadily from night to day in the colour-blind and grayscale palettes', () => {
    // Lightness alone must tell the time of day, so it never dips on the way up.
    for (const id of ['colorblind', 'mono'] as const) {
      for (const dark of [false, true]) {
        let prev = 0;
        for (let e = -30; e <= 70; e += 0.25) {
          const l = skyColor({ elev: e, rising: true, day: -0.5 }, dark, id).l;
          expect(l).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = l;
        }
      }
    }
  });
});
