<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { ArrowDownToLine, Maximize2, RotateCcw } from '@lucide/svelte';
  import StripTile from './StripTile.svelte';
  import { clock, homePlace, isDark, orderedPlaces, settings, ui } from '../store.svelte';
  import {
    DAY,
    HOUR,
    MINUTE,
    WEEKDAYS,
    addDays,
    compareYMD,
    dayName,
    formatRelative,
    formatTime,
    zonedMidnight,
    zonedParts,
  } from '../time';
  import { sunAt } from '../sun';
  import { tileSky } from '../sky';
  import { placeCoords } from '../ribbon';
  import { ATTRIBUTION, ATTRIBUTION_URL, conditionsAt, rangeOver, rangeText, showConditions } from '../weather';
  import { forecastFor } from '../weather.svelte';
  import { clockNotice, holidayText } from '../notices';
  import { holidaysFor } from '../holidays.svelte';
  import { devParams, inTauri, openUrl, quitApp, setMode, win } from '../platform';
  import { orderItems, popupMenu, separator } from '../menus';
  import { applyUpdate, startUpdateChecks } from '../updates';

  /** Transparent margin around the pill so its shadow isn't clipped by the window edge. */
  const MARGIN = 8;
  /** Scrolling looks at most this far ahead or back. */
  const MAX_OFFSET = 7 * DAY;

  let offset = $state(0);
  /** More places than fit across the screen: the last ones are cut off. */
  let clipped = $state(false);
  let pill: HTMLDivElement;
  let tiles: HTMLDivElement;
  let idle: ReturnType<typeof setTimeout> | undefined;

  const home = $derived(homePlace());
  const dark = $derived(isDark());
  const display = $derived(clock.now + offset);
  const homeParts = $derived(zonedParts(home.tz, display));

  const chips = $derived(
    orderedPlaces().map((place) => {
      const p = zonedParts(place.tz, display);
      const [lat, lon] = placeCoords(place.tz, place.lat, place.lon, display);
      const forecast = settings.weather ? forecastFor(place) : null;
      const wx = conditionsAt(forecast, display, clock.now);
      // The high and low for the whole of the day on show there.
      const range = wx && rangeOver(forecast, zonedMidnight(place.tz, p), zonedMidnight(place.tz, addDays(p, 1)), clock.now);
      return {
        place,
        isHome: place.id === home.id,
        time: formatTime(p, settings.hour12),
        dayCmp: compareYMD(p, homeParts),
        weekday: WEEKDAYS[p.wd],
        sky: tileSky((t) => sunAt(t, lat, lon), display, dark, settings.palette),
        weather: wx && showConditions(wx, settings.tempUnit),
        range: range && rangeText(range, settings.tempUnit, dayName(p, zonedParts(place.tz, clock.now))),
        holiday: holidayText(holidaysFor(place, display)),
        clockChange: clockNotice(place, home, display, settings.hour12),
      };
    }),
  );

  function resetLater() {
    clearTimeout(idle);
    idle = setTimeout(() => (offset = 0), 20_000);
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const dir = Math.sign(e.deltaY || e.deltaX);
    if (!dir) return;
    offset = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, offset + dir * (e.shiftKey ? HOUR : 15 * MINUTE)));
    resetLater();
  }

  function onMouseDown(e: MouseEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    if (e.detail >= 2) {
      void setMode('expanded');
      return;
    }
    win.startDragging();
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    void popupMenu(async (m) => [
      await m.MenuItem.new({ text: 'Open expanded view', action: () => void setMode('expanded') }),
      await m.CheckMenuItem.new({
        text: 'Keep on top of other windows',
        checked: settings.stripOnTop,
        action: () => (settings.stripOnTop = !settings.stripOnTop),
      }),
      await separator(m),
      ...(await orderItems(m)),
      await separator(m),
      ...(settings.weather
        ? [await m.MenuItem.new({ text: `${ATTRIBUTION}…`, action: () => void openUrl(ATTRIBUTION_URL) }), await separator(m)]
        : []),
      await m.MenuItem.new({ text: 'Quit WorldTime', action: () => void quitApp() }),
    ]);
  }

  async function fit() {
    const r = pill.getBoundingClientRect();
    // The width it would like, counting tiles cut off for lack of room...
    const hidden = tiles.scrollWidth - tiles.clientWidth;
    const want = Math.ceil(r.width + hidden) + MARGIN * 2;
    // ...but never wider than the screen it is on, so the buttons at the end stay in reach.
    const room = screen.availWidth || want;
    clipped = hidden > 0;
    await win.setSize(Math.min(want, room), Math.ceil(r.height) + MARGIN * 2);
  }

  $effect(() => {
    void win.setAlwaysOnTop(settings.stripOnTop);
  });

  onMount(() => {
    pill.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver(() => void fit());
    ro.observe(pill);
    ro.observe(tiles);
    // Someone who keeps to the strip would otherwise never see that an update is ready.
    const stopUpdates = startUpdateChecks();
    const preview = !inTauri && Number(devParams.get('offset'));
    if (preview) offset = preview * MINUTE;
    return () => {
      pill.removeEventListener('wheel', onWheel);
      ro.disconnect();
      stopUpdates();
      clearTimeout(idle);
    };
  });
</script>

<div class="stage" style:padding="{MARGIN}px">
  <div
    class="pill"
    bind:this={pill}
    role="toolbar"
    tabindex="-1"
    aria-label="World clocks"
    onmousedown={onMouseDown}
    oncontextmenu={onContextMenu}
  >
    <div class="tiles" class:clipped bind:this={tiles}>
      {#each chips as c (c.place.id)}
        <StripTile
          name={c.place.name}
          subtitle={c.place.subtitle}
          time={c.time}
          dayTag={c.dayCmp !== 0 ? c.weekday : null}
          dayPrev={c.dayCmp < 0}
          isHome={c.isHome}
          sky={c.sky}
          weather={c.weather}
          range={c.range}
          holiday={c.holiday}
          clockChange={c.clockChange}
        />
      {/each}
    </div>
    {#if ui.updateVersion}
      <button
        class="update"
        onclick={applyUpdate}
        disabled={ui.updating}
        title={ui.updateError || `WorldTime ${ui.updateVersion} is ready. Click to install it and restart.`}
        aria-label={ui.updating ? 'Updating' : `Update to ${ui.updateVersion}`}
      >
        <ArrowDownToLine size={12} strokeWidth={2.6} />{ui.updating ? 'Updating…' : ui.updateError ? 'Retry' : 'Update'}
      </button>
    {/if}
    {#if offset !== 0}
      <button class="shift" title="Back to now" onclick={() => (offset = 0)} transition:fade={{ duration: 120 }}>
        <RotateCcw size={11} strokeWidth={2.6} />{formatRelative(offset)}
      </button>
    {/if}
    <button class="expand" title="Expanded view (Ctrl+Alt+T)" onclick={() => setMode('expanded')}>
      <Maximize2 size={14} />
    </button>
  </div>
</div>

<style>
  .stage {
    display: inline-block;
  }
  .pill {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    width: max-content;
    padding: 0.3rem 0.3rem 0.3rem 0.3rem;
    border-radius: 1.05rem;
    background: var(--strip-bg);
    border: 1px solid var(--strip-border);
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.12),
      0 3px 7px rgba(0, 0, 0, 0.12);
    white-space: nowrap;
    cursor: default;
    outline: none;
    max-width: calc(100vw - 16px);
  }
  .tiles {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    min-width: 0;
    overflow: hidden;
    /* Room inside the clipping for the home tile's outline, without moving anything. */
    padding: 0.25rem;
    margin: -0.25rem;
  }
  .tiles > :global(*) {
    flex: none;
  }
  /* Cut-off tiles fade out rather than stopping at a hard edge. */
  .tiles.clipped {
    mask-image: linear-gradient(to right, #000 calc(100% - 2.5rem), transparent);
  }
  .shift,
  .update {
    flex: none;
  }
  .update {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.6rem;
    padding: 0 0.55rem;
    margin-left: 0.4rem;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 650;
    color: var(--accent-text);
    background: var(--accent);
  }
  .update:disabled {
    opacity: 0.7;
    cursor: progress;
  }
  .shift {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.6rem;
    padding: 0 0.55rem;
    margin: 0 0.25rem 0 0.4rem;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 650;
    color: var(--accent-text);
    background: var(--accent);
  }
  .expand {
    flex: none;
    width: 2.1rem;
    height: 2.1rem;
    margin-left: 0.25rem;
    display: grid;
    place-items: center;
    border-radius: 0.75rem;
    color: var(--faint);
    transition:
      background 120ms,
      color 120ms;
  }
  .expand:hover {
    background: var(--hover);
    color: var(--accent);
  }
</style>
