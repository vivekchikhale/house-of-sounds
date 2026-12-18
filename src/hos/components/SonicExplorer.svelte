<script>
  import { fetchRelatedToSeed, isAlbumLogged, searchCatalogue } from '../lib/discovery.js';
  import { cover } from '../lib/actions.js';
  import AlbumTile from './AlbumTile.svelte';
  import SonicGraph from './SonicGraph.svelte';
  import { pickMapNodes, sonicNeighbours } from '../lib/community.js';
  import { normalizeSearchText } from '../lib/search.js';

  let {
    logs = {},
    saved = {},
    region = 'us',
    starters = [],
    onOpenAlbum,
    onOpenArtist,
    onToggleSaved,
    onAtmosphere = null
  } = $props();

  let query = $state('');
  let searching = $state(false);
  let matches = $state(null);
  let highlighted = $state(0);
  let seed = $state(null);
  let seedNote = $state('');
  let trail = $state([]);
  let related = $state(null);
  let loading = $state(false);
  let error = $state('');
  let searchController = null;
  let relatedController = null;
  let timer = null;
  let inputEl = $state();

  let options = $derived.by(() => {
    if (!matches) return [];
    const albums = matches.albums.slice(0, 6).map((album) => ({ kind: 'Album', album, key: album.id, label: album.title, sub: `${album.artist}${album.year ? ` · ${album.year}` : ''}` }));
    const songs = matches.songs
      .filter((song) => song.albumId)
      .slice(0, 4)
      .map((song) => ({
        kind: 'Song',
        key: song.id,
        label: song.title,
        sub: `${song.artist} · from ${song.album}`,
        note: `Starting from the album “${song.title}” belongs to.`,
        album: { id: `apple-album-${song.albumId}`, appleCollectionId: song.albumId, title: song.album, artist: song.artist, artistId: song.artistId, year: song.year, genre: song.genre, cover: song.cover, appleUrl: song.appleUrl, source: song.source }
      }));
    return [...albums, ...songs];
  });

  function onInput() {
    clearTimeout(timer);
    searchController?.abort();
    const term = query.trim();
    if (term.length < 2) {
      matches = null;
      searching = false;
      return;
    }
    searching = true;
    timer = setTimeout(async () => {
      const controller = new AbortController();
      searchController = controller;
      try {
        const res = await searchCatalogue(term, { signal: controller.signal, region });
        if (controller.signal.aborted || term !== query.trim()) return;
        matches = res;
        highlighted = 0;
      } catch {
        if (searchController === controller) matches = { albums: [], songs: [], artists: [], failed: true };
      } finally {
        if (searchController === controller) searching = false;
      }
    }, 280);
  }

  function onKeydown(event) {
    if (!options.length) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); highlighted = (highlighted + 1) % options.length; }
    else if (event.key === 'ArrowUp') { event.preventDefault(); highlighted = (highlighted - 1 + options.length) % options.length; }
    else if (event.key === 'Enter') { event.preventDefault(); choose(options[highlighted]); }
    else if (event.key === 'Escape') { event.stopPropagation(); matches = null; query = ''; }
  }

  function choose(option) {
    startFrom(option.album, option.note || '');
  }

  async function startFrom(album, note = '', { keepTrail = false } = {}) {
    relatedController?.abort();
    const controller = new AbortController();
    relatedController = controller;
    if (seed && keepTrail) trail = [...trail.filter((item) => item.id !== album.id && item.id !== seed.id), seed].slice(-5);
    else if (!keepTrail) trail = [];
    seed = album;
    seedNote = note;
    query = '';
    matches = null;
    related = null;
    error = '';
    loading = true;
    try {
      const res = await fetchRelatedToSeed(album, { signal: controller.signal, region, logs });
      if (controller.signal.aborted) return;
      related = res;
      if (!res.groups.length) error = 'The catalogue returned nothing related to this record. Try another edition, or a different record.';
    } catch (err) {
      if (err?.name === 'AbortError') return;
      error = 'Related records could not be loaded. Check your connection and try again.';
    } finally {
      if (relatedController === controller) loading = false;
    }
    // The map keeps its place on wide screens; the stacked phone flow scrolls back to the new record.
    if (typeof window !== 'undefined' && keepTrail && window.matchMedia('(max-width: 820px)').matches) {
      document.getElementById('sonic-anchor')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function reset() {
    relatedController?.abort();
    seed = null;
    related = null;
    trail = [];
    error = '';
    loading = false;
    queueMicrotask(() => inputEl?.focus());
  }

  let shownSeed = $derived(related?.seed ? { ...seed, ...related.seed } : seed);

  const recordKey = (album) => `${normalizeSearchText(album?.title)}::${normalizeSearchText(album?.artist)}`;
  let origin = $derived(trail.length ? trail[trail.length - 1] : null);

  // Stations on the map: house-written links first (they say *why* in musical
  // terms), then what the live catalogue returns for artist, guests, era and shelf.
  let mapNodes = $derived.by(() => {
    if (!seed) return [];
    const taken = new Set([recordKey(seed), origin ? recordKey(origin) : '']);
    const house = sonicNeighbours(seed, { limit: 7 }).filter((item) => !taken.has(recordKey(item)));
    const live = related
      ? pickMapNodes(related.groups, 7).filter((item) => !taken.has(recordKey(item)) && !house.some((other) => recordKey(other) === recordKey(item)))
      : [];
    // A house record keeps five authored links and takes two from the live
    // catalogue; anything else is mapped entirely from the live catalogue.
    const keep = house.length >= 5 ? 5 : house.length;
    if (loading) return house.slice(0, keep);
    return [...house.slice(0, live.length ? keep : 7), ...live].slice(0, 7);
  });

  // The room takes on the colour of whichever record is at the centre.
  $effect(() => {
    const id = seed?.id ?? null;
    onAtmosphere?.(id === null ? null : seed);
  });
  $effect(() => () => onAtmosphere?.(null));
</script>

<section class="sx" aria-labelledby="sx-title">
  <header class="sx-head">
    <span class="sx-eyebrow">Sonic Explorer</span>
    <h2 id="sx-title">Explore the connections between albums.</h2>
    <p>Search for an album to discover its musical connections, related artists, influences and shared sounds.</p>
  </header>

  <div class="sx-search">
    <div class="sx-bar" role="combobox" aria-expanded={options.length > 0} aria-controls="sx-options" aria-haspopup="listbox">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m20 20-3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      <input
        bind:this={inputEl}
        bind:value={query}
        oninput={onInput}
        onkeydown={onKeydown}
        type="search"
        autocomplete="off"
        spellcheck="false"
        placeholder={seed ? 'Start again from another album or song' : 'Search for an album to explore…'}
        aria-label="Search for a seed album or song"
        aria-autocomplete="list"
      />
      {#if searching}<span class="sx-spin" aria-hidden="true"></span>{/if}
    </div>
    {#if matches}
      <ul class="sx-options" id="sx-options" role="listbox">
        {#each options as option, index (option.key)}
          <li role="option" aria-selected={index === highlighted}>
            <button type="button" class:hl={index === highlighted} onclick={() => choose(option)} onmouseenter={() => (highlighted = index)}>
              <img src={(option.album.cover || '').replace('600x600', '100x100')} alt="" loading="lazy" />
              <span><strong>{option.label}</strong><small>{option.sub}</small></span>
              <em>{option.kind}</em>
            </button>
          </li>
        {:else}
          <li class="sx-none">{matches.failed ? 'The catalogue could not be reached.' : `No album or song matches “${query.trim()}”.`}</li>
        {/each}
      </ul>
    {/if}
  </div>

  {#if !seed}
    <ol class="sx-how" aria-label="How Sonic Explorer works">
      <li><b>1</b><span><strong>Search for an album.</strong> Any record on Apple Music works, not only ones you have logged.</span></li>
      <li><b>2</b><span><strong>See what it connects to.</strong> Other records by the artist, credited guests, and albums from the same style and years.</span></li>
      <li><b>3</b><span><strong>Keep following.</strong> Pick any result to explore from there. Every link says why it is shown.</span></li>
    </ol>
    {#if starters.length}
      <div class="sx-starters">
        <span class="sx-label">{starters[0].fromArchive ? 'Or start from one of yours' : 'Or start from the house collection'}</span>
        <div class="sx-starter-row">
          {#each starters.slice(0, 6) as album (album.id)}
            <button type="button" onclick={() => startFrom(album)} data-cursor="view" data-cursor-label="Explore">
              <img use:cover={album} alt="" loading="lazy" />
              <strong>{album.title}</strong>
              <small>{album.artist}</small>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {:else}
    <div class="sx-stage" id="sx-anchor-wrap">
      <aside class="sx-anchor" id="sonic-anchor">
        <button type="button" class="sx-anchor-art" onclick={() => onOpenAlbum?.(shownSeed)} aria-label={`Open ${shownSeed.title}`} data-cursor="view" data-cursor-label="Open record">
          <img use:cover={shownSeed} alt="" />
        </button>
        <span class="sx-label">Exploring from</span>
        <h3>{shownSeed.title}</h3>
        <p class="sx-anchor-meta">{shownSeed.artist}{shownSeed.year ? ` · ${shownSeed.year}` : ''}{shownSeed.genre && shownSeed.genre !== 'Music' ? ` · ${shownSeed.genre}` : ''}</p>
        {#if seedNote}<p class="sx-anchor-note">{seedNote}</p>{/if}
        <div class="sx-anchor-actions">
          <button type="button" class="primary" onclick={() => onOpenAlbum?.(shownSeed)}>{isAlbumLogged(shownSeed, logs) ? 'Edit log' : 'Log this record'}</button>
          <button type="button" onclick={() => onOpenArtist?.(shownSeed.artistId ? { name: shownSeed.artist, artistId: shownSeed.artistId } : shownSeed.artist)}>View artist</button>
          <button type="button" onclick={reset}>Start over</button>
        </div>
        {#if trail.length}
          <div class="sx-trail">
            <span class="sx-label">Your path</span>
            {#each trail as step (step.id)}
              <button type="button" onclick={() => startFrom(step, '', { keepTrail: true })} title={`Back to ${step.title}`}>
                <img use:cover={step} alt="" /><span>{step.title}</span>
              </button>
            {/each}
          </div>
        {/if}
      </aside>

      <div class="sx-map">
        <SonicGraph
          center={shownSeed}
          nodes={mapNodes}
          {origin}
          {loading}
          onTravel={(album) => startFrom(album, '', { keepTrail: true })}
          onBack={(album) => startFrom(album, '', { keepTrail: true })}
          onOpen={onOpenAlbum}
        />
      </div>

      <div class="sx-groups" aria-live="polite" aria-busy={loading}>
        <p class="sx-flow-label"><span aria-hidden="true"></span>Related by link</p>
        {#if loading}
          <div class="sx-grid" aria-hidden="true">{#each Array(8) as _, index (index)}<div class="sx-skel"></div>{/each}</div>
        {:else if error}
          <p class="sx-status">{error} <button type="button" onclick={() => startFrom(seed, seedNote, { keepTrail: true })}>Try again</button></p>
        {/if}
        {#if related}
          {#each related.groups as group (group.id)}
            <section class="sx-group">
              <header><h4>{group.title}</h4><p>{group.note}</p></header>
              <div class="sx-grid">
                {#each group.items as album (album.id)}
                  <AlbumTile
                    {album}
                    reason={album.reason}
                    logged={isAlbumLogged(album, logs)}
                    isSaved={album.id in saved}
                    onOpen={onOpenAlbum}
                    onLog={onOpenAlbum}
                    onSave={onToggleSaved}
                    onSeed={(item) => startFrom(item, '', { keepTrail: true })}
                  />
                {/each}
              </div>
            </section>
          {/each}
          {#if related.groups.length && related.errors.length}
            <p class="sx-status">Part of the catalogue did not answer, so some groups are missing.</p>
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</section>

<style>
  .sx { padding: clamp(28px, 4vw, 56px) 0 0; }
  .sx-head { max-width: 62ch; }
  .sx-eyebrow, .sx-label { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .sx-label { color: var(--color-text-muted); }
  .sx-head h2 { margin: 10px 0 12px; color: var(--color-text-primary); font: 400 clamp(2.2rem, 4vw, 3.9rem)/1 var(--font-display); letter-spacing: -.02em; }
  .sx-head p { margin: 0; color: var(--color-text-secondary); font-size: 14px; line-height: 1.6; }
  .sx-search { position: relative; max-width: 760px; margin-top: 26px; z-index: 5; }
  .sx-bar { display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 0 22px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text-muted); transition: border-color 180ms, box-shadow 180ms; }
  .sx-bar:focus-within { border-color: var(--atmo-highlight); color: var(--atmo-highlight); box-shadow: 0 0 0 4px color-mix(in srgb, var(--atmo-highlight) 18%, transparent); }
  .sx-bar input { flex: 1; min-width: 0; height: 62px; border: 0; outline: 0; background: transparent; color: var(--color-text-primary); font: 400 clamp(1.05rem, 1rem + .5vw, 1.4rem) var(--font-display); }
  .sx-bar input::placeholder { color: var(--color-text-muted); }
  .sx-bar input::-webkit-search-cancel-button { display: none; }
  .sx-spin { width: 16px; height: 16px; border: 1.5px solid var(--color-border); border-top-color: var(--atmo-highlight); border-radius: 50%; animation: sx-spin .7s linear infinite; }
  @keyframes sx-spin { to { rotate: 1turn; } }
  .sx-options { position: absolute; left: 0; right: 0; top: calc(100% + 8px); margin: 0; padding: 6px; list-style: none; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--shadow-lift); max-height: 420px; overflow: auto; }
  .sx-options button { width: 100%; display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 8px 10px; border: 0; border-radius: var(--radius-sm); background: transparent; text-align: left; cursor: pointer; }
  .sx-options button.hl { background: color-mix(in srgb, var(--atmo-highlight) 14%, transparent); }
  .sx-options img { width: 44px; height: 44px; border-radius: 4px; object-fit: cover; background: var(--color-surface); }
  .sx-options span { min-width: 0; display: grid; gap: 2px; }
  .sx-options strong { color: var(--color-text-primary); font: 500 14px var(--font-sans); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sx-options small { color: var(--color-text-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sx-options em { color: var(--color-text-muted); font: normal 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .sx-none { padding: 14px 12px; color: var(--color-text-secondary); font-size: 13px; }

  .sx-how { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(14px, 2vw, 28px); margin: clamp(26px, 3vw, 40px) 0 0; padding: 0; list-style: none; }
  .sx-how li { display: flex; gap: 14px; padding-top: 16px; border-top: 1px solid var(--color-border-subtle); }
  .sx-how b { flex: none; color: var(--atmo-highlight); font: 400 1.6rem/1 var(--font-display); }
  .sx-how span { color: var(--color-text-secondary); font-size: 13.5px; line-height: 1.55; }
  .sx-how strong { display: block; margin-bottom: 3px; color: var(--color-text-primary); font-weight: 500; }
  @media (max-width: 760px) { .sx-how { grid-template-columns: 1fr; } }
  .sx-starters { margin-top: 34px; }
  .sx-starter-row { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: clamp(12px, 1.5vw, 20px); margin-top: 14px; }
  .sx-starter-row button { min-width: 0; display: grid; gap: 4px; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
  .sx-starter-row img { width: 100%; aspect-ratio: 1; margin-bottom: 6px; border-radius: var(--radius-sm); object-fit: cover; background: var(--color-surface-raised); transition: transform 300ms var(--ease-out); }
  .sx-starter-row button:hover img { transform: translateY(-4px); }
  .sx-starter-row strong { color: var(--color-text-primary); font: 400 1.05rem/1.15 var(--font-display); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sx-starter-row small { color: var(--color-text-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .sx-stage { display: grid; grid-template-columns: minmax(240px, 320px) minmax(0, 1fr); gap: clamp(26px, 4vw, 64px); margin-top: 38px; align-items: start; }
  .sx-anchor { position: sticky; top: 150px; display: grid; gap: 8px; scroll-margin-top: 160px; }
  .sx-anchor-art { display: block; width: 100%; aspect-ratio: 1; margin-bottom: 10px; padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--shadow-lift); cursor: pointer; }
  .sx-anchor-art img { width: 100%; height: 100%; object-fit: cover; }
  .sx-anchor h3 { margin: 0; color: var(--color-text-primary); font: 400 clamp(1.7rem, 2.4vw, 2.4rem)/1.02 var(--font-display); letter-spacing: -.015em; }
  .sx-anchor-meta { margin: 0; color: var(--color-text-secondary); font-size: 13px; }
  .sx-anchor-note { margin: 0; color: var(--color-text-muted); font-size: 12px; }
  .sx-anchor-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .sx-anchor-actions button { min-height: 36px; padding: 0 13px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 12px var(--font-sans); cursor: pointer; transition: all 160ms; }
  .sx-anchor-actions button:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .sx-anchor-actions .primary { border-color: var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .sx-trail { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--color-border-subtle); }
  .sx-trail .sx-label { width: 100%; }
  .sx-trail button { display: inline-flex; align-items: center; gap: 7px; max-width: 100%; padding: 3px 10px 3px 3px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 11px var(--font-sans); cursor: pointer; }
  .sx-trail button:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .sx-trail img { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; }
  .sx-trail span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 16ch; }

  .sx-groups { min-width: 0; display: grid; gap: clamp(30px, 4vw, 52px); }
  .sx-group header { display: flex; align-items: baseline; justify-content: space-between; gap: 18px; margin-bottom: 18px; padding-bottom: 10px; border-bottom: 1px solid var(--color-border-subtle); }
  .sx-group h4 { margin: 0; color: var(--color-text-primary); font: 400 clamp(1.4rem, 2vw, 1.9rem) var(--font-display); }
  .sx-group header p { margin: 0; color: var(--color-text-muted); font-size: 12px; text-align: right; }
  .sx-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(18px, 2vw, 28px) clamp(12px, 1.5vw, 20px); }
  .sx-skel { aspect-ratio: 1 / 1.4; border-radius: var(--radius-sm); background: linear-gradient(100deg, var(--color-surface) 30%, var(--color-surface-raised) 50%, var(--color-surface) 70%); background-size: 220% 100%; animation: sx-shimmer 1.3s linear infinite; }
  @keyframes sx-shimmer { to { background-position: -220% 0; } }
  .sx-status { margin: 0; color: var(--color-text-secondary); font-size: 14px; }
  .sx-status button { margin-left: 6px; padding: 0; border: 0; background: none; color: var(--atmo-highlight); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  /* Wide screens: the map is the experience; the anchor becomes its caption. */
  .sx-map { min-width: 0; }
  .sx-flow-label { display: none; }
  @media (min-width: 821px) {
    .sx-stage { grid-template-columns: minmax(0, 1fr); gap: 22px; }
    .sx-anchor { position: static; grid-template-columns: minmax(0, 1fr) auto; align-items: end; column-gap: 28px; row-gap: 4px; }
    .sx-anchor > * { grid-column: 1; }
    .sx-anchor-art { display: none; }
    .sx-anchor-actions { grid-column: 2; grid-row: 1 / span 3; align-self: end; margin: 0; justify-content: flex-end; }
    .sx-trail { grid-column: 1 / -1; }
    .sx-groups { margin-top: clamp(20px, 3vw, 44px); }
    .sx-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  }
  /* Phones: a connected flow instead of a map. */
  @media (max-width: 820px) {
    .sx-map { display: none; }
    .sx-flow-label { display: flex; align-items: center; gap: 10px; margin: -6px 0 -8px; color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
    .sx-flow-label span { width: 1px; height: 34px; margin-left: 59px; background: linear-gradient(var(--atmo-highlight), transparent); }
    .sx-group { position: relative; padding-left: 14px; border-left: 1px solid var(--color-border-subtle); }
  }

  @media (max-width: 1100px) { .sx-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } .sx-starter-row { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 820px) {
    .sx-stage { grid-template-columns: 1fr; }
    .sx-anchor { position: static; grid-template-columns: 120px minmax(0, 1fr); column-gap: 16px; align-items: start; }
    .sx-anchor-art { grid-row: 1 / 5; margin: 0; }
    .sx-anchor-actions, .sx-trail { grid-column: 1 / -1; }
    .sx-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sx-group header { flex-direction: column; gap: 4px; }
    .sx-group header p { text-align: left; }
  }
  @media (prefers-reduced-motion: reduce) { .sx-skel, .sx-spin { animation: none; } .sx-starter-row img { transition: none; } }
</style>
