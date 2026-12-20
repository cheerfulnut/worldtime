<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ArrowDownToLine, Maximize2 } from '@lucide/svelte';
  import StripTile from './StripTile.svelte';
  import { clock, homePlace, isDark, orderedPlaces, settings, ui } from '../store.svelte';
  import { WEEKDAYS, addDays, compareYMD, formatTime, zonedMidnight, zonedParts } from '../time';
  import { sunAt } from '../sun';
  import { tileSky } from '../sky';
  import { placeCoords } from '../ribbon';
  import { ATTRIBUTION, ATTRIBUTION_URL, conditionsAt, rangeOver, rangeText, showConditions, showsBothUnits } from '../weather';
  import { forecastFor } from '../weather.svelte';
  import { clockNotice, holidayText } from '../notices';
  import { holidaysFor } from '../holidays.svelte';
  import { bestGrid, findScreen, intoRows, saveScreen } from '../screens';
  import { connectedScreens, currentScreen, devParams, emitAppEvent, inTauri, openUrl, quitApp, setMode, win } from '../platform';
  import { orderItems, popupMenu, separator } from '../menus';
  import { applyUpdate, startUpdateChecks } from '../updates';

  /** Transparent margin around the pill so its shadow isn't clipped by the window edge. */
  const MARGIN = 8;
  /** Space between large tiles, as in the styles below. */
  const GAP = 8;
  /** Room a large tile needs, as multiples of its clock's lettering size (see .big in StripTile). */
  const BIG_HEIGHT = { one: 2.08, bothTemps: 2.2 };
  const BIG_WIDTH = { h24: 3.3, h12: 4.05 };
  /** With a screen picked to fill, how often to look whether it has been unplugged or is back. */
  const LOOK_EVERY = 5000;
  const previewFill = !inTauri && devParams.has('fill');

  /** More places than fit across the screen: the last ones are cut off. */
  let clipped = $state(false);
  /** Covering the screen picked in the settings with large tiles, instead of floating. */
  let filled = $state(previewFill);
  let gridW = $state(0);
  let gridH = $state(0);
  let pill = $state<HTMLDivElement>();
  let tiles = $state<HTMLDivElement>();
  let row = $state<HTMLDivElement>();

  const home = $derived(homePlace());
  const dark = $derived(isDark());
  const homeParts = $derived(zonedParts(home.tz, clock.now));

  const chips = $derived(
    orderedPlaces().map((place) => {
      const p = zonedParts(place.tz, clock.now);
      const [lat, lon] = placeCoords(place.tz, place.lat, place.lon, clock.now);
      const forecast = settings.weather ? forecastFor(place) : null;
      const wx = conditionsAt(forecast, clock.now, clock.now);
      // The high and low for the whole of the day there.
      const range = wx && rangeOver(forecast, zonedMidnight(place.tz, p), zonedMidnight(place.tz, addDays(p, 1)), clock.now);
      return {
        place,
        isHome: place.id === home.id,
        time: formatTime(p, settings.hour12),
        dayCmp: compareYMD(p, homeParts),
        weekday: WEEKDAYS[p.wd],
        sky: tileSky((t) => sunAt(t, lat, lon), clock.now, dark, settings.palette),
        weather: wx && showConditions(wx, settings.tempUnit),
        range: range && rangeText(range, settings.tempUnit),
        holiday: holidayText(holidaysFor(place, clock.now)),
        clockChange: clockNotice(place, home, clock.now, settings.hour12),
      };
    }),
  );

  const bothTemps = $derived(settings.weather && showsBothUnits(settings.tempUnit));
  const grid = $derived(
    bestGrid(chips.length, gridW, gridH, GAP, settings.hour12 ? BIG_WIDTH.h12 : BIG_WIDTH.h24, bothTemps ? BIG_HEIGHT.bothTemps : BIG_HEIGHT.one),
  );

  function onMouseDown(e: MouseEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    if (e.detail >= 2) {
      void setMode('expanded');
      return;
    }
    if (!filled) win.startDragging();
  }

  async function toggleFill() {
    const here = filled ? null : await currentScreen();
    settings.stripFill = here && saveScreen(here);
  }

  async function openSettings() {
    await emitAppEvent('open-settings', null);
    await setMode('expanded');
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    void popupMenu(async (m) => [
      await m.MenuItem.new({ text: 'Open expanded view', action: () => void setMode('expanded') }),
      await m.MenuItem.new({ text: 'Settings…', action: () => void openSettings() }),
      await separator(m),
      await m.CheckMenuItem.new({
        text: 'Keep on top of other windows',
        checked: settings.stripOnTop,
        action: () => (settings.stripOnTop = !settings.stripOnTop),
      }),
      await m.CheckMenuItem.new({
        text: 'Fill this screen with large clocks',
        checked: filled,
        action: () => void toggleFill(),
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

  /** Sizes the window to the strip, or to the screen it fills. */
  async function fitOnce() {
    const target = inTauri && settings.stripFill && findScreen(settings.stripFill, await connectedScreens());
    if (target) {
      filled = true;
      await win.place(target.work);
      return;
    }
    const leaving = filled && !previewFill;
    filled = previewFill;
    await tick();
    if (!pill || !tiles) return;
    const here = await currentScreen();
    // From the page's pixels to the screen's. Not the window's own scale: that leaves out the text
    // size set in Windows' accessibility settings, which enlarges the page but not the window.
    const px = devicePixelRatio;
    const r = pill.getBoundingClientRect();
    // The width it would like, counting tiles cut off for lack of room...
    const hidden = tiles.scrollWidth - tiles.clientWidth;
    const want = Math.ceil((Math.ceil(r.width + hidden) + MARGIN * 2) * px);
    // ...but never wider than the screen it is on, so the buttons at the end stay in reach.
    const room = here?.work.width ?? Math.round(innerWidth * px);
    const width = Math.min(want, room);
    const height = Math.ceil((Math.ceil(r.height) + MARGIN * 2) * px);
    clipped = want > room;
    // Back to floating: near the top of the screen, in the middle.
    const at = leaving &&
      here && {
        x: here.work.x + Math.round((here.work.width - width) / 2),
        y: here.work.y + Math.round(here.work.height / 12),
      };
    await win.place({ ...at, width, height });
  }

  let fitting = false;
  let fitAgain = false;

  /** One at a time, so an older size can't land after a newer one. */
  async function fit() {
    fitAgain = true;
    if (fitting) return;
    fitting = true;
    try {
      while (fitAgain) {
        fitAgain = false;
        await fitOnce();
      }
    } catch (e) {
      console.warn("Couldn't size the strip:", e);
    } finally {
      fitting = false;
    }
  }

  // The strip is measured again whenever its contents change. The row is watched too because it keeps
  // its full width when there is no room for it, while the pill around it stays the same.
  $effect(() => {
    if (!pill || !row) return;
    const ro = new ResizeObserver(() => void fit());
    ro.observe(pill);
    ro.observe(row);
    return () => ro.disconnect();
  });

  $effect(() => {
    const fill = settings.stripFill;
    untrack(() => void fit());
    if (!fill) return;
    const look = setInterval(() => void fit(), LOOK_EVERY);
    return () => clearInterval(look);
  });

  $effect(() => {
    void win.setAlwaysOnTop(settings.stripOnTop);
  });

  onMount(() => {
    // Another screen may have more room, or less, and other scaling. After a drag, once it settles:
    // Windows undoes a change of size made while the window is being dragged.
    let settle: ReturnType<typeof setTimeout> | undefined;
    const unlisten = win.onMoved(() => {
      clearTimeout(settle);
      settle = setTimeout(() => void fit(), 200);
    });
    const onResize = () => void fit();
    addEventListener('resize', onResize);
    // Someone who keeps to the strip would otherwise never see that an update is ready.
    const stopUpdates = startUpdateChecks();
    return () => {
      removeEventListener('resize', onResize);
      void unlisten.then((f) => f());
      clearTimeout(settle);
      stopUpdates();
    };
  });
</script>

{#snippet tile(c: (typeof chips)[number])}
  <StripTile
    big={filled}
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
{/snippet}

{#snippet buttons()}
  {#if ui.updateVersion}
    <button
      class="update"
      onclick={applyUpdate}
      disabled={ui.updating}
      title={ui.updateError || `WorldTime ${ui.updateVersion} is ready. Click to install it and restart.`}
      aria-label={ui.updating ? 'Updating' : `Update to ${ui.updateVersion}`}
    >
      <ArrowDownToLine size={filled ? 16 : 12} strokeWidth={2.6} />{#if ui.updating}{filled ? '…' : 'Updating…'}{:else}{ui.updateError ? 'Retry' : 'Update'}{/if}
    </button>
  {/if}
  <button class="expand" title="Expanded view (Ctrl+Alt+T)" aria-label="Expanded view" onclick={() => setMode('expanded')}>
    <Maximize2 size={filled ? 18 : 14} />
  </button>
{/snippet}

<div class="stage" class:filled style:padding={filled ? null : `${MARGIN}px`}>
  {#if filled}
    <div
      class="board"
      role="toolbar"
      tabindex="-1"
      aria-label="World clocks"
      onmousedown={onMouseDown}
      oncontextmenu={onContextMenu}
    >
      <div class="grid" class:both-temps={bothTemps} bind:clientWidth={gridW} bind:clientHeight={gridH} style:font-size="{grid.size}px">
        {#each intoRows(chips, grid.rows) as line, i (i)}
          <div class="line">
            {#each line as c (c.place.id)}{@render tile(c)}{/each}
          </div>
        {/each}
      </div>
      <div class="rail">{@render buttons()}</div>
    </div>
  {:else}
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
        <div class="row" bind:this={row}>
          {#each chips as c (c.place.id)}{@render tile(c)}{/each}
        </div>
      </div>
      {@render buttons()}
    </div>
  {/if}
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
    min-width: 0;
    overflow: hidden;
    /* Room inside the clipping for the home tile's outline, without moving anything. */
    padding: 0.25rem;
    margin: -0.25rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    width: max-content;
  }
  .row > :global(*) {
    flex: none;
  }
  /* Cut-off tiles fade out rather than stopping at a hard edge. */
  .tiles.clipped {
    mask-image: linear-gradient(to right, #000 calc(100% - 2.5rem), transparent);
  }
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

  /* Filling a whole screen: large tiles in rows, with the buttons in a slim rail along the edge. */
  .stage.filled {
    display: block;
    width: 100vw;
    height: 100vh;
  }
  .board {
    display: flex;
    gap: 8px;
    width: 100%;
    height: 100%;
    padding: 8px;
    background: var(--bg);
    cursor: default;
    outline: none;
  }
  .grid {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    min-height: 0;
  }
  .grid.both-temps {
    --foot: 1.78em;
  }
  .line {
    flex: 1 1 0;
    display: flex;
    gap: 8px;
    min-height: 0;
  }
  .rail {
    flex: none;
    width: 48px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  .rail .expand {
    width: 48px;
    height: 48px;
    margin: 0;
    color: var(--muted);
  }
  .rail .update {
    flex-direction: column;
    justify-content: center;
    width: 100%;
    min-height: 44px;
    height: auto;
    margin: 0;
    padding: 0.4rem 0;
    border-radius: 12px;
    font-size: 12px;
    line-height: 1.25;
    text-align: center;
  }
  @media (orientation: portrait) {
    .board {
      flex-direction: column;
    }
    .rail {
      flex-direction: row;
      width: auto;
      height: 48px;
    }
    .rail .update {
      width: 60px;
    }
  }
</style>
