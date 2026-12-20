<script lang="ts">
  import { Check, Droplet, GripVertical, House, Pencil, Undo2, X } from '@lucide/svelte';
  import Ribbon from './Ribbon.svelte';
  import WeatherIcon from './WeatherIcon.svelte';
  import type { Place } from '../places';
  import type { PaletteId } from '../sky';
  import { phaseOf, sunAt } from '../sun';
  import { placeCoords } from '../ribbon';
  import { ATTRIBUTION, type ShownWeather } from '../weather';
  import {
    compareYMD,
    formatDate,
    formatOffset,
    formatSpan,
    formatTime,
    offsetMinutes,
    zoneAbbr,
    zonedParts,
  } from '../time';

  interface Props {
    place: Place;
    home: Place;
    isHome: boolean;
    t0: number;
    /** Hours across the board. */
    hours: number;
    /** The instant shown, or the start of the selected span. */
    display: number;
    /** A selected span [start, end), if any. */
    span: [number, number] | null;
    live: boolean;
    dark: boolean;
    palette: PaletteId;
    hour12: boolean;
    /** The weather at the instant shown (or across the selected span); null hides it. */
    weather: ShownWeather | null;
    lifted: boolean;
    /** Start renaming (asked for from the right-click menu). */
    renameNow?: boolean;
    onrenamestart?: () => void;
    onreorder: (e: PointerEvent, id: string) => void;
    onremove: (id: string) => void;
    onsethome: (id: string) => void;
    onrename: (id: string, name: string, subtitle: string) => void;
  }
  let {
    place,
    home,
    isHome,
    t0,
    hours,
    display,
    span,
    live,
    dark,
    palette,
    hour12,
    weather,
    lifted,
    renameNow = false,
    onrenamestart,
    onreorder,
    onremove,
    onsethome,
    onrename,
  }: Props = $props();

  const p = $derived(zonedParts(place.tz, display));
  const hp = $derived(zonedParts(home.tz, display));
  const diff = $derived(offsetMinutes(place.tz, display) - offsetMinutes(home.tz, display));
  const dayCmp = $derived(compareYMD(p, hp));
  const time = $derived(formatTime(p, hour12));
  const spanText = $derived(span ? formatSpan(place.tz, span[0], span[1], hour12) : null);
  const abbr = $derived(zoneAbbr(place.tz, display));
  // Part of the day at the instant shown (the middle of a span), for the weather icon.
  const phase = $derived.by(() => {
    const t = span ? (span[0] + span[1]) / 2 : display;
    return phaseOf(sunAt(t, ...placeCoords(place.tz, place.lat, place.lon, t)));
  });
  const renamed = $derived(place.name !== place.origName || place.subtitle !== place.origSubtitle);

  let editing = $state(false);
  let nameDraft = $state('');
  let subDraft = $state('');
  let nameInput = $state<HTMLInputElement>();

  function startEdit() {
    nameDraft = place.name;
    subDraft = place.subtitle;
    editing = true;
  }
  function commit() {
    if (!editing) return;
    editing = false;
    onrename(place.id, nameDraft, subDraft);
  }
  function restore() {
    nameDraft = place.origName;
    subDraft = place.origSubtitle;
    // The undo button goes away now; keep the focus in the editor so it doesn't close.
    nameInput?.focus();
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      editing = false;
    }
  }
  function onFocusOut(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && (e.currentTarget as HTMLElement).contains(next)) return;
    commit();
  }
  $effect(() => {
    if (renameNow && !editing) {
      startEdit();
      onrenamestart?.();
    }
  });
  const focusSelect = (el: HTMLInputElement) => {
    el.focus();
    el.select();
  };
</script>

<div class="row" class:home={isHome} class:lifted class:spanning={spanText}>
  <div class="info">
    <button class="grip" title="Drag to reorder" aria-label="Drag to reorder" onpointerdown={(e) => onreorder(e, place.id)}>
      <GripVertical size={15} />
    </button>
    <div class="offset" title={isHome ? 'Home' : `${formatOffset(diff)} hours from ${home.name}`}>
      {#if isHome}<House size={17} strokeWidth={2.2} />{:else}{formatOffset(diff)}{/if}
    </div>

    {#if editing}
      <div class="place editing" role="group" onfocusout={onFocusOut}>
        <input
          class="edit-name"
          bind:this={nameInput}
          bind:value={nameDraft}
          onkeydown={onKey}
          placeholder={place.origName}
          maxlength="40"
          spellcheck="false"
          {@attach focusSelect}
        />
        <input class="edit-sub" bind:value={subDraft} onkeydown={onKey} placeholder="Description" maxlength="60" spellcheck="false" />
        <div class="edit-actions">
          <button title="Save (Enter)" onclick={commit}><Check size={14} /></button>
          {#if renamed || nameDraft !== place.origName || subDraft !== place.origSubtitle}
            <button title="Back to “{place.origName}”" onclick={restore}><Undo2 size={14} /></button>
          {/if}
        </div>
      </div>
    {:else}
      <div class="place" role="presentation" ondblclick={startEdit}>
        <div class="name-line">
          <span class="name" title={place.name}>{place.name}</span>
          <span class="badge">{abbr}</span>
        </div>
        <div class="sub" title={place.subtitle}>{place.subtitle}</div>
        <div class="actions">
          <button title="Rename" onclick={startEdit}><Pencil size={14} /></button>
          {#if !isHome}
            <button title="Make this home" onclick={() => onsethome(place.id)}><House size={14} /></button>
          {/if}
          <button class="danger" title="Remove" onclick={() => onremove(place.id)}><X size={15} /></button>
        </div>
      </div>
    {/if}

    <div class="wx" class:scrub={!live} class:spanning={spanText} class:both={weather?.alt} title={weather ? `${weather.label}\n${ATTRIBUTION}` : undefined}>
      {#if weather}
        <div class="wx-main" role="img" aria-label={weather.label}>
          <WeatherIcon icon={weather.icon} {phase} size={spanText ? 16 : 18} strokeWidth={2} />
          <span class="wx-temp">{weather.temp}</span>
        </div>
        {#if weather.alt || weather.pop != null}
          <div class="wx-more">
            {#if weather.alt}<span class="wx-alt">{weather.alt}</span>{/if}
            {#if weather.pop != null}
              <span class="wx-pop"><Droplet size={10} strokeWidth={2.4} />{weather.pop}%</span>
            {/if}
          </div>
        {/if}
      {/if}
    </div>

    <div class="clock" class:scrub={!live} class:spanning={spanText}>
      {#if spanText}
        <div class="time span-time">
          {spanText.from.main}{#if spanText.from.period}<span class="period">{spanText.from.period}</span>{/if}<span
            class="dash">–</span
          >{spanText.to.main}{#if spanText.to.period}<span class="period">{spanText.to.period}</span>{/if}
        </div>
        <div class="date" class:prev={dayCmp < 0} class:next={dayCmp > 0}>{spanText.date}</div>
      {:else}
        <div class="time">{time.main}{#if time.period}<span class="period">{time.period}</span>{/if}</div>
        <div class="date" class:prev={dayCmp < 0} class:next={dayCmp > 0}>{formatDate(p)}</div>
      {/if}
    </div>
  </div>
  <Ribbon tz={place.tz} {t0} {hours} {hour12} {dark} {palette} lat={place.lat} lon={place.lon} />
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    padding: 0.5rem var(--pad-r) 0.6rem 0;
    position: relative;
    border-radius: 12px;
    transition:
      background 160ms,
      box-shadow 200ms,
      transform 200ms;
  }
  .row:hover {
    background: var(--hover);
  }
  .row.home {
    background: var(--home);
  }
  .row.home::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0.85rem;
    bottom: 0.85rem;
    width: 3px;
    border-radius: 3px;
    background: var(--accent);
  }
  .row.lifted {
    background: var(--panel-solid);
    box-shadow: var(--shadow-pop);
    transform: scale(1.006);
    z-index: 5;
  }

  .info {
    width: var(--info-w);
    flex: none;
    display: flex;
    align-items: center;
    align-self: stretch;
    padding-top: 0.45rem;
  }
  .grip {
    width: var(--grip-w);
    flex: none;
    align-self: stretch;
    display: grid;
    place-items: center;
    color: var(--faint);
    opacity: 0;
    cursor: grab;
    transition: opacity 120ms;
    touch-action: none;
  }
  .row:hover .grip {
    opacity: 1;
  }
  .lifted .grip {
    cursor: grabbing;
    opacity: 1;
  }
  .offset {
    width: var(--offset-w);
    flex: none;
    overflow: hidden;
    transition:
      width 180ms cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 120ms;
    text-align: center;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    display: flex;
    justify-content: center;
  }
  .home .offset {
    color: var(--accent);
  }
  /* While a stretch of time is selected, the hours-from-home column makes way for the longer times. */
  .spanning .offset {
    width: 0;
    opacity: 0;
  }

  .place {
    flex: 1;
    min-width: 0;
    position: relative;
    padding: 0 0.5rem 0 0.35rem;
  }
  .name-line {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .name {
    font-size: 1.06rem;
    font-weight: 650;
    letter-spacing: -0.012em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge {
    flex: none;
    font-size: 0.6rem;
    font-weight: 650;
    letter-spacing: 0.04em;
    padding: 0.16rem 0.36rem;
    border-radius: 5px;
    color: var(--muted);
    background: var(--hover);
    border: 1px solid var(--border);
  }
  .sub {
    margin-top: 0.15rem;
    font-size: 0.78rem;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .actions {
    position: absolute;
    right: 0.3rem;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    gap: 0.15rem;
    padding: 0.2rem;
    border-radius: 9px;
    background: var(--panel-solid);
    box-shadow: var(--shadow);
    border: 1px solid var(--border);
    opacity: 0;
    pointer-events: none;
    transition: opacity 120ms;
  }
  .row:hover .actions {
    opacity: 1;
    pointer-events: auto;
  }
  .lifted .actions {
    opacity: 0 !important;
  }
  .actions button,
  .edit-actions button {
    width: 1.75rem;
    height: 1.75rem;
    display: grid;
    place-items: center;
    border-radius: 7px;
    color: var(--muted);
    transition:
      background 120ms,
      color 120ms;
  }
  .actions button:hover,
  .edit-actions button:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .actions button.danger:hover {
    background: color-mix(in srgb, var(--danger) 14%, transparent);
    color: var(--danger);
  }

  .editing {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.2rem 0.3rem;
    align-items: center;
  }
  .editing input {
    min-width: 0;
    border: 1px solid var(--border-strong);
    background: var(--input);
    border-radius: 7px;
    padding: 0.18rem 0.4rem;
    outline: none;
  }
  .editing input:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  .edit-name {
    font-size: 0.98rem;
    font-weight: 650;
  }
  .edit-sub {
    font-size: 0.76rem;
    grid-column: 1;
  }
  .edit-actions {
    grid-row: 1 / span 2;
    grid-column: 2;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  /* Weather sits between the name and the clock, with room before the time (which can run wide). */
  .wx {
    width: var(--wx-w);
    flex: none;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-right: 0.7rem;
    color: var(--muted);
  }
  .wx-main {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    height: 1.56rem;
  }
  .wx-temp {
    font-size: 1rem;
    font-weight: 600;
    color: var(--text);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .wx.scrub .wx-temp {
    color: var(--accent);
  }
  /* Across a stretch of time: a range, smaller and in plain ink so it doesn't read as part of the times. */
  .wx.spanning .wx-main {
    gap: 0.2rem;
  }
  .wx.spanning .wx-temp {
    font-size: 0.84rem;
    color: var(--text);
  }
  /* Under it: the temperature in the other unit, when both are shown, and the chance of rain. */
  .wx-more {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.1rem;
    white-space: nowrap;
  }
  .wx-alt {
    font-size: 0.8rem;
    line-height: 1.1;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .wx.spanning .wx-alt {
    font-size: 0.74rem;
  }
  /* Two ranges, perhaps below zero, need more: some of what the hours-from-home column gave up. */
  .wx.both.spanning {
    width: calc(var(--wx-w) + 0.9rem);
  }
  .wx-pop {
    display: flex;
    align-items: center;
    gap: 0.12rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--prev);
    font-variant-numeric: tabular-nums;
  }

  .clock {
    width: var(--clock-w);
    flex: none;
    text-align: right;
    padding-right: 0.85rem;
  }
  .clock.spanning {
    width: auto;
  }
  .time.span-time {
    font-size: 1.12rem;
    line-height: 1.4;
    white-space: nowrap;
  }
  .dash {
    margin: 0 0.18rem;
    font-weight: 500;
    color: var(--muted);
  }
  .time {
    font-size: 1.42rem;
    font-weight: 650;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
    transition: color 160ms;
  }
  .period {
    font-size: 0.7rem;
    font-weight: 600;
    margin-left: 0.15rem;
    color: var(--muted);
    letter-spacing: 0.02em;
  }
  .scrub .time {
    color: var(--accent);
  }
  .date {
    margin-top: 0.1rem;
    font-size: 0.74rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .date.prev {
    color: var(--prev);
    font-weight: 550;
  }
  .date.next {
    color: var(--next);
    font-weight: 550;
  }
</style>
