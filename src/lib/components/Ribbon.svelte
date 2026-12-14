<script lang="ts">
  import { buildRibbon } from '../ribbon';
  import type { PaletteId } from '../sky';

  interface Props {
    tz: string;
    t0: number;
    /** Hours across the board (23 or 25 on a day home's clocks change). */
    hours?: number;
    hour12: boolean;
    dark: boolean;
    palette: PaletteId;
    lat: number | null;
    lon: number | null;
  }
  let { tz, t0, hours = 24, hour12, dark, palette, lat, lon }: Props = $props();

  const cells = $derived(buildRibbon(tz, t0, { hour12, dark, palette, lat, lon }, hours));
</script>

<div class="ribbon">
  {#each cells as c, i (i)}
    <div
      class="cell"
      class:marker={c.marker}
      class:start={c.segStart}
      class:end={c.segEnd}
      class:dark={c.dark}
      style:color={c.marker ? null : c.ink}
    >
      <div class="bg" style:background={c.bg}></div>
      {#if c.marker}
        <span class="weekday">{c.weekday}</span>
        <span class="mon">{c.month}</span>
        <span class="dnum">{c.day}</span>
      {:else}
        <span class="hr">{c.label}</span>
        {#if c.sub}<span class="sub">{c.sub}</span>{/if}
      {/if}
    </div>
  {/each}
</div>

<style>
  .ribbon {
    flex: 1;
    min-width: 0;
    display: flex;
    position: relative;
    height: 2.55rem;
    margin-top: 0.95rem;
  }
  .cell {
    flex: 1 1 0;
    min-width: 0;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }
  .bg {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 -1px 0 rgba(0, 0, 0, 0.05);
  }
  :global([data-theme='dark']) .bg {
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.07),
      inset 0 -1px 0 rgba(0, 0, 0, 0.25);
  }
  .cell.start .bg {
    left: 2px;
    border-top-left-radius: 10px;
    border-bottom-left-radius: 10px;
  }
  .cell.end .bg {
    right: 2px;
    border-top-right-radius: 10px;
    border-bottom-right-radius: 10px;
  }
  .cell:first-child .bg {
    left: 0;
  }
  .cell:last-child .bg {
    right: 0;
  }
  .hr {
    position: relative;
    font-size: 0.92rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
  }
  .sub {
    position: relative;
    font-size: 0.56rem;
    font-weight: 600;
    opacity: 0.8;
    margin-top: 0.18rem;
    letter-spacing: 0.02em;
  }
  /* High contrast: heavier lettering and full-strength minutes. */
  :global([data-palette='contrast']) .hr {
    font-weight: 650;
  }
  :global([data-palette='contrast']) .sub {
    opacity: 1;
  }
  .marker {
    color: #fff;
  }
  .marker .bg::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(180deg, rgba(20, 22, 52, 0.5), rgba(20, 22, 52, 0.6));
  }
  .mon {
    position: relative;
    font-size: 0.52rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    opacity: 0.82;
  }
  .dnum {
    position: relative;
    font-size: 0.92rem;
    font-weight: 700;
    margin-top: 0.1rem;
    font-variant-numeric: tabular-nums;
  }
  .weekday {
    position: absolute;
    top: -0.95rem;
    left: 50%;
    transform: translateX(-50%);
    font-size: 0.58rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--faint);
    white-space: nowrap;
  }
</style>
