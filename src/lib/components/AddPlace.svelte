<script lang="ts">
  import { Plus } from '@lucide/svelte';
  import { fade, fly } from 'svelte/transition';
  import { ensureCatalog, search, type CatalogEntry } from '../catalog';
  import type { Place, PlaceSeed } from '../places';
  import { clock } from '../store.svelte';
  import { formatOffset, formatTime, offsetMinutes, zonedParts } from '../time';

  interface Props {
    home: Place;
    hour12: boolean;
    onadd: (seed: PlaceSeed) => void;
  }
  let { home, hour12, onadd }: Props = $props();

  let query = $state('');
  let results = $state<CatalogEntry[]>([]);
  let searched = $state(false);
  let active = $state(0);
  let focused = $state(false);
  let added = $state('');
  let input: HTMLInputElement;
  let addedTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const q = query;
    searched = false;
    if (!q.trim()) {
      results = [];
      return;
    }
    let stale = false;
    ensureCatalog().then(
      () => {
        if (stale) return;
        results = search(q, 7);
        active = 0;
        searched = true;
      },
      // The city list didn't load; typing again tries once more.
      (err) => console.warn('Could not load the city list:', err),
    );
    return () => {
      stale = true;
    };
  });

  function choose(r: CatalogEntry) {
    onadd({ name: r.name, subtitle: r.subtitle, tz: r.tz, lat: r.lat, lon: r.lon });
    added = r.name;
    clearTimeout(addedTimer);
    addedTimer = setTimeout(() => (added = ''), 2000);
    query = '';
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      active = Math.min(results.length - 1, active + 1);
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      active = Math.max(0, active - 1);
      e.preventDefault();
    } else if (e.key === 'Enter' && results[active]) {
      choose(results[active]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      query = '';
      input.blur();
    }
  }

  function describe(r: CatalogEntry) {
    const t = formatTime(zonedParts(r.tz, clock.now), hour12);
    const diff = offsetMinutes(r.tz, clock.now) - offsetMinutes(home.tz, clock.now);
    return { time: t.main + (t.period ? ` ${t.period}` : ''), diff: formatOffset(diff) };
  }
</script>

<div class="add" class:focused>
  <span class="plus"><Plus size={16} strokeWidth={2.4} /></span>
  <input
    bind:this={input}
    bind:value={query}
    placeholder="Add a city, country or time zone"
    spellcheck="false"
    autocomplete="off"
    onfocus={() => {
      focused = true;
      void ensureCatalog();
    }}
    onblur={() => (focused = false)}
    onkeydown={onKey}
  />
  {#if added}
    <span class="added" transition:fade={{ duration: 150 }}>Added {added}</span>
  {/if}

  {#if focused && query.trim() && (results.length || searched)}
    <div class="results" transition:fly={{ y: -4, duration: 140 }}>
      {#if results.length}
        <ul role="listbox">
          {#each results as r, i (i)}
            {@const d = describe(r)}
            <li
              role="option"
              aria-selected={i === active}
              class:active={i === active}
              onmousedown={(e) => {
                e.preventDefault();
                choose(r);
              }}
              onmouseenter={() => (active = i)}
            >
              <div class="r-main">
                <span class="r-name">{r.name}</span>
                <span class="r-sub">{r.subtitle}</span>
              </div>
              <div class="r-side">
                <span class="r-time">{d.time}</span>
                <span class="r-diff">{d.diff}</span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <div class="none">No matches. Try a larger nearby city, a country, or a zone like “EST”.</div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .add {
    position: relative;
    width: clamp(13rem, 24vw, 19rem);
    flex: none;
    display: flex;
    align-items: center;
    height: 2.35rem;
    border-radius: 11px;
    background: var(--input);
    border: 1px solid var(--border);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    transition:
      border-color 120ms,
      box-shadow 160ms;
  }
  .add.focused {
    border-color: var(--accent);
    box-shadow: 0 0 0 4px var(--accent-soft);
  }
  .plus {
    display: grid;
    place-items: center;
    width: 2.1rem;
    color: var(--muted);
  }
  .focused .plus {
    color: var(--accent);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    background: none;
    outline: none;
    font-size: 0.86rem;
  }
  input::placeholder {
    color: var(--faint);
  }
  .added {
    position: absolute;
    right: 0.6rem;
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--accent);
    pointer-events: none;
  }
  .results {
    position: absolute;
    top: calc(100% + 0.45rem);
    left: 0;
    width: 25rem;
    z-index: 50;
    background: var(--panel-solid);
    border: 1px solid var(--border);
    border-radius: 13px;
    box-shadow: var(--shadow-pop);
    padding: 0.35rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.8rem;
    padding: 0.5rem 0.65rem;
    border-radius: 9px;
    cursor: pointer;
  }
  li.active {
    background: var(--accent-soft);
  }
  .r-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .r-name {
    font-weight: 600;
    font-size: 0.9rem;
  }
  .r-sub {
    font-size: 0.74rem;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .r-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .r-time {
    font-weight: 600;
    font-size: 0.86rem;
  }
  .r-diff {
    font-size: 0.72rem;
    color: var(--muted);
  }
  li.active .r-name,
  li.active .r-time {
    color: var(--accent);
  }
  .none {
    padding: 0.7rem;
    font-size: 0.8rem;
    color: var(--muted);
  }
</style>
