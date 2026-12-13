<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { Maximize2, RotateCcw } from '@lucide/svelte';
  import StripTile from './StripTile.svelte';
  import { clock, homePlace, isDark, orderedPlaces, settings } from '../store.svelte';
  import { HOUR, MINUTE, WEEKDAYS, compareYMD, formatRelative, formatTime, zonedParts } from '../time';
  import { sunAt } from '../sun';
  import { tileSky } from '../sky';
  import { placeCoords } from '../ribbon';
  import { ATTRIBUTION, ATTRIBUTION_URL, conditionsAt, showConditions } from '../weather';
  import { forecastFor } from '../weather.svelte';
  import { devParams, inTauri, openUrl, quitApp, setMode, win } from '../platform';
  import { orderItems, popupMenu, separator } from '../menus';

  /** Transparent margin around the pill so its shadow isn't clipped by the window edge. */
  const MARGIN = 8;

  let offset = $state(0);
  let pill: HTMLDivElement;
  let idle: ReturnType<typeof setTimeout> | undefined;

  const home = $derived(homePlace());
  const dark = $derived(isDark());
  const display = $derived(clock.now + offset);
  const homeParts = $derived(zonedParts(home.tz, display));

  const chips = $derived(
    orderedPlaces().map((place) => {
      const p = zonedParts(place.tz, display);
      const [lat, lon] = placeCoords(place.tz, place.lat, place.lon, display);
      const wx = settings.weather ? conditionsAt(forecastFor(place), display, clock.now) : null;
      return {
        place,
        isHome: place.id === home.id,
        time: formatTime(p, settings.hour12),
        dayCmp: compareYMD(p, homeParts),
        weekday: WEEKDAYS[p.wd],
        sky: tileSky((t) => sunAt(t, lat, lon), display, dark, settings.palette),
        weather: wx && showConditions(wx, settings.tempUnit),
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
    offset += dir * (e.shiftKey ? HOUR : 15 * MINUTE);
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
    await win.setSize(Math.ceil(r.width) + MARGIN * 2, Math.ceil(r.height) + MARGIN * 2);
  }

  $effect(() => {
    void win.setAlwaysOnTop(settings.stripOnTop);
  });

  onMount(() => {
    pill.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver(() => void fit());
    ro.observe(pill);
    const preview = !inTauri && devParams.get('offset');
    if (preview) offset = Number(preview) * MINUTE;
    return () => {
      pill.removeEventListener('wheel', onWheel);
      ro.disconnect();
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
      />
    {/each}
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
