<script lang="ts">
  import { onMount } from 'svelte';
  import Expanded from './lib/components/Expanded.svelte';
  import Strip from './lib/components/Strip.svelte';
  import { isDark, settings, ui } from './lib/store.svelte';
  import { devParams, inTauri, isStripWindow, onAppEvent, type Mode } from './lib/platform';

  let entering = $state(false);
  /** Browser preview of every colour scheme (?view=gallery); never shown in the app. */
  const gallery = !inTauri && devParams.get('view') === 'gallery';

  $effect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDark() ? 'dark' : 'light';
    root.dataset.size = settings.textSize;
    root.dataset.palette = settings.palette;
    root.dataset.view = isStripWindow ? 'strip' : 'expanded';
  });

  onMount(() => {
    // No browser-style right-click menu (Reload, Print...) except in text fields.
    const blockMenu = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('input, textarea')) e.preventDefault();
    };
    document.addEventListener('contextmenu', blockMenu);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const unlisten = onAppEvent<Mode>('mode-changed', (mode) => {
      ui.mode = mode;
      if ((mode === 'strip') === isStripWindow) {
        entering = true;
        clearTimeout(timer);
        timer = setTimeout(() => (entering = false), 420);
      }
    });
    return () => {
      document.removeEventListener('contextmenu', blockMenu);
      void unlisten.then((f) => f());
    };
  });
</script>

<div class="shell" class:entering class:strip={isStripWindow}>
  {#if gallery}
    {#await import('./lib/components/Gallery.svelte') then m}<m.default />{/await}
  {:else if isStripWindow}
    <Strip />
  {:else}
    <Expanded />
  {/if}
</div>

<style>
  .shell {
    height: 100%;
  }
  .shell.strip {
    height: auto;
    display: inline-block;
  }
  .entering {
    animation: enter 380ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  @keyframes enter {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.985);
    }
  }
</style>
