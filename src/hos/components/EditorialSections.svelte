<script>
  import {
    ALBUMS_BY_ID,
    CATALOG_ALBUMS,
    FEATURED_ALBUMS
  } from '../data/albums.js';
  import { LISTENING_ROOMS } from '../data/editorial.js';
  import { cover, magnetic, parallax, reveal, spotlight, tilt } from '../lib/actions.js';

  let {
    archiveScope = 'device',
    logs = {},
    picks = {},
    fav = null,
    saved = {},
    activeAtmosphere,
    activeRoom = 'all',
    tasteStats = null,
    tasteProfile = null,
    onPivotRoom = null,
    onEnterPlatform,
    onOpenAlbum,
    onOpenArtist
  } = $props();

  const genres = ['All', ...new Set(CATALOG_ALBUMS.map((album) => album.genre).filter(Boolean))];
  let albumSearch = $state('');
  let genreFilter = $state('All');
  let selectedRoomId = $state('');
  $effect(() => {
    const matchingRoom = LISTENING_ROOMS.find((room) => room.id === activeRoom);
    if (matchingRoom && selectedRoomId !== matchingRoom.id) selectedRoomId = matchingRoom.id;
    else if (!selectedRoomId && LISTENING_ROOMS[0]) selectedRoomId = LISTENING_ROOMS[0].id;
  });

  let filteredAlbums = $derived.by(() => {
    const query = albumSearch.trim().toLocaleLowerCase();
    return CATALOG_ALBUMS.filter((album) => {
      const matchesGenre = genreFilter === 'All' || album.genre === genreFilter;
      const matchesQuery = !query || `${album.title} ${album.artist} ${album.genre} ${album.year}`
        .toLocaleLowerCase()
        .includes(query);
      return matchesGenre && matchesQuery;
    }).slice(0, 5);
  });

  let archiveAlbums = $derived.by(() => {
    const records = new Map();
    const add = (raw) => {
      if (!raw?.title || !raw?.artist) return;
      const catalogued = CATALOG_ALBUMS.find((album) => String(album.id) === String(raw.id)) ||
        CATALOG_ALBUMS.find((album) => album.title === raw.title && album.artist === raw.artist);
      const album = catalogued ? { ...raw, ...catalogued } : raw;
      const key = String(album.id || `${album.artist}:${album.title}`);
      if (!records.has(key)) records.set(key, album);
    };

    Object.values(logs || {}).forEach((entry) => add(entry?.album || entry?.record));
    Object.values(saved || {}).forEach(add);
    Object.values(picks || {}).forEach((items) => {
      for (const item of Array.isArray(items) ? items : [items]) {
        const album = CATALOG_ALBUMS.find((record) => String(record.id) === String(item?.id)) ||
          CATALOG_ALBUMS.find((record) => record.title === item?.title && record.artist === item?.artist);
        add(album || item);
      }
    });
    return [...records.values()].slice(0, 4);
  });

  let hasPersonalSignals = $derived(Boolean(
    archiveAlbums.length || fav?.name || Object.keys(saved || {}).length || Object.keys(logs || {}).length
  ));
  let portraitAlbums = $derived(archiveAlbums.length ? archiveAlbums : FEATURED_ALBUMS.slice(0, 4));
  let diaryCount = $derived(tasteStats?.count ?? Object.keys(logs || {}).length);
  let savedCount = $derived(tasteStats?.savedCount ?? Object.keys(saved || {}).length);
  let pickCount = $derived(tasteStats?.pickCount ?? Object.values(picks || {}).reduce(
    (total, items) => total + (Array.isArray(items) ? items.length : Number(Boolean(items))),
    0
  ));
  let topArtists = $derived(
    tasteStats?.topArtists?.length ? tasteStats.topArtists : (tasteProfile?.topArtists || []).slice(0, 3)
  );
  let topGenres = $derived(
    tasteStats?.genres?.length ? tasteStats.genres : (tasteProfile?.topGenres || []).slice(0, 3)
  );
  let selectedRoom = $derived(
    LISTENING_ROOMS.find((room) => room.id === selectedRoomId) || LISTENING_ROOMS[0]
  );
  let selectedRoomAlbum = $derived(
    ALBUMS_BY_ID[selectedRoom?.albumIds?.[0]] || FEATURED_ALBUMS[0]
  );
  let discoverLead = $derived(filteredAlbums[0] || null);
  let discoverSupport = $derived(filteredAlbums.slice(1, 5));

  function surpriseRecord() {
    const pool = filteredAlbums.length ? filteredAlbums : CATALOG_ALBUMS;
    if (pool.length) onOpenAlbum?.(pool[Math.floor(Math.random() * pool.length)]);
  }

  function chooseRoom(room) {
    selectedRoomId = room.id;
    onPivotRoom?.(room.id);
  }

  function browseRoom() {
    onPivotRoom?.(selectedRoomId);
    onEnterPlatform?.('discover');
  }
</script>

<div class="editorial-flow">
  <section class="editorial-section records-section" id="find-records" aria-labelledby="find-records-title">
    <div class="ed-shell">
      <header class="records-heading hos-reveal" use:reveal>
        <div>
          <span class="section-index">The collection</span>
          <h2 id="find-records-title">Find the records.</h2>
        </div>
        <button type="button" class="quiet-action" onclick={surpriseRecord}>
          Surprise me <span aria-hidden="true">↗</span>
        </button>
      </header>

      <div class="record-tools hos-reveal" use:reveal style="--stagger:1">
        <label class="record-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          <input bind:value={albumSearch} type="search" aria-label="Search albums, artists or genres" placeholder="Album, artist or genre" />
          {#if albumSearch}
            <button type="button" class="clear-search" aria-label="Clear search" onclick={() => (albumSearch = '')}>×</button>
          {/if}
        </label>
        <div class="genre-filter" role="group" aria-label="Filter records by genre">
          {#each genres as genre (genre)}
            <button type="button" class:active={genreFilter === genre} aria-pressed={genreFilter === genre} onclick={() => (genreFilter = genre)}>{genre}</button>
          {/each}
        </div>
      </div>

      {#if discoverLead}
        <div class="record-gallery hos-reveal" use:reveal aria-live="polite">
          <button
            type="button"
            class="record-feature artwork-target"
            use:tilt
            use:spotlight
            onclick={() => onOpenAlbum?.(discoverLead)}
            aria-label={`Open ${discoverLead.title} by ${discoverLead.artist}`}
            data-cursor="view"
            data-cursor-label="Open record"
          >
            <img class="record-image" use:cover={discoverLead} alt={`${discoverLead.title} by ${discoverLead.artist}`} fetchpriority="high" />
            <span class="record-feature-shade" aria-hidden="true"></span>
            <span class="record-feature-index">HOUSE SELECTION <i>01</i></span>
            <span class="record-feature-copy">
              <span>{discoverLead.genre} · {discoverLead.year}</span>
              <strong>{discoverLead.title}</strong>
              <small>{discoverLead.artist}</small>
              <i class="feature-open" aria-hidden="true">↗</i>
            </span>
          </button>

          <div class="record-support-grid" class:count-one={discoverSupport.length === 1} class:count-two={discoverSupport.length === 2} class:count-none={discoverSupport.length === 0}>
            {#each discoverSupport as album, index (album.id)}
              <button
                type="button"
                class="record-tile artwork-target"
                use:tilt
                use:spotlight
                onclick={() => onOpenAlbum?.(album)}
                aria-label={`Open ${album.title} by ${album.artist}`}
                data-cursor="view"
                data-cursor-label="Open record"
              >
                <img class="record-image" use:cover={album} alt={`${album.title} by ${album.artist}`} loading="lazy" decoding="async" />
                <span class="tile-shade" aria-hidden="true"></span>
                <span class="tile-index">{String(index + 2).padStart(2, '0')}</span>
                <span class="tile-copy"><strong>{album.title}</strong><small>{album.artist}</small></span>
                <span class="tile-arrow" aria-hidden="true">↗</span>
              </button>
            {/each}
            {#if discoverSupport.length < 4}
              <button type="button" class="catalog-invite" onclick={() => onEnterPlatform?.('discover')}>
                <span class="invite-mark" aria-hidden="true">00</span>
                <span>Open the full collection</span>
                <i aria-hidden="true">↗</i>
              </button>
            {/if}
          </div>
        </div>
      {:else}
        <div class="no-records" role="status">
          <div class="no-records-disc" aria-hidden="true"></div>
          <div><strong>No records match that search.</strong><span>Try another title, artist or genre.</span></div>
          <button type="button" class="quiet-action" onclick={() => { albumSearch = ''; genreFilter = 'All'; }}>Clear filters</button>
        </div>
      {/if}

      <footer class="records-foot">
        <span>{CATALOG_ALBUMS.length} records in the collection</span>
        <button type="button" onclick={() => onEnterPlatform?.('discover')}>Browse all records <span aria-hidden="true">↗</span></button>
      </footer>
    </div>
  </section>

  <section class="editorial-section taste-rooms-section" aria-labelledby="taste-story-title">
    <div class="ed-shell">
      <header class="story-heading hos-reveal" use:reveal>
        <div>
          <span class="section-index">Your listening</span>
          <h2 id="taste-story-title">Your taste tells a story.</h2>
        </div>
        <p>Every artist, album, and discovery leaves a trace. Together, they reveal a musical identity that is uniquely yours.</p>
      </header>

      <div class="taste-weather-layout">
        <article class="taste-portrait hos-reveal" use:reveal style="--stagger:1">
          <div class="portrait-head">
            <span>{hasPersonalSignals ? 'From your archive' : 'House selection'}</span>
            <span>{hasPersonalSignals ? archiveScope === 'account' ? 'Private · synced to your account' : 'Private · on this device' : 'Cover examples'}</span>
          </div>

          <div class="portrait-records" aria-label={hasPersonalSignals ? 'Albums from your listening archive' : 'Example records from the collection'}>
            {#each portraitAlbums as album, index (album.id)}
              <button
                type="button"
                class={`portrait-sleeve portrait-sleeve-${index + 1}`}
                onclick={() => onOpenAlbum?.(album)}
                aria-label={`Open ${album.title} by ${album.artist}`}
                data-cursor="view"
                data-cursor-label="Open record"
              >
                <img use:cover={album} alt={`${album.title} cover`} loading="lazy" decoding="async" />
                <span>{album.title}</span>
              </button>
            {/each}
          </div>

          <div class="portrait-content">
            <div class="portrait-stat-row" aria-label="Your listening activity">
              <div><strong>{diaryCount}</strong><span>Logged</span></div>
              <div><strong>{savedCount}</strong><span>Saved</span></div>
              <div><strong>{pickCount}</strong><span>Artist picks</span></div>
            </div>

            {#if topGenres.length || topArtists.length || fav?.name}
              <div class="portrait-signals">
                <span class="portrait-label">In your rotation</span>
                <div class="signal-chips">
                  {#each topGenres.slice(0, 2) as genre (genre.name || genre)}
                    <span>{genre.name || genre}</span>
                  {/each}
                  {#each topArtists.slice(0, 2) as artist (artist.name)}
                    <button type="button" onclick={() => onOpenArtist?.(artist.name)}>{artist.name} <i aria-hidden="true">↗</i></button>
                  {/each}
                  {#if fav?.name && !topArtists.some((artist) => artist.name === fav.name)}
                    <button type="button" onclick={() => onOpenArtist?.(fav.name)}>{fav.name} <i aria-hidden="true">↗</i></button>
                  {/if}
                </div>
              </div>
            {:else}
              <p class="portrait-empty">Log a record, save an album or pick an artist. Those choices build your Taste DNA.</p>
            {/if}

            <button type="button" class="portrait-link" onclick={() => onEnterPlatform?.('dna')}>
              Explore Taste DNA <span aria-hidden="true">↗</span>
            </button>
          </div>
        </article>

        <article class="weather-room hos-reveal" use:reveal style="--stagger:2">
          <div class="weather-head">
            <div>
              <span class="section-index">Choose a listening room</span>
              <h3>Pick a room by its weather.</h3>
            </div>
          </div>

          <div class="room-feature" style={`--room-accent:${selectedRoom.accent}`}>
            <img use:cover={selectedRoomAlbum} alt={`${selectedRoomAlbum.title} cover`} loading="lazy" decoding="async" />
            <span class="room-feature-shade" aria-hidden="true"></span>
            <div class="room-feature-copy">
              <span>{selectedRoomAlbum.artist} · {selectedRoomAlbum.year}</span>
              <h4>{selectedRoom.title}</h4>
              <p>{selectedRoom.line}</p>
              <button type="button" onclick={() => onOpenAlbum?.(selectedRoomAlbum)}>
                Open the featured record <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>

          <div class="room-switcher" role="group" aria-label="Choose a listening room">
            {#each LISTENING_ROOMS as room, index (room.id)}
              <button
                type="button"
                class:active={selectedRoomId === room.id}
                aria-pressed={selectedRoomId === room.id}
                style={`--room-accent:${room.accent}`}
                onclick={() => chooseRoom(room)}
              >
                <span class="room-option-index">0{index + 1}</span>
                <span class="room-option-copy"><strong>{room.title}</strong><small>{room.line}</small></span>
                <span class="room-option-arrow" aria-hidden="true">↗</span>
              </button>
            {/each}
          </div>

          <button type="button" class="room-browse" onclick={browseRoom} use:magnetic={{ strength: 0.08, max: 4 }}>
            Browse this room <span aria-hidden="true">→</span>
          </button>
        </article>
      </div>
    </div>
  </section>

  <section class="editorial-section house-spread" aria-labelledby="house-spread-title">
    <div class="ed-shell">
      <header class="spread-heading hos-reveal" use:reveal>
        <span class="section-index">Inside the house</span>
        <h2 id="house-spread-title">A shelf for the records. <em>A desk for the notes.</em></h2>
      </header>
      <div class="spread-grid">
        <button type="button" class="spread-panel spread-shelf hos-reveal" use:reveal onclick={() => onEnterPlatform?.('discover')} data-cursor="view" data-cursor-label="Discover">
          <span class="spread-photo"><img src="/images/house-record-shelf.jpg" alt="A turntable on a walnut sideboard beside shelves of records" width="1344" height="756" loading="lazy" decoding="async" /></span>
          <span class="spread-caption">
            <small>01 · The shelf</small>
            <strong>Search the catalogue and keep what stays with you.</strong>
            <i>Open Discover <span aria-hidden="true">→</span></i>
          </span>
        </button>
        <button type="button" class="spread-panel spread-desk hos-reveal" use:reveal style="--stagger:1" onclick={() => onEnterPlatform?.('diary')} data-cursor="view" data-cursor-label="Diary">
          <span class="spread-photo"><img src="/images/house-notes-desk.jpg" alt="A desk with records, a notebook of song notes, headphones and coffee" width="1344" height="756" loading="lazy" decoding="async" /></span>
          <span class="spread-caption">
            <small>02 · The desk</small>
            <strong>Rate it, date it, and write a line while it is still playing.</strong>
            <i>Open your diary <span aria-hidden="true">→</span></i>
          </span>
        </button>
      </div>
    </div>
  </section>

  <section class="ed-closing" aria-labelledby="ed-closing-heading">
    <img class="closing-photo" src="/images/atmo-turntable.webp" alt="" loading="lazy" decoding="async" use:parallax={{ parent: true }} />
    <span class="closing-shade" aria-hidden="true"></span>
    <div class="closing-vinyl" aria-hidden="true">
      <span class="closing-grooves"></span>
      <img use:cover={activeAtmosphere || FEATURED_ALBUMS[0]} alt="" loading="lazy" />
    </div>
    <div class="ed-shell closing-inner hos-reveal" use:reveal>
      <span class="section-index">House of Sounds</span>
      <h2 id="ed-closing-heading">Make a room for more music.</h2>
      <button type="button" class="closing-cta" onclick={() => onEnterPlatform?.('discover')} use:magnetic>
        <span>Enter House of Sounds</span><span aria-hidden="true">↗</span>
      </button>
    </div>
  </section>
</div>

<style>
  .editorial-flow {
    position: relative;
    z-index: 4;
    overflow: clip;
    background: linear-gradient(180deg, color-mix(in srgb, var(--color-background) 86%, transparent), var(--color-background) 160px);
  }

  .ed-shell {
    width: min(var(--container-wide), 100%);
    margin-inline: auto;
    padding-inline: var(--gutter);
  }

  .editorial-section {
    padding-block: clamp(56px, 6.4vw, 88px);
    scroll-margin-top: 42px;
  }

  .records-section {
    padding-top: clamp(38px, 4.6vw, 62px);
  }

  .records-heading,
  .story-heading {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 24px;
    margin-bottom: clamp(20px, 2.4vw, 30px);
  }

  .section-index {
    display: inline-block;
    color: var(--atmo-highlight);
    font: 500 10px/1.4 var(--font-mono);
    letter-spacing: .1em;
    text-transform: uppercase;
  }

  .records-heading h2,
  .story-heading h2,
  .closing-inner h2 {
    margin: 10px 0 0;
    color: var(--atmo-headline);
    font: 400 clamp(2.8rem, 5.1vw, 5.7rem)/.94 var(--font-display);
    letter-spacing: -.045em;
    text-wrap: balance;
  }

  .story-heading p {
    max-width: 32ch;
    margin: 0 0 4px;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    line-height: 1.65;
  }

  .quiet-action,
  .records-foot button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 44px;
    padding: 0 16px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    transition: color 180ms var(--ease-out), border-color 180ms var(--ease-out), background 180ms var(--ease-out), transform 180ms var(--ease-out);
  }

  .quiet-action:hover,
  .records-foot button:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 25%, var(--color-surface));
    transform: translateY(-2px);
  }

  .quiet-action:active,
  .records-foot button:active,
  .room-switcher button:active,
  .portrait-link:active,
  .room-browse:active,
  .closing-cta:active { scale: .98; }

  .record-tools {
    display: grid;
    grid-template-columns: minmax(240px, .78fr) minmax(0, 1.22fr);
    align-items: center;
    gap: 16px 24px;
    margin-bottom: 24px;
  }

  .record-search {
    min-height: 50px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 15px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 70%, transparent);
    color: var(--atmo-highlight);
    transition: border-color 180ms var(--ease-out), box-shadow 180ms var(--ease-out);
  }

  .record-search:focus-within {
    border-color: var(--atmo-highlight);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 14%, transparent);
  }

  .record-search svg { width: 17px; height: 17px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; }
  .record-search input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--color-text-primary); font: inherit; font-size: 13px; }
  .record-search input::placeholder { color: var(--color-text-muted); }

  .clear-search {
    width: 28px;
    height: 28px;
    flex: none;
    border: 0;
    border-radius: 50%;
    background: var(--color-surface-raised);
    color: var(--color-text-secondary);
    font-size: 19px;
    line-height: 1;
    cursor: pointer;
  }

  .genre-filter { display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 2px; scrollbar-width: none; }
  .genre-filter::-webkit-scrollbar { display: none; }

  .genre-filter button {
    min-height: 38px;
    flex: none;
    padding: 0 13px;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
    font-size: 11px;
    cursor: pointer;
    transition: color 170ms var(--ease-out), background 170ms var(--ease-out), border-color 170ms var(--ease-out);
  }

  .genre-filter button:hover { color: var(--color-text-primary); }
  .genre-filter button.active { border-color: var(--atmo-border); background: color-mix(in srgb, var(--atmo-dominant) 26%, var(--color-surface)); color: var(--color-text-primary); }

  .record-gallery {
    display: grid;
    grid-template-columns: minmax(280px, .92fr) minmax(0, 1.48fr);
    gap: clamp(12px, 1.6vw, 22px);
    min-height: clamp(330px, 32vw, 460px);
  }

  .artwork-target { position: relative; isolation: isolate; overflow: hidden; padding: 0; border: 1px solid var(--color-border-subtle); background: var(--color-surface); color: var(--color-text-primary); text-align: left; cursor: pointer; }
  .record-feature { min-height: 100%; border-radius: 8px; transform: perspective(1100px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); transition: transform 520ms var(--ease-out), border-color 260ms var(--ease-out), box-shadow 520ms var(--ease-out); }
  .record-feature:hover,.record-feature:focus-visible { border-color: var(--atmo-border); box-shadow: var(--shadow-lift); }
  .record-image { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 720ms var(--ease-out), filter 500ms var(--ease-out); }
  .record-feature:hover .record-image,.record-feature:focus-visible .record-image,.record-tile:hover .record-image,.record-tile:focus-visible .record-image { transform: scale(1.045); filter: saturate(1.07); }

  .record-feature-shade,.tile-shade { position: absolute; inset: 0; z-index: 1; background: linear-gradient(180deg, rgba(4,10,16,.12), transparent 38%, rgba(4,10,16,.86)); }
  .record-feature::after,.record-tile::after { content: ''; position: absolute; z-index: 2; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(360px circle at var(--spot-x,50%) var(--spot-y,50%), rgba(220,240,255,.16), transparent 72%); transition: opacity 260ms var(--ease-out); }
  .record-feature:hover::after,.record-tile:hover::after,.record-feature:focus-visible::after,.record-tile:focus-visible::after { opacity: 1; }
  .record-feature-index,.tile-index { position: absolute; z-index: 2; top: 17px; left: 18px; color: rgba(255,255,255,.76); font: 9px var(--font-mono); letter-spacing: .12em; }
  .record-feature-index i { margin-left: 10px; color: white; font-style: normal; }
  .record-feature-copy { position: absolute; z-index: 3; inset: auto 22px 23px; display: grid; justify-items: start; gap: 5px; }
  .record-feature-copy > span { color: rgba(255,255,255,.72); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .record-feature-copy strong { max-width: 18ch; font: 400 clamp(1.7rem, 3vw, 3.2rem)/1 var(--font-display); letter-spacing: -.025em; }
  .record-feature-copy small { color: rgba(255,255,255,.8); font-size: 12px; }
  .feature-open { position: absolute; right: 0; bottom: 0; display: grid; place-items: center; width: 42px; height: 42px; border: 1px solid rgba(255,255,255,.46); border-radius: 50%; font-size: 16px; font-style: normal; transition: background 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .record-feature:hover .feature-open { background: var(--atmo-dominant); transform: rotate(45deg); }

  .record-support-grid { min-width: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: clamp(12px, 1.6vw, 22px); }
  .record-support-grid.count-none { grid-template-columns: 1fr; grid-template-rows: 1fr; }
  .record-support-grid.count-one { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: 1fr; }
  .record-support-grid.count-two { grid-template-columns: repeat(3,minmax(0,1fr)); grid-template-rows: 1fr; }
  .record-tile { min-height: 0; border-radius: 8px; transform: perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); transition: transform 500ms var(--ease-out), border-color 260ms var(--ease-out), box-shadow 500ms var(--ease-out); }
  .record-tile:hover,.record-tile:focus-visible { border-color: var(--atmo-border); box-shadow: 0 16px 38px rgba(0,0,0,.32); }
  .tile-shade { background: linear-gradient(180deg, rgba(4,10,16,.08), transparent 34%, rgba(4,10,16,.88)); }
  .tile-index { top: 12px; left: 13px; font-size: 8px; }
  .tile-copy { position: absolute; z-index: 3; inset: auto 14px 14px; display: grid; gap: 3px; }
  .tile-copy strong { overflow: hidden; font: 400 clamp(1rem, 1.4vw, 1.45rem)/1.05 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .tile-copy small { overflow: hidden; color: rgba(255,255,255,.75); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
  .tile-arrow { position: absolute; z-index: 3; top: 10px; right: 12px; color: white; font-size: 16px; opacity: 0; transform: translate(-3px, 3px); transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .record-tile:hover .tile-arrow,.record-tile:focus-visible .tile-arrow { opacity: 1; transform: none; }
  .catalog-invite { min-height: 100%; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; padding: clamp(16px, 2.2vw, 28px); border: 1px solid var(--color-border-subtle); border-radius: 8px; background: linear-gradient(140deg, color-mix(in srgb, var(--atmo-dominant) 32%, var(--color-surface)), var(--color-surface)); color: var(--color-text-primary); font: 400 clamp(1.1rem, 1.5vw, 1.55rem)/1.15 var(--font-display); text-align: left; cursor: pointer; transition: border-color 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .catalog-invite:hover { border-color: var(--atmo-highlight); transform: translateY(-3px); }
  .invite-mark { color: var(--atmo-highlight); font-size: 25px; }
  .catalog-invite i { align-self: flex-end; color: var(--atmo-highlight); font: normal 16px var(--font-sans); }

  .no-records { min-height: 270px; display: flex; align-items: center; gap: 24px; padding: 28px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--color-surface) 52%, transparent); }
  .no-records > div:nth-child(2) { display: grid; gap: 5px; }
  .no-records strong { color: var(--color-text-primary); font: 400 1.65rem var(--font-display); }
  .no-records span { color: var(--color-text-secondary); font-size: 12px; }
  .no-records-disc { width: 76px; height: 76px; flex: none; border: 1px solid var(--atmo-border); border-radius: 50%; background: repeating-radial-gradient(circle, transparent 0 5px, color-mix(in srgb, var(--atmo-highlight) 22%, transparent) 6px 7px); box-shadow: 0 0 35px var(--atmo-glow); }
  .no-records .quiet-action { margin-left: auto; }

  .records-foot { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--color-border-subtle); color: var(--color-text-muted); font: 10px var(--font-mono); }
  .records-foot button { min-height: 38px; border: 0; background: transparent; color: var(--atmo-highlight); }

  .taste-rooms-section { padding-top: clamp(82px, 10vw, 142px); padding-bottom: clamp(82px, 10vw, 142px); background: radial-gradient(ellipse 60% 60% at 100% 50%, color-mix(in srgb, var(--atmo-glow) 52%, transparent), transparent 100%); }
  .story-heading { margin-bottom: clamp(30px, 4vw, 52px); }
  .taste-weather-layout { display: grid; grid-template-columns: minmax(0, .94fr) minmax(0, 1.06fr); gap: clamp(16px, 2.5vw, 34px); align-items: stretch; }

  .taste-portrait { min-width: 0; display: flex; flex-direction: column; padding: clamp(18px, 2.4vw, 30px); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: linear-gradient(150deg, color-mix(in srgb, var(--color-surface-raised) 72%, transparent), color-mix(in srgb, var(--color-background) 86%, transparent)); }
  .portrait-head { display: flex; justify-content: space-between; gap: 12px; color: var(--color-text-muted); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .portrait-head span:last-child { text-align: right; }
  .portrait-records { position: relative; display: flex; align-items: center; justify-content: center; min-height: clamp(180px, 20vw, 260px); margin: 10px 0 4px; perspective: 900px; }
  .portrait-sleeve { position: relative; width: clamp(76px, 9.2vw, 132px); aspect-ratio: .91; flex: none; overflow: hidden; padding: 0; border: 1px solid rgba(255,255,255,.22); border-radius: 3px; background: var(--color-surface); box-shadow: 0 16px 36px rgba(0,0,0,.42); cursor: pointer; transform: rotate(var(--sleeve-angle,0deg)) translateY(var(--sleeve-y,0)); transition: transform 450ms var(--ease-out), box-shadow 450ms var(--ease-out); }
  .portrait-sleeve + .portrait-sleeve { margin-left: -7%; }
  .portrait-sleeve-1 { --sleeve-angle:-8deg; --sleeve-y:8px; z-index: 1; }
  .portrait-sleeve-2 { --sleeve-angle:-3deg; --sleeve-y:-8px; z-index: 2; }
  .portrait-sleeve-3 { --sleeve-angle:4deg; --sleeve-y:-4px; z-index: 3; }
  .portrait-sleeve-4 { --sleeve-angle:9deg; --sleeve-y:8px; z-index: 2; }
  .portrait-sleeve:hover,.portrait-sleeve:focus-visible { z-index: 5; transform: translateY(-10px) rotate(0) scale(1.06); box-shadow: 0 24px 42px rgba(0,0,0,.52); }
  .portrait-sleeve img { width: 100%; height: 100%; object-fit: cover; }
  .portrait-sleeve span { position: absolute; inset: auto 0 0; overflow: hidden; padding: 16px 6px 5px; background: linear-gradient(transparent, rgba(0,0,0,.82)); color: white; font-size: 8px; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .portrait-content { margin-top: auto; border-top: 1px solid var(--color-border-subtle); }
  .portrait-stat-row { display: grid; grid-template-columns: repeat(3,1fr); padding-block: 17px; }
  .portrait-stat-row div { display: grid; gap: 3px; padding-left: 14px; border-left: 1px solid var(--color-border-subtle); }
  .portrait-stat-row div:first-child { padding-left: 0; border: 0; }
  .portrait-stat-row strong { color: var(--color-text-primary); font: 400 clamp(1.55rem,2vw,2.1rem)/1 var(--font-display); }
  .portrait-stat-row span { color: var(--color-text-muted); font: 9px var(--font-mono); }
  .portrait-signals { padding: 13px 0 15px; border-top: 1px solid var(--color-border-subtle); }
  .portrait-label { color: var(--color-text-muted); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .signal-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
  .signal-chips > span,.signal-chips button { display: inline-flex; align-items: center; gap: 6px; min-height: 31px; padding: 0 10px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--color-surface) 66%, transparent); color: var(--color-text-secondary); font-size: 10px; }
  .signal-chips button { cursor: pointer; transition: color 160ms var(--ease-out), border-color 160ms var(--ease-out), background 160ms var(--ease-out); }
  .signal-chips button:hover { border-color: var(--atmo-highlight); background: color-mix(in srgb, var(--atmo-dominant) 24%, var(--color-surface)); color: var(--color-text-primary); }
  .signal-chips button i { color: var(--atmo-highlight); font-style: normal; }
  .portrait-empty { max-width: 40ch; padding: 13px 0 15px; border-top: 1px solid var(--color-border-subtle); color: var(--color-text-secondary); font-size: 11px; line-height: 1.55; }
  .portrait-link { display: inline-flex; align-items: center; justify-content: space-between; width: 100%; min-height: 44px; padding: 0; border: 0; border-top: 1px solid var(--color-border-subtle); background: transparent; color: var(--atmo-highlight); font-size: 12px; text-align: left; cursor: pointer; transition: color 160ms var(--ease-out), padding 180ms var(--ease-out); }
  .portrait-link:hover { padding-inline: 5px; color: var(--color-text-primary); }

  .weather-room { min-width: 0; padding: clamp(18px, 2.4vw, 30px); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--color-surface) 66%, transparent); }
  .weather-head { margin-bottom: 18px; }
  .weather-head h3 { margin: 8px 0 0; color: var(--color-text-primary); font: 400 clamp(1.7rem, 2.4vw, 2.45rem)/1 var(--font-display); letter-spacing: -.025em; }
  .room-feature { position: relative; min-height: clamp(200px, 22vw, 270px); display: flex; align-items: end; overflow: hidden; border: 1px solid color-mix(in srgb, var(--room-accent) 45%, transparent); border-radius: 10px; background: var(--color-surface-raised); isolation: isolate; }
  .room-feature > img { position: absolute; z-index: -2; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 800ms var(--ease-out), filter 500ms var(--ease-out); }
  .room-feature:hover > img { transform: scale(1.04); filter: saturate(1.08); }
  .room-feature-shade { position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(5,9,13,.72), rgba(5,9,13,.1) 100%), linear-gradient(0deg, rgba(5,9,13,.82), transparent 76%); }
  .room-feature-copy { position: relative; width: 100%; padding: clamp(18px, 2.2vw, 26px); }
  .room-feature-copy > span { color: rgba(255,255,255,.72); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .room-feature-copy h4 { margin: 7px 0; color: white; font: 400 clamp(1.75rem,3.3vw,3rem)/.98 var(--font-display); }
  .room-feature-copy p { max-width: 40ch; margin: 0; color: rgba(255,255,255,.83); font-size: 11px; line-height: 1.5; }
  .room-feature-copy button { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; margin-top: 13px; padding: 0 12px; border: 1px solid rgba(255,255,255,.42); border-radius: var(--radius-pill); background: rgba(7,12,18,.32); color: white; font-size: 10px; cursor: pointer; transition: background 170ms var(--ease-out), border-color 170ms var(--ease-out); }
  .room-feature-copy button:hover { border-color: white; background: rgba(7,12,18,.68); }
  .room-switcher { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; margin-top: 11px; }
  .room-switcher button { min-width: 0; min-height: 62px; display: grid; grid-template-columns: 24px minmax(0,1fr) 16px; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--color-border-subtle); border-radius: 7px; background: transparent; color: var(--color-text-secondary); text-align: left; cursor: pointer; transition: background 180ms var(--ease-out), border-color 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .room-switcher button:hover { border-color: color-mix(in srgb, var(--room-accent) 65%, var(--color-border)); background: color-mix(in srgb, var(--room-accent) 10%, var(--color-surface)); }
  .room-switcher button.active { border-color: color-mix(in srgb, var(--room-accent) 78%, var(--color-border)); background: color-mix(in srgb, var(--room-accent) 15%, var(--color-surface)); color: var(--color-text-primary); }
  .room-option-index { color: var(--room-accent); font: 9px var(--font-mono); }
  .room-option-copy { min-width: 0; display: grid; gap: 3px; }
  .room-option-copy strong { overflow: hidden; font-size: 10px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
  .room-option-copy small { overflow: hidden; color: var(--color-text-muted); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
  .room-option-arrow { color: var(--room-accent); opacity: 0; transform: translate(-2px,2px); transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .room-switcher button.active .room-option-arrow,.room-switcher button:hover .room-option-arrow { opacity: 1; transform: none; }
  .room-browse { width: 100%; min-height: 45px; display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 12px; padding: 0 14px; border: 1px solid var(--atmo-border); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--atmo-dominant) 30%, var(--color-surface)); color: var(--color-text-primary); font-size: 11px; cursor: pointer; transition: background 180ms var(--ease-out), border-color 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .room-browse:hover { border-color: var(--atmo-highlight); background: var(--atmo-dominant); transform: translateY(-2px); }

  .ed-closing { position: relative; min-height: clamp(290px, 34vw, 440px); display: grid; place-items: center; isolation: isolate; overflow: hidden; padding-block: clamp(54px, 7vw, 94px); border-top: 1px solid var(--color-border-subtle); text-align: center; }
  .closing-photo { position: absolute; z-index: -3; inset: -8% 0; width: 100%; height: 116%; object-fit: cover; opacity: .48; filter: saturate(.78); }
  .closing-shade { position: absolute; z-index: -2; inset: 0; background: linear-gradient(180deg, var(--color-background), rgba(6,12,18,.38) 45%, var(--color-background)), linear-gradient(90deg, rgba(5,10,16,.64), transparent 50%, rgba(5,10,16,.64)); }
  .closing-inner { position: relative; display: grid; justify-items: center; }
  .closing-inner h2 { max-width: 13ch; margin: 14px auto 28px; font-size: clamp(3rem, 6vw, 6.8rem); }
  .closing-cta { min-height: 52px; display: inline-flex; align-items: center; justify-content: center; gap: 20px; padding: 0 22px; border: 1px solid color-mix(in srgb, var(--atmo-highlight) 70%, white); border-radius: var(--radius-pill); background: var(--atmo-dominant); color: var(--atmo-on-accent); font-size: 13px; cursor: pointer; box-shadow: 0 12px 40px color-mix(in srgb, var(--atmo-glow) 82%, transparent); transition: background 180ms var(--ease-out), box-shadow 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .closing-cta:hover { background: color-mix(in srgb, var(--atmo-dominant) 80%, var(--atmo-highlight)); box-shadow: 0 18px 50px color-mix(in srgb, var(--atmo-glow) 95%, transparent); transform: translateY(-2px); }
  .closing-vinyl { position: absolute; z-index: -1; right: max(-60px, 4vw); top: 50%; width: clamp(190px, 26vw, 340px); aspect-ratio: 1; overflow: hidden; border: 1px solid rgba(255,255,255,.14); border-radius: 50%; background: repeating-radial-gradient(circle, #111a22 0 3px, #1c2933 4px 5px); opacity: .42; transform: translateY(-50%); }
  .closing-vinyl::before { content: ''; position: absolute; z-index: 2; inset: 42%; border: 1px solid rgba(255,255,255,.18); border-radius: 50%; background: var(--atmo-dominant); }
  .closing-vinyl img { position: absolute; inset: 32%; width: 36%; height: 36%; border-radius: 50%; object-fit: cover; animation: vinyl-turn 28s linear infinite; }
  .closing-grooves { position: absolute; z-index: 1; inset: 32%; border: 1px solid rgba(255,255,255,.2); border-radius: 50%; pointer-events: none; }
  @keyframes vinyl-turn { to { rotate: 1turn; } }

  @media (max-width: 980px) {
    .record-gallery { grid-template-columns: minmax(240px,.82fr) minmax(0,1.18fr); min-height: 390px; }
    .taste-weather-layout { grid-template-columns: 1fr; }
    .taste-portrait,.weather-room { max-width: 760px; width: 100%; margin-inline: auto; }
    .portrait-records { min-height: 260px; }
    .portrait-sleeve { width: clamp(100px,15vw,150px); }
  }

  @media (max-width: 700px) {
    .editorial-section { padding-block: 54px; }
    .records-section { padding-top: 46px; }
    .records-heading,.story-heading { align-items: flex-start; flex-direction: column; gap: 14px; }
    .records-heading h2,.story-heading h2 { font-size: clamp(2.8rem,13vw,4.5rem); }
    .story-heading p { max-width: 42ch; }
    .record-tools { grid-template-columns: 1fr; gap: 11px; }
    .record-search { min-height: 48px; }
    .record-gallery { grid-template-columns: 1fr; min-height: 0; }
    .record-feature { min-height: clamp(300px, 84vw, 460px); }
    .record-support-grid { grid-template-rows: repeat(2,minmax(160px,1fr)); gap: 10px; }
    .record-tile { min-height: 170px; }
    .catalog-invite { min-height: 170px; }
    .records-foot { font-size: 9px; }
    .no-records { align-items: flex-start; flex-wrap: wrap; gap: 14px; }
    .no-records-disc { width: 54px; }
    .no-records .quiet-action { margin-left: 68px; }
    .taste-rooms-section { padding-block: 58px; }
    .taste-portrait,.weather-room { padding: 16px; }
    .portrait-records { min-height: 220px; }
    .portrait-sleeve { width: clamp(74px,19vw,118px); }
    .room-feature { min-height: 240px; }
    .room-switcher { grid-template-columns: 1fr; }
    .room-switcher button { min-height: 54px; }
    .room-option-copy small { font-size: 9px; }
    .ed-closing { min-height: 330px; }
    .closing-inner h2 { font-size: clamp(2.8rem, 13vw, 4.6rem); }
    .closing-vinyl { right: -120px; top: 28%; width: 240px; opacity: .24; }
  }

  @media (prefers-reduced-motion: reduce) {
    .closing-vinyl img { animation: none; }
    .artwork-target,.portrait-sleeve,.room-feature > img { transition: none; }
  }
  /* ---- Inside the house: two-photo spread ---- */
  .house-spread { border-top: 1px solid var(--color-border-subtle); }
  .spread-heading { margin-bottom: clamp(24px, 3vw, 40px); }
  .spread-heading h2 { max-width: 18ch; margin: 12px 0 0; color: var(--color-text-primary); font: 400 clamp(2.3rem, 4.6vw, 4.6rem)/.98 var(--font-display); letter-spacing: -.03em; text-wrap: balance; }
  .spread-heading h2 em { color: var(--atmo-highlight); }
  .spread-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: clamp(16px, 2.4vw, 32px); align-items: start; }
  .spread-panel { display: grid; gap: 16px; min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .spread-desk { margin-top: clamp(0px, 6vw, 96px); }
  .spread-photo { position: relative; display: block; overflow: hidden; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); aspect-ratio: 16 / 10; background: var(--color-surface-raised); }
  .spread-desk .spread-photo { aspect-ratio: 4 / 3.4; }
  .spread-photo img { width: 100%; height: 100%; display: block; object-fit: cover; scale: 1.02; transition: scale 1400ms var(--ease-out), filter 600ms var(--ease-out); filter: saturate(.92); }
  .spread-photo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 55%, color-mix(in srgb, var(--atmo-secondary) 45%, transparent)); mix-blend-mode: multiply; pointer-events: none; }
  .spread-panel:hover .spread-photo img, .spread-panel:focus-visible .spread-photo img { scale: 1.07; filter: saturate(1.05); }
  .spread-caption { display: grid; gap: 8px; max-width: 34ch; padding-left: 14px; border-left: 1px solid var(--atmo-highlight); }
  .spread-caption small { color: var(--color-text-muted); font: 500 10px var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .spread-caption strong { color: var(--color-text-primary); font: 400 clamp(1.25rem, 1.8vw, 1.7rem)/1.15 var(--font-display); letter-spacing: -.01em; }
  .spread-caption i { color: var(--atmo-highlight); font: 500 12.5px var(--font-sans); font-style: normal; }
  .spread-caption i span { display: inline-block; transition: translate 260ms var(--ease-out); }
  .spread-panel:hover .spread-caption i span { translate: 5px 0; }
  @media (max-width: 760px) {
    .spread-grid { grid-template-columns: 1fr; gap: 34px; }
    .spread-desk { margin-top: 0; }
    .spread-desk .spread-photo { aspect-ratio: 16 / 10; }
  }
  @media (prefers-reduced-motion: reduce) {
    .spread-photo img, .spread-caption i span { transition: none; }
    .spread-panel:hover .spread-photo img { scale: 1.02; }
  }
</style>
