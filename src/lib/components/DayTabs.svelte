<script lang="ts">
  import { CalendarDays } from '@lucide/svelte';
  import { MONTHS, WEEKDAYS, addDays, sameYMD, weekdayOf, type YMD } from '../time';

  interface Props {
    today: YMD;
    day: YMD;
    onselect: (d: YMD) => void;
  }
  let { today, day, onselect }: Props = $props();

  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(today, i - 1)));
  const extra = $derived(days.some((d) => sameYMD(d, day)) ? null : day);
  const iso = (d: YMD) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;

  let picker: HTMLInputElement;
  function openPicker() {
    picker.value = iso(day);
    try {
      picker.showPicker();
    } catch {
      picker.click();
    }
  }
  function picked() {
    const [y, m, d] = picker.value.split('-').map(Number);
    if (y && m && d) onselect({ y, m, d });
  }
</script>

<div class="tabs" role="tablist" aria-label="Day">
  {#each days as d (iso(d))}
    {@const isToday = sameYMD(d, today)}
    <button
      role="tab"
      aria-selected={sameYMD(d, day)}
      class:active={sameYMD(d, day)}
      class:today={isToday}
      title={`${WEEKDAYS[weekdayOf(d)]}, ${MONTHS[d.m - 1]} ${d.d}`}
      onclick={() => onselect(d)}
    >
      <span class="wd">{isToday ? 'Today' : WEEKDAYS[weekdayOf(d)]}</span>
      <span class="dn">{d.d}</span>
    </button>
  {/each}
  {#if extra}
    <button role="tab" aria-selected="true" class="active">
      <span class="wd">{WEEKDAYS[weekdayOf(extra)]}</span>
      <span class="dn">{MONTHS[extra.m - 1]} {extra.d}</span>
    </button>
  {/if}
  <span class="cal-wrap">
    <button class="cal" title="Pick a date" onclick={openPicker}><CalendarDays size={16} /></button>
    <input class="picker" type="date" bind:this={picker} onchange={picked} tabindex="-1" aria-hidden="true" />
  </span>
</div>

<style>
  .tabs {
    display: flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.2rem;
    border-radius: 12px;
    background: var(--hover);
    border: 1px solid var(--border);
  }
  button {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    height: 1.95rem;
    padding: 0 0.6rem;
    border-radius: 9px;
    font-size: 0.8rem;
    color: var(--muted);
    transition:
      background 120ms,
      color 120ms,
      box-shadow 160ms;
    align-items: center;
  }
  button:hover {
    color: var(--text);
  }
  .wd {
    font-weight: 500;
  }
  .dn {
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .today .wd {
    color: var(--accent);
    font-weight: 650;
  }
  .active {
    background: var(--panel-solid);
    color: var(--text);
    box-shadow:
      0 1px 2px rgba(0, 0, 0, 0.06),
      0 2px 8px rgba(0, 0, 0, 0.06);
  }
  .cal-wrap {
    position: relative;
    display: flex;
  }
  .cal {
    width: 2rem;
    padding: 0;
    justify-content: center;
  }
  .picker {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
    border: 0;
    padding: 0;
  }
</style>
