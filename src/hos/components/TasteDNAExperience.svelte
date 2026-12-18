<script>
  import { CATALOG_ALBUMS, FEATURED_ALBUMS } from '../data/albums.js';
  import { LISTEN_MOODS, moodById } from '../data/editorial.js';
  import { magnetic, reveal } from '../lib/actions.js';
  import TasteGraph from './TasteGraph.svelte';
  import DnaStrand from './DnaStrand.svelte';
  import SonicExplorer from './SonicExplorer.svelte';
  import TasteConnections from './TasteConnections.svelte';

  let {
    logs = {},
    saved = {},
    picks = {},
    fav = null,
    archiveScope = 'device',
    stats = null,
    profile = null,
    onOpenAlbum,
    onOpenArtist,
    onGoDiscover,
    onGoDiary,
    onToggleSaved,
    onAtmosphere = null,
    region = 'us'
  } = $props();

  function toExplorer() {
    const target = document.getElementById('sonic-explorer');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    target?.querySelector('input')?.focus({ preventScroll: true });
  }
  let hasArchive = $derived(
    Object.keys(logs || {}).length + Object.keys(saved || {}).length + Object.keys(picks || {}).length > 0
  );

  let allArchiveAlbums = $derived.by(() => {
    const records = new Map();
    const add = (raw) => {
      if (!raw?.title || !raw?.artist) return;
      const album = CATALOG_ALBUMS.find((item) => String(item.id) === String(raw.id)) ||
        CATALOG_ALBUMS.find((item) => item.title === raw.title && item.artist === raw.artist) || raw;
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
    return [...records.values()];
  });

  let archiveAlbums = $derived(allArchiveAlbums.slice(0, 4));
  let explorerStarters = $derived(
    allArchiveAlbums.filter((album) => album.mediaType !== 'song').length
      ? allArchiveAlbums.filter((album) => album.mediaType !== 'song').slice(0, 6).map((album) => ({ ...album, fromArchive: true }))
      : FEATURED_ALBUMS.slice(0, 6)
  );
  let visualAlbums = $derived(archiveAlbums.length ? archiveAlbums : FEATURED_ALBUMS.slice(0, 4));
  let diaryCount = $derived(stats?.count ?? Object.keys(logs || {}).length);
  let savedCount = $derived(stats?.savedCount ?? Object.keys(saved || {}).length);
  let pickCount = $derived(stats?.pickCount ?? Object.values(picks || {}).reduce(
    (total, items) => total + (Array.isArray(items) ? items.length : Number(Boolean(items))),
    0
  ));
  let topGenres = $derived(
    stats?.genres?.length ? stats.genres.slice(0, 4) : (profile?.topGenres || []).slice(0, 4)
  );
  let topArtists = $derived(
    stats?.topArtists?.length ? stats.topArtists.slice(0, 4) : (profile?.topArtists || []).slice(0, 4)
  );
  let artistsToShow = $derived.by(() => {
    const names = [...topArtists];
    if (fav?.name && !names.some((artist) => artist.name === fav.name)) names.unshift({ name: fav.name });
    return names.slice(0, 4);
  });

  let moodRows = $derived.by(() => {
    const counts = new Map();
    for (const entry of Object.values(logs || {})) {
      if (!entry?.mood) continue;
      const mood = moodById(entry.mood);
      if (mood) counts.set(mood.id, { ...mood, count: (counts.get(mood.id)?.count || 0) + 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  });

  let archiveBreadth = $derived.by(() => {
    const genres = new Set(allArchiveAlbums.map((album) => album.genre).filter(Boolean));
    const years = allArchiveAlbums.map((album) => Number(album.year)).filter((year) => Number.isFinite(year) && year > 0);
    return {
      genres: genres.size,
      span: years.length ? `${Math.min(...years)}–${Math.max(...years)}` : '—'
    };
  });

  let monthInsights = $derived.by(() => {
    const months = new Map();
    for (const entry of Object.values(logs || {})) {
      if (!entry?.album || !/^\d{4}-\d{2}/.test(String(entry.date || ''))) continue;
      const key = String(entry.date).slice(0, 7);
      const month = months.get(key) || { key, count: 0, genres: new Map() };
      month.count += 1;
      if (entry.album.genre) month.genres.set(entry.album.genre, (month.genres.get(entry.album.genre) || 0) + 1);
      months.set(key, month);
    }
    return [...months.values()]
      .sort((a, b) => b.key.localeCompare(a.key))
      .slice(0, 2)
      .map((month) => ({
        ...month,
        label: new Date(`${month.key}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        topGenre: [...month.genres].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || ''
      }));
  });

  let sourceRows = $derived([
    { label: 'Diary', count: diaryCount, detail: 'Rated listens, moods and notes' },
    { label: 'Saved records', count: savedCount, detail: 'Records you want to return to' },
    { label: 'Artist picks', count: pickCount, detail: 'Albums chosen from artist pages' }
  ]);
  let sourceMax = $derived(Math.max(1, ...sourceRows.map((row) => Number(row.count) || 0)));
  let identityGenre = $derived(profile?.topGenres?.[0]?.name || topGenres[0]?.name || '');
  let identityArtist = $derived(profile?.topArtists?.[0]?.name || artistsToShow[0]?.name || '');

  const percentFor = (genre) => Math.max(0, Math.min(100, Number(genre?.percent ?? genre?.bar ?? 0)));
</script>

<main class="taste-page">
  <header class="dna-hero">
    <div class="dna-intro hos-reveal" use:reveal>
      <span class="dna-eyebrow">The patterns behind your music</span>
      <h1 id="taste-title">Taste <em>DNA.</em></h1>
      <p>Explore the connections behind the music you love.</p>
      {#if identityGenre || identityArtist}
        <p class="identity-thread">Strongest thread{identityGenre ? ` · ${identityGenre}` : ''}{identityArtist ? ` · ${identityArtist}` : ''}</p>
      {/if}
      <dl class="dna-counts">
        <div><dt>Logged</dt><dd>{diaryCount}</dd></div>
        <div><dt>Saved</dt><dd>{savedCount}</dd></div>
        <div><dt>Styles</dt><dd>{archiveBreadth.genres}</dd></div>
        <div><dt>Years</dt><dd>{archiveBreadth.span}</dd></div>
      </dl>
      {#if !hasArchive}
        <div class="dna-actions">
          <button type="button" class="dna-primary" onclick={onGoDiscover} use:magnetic>
            Find a first record <span aria-hidden="true">↗</span>
          </button>
          <button type="button" class="dna-secondary" onclick={onGoDiary}>Open diary</button>
        </div>
      {/if}
    </div>

    <div class="hos-reveal" use:reveal style="--stagger:1">
      <DnaStrand albums={allArchiveAlbums} {onOpenAlbum} />
    </div>
  </header>

  <div id="sonic-explorer" class="dna-explorer">
    <SonicExplorer {logs} {saved} {region} starters={explorerStarters} {onOpenAlbum} {onOpenArtist} {onToggleSaved} {onAtmosphere} />
  </div>

  <div class="dna-below" aria-label="Your own taste">
    <p class="dna-below-label"><span aria-hidden="true"></span>From your own collection</p>
    <TasteConnections {logs} {saved} {region} {onOpenAlbum} {onOpenArtist} {onToggleSaved} {onGoDiscover} onExplore={toExplorer} />

  {#if hasArchive}
  <section class="signals-section hos-reveal" use:reveal aria-labelledby="signals-title">
    <header class="signals-heading">
      <div>
        <span class="dna-eyebrow">Built from your choices</span>
        <h2 id="signals-title">Listening signals</h2>
      </div>
      <span class="privacy-note">{archiveScope === 'account' ? 'Private to your account' : 'Private to this device'}</span>
    </header>

    <div class="signals-layout">
      <div class="signal-counts" aria-label="Listening archive totals">
        <div class="signal-count"><strong>{diaryCount}</strong><span>Albums logged</span></div>
        <div class="signal-count"><strong>{savedCount}</strong><span>Albums saved</span></div>
        <div class="signal-count"><strong>{pickCount}</strong><span>Artist picks</span></div>
      </div>

      <div class="signal-detail">
        <section class="genre-profile" aria-labelledby="genres-title">
          <h3 id="genres-title">Genres</h3>
          {#if topGenres.length}
            <div class="genre-rows">
              {#each topGenres as genre, index (genre.name || genre)}
                <div class="genre-row" style={`--row:${index}`}>
                  <span>{genre.name || genre}</span>
                  {#if percentFor(genre)}
                    <span class="genre-meter" aria-hidden="true"><i style={`--fill:${percentFor(genre)}%`}></i></span>
                    <small>{percentFor(genre)}%</small>
                  {:else}
                    <small class="genre-meta">In your archive</small>
                  {/if}
                </div>
              {/each}
            </div>
          {:else}
            <p class="signal-empty">Genre patterns appear after you log or save a record.</p>
          {/if}
        </section>

        <section class="artist-profile" aria-labelledby="artists-title">
          <h3 id="artists-title">Artists</h3>
          {#if artistsToShow.length}
            <div class="artist-list">
              {#each artistsToShow as artist (artist.name)}
                <button type="button" onclick={() => onOpenArtist?.(artist.name)}>
                  <span>{artist.name}</span>
                  <small>{artist.count ? `${artist.count} records` : 'Open profile'}</small>
                  <i aria-hidden="true">↗</i>
                </button>
              {/each}
            </div>
          {:else}
            <p class="signal-empty">Artists you choose will be listed here.</p>
          {/if}
        </section>
      </div>
    </div>
  </section>

  <section class="insight-section hos-reveal" use:reveal aria-labelledby="insight-title">
    <header class="signals-heading insight-heading">
      <div>
        <span class="dna-eyebrow">Only what your archive shows</span>
        <h2 id="insight-title">Listening, in context</h2>
      </div>
      <p>Patterns come from your diary and the real release details attached to your records.</p>
    </header>

    <div class="insight-grid">
      <article class="insight-panel characteristics-panel">
        <span class="insight-index">01 · Characteristics</span>
        <h3>What keeps showing up</h3>
        {#if moodRows.length}
          <div class="mood-insights" aria-label="Logged listening moods">
            {#each moodRows.slice(0, 4) as mood (mood.id)}
              <span style={`--mood-tone:${mood.tone}`}><i aria-hidden="true"></i>{mood.label}<b>{mood.count}</b></span>
            {/each}
          </div>
        {:else}
          <p class="insight-empty">No listening moods logged yet. Add one in the diary to start a mood timeline.</p>
        {/if}
        <div class="breadth-pair">
          <div><strong>{archiveBreadth.genres || '—'}</strong><span>genres represented</span></div>
          <div><strong>{archiveBreadth.span}</strong><span>release-year span</span></div>
        </div>
      </article>

      <article class="insight-panel timeline-panel">
        <span class="insight-index">02 · Evolving preferences</span>
        <h3>Recent listening months</h3>
        {#if monthInsights.length}
          <ol class="month-insights">
            {#each monthInsights as month, index (month.key)}
              <li class:latest={index === 0}>
                <span class="month-dot" aria-hidden="true"></span>
                <div><strong>{month.label}</strong><small>{month.count} {month.count === 1 ? 'listen logged' : 'listens logged'}{month.topGenre ? ` · ${month.topGenre}` : ''}</small></div>
              </li>
            {/each}
          </ol>
          {#if monthInsights.length === 1}
            <p class="insight-footnote">Log in another month to compare how your listening shifts over time.</p>
          {/if}
        {:else}
          <p class="insight-empty">Month-by-month listening appears here as you add diary entries.</p>
          <button type="button" class="insight-link" onclick={onGoDiary}>Add a diary entry <span aria-hidden="true">↗</span></button>
        {/if}
      </article>

      <article class="insight-panel sources-panel">
        <span class="insight-index">03 · Discovery paths</span>
        <h3>What shapes your profile</h3>
        <div class="source-insights">
          {#each sourceRows as source (source.label)}
            <div class="source-row">
              <div class="source-row-head"><strong>{source.label}</strong><b>{source.count}</b></div>
              <span class="source-meter" aria-hidden="true"><i style={`--source-fill:${Math.min(100, (Number(source.count) / sourceMax) * 100)}%`}></i></span>
              <small>{source.detail}</small>
            </div>
          {/each}
        </div>
        <p class="insight-footnote">A record can appear in more than one path; these totals are not shares of one whole.</p>
      </article>
    </div>
  </section>


  <section class="connections-section hos-reveal" use:reveal aria-labelledby="connections-title">
    <header class="connections-heading">
      <div>
        <span class="dna-eyebrow">Interactive archive</span>
        <h2 id="connections-title">Connections</h2>
      </div>
      <p>Select a record, artist or genre to inspect its direct links.</p>
    </header>
    <TasteGraph
      {logs}
      {saved}
      {picks}
      {fav}
      {onOpenAlbum}
      {onOpenArtist}
      onManageDiary={onGoDiary}
      onBrowse={onGoDiscover}
    />
  </section>
  {/if}
  </div>
</main>

<style>
  .dna-explorer { scroll-margin-top: 96px; }
  .dna-below { margin-top: clamp(56px, 8vw, 112px); }
  .dna-below-label { display: flex; align-items: center; gap: 14px; margin: 0 0 clamp(20px, 3vw, 36px); color: var(--color-text-muted); font: 500 10px/1.4 var(--font-mono); letter-spacing: .14em; text-transform: uppercase; }
  .dna-below-label span { flex: 1; max-width: 120px; height: 1px; background: linear-gradient(90deg, var(--atmo-highlight), transparent); }

  .dna-counts { display: flex; flex-wrap: wrap; gap: 0; margin: 22px 0 0; }
  .dna-counts div { padding: 0 18px; border-left: 1px solid var(--color-border-subtle); }
  .dna-counts div:first-child { padding-left: 0; border-left: 0; }
  .dna-counts dt { color: var(--color-text-muted); font: 9.5px var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .dna-counts dd { margin: 6px 0 0; color: var(--color-text-primary); font: 400 1.7rem/1 var(--font-display); font-variant-numeric: tabular-nums; }

  .taste-page { width: min(var(--container-max),100%); margin: 0 auto; padding: clamp(22px,3vw,40px) var(--gutter) 88px; }
  .dna-hero { display: grid; grid-template-columns: minmax(0,.8fr) minmax(0,1.2fr); align-items: center; gap: clamp(24px,4vw,64px); padding-bottom: clamp(24px,3vw,40px); }
  .dna-intro { position: relative; z-index: 1; }
  .dna-eyebrow { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .dna-intro h1 { max-width: 8ch; margin: 12px 0 14px; color: var(--atmo-headline); font: 400 clamp(3.2rem,6vw,5.4rem)/.88 var(--font-display); letter-spacing: -.055em; text-wrap: balance; }
  .dna-intro h1 em { color: var(--atmo-highlight); font-weight: 400; }
  .dna-intro > p { max-width: 39ch; margin: 0; color: var(--color-text-secondary); font-size: var(--text-base); line-height: 1.65; }
  .dna-intro > .identity-thread { margin-top: 14px; color: var(--color-text-primary); font-size: 11px; }
  .identity-thread::before { content: '↳ '; color: var(--atmo-highlight); }
  .dna-actions { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; margin-top: 28px; }
  .dna-primary,.dna-secondary { min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 10px; border-radius: var(--radius-pill); font-size: 12px; cursor: pointer; transition: transform 180ms var(--ease-out), color 180ms var(--ease-out), background 180ms var(--ease-out), border-color 180ms var(--ease-out); }
  .dna-primary { padding: 0 18px; border: 1px solid var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); box-shadow: 0 10px 28px color-mix(in srgb,var(--atmo-glow) 70%,transparent); }
  .dna-primary:hover { transform: translateY(-2px); background: color-mix(in srgb,var(--atmo-dominant) 80%,var(--atmo-highlight)); }
  .dna-secondary { padding: 0; border: 0; background: transparent; color: var(--color-text-secondary); }
  .dna-secondary:hover { color: var(--color-text-primary); }


  .signals-section { padding-block: clamp(36px,5vw,60px); border-top: 1px solid var(--color-border-subtle); border-bottom: 1px solid var(--color-border-subtle); }
  .signals-heading,.connections-heading { display: flex; align-items: end; justify-content: space-between; gap: 20px; margin-bottom: 26px; }
  .signals-heading h2,.connections-heading h2 { margin: 8px 0 0; color: var(--color-text-primary); font: 400 clamp(2.25rem,4.2vw,4.2rem)/.96 var(--font-display); letter-spacing: -.035em; }
  .privacy-note { color: var(--color-text-muted); font: 9px var(--font-mono); letter-spacing: .06em; }
  .signals-layout { display: grid; grid-template-columns: minmax(240px,.85fr) minmax(0,1.15fr); gap: clamp(26px,5vw,70px); }
  .signal-counts { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); align-self: start; }
  .signal-count { display: grid; gap: 8px; padding: 8px 14px 8px 0; border-right: 1px solid var(--color-border-subtle); }
  .signal-count + .signal-count { padding-left: 16px; }
  .signal-count:last-child { border-right: 0; }
  .signal-count strong { color: var(--color-text-primary); font: 400 clamp(2.4rem,4.3vw,4.2rem)/.9 var(--font-display); }
  .signal-count span { color: var(--color-text-muted); font: 9px var(--font-mono); }
  .signal-detail { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(18px,3vw,38px); }
  .signal-detail h3 { margin: 0 0 13px; color: var(--color-text-secondary); font: 400 1.25rem var(--font-display); }
  .genre-rows { display: grid; gap: 11px; }
  .genre-row { display: grid; grid-template-columns: minmax(74px,.8fr) minmax(60px,1fr) 36px; align-items: center; gap: 9px; color: var(--color-text-secondary); font-size: 10px; }
  .genre-row small { color: var(--color-text-muted); font: 8px var(--font-mono); text-align: right; }
  .genre-row .genre-meta { grid-column: 2 / -1; }
  .genre-meter { height: 3px; background: var(--color-border-subtle); }
  .genre-meter i { display: block; width: var(--fill); height: 100%; background: var(--atmo-highlight); transform-origin: left; animation: meter-in 580ms var(--ease-out) both; animation-delay: calc(var(--row) * 50ms); }
  @keyframes meter-in { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  .artist-list { display: grid; }
  .artist-list button { min-height: 39px; display: grid; grid-template-columns: minmax(0,1fr) auto 15px; align-items: center; gap: 8px; padding: 0; border: 0; border-bottom: 1px solid var(--color-border-subtle); background: transparent; color: var(--color-text-secondary); text-align: left; cursor: pointer; transition: color 160ms var(--ease-out), padding 160ms var(--ease-out); }
  .artist-list button:hover { padding-inline: 4px; color: var(--color-text-primary); }
  .artist-list button small { color: var(--color-text-muted); font-size: 8px; }
  .artist-list button i { color: var(--atmo-highlight); font-style: normal; opacity: 0; transition: opacity 160ms var(--ease-out); }
  .artist-list button:hover i,.artist-list button:focus-visible i { opacity: 1; }
  .signal-empty { margin: 0; color: var(--color-text-muted); font-size: 10px; line-height: 1.6; }

  .insight-section { padding-block: clamp(40px,5.5vw,72px); border-bottom: 1px solid var(--color-border-subtle); }
  .insight-heading { align-items: end; }
  .insight-heading > p { max-width: 38ch; margin: 0 0 3px; color: var(--color-text-secondary); font-size: 11px; line-height: 1.55; }
  .insight-grid { display: grid; grid-template-columns: 1.02fr .98fr 1fr; gap: 12px; }
  .insight-panel { min-width: 0; min-height: 282px; display: flex; flex-direction: column; padding: clamp(18px,2vw,26px); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md); background: linear-gradient(145deg,color-mix(in srgb,var(--color-surface) 74%,transparent),color-mix(in srgb,var(--color-background) 78%,transparent)); }
  .insight-index { color: var(--atmo-highlight); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .insight-panel h3 { margin: 22px 0 18px; color: var(--color-text-primary); font: 400 clamp(1.35rem,2vw,1.9rem)/1 var(--font-display); }
  .mood-insights { display: flex; flex-wrap: wrap; gap: 7px; }
  .mood-insights span { display: inline-flex; align-items: center; gap: 7px; min-height: 30px; padding: 0 9px; border: 1px solid color-mix(in srgb,var(--mood-tone) 45%,var(--color-border-subtle)); border-radius: var(--radius-pill); color: var(--color-text-secondary); font-size: 9px; }
  .mood-insights i { width: 6px; height: 6px; border-radius: 50%; background: var(--mood-tone); box-shadow: 0 0 9px color-mix(in srgb,var(--mood-tone) 65%,transparent); }
  .mood-insights b { color: var(--color-text-primary); font: 9px var(--font-mono); }
  .breadth-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: auto; padding-top: 22px; }
  .breadth-pair div { display: grid; gap: 5px; padding-top: 12px; border-top: 1px solid var(--color-border-subtle); }
  .breadth-pair strong { color: var(--color-text-primary); font: 400 clamp(1.5rem,2.7vw,2.3rem)/1 var(--font-display); }
  .breadth-pair span { color: var(--color-text-muted); font: 8px var(--font-mono); text-transform: uppercase; letter-spacing: .05em; }
  .month-insights { position: relative; display: grid; gap: 17px; margin: 0; padding: 2px 0 0 12px; list-style: none; }
  .month-insights::before { content: ''; position: absolute; left: 2px; top: 8px; bottom: 8px; width: 1px; background: color-mix(in srgb,var(--atmo-highlight) 38%,transparent); }
  .month-insights li { position: relative; display: grid; grid-template-columns: minmax(0,1fr); gap: 5px; }
  .month-dot { position: absolute; left: -14px; top: 4px; width: 6px; height: 6px; border: 1px solid var(--atmo-highlight); border-radius: 50%; background: var(--color-background); }
  .month-insights li.latest .month-dot { background: var(--atmo-highlight); box-shadow: 0 0 10px color-mix(in srgb,var(--atmo-highlight) 58%,transparent); }
  .month-insights strong { color: var(--color-text-primary); font: 500 11px var(--font-sans); }
  .month-insights small { color: var(--color-text-muted); font-size: 9px; line-height: 1.5; }
  .insight-empty,.insight-footnote { margin: 0; color: var(--color-text-muted); font-size: 9px; line-height: 1.6; }
  .insight-footnote { margin-top: auto; padding-top: 16px; }
  .insight-link { width: fit-content; margin-top: 14px; padding: 0 0 4px; border: 0; border-bottom: 1px solid var(--atmo-border); background: none; color: var(--atmo-highlight); font-size: 10px; cursor: pointer; }
  .source-insights { display: grid; gap: 14px; }
  .source-row { display: grid; gap: 6px; }
  .source-row-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; color: var(--color-text-secondary); font-size: 10px; }
  .source-row-head b { color: var(--color-text-primary); font: 10px var(--font-mono); }
  .source-meter { height: 3px; background: var(--color-border-subtle); }
  .source-meter i { display: block; width: var(--source-fill); height: 100%; background: var(--atmo-highlight); transform-origin: left; animation: meter-in 520ms var(--ease-out) both; }
  .source-row small { color: var(--color-text-muted); font-size: 8px; }
  .sources-panel .insight-footnote { padding-top: 10px; }

  .connections-section { padding-top: clamp(46px,6vw,76px); }
  .connections-heading { margin-bottom: 18px; }
  .connections-heading p { max-width: 35ch; margin: 0 0 3px; color: var(--color-text-secondary); font-size: 11px; line-height: 1.5; }
  .connections-section :global(.taste-map) { margin-top: 0; border-radius: 10px; }

  @media (max-width: 900px) {
    .dna-hero { grid-template-columns: 1fr; gap: 32px; }
    .dna-intro h1 { max-width: 10ch; }
  }

  @media (max-width: 620px) {
    .taste-page { padding-top: 28px; padding-bottom: 62px; }
    .dna-hero { gap: 26px; padding-bottom: 40px; }
    .dna-intro h1 { font-size: clamp(4rem,19vw,6rem); }
    .dna-intro > p { max-width: 35ch; font-size: 14px; }
    .signals-heading,.connections-heading { align-items: flex-start; flex-direction: column; gap: 9px; }
    .signals-layout { grid-template-columns: 1fr; gap: 28px; }
    .signal-count strong { font-size: clamp(2.2rem,11vw,3.2rem); }
    .signal-count span { font-size: 8px; }
    .signal-detail { grid-template-columns: 1fr; gap: 24px; }
    .connections-heading p { max-width: 42ch; }
    .insight-heading { align-items: flex-start; }
    .insight-heading > p { max-width: 42ch; }
    .insight-grid { grid-template-columns: 1fr; }
    .insight-panel { min-height: 0; }
    .insight-panel h3 { margin-top: 15px; }
    .breadth-pair { margin-top: 22px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .genre-meter i { animation: none; }
  }
</style>
