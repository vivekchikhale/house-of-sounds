<script>
  let { compact = false, onclick = null } = $props();
</script>

{#if onclick}
  <button class="hos-wordmark clickable" class:compact {onclick} type="button">
    <svg class="hos-emblem" viewBox="0 0 28 28" width="22" height="22" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="12" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.2" />
      <circle cx="14" cy="14" r="7.5" stroke="currentColor" stroke-opacity="0.7" stroke-width="1.2" />
      <circle cx="14" cy="14" r="2.4" fill="var(--atmo-highlight)" />
      <path d="M14 2v3.5M14 22.5V26" stroke="var(--atmo-highlight)" stroke-width="1.2" stroke-linecap="round" />
    </svg>
    <span class="hos-wordmark-text">
      <span class="wm-caps">HOUSE</span>
      <span class="wm-serif">of</span>
      <span class="wm-caps">SOUNDS</span>
    </span>
  </button>
{:else}
  <span class="hos-wordmark" class:compact>
    <svg class="hos-emblem" viewBox="0 0 28 28" width="22" height="22" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="12" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.2" />
      <circle cx="14" cy="14" r="7.5" stroke="currentColor" stroke-opacity="0.7" stroke-width="1.2" />
      <circle cx="14" cy="14" r="2.4" fill="var(--atmo-highlight)" />
      <path d="M14 2v3.5M14 22.5V26" stroke="var(--atmo-highlight)" stroke-width="1.2" stroke-linecap="round" />
    </svg>
    <span class="hos-wordmark-text">
      <span class="wm-caps">HOUSE</span>
      <span class="wm-serif">of</span>
      <span class="wm-caps">SOUNDS</span>
    </span>
  </span>
{/if}

<style>
  .hos-wordmark {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--color-text-primary);
    white-space: nowrap;
    user-select: none;
  }

  .hos-wordmark.clickable {
    padding: 4px 2px;
    border: 0;
    background: transparent;
    cursor: pointer;
    transition: opacity var(--dur-micro) var(--ease-out);
  }

  .hos-wordmark.clickable:hover {
    opacity: 0.85;
  }

  .hos-emblem {
    flex: none;
    color: var(--color-text-primary);
    transition: color var(--dur-accent) var(--ease-in-out);
  }

  .hos-wordmark-text {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    line-height: 1;
  }

  .wm-caps {
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.24em;
    text-transform: uppercase;
  }

  .wm-serif {
    font-family: var(--font-display);
    font-style: italic;
    font-size: 17px;
    font-weight: 400;
    letter-spacing: 0.02em;
    color: var(--atmo-highlight);
    transition: color var(--dur-accent) var(--ease-in-out);
  }

  .compact .wm-caps {
    font-size: 11px;
    letter-spacing: 0.2em;
  }

  .compact .wm-serif {
    font-size: 15px;
  }
</style>
