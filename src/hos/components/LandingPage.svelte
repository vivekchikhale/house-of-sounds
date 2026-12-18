<script>
  import Wordmark from './Wordmark.svelte';
  import AtmosphereBackdrop from './AtmosphereBackdrop.svelte';
  import AlbumCarousel3D from './AlbumCarousel3D.svelte';
  import EditorialSections from './EditorialSections.svelte';
  import { CATALOG_ALBUMS, FEATURED_ALBUMS } from '../data/albums.js';
  import { cover, magnetic, tilt, parallax } from '../lib/actions.js';

  let {
    archiveScope = 'device',
    featuredAlbums = [],
    selectedAlbum,
    activeAtmosphere,
    isAtmosphereLocked = false,
    surfaceMode = 'auto',
    activeTheme = null,
    autoPlay = true,
    reducedMotion = false,
    logs = {},
    picks = {},
    activity = [],
    fav = null,
    artistCards = [],
    recommendations = [],
    activeRoom = 'all',
    adjacentLive = [],
    adjacentLoading = false,
    adjacentError = '',
    tasteStats = null,
    tasteProfile = null,
    onSelectAlbum,
    onSetAtmosphere,
    onSetSurfaceMode = null,
    onSetAtmosphereMode = null,
    onToggleAutoPlay,
    onEnterPlatform,
    onOpenAlbum,
    onExploreAlbum = null,
    onOpenArtist,
    onToggleSaved,
    onOpenSearch,
    onPivotRoom = null,
    onLoadAdjacent = null,
    saved = {}
  } = $props();

  const surfaceOrder = ['auto', 'dark', 'light'];
  function cycleSurfaceMode() {
    const idx = surfaceOrder.indexOf(surfaceMode);
    const next = surfaceOrder[(idx + 1) % surfaceOrder.length];
    onSetSurfaceMode?.(next);
  }

  let scrollY = $state(0);
  let viewportH = $state(900);

  let nextFeaturedAlbum = $derived.by(() => {
    const idx = featuredAlbums.findIndex((a) => a.id === activeAtmosphere?.id);
    if (idx < 0 || featuredAlbums.length < 2) return null;
    return featuredAlbums[(idx + 1) % featuredAlbums.length];
  });

  let scrollFade = $derived(
    viewportH > 0 ? Math.min(1, Math.max(0, scrollY / (viewportH * 0.85))) : 0
  );

  const collageAlbums = [
    CATALOG_ALBUMS[3],
    CATALOG_ALBUMS[4],
    CATALOG_ALBUMS[6],
    CATALOG_ALBUMS[9],
    CATALOG_ALBUMS[12]
  ];

</script>

<svelte:window bind:scrollY bind:innerHeight={viewportH} />

<AtmosphereBackdrop
  album={activeAtmosphere}
  nextAlbum={nextFeaturedAlbum}
  {scrollFade}
/>

<div class="landing-root">
  <header class="landing-nav">
    <div class="nav-inner">
      <Wordmark />

      <div class="nav-right">
        {#if activeAtmosphere}
          <span class="nav-atmo-label" title="Active record room">
            <span class="atmo-indicator" aria-hidden="true"></span>
            <span class="atmo-name">{activeAtmosphere.title}</span>
          </span>
        {/if}
        {#if onSetSurfaceMode}
          <button
            type="button"
            class="nav-surface-btn"
            onclick={cycleSurfaceMode}
            aria-label={`Switch appearance mode (currently ${surfaceMode})`}
            title="Cycle Auto / Dark / Light appearance"
          >
            <span class="surface-dot" aria-hidden="true"></span>
            <span>{surfaceMode === 'light' ? 'Light' : surfaceMode === 'dark' ? 'Dark' : 'Auto'}</span>
          </button>
        {/if}
        <button
          type="button"
          class="nav-enter-btn"
          onclick={() => onEnterPlatform?.('discover')}
          use:magnetic={{ strength: 0.14, max: 5 }}
          aria-label="Enter House of Sounds"
        >
          <span class="enter-full">Enter House of Sounds</span>
          <span class="enter-short" aria-hidden="true">Enter</span>
          <span class="cta-arrow" aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  </header>

  <main>
    <section
      class="hero-stage"
      aria-label="House of Sounds introduction"
      style={`--hero-copy-shift: ${(-scrollFade * 5).toFixed(1)}px; --hero-art-shift: ${(8 + scrollFade * 11).toFixed(1)}px;`}
    >
      <div class="hero-grid">
        <div class="hero-copy">
          <span class="hero-eyebrow">Vol. 01 · Listening Archive</span>
          <h1 class="hero-headline">
            Music leaves<br />
            <em>a mark.</em>
          </h1>
          <p class="hero-description">Collect the records you play, keep a private listening diary, and trace what connects your taste.</p>
          <div class="hero-index" aria-label="Archive pillars">
            <button type="button" onclick={() => onEnterPlatform?.('discover')}>
              <span>01</span>
              <strong>Catalog</strong>
              <small>Search &amp; save</small>
            </button>
            <button type="button" onclick={() => onEnterPlatform?.('diary')}>
              <span>02</span>
              <strong>Journal</strong>
              <small>Ratings &amp; notes</small>
            </button>
            <button type="button" onclick={() => onEnterPlatform?.('dna')}>
              <span>03</span>
              <strong>Taste DNA</strong>
              <small>Archive links</small>
            </button>
          </div>
          <a class="hero-scroll-cue" href="#archive-band-title" aria-label="Scroll down to explore">
            <span class="scroll-cue-label">Scroll to explore the room</span>
            <span class="scroll-cue-arrow" aria-hidden="true">↓</span>
            <span class="scroll-cue-track" role="progressbar" aria-label="Hero scroll progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(scrollFade * 100)}>
              <i style={`--scroll-progress:${scrollFade}`}></i>
            </span>
          </a>
        </div>

        <div class="hero-carousel-col">
          <AlbumCarousel3D
            albums={featuredAlbums}
            selectedAlbumId={selectedAlbum?.id}
            atmosphereAlbumId={activeAtmosphere?.id}
            {isAtmosphereLocked}
            {autoPlay}
            {reducedMotion}
            {onSelectAlbum}
            {onSetAtmosphere}
            {onOpenAlbum}
            {onExploreAlbum}
            {onToggleAutoPlay}
          />
        </div>
      </div>

    </section>
  </main>
</div>

<section class="archive-band" aria-labelledby="archive-band-title">
  <span class="band-photo" aria-hidden="true">
    <img src="/images/editorial-listening-corner.jpg" alt="" loading="lazy" decoding="async" use:parallax={{ parent: true }} />
  </span>
  <div class="band-inner">
    <div class="band-art" style={`--band-shift:${(scrollFade * -18).toFixed(1)}px`}>
      <span class="band-vinyl" aria-hidden="true">
        <span class="vinyl-grooves"></span>
        <span class="vinyl-sheen"></span>
        <span class="vinyl-label">
          <b>H<i>o</i>S</b>
          <small>Side A · 33⅓</small>
        </span>
        <span class="vinyl-hole"></span>
      </span>
      {#each collageAlbums as album, index (album.id)}
        <button
          type="button"
          class={`band-cover band-${index + 1}`}
          onclick={() => onOpenAlbum?.(album)}
          aria-label={`Open ${album.title} by ${album.artist}`}
          data-cursor="view"
          data-cursor-label="Open"
          use:tilt
        >
          <img use:cover={album} alt="" loading="lazy" />
          <span class="band-cover-sheen" aria-hidden="true"></span>
        </button>
      {/each}
    </div>

    <div class="band-copy">
      <span class="hos-eyebrow">Listening, kept close</span>
      <h2 id="archive-band-title">A record is a room.</h2>
      <div class="band-actions">
        <button type="button" class="band-primary" onclick={() => onEnterPlatform('discover')}>
          Browse the collection <span aria-hidden="true">→</span>
        </button>
        <button type="button" class="hos-link" onclick={() => onEnterPlatform('diary')}>
          Open the diary
        </button>
      </div>
    </div>
  </div>
</section>

<div id="editorial-story">
  <EditorialSections
    {archiveScope}
    {logs}
    {picks}
    {activity}
    {fav}
    {activeAtmosphere}
    {artistCards}
    {recommendations}
    {activeRoom}
    {adjacentLive}
    {adjacentLoading}
    {adjacentError}
    {tasteStats}
    {tasteProfile}
    {saved}
    {onPivotRoom}
    {onLoadAdjacent}
    {onEnterPlatform}
    {onOpenAlbum}
    {onOpenArtist}
    {onOpenSearch}
  />
</div>

<footer class="landing-footer">
  <div class="footer-top">
    <div class="footer-brand">
      <Wordmark compact />
      <span class="footer-local">Local-first · no account required</span>
    </div>
    <div class="footer-cols">
      <div class="footer-col">
        <h3>Explore</h3>
        <button type="button" onclick={() => onEnterPlatform('discover')}>Discover</button>
        <button type="button" onclick={() => onEnterPlatform('trending')}>Charts</button>
        <button type="button" onclick={() => onEnterPlatform('wishlist')}>Saved</button>
      </div>
      <div class="footer-col">
        <h3>Keep</h3>
        <button type="button" onclick={() => onEnterPlatform('diary')}>Diary</button>
        <button type="button" onclick={() => onEnterPlatform('feed')}>Activity</button>
        <button type="button" onclick={() => onEnterPlatform('dna')}>Taste DNA</button>
      </div>
      <div class="footer-col">
        <h3>House</h3>
        <span>Curated catalog</span>
        <span>Apple Music charts</span>
        <span>Wikipedia artist notes</span>
      </div>
    </div>
  </div>
  <div class="footer-bottom">
    <span>© {new Date().getFullYear()} House of Sounds</span>
    <button type="button" onclick={() => window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })}>Back to top ↑</button>
  </div>
</footer>

<style>
  .landing-root {
    position: relative;
    z-index: 3;
    min-height: 100svh;
    width: 100%;
    overflow-x: clip;
  }

  .landing-nav {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 40;
    border-bottom: 1px solid var(--color-border-subtle);
    background: linear-gradient(180deg, color-mix(in srgb, var(--color-background) 78%, transparent), transparent);
    backdrop-filter: blur(10px);
  }

  .nav-inner {
    width: min(var(--container-max), 100%);
    margin: 0 auto;
    padding: 0 var(--gutter);
    height: 74px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }

  .nav-right {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .nav-atmo-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-sans);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .atmo-indicator {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--atmo-highlight);
    box-shadow: 0 0 12px var(--atmo-highlight);
    animation: hos-pulse 3.4s var(--ease-in-out) infinite;
    transition: background var(--dur-accent) var(--ease-in-out);
  }

  .cta-arrow {
    color: var(--atmo-highlight);
    transition:
      transform var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out);
  }

  .nav-surface-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 64%, transparent);
    backdrop-filter: blur(10px);
    color: var(--color-text-secondary);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    cursor: pointer;
    transition: border-color var(--dur-micro), color var(--dur-micro), background var(--dur-micro), transform 140ms var(--ease-out);
  }

  .nav-surface-btn:hover {
    border-color: var(--atmo-highlight);
    color: var(--color-text-primary);
    transform: translateY(-1px);
  }

  .surface-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--atmo-highlight);
  }

  .nav-enter-btn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 38px;
    padding: 0 16px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 78%, transparent);
    backdrop-filter: blur(12px);
    color: var(--color-text-primary);
    font-family: var(--font-sans);
    font-size: 12.5px;
    font-weight: 500;
    letter-spacing: -0.01em;
    cursor: pointer;
    transition:
      border-color var(--dur-micro) var(--ease-out),
      background var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .nav-enter-btn:hover {
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 28%, var(--color-surface));
    transform: translateY(-1px);
  }

  .nav-enter-btn:hover .cta-arrow {
    transform: translateX(3px);
  }

  .enter-short {
    display: none;
  }

  /* Hero */
  .hero-stage {
    width: 100%;
    min-height: clamp(660px, 90svh, 860px);
    margin: 0;
    padding: clamp(82px, 8.5svh, 104px) var(--gutter) clamp(30px, 4vw, 50px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    overflow-x: clip;
  }

  .hero-grid {
    width: 100%;
    max-width: 1540px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
    align-items: center;
    gap: clamp(20px, 3.2vw, 48px);
  }

  .hero-copy {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 620px;
    transform: translate3d(0, var(--hero-copy-shift, 0px), 0);
    animation: hero-copy-in 760ms var(--ease-out) both;
  }

  .hero-eyebrow {
    display: block;
    margin-bottom: clamp(18px, 2.4vw, 30px);
    color: var(--atmo-highlight);
    font: 500 10px/1.4 var(--font-mono);
    letter-spacing: .16em;
    text-transform: uppercase;
  }

  .hero-description {
    max-width: 36ch;
    margin: clamp(20px, 2.3vw, 28px) 0 0;
    color: var(--color-text-secondary);
    font-size: clamp(15px, 1.2vw, 17px);
    line-height: 1.55;
    text-wrap: pretty;
  }

  .hero-index {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    width: min(100%, 490px);
    margin-top: 26px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .hero-index button {
    display: grid;
    gap: 3px;
    min-width: 0;
    padding: 4px 0;
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: transform 200ms var(--ease-out), opacity 180ms var(--ease-out);
  }

  .hero-index button:hover {
    transform: translateY(-2px);
  }

  .hero-index span {
    color: var(--atmo-highlight);
    font: 500 9px/1 var(--font-mono);
    letter-spacing: 0.12em;
  }

  .hero-index strong {
    color: var(--atmo-headline);
    font: 400 17px/1.15 var(--font-display);
    transition: color var(--dur-micro);
  }

  .hero-index button:hover strong {
    color: var(--atmo-highlight);
  }

  .hero-index small {
    color: var(--color-text-muted);
    font: 400 10px/1.3 var(--font-sans);
  }

  .hero-scroll-cue {
    width: fit-content;
    max-width: 100%;
    display: grid;
    grid-template-columns: auto auto;
    align-items: center;
    column-gap: 12px;
    row-gap: 12px;
    margin-top: clamp(24px, 3vw, 36px);
    color: var(--color-text-muted);
    text-decoration: none;
    font: 500 9px/1.4 var(--font-mono);
    letter-spacing: .12em;
    text-transform: uppercase;
    transition: color var(--dur-micro) var(--ease-out);
  }

  .hero-scroll-cue:hover,
  .hero-scroll-cue:focus-visible { color: var(--color-text-primary); }
  .scroll-cue-arrow { color: var(--atmo-highlight); font-size: 17px; line-height: 1; transition: transform var(--dur-micro) var(--ease-out); }
  .hero-scroll-cue:hover .scroll-cue-arrow { transform: translateY(3px); }
  .scroll-cue-track { grid-column: 1 / -1; height: 1px; overflow: hidden; background: color-mix(in srgb, var(--color-text-primary) 18%, transparent); }
  .scroll-cue-track i { display: block; width: 100%; height: 100%; background: var(--atmo-highlight); transform: scaleX(var(--scroll-progress, 0)); transform-origin: left; transition: transform 180ms linear, background var(--dur-accent) var(--ease-out); }

  #archive-band-title { scroll-margin-top: 24px; }

  @keyframes hero-copy-in {
    from { opacity: 0; transform: translate3d(0, 14px, 0); }
    to { opacity: 1; transform: translate3d(0, var(--hero-copy-shift, 0px), 0); }
  }

  .hero-carousel-col {
    min-width: 0;
    transform: translate3d(0, var(--hero-art-shift, 8px), 0);
    animation: hero-art-in 920ms var(--ease-out) 80ms both;
  }

  @keyframes hero-art-in {
    from { opacity: 0; transform: translate3d(16px, 18px, 0) scale(0.985); }
    to { opacity: 1; transform: translate3d(0, var(--hero-art-shift, 8px), 0) scale(1); }
  }

  .carousel-caption {
    position: relative;
    display: grid;
    gap: 5px;
    width: min(452px, 100%);
    margin: 0 auto 10px;
    padding: 0 4px;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  .carousel-caption-title { color: var(--color-text-primary); font-size: 10px; }
  .carousel-caption-note { color: var(--color-text-muted); font-size: 8px; letter-spacing: .07em; text-transform: none; }
  .carousel-caption-count { position: absolute; right: 4px; top: 0; color: var(--atmo-highlight); font-size: 8px; }

  .kicker-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 14%, transparent);
  }

  .hero-headline {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(3.5rem, 6.4vw, 6.8rem);
    font-weight: 400;
    line-height: 0.87;
    letter-spacing: -0.045em;
    color: var(--atmo-headline);
    text-wrap: balance;
    transition: color var(--dur-type) var(--ease-in-out);
  }

  .hero-headline em {
    font-style: italic;
    color: var(--atmo-highlight);
    transition: color var(--dur-type) var(--ease-in-out);
  }

  /* Archive collage band */
  .archive-band {
    position: relative;
    z-index: 4;
    padding: clamp(54px, 8vw, 110px) var(--gutter);
    background:
      radial-gradient(ellipse 46% 60% at 82% 30%, color-mix(in srgb, var(--atmo-glow) 66%, transparent), transparent 70%),
      linear-gradient(180deg, var(--color-background) 0%, color-mix(in srgb, var(--atmo-secondary) 24%, var(--color-background)) 100%);
    border-bottom: 1px solid var(--color-border-subtle);
    overflow: hidden;
  }

  .band-inner {
    width: min(var(--container-wide), 100%);
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    align-items: center;
    gap: clamp(28px, 5vw, 80px);
  }

  .band-art {
    position: relative;
    min-height: clamp(320px, 38vw, 500px);
    transform: translate3d(0, var(--band-shift, 0px), 0);
  }

  .band-cover {
    position: absolute;
    width: clamp(120px, 17vw, 208px);
    aspect-ratio: 1;
    padding: 4px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(12, 11, 13, 0.6);
    box-shadow: 0 26px 60px rgba(0, 0, 0, 0.5);
    transition: transform 700ms var(--ease-out);
  }

  .band-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: saturate(0.94) contrast(1.03);
  }

  .band-1 {
    left: 2%;
    top: 6%;
    transform: rotate(-7deg);
    z-index: 3;
  }

  .band-2 {
    left: 27%;
    top: 0;
    transform: rotate(4deg);
    z-index: 4;
  }

  .band-3 {
    left: 14%;
    top: 35%;
    transform: rotate(-2deg);
    z-index: 5;
  }

  .band-4 {
    left: 44%;
    top: 28%;
    transform: rotate(8deg);
    z-index: 4;
  }

  .band-5 {
    left: 58%;
    top: 56%;
    transform: rotate(-5deg);
    z-index: 3;
    width: clamp(100px, 13vw, 160px);
  }

  .band-art:hover .band-1 { transform: rotate(-10deg) translate(-6px, -4px); }
  .band-art:hover .band-2 { transform: rotate(7deg) translate(4px, -8px); }
  .band-art:hover .band-3 { transform: rotate(-1deg) translateY(-6px); }
  .band-art:hover .band-4 { transform: rotate(11deg) translate(6px, 4px); }
  .band-art:hover .band-5 { transform: rotate(-8deg) translateY(6px); }

  .band-stamp {
    position: absolute;
    right: 4%;
    bottom: 8%;
    z-index: 6;
    display: grid;
    place-items: center;
    width: clamp(78px, 8vw, 108px);
    aspect-ratio: 1;
    border: 1px solid var(--atmo-border);
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-background) 58%, transparent);
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: clamp(1.4rem, 2vw, 2rem);
    backdrop-filter: blur(8px);
    transform: rotate(-8deg);
    animation: hos-float 9s var(--ease-in-out) infinite;
  }

  .band-stamp span {
    color: var(--atmo-highlight);
    font-style: italic;
  }

  .band-ring {
    position: absolute;
    left: 0;
    bottom: 0;
    z-index: 1;
    width: clamp(190px, 24vw, 300px);
    aspect-ratio: 1;
    border: 1px dashed color-mix(in srgb, var(--atmo-highlight) 28%, transparent);
    border-radius: 50%;
    animation: hos-spin-slow 60s linear infinite;
  }

  .band-copy h2 {
    margin: 14px 0 0;
    font-family: var(--font-display);
    font-size: var(--text-3xl);
    font-weight: 400;
    line-height: 0.98;
    letter-spacing: -0.035em;
    color: var(--atmo-headline);
  }

  .band-actions {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    margin-top: 26px;
  }

  .band-primary {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 12px 20px;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 13px;
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro), transform var(--dur-micro);
  }

  .band-primary:hover {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    transform: translateY(-1px);
  }

  .band-meta {
    display: flex;
    align-items: center;
    gap: 8px 16px;
    flex-wrap: wrap;
    margin-top: 34px;
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .band-meta-end {
    margin-left: auto;
    color: var(--atmo-highlight);
  }

  /* Footer */
  /* ---- Design pass 2: archive band depth, vinyl and conveyor ---- */
  .band-art {
    perspective: 1200px;
  }

  .band-art .band-cover {
    --r: 0deg;
    padding: 4px;
    cursor: pointer;
    transform: rotate(var(--r));
    transform-style: preserve-3d;
    transition:
      transform 620ms cubic-bezier(0.22, 1.18, 0.36, 1),
      box-shadow 620ms var(--ease-out),
      border-color 300ms var(--ease-out);
    will-change: transform;
  }

  .band-art .band-1 { --r: -7deg; }
  .band-art .band-2 { --r: 4deg; }
  .band-art .band-3 { --r: -2deg; }
  .band-art .band-4 { --r: 8deg; }
  .band-art .band-5 { --r: -5deg; }

  .band-art:hover .band-cover {
    transform: rotate(var(--r));
  }

  .band-art .band-cover:hover,
  .band-art .band-cover:focus-visible {
    z-index: 9;
    border-color: color-mix(in srgb, var(--atmo-highlight) 60%, transparent);
    box-shadow:
      0 60px 90px rgba(0, 0, 0, 0.62),
      0 18px 30px rgba(0, 0, 0, 0.4);
    transform: rotate(calc(var(--r) * 0.25)) translate3d(0, -18px, 120px) scale(1.14)
      rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  }

  .band-cover img {
    transition: transform 700ms var(--ease-out), filter 400ms var(--ease-out);
  }

  .band-cover:hover img,
  .band-cover:focus-visible img {
    filter: saturate(1.06) contrast(1.05);
  }

  .band-cover-sheen {
    position: absolute;
    inset: 4px;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(circle at var(--mx, 50%) var(--my, 30%), rgba(255, 255, 255, 0.26), transparent 55%);
    transition: opacity 300ms var(--ease-out);
  }

  .band-cover:hover .band-cover-sheen {
    opacity: 1;
  }

  .band-vinyl {
    position: absolute;
    left: 52%;
    top: -6%;
    z-index: 2;
    width: clamp(190px, 23vw, 310px);
    aspect-ratio: 1;
    border-radius: 50%;
    box-shadow:
      0 34px 70px rgba(0, 0, 0, 0.62),
      inset 0 0 0 1px rgba(255, 255, 255, 0.07),
      inset 0 0 0 5px #0a0909;
  }

  .vinyl-grooves,
  .vinyl-sheen {
    position: absolute;
    inset: 0;
    border-radius: 50%;
  }

  .vinyl-grooves {
    background:
      radial-gradient(circle, transparent 0 39%, rgba(0, 0, 0, 0.5) 39.4% 40.6%, transparent 41%),
      radial-gradient(circle, transparent 0 57%, rgba(0, 0, 0, 0.45) 57.3% 58.2%, transparent 58.6%),
      repeating-radial-gradient(circle, #0b0a0a 0 1px, #1d1a19 1.4px 2.6px);
  }

  .vinyl-sheen {
    background: conic-gradient(
      from 28deg,
      transparent 0 6%,
      rgba(255, 244, 230, 0.2) 11%,
      transparent 17% 48%,
      rgba(255, 244, 230, 0.13) 56%,
      transparent 63% 100%
    );
    mix-blend-mode: screen;
  }

  .vinyl-label {
    position: absolute;
    inset: 33%;
    display: grid;
    place-content: center;
    gap: 3px;
    border-radius: 50%;
    background:
      radial-gradient(circle at 35% 28%, color-mix(in srgb, var(--atmo-highlight) 70%, #fff 6%), var(--atmo-dominant) 62%, color-mix(in srgb, var(--atmo-dominant) 60%, #000) 100%);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5), inset 0 0 0 3px rgba(0, 0, 0, 0.14);
    color: var(--atmo-on-accent);
    text-align: center;
    animation: hos-spin-slow 16s linear infinite;
    transition: background var(--dur-backdrop) var(--ease-in-out);
  }

  .vinyl-label b {
    font-family: var(--font-display);
    font-size: clamp(1rem, 1.7vw, 1.55rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.02em;
  }

  .vinyl-label i {
    font-style: italic;
    opacity: 0.8;
  }

  .vinyl-label small {
    font-family: var(--font-mono);
    font-size: clamp(5px, 0.55vw, 7.5px);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    opacity: 0.82;
  }

  .vinyl-hole {
    position: absolute;
    inset: 48.4%;
    border-radius: 50%;
    background: var(--color-background);
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.8);
  }

  .band-copy .band-actions {
    margin-top: 30px;
  }

  @media (max-width: 860px) {
    .band-vinyl {
      left: 48%;
      top: 2%;
      width: clamp(150px, 40vw, 230px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .vinyl-label {
      animation: none;
    }

    .band-art .band-cover:hover,
    .band-art .band-cover:focus-visible {
      transform: rotate(var(--r)) scale(1.04);
    }
  }

  .landing-footer {
    position: relative;
    z-index: 4;
    border-top: 1px solid var(--color-border-subtle);
    background: color-mix(in srgb, var(--color-background) 94%, var(--atmo-secondary));
  }

  .footer-top {
    width: min(var(--container-wide), 100%);
    margin: 0 auto;
    padding: clamp(38px, 5vw, 64px) var(--gutter) 34px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    gap: clamp(28px, 5vw, 80px);
  }

  .footer-local {
    display: inline-block;
    margin-top: 18px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .footer-cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 24px;
  }

  .footer-col {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 9px;
  }

  .footer-col h3 {
    margin: 0 0 4px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    font-weight: 400;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .footer-col button,
  .footer-col span {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
    transition: color var(--dur-micro);
  }

  .footer-col span {
    cursor: default;
  }

  .footer-col button:hover {
    color: var(--atmo-highlight);
  }

  .footer-bottom {
    width: min(var(--container-wide), 100%);
    margin: 0 auto;
    padding: 16px var(--gutter) 22px;
    border-top: 1px solid var(--color-border-subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .footer-bottom button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    font: inherit;
    cursor: pointer;
  }

  @media (max-width: 1080px) {
    .hero-grid {
      grid-template-columns: minmax(0, 0.93fr) minmax(0, 1.07fr);
      gap: 18px;
    }

    .hero-headline {
      font-size: clamp(3.2rem, 6vw, 4.7rem);
    }
  }

  @media (max-width: 960px) {
    .hero-stage {
      min-height: 0;
      padding: 90px var(--gutter) 34px;
    }

    .hero-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      align-content: center;
    }

    .hero-copy {
      max-width: 100%;
      min-width: 0;
    }

    .hero-description { max-width: 55ch; }
    .hero-scroll-cue { margin-top: 20px; }

    .hero-carousel-col {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      margin: 0 auto;
      transform: none;
    }

    .nav-atmo-label {
      display: none;
    }

    .band-inner {
      grid-template-columns: 1fr;
    }

    .band-art {
      min-height: 330px;
      max-width: 520px;
      order: 2;
    }

    .band-copy {
      order: 1;
    }

    .footer-top {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 600px) {
    .nav-inner {
      height: 64px;
      padding-inline: 20px;
    }

    .nav-right {
      gap: 10px;
    }

    .hero-stage {
      min-height: 0;
      padding: 82px 20px 28px;
    }

    .hero-headline {
      font-size: clamp(3rem, 12.4vw, 4.4rem);
      line-height: 0.87;
    }

    .hero-eyebrow { margin-bottom: 14px; font-size: 8px; }
    .hero-description { max-width: 36ch; margin-top: 16px; font-size: 13.5px; }
    .hero-index {
      width: 100%;
      gap: 10px;
      margin-top: 18px;
      padding-top: 12px;
    }
    .hero-index strong { font-size: 14.5px; }
    .hero-index small { font-size: 9px; }
    .hero-scroll-cue { margin-top: 16px; font-size: 8px; }
    .enter-full { display: none; }
    .enter-short { display: inline; }
    .nav-surface-btn { min-height: 32px; padding: 0 9px; font-size: 9.5px; }
    .nav-enter-btn { min-height: 34px; padding: 0 13px; font-size: 12px; gap: 7px; }

    .carousel-caption {
      font-size: 7.5px;
    }

    .archive-band {
      padding: 44px 20px 54px;
    }

    .band-art {
      min-height: 290px;
    }

    .band-cover {
      width: 116px;
    }

    .band-5 {
      width: 96px;
    }

    .band-meta-end {
      margin-left: 0;
    }

    .footer-cols {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
    }
  }

  @media (max-height: 740px) and (max-width: 600px) {
    .hero-stage {
      padding-top: 72px;
    }

  }

  @media (prefers-reduced-motion: reduce) {
    .hero-copy,
    .hero-carousel-col,
    .band-art {
      transform: none;
      animation: none;
    }

    .band-stamp,
    .atmo-indicator {
      animation: none;
    }
  }

  /* ---- Design pass 3: listening-room photograph behind the archive band ---- */
  .band-photo {
    position: absolute;
    inset: 0 0 0 38%;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    mask-image: linear-gradient(90deg, transparent 0%, #000 46%, #000 100%);
  }

  .band-photo img {
    position: absolute;
    inset: -8% 0;
    width: 100%;
    height: 116%;
    object-fit: cover;
    opacity: 0.42;
    filter: saturate(0.8) contrast(1.05);
    translate: 0 calc(var(--sp, 0) * 34px);
  }

  .band-photo::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg, var(--color-background) 0%, transparent 22%, transparent 74%, var(--color-background) 100%),
      color-mix(in srgb, var(--atmo-secondary) 34%, transparent);
  }

  .band-inner {
    position: relative;
    z-index: 1;
  }

  @media (max-width: 860px) {
    .band-photo {
      inset: 0;
      mask-image: none;
    }

    .band-photo img {
      opacity: 0.24;
    }
  }
</style>
