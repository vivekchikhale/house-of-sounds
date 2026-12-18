<script>
  import { fly, fade } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';

  let { reducedMotion = false, onChoose, onDismiss } = $props();
</script>

<aside
  class="atmo-intro"
  aria-label="About album atmosphere"
  in:fly={{ y: reducedMotion ? 0 : 18, duration: reducedMotion ? 0 : 520, easing: expoOut }}
  out:fade={{ duration: reducedMotion ? 0 : 200 }}
>
  <span class="atmo-intro-swatch" aria-hidden="true"><i></i><i></i><i></i></span>
  <div class="atmo-intro-copy">
    <strong>Set the room to your taste.</strong>
    <p>Choose any album you love and set it as your atmosphere. Its artwork will shape the colours across House of Sounds.</p>
    <div class="atmo-intro-actions">
      <button type="button" class="go" onclick={onChoose}>Choose an album</button>
      <button type="button" class="later" onclick={onDismiss}>Not now</button>
    </div>
  </div>
  <button type="button" class="atmo-intro-close" aria-label="Close" onclick={onDismiss}>
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
  </button>
</aside>

<style>
  .atmo-intro { position: fixed; z-index: 300; left: 24px; bottom: 24px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; width: min(400px, calc(100vw - 24px)); padding: 16px 14px 16px 16px; border: 1px solid var(--atmo-border); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--color-surface-raised) 94%, transparent); backdrop-filter: blur(18px); box-shadow: var(--shadow-lift); }
  .atmo-intro-swatch { position: relative; width: 42px; height: 42px; margin-top: 2px; }
  .atmo-intro-swatch i { position: absolute; inset: 0; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--color-text-primary) 16%, transparent); }
  .atmo-intro-swatch i:nth-child(1) { background: var(--atmo-secondary); transform: rotate(-12deg) translate(-3px, 2px); }
  .atmo-intro-swatch i:nth-child(2) { background: var(--atmo-dominant); transform: rotate(-3deg); }
  .atmo-intro-swatch i:nth-child(3) { inset: 13px; border-radius: 50%; background: var(--atmo-highlight); border: 0; }
  .atmo-intro-copy strong { display: block; color: var(--color-text-primary); font: 400 1.25rem/1.12 var(--font-display); letter-spacing: -.01em; }
  .atmo-intro-copy p { margin: 6px 0 0; color: var(--color-text-secondary); font-size: 13px; line-height: 1.5; }
  .atmo-intro-actions { display: flex; align-items: center; gap: 14px; margin-top: 12px; }
  .atmo-intro-actions button { min-height: 34px; border-radius: var(--radius-pill); font: 500 12px var(--font-sans); cursor: pointer; transition: background 160ms, color 160ms, border-color 160ms; }
  .go { padding: 0 14px; border: 1px solid var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .go:hover { background: color-mix(in srgb, var(--atmo-dominant) 82%, var(--atmo-highlight)); }
  .later { padding: 0; border: 0; background: none; color: var(--color-text-muted); }
  .later:hover { color: var(--color-text-primary); }
  .atmo-intro-close { align-self: start; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid var(--color-border-subtle); border-radius: 50%; background: transparent; color: var(--color-text-secondary); cursor: pointer; transition: color 160ms, border-color 160ms, rotate 220ms var(--ease-out); }
  .atmo-intro-close:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); rotate: 90deg; }
  @media (max-width: 760px) { .atmo-intro { left: 12px; right: 12px; bottom: 88px; width: auto; } }
  @media (pointer: coarse) { .atmo-intro-actions button { min-height: 40px; } .atmo-intro-close { width: 38px; height: 38px; } }
</style>
