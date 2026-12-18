<script>
  import { HOUSE_LINES } from '../data/editorial.js';
  import TasteGraph from './TasteGraph.svelte';

  let {
    stats = null,
    profile = null,
    logs = {},
    saved = {},
    picks = {},
    fav = null,
    archiveScope = 'device',
    title = 'Your listening DNA',
    note = 'Built from your diary, saved records and the artists you keep.',
    onOpenDiary = null,
    onOpenArtist = null,
    onOpenAlbum = null,
    onBrowse = null,
    variant = 'full'
  } = $props();

  const palette = [
    'var(--atmo-dominant)',
    'var(--atmo-highlight)',
    '#8a9a78',
    '#6d86ac',
    '#a47b9c'
  ];

  let empty = $derived(
    !(stats?.count || stats?.savedCount || stats?.pickCount || stats?.signature || Object.keys(logs).length || Object.keys(saved).length || Object.values(picks).some((items) => Array.isArray(items) && items.length) || fav?.name)
  );
  let hasMapSignal = $derived(!empty);
  let graphOpen = $state(false);

  let genreRows = $derived.by(() => {
    if (stats?.genres?.length) return stats.genres;
    return Object.entries(profile?.genreWeights || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, weight]) => ({ name, bar: Math.round(weight * 100), percent: null }));
  });
  let eraRows = $derived(stats?.decades?.length ? stats.decades : (profile?.topEras || []).map((era) => ({ name: era.name })));
  let artistRows = $derived(stats?.topArtists?.length ? stats.topArtists : (profile?.topArtists || []).slice(0, 3).map((artist) => ({ name: artist.name })));

  let gradient = $derived.by(() => {
    if (!genreRows.length) {
      return 'conic-gradient(from -90deg, var(--color-border) 0 100%)';
    }
    let cursor = 0;
    const total = genreRows.reduce((sum, genre) => sum + (genre.percent ?? genre.bar), 0) || 1;
    const stops = genreRows.map((genre, index) => {
      const start = cursor;
      cursor += Math.round(((genre.percent ?? genre.bar) / total) * 100);
      return `${palette[index % palette.length]} ${start}% ${Math.min(100, cursor)}%`;
    });
    return `conic-gradient(from -90deg, ${stops.join(', ')}, var(--color-surface) ${cursor}% 100%)`;
  });

  let moodLine = $derived.by(() => {
    if (empty) return HOUSE_LINES[1];
    const genre = stats.topGenre || profile?.topGenres?.[0]?.name || 'Open';
    const artist = stats.topArtist || profile?.topArtists?.[0]?.name || 'your rotation';
    return `${genre} leads, ${artist} keeps returning.`;
  });
</script>

<div class="dna" class:compact={variant === 'compact'} class:empty>
  <div class="dna-visual">
    <div class="ring-frame">
      <div class="dna-ring" style={`background: ${gradient}`} aria-hidden="true">
        <div class="dna-hole">
          <span class="dna-count">{stats?.count ?? 0}</span>
          <span class="dna-count-label">{empty ? 'first mark' : 'diary logs'}</span>
        </div>
      </div>
      <span class="ring-orbit" aria-hidden="true"></span>
      <span class="ring-orbit orbit-two" aria-hidden="true"></span>
    </div>

    <div class="dna-quick">
      <div class="quick-item">
          <b>{stats?.count ? stats.avg : '—'}{#if stats?.count}<small>/5</small>{/if}</b>
        <span>average</span>
      </div>
      <div class="quick-item">
          <b>{stats?.count ? stats.streak : '—'}{#if stats?.count}<small>d</small>{/if}</b>
        <span>streak</span>
      </div>
      <div class="quick-item">
        <b>{stats?.savedCount ?? 0}</b>
        <span>saved</span>
      </div>
    </div>
  </div>

  <div class="dna-body">
    <div class="dna-head">
      <span class="hos-eyebrow">Listening DNA</span>
      <span class="dna-mode">{empty ? 'Unwritten' : 'Live archive'}</span>
    </div>
    <h3 class="dna-title">{title}</h3>
    {#if empty ? moodLine : note}<p class="dna-note">{empty ? moodLine : note}</p>{/if}

    {#if empty}
      <div class="dna-empty-actions">
        <p>No ratings yet. Log one record and this map starts drawing itself.</p>
        <div class="dna-ctas">
          <button type="button" class="dna-primary" onclick={() => onBrowse?.()}>
            Find your first record <span aria-hidden="true">→</span>
          </button>
          {#if onOpenDiary}
            <button type="button" class="hos-link" onclick={onOpenDiary}>How the diary works</button>
          {/if}
        </div>
      </div>
    {:else}
      <div class="genre-list" aria-label="Genre split">
        {#each genreRows as genre, index (genre.name)}
          <div class="genre-line" style={`--tone:${palette[index % palette.length]}`}>
            <span class="genre-name">{genre.name}</span>
            <span class="genre-track"><span style={`width:${genre.bar}%`}></span></span>
            <span class="genre-pct">{genre.percent == null ? '·' : `${genre.percent}%`}</span>
          </div>
        {/each}
      </div>

      <div class="dna-meta">
        {#if eraRows.length}
          <div class="era-chips" aria-label="Era spread">
            {#each eraRows as era}
              <span>{era.name}{#if era.count}<i>{era.count}</i>{/if}</span>
            {/each}
          </div>
        {/if}

        {#if artistRows.length}
          <div class="top-artists" aria-label="Most logged artists">
            {#each artistRows.slice(0, 3) as artist}
              <button type="button" onclick={() => onOpenArtist?.(artist.name)}>
                <span>{artist.name}</span>
                {#if artist.count}<i>{artist.count}</i>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <div class="dna-foot">
        <span class="dna-source">Derived from {archiveScope === 'account' ? 'your private account archive' : 'your archive on this device'}</span>
        {#if onOpenDiary}
          <button type="button" class="hos-link" onclick={onOpenDiary}>Open diary →</button>
        {/if}
      </div>
    {/if}
    {#if hasMapSignal}
      <button type="button" class="dna-map-toggle" aria-expanded={graphOpen} onclick={() => (graphOpen = !graphOpen)}>
        <span>{graphOpen ? 'Close your Taste DNA map' : 'Explore your Taste DNA'}</span>
        <span aria-hidden="true">{graphOpen ? '−' : '↗'}</span>
      </button>
    {/if}
  </div>
  {#if graphOpen}
    <div class="dna-map-wrap">
      <TasteGraph {logs} {saved} {picks} {fav} {onOpenAlbum} {onOpenArtist} onManageDiary={onOpenDiary} />
    </div>
  {/if}
</div>

<style>
  .dna {
    position: relative;
    display: grid;
    grid-template-columns: minmax(190px, 0.72fr) minmax(0, 1.28fr);
    gap: clamp(22px, 3.4vw, 48px);
    padding: clamp(20px, 3vw, 36px);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 48% 60% at 8% 0%, color-mix(in srgb, var(--atmo-glow) 80%, transparent), transparent 68%),
      linear-gradient(150deg, color-mix(in srgb, var(--color-surface) 92%, transparent), color-mix(in srgb, var(--color-surface) 58%, transparent));
    box-shadow: var(--shadow-soft);
    overflow: hidden;
  }

  .dna::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(circle at 20% 40%, #000, transparent 68%);
    opacity: 0.5;
    pointer-events: none;
  }

  .dna-visual {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
  }

  .ring-frame {
    position: relative;
    width: clamp(168px, 15vw, 200px);
    aspect-ratio: 1;
    display: grid;
    place-items: center;
  }

  .dna-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    padding: 12px;
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 13px), #000 calc(100% - 12px));
    mask: radial-gradient(farthest-side, transparent calc(100% - 13px), #000 calc(100% - 12px));
    filter: saturate(0.95);
    transition: background var(--dur-scene) var(--ease-in-out);
  }

  .dna-hole {
    position: absolute;
    inset: 30px;
    display: grid;
    place-content: center;
    justify-items: center;
    border: 1px solid var(--color-border-subtle);
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-background) 76%, transparent);
    box-shadow: inset 0 0 36px rgba(0, 0, 0, 0.35);
  }

  .dna-count {
    font-family: var(--font-display);
    font-size: clamp(2.4rem, 3.6vw, 3.3rem);
    line-height: 0.9;
    letter-spacing: -0.04em;
  }

  .dna-count-label {
    margin-top: 7px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .ring-orbit {
    position: absolute;
    inset: -9px;
    border: 1px dashed color-mix(in srgb, var(--atmo-highlight) 22%, transparent);
    border-radius: 50%;
    animation: hos-spin-slow 46s linear infinite;
    pointer-events: none;
  }

  .orbit-two {
    inset: -18px;
    border-style: solid;
    border-color: color-mix(in srgb, var(--color-text-primary) 6%, transparent);
    animation-direction: reverse;
    animation-duration: 70s;
  }

  .dna-quick {
    display: flex;
    gap: clamp(14px, 2vw, 26px);
    padding-top: 4px;
  }

  .quick-item {
    display: grid;
    justify-items: center;
    gap: 1px;
  }

  .quick-item b {
    font-family: var(--font-display);
    font-size: 1.5rem;
    font-weight: 400;
    line-height: 1;
  }

  .quick-item b small {
    color: var(--color-text-muted);
    font-size: 0.72rem;
  }

  .quick-item span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .dna-body {
    position: relative;
    z-index: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .dna-map-wrap { position: relative; z-index: 1; grid-column: 1 / -1; min-width: 0; }
  .dna-map-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    align-self: flex-start;
    min-height: 38px;
    margin-top: 16px;
    padding: 0 13px;
    border: 1px solid color-mix(in srgb, var(--atmo-highlight) 48%, var(--color-border));
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--atmo-dominant) 14%, var(--color-surface));
    color: var(--color-text-primary);
    font-size: 11px;
    cursor: pointer;
    transition: border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }
  .dna-map-toggle:hover { border-color: var(--atmo-highlight); background: color-mix(in srgb, var(--atmo-dominant) 23%, var(--color-surface)); transform: translateY(-1px); }
  .dna-map-toggle span:last-child { color: var(--atmo-highlight); font-size: 15px; }

  .dna-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .dna-mode {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .dna-title {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: clamp(1.6rem, 1.3rem + 1vw, 2.15rem);
    font-weight: 400;
    line-height: 1.02;
    letter-spacing: -0.025em;
  }

  .dna-note {
    max-width: 46ch;
    margin: 9px 0 0;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .genre-list {
    display: grid;
    gap: 8px;
    margin-top: 20px;
  }

  .genre-line {
    display: grid;
    grid-template-columns: minmax(58px, 0.5fr) minmax(0, 1.5fr) 34px;
    align-items: center;
    gap: 10px;
  }

  .genre-name {
    overflow: hidden;
    color: var(--color-text-secondary);
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .genre-track {
    height: 5px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--color-background) 80%, transparent);
    overflow: hidden;
  }

  .genre-track span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--tone);
    box-shadow: 0 0 10px color-mix(in srgb, var(--tone) 45%, transparent);
  }

  .genre-pct {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 9.5px;
    text-align: right;
  }

  .dna-meta {
    display: flex;
    align-items: center;
    gap: 12px 20px;
    flex-wrap: wrap;
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .era-chips {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
  }

  .era-chips span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.04em;
  }

  .era-chips i {
    color: var(--atmo-highlight);
    font-style: normal;
  }

  .top-artists {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
  }

  .top-artists button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 60%, transparent);
    color: var(--color-text-secondary);
    font-size: 10px;
    cursor: pointer;
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .top-artists button:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 20%, var(--color-surface));
  }

  .top-artists i {
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8.5px;
    font-style: normal;
  }

  .dna-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 16px;
  }

  .dna-source {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.03em;
  }

  .dna-empty-actions p {
    max-width: 42ch;
    margin: 16px 0 18px;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.6;
  }

  .dna-ctas {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .dna-primary {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
    padding: 9px 16px;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-pill);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 12px;
    cursor: pointer;
    transition: transform var(--dur-micro) var(--ease-out), filter var(--dur-micro);
  }

  .dna-primary:hover {
    transform: translateY(-1px);
    filter: brightness(1.08);
  }

  .dna.compact {
    grid-template-columns: minmax(160px, 0.62fr) minmax(0, 1.38fr);
    gap: 22px;
    padding: 20px;
  }

  .dna.compact .ring-frame {
    width: 150px;
  }

  .dna.compact .dna-title {
    font-size: 1.45rem;
  }

  @media (max-width: 760px) {
    .dna,
    .dna.compact {
      grid-template-columns: 1fr;
      gap: 22px;
    }

    .dna-visual {
      flex-direction: row;
      justify-content: space-between;
      gap: 18px;
    }

    .ring-frame {
      width: 148px;
      flex: none;
    }

    .dna-quick {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }

    .quick-item {
      justify-items: start;
    }

    .quick-item b {
      font-size: 1.3rem;
    }
  }

  @media (max-width: 420px) {
    .dna-visual {
      flex-direction: column;
    }
  }
</style>
