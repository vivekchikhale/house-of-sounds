<script>
  import { resolveCoverUrl } from '../data/albums.js';

  let { album, nextAlbum = null, scrollFade = 0 } = $props();

  let currentSrc = $state('');
  let prevSrc = $state('');
  let fadingIn = $state(false);
  let lastId = null;

  $effect(() => {
    const nextUrl = resolveCoverUrl(album);
    if (!currentSrc) {
      currentSrc = nextUrl;
      lastId = album?.id ?? null;
      return;
    }
    if (album?.id !== lastId && nextUrl !== currentSrc) {
      prevSrc = currentSrc;
      currentSrc = nextUrl;
      lastId = album?.id ?? null;
      fadingIn = false;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fadingIn = true;
        });
      });
    }
  });

  // Preload only the next likely transition asset
  $effect(() => {
    if (!nextAlbum || typeof Image === 'undefined') return;
    const pre = new Image();
    pre.src = resolveCoverUrl(nextAlbum);
  });

  let containerOpacity = $derived(Math.max(0.06, 1 - scrollFade * 0.94));
</script>

<div
  class="atmo-backdrop"
  aria-hidden="true"
  style={`opacity: ${containerOpacity.toFixed(3)}; --parallax-y: ${(scrollFade * 48).toFixed(1)}px;`}
>
  {#if prevSrc}
    <img class="atmo-image prev" src={prevSrc} alt="" decoding="async" />
  {/if}
  {#if currentSrc}
    <img
      class="atmo-image current"
      class:visible={fadingIn || !prevSrc}
      src={currentSrc}
      alt=""
      fetchpriority="high"
      decoding="async"
    />
  {/if}

  <div class="atmo-scrim"></div>
  <div class="atmo-vignette"></div>
  <div class="atmo-ambient-glow"></div>
</div>

<style>
  .atmo-backdrop {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
    background-color: var(--color-background);
    will-change: opacity;
  }

  .atmo-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 32%;
    filter: saturate(0.92) contrast(1.04) brightness(0.62);
    transform: translate3d(0, var(--parallax-y, 0px), 0) scale(1.07);
    transition: filter var(--dur-backdrop) var(--ease-in-out);
  }

  .atmo-image.prev {
    z-index: 1;
    opacity: 1;
  }

  .atmo-image.current {
    z-index: 2;
    opacity: 0;
    transition: opacity 1150ms var(--ease-in-out);
  }

  .atmo-image.current.visible {
    opacity: 1;
  }

  :global(html[data-surface-mode='light']) .atmo-image {
    filter: saturate(0.7) contrast(0.95) brightness(0.92);
    opacity: 0.24 !important;
  }

  /* Controlled tonal darkening for typography contrast without obscuring artwork */
  .atmo-scrim {
    position: absolute;
    inset: 0;
    z-index: 3;
    background:
      linear-gradient(
        180deg,
        var(--atmo-scrim) 0%,
        color-mix(in srgb, var(--atmo-scrim) 60%, transparent) 38%,
        color-mix(in srgb, var(--atmo-scrim) 78%, transparent) 72%,
        var(--color-background) 100%
      ),
      linear-gradient(
        90deg,
        var(--atmo-tint) 0%,
        color-mix(in srgb, var(--atmo-scrim) 50%, transparent) 52%,
        color-mix(in srgb, var(--atmo-scrim) 82%, transparent) 100%
      );
    transition: background var(--dur-backdrop) var(--ease-in-out);
  }

  /* Restrained vignette */
  .atmo-vignette {
    position: absolute;
    inset: 0;
    z-index: 4;
    background: radial-gradient(
      ellipse 82% 76% at 58% 48%,
      transparent 30%,
      color-mix(in srgb, var(--color-background) 78%, transparent) 100%
    );
  }

  /* Contextual album colour wash */
  .atmo-ambient-glow {
    position: absolute;
    inset: 0;
    z-index: 5;
    background: radial-gradient(
      circle 58vw at 26% 62%,
      var(--atmo-glow),
      transparent 70%
    );
    transition: background var(--dur-backdrop) var(--ease-in-out);
  }

  @media (prefers-reduced-motion: reduce) {
    .atmo-image {
      transform: none;
    }

    .atmo-image.current {
      transition: opacity 250ms ease;
    }
  }
</style>
