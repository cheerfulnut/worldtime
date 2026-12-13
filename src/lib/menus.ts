// Right-click menus (native Windows menus, desktop app only).

import type { CheckMenuItem, MenuItem, PredefinedMenuItem } from '@tauri-apps/api/menu';
import { inTauri } from './platform';
import { settings } from './store.svelte';
import type { PlaceOrder } from './places';

type Menus = typeof import('@tauri-apps/api/menu');
type Entry = MenuItem | CheckMenuItem | PredefinedMenuItem;

export const ORDER_CHOICES: [PlaceOrder, string][] = [
  ['west', 'Sort west to east'],
  ['east', 'Sort east to west'],
  ['manual', 'Keep my own order'],
];

/** Shows a menu at the pointer. `build` gets the menu classes and returns the entries. */
export async function popupMenu(build: (m: Menus) => Promise<Entry[]>): Promise<void> {
  if (!inTauri) return;
  const m = await import('@tauri-apps/api/menu');
  const menu = await m.Menu.new({ items: await build(m) });
  await menu.popup();
}

/** "Sort west to east" and friends, with the current choice ticked. */
export function orderItems(m: Menus): Promise<Entry[]> {
  return Promise.all(
    ORDER_CHOICES.map(([order, text]) =>
      m.CheckMenuItem.new({ text, checked: settings.order === order, action: () => (settings.order = order) }),
    ),
  );
}

export const separator = (m: Menus) => m.PredefinedMenuItem.new({ item: 'Separator' });
