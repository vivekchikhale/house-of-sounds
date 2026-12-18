<script>
  import { cover, reveal } from '../lib/actions.js';
  import { LISTENING_ROOMS } from '../data/editorial.js';

  let {
    items = [],
    profile = null,
    activeRoom = 'all',
    adjacentLive = [],
    adjacentLoading = false,
    adjacentError = '',
    title = 'More to discover',
    eyebrow = 'For you',
    note = 'Unseen records closest to the threads already in your diary.',
    onPivotRoom = null,
    onLoadAdjacent = null,
    onOpenAlbum,
    onOpenArtist,
    onOpenAll = null
  } = $props();

  let coldStart = $derived(!profile || profile.coldStart);
  let threads = $derived(profile?.topGenres?.slice(0, 3).map((g) => g.name) || []);
  let visibleItems = $derived(items.slice(0, 4));
</script>

<section class="rec" aria-label={title}>
  <header class="rec-head">
    <div class="rec-head-copy">
      <span class="hos-eyebrow">{coldStart ? 'A place to start' : eyebrow}</span>
      <h2>{coldStart ? 'A few records to start with.' : title}</h2>
      {#if note && !coldStart}<p>{note}</p>{/if}
    </div>
    <div class="rec-head-side">
      {#if threads.length}
        <div class="threads" aria-label="Taste threads">
          {#each threads as thread}
            <span>{thread}</span>
          {/each}
        </div>
      {/if}
      {#if onOpenAll}
        <button type="button" class="hos-pill" onclick={onOpenAll}>
          Full collection <span aria-hidden="true">→</span>
        </button>
      {/if}
    </div>
  </header>

  {#if onPivotRoom}
    <div class="rec-tuner" role="toolbar" aria-label="Pivot discovery mood">
      <div class="tuner-pills">
        <button
          type="button"
          class:active={activeRoom === 'all'}
          aria-pressed={activeRoom === 'all'}
          onclick={() => onPivotRoom('all')}
        >
          In your orbit
        </button>
        {#each LISTENING_ROOMS as room (room.id)}
          <button
            type="button"
            class:active={activeRoom === room.id}
            aria-pressed={activeRoom === room.id}
            style={`--room-accent:${room.accent}`}
            onclick={() => onPivotRoom(room.id)}
          >
            <i aria-hidden="true"></i>{room.title}
          </button>
        {/each}
      </div>

      {#if onLoadAdjacent}
        <button
          type="button"
          class="tuner-live"
          onclick={onLoadAdjacent}
          disabled={adjacentLoading}
          aria-busy={adjacentLoading}
        >
          {adjacentLoading
            ? 'Searching Apple Music…'
            : adjacentLive.length
              ? 'Refresh live matches'
              : adjacentError
                ? 'Try live search again'
                : 'Find live matches ↗'}
        </button>
      {/if}
    </div>
  {/if}

  {#if adjacentError && !adjacentLive.length}
    <p class="adjacent-status" role="status">{adjacentError}</p>
  {/if}

  <div class="rec-rail">
    {#each visibleItems as item, index (item.album.id)}
      <article class="rec-card" style={`--stagger:${index % 5}`} use:reveal>
        <button
          type="button"
          class="rec-art"
          onclick={() => onOpenAlbum?.(item.album)}
          aria-label={`Open ${item.album.title} by ${item.album.artist}`}
          data-cursor="view"
          data-cursor-label="Open"
        >
          <img use:cover={item.album} alt="" loading="lazy" />
          <span class="rec-shade"></span>
          <span class="rec-index">{String(index + 1).padStart(2, '0')}</span>
        </button>

        <div class="rec-body">
          <span class="rec-reason">{item.reasons.join(' · ')}</span>
          <button
            type="button"
            class="rec-title"
            onclick={() => onOpenAlbum?.(item.album)}
          >
            {item.album.title}
          </button>
          <div class="rec-meta">
            <button type="button" onclick={() => onOpenArtist?.(item.album.artist)}>
              {item.album.artist}
            </button>
            <span>{item.album.year}</span>
            <span class="rec-genre">{item.album.genre}</span>
          </div>
          <div class="rec-actions">
            <button
              type="button"
              class="rec-open"
              onclick={() => onOpenAlbum?.(item.album)}
            >
              Open record <span aria-hidden="true">↗</span>
            </button>
            {#if item.revisit}
              <span class="rec-flag">Revisit</span>
            {/if}
          </div>
        </div>
      </article>
    {/each}
  </div>

  {#if adjacentLive.length}
    <div class="adjacent-band">
      <div class="adjacent-head">
        <span class="hos-eyebrow">Adjacent frequencies · Apple Music</span>
        <span>Live matches from your archive signals</span>
      </div>
      <div class="adjacent-grid">
        {#each adjacentLive as item (item.id)}
          <button
            type="button"
            class="adjacent-card"
            onclick={() => onOpenAlbum?.(item)}
            data-cursor="view"
            data-cursor-label="Open"
          >
            <img use:cover={item} alt={`${item.title} by ${item.artist}`} loading="lazy" />
            <span class="adjacent-copy">
              <span class="adjacent-reason">{item.reason}</span>
              <strong>{item.title}</strong>
              <small>{item.artist}{item.year ? ` · ${item.year}` : ''}</small>
            </span>
            <span class="adjacent-arrow" aria-hidden="true">↗</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</section>

<style>
  .rec {
    position: relative;
  }

  .rec-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
    flex-wrap: wrap;
    margin-bottom: 24px;
  }

  .rec-head-copy h2 {
    margin: 10px 0 0;
    font-family: var(--font-display);
    font-size: clamp(1.85rem, 1.4rem + 1.6vw, 2.9rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.025em;
  }

  .rec-head-copy p {
    max-width: 50ch;
    margin: 10px 0 0;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.6;
  }

  .rec-head-side {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .threads {
    display: flex;
    gap: 5px;
  }

  .threads span {
    padding: 5px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .threads span:first-child {
    border-color: var(--atmo-border);
    color: var(--atmo-highlight);
  }

  .rec-tuner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 18px;
    padding: 10px 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 56%, transparent);
  }

  .tuner-pills {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .tuner-pills button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 7px 12px;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 11.5px;
    cursor: pointer;
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .tuner-pills button i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--room-accent, var(--atmo-highlight));
  }

  .tuner-pills button:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
  }

  .tuner-pills button.active {
    border-color: var(--atmo-border);
    background: color-mix(in srgb, var(--room-accent, var(--atmo-dominant)) 24%, var(--color-surface));
    color: var(--color-text-primary);
  }

  .tuner-live {
    min-height: 40px;
    padding: 6px 12px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro);
  }

  .tuner-live:hover:not(:disabled) {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  .tuner-live:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .adjacent-band {
    margin-top: 22px;
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .adjacent-status {
    margin: -6px 0 16px;
    padding: 10px 13px;
    border-left: 2px solid var(--atmo-highlight);
    background: color-mix(in srgb, var(--color-surface) 64%, transparent);
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .adjacent-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .adjacent-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  .adjacent-card {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) auto;
    align-items: center;
    gap: 11px;
    padding: 9px 11px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 64%, transparent);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--dur-micro), transform var(--dur-micro), background var(--dur-micro);
  }

  .adjacent-card:hover {
    border-color: var(--atmo-border);
    background: var(--color-surface);
    transform: translateY(-2px);
  }

  .adjacent-card img {
    width: 52px;
    height: 52px;
    border-radius: 4px;
    object-fit: cover;
  }

  .adjacent-copy {
    display: grid;
    min-width: 0;
    gap: 2px;
  }

  .adjacent-reason {
    overflow: hidden;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.06em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .adjacent-copy strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1rem;
    font-weight: 400;
    line-height: 1.08;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .adjacent-copy small {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: 9.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .adjacent-arrow {
    color: var(--color-text-muted);
    font-size: 12px;
  }

  .rec-rail {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(12px, 1.6vw, 22px);
  }

  .rec-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 62%, transparent);
    overflow: hidden;
    transition:
      transform 520ms var(--ease-out),
      border-color 300ms var(--ease-out),
      box-shadow 520ms var(--ease-out);
  }

  .rec-card:hover {
    transform: translateY(-5px);
    border-color: var(--atmo-border);
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.34);
  }

  .rec-art {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    background: var(--color-surface);
    cursor: pointer;
    overflow: hidden;
  }

  .rec-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 900ms var(--ease-out);
  }

  .rec-card:hover .rec-art img {
    transform: scale(1.05);
  }

  .rec-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(8, 7, 9, 0.25) 0%, transparent 35%, rgba(8, 7, 9, 0.78) 100%);
  }

  .rec-index {
    position: absolute;
    top: 11px;
    right: 12px;
    color: rgba(255, 255, 255, 0.65);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.1em;
  }

  .rec-body {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 13px 14px 14px;
  }

  .rec-reason {
    overflow: hidden;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.06em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .rec-title {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1.28rem;
    line-height: 1.05;
    text-align: left;
    cursor: pointer;
    transition: color var(--dur-micro);
  }

  .rec-title:hover {
    color: var(--atmo-highlight);
  }

  .rec-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    color: var(--color-text-muted);
    font-size: 10.5px;
  }

  .rec-meta button {
    overflow: hidden;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: 10.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .rec-meta button:hover {
    color: var(--atmo-highlight);
  }

  .rec-meta > span:first-of-type::before {
    content: '·';
    margin-right: 7px;
    color: var(--color-text-muted);
  }

  .rec-genre {
    margin-left: auto;
    padding: 2px 6px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .rec-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 7px;
    padding-top: 9px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .rec-open {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    cursor: pointer;
    transition: color var(--dur-micro);
  }

  .rec-open:hover {
    color: var(--atmo-highlight);
  }

  .rec-open span {
    transition: transform var(--dur-micro);
  }

  .rec-open:hover span {
    transform: translate(2px, -2px);
  }

  .rec-flag {
    margin-left: auto;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    text-transform: uppercase;
  }

  @media (max-width: 1080px) {
    .rec-rail,
    .adjacent-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 760px) {
    .adjacent-grid {
      grid-template-columns: 1fr;
    }

    .rec-rail {
      display: flex;
      overflow-x: auto;
      gap: 12px;
      padding-bottom: 18px;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
    }

    .rec-rail::-webkit-scrollbar {
      display: none;
    }

    .rec-card {
      flex: 0 0 72vw;
      max-width: 280px;
      scroll-snap-align: start;
    }

    .rec-card:nth-child(4) {
      display: flex;
    }

    .tuner-pills button,
    .tuner-live {
      min-height: 44px;
    }
  }
</style>
