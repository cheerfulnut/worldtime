// Thin wrapper over the desktop shell. In a plain browser (used for previews and screenshots)
// every call is a harmless no-op, so the UI runs the same either way.

import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';

export const inTauri = isTauri();

/** URL parameters honoured only in the browser preview (?view=strip, ?now=..., ?theme=dark ...). */
export const devParams = new URLSearchParams(inTauri ? '' : location.search);

export type Mode = 'expanded' | 'strip';

export const windowLabel: string = inTauri
  ? getCurrentWindow().label
  : devParams.get('view') === 'strip'
    ? 'strip'
    : 'main';
export const isStripWindow = windowLabel === 'strip';

export async function setMode(mode: Mode): Promise<void> {
  if (inTauri) await invoke('set_mode', { mode });
}

export async function quitApp(): Promise<void> {
  if (inTauri) await invoke('quit');
}

/** Turns the Ctrl+Alt+T shortcut on or off. Returns false if it couldn't be switched on. */
export async function setHotkey(enabled: boolean): Promise<boolean> {
  if (!inTauri) return true;
  try {
    await invoke('set_hotkey', { enabled });
    return true;
  } catch (e) {
    // Usually another program has already claimed the same keys.
    console.warn('Could not change the Ctrl+Alt+T shortcut:', e);
    return false;
  }
}

export const win = {
  minimize: () => void (inTauri && getCurrentWindow().minimize()),
  toggleMaximize: () => void (inTauri && getCurrentWindow().toggleMaximize()),
  close: () => void (inTauri && getCurrentWindow().close()),
  startDragging: () => void (inTauri && getCurrentWindow().startDragging()),
  setSize: async (w: number, h: number) => {
    if (inTauri) await getCurrentWindow().setSize(new LogicalSize(w, h));
  },
  setAlwaysOnTop: async (on: boolean) => {
    if (inTauri) await getCurrentWindow().setAlwaysOnTop(on);
  },
};

export async function onAppEvent<T>(name: string, cb: (payload: T) => void): Promise<UnlistenFn> {
  if (!inTauri) return () => {};
  return listen<T>(name, (e) => cb(e.payload));
}

export async function emitAppEvent(name: string, payload: unknown): Promise<void> {
  if (inTauri) await emit(name, payload);
}

export async function getAutostart(): Promise<boolean | null> {
  if (!inTauri) return null;
  return invoke<boolean>('get_autostart');
}

/** Also remembers a deliberate "off", so WorldTime doesn't switch it back on by itself. */
export async function setAutostart(on: boolean): Promise<void> {
  if (!inTauri) return;
  await invoke('set_autostart', { enabled: on });
}

/** Puts text on the clipboard. Returns false if that wasn't possible. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older path, still supported by WebView2 when the async clipboard is unavailable.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Opens a web page in the default browser. */
export async function openUrl(url: string): Promise<void> {
  if (!inTauri) {
    window.open(url, '_blank', 'noreferrer');
    return;
  }
  try {
    const opener = await import('@tauri-apps/plugin-opener');
    await opener.openUrl(url);
  } catch (err) {
    console.warn('Could not open link:', err);
  }
}

/** Click handler for a link: in the app, open it in the default browser instead of inside WorldTime. */
export function openLink(e: MouseEvent, url: string): void {
  if (!inTauri) return; // a plain browser follows the link itself
  e.preventDefault();
  void openUrl(url);
}

export async function appVersion(): Promise<string> {
  if (!inTauri) return 'preview';
  const { getVersion } = await import('@tauri-apps/api/app');
  return getVersion();
}

/** Asks where to save the place list, then writes it. Returns false if the user cancelled. */
export async function savePlacesFile(contents: string): Promise<boolean> {
  if (!inTauri) return false;
  return invoke<boolean>('save_places', { contents });
}

/** Asks for a place list and returns its text, or null if the user cancelled. */
export async function openPlacesFile(): Promise<string | null> {
  if (!inTauri) return null;
  return invoke<string | null>('load_places');
}
