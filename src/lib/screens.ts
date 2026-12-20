// Which monitor the strip fills, and how its tiles are laid out there.
// Positions and sizes of monitors are in physical pixels, as Windows reports them.

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Screen extends Area {
  /** Windows' own name for it, such as "\\.\DISPLAY2". It can change when monitors are plugged in again. */
  name: string;
  /** The part not taken up by the taskbar. */
  work: Area;
}

/** A monitor remembered in the settings. */
export type SavedScreen = Pick<Screen, 'name' | 'width' | 'height'>;

export function saveScreen({ name, width, height }: SavedScreen): SavedScreen {
  return { name, width, height };
}

export function sanitizeSavedScreen(x: unknown): SavedScreen | null {
  if (!x || typeof x !== 'object') return null;
  const { name, width, height } = x as Record<string, unknown>;
  const size = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 100_000;
  if (typeof name !== 'string' || name.length > 200 || !size(width) || !size(height)) return null;
  return { name, width, height };
}

/**
 * The remembered monitor among those connected now, or null if it isn't there. Windows may have
 * renamed it, so its size settles it: a monitor of any other size is never filled by mistake.
 * (Turned on its side, it is still the same monitor.)
 */
export function findScreen<S extends SavedScreen>(saved: SavedScreen | null, screens: readonly S[]): S | null {
  if (!saved) return null;
  const same = screens.filter(
    (s) =>
      (s.width === saved.width && s.height === saved.height) || (s.width === saved.height && s.height === saved.width),
  );
  return same.find((s) => s.name === saved.name) ?? same[0] ?? null;
}

/** The main monitor's top left corner is always at 0, 0. */
const isMain = (s: Area) => s.x === 0 && s.y === 0;

/** Where a monitor stands, for telling it from the others: "Main screen", "Right of main"... */
export function screenPlace(screen: Area, screens: readonly Area[]): string {
  const main = screens.find(isMain);
  if (isMain(screen) || !main) return 'Main screen';
  const dx = screen.x + screen.width / 2 - main.width / 2;
  const dy = screen.y + screen.height / 2 - main.height / 2;
  // Beside it only if it lies past one of its sides; otherwise it is above or below.
  if (screen.x >= main.width || screen.x + screen.width <= 0) return dx > 0 ? 'Right of main' : 'Left of main';
  return dy > 0 ? 'Below main' : 'Above main';
}

export interface Grid {
  /** How many tiles are in each row, top to bottom. */
  rows: number[];
  /** The largest size (height of the clock's lettering) at which every tile fits. */
  size: number;
}

/**
 * Shares `count` tiles out over an area so that the lettering can be as large as possible.
 * `tileWidth` and `tileHeight` are the room one tile needs, as multiples of the lettering's size.
 */
export function bestGrid(
  count: number,
  width: number,
  height: number,
  gap: number,
  tileWidth: number,
  tileHeight: number,
): Grid {
  let best: Grid = { rows: [], size: 0 };
  for (let n = 1; n <= count; n++) {
    const most = Math.ceil(count / n);
    const w = (width - gap * (most - 1)) / most;
    const h = (height - gap * (n - 1)) / n;
    const size = Math.min(w / tileWidth, h / tileHeight);
    if (size <= best.size) continue;
    // Fuller rows first: seven over two rows is four and three.
    best = { rows: Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0)), size };
  }
  return best;
}

/** Splits a list into consecutive rows of the given lengths. */
export function intoRows<T>(items: readonly T[], rows: readonly number[]): T[][] {
  let at = 0;
  return rows.map((n) => items.slice(at, (at += n)));
}
