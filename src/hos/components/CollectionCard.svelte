<script>
  import { cover } from '../lib/actions.js';
  import { albumsIn, memberFor } from '../lib/community.js';

  let { collection, profile = null, liked = false, onOpen, onOpenUser = null } = $props();
  let albums = $derived(albumsIn(collection));
  let owner = $derived(memberFor(collection.user, profile || undefined));
</script>

<article class="cc">
  <button type="button" class="cc-open" onclick={() => onOpen?.(collection)} aria-label={`Open the collection ${collection.title}, ${albums.length} records`} data-cursor="view" data-cursor-label="Open">
    <span class="cc-stack" class:empty={!albums.length}>
      {#each albums.slice(0, 4) as album, index (album.id)}
        <img use:cover={album} alt="" loading="lazy" style={`--i:${index}`} />
      {:else}
        <i>Empty shelf</i>
      {/each}
    </span>
    <span class="cc-body">
      <strong>{collection.title}</strong>
      {#if collection.description}<span class="cc-desc">{collection.description}</span>{/if}
    </span>
  </button>
  <footer>
    {#if owner}
      <button type="button" class="cc-owner" onclick={() => onOpenUser?.(owner.username)} disabled={!onOpenUser}>{owner.isMe ? 'By you' : `@${owner.username}`}</button>
    {/if}
    <span>{albums.length} {albums.length === 1 ? 'record' : 'records'}</span>
    {#if !collection.own}<span class:liked>{(collection.likes || 0) + (liked ? 1 : 0)} likes</span>{/if}
  </footer>
</article>

<style>
  .cc { display: grid; gap: 12px; min-width: 0; }
  .cc-open { display: grid; gap: 16px; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  /* Sleeves fanned like records pulled half out of a shelf. */
  .cc-stack { position: relative; display: block; aspect-ratio: 1.86; }
  .cc-stack img {
    position: absolute;
    top: 6%;
    left: calc(var(--i) * 17%);
    width: 49%;
    aspect-ratio: 1;
    border-radius: var(--radius-xs);
    object-fit: cover;
    background: var(--color-surface-raised);
    box-shadow: -8px 10px 26px rgba(0, 0, 0, 0.42);
    z-index: calc(4 - var(--i));
    rotate: calc(var(--i) * 1.6deg - 2deg);
    transform-origin: 50% 100%;
    transition: translate var(--dur-base) var(--ease-out), rotate var(--dur-base) var(--ease-out);
  }
  .cc-open:hover img, .cc-open:focus-visible img { translate: calc(var(--i) * 5px) calc(var(--i) * -3px - 4px); rotate: calc(var(--i) * 3deg - 3deg); }
  .cc-stack.empty { display: grid; place-items: center; border: 1px dashed var(--color-border); border-radius: var(--radius-md); }
  .cc-stack i { color: var(--color-text-muted); font: normal 12px var(--font-sans); }
  .cc-body { display: grid; gap: 5px; }
  .cc-body strong { color: var(--color-text-primary); font: 400 clamp(1.25rem, 1.6vw, 1.55rem)/1.1 var(--font-display); letter-spacing: -0.01em; }
  .cc-desc { color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  footer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; color: var(--color-text-muted); font-size: 12px; }
  .cc-owner { padding: 0; border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; }
  .cc-owner:not(:disabled):hover { color: var(--atmo-highlight); }
  .liked { color: var(--atmo-highlight); }
  @media (prefers-reduced-motion: reduce) { .cc-stack img { transition: none; } }
</style>
