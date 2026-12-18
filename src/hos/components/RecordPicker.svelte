<script>
  /** Find a record in the house catalogue first, then in the live catalogue. */
  import { CATALOG_ALBUMS, resolveCoverUrl } from '../data/albums.js';
  import { searchCatalogue } from '../lib/discovery.js';
  import { normalizeSearchText } from '../lib/search.js';

  let { region = 'us', exclude = [], placeholder = 'Add a record', onPick } = $props();

  let query = $state('');
  let live = $state([]);
  let phase = $state('idle');
  let timer;
  let controller;

  let skip = $derived(new Set(exclude.map(String)));
  let house = $derived.by(() => {
    const term = normalizeSearchText(query);
    const pool = CATALOG_ALBUMS.filter((album) => !skip.has(String(album.id)));
    if (!term) return pool.slice(0, 6);
    return pool.filter((album) => normalizeSearchText(`${album.title} ${album.artist}`).includes(term)).slice(0, 6);
  });
  let results = $derived.by(() => {
    const keys = new Set(house.map((album) => normalizeSearchText(`${album.title}${album.artist}`)));
    const extra = live.filter((album) => !skip.has(String(album.id)) && !keys.has(normalizeSearchText(`${album.title}${album.artist}`)));
    return [...house, ...extra].slice(0, 8);
  });

  function onInput() {
    clearTimeout(timer);
    controller?.abort();
    live = [];
    const term = query.trim();
    if (term.length < 2) {
      phase = 'idle';
      return;
    }
    phase = 'loading';
    timer = setTimeout(async () => {
      controller = new AbortController();
      const mine = controller;
      try {
        const found = await searchCatalogue(term, { signal: mine.signal, region });
        if (mine.signal.aborted) return;
        live = (found?.albums || []).slice(0, 6);
        phase = found?.offline ? 'offline' : 'ready';
      } catch (error) {
        if (error?.name !== 'AbortError') phase = 'offline';
      }
    }, 300);
  }

  function pick(album) {
    onPick?.(album);
    query = '';
    live = [];
    phase = 'idle';
  }

  $effect(() => () => {
    clearTimeout(timer);
    controller?.abort();
  });
</script>

<div class="rp">
  <label class="rp-bar">
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.7" /><path d="m20 20-3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" /></svg>
    <input type="search" bind:value={query} oninput={onInput} {placeholder} aria-label={placeholder} autocomplete="off" spellcheck="false" />
    {#if phase === 'loading'}<i class="rp-wait" aria-hidden="true"></i>{/if}
  </label>
  <ul class="rp-list" aria-label="Records you can add">
    {#each results as album (album.id)}
      <li>
        <button type="button" onclick={() => pick(album)}>
          <img src={resolveCoverUrl(album)} alt="" width="38" height="38" loading="lazy" />
          <span><strong>{album.title}</strong><small>{album.artist}{album.year ? `, ${album.year}` : ''}</small></span>
          <em aria-hidden="true">Add</em>
        </button>
      </li>
    {:else}
      <li class="rp-none">{phase === 'loading' ? 'Searching…' : `Nothing matches “${query.trim()}”.`}</li>
    {/each}
  </ul>
  {#if phase === 'offline'}<p class="rp-note">The wider catalogue could not be reached. House records are still listed.</p>{/if}
</div>

<style>
  .rp { display: grid; gap: 8px; }
  .rp-bar { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 14px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: color-mix(in srgb, var(--color-background) 50%, transparent); color: var(--color-text-muted); transition: border-color var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out); }
  .rp-bar:focus-within { border-color: var(--atmo-highlight); box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 16%, transparent); }
  .rp-bar input { flex: 1; min-width: 0; height: 42px; border: 0; outline: 0; background: transparent; color: var(--color-text-primary); font: 400 14px var(--font-sans); }
  .rp-bar input::-webkit-search-cancel-button { display: none; }
  .rp-wait { width: 14px; height: 14px; border: 1.5px solid var(--color-border); border-top-color: var(--atmo-highlight); border-radius: 50%; animation: rp-spin 0.7s linear infinite; }
  @keyframes rp-spin { to { rotate: 1turn; } }
  .rp-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 10px; margin: 0; padding: 0; list-style: none; }
  .rp-list button { display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; padding: 5px 10px 5px 5px; border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; color: inherit; text-align: left; cursor: pointer; }
  .rp-list button:hover, .rp-list button:focus-visible { border-color: var(--atmo-border); background: color-mix(in srgb, var(--atmo-dominant) 12%, transparent); }
  .rp-list img { border-radius: 4px; object-fit: cover; background: var(--color-surface-raised); }
  .rp-list span { display: grid; min-width: 0; }
  .rp-list strong { overflow: hidden; color: var(--color-text-primary); font: 500 13px/1.3 var(--font-sans); text-overflow: ellipsis; white-space: nowrap; }
  .rp-list small { overflow: hidden; color: var(--color-text-muted); font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
  .rp-list em { color: var(--atmo-highlight); font: normal 500 11px var(--font-sans); opacity: 0; transition: opacity var(--dur-micro); }
  .rp-list button:hover em, .rp-list button:focus-visible em { opacity: 1; }
  .rp-none, .rp-note { grid-column: 1 / -1; margin: 0; padding: 8px 4px; color: var(--color-text-muted); font-size: 12.5px; }
  @media (max-width: 620px) { .rp-list { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) { .rp-wait { animation: none; } }
</style>
