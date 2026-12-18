<script>
  import { fly, fade } from 'svelte/transition';
  import { loadJSON, storeJSON } from '../lib/storage.js';
  import { onDestroy } from 'svelte';
  import { resolveCoverUrl, albumPlaceholder } from '../data/albums.js';

  let {
    albums = [],
    selectedAlbumId,
    atmosphereAlbumId,
    isAtmosphereLocked = false,
    autoPlay = true,
    reducedMotion = false,
    onSelectAlbum,
    onSetAtmosphere,
    onOpenAlbum,
    onExploreAlbum = null,
    onToggleAutoPlay
  } = $props();

  let ringEl = $state();
  let stageEl = $state();
  let cardEls = [];

  function registerCard(node, index) {
    cardEls[index] = node;
    return {
      destroy() {
        if (cardEls[index] === node) cardEls[index] = null;
      }
    };
  }

  const count = $derived(albums.length || 1);
  const stepAngle = $derived(360 / count);

  // Physics state kept outside Svelte reactive state to avoid per-frame re-renders
  let currentRot = 0;
  let targetRot = 0;
  let vel = 0;
  let currentTiltX = -3;
  let targetTiltX = -3;

  let dragging = false;
  let dragCaptured = false;
  let coasting = false;
  let hovering = false;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastHoverX = null;
  let hoverIdleTimer = null;
  let suppressNextClick = false;
  let lastReportedIndex = -1;
  let rafId = null;
  let showSpinHint = $state(false);
  let hintTimer;

  function dismissHint() {
    clearTimeout(hintTimer);
    showSpinHint = false;
    storeJSON('hos-onboard-carousel-v2', true);
  }

  $effect(() => {
    if (loadJSON('hos-onboard-carousel-v2', false)) return;
    hintTimer = setTimeout(() => (showSpinHint = true), 850);
    return () => clearTimeout(hintTimer);
  });

  let focusedAlbum = $derived(
    albums.find((a) => a.id === selectedAlbumId) || albums[0]
  );
  let focusedIndex = $derived(
    Math.max(0, albums.findIndex((a) => a.id === selectedAlbumId))
  );
  let isCurrentAtmosphere = $derived(
    focusedAlbum && atmosphereAlbumId === focusedAlbum.id && isAtmosphereLocked
  );

  function normalizeAngleDelta(target, current) {
    let diff = ((target - current) % 360 + 540) % 360 - 180;
    return current + diff;
  }

  function frontIndexFromRot(rot) {
    const raw = Math.round(-rot / stepAngle);
    return ((raw % count) + count) % count;
  }

  function snapToIndex(index, immediate = false) {
    const desired = -index * stepAngle;
    targetRot = normalizeAngleDelta(desired, currentRot);
    if (immediate || reducedMotion) {
      currentRot = targetRot;
      vel = 0;
      applyDomTransforms();
    } else {
      scheduleFrame();
    }
    coasting = false;
  }

  function snapToNearest() {
    const idx = frontIndexFromRot(currentRot);
    snapToIndex(idx);
    reportIndexIfChanged(idx);
  }

  function reportIndexIfChanged(idx) {
    if (idx !== lastReportedIndex && albums[idx]) {
      lastReportedIndex = idx;
      if (albums[idx].id !== selectedAlbumId) {
        onSelectAlbum?.(albums[idx], 'carousel');
      }
    }
  }

  function applyDomTransforms() {
    if (!ringEl) return;
    ringEl.style.transform = `rotateX(${currentTiltX.toFixed(2)}deg) rotateY(${currentRot.toFixed(2)}deg)`;

    for (let i = 0; i < cardEls.length; i++) {
      const el = cardEls[i];
      if (!el) continue;
      const baseAngle = i * stepAngle;
      const relRad = ((baseAngle + currentRot) * Math.PI) / 180;
      const frontness = (Math.cos(relRad) + 1) / 2; // 1 = front, 0 = back
      const opacity = 0.24 + 0.76 * Math.pow(frontness, 1.35);
      const scale = 0.84 + 0.27 * Math.pow(frontness, 2);
      const zOffset = frontness > 0.82 ? (frontness - 0.82) * 210 : 0;

      el.style.setProperty('--card-opacity', opacity.toFixed(3));
      el.style.setProperty('--card-scale', scale.toFixed(3));
      el.style.setProperty('--card-z-boost', `${zOffset.toFixed(1)}px`);
      el.style.zIndex = String(Math.round(frontness * 100));
    }
  }

  // Keep cylinder aligned when selectedAlbumId changes externally (buttons, slideshow, keyboard)
  $effect(() => {
    const idx = albums.findIndex((a) => a.id === selectedAlbumId);
    if (idx >= 0 && !dragging && !coasting) {
      lastReportedIndex = idx;
      snapToIndex(idx, reducedMotion);
    }
  });

  // Animate only while the ring is moving. The old always-on frame loop kept
  // updating seven artwork transforms even when the carousel was idle.
  let lastFrameTime = 0;

  function scheduleFrame() {
    if (rafId === null && ringEl) rafId = requestAnimationFrame(updateCarousel);
  }

  function updateCarousel(now) {
    rafId = null;
    const dt = lastFrameTime ? Math.min((now - lastFrameTime) / 16.667, 3) : 1;
    lastFrameTime = now;

    if (coasting) {
      currentRot += vel * dt;
      vel *= Math.pow(0.91, dt);
      const frontIdx = frontIndexFromRot(currentRot);
      reportIndexIfChanged(frontIdx);

      if (Math.abs(vel) < 0.08) {
        coasting = false;
        vel = 0;
        snapToNearest();
      }
    } else if (!dragging && !reducedMotion) {
      const rotDiff = targetRot - currentRot;
      if (Math.abs(rotDiff) > 0.02) currentRot += rotDiff * Math.min(1, 0.12 * dt);
      else currentRot = targetRot;
    }

    if (!reducedMotion && !dragging) {
      const tiltDiff = targetTiltX - currentTiltX;
      if (Math.abs(tiltDiff) > 0.02) currentTiltX += tiltDiff * Math.min(1, 0.11 * dt);
      else currentTiltX = targetTiltX;
    } else if (reducedMotion) {
      currentTiltX = -2;
    }

    applyDomTransforms();
    const needsFrame = coasting || (!reducedMotion && (Math.abs(targetRot - currentRot) > 0.02 || Math.abs(targetTiltX - currentTiltX) > 0.02));
    if (needsFrame) scheduleFrame();
    else lastFrameTime = 0;
  }

  $effect(() => {
    if (!ringEl) return;
    reducedMotion;
    if (reducedMotion) {
      coasting = false;
      vel = 0;
      currentRot = targetRot;
      currentTiltX = -2;
    }
    applyDomTransforms();
    scheduleFrame();
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      lastFrameTime = 0;
    };
  });

  onDestroy(() => {
    clearTimeout(hoverIdleTimer);
    cancelAnimationFrame(rafId);
  });

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dismissHint();
    clearTimeout(hoverIdleTimer);
    dragging = true;
    dragCaptured = false;
    coasting = false;
    suppressNextClick = false;
    vel = 0;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
  }

  function handlePointerMove(e) {
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();

    // Vertical viewing angle adjustment (for mouse hover or drag)
    if (dragging) {
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!dragCaptured && dist > 6) {
        dragCaptured = true;
        suppressNextClick = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore capture failures
        }
      }
      if (!dragCaptured) return;

      const dx = (e.clientX - lastX) * 0.42;
      const dy = (e.clientY - lastY) * 0.14;
      lastX = e.clientX;
      lastY = e.clientY;

      currentRot += dx;
      targetRot = currentRot;
      vel = dx;

      if (!reducedMotion) {
        targetTiltX = Math.max(-13, Math.min(13, targetTiltX - dy));
        currentTiltX = targetTiltX;
      }

      reportIndexIfChanged(frontIndexFromRot(currentRot));
      scheduleFrame();
      return;
    }

    // Horizontal + Vertical hover browsing (mouse only, no click needed)
    if (e.pointerType === 'mouse' && !reducedMotion) {
      hovering = true;
      const ny = (e.clientY - rect.top) / rect.height; // 0..1
      targetTiltX = Math.max(-10, Math.min(10, (0.5 - ny) * 18));

      if (lastHoverX !== null) {
        const hoverDx = e.clientX - lastHoverX;
        // Responsive horizontal glide across the cylinder
        targetRot += hoverDx * 0.38;
        reportIndexIfChanged(frontIndexFromRot(targetRot));
      }
      lastHoverX = e.clientX;
      scheduleFrame();

      clearTimeout(hoverIdleTimer);
      hoverIdleTimer = setTimeout(() => {
        if (!dragging && hovering) {
          snapToNearest();
        }
      }, 220);
    }
  }

  function handlePointerUp(e) {
    if (!dragging) return;
    dragging = false;
    if (dragCaptured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (Math.abs(vel) > 0.22 && !reducedMotion) {
        coasting = true;
      } else {
        snapToNearest();
      }
    }
    dragCaptured = false;
    setTimeout(() => {
      suppressNextClick = false;
    }, 60);
  }

  function handlePointerLeave() {
    hovering = false;
    lastHoverX = null;
    clearTimeout(hoverIdleTimer);
    if (!dragging) {
      targetTiltX = -3;
      snapToNearest();
    }
  }

  function handleCardClick(album, index) {
    if (suppressNextClick) return;
    dismissHint();
    if (album.id === selectedAlbumId) {
      onOpenAlbum?.(album);
      return;
    }
    snapToIndex(index);
    lastReportedIndex = index;
    onSelectAlbum?.(album, 'click');
  }

  function stepBy(delta) {
    dismissHint();
    const nextIdx = (focusedIndex + delta + count) % count;
    snapToIndex(nextIdx);
    lastReportedIndex = nextIdx;
    onSelectAlbum?.(albums[nextIdx], 'controls');
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      snapToIndex(0);
      onSelectAlbum?.(albums[0], 'controls');
    } else if (e.key === 'End') {
      e.preventDefault();
      snapToIndex(count - 1);
      onSelectAlbum?.(albums[count - 1], 'controls');
    }
  }
</script>

<div
  class="carousel-wrapper"
  role="region"
  aria-roledescription="3D album carousel"
  aria-label="Featured records collection"
>
  <!-- 3D Cylindrical Stage -->
  <div
    class="carousel-stage"
    bind:this={stageEl}
    role="presentation"
    data-cursor="drag"
    data-cursor-label="Drag"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    onlostpointercapture={handlePointerUp}
    onpointerleave={handlePointerLeave}
    onwheel={(e) => {
      if (reducedMotion || dragging) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        e.preventDefault();
        dismissHint();
        targetRot -= e.deltaX * 0.24;
        reportIndexIfChanged(frontIndexFromRot(targetRot));
        scheduleFrame();
        clearTimeout(hoverIdleTimer);
        hoverIdleTimer = setTimeout(() => {
          if (!dragging) snapToNearest();
        }, 200);
      }
    }}
  >
    <div class="carousel-ring" bind:this={ringEl}>
      {#each albums as album, i (album.id)}
        {@const isSelected = album.id === selectedAlbumId}
        <button
          use:registerCard={i}
          type="button"
          class="carousel-card"
          class:selected={isSelected}
          style={`--card-angle: ${i * stepAngle}deg;`}
          data-cursor="view"
          data-cursor-label={isSelected ? 'Open' : 'Focus'}
          onkeydown={handleKeyDown}
          onclick={() => handleCardClick(album, i)}
          aria-label={`${album.title} by ${album.artist} (${album.year})${isSelected ? ', currently focused. Press to inspect.' : '. Press to bring forward.'}`}
          aria-pressed={isSelected}
        >
          <img
            src={resolveCoverUrl(album)}
            alt={`${album.title} — ${album.artist}`}
            draggable="false"
            onerror={(ev) => {
              ev.currentTarget.src = albumPlaceholder(album);
            }}
          />
          <span class="card-vinyl-peek" aria-hidden="true"></span>
          <span class="card-specular" aria-hidden="true"></span>
        </button>
      {/each}
    </div>

    <!-- Translucent glass stage plinth suspended beneath the records -->
    <div class="glass-stage-plinth" aria-hidden="true"></div>
    {#if showSpinHint}
      <div
        class="spin-context-note"
        role="status"
        in:fly={{ y: reducedMotion ? 0 : -10, duration: reducedMotion ? 0 : 420 }}
        out:fade={{ duration: reducedMotion ? 0 : 380 }}
      >
        <svg class="spin-context-mark" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4.9 9a7.5 7.5 0 0 1 12.7-3.4L20 8M4 17v-5h5m10.1 3a7.5 7.5 0 0 1-12.7 3.4L4 16" /></svg>
        <span>Spin the carousel to set your atmosphere.</span>
        <button
          type="button"
          aria-label="Dismiss hint"
          onpointerdown={(event) => event.stopPropagation()}
          onclick={dismissHint}
        >
          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
    {/if}
  </div>

  <!-- Focused Album Metadata + Atmosphere Action + Accessible Controls -->
  {#if focusedAlbum}
    <div class="carousel-hud">
      <div class="hud-meta">
        <div class="hud-index-row">
          <span class="hud-counter">
            {String(focusedIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
          </span>
          {#if focusedAlbum.editorialTag}
            <span class="hud-tag">{focusedAlbum.editorialTag}</span>
          {/if}
        </div>
        <h2 class="hud-title">{focusedAlbum.title}</h2>
        <p class="hud-artist">
          {focusedAlbum.artist} <span class="sep">·</span> {focusedAlbum.year}
        </p>
      </div>

      <div class="hud-actions">
        <button
          type="button"
          class="atmo-btn"
          class:locked={isCurrentAtmosphere}
          onclick={() => {
            dismissHint();
            onSetAtmosphere?.(focusedAlbum);
          }}
          aria-pressed={isCurrentAtmosphere}
          aria-label={isCurrentAtmosphere ? `Unlock ${focusedAlbum.title} atmosphere` : `Set ${focusedAlbum.title} as atmosphere`}
          title={isCurrentAtmosphere ? 'Unlock this atmosphere' : 'Set as atmosphere'}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 18h6m-5.5 3h5M8.5 14.5a6 6 0 1 1 7 0c-.7.5-1.2 1.3-1.4 2.5H10c-.2-1.2-.8-2-1.5-2.5Z" />
            <path d="M12 2v1.5M4.8 5l1 1M19.2 5l-1 1" />
          </svg>
        </button>

        <button
          type="button"
          class="inspect-btn primary"
          onclick={() => onOpenAlbum?.(focusedAlbum)}
        >
          <span>Open record</span>
          <span aria-hidden="true">↗</span>
        </button>

        {#if onExploreAlbum}
          <button
            type="button"
            class="inspect-btn subtle"
            onclick={() => onExploreAlbum?.(focusedAlbum)}
          >
            Explore tracks
          </button>
        {/if}
      </div>

      <div class="hud-nav" aria-label="Carousel navigation">
        <div class="hud-arrows">
          <button
            type="button"
            class="step-btn"
            onclick={() => stepBy(-1)}
            aria-label="Previous album"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            class="step-btn"
            onclick={() => stepBy(1)}
            aria-label="Next album"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        <div class="hud-dots" role="tablist" aria-label="Select featured album">
          {#each albums as album, i (album.id)}
            <button
              type="button"
              role="tab"
              aria-selected={album.id === selectedAlbumId}
              aria-label={`Select ${album.title} by ${album.artist}`}
              class="dot-btn"
              class:active={album.id === selectedAlbumId}
              onkeydown={handleKeyDown}
              onclick={() => {
                dismissHint();
                snapToIndex(i);
                lastReportedIndex = i;
                onSelectAlbum?.(album, 'controls');
              }}
            ></button>
          {/each}
        </div>

        <button
          type="button"
          class="cycle-btn"
          onclick={onToggleAutoPlay}
          aria-pressed={!autoPlay}
          title={autoPlay ? 'Pause ambient slideshow' : 'Resume ambient slideshow'}
        >
          {#if autoPlay && !reducedMotion}
            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
            <span>Pause</span>
          {:else}
            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
              <path d="M7 5v14l11-7z" />
            </svg>
            <span>Auto</span>
          {/if}
        </button>
      </div>
    </div>
  {/if}
</div>

<style>
  .carousel-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow-x: clip;
    --ring-radius: clamp(160px, 18vw, 232px);
    --card-size: clamp(142px, 13.8vw, 186px);
  }

  .carousel-stage {
    position: relative;
    width: 100%;
    height: clamp(255px, 31vw, 340px);
    display: grid;
    place-items: center;
    perspective: 1180px;
    perspective-origin: 50% 48%;
    touch-action: pan-y;
    user-select: none;
    cursor: grab;
    outline: none;
  }

  .carousel-stage:active {
    cursor: grabbing;
  }

  .carousel-stage:focus-visible {
    outline: 1px solid var(--atmo-highlight);
    outline-offset: 8px;
    border-radius: var(--radius-lg);
  }

  .carousel-ring {
    position: relative;
    width: 0;
    height: 0;
    transform-style: preserve-3d;
    will-change: transform;
  }

  .carousel-card {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--card-size);
    height: var(--card-size);
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 6px;
    background: var(--color-surface);
    overflow: hidden;
    cursor: pointer;
    backface-visibility: hidden;
    transform-origin: center center;
    opacity: var(--card-opacity, 1);
    transform:
      translate(-50%, -50%)
      rotateY(var(--card-angle))
      translateZ(calc(var(--ring-radius) + var(--card-z-boost, 0px)))
      scale(var(--card-scale, 1));
    box-shadow: 0 22px 46px rgba(0, 0, 0, 0.56);
    transition:
      border-color var(--dur-accent) var(--ease-out),
      box-shadow var(--dur-accent) var(--ease-out);
  }

  .carousel-card img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    user-select: none;
  }

  .card-specular {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      132deg,
      rgba(255, 255, 255, 0.16) 0%,
      rgba(255, 255, 255, 0.02) 32%,
      transparent 55%
    );
    opacity: 0.45;
    transition: opacity var(--dur-micro) var(--ease-out);
  }

  .carousel-card.selected {
    border-color: var(--atmo-highlight);
    box-shadow:
      0 0 0 1px var(--atmo-border),
      0 26px 60px rgba(0, 0, 0, 0.72),
      0 0 38px var(--atmo-glow);
  }

  .card-vinyl-peek {
    position: absolute;
    z-index: -1;
    top: 6%;
    bottom: 6%;
    right: -12%;
    aspect-ratio: 1;
    border-radius: 50%;
    background:
      radial-gradient(circle, var(--atmo-dominant) 0 18%, #0c0c0e 19% 21%, transparent 21%),
      repeating-radial-gradient(circle, #0b0b0c 0 1px, #1d1b1a 1.4px 2.5px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
    opacity: 0;
    transform: translateX(-20px);
    transition: transform 520ms var(--ease-out), opacity 380ms var(--ease-out);
    pointer-events: none;
  }

  .carousel-card.selected .card-vinyl-peek {
    opacity: 0.92;
    transform: translateX(0);
  }

  .carousel-card.selected .card-specular {
    opacity: 0.75;
  }

  /* Subtle floating glass plinth beneath the cylinder */
  .glass-stage-plinth {
    position: absolute;
    bottom: 12px;
    left: 50%;
    width: min(460px, 84%);
    height: 54px;
    transform: translateX(-50%) rotateX(76deg);
    border-radius: 50%;
    background: radial-gradient(
      ellipse at center,
      rgba(255, 255, 255, 0.08) 0%,
      rgba(255, 255, 255, 0.025) 56%,
      transparent 76%
    );
    border: 1px solid rgba(255, 255, 255, 0.09);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.14),
      0 18px 44px rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(8px);
    pointer-events: none;
  }

  /* Carousel HUD */
  .carousel-hud {
    position: relative;
    width: min(452px, 100%);
    margin-top: 8px;
    padding: 18px 20px;
    border: 1px solid color-mix(in srgb, var(--atmo-border) 72%, var(--color-border));
    border-radius: var(--radius-lg);
    background:
      radial-gradient(ellipse 70% 60% at 10% 0%, color-mix(in srgb, var(--atmo-glow) 42%, transparent), transparent 65%),
      linear-gradient(155deg, color-mix(in srgb, var(--color-surface-raised) 90%, transparent), color-mix(in srgb, var(--color-surface) 84%, transparent));
    backdrop-filter: blur(16px);
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--color-text-primary) 10%, transparent),
      0 22px 48px color-mix(in srgb, #000 26%, transparent);
    transition: border-color var(--dur-accent) var(--ease-in-out), background var(--dur-accent) var(--ease-in-out);
  }

  .hud-index-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 6px;
  }

  .hud-counter {
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    color: var(--atmo-highlight);
    transition: color var(--dur-accent) var(--ease-in-out);
  }

  .hud-tag {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-secondary);
  }

  .hud-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.45rem, 1.25rem + 0.8vw, 1.95rem);
    font-weight: 400;
    line-height: 1.05;
    letter-spacing: -0.015em;
    color: var(--atmo-headline);
    transition: color var(--dur-type) var(--ease-in-out);
  }

  .hud-artist {
    margin: 4px 0 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .hud-artist .sep {
    color: var(--atmo-highlight);
    padding: 0 4px;
  }

  .hud-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 14px;
  }

  .atmo-btn {
    flex: 0 0 38px;
    display: inline-grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    border: 1px solid var(--atmo-border);
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.05);
    color: var(--color-text-primary);
    cursor: pointer;
    transition:
      background var(--dur-micro) var(--ease-out),
      border-color var(--dur-accent) var(--ease-in-out),
      color var(--dur-micro) var(--ease-out);
  }

  .atmo-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    border-color: var(--atmo-highlight);
  }

  .atmo-btn.locked {
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
    color: var(--atmo-on-accent);
  }

  .atmo-btn.locked svg {
    fill: var(--atmo-on-accent);
  }

  .inspect-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 38px;
    padding: 8px 15px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition:
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out),
      background var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .inspect-btn.primary {
    border-color: var(--atmo-border);
    background: color-mix(in srgb, var(--atmo-dominant) 22%, rgba(255, 255, 255, 0.04));
    color: var(--color-text-primary);
  }

  .inspect-btn.primary:hover {
    border-color: var(--atmo-highlight);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    transform: translateY(-1px);
  }

  .inspect-btn.subtle:hover {
    color: var(--atmo-highlight);
    border-color: var(--atmo-border);
    background: rgba(255, 255, 255, 0.04);
  }

  .hud-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .hud-arrows {
    display: flex;
    gap: 6px;
  }

  .step-btn {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .step-btn:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
  }

  .hud-dots {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .dot-btn {
    width: 14px;
    height: 3px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
    cursor: pointer;
    transition:
      width var(--dur-micro) var(--ease-out),
      background var(--dur-accent) var(--ease-in-out);
  }

  .dot-btn.active {
    width: 26px;
    background: var(--atmo-highlight);
  }

  .cycle-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
    cursor: pointer;
    transition:
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .cycle-btn:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-border);
  }

  @media (max-width: 960px) {
    .carousel-wrapper {
      --ring-radius: clamp(138px, 28vw, 190px);
      --card-size: clamp(128px, 23vw, 165px);
    }

    .carousel-stage {
      height: clamp(235px, 42vw, 300px);
    }
  }

  .spin-context-note {
    position: absolute;
    z-index: 6;
    top: -6px;
    left: 50%;
    translate: -50% 0;
    display: flex;
    align-items: center;
    gap: 8px;
    width: max-content;
    max-width: min(440px, calc(100% - 8px));
    padding: 7px 7px 7px 14px;
    border: 1px solid var(--atmo-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface-raised) 92%, transparent);
    backdrop-filter: blur(12px);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
    color: var(--color-text-primary);
    font: 500 12px/1.35 var(--font-sans);
    animation: spin-note-glow 2.8s var(--ease-in-out) 2;
  }

  .spin-context-mark { flex: none; color: var(--atmo-highlight); }

  @keyframes spin-note-glow {
    0%, 100% { box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18); }
    50% { box-shadow: 0 10px 32px color-mix(in srgb, var(--atmo-glow) 32%, transparent); }
  }

  @media (max-width: 600px) {
    .spin-context-note {
      border-radius: 16px;
      font-size: 11.5px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spin-context-note { animation: none; }
  }

  .spin-context-note button {
    flex: none;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-text-primary) 9%, transparent);
    color: var(--color-text-secondary);
    cursor: pointer;
  }

  .spin-context-note button:hover {
    color: var(--color-text-primary);
    background: color-mix(in srgb, var(--color-text-primary) 16%, transparent);
  }

  @media (max-width: 600px) {
    .carousel-wrapper {
      --ring-radius: 120px;
      --card-size: 114px;
    }

    .carousel-stage {
      height: 236px;
      /* Clip sideways only: the centre sleeve is taller than its neighbours. */
      overflow-x: clip;
      overflow-y: visible;
    }

    .carousel-hud {
      padding: 13px 14px;
    }

    .hud-index-row {
      font-size: 10px;
      gap: 8px;
    }

    .hud-tag {
      font-size: 9.5px;
      text-align: right;
    }

    .hud-actions {
      flex-wrap: wrap;
    }
  }

  /* ---- Design pass 2: compact record box ---- */
  .carousel-hud {
    width: min(372px, 100%);
    margin-top: 4px;
    padding: 13px 15px 11px;
    border-radius: var(--radius-md);
  }

  .hud-index-row {
    margin-bottom: 4px;
  }

  .hud-counter,
  .hud-tag {
    font-size: 9.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .hud-title {
    font-size: clamp(1.18rem, 1.05rem + 0.5vw, 1.5rem);
  }

  .hud-artist {
    margin-top: 2px;
    font-size: 12.5px;
  }

  .hud-actions {
    gap: 8px;
    margin-top: 10px;
  }

  .hud-actions .atmo-btn {
    width: 34px;
    height: 34px;
    min-height: 34px;
  }

  .hud-actions .inspect-btn {
    min-height: 34px;
    padding: 6px 13px;
    font-size: 12px;
  }

  .hud-nav {
    margin-top: 10px;
    padding-top: 9px;
  }

  @media (max-width: 600px) {
    .carousel-hud {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      padding: 11px 12px 10px;
    }

    .hud-index-row {
      flex-wrap: wrap;
      gap: 4px 8px;
    }

    .hud-nav {
      flex-wrap: wrap;
      gap: 8px;
    }

    .hud-dots {
      gap: 4px;
    }
  }
</style>
