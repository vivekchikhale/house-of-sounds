<script>
  /**
   * Release Radar: a small button on Charts that opens a drawer of confirmed,
   * dated releases due in the next 24 hours, 7 days or 30 days. Every row is a
   * pre-order that Apple Music lists on a storefront album chart today.
   */
  import { tick, untrack } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import { cover } from '../lib/actions.js';
  import {
    RADAR_MIN_EVIDENCE,
    RADAR_WINDOWS,
    daysUntil,
    loadRadar,
    radarReason,
    radarWindow,
    releaseDay
  } from '../lib/releases.js';

  let { region = 'us', regionLabel = '', onOpenAlbum } = $props();

  let open = $state(false);
  let status = $state('idle'); // idle | loading | ready | error
  let data = $state({ candidates: [], storefronts: 0, artistsChecked: 0, failed: 0, checkedAt: 0 });
  let windowId = $state('7d');
  let loadedRegion = '';
  let controller = null;
  let panel = $state();
  let trigger = $state();

  let activeWindow = $derived(RADAR_WINDOWS.find((item) => item.id === windowId) || RADAR_WINDOWS[1]);
  let rows = $derived(radarWindow(data.candidates, { days: activeWindow.days }));
  let counts = $derived(
    Object.fromEntries(RADAR_WINDOWS.map((item) => [item.id, radarWindow(data.candidates, { days: item.days }).length]))
  );
  let belowBar = $derived(
    data.candidates.filter((item) => {
      const until = daysUntil(item.releaseDate);
      return until >= 0 && until <= activeWindow.days && item.evidence < RADAR_MIN_EVIDENCE;
    }).length
  );

  async function load(force = false) {
    if (!force && status === 'ready' && loadedRegion === region) return;
    controller?.abort();
    const own = new AbortController();
    controller = own;
    status = 'loading';
    try {
      const next = await loadRadar({ region, signal: own.signal });
      if (controller !== own) return;
      data = next;
      loadedRegion = region;
      status = 'ready';
    } catch (error) {
      if (controller !== own || error?.name === 'AbortError') return;
      status = 'error';
    }
  }

  async function show() {
    open = true;
    load();
    await tick();
    panel?.querySelector('.rr-close')?.focus();
  }

  function hide() {
    open = false;
    controller?.abort();
    if (status === 'loading') status = 'idle';
    trigger?.focus();
  }

  $effect(() => {
    region;
    if (untrack(() => open)) untrack(() => load());
  });

  $effect(() => {
    if (!open || typeof document === 'undefined') return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = previous; };
  });

  function onKeydown(event) {
    if (!open) return;
    // A record opened from the Radar sits on top and handles its own keys.
    if (document.querySelector('.album-modal')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      hide();
      return;
    }
    if (event.key !== 'Tab' || !panel) return;
    const items = [...panel.querySelectorAll('button, a[href]')].filter((node) => !node.disabled);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
  const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const dateParts = (value) => {
    const date = new Date(releaseDay(value));
    return { day: date.getDate(), month: monthFormat.format(date), weekday: weekdayFormat.format(date) };
  };
  const countdown = (value) => {
    const days = daysUntil(value);
    return days === 0 ? 'Out today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  };
</script>

<svelte:window onkeydown={onKeydown} />

<button
  type="button"
  class="rr-trigger"
  bind:this={trigger}
  onclick={show}
  aria-haspopup="dialog"
  aria-expanded={open}
>
  <span class="rr-pulse" aria-hidden="true"><i></i></span>
  Release Radar
</button>

{#if open}
  <div
    class="rr-backdrop"
    role="presentation"
    transition:fade={{ duration: 180 }}
    onclick={(event) => { if (event.target === event.currentTarget) hide(); }}
  >
    <div
      class="rr-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rr-title"
      bind:this={panel}
      in:fly={{ x: 48, duration: 420, easing: expoOut }}
      out:fly={{ x: 32, duration: 180 }}
    >
      <header class="rr-head">
        <div>
          <span class="rr-eyebrow">Confirmed dates only</span>
          <h2 id="rr-title">Release Radar</h2>
        </div>
        <button type="button" class="rr-close" onclick={hide} aria-label="Close Release Radar">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" /></svg>
        </button>
      </header>

      <p class="rr-lede">
        Records Apple Music lists with a release date: pre-orders already on album charts, and what the most widely charting artists have listed next.
      </p>

      <div class="rr-windows" role="group" aria-label="Show releases due within">
        {#each RADAR_WINDOWS as item (item.id)}
          <button type="button" aria-pressed={windowId === item.id} onclick={() => (windowId = item.id)}>
            {item.label}
            {#if status === 'ready'}<em>{counts[item.id]}</em>{/if}
          </button>
        {/each}
      </div>

      <div class="rr-body" aria-live="polite">
        {#if status === 'loading' || status === 'idle'}
          <ul class="rr-list" aria-hidden="true">
            {#each Array(4) as _, index (index)}
              <li class="rr-row rr-skel"><span></span><span></span><span></span></li>
            {/each}
          </ul>
          <p class="hos-sr" role="status">Checking Apple Music charts for dated releases</p>
        {:else if status === 'error'}
          <div class="rr-empty" role="alert">
            <h3>Release dates are unavailable right now.</h3>
            <p>Apple Music could not be reached, so nothing can be confirmed. No releases are shown rather than guessed.</p>
            <button type="button" class="rr-retry" onclick={() => load(true)}>Try again</button>
          </div>
        {:else if !rows.length}
          <div class="rr-empty">
            <h3>Nothing confirmed in the next {activeWindow.label}.</h3>
            <p>
              Neither the charts we read nor the artists on them have a dated release inside this window{belowBar ? `, apart from ${belowBar} with too little chart presence to list` : ''}. Rumoured and undated releases are never shown.
            </p>
            {#if activeWindow.id !== '30d' && counts['30d']}
              <button type="button" class="rr-retry" onclick={() => (windowId = '30d')}>Look 30 days ahead</button>
            {/if}
          </div>
        {:else}
          <ul class="rr-list">
            {#each rows as item, index (item.id)}
              {@const parts = dateParts(item.releaseDate)}
              <li class="rr-row" style={`--i:${Math.min(index, 10)}`}>
                <time class="rr-date" datetime={item.releaseDate}>
                  <strong>{parts.day}</strong>
                  <span>{parts.month}</span>
                </time>
                <button
                  type="button"
                  class="rr-open"
                  onclick={() => onOpenAlbum?.(item)}
                  aria-label={`Open ${item.title} by ${item.artist}`}
                >
                  <span class="rr-art"><img use:cover={item} alt="" loading="lazy" decoding="async" /></span>
                  <span class="rr-copy">
                    <strong>{item.title}</strong>
                    <span>{item.artist}</span>
                    <small>{parts.weekday} · {countdown(item.releaseDate)} · {item.type}{item.genre && item.genre !== 'Music' ? ` · ${item.genre}` : ''}</small>
                    <small class="rr-why">{radarReason(item)}</small>
                  </span>
                </button>
                {#if item.appleUrl}
                  <a class="rr-link" href={item.appleUrl} target="_blank" rel="noopener noreferrer" aria-label={`${item.title} on Apple Music (opens in a new tab)`}>↗</a>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      {#if status === 'ready'}
        <footer class="rr-foot">
          <span>
            Source: Apple Music album charts in {data.storefronts} {data.storefronts === 1 ? 'country' : 'countries'}{regionLabel ? `, including ${regionLabel}` : ''}{data.artistsChecked ? ` · ${data.artistsChecked} charting artists checked` : ''} · checked {timeFormat.format(new Date(data.checkedAt))}{data.failed ? ` · ${data.failed} did not answer` : ''}
          </span>
          <button type="button" onclick={() => load(true)}>Check again</button>
        </footer>
      {/if}
    </div>
  </div>
{/if}

<style>
  .rr-trigger { display: inline-flex; align-items: center; gap: 9px; min-height: 36px; padding: 0 14px 0 12px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--color-text-primary) 4%, transparent); color: var(--color-text-primary); font: 500 12.5px var(--font-sans); white-space: nowrap; cursor: pointer; transition: border-color var(--dur-micro) var(--ease-out), background-color var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out); }
  .rr-trigger:hover { border-color: var(--atmo-highlight); background: color-mix(in srgb, var(--atmo-highlight) 10%, transparent); }
  .rr-trigger:active { transform: scale(.97); }
  .rr-trigger:focus-visible, .rr-panel :focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }
  .rr-pulse { position: relative; display: grid; place-items: center; width: 12px; height: 12px; }
  .rr-pulse i { width: 6px; height: 6px; border-radius: 50%; background: var(--atmo-highlight); }
  .rr-pulse::after { content: ''; position: absolute; inset: 0; border: 1px solid var(--atmo-highlight); border-radius: 50%; animation: rr-ping 2.6s var(--ease-out) infinite; }
  @keyframes rr-ping { 0% { transform: scale(.5); opacity: .9; } 70%, 100% { transform: scale(1.7); opacity: 0; } }

  .rr-backdrop { position: fixed; inset: 0; z-index: calc(var(--z-modal) - 10); display: flex; justify-content: flex-end; background: rgba(4, 4, 6, .58); backdrop-filter: blur(6px); }
  .rr-panel { display: flex; flex-direction: column; width: min(520px, 100%); height: 100%; padding: clamp(20px, 3vw, 32px); padding-bottom: 0; border-left: 1px solid var(--color-border-subtle); background: var(--color-background); box-shadow: var(--shadow-deep); }
  .rr-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .rr-eyebrow { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; }
  .rr-head h2 { margin: 8px 0 0; color: var(--color-text-primary); font: 400 clamp(2rem, 4vw, 2.7rem)/1 var(--font-display); letter-spacing: -.02em; }
  .rr-close { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border: 1px solid var(--color-border-subtle); border-radius: 50%; background: transparent; color: var(--color-text-secondary); cursor: pointer; transition: color var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), rotate var(--dur-short, 240ms) var(--ease-out); }
  .rr-close:hover { border-color: var(--color-text-primary); color: var(--color-text-primary); rotate: 90deg; }
  .rr-lede { max-width: 46ch; margin: 14px 0 0; color: var(--color-text-secondary); font-size: 13.5px; line-height: 1.6; }

  .rr-windows { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 20px; padding: 4px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); }
  .rr-windows button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 13px var(--font-sans); cursor: pointer; transition: background-color var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out); }
  .rr-windows button:hover { color: var(--color-text-primary); }
  .rr-windows button[aria-pressed='true'] { background: var(--color-text-primary); color: var(--color-background); }
  .rr-windows em { font: 500 10.5px var(--font-mono); font-style: normal; opacity: .7; }

  .rr-body { flex: 1; min-height: 0; margin-top: 16px; overflow-y: auto; overscroll-behavior: contain; }
  .rr-list { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--color-border-subtle); }
  .rr-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--color-border-subtle); animation: rr-in 420ms var(--ease-out) both; animation-delay: calc(var(--i, 0) * 34ms); }
  @keyframes rr-in { from { opacity: 0; transform: translateY(10px); } }
  .rr-date { display: grid; gap: 2px; }
  .rr-date strong { color: var(--color-text-primary); font: 400 2rem/.9 var(--font-display); font-variant-numeric: tabular-nums; }
  .rr-date span { color: var(--atmo-highlight); font: 500 10px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; }
  .rr-open { display: flex; align-items: center; gap: 14px; min-width: 0; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
  .rr-art { flex: none; width: 64px; height: 64px; overflow: hidden; border-radius: var(--radius-xs); background: var(--color-surface-raised); box-shadow: 0 6px 18px rgba(0, 0, 0, .28); }
  .rr-art img { width: 100%; height: 100%; object-fit: cover; transition: transform 420ms var(--ease-out); }
  .rr-open:hover .rr-art img { transform: scale(1.06); }
  .rr-copy { display: grid; gap: 3px; min-width: 0; }
  .rr-copy strong { overflow: hidden; color: var(--color-text-primary); font: 400 1.2rem/1.15 var(--font-display); text-overflow: ellipsis; white-space: nowrap; transition: color var(--dur-micro) var(--ease-out); }
  .rr-open:hover .rr-copy strong { color: var(--atmo-highlight); }
  .rr-copy > span { overflow: hidden; color: var(--color-text-secondary); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
  .rr-copy small { color: var(--color-text-muted); font: 10.5px/1.45 var(--font-mono); letter-spacing: .03em; }
  .rr-copy .rr-why { color: var(--color-text-secondary); }
  .rr-link { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; color: var(--color-text-secondary); text-decoration: none; transition: color var(--dur-micro) var(--ease-out), translate var(--dur-micro) var(--ease-out); }
  .rr-link:hover { color: var(--color-text-primary); translate: 2px -2px; }

  .rr-empty { padding: 36px 0; }
  .rr-empty h3 { margin: 0; color: var(--color-text-primary); font: 400 1.5rem/1.2 var(--font-display); }
  .rr-empty p { max-width: 44ch; margin: 10px 0 0; color: var(--color-text-secondary); font-size: 13.5px; line-height: 1.6; }
  .rr-retry { margin-top: 18px; min-height: 40px; padding: 0 16px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-primary); font: 500 13px var(--font-sans); cursor: pointer; }
  .rr-retry:hover { border-color: var(--atmo-highlight); }

  .rr-skel span { display: block; height: 64px; border-radius: var(--radius-xs); background: linear-gradient(100deg, var(--color-surface) 30%, var(--color-surface-raised) 50%, var(--color-surface) 70%); background-size: 220% 100%; animation: hos-shimmer 1.3s linear infinite; }
  .rr-skel span:first-child { height: 40px; }
  .rr-skel span:last-child { width: 44px; height: 20px; }

  .rr-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 0 18px; border-top: 1px solid var(--color-border-subtle); color: var(--color-text-muted); font: 10.5px/1.5 var(--font-mono); letter-spacing: .03em; }
  .rr-foot button { padding: 0; border: 0; background: none; color: var(--atmo-highlight); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  @media (max-width: 560px) {
    .rr-backdrop { align-items: flex-end; }
    .rr-panel { height: min(92dvh, 100%); border-left: 0; border-top: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg) var(--radius-lg) 0 0; }
    .rr-art { width: 52px; height: 52px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .rr-pulse::after, .rr-row { animation: none; }
    .rr-close:hover { rotate: none; }
  }
</style>
