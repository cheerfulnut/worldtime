<script lang="ts">
  import { onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { ArrowUpDown, RotateCcw } from '@lucide/svelte';
  import TitleBar from './TitleBar.svelte';
  import AddPlace from './AddPlace.svelte';
  import DayTabs from './DayTabs.svelte';
  import PlaceRow from './PlaceRow.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import {
    addPlace,
    clock,
    homePlace,
    isDark,
    movePlace,
    removePlace,
    renamePlace,
    setHome,
    settings,
    sortByOffset,
    ui,
  } from '../store.svelte';
  import {
    DAY,
    HOUR,
    MINUTE,
    formatDate,
    formatRelative,
    formatTime,
    sameYMD,
    ymdOf,
    zonedMidnight,
    zonedParts,
    type YMD,
  } from '../time';
  import { devParams, inTauri, setHotkey } from '../platform';
  import { startUpdateChecks } from '../updates';

  const STEP = 15 * MINUTE;

  let viewDay = $state<YMD | null>(null);
  let pinned = $state<number | null>(null);
  let hover = $state<number | null>(null);
  let reordering = $state<string | null>(null);
  let dragging = false;
  let rowsEl: HTMLDivElement;
  let overlayEl: HTMLDivElement;

  const home = $derived(homePlace());
  const dark = $derived(isDark());
  const today = $derived(ymdOf(home.tz, clock.now));
  const day = $derived(viewDay ?? today);
  const t0 = $derived(zonedMidnight(home.tz, day));
  const display = $derived(hover ?? pinned ?? clock.now);
  const live = $derived(hover === null && pinned === null);
  const homeParts = $derived(zonedParts(home.tz, display));
  const homeTime = $derived(formatTime(homeParts, settings.hour12));

  const frac = (t: number) => (t - t0) / DAY;
  const cursorFrac = $derived(frac(display));
  const nowFrac = $derived(frac(clock.now));
  const showCursor = $derived(cursorFrac >= 0 && cursorFrac < 1);
  const col = $derived(Math.floor(cursorFrac * 24));

  function selectDay(d: YMD) {
    hover = null;
    if (sameYMD(d, today)) {
      viewDay = null;
      pinned = null;
      return;
    }
    const timeOfDay = clock.now - zonedMidnight(home.tz, today);
    viewDay = d;
    pinned = zonedMidnight(home.tz, d) + timeOfDay;
  }

  function backToNow() {
    viewDay = null;
    pinned = null;
    hover = null;
  }

  function instantAt(clientX: number): number | null {
    const r = overlayEl.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || r.width === 0) return null;
    const steps = Math.round(((clientX - r.left) / r.width) * 96);
    return t0 + Math.min(95, Math.max(0, steps)) * STEP;
  }

  function nudge(delta: number) {
    const base = pinned ?? hover ?? clock.now;
    const next = Math.round(base / STEP) * STEP + delta;
    hover = null;
    pinned = next;
    const d = ymdOf(home.tz, next);
    if (!sameYMD(d, day)) viewDay = sameYMD(d, today) ? null : d;
  }

  function onMove(e: PointerEvent) {
    if (reordering) return;
    const t = instantAt(e.clientX);
    if (dragging) {
      if (t !== null) pinned = t;
      return;
    }
    hover = t;
  }

  function onDown(e: PointerEvent) {
    if (e.button !== 0 || reordering) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    const t = instantAt(e.clientX);
    if (t === null) return;
    dragging = true;
    pinned = t;
    hover = null;
    rowsEl.setPointerCapture(e.pointerId);
  }

  function onUp() {
    dragging = false;
  }

  function onLeave() {
    if (!dragging) hover = null;
  }

  function onWheel(e: WheelEvent) {
    if (instantAt(e.clientX) === null) return;
    e.preventDefault();
    const dir = Math.sign(e.deltaY || e.deltaX);
    if (dir) nudge(dir * (e.shiftKey ? HOUR : STEP));
  }

  function onKey(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    if (e.key === 'Escape') {
      if (ui.settingsOpen) ui.settingsOpen = false;
      else backToNow();
    } else if (ui.settingsOpen) {
      return;
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      nudge((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? HOUR : STEP));
    } else if (e.key === 'n' || e.key === 'Home') {
      backToNow();
    }
  }

  // Drag a row by its grip. Targets are found from layout positions (not animated ones) so rows don't jitter.
  function startReorder(e: PointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    reordering = id;
    hover = null;
    const move = (ev: PointerEvent) => {
      const y = ev.clientY - rowsEl.getBoundingClientRect().top;
      const wraps = [...rowsEl.querySelectorAll<HTMLElement>('[data-place-id]')];
      const idx = wraps.findIndex((w) => y >= w.offsetTop && y < w.offsetTop + w.offsetHeight);
      if (idx >= 0) movePlace(id, idx);
    };
    const up = () => {
      reordering = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  $effect(() => {
    void setHotkey(settings.hotkey);
  });

  onMount(() => {
    const wheel = (e: WheelEvent) => onWheel(e);
    rowsEl.addEventListener('wheel', wheel, { passive: false });
    const stopUpdates = startUpdateChecks();

    // Browser preview only: ?scrub=2026-12-14T01:00:00Z shows a scrubbed state.
    const scrub = !inTauri && devParams.get('scrub');
    if (scrub && Number.isFinite(Date.parse(scrub))) nudge(Date.parse(scrub) - Math.round(clock.now / STEP) * STEP);
    if (!inTauri && devParams.has('settings')) ui.settingsOpen = true;

    return () => {
      rowsEl.removeEventListener('wheel', wheel);
      stopUpdates();
    };
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="app">
  <TitleBar />

  <div class="toolbar">
    <AddPlace {home} hour12={settings.hour12} onadd={addPlace} />
    <button class="tool" title="Sort west to east" onclick={sortByOffset}><ArrowUpDown size={15} /></button>
    <div class="grow"></div>
    <DayTabs {today} {day} onselect={selectDay} />
    <div class="grow"></div>
    <div class="readout" class:live>
      {#if live}
        <span class="live-dot"></span>
        <span class="live-label">Live</span>
      {:else}
        <span class="when">
          {formatDate(homeParts)} · <b>{homeTime.main}</b>{#if homeTime.period}<small>{homeTime.period}</small>{/if}
        </span>
        <span class="rel">{formatRelative(display - clock.now)}</span>
        <button class="now-btn" onclick={backToNow} title="Back to now (Esc)"><RotateCcw size={13} /> Now</button>
      {/if}
    </div>
  </div>

  <main class="board">
    <div
      class="rows"
      class:reordering={reordering !== null}
      bind:this={rowsEl}
      role="presentation"
      onpointermove={onMove}
      onpointerdown={onDown}
      onpointerup={onUp}
      onpointercancel={onUp}
      onpointerleave={onLeave}
    >
      {#each settings.places as place (place.id)}
        <div
          class="row-wrap"
          data-place-id={place.id}
          animate:flip={{ duration: 240 }}
          in:fly={{ y: -10, duration: 260 }}
          out:fade={{ duration: 140 }}
        >
          <PlaceRow
            {place}
            {home}
            isHome={place.id === home.id}
            {t0}
            {display}
            {live}
            {dark}
            hour12={settings.hour12}
            lifted={reordering === place.id}
            onreorder={startReorder}
            onremove={removePlace}
            onsethome={setHome}
            onrename={renamePlace}
          />
        </div>
      {:else}
        <div class="empty">
          <p class="big">Add your first place</p>
          <p>Type a city, a country or a time zone like “EST” in the box above.</p>
        </div>
      {/each}

      <div class="overlay" bind:this={overlayEl} aria-hidden="true">
        {#if settings.places.length}
          {#if !live && nowFrac >= 0 && nowFrac < 1}
            <div class="now-line" style:left="{nowFrac * 100}%"><span>now</span></div>
          {/if}
          {#if showCursor}
            <div class="col" class:live style:left="{(col / 24) * 100}%"></div>
            <div class="line" class:live style:left="{cursorFrac * 100}%"></div>
          {/if}
        {/if}
      </div>
    </div>
  </main>

  <footer class="hint">
    Drag across the hours to look ahead · Scroll or use ← → to fine-tune · Esc goes back to now · Double-click a name to
    rename it
  </footer>
</div>

{#if ui.settingsOpen}
  <SettingsPanel onclose={() => (ui.settingsOpen = false)} />
{/if}

<style>
  .app {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.2rem 1rem 0.8rem;
    flex: none;
  }
  .grow {
    flex: 1;
    min-width: 0.5rem;
  }
  .tool {
    width: 2.35rem;
    height: 2.35rem;
    display: grid;
    place-items: center;
    border-radius: 11px;
    color: var(--muted);
    border: 1px solid var(--border);
    background: var(--input);
  }
  .tool:hover {
    color: var(--accent);
    border-color: var(--accent);
  }

  .readout {
    min-width: 12.5rem;
    height: 2.35rem;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.55rem;
    font-size: 0.82rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .readout b {
    color: var(--accent);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .readout small {
    font-size: 0.68rem;
    margin-left: 0.1rem;
    color: var(--accent);
  }
  .rel {
    color: var(--text);
    font-weight: 550;
  }
  @media (max-width: 1180px) {
    .readout .when {
      display: none;
    }
    .readout {
      min-width: 0;
    }
  }
  .live-dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: #2fbf71;
    box-shadow: 0 0 0 0 rgba(47, 191, 113, 0.5);
    animation: pulse 2.4s ease-out infinite;
  }
  .live-label {
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 0 rgba(47, 191, 113, 0.45);
    }
    70%,
    100% {
      box-shadow: 0 0 0 0.45rem rgba(47, 191, 113, 0);
    }
  }
  .now-btn {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    height: 1.85rem;
    padding: 0 0.7rem;
    border-radius: 999px;
    font-weight: 600;
    font-size: 0.78rem;
    color: var(--accent-text);
    background: var(--accent);
    box-shadow: 0 2px 10px var(--accent-soft);
  }

  .board {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    margin: 0 0.75rem;
    border-radius: var(--radius);
    background: var(--panel);
    border: 1px solid var(--panel-border);
    box-shadow: var(--shadow);
  }
  .rows {
    position: relative;
    padding: 0.35rem 0.35rem 0.5rem;
    min-height: 100%;
  }
  .rows.reordering {
    cursor: grabbing;
  }
  .row-wrap {
    position: relative;
  }

  .overlay {
    position: absolute;
    top: 0.35rem;
    bottom: 0.35rem;
    left: calc(var(--info-w) + 0.35rem);
    right: calc(var(--pad-r) + 0.35rem);
    pointer-events: none;
    z-index: 4;
  }
  .col {
    position: absolute;
    top: 0;
    bottom: 0;
    width: calc(100% / 24);
    border-radius: 11px;
    border: 2px solid var(--accent-line);
    background: var(--accent-soft);
    box-shadow:
      0 0 0 4px var(--accent-soft),
      0 8px 28px rgba(60, 50, 200, 0.12);
    transition: left 110ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .col.live {
    border-color: color-mix(in srgb, var(--accent-line) 70%, transparent);
    box-shadow: none;
  }
  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--accent-line);
    border-radius: 2px;
    transition: left 110ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .line.live {
    opacity: 0.55;
  }
  .line::before {
    content: '';
    position: absolute;
    top: -3px;
    left: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent-line);
  }
  .now-line {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1.5px dashed var(--muted);
    opacity: 0.55;
  }
  .now-line span {
    position: absolute;
    top: -0.2rem;
    left: 0.25rem;
    font-size: 0.6rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .empty {
    padding: 4rem 1rem;
    text-align: center;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .empty .big {
    font-size: 1.15rem;
    font-weight: 650;
    color: var(--text);
    margin-bottom: 0.3rem;
  }

  .hint {
    flex: none;
    text-align: center;
    font-size: 0.72rem;
    color: var(--faint);
    padding: 0.55rem 1rem 0.65rem;
  }
</style>
