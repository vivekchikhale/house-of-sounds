<script>
  import { untrack } from 'svelte';
  import {
    APPLE_GENRES,
    WORLD_STOREFRONTS,
    appleGenreIdFor,
    buildTasteConnections,
    curateContemporary,
    curateEnduring,
    isArtistLedAlbum,
    fetchTopAlbums,
    isAlbumLogged,
    searchCatalogue
  } from '../lib/discovery.js';
  import { cover } from '../lib/actions.js';
  import AlbumTile from './AlbumTile.svelte';
  import { fetchCanon, rankCanon } from '../lib/canon.js';
  import { CANON_SHELF_SIZE } from '../data/canon.js';
  import { recentShelf, clearRecent } from '../lib/recent.svelte.js';

  let {
    logs = {},
    saved = {},
    region = 'us',
    regionLabel = '',
    onOpenAlbum,
    onOpenArtist,
    onToggleSaved,
    children
  } = $props();

  /* ---------- inline catalogue search ---------- */
  let query = $state('');
  let searching = $state(false);
  let searchError = $state('');
  let results = $state(null);
  let albumLimit = $state(12);
  let searchController = null;
  let searchTimer = null;
  let inputEl = $state();

  function onQueryInput() {
    clearTimeout(searchTimer);
    searchController?.abort();
    const term = query.trim();
    if (term.length < 2) {
      results = null;
      searching = false;
      searchError = '';
      return;
    }
    searching = true;
    searchTimer = setTimeout(() => runSearch(term), 280);
  }

  async function runSearch(term) {
    const controller = new AbortController();
    searchController = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    searchError = '';
    try {
      const res = await searchCatalogue(term, { signal: controller.signal, region });
      if (controller.signal.aborted || term !== query.trim()) return;
      albumLimit = 12;
      results = res;
      if (res.offline) searchError = 'The catalogue could not be reached. Check your connection and try again.';
    } catch (error) {
      if (searchController !== controller) return;
      results = null;
      searchError = 'That search timed out. Try again in a moment.';
    } finally {
      clearTimeout(timeout);
      if (searchController === controller) searching = false;
    }
  }

  function clearSearch() {
    query = '';
    results = null;
    searchError = '';
    searching = false;
    searchController?.abort();
    inputEl?.focus();
  }

  const songAlbum = (song) => ({
    id: `apple-album-${song.albumId}`,
    title: song.album,
    artist: song.artist,
    artistId: song.artistId,
    year: song.year || '',
    genre: song.genre,
    cover: song.cover,
    appleCollectionId: song.albumId,
    appleUrl: song.appleUrl,
    source: song.source
  });

  let hasResults = $derived(
    Boolean(results && (results.albums.length || results.songs.length || results.artists.length))
  );

  /* ---------- live editorial rows ---------- */
  let chart = $state([]);
  let chartState = $state('loading');
  let genreId = $state(APPLE_GENRES[0].id);
  let genreAlbums = $state([]);
  let genreState = $state('loading');
  let world = $state([]);
  let worldState = $state('idle');
  let neighbourhood = $state([]);

  // "Some records stay": the local chart plus the US and UK charts. An album on
  // more of them ranks higher, so the shelf leans to widely known records.
  let widerCharts = $state([]);
  let allCharts = $derived([chart, ...widerCharts]);
  let chartsRead = $derived(allCharts.filter((list) => list.length).length);

  // 1. Globally recognised: the landmark list, looked up live, with records
  //    charting in more countries today first.
  let canon = $state([]);
  let canonState = $state('loading');
  let landmarks = $derived(rankCanon(canon, allCharts).slice(0, CANON_SHELF_SIZE));
  let landmarkKeys = $derived(new Set(landmarks.map((album) => `${album.title}::${album.artist}`.toLowerCase())));

  // 2. Popular and long recognised: ten years old or more and still charting.
  let enduring = $derived(
    curateEnduring(allCharts, 10)
      .filter((album) => !landmarkKeys.has(`${album.title}::${album.artist}`.toLowerCase()))
      .slice(0, 12)
  );

  // 3. Major contemporary: out in the last three years and on more than one chart.
  let contemporary = $derived(curateContemporary(allCharts, { years: 3, minCharts: 2 }).slice(0, 12));

  function loadCanon() {
    const country = region;
    canonState = 'loading';
    fetchCanon({ region: country })
      .then((albums) => {
        if (country !== region) return;
        canon = albums;
        canonState = albums.length ? 'ready' : 'empty';
      })
      .catch(() => {
        if (country === region) canonState = 'error';
      });
  }

  $effect(() => {
    region;
    untrack(loadCanon);
  });

  $effect(() => {
    const country = region;
    let cancelled = false;
    const others = ['us', 'gb', 'ca', 'au', 'de'].filter((id) => id !== country).slice(0, 4);
    Promise.allSettled(others.map((id) => fetchTopAlbums({ region: id, limit: 100 }))).then((settled) => {
      if (cancelled) return;
      widerCharts = settled.filter((result) => result.status === 'fulfilled').map((result) => result.value);
    });
    return () => { cancelled = true; };
  });
  let connections = $derived(buildTasteConnections({ logs, saved }));
  let tasteFamily = $derived(connections.total >= 2 ? connections.topGenre : '');

  $effect(() => {
    const country = region;
    let cancelled = false;
    chartState = 'loading';
    fetchTopAlbums({ region: country, limit: 100 })
      .then((albums) => {
        if (cancelled) return;
        chart = albums;
        chartState = albums.length ? 'ready' : 'empty';
      })
      .catch(() => {
        if (!cancelled) chartState = 'error';
      });
    return () => { cancelled = true; };
  });

  $effect(() => {
    const id = genreId;
    const country = region;
    let cancelled = false;
    genreState = 'loading';
    fetchTopAlbums({ region: country, genreId: id, limit: 24 })
      .then((albums) => {
        if (cancelled) return;
        genreAlbums = albums.slice(0, 12);
        genreState = albums.length ? 'ready' : 'empty';
      })
      .catch(() => {
        if (!cancelled) genreState = 'error';
      });
    return () => { cancelled = true; };
  });

  $effect(() => {
    const family = tasteFamily;
    const country = region;
    const id = appleGenreIdFor(family);
    if (!id) {
      neighbourhood = [];
      return;
    }
    let cancelled = false;
    fetchTopAlbums({ region: country, genreId: id, limit: 40 })
      .then((albums) => {
        if (cancelled) return;
        const currentLogs = untrack(() => logs);
        const currentSaved = untrack(() => saved);
        neighbourhood = albums
          .filter((album) => !isAlbumLogged(album, currentLogs) && !(album.id in currentSaved))
          .slice(0, 6);
      })
      .catch(() => {
        if (!cancelled) neighbourhood = [];
      });
    return () => { cancelled = true; };
  });

  async function loadWorld() {
    if (worldState !== 'idle') return;
    worldState = 'loading';
    const places = WORLD_STOREFRONTS.filter((place) => place.id !== region).slice(0, 12);
    const settled = await Promise.allSettled(places.map((place) => fetchTopAlbums({ region: place.id, limit: 10 })));
    const seenTitles = new Set();
    const seenArtists = new Set();
    const rows = [];
    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled' || rows.length >= 8) return;
      // The highest-placed artist-led album not already shown for another country.
      const position = result.value.findIndex((item) =>
        isArtistLedAlbum(item) && !seenTitles.has(`${item.title}::${item.artist}`) && !seenArtists.has(item.artist)
      );
      if (position < 0) return;
      const album = result.value[position];
      seenTitles.add(`${album.title}::${album.artist}`);
      seenArtists.add(album.artist);
      rows.push({ place: places[index], album, position: position + 1 });
    });
    world = rows;
    worldState = rows.length ? 'ready' : 'error';
  }

  function whenVisible(node) {
    if (typeof IntersectionObserver === 'undefined') {
      loadWorld();
      return {};
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadWorld();
        observer.disconnect();
      }
    }, { rootMargin: '300px' });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  const chartNote = (album) =>
    album.chartCount > 1 ? `On the album chart in ${album.chartCount} countries today` : album.chartCount === 1 ? 'On an album chart today' : '';
</script>

<section class="dc-search" aria-label="Search the music catalogue">
  <form class="dc-bar" role="search" onsubmit={(event) => { event.preventDefault(); clearTimeout(searchTimer); if (query.trim().length >= 2) runSearch(query.trim()); }}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m20 20-3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    <input
      bind:this={inputEl}
      bind:value={query}
      oninput={onQueryInput}
      onkeydown={(event) => { if (event.key === 'Escape' && query) { event.stopPropagation(); clearSearch(); } }}
      type="search"
      name="discover-search"
      autocomplete="off"
      spellcheck="false"
      placeholder="Search albums, artists or songs"
      aria-label="Search any album, artist or song"
    />
    {#if searching}<span class="dc-spin" aria-hidden="true"></span>{/if}
    {#if query}
      <button type="button" class="dc-clear" onclick={clearSearch} aria-label="Clear search">Clear</button>
    {/if}
  </form>
  {#if !query}
    <p class="dc-hint">Apple Music catalogue{regionLabel ? ` · ${regionLabel}` : ''}</p>
  {/if}

  <div class="dc-results" aria-live="polite">
    {#if searchError}
      <p class="dc-status">{searchError} <button type="button" onclick={() => runSearch(query.trim())}>Try again</button></p>
    {:else if searching && !results}
      <div class="dc-grid" aria-hidden="true">
        {#each Array(6) as _, index (index)}<div class="dc-skel"></div>{/each}
      </div>
    {:else if results && !hasResults}
      <p class="dc-status">Nothing in the catalogue matches “{query.trim()}”. Check the spelling, or try the artist’s name.</p>
    {:else if results}
      {#if results.artists.length}
        <div class="dc-artists">
          <span class="dc-label">Artists</span>
          {#each results.artists.slice(0, 5) as artist (artist.id)}
            <button type="button" onclick={() => onOpenArtist?.(artist)}>
              {#if artist.artwork}<img src={artist.artwork.replace('600x600', '100x100')} alt="" loading="lazy" />{/if}
              <span>{artist.name}</span>
              <small>{artist.genre}</small>
            </button>
          {/each}
        </div>
      {/if}
      {#if results.albums.length}
        <div class="dc-row-head">
          <h3>Albums</h3>
          <span>{results.albums.length} found</span>
        </div>
        <div class="dc-grid">
          {#each results.albums.slice(0, albumLimit) as album (album.id)}
            <AlbumTile
              {album}
              logged={isAlbumLogged(album, logs)}
              isSaved={album.id in saved}
              reason={album.genre && album.genre !== 'Music' ? album.genre : ''}
              onOpen={onOpenAlbum}
              onLog={onOpenAlbum}
              onSave={onToggleSaved}
              onArtist={(item) => onOpenArtist?.(item.artistId ? { name: item.artist, artistId: item.artistId } : item.artist)}
            />
          {/each}
        </div>
        {#if results.albums.length > albumLimit}
          <button type="button" class="dc-more" onclick={() => (albumLimit += 12)}>
            Show more albums <span>{results.albums.length - albumLimit} left</span>
          </button>
        {/if}
      {/if}
      {#if results.songs.length}
        <div class="dc-row-head">
          <h3>Songs</h3>
          <span>Opens the album each one belongs to</span>
        </div>
        <ul class="dc-songs">
          {#each results.songs.slice(0, 8) as song (song.id)}
            <li>
              <button type="button" disabled={!song.albumId} onclick={() => onOpenAlbum?.(songAlbum(song))}>
                <img src={song.cover.replace('600x600', '100x100')} alt="" loading="lazy" />
                <span class="dc-song-title">{song.title}</span>
                <span class="dc-song-meta">{song.artist} · {song.album}{song.year ? ` · ${song.year}` : ''}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</section>

{#if !results && !searching}
  {@render children?.()}
  {#if recentShelf.items.length > 1}
    <section class="dc-section dc-recent" aria-label="Recently opened">
      <header class="dc-recent-head">
        <span class="dc-eyebrow">Recently opened</span>
        <button type="button" onclick={clearRecent}>Clear</button>
      </header>
      <ul class="dc-recent-row">
        {#each recentShelf.items as album, index (album.id)}
          <li style={`--i:${index}`}>
            <button type="button" onclick={() => onOpenAlbum?.(album)} data-cursor="view" data-cursor-label="Open record">
              <img use:cover={album} alt="" loading="lazy" decoding="async" />
              <span>
                <strong>{album.title}</strong>
                <small>{album.artist}</small>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="dc-section" aria-labelledby="dc-landmarks">
    <header class="dc-head">
      <div>
          <span class="dc-eyebrow">Across markets</span>
        <h2 id="dc-landmarks">Landmark albums.</h2>
      </div>
      <p>A handpicked list. Albums charting in more countries today appear first.</p>
    </header>
    {#if canonState === 'loading'}
      <div class="dc-grid" aria-hidden="true">{#each Array(6) as _, index (index)}<div class="dc-skel"></div>{/each}</div>
    {:else if canonState === 'ready'}
      <div class="dc-rail">
        {#each landmarks as album (album.id)}
          <AlbumTile {album} reason={chartNote(album)} logged={isAlbumLogged(album, logs)} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    {:else}
      <p class="dc-status">{canonState === 'empty' ? 'Apple Music lists none of these records in this storefront.' : 'This shelf could not be loaded from Apple Music.'} <button type="button" onclick={loadCanon}>Try again</button></p>
    {/if}
  </section>

  {#if enduring.length >= 4}
    <section class="dc-section" aria-labelledby="dc-enduring">
      <header class="dc-head">
        <div>
          <span class="dc-eyebrow">Released 10+ years ago</span>
          <h2 id="dc-enduring">Older albums still charting.</h2>
        </div>
        <p>Albums released at least ten years ago that still chart today{chartsRead > 1 ? ` in ${chartsRead} countries` : ''}.</p>
      </header>
      <div class="dc-rail">
        {#each enduring as album (album.id)}
          <AlbumTile {album} logged={isAlbumLogged(album, logs)} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    </section>
  {/if}

  {#if contemporary.length >= 4}
    <section class="dc-section" aria-labelledby="dc-now">
      <header class="dc-head">
        <div>
          <span class="dc-eyebrow">Released in the last 3 years</span>
          <h2 id="dc-now">Recent albums across charts.</h2>
        </div>
        <p>Albums from the last three years charting in more than one country today.</p>
      </header>
      <div class="dc-rail">
        {#each contemporary as album (album.id)}
          <AlbumTile {album} reason={chartNote(album)} logged={isAlbumLogged(album, logs)} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    </section>
  {/if}

  {#if neighbourhood.length >= 3}
    <section class="dc-section" aria-labelledby="dc-near">
      <header class="dc-head">
        <div>
          <span class="dc-eyebrow">Based on your listening</span>
          <h2 id="dc-near">Charting in {tasteFamily}.</h2>
        </div>
        <p>Albums in {tasteFamily} that chart today and are not in your diary or saved list.</p>
      </header>
      <div class="dc-grid">
        {#each neighbourhood as album (album.id)}
          <AlbumTile {album} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    </section>
  {/if}

  <section class="dc-section" aria-labelledby="dc-genre">
    <header class="dc-head">
      <div>
        <span class="dc-eyebrow">By genre</span>
        <h2 id="dc-genre">Browse by genre.</h2>
      </div>
      <div class="dc-chips" role="tablist" aria-label="Catalogue genres">
        {#each APPLE_GENRES as genre (genre.id)}
          <button type="button" role="tab" aria-selected={genreId === genre.id} class:on={genreId === genre.id} onclick={() => (genreId = genre.id)}>{genre.label}</button>
        {/each}
      </div>
    </header>
    {#if genreState === 'loading'}
      <div class="dc-grid" aria-hidden="true">{#each Array(6) as _, index (index)}<div class="dc-skel"></div>{/each}</div>
    {:else if genreState === 'ready'}
      <div class="dc-grid">
        {#each genreAlbums as album, index (album.id)}
          <AlbumTile {album} rank={index + 1} logged={isAlbumLogged(album, logs)} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    {:else}
      <p class="dc-status">{genreState === 'empty' ? 'No chart is published for this genre in this storefront.' : 'This shelf could not be loaded.'} <button type="button" onclick={() => { const id = genreId; genreId = ''; queueMicrotask(() => (genreId = id)); }}>Try again</button></p>
    {/if}
  </section>

  <section class="dc-section dc-world" class:ready={worldState !== 'idle' && worldState !== 'error'} aria-label="Around the world" use:whenVisible>
    {#if worldState === 'ready'}
      <header class="dc-head">
        <div>
          <span class="dc-eyebrow">Around the world</span>
          <h2>Other countries' charts.</h2>
        </div>
        <p>The highest-placed album in each storefront, with one artist per country.</p>
      </header>
      <div class="dc-grid">
        {#each world as row (row.place.id)}
          <AlbumTile album={row.album} reason={`No. ${row.position} in ${row.place.label} · ${row.album.genre}`} logged={isAlbumLogged(row.album, logs)} isSaved={row.album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} />
        {/each}
      </div>
    {:else if worldState === 'loading'}
      <div class="dc-grid" aria-hidden="true">{#each Array(6) as _, index (index)}<div class="dc-skel"></div>{/each}</div>
    {/if}
  </section>

  {#if chartState === 'error'}
    <p class="dc-status dc-section">The live catalogue rows are unavailable right now. The house collection below still works offline.</p>
  {/if}
{/if}

<style>
  .dc-search, .dc-section { width: 100%; min-width: 0; }
  .dc-search { padding-top: clamp(20px, 3vw, 36px); }
  .dc-bar { display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 0 22px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text-muted); transition: border-color 180ms, box-shadow 180ms; }
  .dc-bar:focus-within { border-color: var(--atmo-highlight); box-shadow: 0 0 0 4px color-mix(in srgb, var(--atmo-highlight) 18%, transparent); color: var(--atmo-highlight); }
  .dc-bar input { flex: 1; min-width: 0; height: 62px; border: 0; outline: 0; background: transparent; color: var(--color-text-primary); font: 400 clamp(1.05rem, 1rem + .5vw, 1.4rem) var(--font-display); letter-spacing: -.005em; }
  .dc-bar input::placeholder { color: var(--color-text-muted); }
  .dc-bar input::-webkit-search-cancel-button { display: none; }
  .dc-clear { min-height: 34px; padding: 0 12px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 11px var(--font-sans); cursor: pointer; }
  .dc-clear:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .dc-spin { width: 16px; height: 16px; border: 1.5px solid var(--color-border); border-top-color: var(--atmo-highlight); border-radius: 50%; animation: dc-spin .7s linear infinite; }
  @keyframes dc-spin { to { rotate: 1turn; } }
  .dc-hint { margin: 10px 2px 0; color: var(--color-text-muted); font-size: 12px; }
  .dc-results:not(:empty) { padding-top: 22px; }
  .dc-status { margin: 0; padding: 18px 0; color: var(--color-text-secondary); font-size: 14px; }
  .dc-status button { margin-left: 6px; padding: 0; border: 0; background: none; color: var(--atmo-highlight); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  .dc-artists { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 24px; }
  .dc-label { margin-right: 6px; color: var(--color-text-muted); font: 10px var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .dc-artists button { display: inline-flex; align-items: center; gap: 9px; min-height: 40px; padding: 4px 14px 4px 5px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-primary); font: 500 13px var(--font-sans); cursor: pointer; transition: border-color 160ms, background 160ms; }
  .dc-artists button:hover { border-color: var(--color-border-strong); background: var(--color-surface); }
  .dc-artists img { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; }
  .dc-artists button > span:first-child { padding-left: 9px; }
  .dc-artists small { color: var(--color-text-muted); font: 10px var(--font-mono); }

  .dc-row-head { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin: 6px 0 16px; padding-bottom: 10px; border-bottom: 1px solid var(--color-border-subtle); }
  .dc-row-head h3 { margin: 0; color: var(--color-text-primary); font: 400 1.5rem var(--font-display); }
  .dc-row-head span { color: var(--color-text-muted); font: 10px var(--font-mono); letter-spacing: .06em; }
  .dc-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: clamp(14px, 1.6vw, 24px) clamp(12px, 1.4vw, 20px); }
  .dc-skel { aspect-ratio: 1 / 1.35; border-radius: var(--radius-sm); background: linear-gradient(100deg, var(--color-surface) 30%, var(--color-surface-raised) 50%, var(--color-surface) 70%); background-size: 220% 100%; animation: dc-shimmer 1.3s linear infinite; }
  @keyframes dc-shimmer { to { background-position: -220% 0; } }
  .dc-more { display: flex; align-items: center; gap: 10px; margin: 22px auto 0; min-height: 42px; padding: 0 18px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-primary); font: 500 13px var(--font-sans); cursor: pointer; }
  .dc-more span { color: var(--color-text-muted); font: 10px var(--font-mono); }
  .dc-more:hover { border-color: var(--color-border-strong); }
  .dc-songs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 28px; margin: 0 0 8px; padding: 0; list-style: none; }
  .dc-songs button { width: 100%; display: grid; grid-template-columns: 44px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; align-items: center; padding: 9px 0; border: 0; border-bottom: 1px solid var(--color-border-subtle); background: none; text-align: left; cursor: pointer; }
  .dc-songs button:disabled { cursor: default; opacity: .7; }
  .dc-songs img { grid-row: 1 / 3; width: 44px; height: 44px; border-radius: 4px; object-fit: cover; }
  .dc-song-title { color: var(--color-text-primary); font: 500 13.5px var(--font-sans); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dc-song-meta { color: var(--color-text-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dc-songs button:hover .dc-song-title { color: var(--atmo-highlight); }

  .dc-section { margin-top: clamp(44px, 6vw, 84px); }
  .dc-world:not(.ready) { margin-top: 0; min-height: 1px; }
  .dc-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: clamp(18px, 2.4vw, 30px); padding-bottom: 16px; border-bottom: 1px solid var(--color-border-subtle); }
  .dc-eyebrow { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .dc-head h2 { margin: 8px 0 0; color: var(--color-text-primary); font: 400 clamp(1.9rem, 3.15vw, 3rem)/1.02 var(--font-display); letter-spacing: -.025em; text-wrap: balance; }
  .dc-head p { max-width: 40ch; margin: 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.55; text-align: right; }
  .dc-chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 62%; }
  .dc-chips button { min-height: 34px; padding: 0 13px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 12px var(--font-sans); cursor: pointer; transition: background-color 180ms var(--ease-out), color 180ms var(--ease-out), border-color 180ms var(--ease-out), translate 180ms var(--ease-out); }
  .dc-chips button:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .dc-chips button.on { background: var(--color-text-primary); border-color: var(--color-text-primary); color: var(--color-background); }


  .dc-rail { display: grid; grid-auto-flow: column; grid-auto-columns: clamp(150px, 15vw, 200px); gap: clamp(12px, 1.4vw, 20px); overflow-x: auto; padding-bottom: 14px; scroll-snap-type: x proximity; scrollbar-width: thin; }
  .dc-rail > :global(*) { scroll-snap-align: start; }

  @media (max-width: 1100px) {
    .dc-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  @media (max-width: 720px) {
    .dc-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .dc-songs { grid-template-columns: 1fr; }
    .dc-head { flex-direction: column; align-items: flex-start; }
    .dc-head p { text-align: left; }
    .dc-chips { max-width: 100%; justify-content: flex-start; flex-wrap: nowrap; overflow-x: auto; width: 100%; padding-bottom: 6px; }
    .dc-chips button { flex: none; min-height: 38px; }
    .dc-bar { min-height: 56px; padding: 0 16px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .dc-skel, .dc-spin { animation: none; }
  }

  /* Recently opened shelf */
  .dc-recent { margin-top: clamp(28px, 4vw, 52px); }
  .dc-recent-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
  .dc-recent-head button { padding: 4px 0; border: 0; background: none; color: var(--color-text-muted); font: 500 10px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }
  .dc-recent-head button:hover { color: var(--color-text-primary); }
  .dc-recent-row { display: flex; gap: 10px; margin: 0; padding: 4px 0 10px; list-style: none; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; mask-image: linear-gradient(90deg, #000 calc(100% - 48px), transparent); }
  .dc-recent-row::-webkit-scrollbar { display: none; }
  .dc-recent-row li { flex: none; scroll-snap-align: start; animation: dc-rise 320ms var(--ease-out) both; animation-delay: calc(var(--i) * 28ms); }
  .dc-recent-row button { display: grid; grid-template-columns: 52px minmax(0, 150px); align-items: center; gap: 12px; padding: 7px 16px 7px 7px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md, 14px); background: color-mix(in srgb, var(--color-surface) 70%, transparent); text-align: left; cursor: pointer; transition: border-color 220ms var(--ease-out), background-color 220ms var(--ease-out), translate 320ms var(--ease-out); }
  .dc-recent-row button:hover, .dc-recent-row button:focus-visible { border-color: var(--atmo-highlight); background: var(--color-surface-raised); translate: 0 -2px; }
  .dc-recent-row img { width: 52px; height: 52px; border-radius: 8px; object-fit: cover; display: block; transition: rotate 420ms var(--ease-out), scale 420ms var(--ease-out); }
  .dc-recent-row button:hover img { rotate: -3deg; scale: 1.05; }
  .dc-recent-row span { min-width: 0; display: grid; gap: 3px; }
  .dc-recent-row strong { color: var(--color-text-primary); font: 400 1.02rem/1.1 var(--font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dc-recent-row small { color: var(--color-text-muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* Motion: tiles rise in one after another, section headings draw their rule as they scroll in */
  @keyframes dc-rise { from { opacity: 0; transform: translateY(14px); } }
  .dc-grid > :global(.tile) { animation: dc-rise 320ms var(--ease-out) both; }
  .dc-grid > :global(.tile:nth-child(6n + 2)) { animation-delay: 28ms; }
  .dc-grid > :global(.tile:nth-child(6n + 3)) { animation-delay: 56ms; }
  .dc-grid > :global(.tile:nth-child(6n + 4)) { animation-delay: 84ms; }
  .dc-grid > :global(.tile:nth-child(6n + 5)) { animation-delay: 112ms; }
  .dc-grid > :global(.tile:nth-child(6n + 6)) { animation-delay: 140ms; }
  .dc-head { position: relative; border-bottom-color: transparent; }
  .dc-head::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 1px; background: linear-gradient(90deg, var(--atmo-highlight), var(--color-border-subtle) 38%); transform-origin: left; }
  .dc-chips button:hover { translate: 0 -1px; }
  .dc-more { transition: border-color 180ms var(--ease-out), background-color 180ms var(--ease-out), color 180ms var(--ease-out); }
  .dc-more:hover { background: var(--color-surface); }
  .dc-songs button { transition: border-color 180ms var(--ease-out), background-color 180ms var(--ease-out); }
  .dc-songs button:hover { border-bottom-color: var(--atmo-border); background: color-mix(in srgb, var(--color-surface) 60%, transparent); }
  .dc-songs button:focus-visible,
  .dc-artists button:focus-visible,
  .dc-more:focus-visible,
  .dc-chips button:focus-visible,
  .dc-recent-row button:focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) {
    .dc-recent-row li, .dc-grid > :global(.tile) { animation: none; }
    .dc-recent-row button, .dc-recent-row img, .dc-chips button, .dc-more, .dc-songs button { transition: none; }
  }
</style>
