<script lang="ts">
  import { CalendarHeart, ClockArrowDown, ClockArrowUp, House, Moon, Sun, Sunrise, Sunset } from '@lucide/svelte';
  import WeatherIcon from './WeatherIcon.svelte';
  import { PHASE_LABEL } from '../sun';
  import type { TileSky } from '../sky';
  import type { ClockNotice } from '../notices';
  import { ATTRIBUTION, type ShownWeather } from '../weather';

  interface Props {
    name: string;
    subtitle?: string;
    time: { main: string; period: string };
    /** "Sat" / "Mon" when this place is on a different day from home. */
    dayTag?: string | null;
    /** The different day is the day before home's (otherwise the day after). */
    dayPrev?: boolean;
    isHome?: boolean;
    sky: TileSky;
    /** The weather there at the time shown: its icon replaces the part-of-day icon, temperature beneath. */
    weather?: ShownWeather | null;
    /** "Today: high 77°, low 64°", for the tooltip. */
    range?: string | null;
    /** "Easter Monday, a public holiday": that day is a public holiday there. */
    holiday?: string | null;
    /** Clocks changing there within the week. */
    clockChange?: ClockNotice | null;
  }
  let {
    name,
    subtitle = '',
    time,
    dayTag = null,
    dayPrev = false,
    isHome = false,
    sky,
    weather = null,
    range = null,
    holiday = null,
    clockChange = null,
  }: Props = $props();

  const ICONS = { night: Moon, dawn: Sunrise, morning: Sun, midday: Sun, afternoon: Sun, evening: Sunset };
  const Icon = $derived(ICONS[sky.phase]);
  const phase = $derived(PHASE_LABEL[sky.phase]);
  // A soft sheen over the slice of sky, so the tile reads as a little glass pane.
  const background = $derived(`linear-gradient(180deg, rgba(255,255,255,0.13), rgba(255,255,255,0) 55%), ${sky.bg}`);
  const tooltip = $derived(
    [
      [name, subtitle, weather?.label ?? phase].filter(Boolean).join(' · '),
      weather && range,
      holiday,
      ...(clockChange?.lines ?? []),
      weather && ATTRIBUTION,
    ]
      .filter(Boolean)
      .join('\n'),
  );
</script>

<div
  class="tile"
  class:home={isHome}
  class:halo={sky.halo}
  class:light-ink={sky.inkLight}
  style:background
  style:color={sky.ink}
  title={tooltip}
>
  {#if weather}
    <span class="icon wx" role="img" aria-label={weather.label}>
      <WeatherIcon icon={weather.icon} phase={sky.phase} size={15} />
      <b class="temp">{weather.temp}</b>
    </span>
  {:else}
    <span class="icon" role="img" aria-label={phase}><Icon size={17} strokeWidth={2.1} /></span>
  {/if}
  <span class="txt">
    <span class="name">
      <span class="label">{#if isHome}<House size={10} strokeWidth={2.8} />{/if}{name}</span>
      {#if holiday}<em class="chip holiday"><CalendarHeart size={10} strokeWidth={2.4} aria-hidden="true" />Holiday</em>{/if}
    </span>
    <span class="time">
      {time.main}{#if time.period}<small>{time.period}</small>{/if}
      {#if dayTag}<em class="day" class:prev={dayPrev}>{dayTag}</em>{/if}
      {#if clockChange}
        <em class="chip clock">
          {#if clockChange.forward}<ClockArrowUp size={10.5} strokeWidth={2.4} aria-hidden="true" />{:else}<ClockArrowDown
              size={10.5}
              strokeWidth={2.4}
              aria-hidden="true"
            />{/if}{clockChange.short}
        </em>
      {/if}
    </span>
  </span>
</div>

<style>
  .tile {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0 0.85rem 0 0.7rem;
    height: 2.65rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1px rgba(20, 24, 50, 0.07);
    white-space: nowrap;
  }
  :global([data-theme='dark']) .tile {
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.08),
      inset 0 0 0 1px rgba(255, 255, 255, 0.05);
  }
  .tile.home {
    outline: 2px solid var(--accent);
    outline-offset: 1.5px;
  }
  /* Around sunrise and sunset a tile holds both darker and lighter colour: a soft halo keeps
     the lettering crisp across all of it. */
  .tile.halo {
    text-shadow:
      0 0 2px rgba(255, 255, 255, 0.6),
      0 0 7px rgba(255, 255, 255, 0.45);
  }
  .tile.halo.light-ink {
    text-shadow:
      0 0 2px rgba(0, 0, 0, 0.45),
      0 0 7px rgba(0, 0, 0, 0.3);
  }
  .tile.halo .icon {
    filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.6));
  }
  .tile.halo.light-ink .icon {
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.45));
  }
  .icon {
    display: grid;
    place-items: center;
    flex: none;
    opacity: 0.92;
  }
  /* Weather icon with the temperature tucked underneath, so the tile stays its usual width. */
  .icon.wx {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.05rem;
  }
  .icon.wx .temp {
    font-size: 0.66rem;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .txt {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.64rem;
    font-weight: 650;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .name .label {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    opacity: 0.85;
  }
  .home .name .label {
    opacity: 1;
  }
  .time {
    display: flex;
    align-items: baseline;
    font-size: 1.08rem;
    font-weight: 650;
    letter-spacing: -0.015em;
    font-variant-numeric: tabular-nums;
  }
  .time small {
    font-size: 0.62rem;
    font-weight: 600;
    margin-left: 0.1rem;
    opacity: 0.8;
  }
  /* "MON" / "SAT", "+1h Sun", "Holiday": little labels in the app's own colours, readable on any sky. */
  em {
    font-style: normal;
    font-weight: 700;
    letter-spacing: 0;
    text-transform: none;
    line-height: 1.2;
    border-radius: 4px;
    background: var(--strip-bg);
    text-shadow: none;
  }
  .time em {
    align-self: center;
    font-size: 0.6rem;
    margin-left: 0.3rem;
    padding: 0.06rem 0.26rem;
  }
  .time em.day {
    color: var(--next);
  }
  .time em.day.prev {
    color: var(--prev);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.16rem;
  }
  .time .chip.clock {
    padding: 0.06rem 0.28rem 0.06rem 0.22rem;
    color: var(--accent);
  }
  .chip.holiday {
    font-size: 0.58rem;
    padding: 0.05rem 0.28rem 0.05rem 0.22rem;
    color: var(--holiday);
  }
</style>
