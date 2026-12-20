// Colours for every moment of the day: night -> dawn -> morning -> midday -> afternoon ->
// evening -> night. Near the horizon the colour follows the sun's height (twilight, sunrise
// glow); once the sun is up it follows the sun's progress across the sky, so morning, midday
// and afternoon each have their own look.
//
// Blends run in OKLab so they stay smooth, and the lettering on every colour is picked by
// measured WCAG contrast rather than by eye.

import { phaseOf, type Phase, type Sun } from './sun';

type LCH = [l: number, c: number, h: number];
type Lab = [l: number, a: number, b: number];

/** A colour by the sun's height: `rise` on the way up, `set` on the way down. */
interface Stop {
  e: number;
  rise: LCH;
  set: LCH;
}
/** A colour by progress through daylight: −1 sunrise, 0 solar noon, +1 sunset. */
interface DayStop {
  d: number;
  c: LCH;
}
interface Variant {
  stops: Stop[];
  /** Daytime colours by the sun's progress. Without them, colour follows height alone. */
  day?: DayStop[];
}

export type PaletteId =
  | 'sky'
  | 'daylight'
  | 'sunset'
  | 'ocean'
  | 'lavender'
  | 'vivid'
  | 'garden'
  | 'blossom'
  | 'porcelain'
  | 'coffee'
  | 'maple'
  | 'sherbet'
  | 'soft'
  | 'contrast'
  | 'colorblind'
  | 'mono';

interface Palette {
  label: string;
  hint: string;
  group: 'theme' | 'gentle' | 'access';
  /** Dark lettering used on pale colours. */
  ink: LCH;
  light: Variant;
  dark: Variant;
  /** Strip tiles show a single colour rather than a slice of the day (for High contrast). */
  solidTiles?: boolean;
}

const s = (e: number, rise: LCH, set: LCH = rise): Stop => ({ e, rise, set });
const d = (d: number, c: LCH): DayStop => ({ d, c });

/** The dark-theme take on a palette: days dimmed so they don't glare, nights a shade deeper. */
function forDark(v: Variant): Variant {
  const f = ([l, c, h]: LCH): LCH => [0.9 * l - 0.065, c * 0.85, h];
  return {
    stops: v.stops.map((x) => ({ e: x.e, rise: f(x.rise), set: f(x.set) })),
    day: v.day?.map((x) => ({ d: x.d, c: f(x.c) })),
  };
}

/**
 * A gentle take on a palette for the light theme: nights as pale as Soft's and calmer colours, so
 * night and day sit close together. White stays white, and the darker a colour is the more it lifts.
 */
function gentle(v: Variant): Variant {
  const f = ([l, c, h]: LCH): LCH => [0.98 - 0.4 * (0.98 - l), c * 0.8, h];
  return {
    stops: v.stops.map((x) => ({ e: x.e, rise: f(x.rise), set: f(x.set) })),
    day: v.day?.map((x) => ({ d: x.d, c: f(x.c) })),
  };
}

const INK: LCH = [0.27, 0.03, 265];

const daylight: Variant = {
  stops: [
    s(-18, [0.44, 0.085, 270]),
    s(-12, [0.47, 0.09, 268]),
    s(-6, [0.56, 0.1, 262], [0.54, 0.1, 290]),
    s(-2, [0.7, 0.09, 350], [0.66, 0.11, 335]),
    s(1, [0.8, 0.1, 42], [0.74, 0.13, 35]),
    s(5, [0.86, 0.09, 70], [0.81, 0.11, 55]),
    s(10, [0.92, 0.06, 88], [0.88, 0.08, 70]),
  ],
  day: [
    d(-1, [0.86, 0.09, 70]),
    d(-0.6, [0.95, 0.03, 92]),
    d(-0.3, [0.9, 0.05, 228]),
    d(0, [0.86, 0.075, 234]),
    d(0.3, [0.89, 0.055, 228]),
    d(0.6, [0.95, 0.035, 88]),
    d(1, [0.84, 0.11, 60]),
  ],
};

const sunset: Variant = {
  stops: [
    s(-18, [0.42, 0.075, 322]),
    s(-12, [0.45, 0.085, 326]),
    s(-6, [0.55, 0.1, 342], [0.52, 0.11, 332]),
    s(-2, [0.68, 0.12, 10], [0.64, 0.14, 20]),
    s(1, [0.78, 0.12, 40], [0.72, 0.15, 38]),
    s(5, [0.85, 0.11, 60], [0.8, 0.13, 52]),
    s(10, [0.9, 0.09, 75], [0.86, 0.11, 66]),
  ],
  day: [
    d(-1, [0.85, 0.11, 60]),
    d(-0.5, [0.93, 0.07, 80]),
    d(0, [0.96, 0.08, 98]),
    d(0.5, [0.91, 0.1, 78]),
    d(1, [0.8, 0.13, 52]),
  ],
};

const ocean: Variant = {
  stops: [
    s(-18, [0.42, 0.07, 235]),
    s(-12, [0.45, 0.075, 232]),
    s(-6, [0.54, 0.08, 250], [0.52, 0.085, 272]),
    s(-2, [0.68, 0.07, 300], [0.65, 0.08, 322]),
    s(1, [0.8, 0.07, 22], [0.76, 0.09, 30]),
    s(5, [0.87, 0.06, 70], [0.84, 0.08, 60]),
    s(10, [0.91, 0.045, 150], [0.89, 0.05, 105]),
  ],
  day: [
    d(-1, [0.87, 0.06, 70]),
    d(-0.5, [0.93, 0.045, 172]),
    d(0, [0.88, 0.07, 198]),
    d(0.5, [0.92, 0.05, 182]),
    d(1, [0.84, 0.08, 60]),
  ],
};

const lavender: Variant = {
  stops: [
    s(-18, [0.47, 0.09, 295]),
    s(-12, [0.5, 0.095, 298]),
    s(-6, [0.6, 0.1, 310], [0.58, 0.1, 322]),
    s(-2, [0.74, 0.09, 345], [0.71, 0.1, 355]),
    s(1, [0.84, 0.07, 15], [0.8, 0.09, 20]),
    s(5, [0.9, 0.05, 40], [0.87, 0.065, 35]),
    s(10, [0.93, 0.035, 45], [0.91, 0.045, 38]),
  ],
  day: [
    d(-1, [0.9, 0.05, 40]),
    d(-0.5, [0.95, 0.03, 20]),
    d(0, [0.955, 0.03, 300]),
    d(0.5, [0.945, 0.035, 12]),
    d(1, [0.87, 0.065, 35]),
  ],
};

const vivid: Variant = {
  stops: [
    s(-18, [0.42, 0.13, 275]),
    s(-12, [0.45, 0.14, 278]),
    s(-6, [0.52, 0.17, 298], [0.5, 0.17, 305]),
    s(-2, [0.64, 0.19, 350], [0.6, 0.2, 5]),
    s(1, [0.74, 0.17, 32], [0.68, 0.19, 35]),
    s(5, [0.83, 0.16, 65], [0.76, 0.17, 50]),
    s(10, [0.9, 0.15, 92], [0.84, 0.16, 72]),
  ],
  day: [
    d(-1, [0.83, 0.16, 65]),
    d(-0.55, [0.92, 0.16, 100]),
    d(-0.28, [0.96, 0.03, 120]),
    d(0, [0.84, 0.11, 225]),
    d(0.28, [0.96, 0.03, 100]),
    d(0.55, [0.88, 0.15, 82]),
    d(1, [0.76, 0.17, 50]),
  ],
};

const garden: Variant = {
  stops: [
    s(-18, [0.5, 0.052, 158]),
    s(-12, [0.525, 0.056, 156]),
    s(-6, [0.59, 0.058, 150], [0.58, 0.06, 145]),
    s(-2, [0.7, 0.055, 120], [0.68, 0.065, 105]),
    s(1, [0.81, 0.075, 85], [0.78, 0.09, 75]),
    s(5, [0.88, 0.08, 95], [0.85, 0.09, 88]),
    s(10, [0.92, 0.07, 110], [0.9, 0.08, 108]),
  ],
  day: [
    d(-1, [0.88, 0.08, 95]),
    d(-0.5, [0.94, 0.06, 118]),
    d(0, [0.96, 0.04, 138]),
    d(0.5, [0.925, 0.07, 125]),
    d(1, [0.85, 0.09, 88]),
  ],
};

const blossom: Variant = {
  stops: [
    s(-18, [0.52, 0.068, 358]),
    s(-12, [0.545, 0.072, 0]),
    s(-6, [0.61, 0.08, 2], [0.6, 0.085, 5]),
    s(-2, [0.72, 0.085, 5], [0.7, 0.095, 8]),
    s(1, [0.82, 0.075, 10], [0.8, 0.085, 12]),
    s(5, [0.89, 0.05, 12], [0.87, 0.06, 14]),
    s(10, [0.93, 0.035, 10], [0.92, 0.04, 12]),
  ],
  day: [
    d(-1, [0.89, 0.05, 12]),
    d(-0.5, [0.93, 0.042, 6]),
    d(0, [0.965, 0.02, 15]),
    d(0.5, [0.92, 0.052, 2]),
    d(1, [0.87, 0.06, 14]),
  ],
};

const porcelain: Variant = {
  stops: [
    s(-18, [0.49, 0.09, 260]),
    s(-12, [0.515, 0.093, 258]),
    s(-6, [0.585, 0.094, 255]),
    s(-2, [0.69, 0.085, 250]),
    s(1, [0.8, 0.06, 246]),
    s(5, [0.87, 0.042, 243]),
    s(10, [0.915, 0.03, 240]),
  ],
  day: [
    d(-1, [0.87, 0.042, 243]),
    d(-0.5, [0.945, 0.02, 238]),
    d(0, [0.98, 0.006, 230]),
    d(0.5, [0.945, 0.024, 250]),
    d(1, [0.86, 0.045, 250]),
  ],
};

const coffee: Variant = {
  stops: [
    s(-18, [0.475, 0.036, 52]),
    s(-12, [0.5, 0.04, 53]),
    s(-6, [0.57, 0.048, 55], [0.56, 0.053, 50]),
    s(-2, [0.67, 0.06, 58], [0.65, 0.07, 50]),
    s(1, [0.78, 0.065, 65], [0.75, 0.075, 58]),
    s(5, [0.86, 0.055, 74], [0.84, 0.06, 68]),
    s(10, [0.91, 0.04, 80], [0.895, 0.045, 76]),
  ],
  day: [
    d(-1, [0.86, 0.055, 74]),
    d(-0.5, [0.935, 0.03, 84]),
    d(0, [0.97, 0.015, 90]),
    d(0.5, [0.93, 0.036, 78]),
    d(1, [0.84, 0.06, 68]),
  ],
};

const maple: Variant = {
  stops: [
    s(-18, [0.48, 0.032, 245]),
    s(-12, [0.505, 0.032, 248]),
    s(-6, [0.575, 0.04, 20], [0.56, 0.065, 30]),
    s(-2, [0.67, 0.1, 45], [0.62, 0.14, 32]),
    s(1, [0.77, 0.12, 55], [0.71, 0.15, 42]),
    s(5, [0.84, 0.115, 72], [0.79, 0.135, 58]),
    s(10, [0.89, 0.1, 84], [0.85, 0.115, 72]),
  ],
  day: [
    d(-1, [0.84, 0.115, 72]),
    d(-0.5, [0.92, 0.08, 90]),
    d(0, [0.95, 0.065, 98]),
    d(0.5, [0.9, 0.1, 82]),
    d(1, [0.79, 0.135, 58]),
  ],
};

const sherbet: Variant = {
  stops: [
    s(-18, [0.53, 0.088, 277]),
    s(-12, [0.555, 0.093, 282]),
    s(-6, [0.62, 0.1, 320], [0.6, 0.11, 340]),
    s(-2, [0.75, 0.11, 0], [0.72, 0.13, 5]),
    s(1, [0.84, 0.1, 35], [0.81, 0.115, 28]),
    s(5, [0.9, 0.09, 65], [0.87, 0.1, 50]),
    s(10, [0.93, 0.08, 110], [0.91, 0.09, 75]),
  ],
  day: [
    d(-1, [0.9, 0.09, 65]),
    d(-0.6, [0.93, 0.075, 155]),
    d(0, [0.96, 0.085, 102]),
    d(0.5, [0.92, 0.075, 55]),
    d(1, [0.87, 0.1, 50]),
  ],
};

const PALETTES: Record<PaletteId, Palette> = {
  sky: {
    label: 'Sky',
    hint: 'Soft blues at night, cream by day',
    group: 'theme',
    ink: INK,
    light: {
      stops: [
        s(-18, [0.5, 0.055, 268]),
        s(-12, [0.525, 0.06, 272], [0.52, 0.06, 276]),
        s(-6, [0.585, 0.07, 290], [0.57, 0.075, 300]),
        s(-2, [0.7, 0.07, 335], [0.685, 0.08, 350]),
        s(1, [0.82, 0.07, 52], [0.795, 0.085, 40]),
        s(5, [0.895, 0.06, 80], [0.88, 0.07, 66]),
        s(10, [0.94, 0.045, 90], [0.93, 0.05, 82]),
      ],
      day: [
        d(-1, [0.895, 0.06, 80]),
        d(-0.5, [0.955, 0.038, 90]),
        d(0, [0.975, 0.024, 98]),
        d(0.5, [0.955, 0.045, 84]),
        d(1, [0.88, 0.07, 66]),
      ],
    },
    dark: {
      stops: [
        s(-18, [0.375, 0.045, 270]),
        s(-12, [0.395, 0.05, 274], [0.39, 0.05, 278]),
        s(-6, [0.445, 0.06, 292], [0.435, 0.065, 302]),
        s(-2, [0.53, 0.07, 332], [0.52, 0.078, 347]),
        s(1, [0.63, 0.075, 48], [0.61, 0.085, 36]),
        s(5, [0.72, 0.065, 70], [0.705, 0.075, 58]),
        s(10, [0.77, 0.05, 74], [0.76, 0.055, 68]),
      ],
      day: [
        d(-1, [0.72, 0.065, 70]),
        d(-0.5, [0.785, 0.045, 78]),
        d(0, [0.815, 0.032, 82]),
        d(0.5, [0.785, 0.05, 72]),
        d(1, [0.705, 0.075, 58]),
      ],
    },
  },
  daylight: {
    label: 'Daylight',
    hint: 'Blue midday sky, indigo nights',
    group: 'theme',
    ink: INK,
    light: daylight,
    dark: forDark(daylight),
  },
  sunset: {
    label: 'Sunset',
    hint: 'Warm golds and coral, plum nights',
    group: 'theme',
    ink: INK,
    light: sunset,
    dark: forDark(sunset),
  },
  ocean: {
    label: 'Ocean',
    hint: 'Aqua days, deep-sea nights',
    group: 'theme',
    ink: INK,
    light: ocean,
    dark: forDark(ocean),
  },
  lavender: {
    label: 'Lavender',
    hint: 'Blush pinks and lilac',
    group: 'theme',
    ink: INK,
    light: lavender,
    dark: forDark(lavender),
  },
  vivid: {
    label: 'Vivid',
    hint: 'Bold color for each part of the day',
    group: 'theme',
    ink: INK,
    light: vivid,
    dark: forDark(vivid),
  },
  garden: {
    label: 'Garden',
    hint: 'Fresh greens, pale sage nights',
    group: 'gentle',
    ink: [0.27, 0.03, 160],
    light: gentle(garden),
    dark: forDark(garden),
  },
  blossom: {
    label: 'Blossom',
    hint: 'Cherry-blossom pinks, rose nights',
    group: 'gentle',
    ink: [0.27, 0.035, 0],
    light: gentle(blossom),
    dark: forDark(blossom),
  },
  porcelain: {
    label: 'Porcelain',
    hint: 'Only blue and white',
    group: 'gentle',
    ink: INK,
    light: gentle(porcelain),
    dark: forDark(porcelain),
  },
  coffee: {
    label: 'Coffee',
    hint: 'Cream days, latte nights',
    group: 'gentle',
    ink: [0.27, 0.03, 50],
    light: gentle(coffee),
    dark: forDark(coffee),
  },
  maple: {
    label: 'Maple',
    hint: 'Golden days, apricot dusk, misty nights',
    group: 'gentle',
    ink: [0.27, 0.03, 60],
    light: gentle(maple),
    dark: forDark(maple),
  },
  sherbet: {
    label: 'Sherbet',
    hint: 'Mint, lemon, peach and raspberry',
    group: 'gentle',
    ink: INK,
    light: gentle(sherbet),
    dark: forDark(sherbet),
  },
  soft: {
    label: 'Soft',
    hint: 'Pale pastels with the least glare',
    group: 'access',
    ink: INK,
    light: {
      stops: [
        s(-18, [0.79, 0.04, 270]),
        s(-12, [0.8, 0.045, 275]),
        s(-6, [0.83, 0.05, 295], [0.82, 0.055, 305]),
        s(-2, [0.87, 0.045, 340], [0.86, 0.05, 355]),
        s(1, [0.91, 0.045, 55], [0.9, 0.055, 45]),
        s(5, [0.945, 0.04, 82], [0.94, 0.045, 70]),
        s(12, [0.968, 0.028, 92]),
        s(30, [0.978, 0.018, 95]),
      ],
    },
    dark: {
      stops: [
        s(-18, [0.34, 0.03, 270]),
        s(-12, [0.355, 0.033, 275]),
        s(-6, [0.4, 0.04, 295], [0.395, 0.045, 305]),
        s(-2, [0.47, 0.045, 335], [0.465, 0.05, 350]),
        s(1, [0.66, 0.045, 55], [0.655, 0.05, 45]),
        s(5, [0.69, 0.04, 80], [0.685, 0.045, 70]),
        s(12, [0.71, 0.032, 88]),
        s(30, [0.72, 0.025, 92]),
      ],
    },
  },
  contrast: {
    label: 'High contrast',
    hint: 'Dark nights, bright days, for low vision',
    group: 'access',
    solidTiles: true,
    // Night and day meet in a clean step at sunrise/sunset (two stops at the same height):
    // any in-between shade would fall short of 7:1 with both white and black lettering.
    ink: [0.1, 0.01, 265],
    light: {
      stops: [
        s(-18, [0.2, 0.05, 265]),
        s(-6, [0.26, 0.08, 265]),
        s(-1, [0.4, 0.13, 260]),
        s(-1, [0.86, 0.11, 88]),
        s(6, [0.94, 0.1, 98]),
        s(30, [0.985, 0.055, 100]),
      ],
    },
    dark: {
      stops: [
        s(-18, [0.3, 0.09, 265]),
        s(-6, [0.33, 0.11, 265]),
        s(-1, [0.42, 0.14, 260]),
        s(-1, [0.85, 0.11, 88]),
        s(6, [0.91, 0.1, 98]),
        s(30, [0.94, 0.06, 100]),
      ],
    },
  },
  colorblind: {
    label: 'Color-blind friendly',
    hint: 'Blue, orange and yellow only',
    group: 'access',
    ink: [0.2, 0.02, 265],
    light: {
      stops: [
        s(-18, [0.46, 0.1, 255]),
        s(-8, [0.5, 0.11, 250]),
        s(-5, [0.54, 0.11, 245]),
        s(-3, [0.72, 0.1, 230]),
        s(0, [0.79, 0.12, 70]),
        s(4, [0.87, 0.1, 85]),
        s(12, [0.95, 0.06, 100]),
        s(30, [0.975, 0.035, 100]),
      ],
    },
    dark: {
      stops: [
        s(-18, [0.38, 0.09, 255]),
        s(-8, [0.41, 0.1, 250]),
        s(-5, [0.45, 0.1, 245]),
        s(-3, [0.66, 0.09, 230]),
        s(0, [0.72, 0.11, 70]),
        s(4, [0.77, 0.09, 85]),
        s(12, [0.8, 0.06, 100]),
        s(30, [0.82, 0.04, 100]),
      ],
    },
  },
  mono: {
    label: 'Grayscale',
    hint: 'Light and dark only, no color',
    group: 'access',
    ink: [0.2, 0, 0],
    light: {
      stops: [s(-18, [0.46, 0, 0]), s(-6, [0.52, 0, 0]), s(-3, [0.74, 0, 0]), s(3, [0.88, 0, 0]), s(12, [0.955, 0, 0]), s(30, [0.975, 0, 0])],
    },
    dark: {
      stops: [s(-18, [0.36, 0, 0]), s(-6, [0.4, 0, 0]), s(-3, [0.66, 0, 0]), s(3, [0.74, 0, 0]), s(12, [0.8, 0, 0]), s(30, [0.82, 0, 0])],
    },
  },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];
export const isPaletteId = (v: unknown): v is PaletteId => typeof v === 'string' && v in PALETTES;
export const paletteInfo = (id: PaletteId) => {
  const p = PALETTES[id];
  return { id, label: p.label, hint: p.hint, group: p.group };
};
/** Whether the palette changes colour through the daytime (not just at dawn and dusk). */
export const hasDayColors = (id: PaletteId) => !!PALETTES[id].light.day;

// --- Colour maths ---------------------------------------------------------------------------------

const toLab = ([L, C, H]: LCH): Lab => [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];

/** Relative luminance (WCAG) of an OKLCH colour, clipped to sRGB. */
export const luminance = (c: LCH): number => labLuminance(toLab(c));

function labLuminance([L, a, b]: Lab): number {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (v: number) => Math.min(1, Math.max(0, v));
  const r = clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

export const contrast = (y1: number, y2: number) => (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05);

const css = ([l, a, b]: Lab) => `oklab(${l.toFixed(3)} ${a.toFixed(4)} ${b.toFixed(4)})`;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix = (x: Lab, y: Lab, k: number): Lab => [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)];
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Blends run in OKLab, so two distant hues meet through a soft neutral instead of sweeping
// through the hues between them (blue to yellow would otherwise pass through green).
function byHeight(stops: Stop[], sun: Sun): Lab {
  const e = Math.max(stops[0].e, Math.min(stops[stops.length - 1].e, sun.elev));
  let i = 0;
  while (i < stops.length - 2 && e > stops[i + 1].e) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const k = (e - a.e) / (b.e - a.e);
  return mix(toLab(sun.rising ? a.rise : a.set), toLab(sun.rising ? b.rise : b.set), k);
}

function byProgress(stops: DayStop[], day: number): Lab {
  const x = Math.max(stops[0].d, Math.min(stops[stops.length - 1].d, day));
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1].d) i++;
  const a = stops[i];
  const b = stops[i + 1];
  return mix(toLab(a.c), toLab(b.c), (x - a.d) / (b.d - a.d));
}

/** Near the horizon colour follows the sun's height; from 10° up it follows its progress. */
function colorOf(v: Variant, sun: Sun): Lab {
  const low = byHeight(v.stops, sun);
  if (!v.day) return low;
  const w = smoothstep(2, 10, sun.elev);
  return w === 0 ? low : mix(low, byProgress(v.day, sun.day), w);
}

// --- Lettering ------------------------------------------------------------------------------------

const WHITE = '#ffffff';
/** Near-black, used only where neither white nor the palette's own ink reaches 4.5:1. */
const BLACK: LCH = [0.1, 0.01, 265];
const AA = 4.5;

interface Ink {
  /** Text colour that reads best. */
  ink: string;
  /** True when that text colour is white (a dark background). */
  inkLight: boolean;
  /** WCAG contrast ratio of the text on the background (the worst spot, for gradients). */
  contrast: number;
}

/** The lettering with the best worst-case contrast over the given background luminances. */
function pickInk(ys: number[], ink: LCH): Ink {
  const worst = (yt: number) => Math.min(...ys.map((y) => contrast(y, yt)));
  const onWhite = worst(1);
  let dark = ink;
  let onDark = worst(luminance(ink));
  if (Math.max(onWhite, onDark) < AA) {
    const onBlack = worst(luminance(BLACK));
    if (onBlack > onDark) {
      dark = BLACK;
      onDark = onBlack;
    }
  }
  const inkLight = onWhite >= onDark;
  return { ink: inkLight ? WHITE : css(toLab(dark)), inkLight, contrast: inkLight ? onWhite : onDark };
}

// --- Public API -----------------------------------------------------------------------------------

export interface SkyColor extends Ink {
  css: string;
  lab: Lab;
  /** OKLab lightness, 0–1. */
  l: number;
  /** WCAG relative luminance. */
  y: number;
}

export function skyColor(sun: Sun, dark: boolean, palette: PaletteId = 'sky'): SkyColor {
  const p = PALETTES[palette] ?? PALETTES.sky;
  const lab = colorOf(dark ? p.dark : p.light, sun);
  const y = labLuminance(lab);
  return { css: css(lab), lab, l: lab[0], y, ...pickInk([y], p.ink) };
}

/** Perceptual distance between two colours (OKLab ΔE). */
export const colorDistance = (x: SkyColor, y: SkyColor) =>
  Math.hypot(x.lab[0] - y.lab[0], x.lab[1] - y.lab[1], x.lab[2] - y.lab[2]);

/** A CSS gradient through the given colours, blended the same way as above. */
export const gradient = (colors: string[]) => `linear-gradient(to right in oklab, ${colors.join(', ')})`;

export interface TileSky extends Ink {
  /** CSS background: a slice of the day from a little before now (left) to a little after (right). */
  bg: string;
  phase: Phase;
  /** The tile spans a big change of light (around sunrise or sunset): give the lettering a halo. */
  halo: boolean;
}

const TILE_MINUTES = [-45, -20, 0, 20, 45];
/** How much of the change across that slice is shown (1 = all of it). Softened so text stays clear. */
const TILE_SPREAD = 0.6;

/** How a strip tile looks at instant `t`, given the sun at any instant for that place. */
export function tileSky(sunAt: (t: number) => Sun, t: number, dark: boolean, palette: PaletteId): TileSky {
  const p = PALETTES[palette] ?? PALETTES.sky;
  const now = skyColor(sunAt(t), dark, palette);
  const phase = phaseOf(sunAt(t));
  if (p.solidTiles) return { bg: now.css, ink: now.ink, inkLight: now.inkLight, contrast: now.contrast, phase, halo: false };
  const labs = TILE_MINUTES.map((m) =>
    m === 0 ? now.lab : mix(now.lab, skyColor(sunAt(t + m * 60_000), dark, palette).lab, TILE_SPREAD),
  );
  // The lettering sits over roughly the middle and right of the tile.
  const ink = pickInk(labs.slice(1).map(labLuminance), p.ink);
  return { bg: gradient(labs.map(css)), ...ink, phase, halo: ink.contrast < AA };
}

/** A gradient through one typical day, for the palette picker in Settings. */
export function paletteSwatch(id: PaletteId, dark: boolean, sunAt: (t: number) => Sun): string {
  const t0 = Date.UTC(2026, 2, 20, 0, 0);
  const stops: string[] = [];
  for (let i = 0; i <= 48; i += 1) stops.push(skyColor(sunAt(t0 + i * 1_800_000), dark, id).css);
  return gradient(stops);
}
