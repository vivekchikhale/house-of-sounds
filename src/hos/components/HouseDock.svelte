<script>
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import { onMount } from 'svelte';

  let { reducedMotion = false, blocked = false, onSelectTab, onSearch } = $props();

  const SHORTCUTS = [
    { keys: ['/'], label: 'Search the catalogue' },
    { keys: ['1'], label: 'Discover' },
    { keys: ['2'], label: 'Charts' },
    { keys: ['3'], label: 'Taste DNA' },
    { keys: ['4'], label: 'Feed' },
    { keys: ['5'], label: 'Collections' },
    { keys: ['6'], label: 'Diary' },
    { keys: ['7'], label: 'Saved' },
    { keys: ['T'], label: 'Back to the top' },
    { keys: ['?'], label: 'Show this list' },
    { keys: ['Esc'], label: 'Close what is open' }
  ];
  const TAB_KEYS = { 1: 'discover', 2: 'trending', 3: 'dna', 4: 'community', 5: 'collections', 6: 'diary', 7: 'wishlist' };

  let progress = $state(0);
  let scrolled = $state(false);
  let sheetOpen = $state(false);
  let frame = 0;
  let searchModifier = $state('Ctrl');

  onMount(() => {
    const platform = navigator.userAgentData?.platform || navigator.platform || '';
    searchModifier = /Mac|iPhone|iPad/i.test(platform) ? '⌘' : 'Ctrl';
  });

  function measure() {
    frame = 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    scrolled = window.scrollY > 520;
  }
  function onScroll() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  function toTop() {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }
  function onKey(event) {
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'k') {
      if (blocked) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      sheetOpen = false;
      onSearch?.();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (sheetOpen && event.key === 'Escape') {
      event.stopImmediatePropagation();
      sheetOpen = false;
      return;
    }
    const el = document.activeElement;
    if (blocked || /INPUT|TEXTAREA|SELECT/.test(el?.tagName || '') || el?.isContentEditable) return;
    if (event.key === '/') {
      event.preventDefault();
      sheetOpen = false;
      onSearch?.();
    } else if (event.key === '?') {
      event.preventDefault();
      sheetOpen = !sheetOpen;
    } else if (TAB_KEYS[event.key]) {
      event.preventDefault();
      sheetOpen = false;
      onSelectTab?.(TAB_KEYS[event.key]);
    } else if (event.key.toLowerCase() === 't') {
      toTop();
    }
  }
  function run(item) {
    sheetOpen = false;
    if (item.keys[0] === '/') onSearch?.();
    else if (TAB_KEYS[item.keys[0]]) onSelectTab?.(TAB_KEYS[item.keys[0]]);
    else if (item.keys[0] === 'T') toTop();
  }

  $effect(() => {
    measure();
    return () => cancelAnimationFrame(frame);
  });
</script>

<svelte:window onscroll={onScroll} onresize={onScroll} onkeydowncapture={onKey} />

<div class="dock" class:lifted={scrolled}>
  <button
    type="button"
    class="dock-btn dock-keys"
    aria-label="Keyboard shortcuts"
    aria-expanded={sheetOpen}
    onclick={() => (sheetOpen = !sheetOpen)}
  >
    <span aria-hidden="true">?</span>
  </button>
  {#if scrolled}
    <button
      type="button"
      class="dock-btn dock-top"
      aria-label="Back to top"
      onclick={toTop}
      in:fly={{ y: 10, duration: reducedMotion ? 0 : 320, easing: expoOut }}
      out:fade={{ duration: 140 }}
    >
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle class="ring-track" cx="22" cy="22" r="20" />
        <circle class="ring-fill" cx="22" cy="22" r="20" pathLength="100" style={`stroke-dashoffset:${100 - progress * 100}`} />
        <path d="M22 28V16m0 0-5 5m5-5 5 5" />
      </svg>
    </button>
  {/if}
</div>

{#if sheetOpen}
  <button type="button" class="sheet-scrim" aria-label="Close shortcuts" onclick={() => (sheetOpen = false)} transition:fade={{ duration: 160 }}></button>
  <div
    class="sheet"
    role="dialog"
    aria-label="Keyboard shortcuts"
    in:fly={{ y: 14, duration: reducedMotion ? 0 : 340, easing: expoOut }}
    out:fade={{ duration: 140 }}
  >
    <header>
      <span>Move faster</span>
      <h2>Keyboard shortcuts</h2>
    </header>
    <ul>
      {#each SHORTCUTS as item, index (item.label)}
        <li style={`--i:${index}`}>
          <button type="button" onclick={() => run(item)} disabled={item.keys[0] === '?' || item.keys[0] === 'Esc'}>
            <span>{item.label}</span>
            {#if item.keys[0] === '/'}
              <span class="shortcut-keys"><kbd>/</kbd><kbd>{searchModifier} K</kbd></span>
            {:else}
              <kbd>{item.keys[0]}</kbd>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .dock { position: fixed; z-index: 120; right: clamp(14px, 2vw, 26px); bottom: clamp(14px, 2vw, 26px); display: flex; flex-direction: column-reverse; align-items: center; gap: 8px; }
  .dock-btn { width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 1px solid var(--color-border); border-radius: 50%; background: color-mix(in srgb, var(--color-surface-raised) 86%, transparent); backdrop-filter: blur(14px); color: var(--color-text-secondary); cursor: pointer; box-shadow: 0 14px 30px -16px rgba(0, 0, 0, .5); }
  .dock-btn:hover, .dock-btn:focus-visible { color: var(--color-text-primary); border-color: var(--atmo-highlight); }
  .dock-keys { width: 34px; height: 34px; font: 500 13px/1 var(--font-mono); opacity: .72; }
  .dock-keys:hover, .dock-keys[aria-expanded='true'] { opacity: 1; }
  .dock-top svg { width: 44px; height: 44px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .dock-top { border-color: transparent; }
  .dock-top path { transition: translate 260ms var(--ease-out); }
  .dock-top:hover path { translate: 0 -2px; }
  .ring-track { stroke: var(--color-border); stroke-width: 1.2; }
  .ring-fill { stroke: var(--atmo-highlight); stroke-width: 1.8; stroke-dasharray: 100; transform: rotate(-90deg); transform-origin: 50% 50%; transition: stroke-dashoffset 120ms linear; }

  .sheet-scrim { position: fixed; inset: 0; z-index: 430; border: 0; background: color-mix(in srgb, var(--color-bg, #0b1118) 55%, transparent); backdrop-filter: blur(3px); cursor: default; }
  .sheet { position: fixed; z-index: 440; right: clamp(14px, 2vw, 26px); bottom: clamp(70px, 8vw, 84px); width: min(320px, calc(100vw - 28px)); padding: 20px 20px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-lg, 20px); background: color-mix(in srgb, var(--color-surface-raised) 96%, transparent); box-shadow: 0 30px 70px -30px rgba(0, 0, 0, .7); }
  .sheet header span { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .sheet h2 { margin: 6px 0 12px; color: var(--color-text-primary); font: 400 1.7rem/1 var(--font-display); letter-spacing: -.01em; }
  .sheet ul { margin: 0; padding: 0; list-style: none; }
  .sheet li { border-top: 1px solid var(--color-border-subtle); animation: sheet-row 380ms var(--ease-out) both; animation-delay: calc(var(--i) * 26ms + 60ms); }
  .sheet li button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 4px; border: 0; background: none; color: var(--color-text-secondary); font: 13px var(--font-sans); text-align: left; cursor: pointer; }
  .sheet li button:disabled { cursor: default; }
  .sheet li button:not(:disabled):hover { color: var(--color-text-primary); padding-left: 8px; }
  .sheet li button { transition: padding 200ms var(--ease-out), color 160ms; }
  .sheet kbd { min-width: 26px; padding: 4px 7px; border: 1px solid var(--color-border); border-radius: 6px; background: var(--color-surface); color: var(--color-text-primary); font: 500 11px/1 var(--font-mono); text-align: center; }
  .shortcut-keys { display: inline-flex; gap: 4px; }
  @keyframes sheet-row { from { opacity: 0; transform: translateY(6px); } }

  @media (max-width: 760px), (pointer: coarse) {
    .dock { bottom: 88px; }
    .dock-keys { display: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .sheet li { animation: none; }
    .ring-fill, .dock-top path { transition: none; }
  }
</style>
