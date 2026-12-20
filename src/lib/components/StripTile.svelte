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
    /** A large tile that fills the space it is given; its lettering follows the font size around it. */
    big?: boolean;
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
    big = false,
  }: Props = $props();

  const ICONS = { night: Moon, dawn: Sunrise, morning: Sun, midday: Sun, afternoon: Sun, evening: Sunset };
  const Icon = $derived(ICONS[sky.phase]);
  const phase = $derived(PHASE_LABEL[sky.phase]);
  /** A large tile has one line for the weather and notices: with several, they are kept brief... */
  const noticeCount = $derived([dayTag, clockChange, holiday].filter(Boolean).length);
  const crowded = $derived(big && noticeCount > 1);
  /** ...and with all of them, the holiday's icon goes beside the name instead. */
  const holidayByName = $derived(!big || noticeCount > 2);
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

{#snippet conditions(size: number | string, sunSize: number | string)}
  {#if weather}
    <span class="icon wx" class:both={weather.alt} role="img" aria-label={weather.label}>
      <WeatherIcon icon={weather.icon} phase={sky.phase} {size} />
      <span class="temps"
        ><b class="temp">{weather.temp}</b>{#if weather.alt}<b class="temp">{weather.alt}</b>{/if}</span
      >
    </span>
  {:else}
    <span class="icon" role="img" aria-label={phase}><Icon size={sunSize} strokeWidth={2.1} /></span>
  {/if}
{/snippet}

{#snippet heading()}
  <span class="name">
    <span class="label"
      >{#if isHome}<House size={big ? '0.95em' : 10} strokeWidth={2.8} />{/if}<span class="who">{name}</span></span
    >
    {#if holidayByName}{@render holidayChip()}{/if}
  </span>
{/snippet}

{#snippet holidayChip()}
  {#if holiday}
    <em class="chip holiday" aria-label="Holiday"
      >{#if !crowded || holidayByName}<CalendarHeart
          size={big ? '1.1em' : 10}
          strokeWidth={2.4}
          aria-hidden="true"
        />{/if}{crowded && holidayByName ? '' : 'Holiday'}</em
    >
  {/if}
{/snippet}

{#snippet notices()}
  {#if dayTag}<em class="day" class:prev={dayPrev}>{dayTag}</em>{/if}
  {#if clockChange}
    {@const Clock = clockChange.forward ? ClockArrowUp : ClockArrowDown}
    <em class="chip clock"
      >{#if !crowded}<Clock size={big ? '1.1em' : 10.5} strokeWidth={2.4} aria-hidden="true" />{/if}{clockChange.short}</em
    >
  {/if}
{/snippet}

<div
  class="tile"
  class:big
  class:home={isHome}
  class:halo={sky.halo}
  class:light-ink={sky.inkLight}
  style:background
  style:color={sky.ink}
  title={tooltip}
>
  {#if big}
    {@render heading()}
    <span class="time">{time.main}{#if time.period}<small>{time.period}</small>{/if}</span>
    <span class="foot">
      {@render conditions('1.35em', '1.35em')}
      <span class="notices" class:crowded>{#if !holidayByName}{@render holidayChip()}{/if}{@render notices()}</span>
    </span>
  {:else}
    {@render conditions(15, 17)}
    <span class="txt">
      {@render heading()}
      <span class="time">
        {time.main}{#if time.period}<small>{time.period}</small>{/if}
        {@render notices()}
      </span>
    </span>
  {/if}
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
  .temps {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  /* Both units: two short lines, which still fit beneath the icon. */
  .icon.wx.both .temp {
    font-size: 0.62rem;
    line-height: 1.04;
    letter-spacing: -0.01em;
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
  em.day {
    color: var(--next);
  }
  em.day.prev {
    color: var(--prev);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.16rem;
  }
  .chip.clock {
    color: var(--accent);
  }
  .time .chip.clock {
    padding: 0.06rem 0.28rem 0.06rem 0.22rem;
  }
  .chip.holiday {
    font-size: 0.58rem;
    padding: 0.05rem 0.28rem 0.05rem 0.22rem;
    color: var(--holiday);
  }

  /* Large tile: the place, its clock, then the weather and any notices. Everything is sized from the
     clock's lettering (the font size set by the strip). If these change, so do BIG_WIDTH and
     BIG_HEIGHT in Strip.svelte, the room they take up. */
  .tile.big {
    flex: 1 1 0;
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 0.07em;
    min-width: 0;
    height: auto;
    padding: 0.1em 0.24em;
    border-radius: 14px;
    overflow: hidden;
  }
  .tile.big.home {
    outline-width: 3px;
  }
  .big .name {
    font-size: 0.27em;
    line-height: 1.2;
    gap: 0.4em;
  }
  .big .label {
    gap: 0.3em;
    min-width: 0;
  }
  .big .who {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .big .time {
    font-size: 1em;
    line-height: 1;
    letter-spacing: -0.025em;
  }
  .big .time small {
    font-size: 0.38em;
    letter-spacing: 0;
    margin-left: 0.15em;
  }
  .big .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4em;
    /* Set by the strip for all tiles alike, so those without weather still line up. */
    height: var(--foot, 1.35em);
    font-size: 0.27em;
  }
  .big .icon.wx {
    flex-direction: row;
    gap: 0.3em;
  }
  .big .icon.wx .temp {
    font-size: 1em;
  }
  .big .icon.wx.both .temp {
    font-size: 0.8em;
    line-height: 1.1;
  }
  .big .notices {
    display: flex;
    gap: 0.3em;
  }
  .big em,
  .big .chip.holiday {
    flex: none;
    font-size: 0.82em;
    padding: 0.06em 0.4em;
    border-radius: 0.3em;
  }
  .big .crowded em {
    font-size: 0.74em;
  }
  .big .chip {
    gap: 0.22em;
  }
</style>
