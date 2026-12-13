<script lang="ts">
  import { ArrowDownToLine, Minimize2, Minus, Settings, Square, X } from '@lucide/svelte';
  import logo from '../../assets/logo.svg';
  import { setMode, win } from '../platform';
  import { ui } from '../store.svelte';
  import { applyUpdate } from '../updates';
</script>

<header class="titlebar" data-tauri-drag-region>
  <div class="brand" data-tauri-drag-region>
    <img src={logo} alt="" />
    <span>WorldTime</span>
  </div>
  <div class="actions">
    {#if ui.updateVersion}
      <button class="update" onclick={applyUpdate} disabled={ui.updating} title={ui.updateError || 'Install the new version and restart'}>
        <ArrowDownToLine size={14} />
        {ui.updating ? 'Updating…' : ui.updateError ? 'Update failed, retry' : `Update to ${ui.updateVersion}`}
      </button>
    {/if}
    <button class="pill" title="Switch to the strip (Ctrl+Alt+T)" onclick={() => setMode('strip')}>
      <Minimize2 size={14} /><span>Strip</span>
    </button>
    <button class="icon" title="Settings" onclick={() => (ui.settingsOpen = true)}><Settings size={16} /></button>
    <span class="sep"></span>
    <button class="win" title="Minimize" onclick={win.minimize}><Minus size={16} /></button>
    <button class="win" title="Maximize" onclick={win.toggleMaximize}><Square size={12} /></button>
    <button class="win close" title="Close" onclick={win.close}><X size={17} /></button>
  </div>
</header>

<style>
  .titlebar {
    height: 2.75rem;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0 0 1rem;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-weight: 650;
    font-size: 0.92rem;
    letter-spacing: -0.01em;
    height: 100%;
    flex: 1;
  }
  .brand > * {
    pointer-events: none;
  }
  .brand img {
    width: 1.25rem;
    height: 1.25rem;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    height: 100%;
  }
  .pill,
  .update {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    height: 1.85rem;
    padding: 0 0.75rem;
    border-radius: 999px;
    font-size: 0.8rem;
    font-weight: 550;
    color: var(--muted);
    border: 1px solid var(--border);
    background: var(--panel);
    transition:
      color 120ms,
      border-color 120ms;
  }
  .pill:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .update {
    color: var(--accent-text);
    background: var(--accent);
    border-color: transparent;
    margin-right: 0.3rem;
  }
  .update:disabled {
    opacity: 0.7;
    cursor: progress;
  }
  .icon {
    width: 2rem;
    height: 2rem;
    display: grid;
    place-items: center;
    border-radius: 8px;
    color: var(--muted);
  }
  .icon:hover {
    background: var(--hover);
    color: var(--text);
  }
  .sep {
    width: 1px;
    height: 1.1rem;
    background: var(--border-strong);
    margin: 0 0.35rem;
  }
  .win {
    width: 2.9rem;
    height: 100%;
    display: grid;
    place-items: center;
    color: var(--muted);
    transition: background 100ms;
  }
  .win:hover {
    background: var(--hover);
    color: var(--text);
  }
  .win.close:hover {
    background: #e81123;
    color: #fff;
  }
</style>
