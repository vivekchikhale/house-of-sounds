<script>
  let { value = 0, size = 14 } = $props();
  let pct = $derived(Math.max(0, Math.min(100, (Number(value) / 5) * 100)));
</script>

<span class="rating" role="img" aria-label={`${value} out of 5`} style={`--size:${size}px`}>
  <span class="base" aria-hidden="true">★★★★★</span>
  <span class="fill" aria-hidden="true" style={`width:${pct}%`}>★★★★★</span>
</span>

<style>
  .rating { position: relative; display: inline-block; font-size: var(--size); line-height: 1; letter-spacing: 0.12em; white-space: nowrap; }
  .base { color: color-mix(in srgb, var(--color-text-primary) 18%, transparent); }
  .fill { position: absolute; inset: 0 auto 0 0; overflow: hidden; color: var(--atmo-highlight); }
</style>
