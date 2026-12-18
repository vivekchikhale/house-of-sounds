<script>
  /** A sonic path: records in a fixed order, drawn as stops on one line. */
  import { cover } from '../lib/actions.js';
  let { albums = [], onOpenAlbum = null, compact = false, label = 'Sonic path' } = $props();
</script>

<ol class="path" class:compact aria-label={`${label}: ${albums.map((a) => a.title).join(', then ')}`}>
  <li class="start" aria-hidden="true"><span>Start</span></li>
  {#each albums as album, index (album.id)}
    <li class="stop" style={`--i:${index}`}>
      <span class="rail" aria-hidden="true"><i></i></span>
      <button type="button" onclick={() => onOpenAlbum?.(album)} disabled={!onOpenAlbum} aria-label={`Stop ${index + 1}: ${album.title} by ${album.artist}`} data-cursor="view" data-cursor-label="Open">
        <span class="sleeve"><img use:cover={album} alt="" loading="lazy" /></span>
        <span class="meta"><em>{String(index + 1).padStart(2, '0')}</em><strong>{album.title}</strong><small>{album.artist}</small></span>
      </button>
    </li>
  {/each}
</ol>

<style>
  .path { --sleeve: 108px; display: flex; align-items: flex-start; margin: 0; padding: 6px 0 2px; list-style: none; overflow-x: auto; scrollbar-width: none; }
  .path::-webkit-scrollbar { display: none; }
  .path.compact { --sleeve: 76px; }
  .start { flex: none; align-self: flex-start; display: grid; place-items: center; height: var(--sleeve); padding-right: 2px; }
  .start span { padding: 5px 9px; border: 1px solid var(--atmo-border); border-radius: var(--radius-pill); color: var(--atmo-highlight); font: 500 9px/1 var(--font-mono); letter-spacing: 0.1em; text-transform: uppercase; }
  .stop { flex: none; display: flex; align-items: flex-start; }
  /* Each stop sits a step lower than the last: the line reads as a descent, not a row of cards. */
  .stop > button { margin-top: calc(var(--i) * 9px); }
  .rail { position: relative; flex: none; width: clamp(22px, 3.4vw, 46px); height: var(--sleeve); margin-top: calc(var(--i) * 9px - 4.5px); }
  .rail::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 1.5px; background: var(--route-idle); }
  .rail i { position: absolute; top: 50%; left: 0; width: 5px; height: 5px; margin-top: -2px; border-radius: 50%; background: var(--atmo-highlight); opacity: 0; }
  .path:hover .rail i { animation: path-run 1.5s var(--ease-in-out) calc(var(--i) * 160ms) infinite; }
  @keyframes path-run { 0% { left: 0; opacity: 0; } 20%, 80% { opacity: 1; } 100% { left: calc(100% - 5px); opacity: 0; } }
  .stop button { display: grid; gap: 8px; width: var(--sleeve); padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .stop button:disabled { cursor: default; }
  .sleeve { display: block; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: var(--radius-sm); background: var(--color-surface-raised); box-shadow: var(--shadow-soft); transition: translate var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out); }
  .sleeve img { width: 100%; height: 100%; object-fit: cover; }
  .stop button:not(:disabled):hover .sleeve, .stop button:focus-visible .sleeve { translate: 0 -4px; box-shadow: var(--shadow-lift), 0 0 0 1px var(--atmo-highlight); }
  .meta { display: grid; gap: 1px; min-width: 0; }
  .meta em { color: var(--atmo-highlight); font: normal 500 9px/1.4 var(--font-mono); letter-spacing: 0.08em; }
  .meta strong { overflow: hidden; color: var(--color-text-primary); font: 400 0.98rem/1.15 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .meta small { overflow: hidden; color: var(--color-text-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  .compact .meta small { display: none; }
  @media (max-width: 620px) { .path { --sleeve: 84px; } .path.compact { --sleeve: 64px; } }
  @media (prefers-reduced-motion: reduce) { .path:hover .rail i { animation: none; } .sleeve { transition: none; } }
</style>
