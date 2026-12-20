<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { Download, RefreshCw, RotateCcw, Upload, X } from '@lucide/svelte';
  import Segmented from './Segmented.svelte';
  import Toggle from './Toggle.svelte';
  import { exportJson, importJson, isDark, restoreDefaults, settings, ui } from '../store.svelte';
  import { findScreen, saveScreen, screenPlace, type SavedScreen, type Screen } from '../screens';
  import { appVersion, connectedScreens, getAutostart, inTauri, openLink, openPlacesFile, savePlacesFile, setAutostart } from '../platform';
  import { ATTRIBUTION_URL, showsBothUnits } from '../weather';
  import { weatherStatus } from '../weather.svelte';
  import { applyUpdate, lookForUpdate } from '../updates';
  import { PALETTE_IDS, paletteInfo, paletteSwatch } from '../sky';
  import { sunAt } from '../sun';

  let { onclose }: { onclose: () => void } = $props();

  // A sample day (mid-latitudes, equinox) to preview each colour scheme.
  const palettes = $derived(
    PALETTE_IDS.map((id) => ({ ...paletteInfo(id), swatch: paletteSwatch(id, isDark(), (t) => sunAt(t, 38, 0)) })),
  );

  /** The monitors connected now, the main one first. */
  let screens = $state.raw<Screen[]>([]);
  /** The one picked for the strip to fill, if it is connected. */
  const filling = $derived(findScreen(settings.stripFill, screens));

  $effect(() => {
    const look = async () => {
      try {
        const found = await connectedScreens();
        screens = found.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      } catch (e) {
        console.warn("Couldn't list the monitors:", e);
      }
    };
    void look();
    // A monitor may be plugged in while this is open.
    const every = setInterval(look, 3000);
    return () => clearInterval(every);
  });

  /** A monitor drawn to scale. */
  function shape({ width, height }: SavedScreen): string {
    const k = Math.min(38 / width, 24 / height);
    return `width: ${Math.round(width * k)}px; height: ${Math.round(height * k)}px`;
  }

  let autostart = $state(false);
  /** The switch waits until Windows has said whether WorldTime starts with it. */
  let autostartKnown = $state(false);
  let closeBtn: HTMLButtonElement;
  let version = $state('');
  let checking = $state(false);
  let updateMsg = $state('');
  let placesMsg = $state('');
  let confirmReset = $state(false);

  onMount(async () => {
    closeBtn.focus();
    version = await appVersion();
    try {
      autostart = (await getAutostart()) ?? false;
    } catch {
      autostart = false;
    }
    autostartKnown = true;
  });

  async function changeAutostart(on: boolean) {
    try {
      await setAutostart(on);
    } catch (e) {
      autostart = !on;
      console.warn(e);
    }
  }

  async function check() {
    checking = true;
    updateMsg = '';
    const r = await lookForUpdate();
    checking = false;
    updateMsg = {
      none: 'You have the latest version.',
      available: `Version ${ui.updateVersion} is ready to install.`,
      error: "Couldn't reach GitHub. Please try again later.",
      unsupported: 'Updates are checked in the installed app.',
    }[r];
  }

  async function doExport() {
    try {
      if (await savePlacesFile(exportJson())) placesMsg = 'Place list saved.';
    } catch (e) {
      placesMsg = `Couldn't save: ${e}`;
    }
  }

  async function doImport() {
    try {
      const text = await openPlacesFile();
      if (text == null) return;
      placesMsg = `Loaded ${importJson(text)} places.`;
    } catch (e) {
      placesMsg = e instanceof Error ? e.message : String(e);
    }
  }

  function doReset() {
    if (!confirmReset) {
      confirmReset = true;
      setTimeout(() => (confirmReset = false), 4000);
      return;
    }
    restoreDefaults();
    confirmReset = false;
    placesMsg = 'Default places restored.';
  }
</script>

<div class="scrim" role="presentation" onclick={onclose} transition:fade={{ duration: 160 }}></div>
<div
  class="drawer"
  role="dialog"
  aria-modal="true"
  aria-labelledby="settings-title"
  transition:fly={{ x: 360, duration: 260, opacity: 1 }}
>
  <header>
    <h2 id="settings-title">Settings</h2>
    <button class="close" title="Close (Esc)" aria-label="Close settings" bind:this={closeBtn} onclick={onclose}
      ><X size={18} /></button
    >
  </header>

  <div class="body">
    <section>
      <h3>Appearance</h3>
      <div class="field">
        <span>Theme</span>
        <Segmented
          label="Theme"
          bind:value={settings.theme}
          options={[
            ['system', 'Match Windows'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ]}
        />
      </div>
      <div class="field stacked">
        <span id="colors-label">Colors</span>
        <div role="radiogroup" aria-labelledby="colors-label">
          {#each [['theme', ''], ['gentle', 'Softer, with lighter nights'], ['access', 'Easier to see']] as [group, heading] (group)}
            {#if heading}<div class="group-label">{heading}</div>{/if}
            <div class="palettes">
              {#each palettes.filter((p) => p.group === group) as p (p.id)}
                <button
                  class="palette"
                  class:on={settings.palette === p.id}
                  role="radio"
                  aria-checked={settings.palette === p.id}
                  title={p.hint}
                  onclick={() => (settings.palette = p.id)}
                >
                  <span class="swatch" style:background={p.swatch}></span>
                  <span class="pname">{p.label}</span>
                  <span class="phint">{p.hint}</span>
                </button>
              {/each}
            </div>
          {/each}
        </div>
      </div>
      <div class="field">
        <span>Text size</span>
        <Segmented
          label="Text size"
          bind:value={settings.textSize}
          options={[
            ['normal', 'Normal'],
            ['large', 'Large'],
          ]}
        />
      </div>
      <div class="field">
        <span>Clock</span>
        <Segmented
          label="Clock"
          bind:value={settings.hour12}
          options={[
            [true, '12-hour'],
            [false, '24-hour'],
          ]}
        />
      </div>
    </section>

    {#snippet screenChoice(label: string, size: SavedScreen | null, on: boolean, pick: () => void)}
      <button class="palette screen" class:on role="radio" aria-checked={on} onclick={pick}>
        <span class="monitor" class:bar={!size} style={shape(size ?? { name: '', width: 1920, height: 1080 })}></span>
        <span>
          <span class="pname">{label}</span>
          <span class="phint">{size ? `${size.width} × ${size.height}` : 'Floats as a bar'}</span>
        </span>
      </button>
    {/snippet}

    <section>
      <h3>Strip</h3>
      {#if screens.length > 1 || settings.stripFill}
        <div class="field stacked">
          <span id="fill-label">Fill a screen with large clocks</span>
          <div class="palettes" role="radiogroup" aria-labelledby="fill-label">
            {@render screenChoice('Off', null, !settings.stripFill, () => (settings.stripFill = null))}
            {#each screens as s (s.name)}
              {@render screenChoice(screenPlace(s, screens), s, s === filling, () => (settings.stripFill = saveScreen(s)))}
            {/each}
            {#if settings.stripFill && screens.length && !filling}
              {@render screenChoice('Not connected', settings.stripFill, true, () => {})}
            {/if}
          </div>
          <span class="hint">
            {#if !settings.stripFill}
              For a small monitor kept just for the clocks.
            {:else if filling}
              The clocks cover that screen whenever the strip is showing.
            {:else if screens.length}
              That screen isn't connected, so the strip floats as usual. It fills the screen again once it's back.
            {/if}
          </span>
        </div>
      {/if}
      <Toggle label="Keep the strip above other windows" bind:checked={settings.stripOnTop} />
      <Toggle label="Ctrl + Alt + T switches views" hint="Works from any app" bind:checked={settings.hotkey} />
      {#if settings.hotkey && ui.hotkeyFailed}
        <p class="msg error">Another program is already using Ctrl + Alt + T, so the shortcut can't work right now.</p>
      {/if}
    </section>

    <section>
      <h3>Weather</h3>
      <Toggle
        label="Show the weather"
        hint="In the strip and beside each place, for whatever time you're looking at"
        bind:checked={settings.weather}
      />
      {#if settings.weather}
        <div class="field stacked">
          <span>Temperature</span>
          <Segmented
            label="Temperature"
            full
            bind:value={settings.tempUnit}
            options={[
              ['f', '°F'],
              ['c', '°C'],
              ['fc', '°F + °C'],
              ['cf', '°C + °F'],
            ]}
          />
          {#if showsBothUnits(settings.tempUnit)}<span class="hint">The first one goes on top.</span>{/if}
        </div>
        {#if weatherStatus.error}
          <p class="msg error">Couldn't get the latest weather. WorldTime will try again in a few minutes.</p>
        {/if}
        <p class="note">Updated about every half hour from Open-Meteo, using each place's city location.</p>
      {/if}
    </section>

    {#if inTauri && autostartKnown}
      <section>
        <h3>Startup</h3>
        <Toggle
          label="Open WorldTime when Windows starts"
          hint="Opens in whichever view you used last"
          bind:checked={autostart}
          onchange={changeAutostart}
        />
      </section>
    {/if}

    <section>
      <h3>Places</h3>
      <div class="field stacked">
        <span>Order</span>
        <Segmented
          label="Order of places"
          full
          bind:value={settings.order}
          options={[
            ['manual', 'My own order'],
            ['west', 'West to east'],
            ['east', 'East to west'],
          ]}
        />
        <span class="hint">
          {settings.order === 'manual'
            ? 'Drag a place by its left edge to move it.'
            : 'New places fall into line by themselves. Moving one by hand switches back to your own order.'}
        </span>
      </div>
      <div class="buttons">
        {#if inTauri}
          <button class="btn" onclick={doExport}><Download size={14} /> Save list…</button>
          <button class="btn" onclick={doImport}><Upload size={14} /> Load list…</button>
        {/if}
        <button class="btn" class:warn={confirmReset} onclick={doReset}>
          <RotateCcw size={14} />
          {confirmReset ? 'Click again to confirm' : 'Restore default places'}
        </button>
      </div>
      {#if placesMsg}<p class="msg">{placesMsg}</p>{/if}
    </section>

    <section>
      <h3>Updates</h3>
      <div class="field">
        <span>Version {version}</span>
        {#if ui.updateVersion}
          <button class="btn primary" onclick={applyUpdate} disabled={ui.updating}>
            {ui.updating ? 'Updating…' : `Install ${ui.updateVersion}`}
          </button>
        {:else}
          <button class="btn" onclick={check} disabled={checking}>
            <RefreshCw size={14} class={checking ? 'spin' : ''} /> Check now
          </button>
        {/if}
      </div>
      {#if updateMsg}<p class="msg">{updateMsg}</p>{/if}
      {#if ui.updateError}<p class="msg error">{ui.updateError}</p>{/if}
      <p class="note">WorldTime checks for new versions on its own and shows an Update button when one is ready.</p>
    </section>
  </div>

  <footer>
    Times come from your computer's built-in time zone rules, so daylight saving is always handled. City list ©
    GeoNames (CC BY 4.0).
    <a href={ATTRIBUTION_URL} target="_blank" rel="noreferrer" onclick={(e) => openLink(e, ATTRIBUTION_URL)}
      >Weather data by Open-Meteo.com</a
    > (CC BY 4.0).
  </footer>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(10, 12, 24, 0.22);
    z-index: 80;
  }
  .drawer {
    position: fixed;
    top: 0.6rem;
    right: 0.6rem;
    bottom: 0.6rem;
    width: 23rem;
    z-index: 90;
    display: flex;
    flex-direction: column;
    background: var(--panel-solid);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow-pop);
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1rem 1rem 0.5rem 1.3rem;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 650;
  }
  .close {
    width: 2rem;
    height: 2rem;
    display: grid;
    place-items: center;
    border-radius: 8px;
    color: var(--muted);
  }
  .close:hover {
    background: var(--hover);
    color: var(--text);
  }
  .body {
    flex: 1;
    overflow-y: auto;
    padding: 0 1.3rem;
  }
  section {
    padding: 0.8rem 0;
    border-bottom: 1px solid var(--border);
  }
  section:last-child {
    border-bottom: 0;
  }
  h3 {
    margin: 0 0 0.4rem;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .field {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.4rem 0;
    font-size: 0.86rem;
  }
  .field.stacked {
    flex-direction: column;
    align-items: stretch;
    gap: 0.45rem;
  }
  .hint {
    font-size: 0.74rem;
    line-height: 1.4;
    color: var(--muted);
  }
  .group-label {
    margin: 0.7rem 0 0.35rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--muted);
  }
  .palettes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem;
  }
  .palette {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.15rem;
    padding: 0.4rem 0.45rem 0.45rem;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--input);
    text-align: left;
    min-width: 0;
    transition:
      border-color 120ms,
      box-shadow 120ms;
  }
  .palette:hover {
    border-color: var(--border-strong);
  }
  .palette.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  .swatch {
    height: 1.35rem;
    margin-bottom: 0.25rem;
    border-radius: 6px;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);
  }
  .pname {
    font-size: 0.82rem;
    font-weight: 600;
    line-height: 1.2;
  }
  .palette.on .pname {
    color: var(--accent);
  }
  .phint {
    font-size: 0.68rem;
    line-height: 1.3;
    color: var(--muted);
  }
  .screen {
    flex-direction: row;
    align-items: center;
    gap: 0.6rem;
  }
  .screen .pname,
  .screen .phint {
    display: block;
  }
  .monitor {
    flex: none;
    border: 1.5px solid var(--muted);
    border-radius: 3px;
    background: var(--accent-soft);
  }
  /* Off: a floating bar on the screen. */
  .monitor.bar {
    background: linear-gradient(var(--muted), var(--muted)) 50% 30% / 60% 3px no-repeat;
  }
  .screen.on .monitor {
    border-color: var(--accent);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    padding: 0.3rem 0;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.42rem 0.75rem;
    border-radius: 9px;
    font-size: 0.8rem;
    font-weight: 550;
    border: 1px solid var(--border-strong);
    background: var(--input);
    transition:
      border-color 120ms,
      color 120ms;
  }
  .btn:hover:not(:disabled) {
    border-color: var(--accent);
    color: var(--accent);
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: progress;
  }
  .btn.primary {
    background: var(--accent);
    color: var(--accent-text);
    border-color: transparent;
  }
  .btn.warn {
    border-color: var(--danger);
    color: var(--danger);
  }
  .msg {
    margin: 0.4rem 0 0;
    font-size: 0.78rem;
    color: var(--accent);
  }
  .msg.error {
    color: var(--danger);
  }
  .note {
    margin: 0.4rem 0 0;
    font-size: 0.74rem;
    color: var(--muted);
    line-height: 1.45;
  }
  footer {
    padding: 0.9rem 1.3rem 1.1rem;
    font-size: 0.7rem;
    line-height: 1.5;
    color: var(--faint);
    border-top: 1px solid var(--border);
  }
  footer a {
    color: var(--muted);
  }
  footer a:hover {
    color: var(--accent);
  }
  :global(.spin) {
    animation: spin 900ms linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
