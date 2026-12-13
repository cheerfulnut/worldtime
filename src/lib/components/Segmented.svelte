<script lang="ts" generics="T">
  interface Props {
    value: T;
    options: [T, string][];
    label: string;
    /** Fill the width available, sharing it between the options. */
    full?: boolean;
  }
  let { value = $bindable(), options, label, full = false }: Props = $props();
</script>

<div class="seg" class:full role="radiogroup" aria-label={label}>
  {#each options as [v, text] (text)}
    <button role="radio" aria-checked={value === v} class:on={value === v} onclick={() => (value = v)}>{text}</button>
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    padding: 0.18rem;
    gap: 0.1rem;
    border-radius: 10px;
    background: var(--hover);
    border: 1px solid var(--border);
  }
  .full {
    display: flex;
  }
  .full button {
    flex: 1;
    padding-inline: 0.4rem;
  }
  button {
    padding: 0.32rem 0.7rem;
    border-radius: 8px;
    font-size: 0.8rem;
    color: var(--muted);
    transition:
      background 120ms,
      color 120ms;
  }
  button:hover {
    color: var(--text);
  }
  .on {
    background: var(--panel-solid);
    color: var(--text);
    font-weight: 600;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }
</style>
