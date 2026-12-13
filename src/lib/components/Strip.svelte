<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { House, Maximize2, RotateCcw } from '@lucide/svelte';
  import { clock, homePlace, isDark, settings } from '../store.svelte';
  import { HOUR, MINUTE, WEEKDAYS, compareYMD, formatRelative, formatTime, zonedParts } from '../time';
  import { sunAt } from '../sun';
  import { orbColor } from '../sky';
  import { placeCoords } from '../ribbon';
  import { devParams, inTauri, quitApp, setMode, win } from '../platform';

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
    settings.places.map((place) => {
      const p = zonedParts(place.tz, display);
      const [lat, lon] = placeCoords(place.tz, place.lat, place.lon, display);
      const sun = sunAt(display, lat, lon);
      return {
        place,
        isHome: place.id === home.id,
        time: formatTime(p, settings.hour12),
        dayCmp: compareYMD(p, homeParts),
        weekday: WEEKDAYS[p.wd],
        sky: orbColor(sun),
        daylight: sun.elev > -0.83,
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

  async function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    if (!inTauri) return;
    const { Menu, MenuItem, CheckMenuItem, PredefinedMenuItem } = await import('@tauri-apps/api/menu');
    const menu = await Menu.new({
      items: [
        await MenuItem.new({ text: 'Open expanded view', action: () => void setMode('expanded') }),
        await CheckMenuItem.new({
          text: 'Keep on top of other windows',
          checked: settings.stripOnTop,
          action: () => (settings.stripOnTop = !settings.stripOnTop),
        }),
        await PredefinedMenuItem.new({ item: 'Separator' }),
        await MenuItem.new({ text: 'Quit WorldTime', action: () => void quitApp() }),
      ],
    });
    await menu.popup();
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
    class:dark
    bind:this={pill}
    role="toolbar"
    tabindex="-1"
    aria-label="World clocks"
    onmousedown={onMouseDown}
    oncontextmenu={onContextMenu}
  >
    {#each chips as c (c.place.id)}
      <div class="chip" class:home={c.isHome} title="{c.place.name} · {c.place.subtitle}">
        <span class="orb" class:daylight={c.daylight} style:--sky={c.sky}></span>
        <span class="txt">
          <span class="cname">
            {#if c.isHome}<House size={10} strokeWidth={2.8} />{/if}{c.place.name}
          </span>
          <span class="ctime" class:shifted={offset !== 0}>
            {c.time.main}{#if c.time.period}<small>{c.time.period}</small>{/if}
            {#if c.dayCmp !== 0}<em class:prev={c.dayCmp < 0}>{c.weekday}</em>{/if}
          </span>
        </span>
      </div>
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
    width: max-content;
    height: 3.25rem;
    padding: 0 0.35rem 0 0.4rem;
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
  .chip {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.8rem;
    height: 2.15rem;
  }
  .chip + .chip {
    border-left: 1px solid var(--strip-sep);
  }
  .orb {
    width: 0.62rem;
    height: 0.62rem;
    border-radius: 50%;
    flex: none;
    background: var(--sky);
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.1);
  }
  .dark .orb {
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  }
  .orb.daylight,
  .dark .orb.daylight {
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--sky) 35%, transparent);
  }
  .txt {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }
  .cname {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    font-size: 0.64rem;
    font-weight: 650;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .home .cname {
    color: var(--accent);
  }
  .ctime {
    font-size: 1.08rem;
    font-weight: 650;
    letter-spacing: -0.015em;
    font-variant-numeric: tabular-nums;
    transition: color 140ms;
  }
  .ctime.shifted {
    color: var(--accent);
  }
  .ctime small {
    font-size: 0.62rem;
    font-weight: 600;
    margin-left: 0.1rem;
    color: var(--muted);
  }
  .ctime em {
    font-style: normal;
    font-size: 0.6rem;
    font-weight: 700;
    margin-left: 0.3rem;
    padding: 0.06rem 0.26rem;
    border-radius: 4px;
    vertical-align: 0.12rem;
    color: var(--next);
    background: color-mix(in srgb, var(--next) 13%, transparent);
  }
  .ctime em.prev {
    color: var(--prev);
    background: color-mix(in srgb, var(--prev) 13%, transparent);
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
