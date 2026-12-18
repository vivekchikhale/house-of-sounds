<script>
  import { onMount } from 'svelte';

  let mounted = $state(false);
  let visible = $state(false);
  let overControl = $state(false);
  let overField = $state(false);
  let pressed = $state(false);
  let cursorLabel = $state('');
  let overArt = $state(false);
  let overDisabled = $state(false);
  let overDrag = $state(false);
  let ripple = $state(0);
  let anchorEl;
  let trailEl;

  onMount(() => {
    if (typeof window === 'undefined') return;
    const hasMousePointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    if (!hasMousePointer.matches) return;

    const resetState = (enable) => {
      mounted = enable;
      visible = false;
      pressed = false;
      overControl = false;
      overField = false;
      cursorLabel = '';
      document.documentElement.classList.remove('has-custom-cursor');
    };
    resetState(true);

    let pointerX = -100;
    let pointerY = -100;
    let trailX = -100;
    let trailY = -100;
    let rafId = 0;
    let lastFrame = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    const inspectTarget = (target) => {
      if (!(target instanceof Element)) {
        overDisabled = false;
        overDrag = false;
        overArt = false;
        overControl = false;
        overField = false;
        cursorLabel = '';
        return;
      }
      // Text fields, sliders and menus keep the system pointer: the orb steps aside.
      const field = target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
      overField = Boolean(field);
      overDisabled = !field && Boolean(target.closest(':disabled, [aria-disabled="true"]'));
      overDrag = !field && !overDisabled && Boolean(target.closest('[draggable="true"], [data-cursor="drag"]'));
      if (field || overDisabled) {
        overArt = false;
        overControl = false;
        cursorLabel = '';
        return;
      }
      const interactive = target.closest(
        'a, button, [role="button"], [role="tab"], label[for], summary, [data-cursor]'
      );
      overControl = Boolean(interactive);
      overArt = Boolean(target.closest('[data-cursor="view"]'));
      const tagged = target.closest('[data-cursor-label]');
      cursorLabel = tagged?.getAttribute('data-cursor-label') || '';
    };

    const render = (time = performance.now()) => {
      rafId = 0;
      // The halo closes the same share of the gap per millisecond on any display,
      // so it trails alike at 60 Hz and 120 Hz.
      const elapsed = lastFrame ? Math.min(48, time - lastFrame) : 16.7;
      const ease = 1 - Math.pow(1 - 0.24, elapsed / 16.7);
      if (anchorEl) {
        anchorEl.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
      }
      // The halo eases after the core; the loop stops once it has caught up.
      const dx = pointerX - trailX;
      const dy = pointerY - trailY;
      if (calm.matches || trailX < -50 || Math.abs(dx) + Math.abs(dy) < 0.4) {
        trailX = pointerX;
        trailY = pointerY;
        lastFrame = 0;
      } else {
        trailX += dx * ease;
        trailY += dy * ease;
        lastFrame = time;
        rafId = requestAnimationFrame(render);
      }
      if (trailEl) {
        trailEl.style.transform = `translate3d(${trailX}px, ${trailY}px, 0)`;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(render);
    };

    const onMove = (event) => {
      if (event.pointerType !== 'mouse') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!visible) {
        visible = true;
        document.documentElement.classList.add('has-custom-cursor');
      }
      inspectTarget(event.target);
      schedule();
    };

    const onScroll = () => {
      if (!visible) return;
      const el = document.elementFromPoint(pointerX, pointerY);
      inspectTarget(el);
    };

    const onDown = (event) => {
      if (event.pointerType === 'mouse') {
        pressed = true;
        pointerX = event.clientX;
        pointerY = event.clientY;
        schedule();
      }
    };

    const onUp = (event) => {
      if (event.pointerType === 'mouse') {
        pressed = false;
        if (!overDisabled && !calm.matches) ripple += 1;
        inspectTarget(document.elementFromPoint(pointerX, pointerY));
      }
    };

    const hide = () => {
      visible = false;
      pressed = false;
      overControl = false;
      overField = false;
      overArt = false;
      overDisabled = false;
      overDrag = false;
      cursorLabel = '';
      trailX = -100;
      document.documentElement.classList.remove('has-custom-cursor');
    };

    const onDocLeave = (event) => {
      if (event.pointerType === 'mouse' && !event.relatedTarget) {
        hide();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') hide();
    };

    const onCapabilityChange = (event) => resetState(event.matches);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointerleave', onDocLeave, { passive: true });
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVisibility);
    hasMousePointer.addEventListener?.('change', onCapabilityChange);

    return () => {
      resetState(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerleave', onDocLeave);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', onVisibility);
      hasMousePointer.removeEventListener?.('change', onCapabilityChange);
      cancelAnimationFrame(rafId);
    };
  });
</script>

<div
  class="cursor-shell"
  class:active={mounted}
  class:visible
  class:interactive={overControl}
  class:text={overField}
  class:pressed
  class:art={overArt}
  class:disabled={overDisabled}
  class:drag={overDrag}
  aria-hidden="true"
>
  <div class="cursor-anchor" bind:this={trailEl}>
    <span class="cursor-halo"></span>
    {#key ripple}
      {#if ripple}<span class="cursor-ripple"></span>{/if}
    {/key}
  </div>
  <div class="cursor-anchor" bind:this={anchorEl}>
    <span class="cursor-core"></span>
    {#if cursorLabel}
      <span class="cursor-tag">{cursorLabel}</span>
    {/if}
  </div>
</div>

<style>
  .cursor-shell {
    position: fixed;
    inset: 0;
    z-index: 2147483000;
    pointer-events: none;
    opacity: 0;
    transition: opacity 90ms linear;
  }

  .cursor-shell.active.visible {
    opacity: 1;
  }

  .cursor-shell.active.text {
    opacity: 0;
  }

  /* Unscaled 0x0 anchor moves strictly in lockstep with real cursor coordinates */
  .cursor-anchor {
    position: fixed;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    will-change: transform;
    pointer-events: none;
  }

  /* Ambient halo separates scale from cursor translation so it never slips off target */
  .cursor-halo {
    position: absolute;
    top: 0;
    left: 0;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--cursor-glow, var(--atmo-highlight)) 42%, transparent);
    background: radial-gradient(
      circle,
      color-mix(in srgb, var(--cursor-glow, var(--atmo-highlight)) 24%, transparent),
      transparent 72%
    );
    box-shadow: 0 0 22px -6px color-mix(in srgb, var(--cursor-glow, var(--atmo-highlight)) 55%, transparent);
    transform: translate(-50%, -50%) scale(0.75);
    opacity: 0.7;
    transition:
      transform 160ms var(--ease-out),
      opacity 140ms var(--ease-out),
      border-color 140ms var(--ease-out);
  }

  .cursor-core {
    position: absolute;
    top: 0;
    left: 0;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--cursor-core, var(--color-text-primary));
    box-shadow: 0 0 8px 1px color-mix(in srgb, var(--cursor-glow, var(--atmo-highlight)) 70%, transparent);
    transform: translate(-50%, -50%) scale(1);
    transition:
      transform 120ms var(--ease-out),
      background 160ms var(--ease-out);
  }

  .cursor-tag {
    position: absolute;
    top: 14px;
    left: 12px;
    padding: 2px 7px;
    border: 1px solid var(--atmo-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface-raised) 92%, transparent);
    color: var(--color-text-primary);
    font: 500 9px/1.25 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
  }

  .cursor-shell.interactive .cursor-halo {
    transform: translate(-50%, -50%) scale(1.25);
    opacity: 1;
    border-color: var(--atmo-highlight);
  }

  .cursor-shell.interactive .cursor-core {
    transform: translate(-50%, -50%) scale(1.15);
    background: var(--atmo-highlight);
  }

  .cursor-shell.pressed .cursor-halo {
    transform: translate(-50%, -50%) scale(0.62);
  }

  .cursor-shell.pressed .cursor-core {
    transform: translate(-50%, -50%) scale(0.78);
  }

  /* Over artwork the ring opens up and the glow drops back so the sleeve stays readable. */
  .cursor-shell.art .cursor-halo {
    transform: translate(-50%, -50%) scale(2.1);
    background: transparent;
    border-color: color-mix(in srgb, var(--cursor-core, #fff) 70%, transparent);
    opacity: 0.9;
  }

  .cursor-shell.art .cursor-core {
    transform: translate(-50%, -50%) scale(0.7);
  }

  .cursor-shell.art.pressed .cursor-halo {
    transform: translate(-50%, -50%) scale(1.6);
  }

  /* A control that cannot be used: the orb dims and stays small, so it promises nothing. */
  .cursor-shell.disabled .cursor-halo {
    transform: translate(-50%, -50%) scale(0.6);
    opacity: 0.25;
    box-shadow: none;
  }

  .cursor-shell.disabled .cursor-core {
    transform: translate(-50%, -50%) scale(0.8);
    opacity: 0.45;
    box-shadow: none;
  }

  /* Something that can be picked up: a wider, dashed ring that tightens while held. */
  .cursor-shell.drag .cursor-halo {
    transform: translate(-50%, -50%) scale(1.5);
    border-style: dashed;
    background: transparent;
    opacity: 1;
  }

  .cursor-shell.drag.pressed .cursor-halo {
    transform: translate(-50%, -50%) scale(1.05);
    border-style: solid;
  }

  .cursor-ripple {
    position: absolute;
    top: 0;
    left: 0;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid var(--cursor-glow, var(--atmo-highlight));
    transform: translate(-50%, -50%) scale(0.6);
    opacity: 0;
    animation: cursor-ripple 380ms var(--ease-out);
  }

  @keyframes cursor-ripple {
    from { opacity: 0.7; transform: translate(-50%, -50%) scale(0.6); }
    to { opacity: 0; transform: translate(-50%, -50%) scale(2.4); }
  }

  @media (prefers-reduced-motion: reduce) {
    .cursor-ripple { display: none; }
    .cursor-shell,
    .cursor-halo,
    .cursor-core {
      transition: none;
    }
  }
</style>
