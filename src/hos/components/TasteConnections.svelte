<script>
  import { untrack } from 'svelte';
  import { appleGenreIdFor, buildTasteConnections, fetchTopAlbums, isAlbumLogged } from '../lib/discovery.js';
  import { cover } from '../lib/actions.js';
  import AlbumTile from './AlbumTile.svelte';

  let {
    logs = {},
    saved = {},
    region = 'us',
    onOpenAlbum,
    onOpenArtist,
    onToggleSaved,
    onGoDiscover,
    onExplore
  } = $props();

  let data = $derived(buildTasteConnections({ logs, saved }));
  let genreMax = $derived(Math.max(1, ...data.genres.map((genre) => genre.count)));
  let decadeMax = $derived(Math.max(1, ...data.decades.map((decade) => decade.count)));
  let next = $state([]);

  $effect(() => {
    const family = data.total >= 2 ? data.topGenre : '';
    const total = data.total;
    const id = appleGenreIdFor(family);
    if (!id) {
      next = [];
      return;
    }
    let cancelled = false;
    fetchTopAlbums({ region, genreId: id, limit: 40 })
      .then((albums) => {
        if (cancelled) return;
        const currentLogs = untrack(() => logs);
        const currentSaved = untrack(() => saved);
        const known = new Set(untrack(() => data.artists).map((artist) => artist.name));
        const fresh = albums.filter((album) => !isAlbumLogged(album, currentLogs) && !(album.id in currentSaved));
        // New names first: the point is to widen the shelf, not repeat it.
        next = [...fresh.filter((album) => !known.has(album.artist)), ...fresh.filter((album) => known.has(album.artist))].slice(0, 4);
      })
      .catch(() => {
        if (!cancelled) next = [];
      });
    return () => { cancelled = true; void total; };
  });
</script>

<section class="tc" aria-labelledby="tc-title">
  <header class="tc-head">
    <span class="tc-eyebrow">Taste Connections</span>
    <h2 id="tc-title">Your collection, connected.</h2>
  </header>

  {#if data.level === 'empty'}
    <div class="tc-empty">
      <p class="tc-lede">Nothing to read yet. This page is drawn only from albums you log or save, so it starts blank.</p>
      <ol>
        <li><strong>Log a record.</strong> Genres and years appear with the first one.</li>
        <li><strong>Log three.</strong> Overlaps between genres and eras start to show.</li>
        <li><strong>Rate them.</strong> Your core albums are picked from your own ratings.</li>
      </ol>
      <div class="tc-actions">
        <button type="button" class="primary" onclick={onGoDiscover}>Find a first record</button>
        <button type="button" onclick={onExplore}>Try Sonic Explorer instead</button>
      </div>
    </div>
  {:else}
    <div class="tc-signature">
      <div class="tc-sig-copy">
        <span class="tc-label">Your musical signature</span>
        <p class="tc-lede">{data.signature.join(' ')}</p>
        {#if data.level === 'starting'}
          <p class="tc-note">Built from {data.total} {data.total === 1 ? 'record' : 'records'}. Relationships and eras fill in once there are three or more.</p>
        {:else}
          <p class="tc-note">Read from {data.total} records: {data.loggedCount} logged, {data.total - data.loggedCount} saved only.</p>
        {/if}
      </div>
      <div class="tc-sig-strip" aria-label="Records in your archive">
        {#each data.records.slice(0, 8) as record (record.id)}
          <button type="button" onclick={() => onOpenAlbum?.(record)} aria-label={`Open ${record.title}`} data-cursor="view" data-cursor-label="Open record">
            <img use:cover={record} alt="" loading="lazy" />
          </button>
        {/each}
      </div>
    </div>

    {#if data.core.length}
      <section class="tc-block" aria-labelledby="tc-core">
        <header><h3 id="tc-core">Core albums</h3><p>Ranked by your own ratings, favourites and repeat artists.</p></header>
        <div class="tc-core">
          {#each data.core as record, index (record.id)}
            <button type="button" class:lead={index === 0} onclick={() => onOpenAlbum?.(record)} data-cursor="view" data-cursor-label="Open record">
              <img use:cover={record} alt="" loading="lazy" />
              <span><strong>{record.title}</strong><small>{record.artist}{record.year ? ` · ${record.year}` : ''}</small><em>{record.why}</em></span>
            </button>
          {/each}
        </div>
      </section>
    {/if}

    <div class="tc-two">
      <section class="tc-block" aria-labelledby="tc-genres">
        <header><h3 id="tc-genres">Genres on your shelf</h3></header>
        <ul class="tc-bars">
          {#each data.genres.slice(0, 6) as genre (genre.name)}
            <li>
              <span class="tc-bar-name">{genre.name}</span>
              <span class="tc-bar" aria-hidden="true"><i style={`width:${(genre.count / genreMax) * 100}%`}></i></span>
              <span class="tc-bar-count">{genre.count}</span>
            </li>
          {/each}
        </ul>
        {#if data.genrePairs.length}
          <h4>Where they meet</h4>
          <ul class="tc-pairs">
            {#each data.genrePairs as pair (`${pair.a}|${pair.b}`)}
              <li>
                <span class="tc-pair-art">
                  <img use:cover={pair.covers[0]} alt="" loading="lazy" /><img use:cover={pair.covers[1]} alt="" loading="lazy" />
                </span>
                <span><strong>{pair.a} <i aria-hidden="true">×</i> {pair.b}</strong><small>{pair.reason}</small></span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      {#if data.decades.length}
        <section class="tc-block" aria-labelledby="tc-eras">
          <header><h3 id="tc-eras">Your eras</h3>{#if data.yearSpan}<p>{data.yearSpan[0] === data.yearSpan[1] ? data.yearSpan[0] : `${data.yearSpan[0]} to ${data.yearSpan[1]}`}</p>{/if}</header>
          <div class="tc-eras" style={`--cols:${data.decades.length}`}>
            {#each data.decades as decade (decade.name)}
              <div class="tc-era">
                <div class="tc-era-stack" style={`--h:${(decade.count / decadeMax) * 100}%`}>
                  {#each decade.albums.slice(0, 4) as record (record.id)}
                    <button type="button" onclick={() => onOpenAlbum?.(record)} aria-label={`Open ${record.title}, ${record.year}`}>
                      <img use:cover={record} alt="" loading="lazy" />
                    </button>
                  {/each}
                  {#if decade.count > 4}<span class="tc-era-more">+{decade.count - 4} more</span>{/if}
                </div>
                <strong>{decade.name}</strong>
                <small>{decade.count} {decade.count === 1 ? 'record' : 'records'}</small>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    </div>

    {#if data.unexpected.length}
      <section class="tc-block" aria-labelledby="tc-unexpected">
        <header><h3 id="tc-unexpected">Unexpected connections</h3><p>Records from different shelves with one thing in common.</p></header>
        <div class="tc-unexpected">
          {#each data.unexpected as link (`${link.a.id}|${link.b.id}`)}
            <article>
              <div class="tc-link-art">
                <button type="button" onclick={() => onOpenAlbum?.(link.a)} aria-label={`Open ${link.a.title}`}><img use:cover={link.a} alt="" loading="lazy" /></button>
                <span aria-hidden="true"></span>
                <button type="button" onclick={() => onOpenAlbum?.(link.b)} aria-label={`Open ${link.b.title}`}><img use:cover={link.b} alt="" loading="lazy" /></button>
              </div>
              <p class="tc-link-names"><strong>{link.a.title}</strong> <small>{link.a.family}</small><br /><strong>{link.b.title}</strong> <small>{link.b.family}</small></p>
              <p class="tc-link-why">{link.reason}</p>
            </article>
          {/each}
        </div>
      </section>
    {/if}

    {#if next.length}
      <section class="tc-block" aria-labelledby="tc-next">
        <header><h3 id="tc-next">Your next discovery</h3><p>Charting in {data.topGenre}, the genre you keep most. None are in your diary or saved list.</p></header>
        <div class="tc-next">
          {#each next as album (album.id)}
            <AlbumTile {album} isSaved={album.id in saved} onOpen={onOpenAlbum} onLog={onOpenAlbum} onSave={onToggleSaved} onArtist={(item) => onOpenArtist?.(item.artist)} />
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</section>

<style>
  .tc { padding: clamp(28px, 4vw, 56px) 0 0; }
  .tc-eyebrow { color: var(--atmo-highlight); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .tc-label { color: var(--color-text-muted); font: 500 10px/1.4 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .tc-head h2 { margin: 10px 0 0; color: var(--color-text-primary); font: 400 clamp(2.2rem, 4vw, 3.9rem)/1 var(--font-display); letter-spacing: -.02em; }
  .tc-lede { margin: 12px 0 0; max-width: 34ch; color: var(--color-text-primary); font: 400 clamp(1.45rem, 2.3vw, 2.2rem)/1.22 var(--font-display); letter-spacing: -.01em; }
  .tc-note { margin: 14px 0 0; color: var(--color-text-muted); font-size: 12.5px; }

  .tc-empty { display: grid; gap: 22px; max-width: 760px; margin-top: 18px; }
  .tc-empty .tc-lede { max-width: 30ch; }
  .tc-empty ol { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; margin: 0; padding: 0; list-style: none; counter-reset: step; border-top: 1px solid var(--color-border-subtle); }
  .tc-empty li { counter-increment: step; padding: 16px 18px 4px 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; }
  .tc-empty li::before { content: '0' counter(step); display: block; margin-bottom: 8px; color: var(--atmo-highlight); font: 10px var(--font-mono); }
  .tc-empty li strong { display: block; color: var(--color-text-primary); font-weight: 500; }
  .tc-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .tc-actions button { min-height: 44px; padding: 0 18px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-primary); font: 500 13px var(--font-sans); cursor: pointer; transition: all 160ms; }
  .tc-actions button:hover { border-color: var(--color-border-strong); }
  .tc-actions .primary { border-color: var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }

  .tc-signature { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(24px, 4vw, 60px); align-items: end; margin-top: 22px; padding-bottom: clamp(26px, 3vw, 40px); border-bottom: 1px solid var(--color-border-subtle); }
  .tc-sig-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .tc-sig-strip button { padding: 0; border: 0; background: var(--color-surface-raised); aspect-ratio: 1; overflow: hidden; border-radius: 4px; cursor: pointer; }
  .tc-sig-strip img { width: 100%; height: 100%; object-fit: cover; transition: transform 300ms var(--ease-out); }
  .tc-sig-strip button:hover img { transform: scale(1.05); }

  .tc-block { margin-top: clamp(34px, 4.4vw, 60px); min-width: 0; }
  .tc-block > header { display: flex; align-items: baseline; justify-content: space-between; gap: 18px; margin-bottom: 20px; }
  .tc-block h3 { margin: 0; color: var(--color-text-primary); font: 400 clamp(1.5rem, 2.2vw, 2.1rem) var(--font-display); letter-spacing: -.01em; }
  .tc-block > header p { margin: 0; color: var(--color-text-muted); font-size: 12.5px; text-align: right; }
  .tc-block h4 { margin: 28px 0 12px; color: var(--color-text-muted); font: 500 10px var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }

  .tc-core { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(14px, 1.8vw, 24px); }
  .tc-core button { min-width: 0; display: grid; gap: 10px; align-content: start; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
  .tc-core button.lead { grid-column: span 2; grid-row: span 2; }
  .tc-core img { width: 100%; aspect-ratio: 1; border-radius: var(--radius-sm); object-fit: cover; background: var(--color-surface-raised); transition: transform 320ms var(--ease-out); }
  .tc-core button:hover img { transform: scale(1.02); }
  .tc-core span { display: grid; gap: 3px; min-width: 0; }
  .tc-core strong { color: var(--color-text-primary); font: 400 1.15rem/1.15 var(--font-display); }
  .tc-core .lead strong { font-size: clamp(1.6rem, 2.4vw, 2.3rem); }
  .tc-core small { color: var(--color-text-secondary); font-size: 12px; }
  .tc-core em { color: var(--atmo-highlight); font: normal 10px var(--font-mono); letter-spacing: .03em; }

  .tc-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(28px, 5vw, 80px); }
  .tc-bars, .tc-pairs { margin: 0; padding: 0; list-style: none; display: grid; gap: 12px; }
  .tc-bars li { display: grid; grid-template-columns: minmax(96px, .5fr) minmax(0, 1fr) 24px; align-items: center; gap: 12px; }
  .tc-bar-name { color: var(--color-text-primary); font-size: 13.5px; }
  .tc-bar { height: 8px; border-radius: 2px; background: var(--color-border-subtle); overflow: hidden; }
  .tc-bar i { display: block; height: 100%; background: var(--atmo-highlight); border-radius: 2px; transition: width 500ms var(--ease-out); }
  .tc-bar-count { color: var(--color-text-muted); font: 11px var(--font-mono); text-align: right; }
  .tc-pairs li { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 14px; padding: 10px 0; border-top: 1px solid var(--color-border-subtle); }
  .tc-pair-art { display: flex; }
  .tc-pair-art img { width: 42px; height: 42px; border-radius: 4px; object-fit: cover; border: 2px solid var(--color-background); }
  .tc-pair-art img + img { margin-left: -12px; }
  .tc-pairs strong { display: block; color: var(--color-text-primary); font: 500 13.5px var(--font-sans); }
  .tc-pairs strong i { color: var(--color-text-muted); font-style: normal; }
  .tc-pairs small { color: var(--color-text-secondary); font-size: 12px; }

  .tc-eras { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 84px)); justify-content: start; gap: clamp(8px, 1.2vw, 16px); align-items: end; min-height: 220px; }
  .tc-era { display: grid; gap: 4px; justify-items: start; min-width: 0; }
  .tc-era-stack { position: relative; width: 100%; max-width: 92px; display: flex; flex-direction: column-reverse; gap: 3px; padding-bottom: 8px; border-bottom: 1px solid var(--color-border-strong); }
  .tc-era-stack button { padding: 0; border: 0; background: var(--color-surface-raised); aspect-ratio: 1; width: 100%; overflow: hidden; border-radius: 3px; cursor: pointer; }
  .tc-era-stack img { width: 100%; height: 100%; object-fit: cover; }
  .tc-era-more { color: var(--color-text-muted); font: 10px var(--font-mono); }
  .tc-era strong { margin-top: 6px; color: var(--color-text-primary); font: 400 1.2rem var(--font-display); }
  .tc-era small { color: var(--color-text-muted); font: 10px var(--font-mono); }

  .tc-unexpected { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: clamp(16px, 2vw, 28px); }
  .tc-unexpected article { padding-top: 18px; border-top: 1px solid var(--color-border); }
  .tc-link-art { display: grid; grid-template-columns: 1fr 28px 1fr; align-items: center; }
  .tc-link-art button { padding: 0; border: 0; background: var(--color-surface-raised); aspect-ratio: 1; overflow: hidden; border-radius: var(--radius-sm); cursor: pointer; }
  .tc-link-art img { width: 100%; height: 100%; object-fit: cover; }
  .tc-link-art span { height: 1px; background: var(--atmo-highlight); }
  .tc-link-names { margin: 14px 0 6px; color: var(--color-text-primary); font-size: 13.5px; line-height: 1.6; }
  .tc-link-names small { color: var(--color-text-muted); font: 10px var(--font-mono); }
  .tc-link-why { margin: 0; color: var(--color-text-secondary); font: 400 1.05rem/1.35 var(--font-display); }

  .tc-next { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(14px, 1.8vw, 24px); }

  @media (max-width: 900px) {
    .tc-signature, .tc-two { grid-template-columns: 1fr; }
    .tc-core, .tc-next { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tc-empty ol { grid-template-columns: 1fr; }
    .tc-block > header { flex-direction: column; gap: 4px; }
    .tc-block > header p { text-align: left; }
  }
  @media (prefers-reduced-motion: reduce) { .tc-bar i, .tc-core img, .tc-sig-strip img { transition: none; } }
</style>
