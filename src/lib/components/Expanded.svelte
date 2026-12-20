<script lang="ts">
  import { onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { ArrowUpDown, Check, Copy, RotateCcw } from '@lucide/svelte';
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
    keepShownOrder,
    movePlace,
    orderedPlaces,
    removePlace,
    renamePlace,
    setHome,
    settings,
    ui,
  } from '../store.svelte';
  import { ORDER_CHOICES, orderItems, popupMenu, separator } from '../menus';
  import {
    HOUR,
    MINUTE,
    addDays,
    formatDate,
    formatDuration,
    formatRelative,
    formatSpan,
    formatTime,
    sameYMD,
    ymdOf,
    zonedMidnight,
    zonedParts,
    zonedTimeOn,
    type YMD,
  } from '../time';
  import { copyText, devParams, inTauri, onAppEvent, openLink, setHotkey } from '../platform';
  import { ATTRIBUTION, ATTRIBUTION_URL, conditionsAt, conditionsOver, showConditions, showsBothUnits, showSpan } from '../weather';
  import { forecastFor } from '../weather.svelte';
  import type { Place } from '../places';
  import { startUpdateChecks } from '../updates';

  const STEP = 15 * MINUTE;
  /** How close (in pixels) the pointer must be to an edge of a selection to grab it. */
  const EDGE = 7;

  let viewDay = $state<YMD | null>(null);
  let pinned = $state<number | null>(null);
  let hover = $state<number | null>(null);
  /** A selected stretch of time [start, end), made by dragging across the hours. */
  let span = $state<[number, number] | null>(null);
  let selecting = $state(false);
  let atEdge = $state(false);
  let copied = $state(false);
  let reordering = $state<string | null>(null);
  /** Ends a row drag in progress. */
  let endReorder: (() => void) | null = null;
  /** A place to start renaming (picked from the right-click menu). */
  let renaming = $state<string | null>(null);
  /** Width of the name column, fitted to the longest name or description (rem). */
  let placeW = $state<number | null>(null);
  /** A press on the board that turns into a selection once the pointer moves. */
  let press: { x: number; anchor: number; moved: boolean } | null = null;
  let rowsEl: HTMLDivElement;
  let overlayEl: HTMLDivElement;

  const home = $derived(homePlace());
  const places = $derived(orderedPlaces());
  const dark = $derived(isDark());
  const today = $derived(ymdOf(home.tz, clock.now));
  const day = $derived(viewDay ?? today);
  const t0 = $derived(zonedMidnight(home.tz, day));
  /** Hours on the board: 24, or 23 or 25 on a day home's clocks change. */
  const hours = $derived(Math.max(1, Math.ceil((zonedMidnight(home.tz, addDays(day, 1)) - t0) / HOUR)));
  const boardLen = $derived(hours * HOUR);
  /** Quarter hours across the board. */
  const steps = $derived(hours * 4);
  const display = $derived(span ? span[0] : (hover ?? pinned ?? clock.now));
  const live = $derived(span === null && hover === null && pinned === null);
  const homeParts = $derived(zonedParts(home.tz, display));
  const homeTime = $derived(formatTime(homeParts, settings.hour12));

  const frac = (t: number) => (t - t0) / boardLen;
  const cursorFrac = $derived(frac(display));
  const nowFrac = $derived(frac(clock.now));
  const showCursor = $derived(span === null && cursorFrac >= 0 && cursorFrac < 1);
  const col = $derived(Math.floor(cursorFrac * hours));
  const spanA = $derived(span ? Math.max(0, frac(span[0])) : 0);
  const spanB = $derived(span ? Math.min(1, frac(span[1])) : 0);
  const lastStep = $derived(t0 + (steps - 1) * STEP);

  /** Minutes past midnight on home's clock at instant `t`. */
  function clockMinutes(t: number): number {
    const p = zonedParts(home.tz, t);
    return p.h * 60 + p.min;
  }

  function selectDay(d: YMD) {
    hover = null;
    const start = zonedMidnight(home.tz, d);
    const end = zonedMidnight(home.tz, addDays(d, 1));
    // A selection keeps its time of day on the new date (by the clock, even across a daylight-saving change).
    if (span) {
      const len = Math.min(span[1] - span[0], end - start);
      const a = Math.max(start, Math.min(end - len, zonedTimeOn(home.tz, d, clockMinutes(span[0]))));
      span = [a, a + len];
    }
    if (sameYMD(d, today)) {
      viewDay = null;
      pinned = null;
      return;
    }
    viewDay = d;
    pinned = span ? null : Math.min(zonedTimeOn(home.tz, d, clockMinutes(clock.now)), end - STEP);
  }

  // A picked time or selection stays on the board: when midnight passes, or home moves to another
  // time zone, the board follows it to its day.
  $effect(() => {
    const t = span ? span[0] : pinned;
    if (t === null || (t >= t0 && t < t0 + boardLen)) return;
    const d = ymdOf(home.tz, t);
    viewDay = sameYMD(d, today) ? null : d;
  });

  function backToNow() {
    viewDay = null;
    pinned = null;
    hover = null;
    span = null;
  }

  /** The quarter hour under the pointer. `clamp` keeps a drag that leaves the board on its edge. */
  function instantAt(clientX: number, clamp = false, max = steps - 1): number | null {
    const r = overlayEl.getBoundingClientRect();
    if (r.width === 0) return null;
    if (!clamp && (clientX < r.left || clientX > r.right)) return null;
    const n = Math.round(((clientX - r.left) / r.width) * steps);
    return t0 + Math.min(max, Math.max(0, n)) * STEP;
  }

  /** Which edge of the selection (0 = start, 1 = end) is under the pointer, if any. */
  function edgeAt(clientX: number): 0 | 1 | null {
    if (!span) return null;
    const r = overlayEl.getBoundingClientRect();
    const da = Math.abs(clientX - (r.left + frac(span[0]) * r.width));
    const db = Math.abs(clientX - (r.left + frac(span[1]) * r.width));
    if (Math.min(da, db) > EDGE) return null;
    return da < db ? 0 : 1;
  }

  function setSpan(a: number, b: number) {
    span = a === b ? null : [Math.min(a, b), Math.max(a, b)];
  }

  async function copySpan() {
    if (!span) return;
    const [a, b] = span;
    const lines = places.map((p) => {
      const t = formatSpan(p.tz, a, b, settings.hour12);
      return `${p.name}${p.id === home.id ? ' (home)' : ''}: ${t.date}, ${t.time}`;
    });
    copied = await copyText(lines.join('\n'));
    if (copied) setTimeout(() => (copied = false), 1800);
  }

  function nudge(delta: number) {
    if (span) {
      // Slide the whole selection, keeping its length, within the day on show.
      const len = span[1] - span[0];
      const a = Math.max(t0, Math.min(t0 + boardLen - len, span[0] + delta));
      span = [a, a + len];
      return;
    }
    const base = pinned ?? hover ?? clock.now;
    const next = Math.round(base / STEP) * STEP + delta;
    hover = null;
    pinned = next;
    const d = ymdOf(home.tz, next);
    if (!sameYMD(d, day)) viewDay = sameYMD(d, today) ? null : d;
  }

  function onMove(e: PointerEvent) {
    if (reordering) return;
    if (press) {
      if (!press.moved && Math.abs(e.clientX - press.x) < 5) return;
      press.moved = true;
      selecting = true;
      hover = null;
      pinned = null;
      const t = instantAt(e.clientX, true, steps);
      if (t !== null) setSpan(press.anchor, t);
      return;
    }
    hover = instantAt(e.clientX);
    atEdge = edgeAt(e.clientX) !== null;
  }

  // Press and release in place picks a time; press and drag selects a stretch of time.
  function onDown(e: PointerEvent) {
    if (e.button !== 0 || reordering) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    const t = instantAt(e.clientX, false, steps);
    if (t === null) return;
    rowsEl.setPointerCapture(e.pointerId);
    const edge = edgeAt(e.clientX);
    if (span && edge !== null) {
      // Grabbing an edge of the selection resizes it from the other edge.
      press = { x: e.clientX, anchor: span[edge === 0 ? 1 : 0], moved: true };
      selecting = true;
      return;
    }
    if (e.shiftKey && (span || pinned !== null)) {
      // Shift-click stretches a selection from the time already picked.
      const from = span ? span[0] : pinned!;
      press = { x: e.clientX, anchor: from, moved: true };
      selecting = true;
      pinned = null;
      setSpan(from, t);
      return;
    }
    press = { x: e.clientX, anchor: t, moved: false };
  }

  function onUp() {
    if (!press) return;
    if (!press.moved || !span) {
      span = null;
      pinned = Math.min(press.anchor, lastStep);
      hover = null;
    }
    press = null;
    selecting = false;
  }

  function onCancel() {
    press = null;
    selecting = false;
  }

  function onLeave() {
    if (!press) hover = null;
    atEdge = false;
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
    } else if ((e.key === 'n' || e.key === 'N' || e.key === 'Home') && !e.ctrlKey && !e.altKey && !e.metaKey) {
      backToNow();
    }
  }

  // Drag a row by its grip. Targets are found from layout positions (not animated ones) so rows don't jitter.
  function startReorder(e: PointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    endReorder?.();
    reordering = id;
    hover = null;
    const move = (ev: PointerEvent) => {
      const y = ev.clientY - rowsEl.getBoundingClientRect().top;
      const wraps = [...rowsEl.querySelectorAll<HTMLElement>('[data-place-id]')];
      const idx = wraps.findIndex((w) => y >= w.offsetTop && y < w.offsetTop + w.offsetHeight);
      // Nothing changes until the row is dragged over another one.
      if (idx < 0 || wraps[idx].dataset.placeId === id) return;
      // Rearranging by hand ends automatic sorting, starting from the order on show.
      keepShownOrder();
      movePlace(id, idx);
    };
    // Also when the drag is interrupted (Alt+Tab, a system prompt), so the board never stays locked.
    const end = () => {
      reordering = null;
      endReorder = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    endReorder = end;
  }

  function textWidth(el: Element | null): number {
    if (!el?.textContent) return 0;
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect().width;
  }

  /** Fits the name column to the longest name or description, so times sit close to them. */
  function measurePlaces() {
    if (!rowsEl) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const ids = new Set(settings.places.map((p) => p.id));
    let widest = 0;
    for (const row of rowsEl.querySelectorAll<HTMLElement>('[data-place-id]')) {
      const name = row.querySelector('.name');
      // Skip rows on their way out, and one being renamed.
      if (!ids.has(row.dataset.placeId ?? '') || !name) continue;
      // Measured on screen, so undo any animation's scaling.
      const scale = row.getBoundingClientRect().width / (row.offsetWidth || 1) || 1;
      const badge = row.querySelector<HTMLElement>('.badge');
      const nameLine = textWidth(name) / scale + 0.4 * rem + (badge?.offsetWidth ?? 0);
      widest = Math.max(widest, nameLine, textWidth(row.querySelector('.sub')) / scale);
    }
    if (!widest) return;
    // Padding around the text, plus a little spare: a zone's abbreviation can change with the date.
    const w = (widest + 1.4 * rem) / rem;
    placeW = Math.round(Math.min(Math.max(w, 7), 17) * 100) / 100;
  }

  $effect(() => {
    // Again whenever a name, a description or the text size changes.
    for (const p of settings.places) void (p.name + p.subtitle);
    void settings.textSize;
    const frame = requestAnimationFrame(measurePlaces);
    return () => cancelAnimationFrame(frame);
  });

  /** The weather for a place at the instant on show, or across the selected stretch of time. */
  function weatherFor(place: Place) {
    if (!settings.weather) return null;
    const f = forecastFor(place);
    if (span) {
      const c = conditionsOver(f, span[0], span[1], clock.now);
      return c && showSpan(c, settings.tempUnit);
    }
    const c = conditionsAt(f, display, clock.now);
    return c && showConditions(c, settings.tempUnit);
  }

  const escapeMenu = (text: string) => text.replaceAll('&', '&&');

  function onContextMenu(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    e.preventDefault();
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-place-id]')?.dataset.placeId;
    const place = settings.places.find((p) => p.id === id);
    void popupMenu(async (m) => {
      const items = [];
      if (place) {
        const name = escapeMenu(place.name);
        items.push(await m.MenuItem.new({ text: `Rename ${name}…`, action: () => (renaming = place.id) }));
        if (place.id !== home.id) {
          items.push(await m.MenuItem.new({ text: `Make ${name} home`, action: () => setHome(place.id) }));
        }
        items.push(await m.MenuItem.new({ text: `Remove ${name}`, action: () => removePlace(place.id) }));
        items.push(await separator(m));
      }
      return [...items, ...(await orderItems(m))];
    });
  }

  const orderLabel = $derived(ORDER_CHOICES.find(([o]) => o === settings.order)?.[1] ?? '');

  function onOrderButton() {
    if (inTauri) {
      void popupMenu(orderItems);
      return;
    }
    // Browser preview: no native menus, so step through the choices.
    const i = ORDER_CHOICES.findIndex(([o]) => o === settings.order);
    settings.order = ORDER_CHOICES[(i + 1) % ORDER_CHOICES.length][0];
  }

  $effect(() => {
    const on = settings.hotkey;
    void setHotkey(on).then((ok) => (ui.hotkeyFailed = on && !ok));
  });

  onMount(() => {
    const wheel = (e: WheelEvent) => onWheel(e);
    rowsEl.addEventListener('wheel', wheel, { passive: false });
    const stopUpdates = startUpdateChecks();
    // Asked for from the strip, which has no room to show them itself.
    const unlisten = onAppEvent('open-settings', () => (ui.settingsOpen = true));
    void document.fonts.ready.then(measurePlaces);

    // Browser preview only: ?scrub=2026-12-14T01:00:00Z shows a scrubbed state.
    const scrub = !inTauri && devParams.get('scrub');
    if (scrub && Number.isFinite(Date.parse(scrub))) nudge(Date.parse(scrub) - Math.round(clock.now / STEP) * STEP);
    // ?span=2026-12-13T14:00:00Z/2026-12-13T16:30:00Z shows a selection.
    const [sa, sb] = (!inTauri && devParams.get('span')?.split('/').map(Date.parse)) || [];
    if (Number.isFinite(sa) && Number.isFinite(sb)) setSpan(sa, sb);
    if (!inTauri && devParams.has('settings')) ui.settingsOpen = true;

    return () => {
      rowsEl.removeEventListener('wheel', wheel);
      stopUpdates();
      void unlisten.then((f) => f());
      endReorder?.();
    };
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="app">
  <TitleBar />

  <div class="toolbar">
    <AddPlace {home} hour12={settings.hour12} onadd={addPlace} />
    <button
      class="tool"
      class:on={settings.order !== 'manual'}
      title={settings.order === 'manual' ? 'Sort places' : orderLabel.replace('Sort', 'Sorted')}
      aria-label="Sort places"
      onclick={onOrderButton}><ArrowUpDown size={15} /></button
    >
    <div class="grow"></div>
    <DayTabs {today} {day} onselect={selectDay} />
    <div class="grow"></div>
    <div class="readout" class:live>
      {#if live}
        <span class="live-dot"></span>
        <span class="live-label">Live</span>
      {:else if span}
        <span class="rel"><span class="span-len">{formatDuration(span[1] - span[0])}</span> selected</span>
        <button class="copy-btn" onclick={copySpan} title="Copy these times for every place">
          {#if copied}<Check size={13} /> Copied{:else}<Copy size={13} /> Copy{/if}
        </button>
        <button class="now-btn" onclick={backToNow} title="Clear and go back to now (Esc)"><RotateCcw size={13} /> Now</button>
      {:else}
        <span class="when">
          {formatDate(homeParts)} · <b>{homeTime.main}</b>{#if homeTime.period}<small>{homeTime.period}</small>{/if}
        </span>
        <span class="rel">{formatRelative(display - clock.now)}</span>
        <button class="now-btn" onclick={backToNow} title="Back to now (Esc)"><RotateCcw size={13} /> Now</button>
      {/if}
    </div>
  </div>

  <main
    class="board"
    class:h24={!settings.hour12}
    class:no-wx={!settings.weather}
    class:both-temps={settings.weather && showsBothUnits(settings.tempUnit)}
    style:--place-w={placeW ? `${placeW}rem` : null}
    oncontextmenu={onContextMenu}
  >
    <div
      class="rows"
      class:reordering={reordering !== null}
      class:resizing={selecting || atEdge}
      bind:this={rowsEl}
      role="presentation"
      onpointermove={onMove}
      onpointerdown={onDown}
      onpointerup={onUp}
      onpointercancel={onCancel}
      onpointerleave={onLeave}
    >
      {#each places as place (place.id)}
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
            {hours}
            {display}
            {span}
            {live}
            {dark}
            palette={settings.palette}
            hour12={settings.hour12}
            weather={weatherFor(place)}
            lifted={reordering === place.id}
            renameNow={renaming === place.id}
            onrenamestart={() => (renaming = null)}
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
        {#if places.length}
          {#if !live && nowFrac >= 0 && nowFrac < 1}
            <div class="now-line" style:left="{nowFrac * 100}%"><span>now</span></div>
          {/if}
          {#if span && spanB > spanA}
            <div class="shade" style:left="0" style:width="{spanA * 100}%"></div>
            <div class="shade" style:left="{spanB * 100}%" style:right="0"></div>
            <div class="span" class:selecting style:left="{spanA * 100}%" style:width="{(spanB - spanA) * 100}%">
              <span class="knob start"></span><span class="knob end"></span>
            </div>
            {#if hover !== null && !selecting && !atEdge}
              <div class="line ghost" style:left="{frac(hover) * 100}%"></div>
            {/if}
          {:else if showCursor}
            <div class="col" class:live style:left="{(col / hours) * 100}%" style:width="{100 / hours}%"></div>
            <div class="line" class:live style:left="{cursorFrac * 100}%"></div>
          {/if}
        {/if}
      </div>
    </div>
  </main>

  <footer class="hint">
    <span>
      Click an hour to see the time everywhere · Drag across hours to select a stretch of time · Scroll or ← → to
      fine-tune · Esc goes back to now · Right-click a place for more
    </span>
    {#if settings.weather}
      <a class="credit" href={ATTRIBUTION_URL} target="_blank" rel="noreferrer" onclick={(e) => openLink(e, ATTRIBUTION_URL)}
        >{ATTRIBUTION}</a
      >
    {/if}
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
  .tool.on {
    color: var(--accent);
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 35%, transparent);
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
  .span-len {
    color: var(--accent);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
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
    --info-w: calc(var(--grip-w) + var(--offset-w) + var(--place-w) + var(--wx-w) + var(--clock-w));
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
  .board.h24 {
    --clock-w: 5.4rem;
  }
  .board.no-wx {
    --wx-w: 0rem;
  }
  .board.both-temps {
    --wx-w: 6.5rem;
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
  .line.ghost {
    width: 1.5px;
    opacity: 0.4;
    transition: none;
  }
  .line.ghost::before {
    display: none;
  }

  /* A selected stretch of time: the hours outside it fade back. */
  .shade {
    position: absolute;
    top: -0.35rem;
    bottom: -0.35rem;
    background: color-mix(in srgb, var(--panel-solid) 55%, transparent);
  }
  .span {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 11px;
    border: 2px solid var(--accent-line);
    background: color-mix(in srgb, var(--accent) 6%, transparent);
    box-shadow:
      0 0 0 4px var(--accent-soft),
      0 8px 28px rgba(60, 50, 200, 0.12);
    transition:
      left 90ms ease-out,
      width 90ms ease-out;
  }
  .span.selecting {
    transition: none;
  }
  .knob {
    position: absolute;
    top: -5px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent-line);
    box-shadow: 0 0 0 2px var(--panel-solid);
  }
  .knob.start {
    left: -6px;
  }
  .knob.end {
    right: -6px;
  }
  .rows.resizing {
    cursor: ew-resize;
  }

  .copy-btn {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    height: 1.85rem;
    padding: 0 0.7rem;
    border-radius: 999px;
    font-weight: 600;
    font-size: 0.78rem;
    color: var(--accent);
    background: var(--accent-soft);
    border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
    transition: background 120ms;
  }
  .copy-btn:hover {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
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
    display: flex;
    justify-content: center;
    align-items: baseline;
    gap: 1.2rem;
    text-align: center;
    font-size: 0.72rem;
    color: var(--faint);
    padding: 0.55rem 1rem 0.65rem;
  }
  .credit {
    flex: none;
    color: var(--muted);
    text-decoration: none;
    white-space: nowrap;
  }
  .credit:hover {
    color: var(--accent);
    text-decoration: underline;
  }
</style>
