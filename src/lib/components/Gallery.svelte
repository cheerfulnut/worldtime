<script lang="ts">
  // Browser preview only (?view=gallery): every colour scheme side by side, as a full-view
  // row and as strip tiles at each part of the day. Not part of the app itself.
  import Ribbon from './Ribbon.svelte';
  import StripTile from './StripTile.svelte';
  import { PALETTE_IDS, paletteInfo, tileSky } from '../sky';
  import { sunAt } from '../sun';
  import { formatTime, zonedParts } from '../time';
  import { isDark, settings } from '../store.svelte';

  // A sample place: 35°N on the Greenwich meridian (so UTC is local time) at the March equinox.
  const LAT = 35;
  const LON = 0;
  const t0 = Date.UTC(2026, 2, 20);
  const SAMPLES: [string, number][] = [
    ['Dawn', 5 * 60 + 50],
    ['Morning', 8 * 60 + 30],
    ['Midday', 12 * 60],
    ['Afternoon', 15 * 60 + 30],
    ['Evening', 18 * 60 + 10],
    ['Night', 22 * 60],
  ];
  const dark = $derived(isDark());
  const sun = (t: number) => sunAt(t, LAT, LON);
</script>

<div class="gallery">
  {#each PALETTE_IDS as id (id)}
    {@const info = paletteInfo(id)}
    <section>
      <h2>{info.label} <span>{info.hint}</span></h2>
      <div class="row">
        <Ribbon tz="UTC" {t0} hour12={settings.hour12} {dark} palette={id} lat={LAT} lon={LON} />
      </div>
      <div class="tiles">
        {#each SAMPLES as [label, minutes] (label)}
          {@const t = t0 + minutes * 60_000}
          <StripTile name={label} time={formatTime(zonedParts('UTC', t), settings.hour12)} sky={tileSky(sun, t, dark, id)} />
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .gallery {
    height: 100%;
    overflow-y: auto;
    padding: 0.8rem 1.2rem 1.5rem;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem 2rem;
    align-content: start;
  }
  section {
    padding: 0.3rem 0 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 650;
  }
  h2 span {
    margin-left: 0.4rem;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--muted);
  }
  .row {
    display: flex;
    margin-top: 0.7rem;
  }
  .tiles {
    display: flex;
    gap: 0.3rem;
    margin-top: 0.5rem;
    padding: 0.3rem;
    width: max-content;
    border-radius: 1.05rem;
    background: var(--strip-bg);
    border: 1px solid var(--strip-border);
  }
</style>
