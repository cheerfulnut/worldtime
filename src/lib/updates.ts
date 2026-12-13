// Self-updating from GitHub Releases: the installed app checks for a newer signed release and,
// when there is one, offers a one-click "Update" button.

import type { Update } from '@tauri-apps/plugin-updater';
import { HOUR } from './time';
import { inTauri } from './platform';
import { ui } from './store.svelte';

let pending: Update | null = null;

export type UpdateCheck = 'none' | 'available' | 'error' | 'unsupported';

export async function lookForUpdate(): Promise<UpdateCheck> {
  if (!inTauri) return 'unsupported';
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const u = await check();
    if (!u) return 'none';
    pending = u;
    ui.updateVersion = u.version;
    return 'available';
  } catch (e) {
    console.warn('Update check failed:', e);
    return 'error';
  }
}

export async function applyUpdate(): Promise<void> {
  if (!pending || ui.updating) return;
  ui.updating = true;
  ui.updateError = '';
  try {
    await pending.downloadAndInstall();
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (e) {
    ui.updating = false;
    ui.updateError = e instanceof Error ? e.message : String(e);
  }
}

/** Checks shortly after start-up and then every few hours. Returns a stop function. */
export function startUpdateChecks(): () => void {
  if (!inTauri || import.meta.env.DEV) return () => {};
  const first = setTimeout(lookForUpdate, 10_000);
  const every = setInterval(lookForUpdate, 6 * HOUR);
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}
