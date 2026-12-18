<script>
  import { reveal, scrollLinked } from '../lib/actions.js';

  let {
    artists = [],
    fav = null,
    onOpenArtist,
    variant = 'full',
    label = 'Artist flashcards'
  } = $props();

  let railEl = $state();

  const initials = (name) =>
    name
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

</script>

<div class="artist-rail-wrap" class:compact={variant === 'compact'}>
  <div class="artist-rail" bind:this={railEl} use:scrollLinked={{ factor: 0.7 }} aria-label={label}>
    {#each artists as artist, index (artist.name)}
      <button
        type="button"
        class="artist-card"
        class:signature={fav?.name === artist.name}
        style={`--accent:${artist.accent};--glow:${artist.glow};--stagger:${index % 6}`}
        onclick={() => onOpenArtist?.(artist.name)}
        use:reveal
        data-cursor="view"
        data-cursor-label="Profile"
        aria-label={`Open ${artist.name} profile. ${artist.count} records in the catalog.`}
      >
        <span class="card-visual" aria-hidden="true">
          <span class="card-disc"></span>
          {#each artist.covers as src, coverIndex}
            <img
              class={`fan-cover fan-${coverIndex}`}
              {src}
              alt=""
              loading="lazy"
              onerror={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />
          {/each}
          <span class="visual-wash"></span>
          <span class="visual-grid"></span>
          <span class="monogram">{initials(artist.name)}</span>
          <span class="visual-top">
            <span class="record-count">{String(artist.count).padStart(2, '0')} {artist.count === 1 ? 'record' : 'records'}</span>
            {#if fav?.name === artist.name}
              <span class="signature-badge">Signature</span>
            {/if}
          </span>
          <span class="visual-bottom">
            <span class="visual-genre">{artist.genre} · {artist.span}</span>
          </span>
        </span>

        <span class="card-body">
          <span class="card-name">{artist.name}</span>
          <span class="card-foot">
            <span>{artist.count} {artist.count === 1 ? "record" : "records"}</span>
            <span class="card-cta">Profile <i aria-hidden="true">↗</i></span>
          </span>
        </span>
      </button>
    {/each}
  </div>
</div>

<style>
  .artist-rail-wrap {
    position: relative;
  }

  .artist-rail {
    display: flex;
    gap: 18px;
    overflow-x: auto;
    padding: 6px 2px 26px;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }

  .artist-rail::-webkit-scrollbar {
    display: none;
  }

  .artist-card {
    position: relative;
    flex: 0 0 clamp(240px, 23vw, 292px);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 78%, transparent);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    scroll-snap-align: start;
    transition:
      transform 520ms var(--ease-out),
      border-color 300ms var(--ease-out),
      box-shadow 520ms var(--ease-out);
  }

  .artist-card::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(
      60% 45% at 50% 0%,
      var(--glow),
      transparent 72%
    );
    opacity: 0;
    transition: opacity 420ms var(--ease-out);
    pointer-events: none;
  }

  .artist-card:hover,
  .artist-card:focus-visible {
    transform: translateY(-6px);
    border-color: color-mix(in srgb, var(--accent) 60%, var(--color-border));
    box-shadow: 0 26px 60px rgba(0, 0, 0, 0.42);
  }

  .artist-card:hover::after,
  .artist-card:focus-visible::after {
    opacity: 1;
  }

  .artist-card.signature {
    border-color: color-mix(in srgb, var(--accent) 70%, var(--color-border));
  }

  .card-visual {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1.06;
    overflow: hidden;
    background:
      radial-gradient(circle at 24% 18%, color-mix(in srgb, var(--accent) 60%, transparent), transparent 58%),
      linear-gradient(150deg, #16121a, #0b090c);
  }

  .card-disc {
    position: absolute;
    right: -14%;
    bottom: 6%;
    width: 58%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: repeating-radial-gradient(
      circle,
      rgba(255, 255, 255, 0.06) 0 1.5px,
      rgba(8, 7, 10, 0.92) 1.5px 4px
    );
    border: 1px solid rgba(255, 255, 255, 0.1);
    opacity: 0.72;
    transition: transform 680ms var(--ease-out);
  }

  .artist-card:hover .card-disc {
    transform: translateX(-8px) rotate(28deg);
  }

  .fan-cover {
    position: absolute;
    width: 62%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 16px 32px rgba(0, 0, 0, 0.5);
    transition: transform 620ms var(--ease-out), filter 620ms var(--ease-out);
    filter: saturate(0.9) contrast(1.03);
  }

  .fan-0 {
    right: 8%;
    top: 12%;
    z-index: 3;
    transform: rotate(6deg);
  }

  .fan-1 {
    left: 8%;
    top: 22%;
    z-index: 2;
    transform: rotate(-8deg) scale(0.9);
    opacity: 0.85;
  }

  .fan-2 {
    left: 30%;
    bottom: -12%;
    z-index: 1;
    transform: rotate(-2deg) scale(0.82);
    opacity: 0.55;
  }

  .artist-card:hover .fan-0 {
    transform: rotate(3deg) translateY(-5px) scale(1.04);
  }

  .artist-card:hover .fan-1 {
    transform: rotate(-12deg) translate(-4px, 4px) scale(0.94);
  }

  .artist-card:hover .fan-2 {
    transform: rotate(1deg) translateY(4px) scale(0.86);
  }

  .visual-wash {
    position: absolute;
    inset: 0;
    z-index: 3;
    background: linear-gradient(180deg, rgba(8, 7, 9, 0.06) 0%, rgba(8, 7, 9, 0.66) 100%);
    pointer-events: none;
  }

  .visual-grid {
    position: absolute;
    inset: 0;
    z-index: 3;
    opacity: 0.25;
    background-image:
      linear-gradient(to right, rgba(255, 255, 255, 0.1) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.1) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(circle at 50% 30%, #000, transparent 72%);
    pointer-events: none;
  }

  .monogram {
    position: absolute;
    z-index: 1;
    inset: 0;
    display: grid;
    place-items: center;
    color: color-mix(in srgb, var(--accent) 62%, #fff);
    font-family: var(--font-display);
    font-size: clamp(3.6rem, 6vw, 5rem);
    line-height: 1;
    letter-spacing: -0.04em;
    opacity: 0.5;
  }

  .visual-top,
  .visual-bottom {
    position: absolute;
    z-index: 4;
    left: 14px;
    right: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .visual-top {
    top: 12px;
  }

  .visual-bottom {
    bottom: 12px;
    align-items: flex-end;
    flex-direction: column;
    gap: 3px;
  }

  .record-count,
  .signature-badge {
    padding: 3px 7px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: var(--radius-pill);
    background: rgba(10, 9, 11, 0.55);
    color: rgba(255, 255, 255, 0.82);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    backdrop-filter: blur(6px);
  }

  .signature-badge {
    border-color: color-mix(in srgb, var(--accent) 70%, transparent);
    color: color-mix(in srgb, var(--accent) 40%, #fff);
  }

  .visual-line {
    color: rgba(255, 255, 255, 0.92);
    font-family: var(--font-display);
    font-size: 15px;
    font-style: italic;
    text-align: right;
  }

  .visual-genre {
    color: rgba(255, 255, 255, 0.62);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .card-body {
    position: relative;
    z-index: 2;
    display: grid;
    gap: 7px;
    padding: 13px 15px 15px;
  }

  .card-name {
    font-family: var(--font-display);
    font-size: clamp(1.22rem, 1.1rem + 0.3vw, 1.45rem);
    line-height: 1.05;
    letter-spacing: -0.015em;
  }

  .card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .card-cta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--atmo-highlight);
  }

  .card-cta i {
    font-style: normal;
    transition: transform var(--dur-micro) var(--ease-out);
  }

  .artist-card:hover .card-cta i {
    transform: translate(2px, -2px);
  }

  .compact .artist-rail {
    gap: 12px;
  }

  .compact .artist-card {
    flex-basis: clamp(196px, 18vw, 232px);
  }

  .compact .card-visual {
    aspect-ratio: 1.2;
  }

  .compact .card-name {
    font-size: 1.08rem;
  }

  @media (max-width: 760px) {
    .artist-card {
      flex-basis: 232px;
    }

    .artist-rail {
      padding-bottom: 18px;
    }

  }
</style>
