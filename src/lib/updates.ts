// Self-updating from GitHub Releases: the installed app checks for a newer signed release and,
// when there is one, offers a one-click "Update" button.

import type { Update } from '@tauri-apps/plugin-updater';
import { HOUR } from './time';
import { inTauri } from './platform';
import { ui } from './store.svelte';

let pending: Update | null = null;
/** A check in progress, so a click on "Check now" during an automatic check doesn't start another. */
let checking: Promise<UpdateCheck> | null = null;

export type UpdateCheck = 'none' | 'available' | 'error' | 'unsupported';

export function lookForUpdate(): Promise<UpdateCheck> {
  if (!inTauri) return Promise.resolve('unsupported');
  checking ??= runCheck().finally(() => (checking = null));
  return checking;
}

async function runCheck(): Promise<UpdateCheck> {
  if (ui.updating) return 'available';
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const u = await check();
    if (!u) return 'none';
    // Let go of the one found last time (it holds a handle in the app's native side).
    if (pending && pending !== u) void pending.close().catch(() => {});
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
