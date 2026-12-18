<script>
  /** Follow control that widens into its "Following" state instead of swapping. */
  let { following = false, pending = false, name = '', onToggle, small = false } = $props();
  let hover = $state(false);
  let active = $derived(following || pending);
  let label = $derived(pending ? (hover ? 'Cancel request' : 'Requested') : following ? (hover ? 'Unfollow' : 'Following') : 'Follow');
</script>

<button
  type="button"
  class="follow"
  class:on={active}
  class:pending
  class:small
  aria-pressed={active}
  aria-label={pending ? `Follow request sent to ${name}. Select to cancel.` : following ? `Following ${name}. Select to unfollow.` : `Follow ${name}`}
  onclick={(event) => {
    event.stopPropagation();
    hover = false;
    onToggle?.();
  }}
  onpointerenter={() => (hover = true)}
  onpointerleave={() => (hover = false)}
>
  <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3 8.4 6.4 11.6 13 4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
  {#key label}<span class="lbl">{label}</span>{/key}
</button>

<style>
  .follow {
    --w: 78px;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    width: var(--w);
    height: 34px;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-pill);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font: 500 12px/1 var(--font-sans);
    cursor: pointer;
    transition:
      width var(--dur-base) var(--spring-soft),
      background-color var(--dur-base) var(--ease-out),
      border-color var(--dur-base) var(--ease-out),
      color var(--dur-micro) var(--ease-out);
  }
  .follow.small { --w: 68px; height: 30px; font-size: 11.5px; }
  .follow.on { --w: 106px; border-color: var(--color-border); background: transparent; color: var(--color-text-secondary); }
  .follow.small.on { --w: 96px; }
  .follow.pending { --w: 106px; border-style: dashed; }
  .follow.small.pending { --w: 90px; }
  .follow.on:hover { border-color: color-mix(in srgb, #d0553f 60%, var(--color-border)); color: var(--color-text-primary); }
  .follow svg { width: 0; opacity: 0; transition: width var(--dur-base) var(--ease-out), opacity var(--dur-base) var(--ease-out), margin var(--dur-base) var(--ease-out); }
  .follow.on svg { width: 11px; margin-right: 6px; opacity: 1; }
  .follow.on:hover svg { width: 0; margin-right: 0; opacity: 0; }
  .lbl { animation: follow-lbl var(--dur-micro) var(--ease-out) both; }
  @keyframes follow-lbl { from { opacity: 0; transform: translateY(5px); } }
  @media (prefers-reduced-motion: reduce) { .follow, .follow svg { transition: none; } .lbl { animation: none; } }
</style>
