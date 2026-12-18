<script>
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import { cover, imageFallback } from '../lib/actions.js';

  let {
    artist = null,
    slide = $bindable(0),
    relTab = $bindable('All'),
    shownReleases = [],
    myPicks = [],
    fav = null,
    starred = [],
    artistDiary = [],
    artistDiaryMax = 1,
    onClose,
    onToggleFav,
    onSetPick,
    onToggleStar,
    onOpenAlbum
  } = $props();

  const isPick = (id) => myPicks.some((p) => p.id === id);
</script>

{#if artist}
  <div
    class="modal-backdrop"
    role="presentation"
    transition:fade={{ duration: 240 }}
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      class="artist-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${artist.name} profile`}
      in:fly={{ y: 28, duration: 580, easing: expoOut }}
    >
      <button type="button" class="modal-close" onclick={onClose} aria-label="Close">
        ×
      </button>

      {#if artist.loading}
        <div class="artist-loading">
          <p>{artist.name}</p>
          <span>Loading biography &amp; discography…</span>
        </div>
      {:else if artist.error}
        <div class="artist-loading">
          <p>{artist.error}</p>
        </div>
      {:else}
        <div class="artist-hero">
          {#if artist.images?.length}
            {#each artist.images as src, i}
              <div class="slide" class:on={i === slide}>
                <img
                  class="slide-bg"
                  {src}
                  alt=""
                  referrerpolicy="no-referrer"
                  onerror={(e) => imageFallback(e, artist.name)}
                />
                <img
                  class="slide-fg"
                  {src}
                  alt={i === 0 ? artist.name : ''}
                  referrerpolicy="no-referrer"
                  onerror={(e) => imageFallback(e, artist.name)}
                />
              </div>
            {/each}
          {:else if artist.catalogArt?.length}
            <div
              class="artist-hero-catalog"
              role="img"
              aria-label={`Album artwork from the House of Sounds catalog for ${artist.name}`}
            >
              <div class="catalog-art-wall" aria-hidden="true">
                {#each artist.catalogArt.slice(0, 3) as src}
                  <span class="catalog-art-tile">
                    <img {src} alt="" loading="lazy" />
                  </span>
                {/each}
              </div>
              <span class="catalog-art-label">Artwork from the House catalog</span>
            </div>
          {:else}
            <div class="artist-hero-empty" aria-label={`No artist photography available for ${artist.name}`}>
              <span>{artist.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}</span>
              <b>{artist.name}</b>
            </div>
          {/if}

          {#if artist.images.length > 1}
            <div class="dots">
              {#each artist.images as _, i}
                <button
                  type="button"
                  class:on={i === slide}
                  onclick={() => (slide = i)}
                  aria-label={`Show image ${i + 1}`}
                ></button>
              {/each}
            </div>
          {/if}
        </div>

        <div class="artist-body">
          <div class="artist-title">
            <h2>{artist.name}</h2>
            <div class="artist-actions">
              <button
                type="button"
                class="fav-btn"
                class:on={fav?.name === artist.name}
                onclick={onToggleFav}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill={fav?.name === artist.name ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
                </svg>
                {fav?.name === artist.name ? 'Signature artist' : 'Make signature artist'}
              </button>
              <a
                class="hos-link"
                href={`https://open.spotify.com/search/${encodeURIComponent(artist.name)}`}
                target="_blank"
                rel="noreferrer"
              >
                Spotify ↗
              </a>
            </div>
          </div>

          <div class="slots-wrap">
            <p class="card-title">
              Your top three <span class="slot-count">{myPicks.length}/3</span>
            </p>
            <div class="slots">
              {#each [0, 1, 2] as n}
                {#if myPicks[n]}
                  <div class="slot filled">
                    <img use:cover={myPicks[n]} alt="" />
                    <span><i>{n + 1}</i><b>{myPicks[n].title}</b></span>
                    <button
                      type="button"
                      onclick={() => onSetPick(myPicks[n])}
                      aria-label={`Remove ${myPicks[n].title}`}
                    >
                      ×
                    </button>
                  </div>
                {:else}
                  <div class="slot">
                    <span><i>{n + 1}</i><b>Open</b></span>
                  </div>
                {/if}
              {/each}
            </div>
          </div>

          <div class="artist-cols">
            <div>
              <p class="card-title">About {artist.name}</p>
              <p class="bio">
                {artist.bio || 'No sourced biography is available for this artist.'}
              </p>
              {#if artist.images?.length > 1}
                <div class="contact-sheet" aria-label="Artist portrait contact sheet">
                  {#each artist.images.slice(0, 4) as thumb, idx}
                    <button
                      type="button"
                      class="contact-frame"
                      class:active={slide === idx}
                      onclick={() => (slide = idx)}
                      aria-label={`Inspect frame ${idx + 1}`}
                    >
                      <img src={thumb} alt="" referrerpolicy="no-referrer" loading="lazy" />
                      <span>0{idx + 1}</span>
                    </button>
                  {/each}
                </div>
              {/if}
              {#if artist.bioSource}
                <a
                  class="hos-link bio-source"
                  href={artist.bioSource}
                  target="_blank"
                  rel="noreferrer"
                >
                  Source: Wikipedia ↗
                </a>
              {/if}
            </div>

            <div class="chart">
              <p class="card-title">
                Your highest-rated records <span class="demo">from your diary</span>
              </p>
              {#each artistDiary as entry (entry.album.id)}
                <div class="bar-line">
                  <span class="bl-title">{entry.album.title}</span>
                  <div class="bl-track">
                    <div style={`width:${(entry.rating / artistDiaryMax) * 100}%`}></div>
                  </div>
                  <em>{entry.rating}★</em>
                </div>
              {:else}
                <p class="bio">Log an album by {artist.name} to build your personal ranking.</p>
              {/each}
            </div>
          </div>

          <div class="rel-tabs">
            {#each ['All', 'Albums', 'EPs', 'Singles'] as t}
              <button
                type="button"
                class:on={relTab === t}
                onclick={() => (relTab = t)}
              >
                {t}
              </button>
            {/each}
            <span class="rel-count">{shownReleases.length}</span>
          </div>

          <div class="rel-grid">
            {#each shownReleases as r (r.id)}
              <div class="rel-card" class:picked={isPick(r.id)}>
                <button
                  type="button"
                  class="rel-cover"
                  onclick={() => onOpenAlbum(r)}
                  aria-label={`Open ${r.title}`}
                >
                  <img use:cover={r} alt="" loading="lazy" />
                  {#if isPick(r.id)}
                    <span class="pick-flag">
                      Pick {myPicks.findIndex((p) => p.id === r.id) + 1}
                    </span>
                  {/if}
                </button>
                <b>{r.title}</b>
                <span class="rel-meta">{r.type} · {r.year}</span>
                <div class="rel-actions">
                  <button
                    type="button"
                    class:on={starred.includes(r.id)}
                    onclick={() => onToggleStar(r.id)}
                    aria-label={starred.includes(r.id) ? 'Unstar' : 'Star'}
                  >
                    {starred.includes(r.id) ? '★' : '☆'}
                  </button>
                  <button
                    type="button"
                    class="pick-btn"
                    class:on={isPick(r.id)}
                    onclick={() => onSetPick(r)}
                  >
                    {isPick(r.id) ? 'In picks' : 'Add pick'}
                  </button>
                </div>
              </div>
            {:else}
              <p class="tr-msg">No releases in this category.</p>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    position: fixed;
    z-index: 120;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--color-background) 85%, transparent);
    backdrop-filter: blur(12px);
  }

  .modal-close {
    position: absolute;
    z-index: 6;
    top: 14px;
    right: 14px;
    width: 34px;
    height: 34px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: rgba(16, 16, 18, 0.85);
    color: var(--color-text-primary);
    font-size: 20px;
    cursor: pointer;
    transition: border-color var(--dur-micro), transform var(--dur-micro);
  }

  .modal-close:hover {
    border-color: var(--atmo-highlight);
    transform: rotate(90deg);
  }

  .contact-sheet {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
    margin-top: 14px;
  }

  .contact-frame {
    position: relative;
    aspect-ratio: 4 / 3;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: 4px;
    overflow: hidden;
    background: var(--color-background);
    cursor: pointer;
    opacity: 0.72;
    transition: opacity var(--dur-micro), border-color var(--dur-micro), transform var(--dur-micro);
  }

  .contact-frame:hover,
  .contact-frame.active {
    opacity: 1;
    border-color: var(--atmo-highlight);
    transform: translateY(-2px);
  }

  .contact-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .contact-frame span {
    position: absolute;
    left: 5px;
    bottom: 4px;
    padding: 1px 4px;
    border-radius: 2px;
    background: rgba(10, 9, 11, 0.76);
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 7px;
  }

  .artist-modal {
    position: relative;
    width: min(1160px, calc(100vw - 32px));
    max-height: min(92svh, 1000px);
    min-width: 0;
    overflow-x: hidden;
    overflow-y: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65);
  }

  .artist-loading {
    display: grid;
    place-items: center;
    gap: 8px;
    min-height: 260px;
    padding: 40px;
    text-align: center;
  }

  .artist-loading p {
    margin: 0;
    font: 400 28px var(--font-display);
  }

  .artist-loading span {
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  .artist-hero {
    position: relative;
    height: clamp(240px, 40vh, 380px);
    overflow: hidden;
    background: var(--color-background);
  }

  .artist-hero-empty {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 10px;
    padding: clamp(24px, 6vw, 72px);
    overflow: hidden;
    background: radial-gradient(ellipse at 78% 20%, color-mix(in srgb, var(--atmo-highlight) 18%, transparent), transparent 45%), linear-gradient(115deg, color-mix(in srgb, var(--atmo-dominant) 45%, var(--color-surface)), var(--color-background) 70%);
  }
  .artist-hero-empty span { color: color-mix(in srgb, var(--atmo-highlight) 46%, var(--color-text-primary)); font: 400 clamp(64px, 16vw, 180px)/.8 var(--font-display); }
  .artist-hero-empty b { position: relative; z-index: 1; color: var(--color-text-primary); font: 500 clamp(12px, 1.3vw, 16px) var(--font-mono); letter-spacing: .12em; text-transform: uppercase; }

  .artist-hero-catalog {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background:
      radial-gradient(ellipse 58% 76% at 55% 24%, color-mix(in srgb, var(--atmo-glow) 86%, transparent), transparent 74%),
      linear-gradient(120deg, var(--color-background), color-mix(in srgb, var(--color-surface) 82%, var(--atmo-secondary)));
  }

  .catalog-art-wall {
    position: absolute;
    inset: -18% -8%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: clamp(12px, 3.4vw, 54px);
    transform: rotate(-5deg);
    mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
  }

  .catalog-art-tile {
    position: relative;
    flex: 0 0 clamp(142px, 20vw, 258px);
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 5px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
    transform: rotate(-4deg);
  }

  .catalog-art-tile:first-child {
    transform: translateY(16px) rotate(-7deg);
  }

  .catalog-art-tile:nth-child(3) {
    transform: translateY(-15px) rotate(5deg);
  }

  .catalog-art-tile:nth-child(2) {
    z-index: 1;
    flex-basis: clamp(188px, 28vw, 346px);
    transform: translateY(0) rotate(2deg);
  }

  .catalog-art-tile:only-child {
    flex-basis: clamp(220px, 32vw, 370px);
    transform: rotate(2deg);
  }

  .catalog-art-tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .catalog-art-label {
    position: absolute;
    left: clamp(18px, 3vw, 38px);
    bottom: 16px;
    z-index: 2;
    padding: 5px 8px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: var(--radius-pill);
    background: rgba(12, 10, 12, 0.65);
    color: rgba(255, 255, 255, 0.82);
    font: 8px var(--font-mono);
    letter-spacing: .1em;
    text-transform: uppercase;
  }

  .slide {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    opacity: 0;
    transition: opacity 1.1s ease;
  }

  .slide.on {
    opacity: 1;
  }

  .slide-bg {
    position: absolute;
    inset: -30px;
    width: calc(100% + 60px);
    height: calc(100% + 60px);
    object-fit: cover;
    filter: blur(28px) brightness(0.45);
  }

  .slide-fg {
    position: relative;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .dots {
    position: absolute;
    z-index: 3;
    right: 20px;
    bottom: 14px;
    display: flex;
    gap: 6px;
  }

  .dots button {
    width: 20px;
    height: 3px;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.35);
    cursor: pointer;
  }

  .dots button.on {
    width: 32px;
    background: var(--atmo-highlight);
  }

  .artist-body {
    padding: clamp(20px, 3vw, 34px) clamp(18px, 3.2vw, 38px) 34px;
  }

  .artist-title {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 24px;
  }

  .artist-title h2 {
    min-width: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
    margin: 0;
    font: 400 clamp(2.2rem, 6vw, 4.4rem) / 0.95 var(--font-display);
    letter-spacing: -0.025em;
  }

  .artist-title { min-width: 0; }

  .artist-actions {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
  }

  .fav-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 16px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 13px;
    cursor: pointer;
  }

  .fav-btn.on {
    color: var(--atmo-on-accent);
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
  }

  .card-title {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .demo {
    margin-left: 8px;
    font: 11px var(--font-mono);
    color: var(--color-text-muted);
  }

  .slots-wrap {
    margin-bottom: 28px;
  }

  .slot-count {
    margin-left: 6px;
    color: var(--atmo-highlight);
    font: 12px var(--font-mono);
  }

  .slots {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 12px;
  }

  .slot {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 8px 34px 8px 8px;
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text-muted);
  }

  .slot.filled {
    border-style: solid;
    border-color: var(--atmo-border);
    background: var(--color-background);
  }

  .slot img {
    width: 48px;
    height: 48px;
    flex: none;
    border-radius: 4px;
    object-fit: cover;
  }

  .slot span {
    display: grid;
    min-width: 0;
    padding-left: 6px;
  }

  .slot.filled span {
    padding-left: 0;
  }

  .slot i {
    color: var(--atmo-highlight);
    font: 11px var(--font-mono);
    font-style: normal;
  }

  .slot b {
    overflow: hidden;
    font: 400 16px var(--font-display);
    color: var(--color-text-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .slot:not(.filled) b {
    color: var(--color-text-muted);
    font: 400 13px var(--font-sans);
  }

  .slot button {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 24px;
    height: 24px;
    border: 0;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
  }

  .artist-cols {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 34px;
    margin-bottom: 28px;
  }

  .bio {
    margin: 12px 0 0;
    color: var(--color-text-secondary);
    font-size: 14.5px;
    line-height: 1.7;
    display: -webkit-box;
    -webkit-line-clamp: 7;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .bio-source {
    margin-top: 10px;
  }

  .bar-line {
    display: grid;
    grid-template-columns: 110px 1fr 34px;
    gap: 10px;
    align-items: center;
    margin: 10px 0;
    font-size: 13px;
  }

  .bl-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-secondary);
  }

  .bl-track {
    height: 7px;
    border-radius: 7px;
    background: var(--color-background);
    overflow: hidden;
  }

  .bl-track div {
    height: 100%;
    background: var(--atmo-dominant);
  }

  .bar-line em {
    font: 12px var(--font-mono);
    font-style: normal;
    color: var(--color-text-secondary);
    text-align: right;
  }

  .rel-tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 18px;
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .rel-tabs button {
    padding: 8px 14px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 13px;
    cursor: pointer;
  }

  .rel-tabs button.on {
    color: var(--atmo-on-accent);
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
  }

  .rel-count {
    margin-left: auto;
    color: var(--color-text-muted);
    font: 12px var(--font-mono);
  }

  .rel-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 22px 16px;
  }

  .rel-card {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .rel-cover {
    position: relative;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: var(--color-background);
    aspect-ratio: 1;
    overflow: hidden;
    cursor: pointer;
  }

  .rel-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .rel-card.picked .rel-cover {
    border-color: var(--atmo-highlight);
  }

  .pick-flag {
    position: absolute;
    left: 6px;
    top: 6px;
    padding: 3px 7px;
    border-radius: 999px;
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font: 11px var(--font-mono);
  }

  .rel-card b {
    overflow: hidden;
    margin-top: 6px;
    font: 400 16.5px var(--font-display);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rel-meta {
    color: var(--color-text-secondary);
    font-size: 12.5px;
  }

  .rel-actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }

  .rel-actions button {
    height: 32px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12px;
    cursor: pointer;
  }

  .rel-actions button:first-child {
    width: 34px;
    font-size: 15px;
  }

  .rel-actions button.on {
    color: var(--atmo-highlight);
    border-color: var(--atmo-border);
  }

  .pick-btn {
    flex: 1;
    padding: 0 8px;
  }

  .pick-btn.on {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent) !important;
  }

  @media (max-width: 780px) {
    .catalog-art-wall { gap: 10px; }
    .catalog-art-tile { flex-basis: 30vw; }
    .catalog-art-tile:nth-child(2) { flex-basis: 40vw; }

    .artist-cols {
      grid-template-columns: 1fr;
    }

    .artist-body {
      padding: 18px;
    }

    .slots {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }

    .slot {
      min-width: 0;
      min-height: 78px;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 4px;
      padding: 8px 20px 8px 8px;
    }

    .slot img { width: 34px; height: 34px; }
    .slot b { max-width: 100%; font-size: 13px; }
    .slot i { font-size: 9px; }

    .artist-title {
      align-items: flex-start;
      flex-direction: column;
      gap: 14px;
    }
  }

  @media (max-width: 420px) {
    .modal-backdrop { padding: 8px; }
    .artist-modal { width: calc(100vw - 16px); max-height: 94svh; border-radius: 16px; }
    .artist-body { padding: 16px 13px 22px; }
    .artist-actions { gap: 12px; }
    .fav-btn { padding: 8px 10px; font-size: 11px; }
    .artist-hero { height: 220px; }
  }
</style>


