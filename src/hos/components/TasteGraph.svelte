<script>
  import { buildTasteProfile } from '../lib/taste.js';
  import { searchAppleMusic } from '../lib/musicSearch.js';
  import { CATALOG_ALBUMS, resolveCoverUrl } from '../data/albums.js';
  import { cover } from '../lib/actions.js';

  let {
    logs = {},
    saved = {},
    picks = {},
    fav = null,
    onOpenAlbum = null,
    onOpenArtist = null,
    onManageDiary = null,
    onBrowse = null
  } = $props();

  let previewSample = $state(false);
  let seedQuery = $state('');
  let seedResults = $state([]);
  let seedLoading = $state(false);
  let seedSeeds = $state([]);
  let seedTimer;

  const sampleRecords = [
    CATALOG_ALBUMS[17], // Dark Side of the Moon
    CATALOG_ALBUMS[4],  // Currents
    CATALOG_ALBUMS[6],  // Blonde
    CATALOG_ALBUMS[5]   // SOS
  ];

  let isPersonalEmpty = $derived(
    !Object.keys(logs || {}).length &&
    !Object.keys(saved || {}).length &&
    !Object.values(picks || {}).some((list) => Array.isArray(list) && list.length) &&
    !seedSeeds.length &&
    !fav?.name
  );

  // Build ordered real records from logs -> saved -> seeds -> picks (no fake edges)
  let journeyNodes = $derived.by(() => {
    const raw = [];
    const seen = new Set();
    const pushNode = (album, role, detail = '') => {
      if (!album?.title || !album?.artist) return;
      const key = String(album.id || `${album.artist}:${album.title}`).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      raw.push({
        key,
        album,
        role,
        detail,
        mediaType: album.mediaType || 'album'
      });
    };

    const sortedLogs = Object.values(logs || {})
      .filter((e) => e?.album)
      .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0) || String(b.date).localeCompare(String(a.date)));

    for (const entry of sortedLogs) {
      const parts = [];
      if (entry.rating) parts.push(`${entry.rating}★`);
      if (entry.track) parts.push(`Standout: ${entry.track}`);
      else if (entry.tags?.length) parts.push(`#${entry.tags[0]}`);
      pushNode(entry.album, entry.favorite ? 'Favorite listen' : 'Diary log', parts.join(' · ') || 'Logged');
    }

    for (const s of Object.values(saved || {})) {
      pushNode(s, 'Saved record', s.note ? s.note.slice(0, 48) : 'On your shelf');
    }

    for (const seed of seedSeeds) {
      pushNode(seed, seed.mediaType === 'song' ? 'Song seed' : 'Album seed', 'Added to Taste DNA');
    }

    for (const items of Object.values(picks || {})) {
      for (const p of Array.isArray(items) ? items : []) {
        pushNode(p, 'Artist pick', p.artist);
      }
    }

    if (!raw.length && previewSample) {
      return [
        { key: 'sample-1', album: sampleRecords[0], role: 'House Sample', detail: '1973 · Alternative', mediaType: 'album' },
        { key: 'sample-2', album: sampleRecords[1], role: 'House Sample', detail: '2015 · Alternative', mediaType: 'album' },
        { key: 'sample-3', album: sampleRecords[2], role: 'House Sample', detail: '2016 · R&B', mediaType: 'album' },
        { key: 'sample-4', album: sampleRecords[3], role: 'House Sample', detail: '2022 · R&B', mediaType: 'album' }
      ];
    }

    return raw.slice(0, 8);
  });

  // Compute transparent human-readable bridge between each consecutive node
  let journeySteps = $derived.by(() => {
    const profile = buildTasteProfile({ logs, saved, picks, fav });
    return journeyNodes.map((node, index) => {
      let bridge = '';
      if (index > 0) {
        const prev = journeyNodes[index - 1].album;
        const cur = node.album;
        if (prev.artist && cur.artist && prev.artist.toLowerCase() === cur.artist.toLowerCase()) {
          bridge = `Artist · ${cur.artist}`;
        } else if (prev.genre && cur.genre && prev.genre.toLowerCase() === cur.genre.toLowerCase()) {
          bridge = `${cur.genre} thread`;
        } else if (prev.year && cur.year && Math.abs(Number(prev.year) - Number(cur.year)) <= 4) {
          bridge = `${String(cur.year).slice(0, 3)}0s era`;
        } else {
          bridge = cur.genre || (cur.year ? `${cur.year}` : 'Connected listen');
        }
      }
      return {
        ...node,
        index,
        bridge,
        stepOffset: index % 2 === 1 ? 'down' : 'up',
        topGenre: profile?.topGenres?.[0]?.name || ''
      };
    });
  });

  function handleSeedSearch(val) {
    seedQuery = val;
    clearTimeout(seedTimer);
    const q = seedQuery.trim();
    if (q.length < 2) {
      seedResults = [];
      seedLoading = false;
      return;
    }
    seedLoading = true;
    seedTimer = setTimeout(async () => {
      try {
        const res = await searchAppleMusic(q);
        const albums = (res.albums || []).slice(0, 4).map((a) => ({ ...a, mediaType: 'album' }));
        const songs = (res.songs || []).slice(0, 3).map((s) => ({
          ...s,
          id: `song-${s.trackId}`,
          mediaType: 'song',
          albumTitle: s.album
        }));
        seedResults = [...albums, ...songs];
      } catch {
        seedResults = [];
      } finally {
        seedLoading = false;
      }
    }, 260);
  }

  function addSeed(item) {
    if (!item) return;
    previewSample = false;
    if (!seedSeeds.some((s) => String(s.id) === String(item.id))) {
      seedSeeds = [...seedSeeds, item];
    }
    seedQuery = '';
    seedResults = [];
  }
</script>

<section class="journey-shell" aria-label="Musical Journey Taste DNA">
  <header class="journey-head">
    <div>
      <span class="journey-kicker">
        {isPersonalEmpty && previewSample ? 'House Collection Sample' : 'Musical Journey'}
      </span>
      <h4>Taste progression, record by record.</h4>
      <p>
        {#if isPersonalEmpty && previewSample}
          Previewing four curated records connected by genre and era. Log or add a seed to map your own path.
        {:else}
          Follow how your logged albums, songs, and seeds bridge across genres, eras, and artists.
        {/if}
      </p>
    </div>

    <div class="seed-composer">
      <div class="seed-input-wrap">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          type="search"
          value={seedQuery}
          oninput={(e) => handleSeedSearch(e.currentTarget.value)}
          placeholder="Add album or song seed…"
          aria-label="Search for an album or song to add as a Taste DNA seed"
        />
      </div>
      {#if seedLoading}
        <div class="seed-dropdown"><span class="seed-status">Searching catalog…</span></div>
      {:else if seedResults.length}
        <div class="seed-dropdown" role="listbox" aria-label="Matching seeds">
          {#each seedResults as item (item.id)}
            <button type="button" onclick={() => addSeed(item)}>
              <img src={resolveCoverUrl(item)} alt="" width="34" height="34" />
              <span>
                <b>{item.title}</b>
                <small>{item.artist} · {item.mediaType === 'song' ? 'Song' : 'Album'}</small>
              </span>
              <em>+ Seed</em>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </header>

  {#if journeySteps.length}
    <div class="journey-track" role="list" aria-label="Connected music pathway">
      {#each journeySteps as step (step.key)}
        {#if step.index > 0}
          <div class="journey-bridge" aria-hidden="true">
            <span class="bridge-line"></span>
            <span class="bridge-label">{step.bridge}</span>
            <span class="bridge-line"></span>
          </div>
        {/if}

        <div class={`journey-node ${step.stepOffset}`} role="listitem">
          <button
            type="button"
            class="journey-card"
            onclick={() => onOpenAlbum?.(step.album)}
            data-cursor="view"
            data-cursor-label="Inspect"
          >
            <span class="node-step">{String(step.index + 1).padStart(2, '0')}</span>
            <img use:cover={step.album} alt={`${step.album.title} by ${step.album.artist}`} loading="lazy" />
            <div class="node-copy">
              <span class="node-role">{step.role}{step.mediaType === 'song' ? ' · Song' : ''}</span>
              <strong>{step.album.title}</strong>
              <small>{step.album.artist}</small>
              <span class="node-detail">{step.detail}</span>
            </div>
          </button>
        </div>
      {/each}
    </div>

    <footer class="journey-foot">
      <span>
        {isPersonalEmpty && previewSample
          ? 'Editorial sample only — log records to build your personal path.'
          : `${journeySteps.length} connected records from your local archive.`}
      </span>
      <div class="journey-foot-actions">
        {#if isPersonalEmpty && previewSample}
          <button type="button" onclick={() => (previewSample = false)}>Hide sample</button>
        {/if}
        {#if onManageDiary}
          <button type="button" onclick={onManageDiary}>Open diary →</button>
        {/if}
      </div>
    </footer>
  {:else}
    <div class="journey-empty">
      <div class="empty-copy">
        <span class="journey-kicker">Taste DNA</span>
        <h5>Your musical identity starts here.</h5>
        <p>Log an album or song, or use the seed search above to map your first connection.</p>
      </div>
      <div class="empty-actions">
        <button type="button" class="journey-btn primary" onclick={onBrowse}>
          Discover music ↗
        </button>
        <button type="button" class="journey-btn" onclick={() => (previewSample = true)}>
          Preview curated path
        </button>
      </div>
    </div>
  {/if}
</section>

<style>
  .journey-shell {
    padding: clamp(20px, 3vw, 32px);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
  }

  .journey-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: 26px;
  }

  .journey-kicker {
    display: block;
    color: var(--atmo-highlight);
    font: 500 10px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .journey-head h4 {
    margin: 8px 0 6px;
    font: 400 clamp(1.5rem, 2.2vw, 2.15rem)/1.05 var(--font-display);
    color: var(--atmo-headline);
  }

  .journey-head p {
    margin: 0;
    max-width: 48ch;
    color: var(--color-text-secondary);
    font-size: 13px;
    line-height: 1.55;
  }

  .seed-composer {
    position: relative;
    width: min(320px, 100%);
  }

  .seed-input-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 13px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: var(--color-surface-raised);
    color: var(--atmo-highlight);
  }

  .seed-input-wrap input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 12.5px;
  }

  .seed-input-wrap input::placeholder {
    color: var(--color-text-muted);
  }

  .seed-dropdown {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    z-index: 30;
    display: grid;
    gap: 3px;
    padding: 6px;
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-lift);
    max-height: 280px;
    overflow-y: auto;
  }

  .seed-status {
    padding: 10px;
    font-size: 12px;
    color: var(--color-text-muted);
  }

  .seed-dropdown button {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
  }

  .seed-dropdown button:hover {
    background: color-mix(in srgb, var(--atmo-dominant) 18%, transparent);
  }

  .seed-dropdown img {
    width: 34px;
    height: 34px;
    border-radius: 4px;
    object-fit: cover;
  }

  .seed-dropdown span {
    min-width: 0;
    display: grid;
  }

  .seed-dropdown b,
  .seed-dropdown small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .seed-dropdown b {
    font-size: 12.5px;
    font-weight: 500;
  }

  .seed-dropdown small {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  .seed-dropdown em {
    font: 500 10px var(--font-mono);
    font-style: normal;
    color: var(--atmo-highlight);
  }

  /* Horizontal connected pathway on desktop, vertical timeline on mobile */
  .journey-track {
    display: flex;
    align-items: center;
    gap: 12px;
    overflow-x: auto;
    padding: 22px 6px 24px;
    scrollbar-width: thin;
  }

  .journey-node {
    flex: 0 0 210px;
    transition: transform 280ms var(--ease-out);
  }

  .journey-node.down {
    transform: translateY(16px);
  }

  .journey-node.up {
    transform: translateY(-10px);
  }

  .journey-card {
    position: relative;
    display: grid;
    gap: 11px;
    width: 100%;
    padding: 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-background) 62%, var(--color-surface));
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition:
      transform 220ms var(--ease-out),
      border-color 220ms var(--ease-out),
      box-shadow 240ms var(--ease-out);
  }

  .journey-card:hover,
  .journey-card:focus-visible {
    transform: translateY(-4px);
    border-color: var(--atmo-highlight);
    box-shadow: var(--shadow-soft);
  }

  .node-step {
    position: absolute;
    top: 10px;
    right: 12px;
    font: 500 9.5px var(--font-mono);
    color: var(--atmo-highlight);
  }

  .journey-card img {
    width: 68px;
    height: 68px;
    border-radius: 6px;
    object-fit: cover;
    border: 1px solid var(--color-border-subtle);
  }

  .node-copy {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .node-role {
    font: 500 9px/1.2 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--atmo-highlight);
  }

  .node-copy strong {
    font: 400 17px/1.15 var(--font-display);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .node-copy small {
    font-size: 12px;
    color: var(--color-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .node-detail {
    margin-top: 4px;
    font-size: 10.5px;
    color: var(--color-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .journey-bridge {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .bridge-line {
    width: 16px;
    height: 1px;
    background: var(--atmo-border);
  }

  .bridge-label {
    padding: 4px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface-raised) 82%, transparent);
    color: var(--color-text-secondary);
    font: 500 9.5px/1.2 var(--font-mono);
    white-space: nowrap;
  }

  .journey-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 10px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
    font-size: 11.5px;
    color: var(--color-text-muted);
  }

  .journey-foot-actions {
    display: flex;
    gap: 12px;
  }

  .journey-foot-actions button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    font-size: 12px;
    cursor: pointer;
  }

  .journey-empty {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    padding: 26px 0 8px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .journey-empty h5 {
    margin: 8px 0 6px;
    font: 400 clamp(1.5rem, 2.2vw, 2.1rem)/1.05 var(--font-display);
    color: var(--atmo-headline);
  }

  .journey-empty p {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .empty-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .journey-btn {
    min-height: 40px;
    padding: 0 16px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-primary);
    font-size: 12.5px;
    cursor: pointer;
  }

  .journey-btn.primary {
    border-color: var(--atmo-highlight);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  @media (max-width: 760px) {
    .journey-track {
      flex-direction: column;
      align-items: stretch;
      overflow-x: visible;
      padding: 8px 0 16px;
      gap: 0;
    }

    .journey-node,
    .journey-node.up,
    .journey-node.down {
      flex: none;
      transform: none;
    }

    .journey-card {
      grid-template-columns: 56px minmax(0, 1fr);
      align-items: center;
    }

    .journey-card img {
      width: 56px;
      height: 56px;
    }

    .journey-bridge {
      flex-direction: column;
      gap: 0;
      padding: 4px 0;
    }

    .bridge-line {
      width: 1px;
      height: 12px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .journey-node,
    .journey-card {
      transition: none;
    }
  }
</style>
