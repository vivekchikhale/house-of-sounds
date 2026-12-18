<script>
  import { cover } from '../lib/actions.js';

  let {
    album,
    reason = '',
    logged = false,
    isSaved = false,
    rank = null,
    onOpen,
    onLog,
    onSave,
    onSeed,
    onArtist
  } = $props();
</script>

<article class="tile" class:logged>
  <button
    type="button"
    class="tile-art"
    onclick={() => onOpen?.(album)}
    aria-label={`Open ${album.title} by ${album.artist}`}
    data-cursor="view"
    data-cursor-label="Open record"
  >
    <img use:cover={album} alt="" loading="lazy" decoding="async" />
    {#if rank}<span class="tile-rank">{String(rank).padStart(2, '0')}</span>{/if}
    {#if logged}<span class="tile-flag">In your diary</span>{/if}
  </button>
  <div class="tile-body">
    <button type="button" class="tile-title" onclick={() => onOpen?.(album)}>{album.title}</button>
    <p class="tile-meta">
      {#if onArtist}
        <button type="button" onclick={() => onArtist(album)}>{album.artist}</button>
      {:else}
        <span>{album.artist}</span>
      {/if}
      {#if album.year}<i aria-hidden="true">·</i><span>{album.year}</span>{/if}
    </p>
    {#if reason}<p class="tile-reason">{reason}</p>{/if}
    <div class="tile-actions">
      {#if onLog}
        <button type="button" class="tile-log" onclick={() => onLog(album)}>
          {logged ? 'Edit log' : 'Log'}
        </button>
      {/if}
      {#if onSave}
        <button type="button" class="tile-save" aria-pressed={isSaved} onclick={() => onSave(album)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
          {isSaved ? 'Saved' : 'Save'}
        </button>
      {/if}
      {#if onSeed}
        <button type="button" onclick={() => onSeed(album)} title="Find records related to this one">Explore from here</button>
      {/if}
    </div>
  </div>
</article>

<style>
  .tile { min-width: 0; display: grid; grid-template-rows: auto 1fr; gap: 12px; }
  .tile-art { transition: transform 420ms var(--ease-out), box-shadow 420ms var(--ease-out); position: relative; display: block; width: 100%; aspect-ratio: 1; padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-sm); background: var(--color-surface-raised); cursor: pointer; box-shadow: 0 1px 0 var(--color-border-subtle), 0 14px 30px -18px rgba(0,0,0,.45); }
  .tile-art img { width: 100%; height: 100%; display: block; object-fit: cover; transition: transform 320ms var(--ease-out); }
  .tile-art:hover img, .tile-art:focus-visible img { transform: scale(1.045); }
  @media (hover: hover) { .tile-art:hover { transform: translateY(-4px); box-shadow: 0 1px 0 var(--color-border-subtle), 0 26px 40px -20px rgba(0,0,0,.55); } }
  .tile-art::after { content: ""; position: absolute; inset: 0; background: linear-gradient(115deg, transparent 40%, rgba(255,255,255,.16) 50%, transparent 60%); translate: -100% 0; transition: translate 700ms var(--ease-out); pointer-events: none; }
  @media (hover: hover) { .tile-art:hover::after { translate: 100% 0; } }
  .tile-rank { position: absolute; left: 8px; top: 8px; padding: 3px 6px; border-radius: 4px; background: rgba(8,12,16,.62); color: #f4f1ea; font: 500 9px/1 var(--font-mono); letter-spacing: .06em; backdrop-filter: blur(6px); }
  .tile-flag { position: absolute; left: 8px; bottom: 8px; padding: 4px 7px; border-radius: 4px; background: var(--atmo-dominant); color: var(--atmo-on-accent); font: 500 9px/1 var(--font-mono); letter-spacing: .06em; text-transform: uppercase; }
  .tile-body { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .tile-title { padding: 0; border: 0; background: none; color: var(--color-text-primary); font: 400 1.12rem/1.15 var(--font-display); letter-spacing: -.01em; text-align: left; cursor: pointer; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .tile-title:hover { color: var(--atmo-highlight); }
  .tile-meta { margin: 0; display: flex; align-items: baseline; gap: 6px; min-width: 0; color: var(--color-text-secondary); font-size: 12px; }
  .tile-meta > :first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tile-meta button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; text-align: left; }
  .tile-meta button:hover { color: var(--color-text-primary); text-decoration: underline; text-underline-offset: 3px; }
  .tile-meta i { font-style: normal; color: var(--color-text-muted); }
  .tile-meta span:last-child { flex: none; color: var(--color-text-muted); font: 11px var(--font-mono); }
  .tile-reason { margin: 4px 0 0; padding-left: 9px; border-left: 1px solid var(--atmo-highlight); color: var(--color-text-secondary); font-size: 11.5px; line-height: 1.45; }
  .tile-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 8px; }
  .tile-actions button { min-height: 30px; padding: 0 11px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 11px var(--font-sans); cursor: pointer; transition: background 160ms, color 160ms, border-color 160ms, transform 140ms; }
  .tile-actions button:hover { border-color: var(--color-border-strong); color: var(--color-text-primary); }
  .tile-actions button:active { transform: scale(.97); }
  .tile-actions .tile-log { border-color: var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .tile-actions .tile-log:hover { color: var(--atmo-on-accent); background: color-mix(in srgb, var(--atmo-dominant) 82%, var(--atmo-highlight)); }
  .logged .tile-actions .tile-log { background: transparent; color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .tile-actions button[aria-pressed='true'] { color: var(--atmo-highlight); border-color: var(--atmo-highlight); }
  .tile-save { display: inline-flex; align-items: center; gap: 5px; }
  .tile-save svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; transition: fill 200ms; }
  .tile-save[aria-pressed='true'] svg { fill: currentColor; animation: tile-heart 520ms var(--ease-out); }
  @keyframes tile-heart { 0% { scale: .6; } 45% { scale: 1.45; } 100% { scale: 1; } }
  .tile-title { transition: color 180ms; }
  @media (pointer: coarse) { .tile-actions button { min-height: 38px; padding: 0 14px; } }
  @media (prefers-reduced-motion: reduce) { .tile-art, .tile-art img, .tile-art::after { transition: none; } .tile-art:hover { transform: none; } .tile-save[aria-pressed='true'] svg { animation: none; } }
</style>
