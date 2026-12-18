<script>
  import { resolveCoverUrl } from '../data/albums.js';
  import { searchCatalogue } from '../lib/discovery.js';
  import { buildThemeFromSeedHue, extractPaletteSeedFromCover, fallbackPaletteSeed } from '../lib/colorExtract.js';
  import { loadJSON } from '../lib/storage.js';

  let { light = false, activeAlbum = null, locked = false, onApply, onReset, onPreview = null } = $props();

  let query = $state('');
  let phase = $state('idle');
  let results = $state([]);
  let preview = $state(null);
  let timer;
  let controller;
  let alive = true;

  function region() {
    const saved = loadJSON('hos-chart-region', 'in');
    return typeof saved === 'string' && /^[a-z]{2}$/i.test(saved) ? saved : 'us';
  }

  function onInput(event) {
    query = event.currentTarget.value;
    if (preview) cancelPreview();
    clearTimeout(timer);
    controller?.abort();
    const term = query.trim();
    if (term.length < 2) {
      results = [];
      phase = 'idle';
      return;
    }
    phase = 'loading';
    timer = setTimeout(async () => {
      controller = new AbortController();
      const mine = controller;
      try {
        const found = await searchCatalogue(term, { signal: mine.signal, region: region() });
        if (mine.signal.aborted) return;
        results = (found?.albums || []).slice(0, 5);
        phase = results.length ? 'ready' : found?.offline ? 'error' : 'empty';
      } catch (error) {
        if (error?.name === 'AbortError') return;
        results = [];
        phase = 'error';
      }
    }, 280);
  }

  async function choose(album) {
    const pending = { album, seed: fallbackPaletteSeed(album), sampled: false };
    preview = pending;
    // The whole room tries the record on, not just this panel.
    onPreview?.({ ...album, extractedSeed: pending.seed });
    const seed = await extractPaletteSeedFromCover(resolveCoverUrl(album), album);
    if (alive && (preview === pending || preview?.album?.id === album.id)) {
      preview = { album, seed, sampled: true };
      onPreview?.({ ...album, extractedSeed: seed });
    }
  }

  function cancelPreview() {
    preview = null;
    onPreview?.(null);
  }

  let palette = $derived(
    preview ? buildThemeFromSeedHue(preview.seed.hue, preview.seed.sat, preview.album.title, light ? 'light' : 'dark') : null
  );

  function apply() {
    if (!preview) return;
    onApply?.({ ...preview.album, extractedSeed: preview.seed });
    preview = null;
    query = '';
    results = [];
    phase = 'idle';
  }

  $effect(() => () => {
    clearTimeout(timer);
    controller?.abort();
    alive = false;
    // Closing the panel without applying puts the room back as it was.
    onPreview?.(null);
  });
</script>

<section class="picker" aria-labelledby="picker-title">
  <div class="picker-head">
    <span id="picker-title">Choose your atmosphere</span>
    {#if locked && onReset}
      <button type="button" class="picker-reset" onclick={onReset}>Reset</button>
    {/if}
  </div>

  {#if locked && activeAlbum && !preview}
    <p class="picker-current">
      <img src={resolveCoverUrl(activeAlbum)} alt="" width="22" height="22" />
      <span>Now set to <b>{activeAlbum.title}</b></span>
    </p>
  {/if}

  <label class="picker-bar">
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m20 20-3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
    <input type="search" value={query} oninput={onInput} placeholder="Search any album" aria-label="Search an album to use as your atmosphere" autocomplete="off" spellcheck="false" />
    {#if phase === 'loading'}<i class="picker-spin" aria-hidden="true"></i>{/if}
  </label>

  {#if preview && palette}
    <div class="picker-preview" style={`--p-dom:${palette.dominant}; --p-high:${palette.highlight}; --p-bg:${palette.background}; --p-text:${palette.text}`}>
      <div class="picker-sample">
        <img src={resolveCoverUrl(preview.album)} alt="" width="54" height="54" />
        <div>
          <em class="picker-live">Previewing in the room</em>
          <b>{preview.album.title}</b>
          <small>{preview.album.artist}{preview.album.year ? ` · ${preview.album.year}` : ''}</small>
          <span class="picker-chips" aria-hidden="true"><i style="background:var(--p-bg)"></i><i style="background:var(--p-dom)"></i><i style="background:var(--p-high)"></i></span>
        </div>
      </div>
      <div class="picker-actions">
        <button type="button" class="apply" onclick={apply}>Apply atmosphere</button>
        <button type="button" onclick={cancelPreview}>Back</button>
      </div>
    </div>
  {:else if phase === 'ready'}
    <ul class="picker-results">
      {#each results as album (album.id)}
        <li>
          <button type="button" onclick={() => choose(album)}>
            <img src={resolveCoverUrl(album)} alt="" width="34" height="34" loading="lazy" />
            <span><b>{album.title}</b><small>{album.artist}{album.year ? ` · ${album.year}` : ''}</small></span>
            <em>Preview</em>
          </button>
        </li>
      {/each}
    </ul>
  {:else if phase === 'empty'}
    <p class="picker-note">No albums match “{query.trim()}”. Try the artist's name too.</p>
  {:else if phase === 'error'}
    <p class="picker-note">The catalogue did not answer. Check your connection and try again.</p>
  {:else}
    <p class="picker-note">The artwork's colours tint accents only. Text stays readable in light and dark.</p>
  {/if}
</section>

<style>
  .picker { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--color-border-subtle); }
  .picker-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 9px; color: var(--color-text-muted); font: 500 10px/1.2 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  .picker-reset { padding: 2px 8px; border: 1px solid var(--atmo-border); border-radius: 999px; background: transparent; color: var(--atmo-highlight); font: inherit; cursor: pointer; }
  .picker-current { display: flex; align-items: center; gap: 8px; margin: 0 0 9px; color: var(--color-text-secondary); font-size: 12px; }
  .picker-current img { border-radius: 4px; object-fit: cover; }
  .picker-current b { color: var(--color-text-primary); font-weight: 500; }
  .picker-bar { display: flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 11px; border: 1px solid var(--color-border); border-radius: 10px; background: color-mix(in srgb, var(--color-background) 62%, transparent); color: var(--color-text-muted); transition: border-color 160ms, box-shadow 160ms; }
  .picker-bar:focus-within { border-color: var(--atmo-highlight); box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 18%, transparent); }
  .picker-bar input { flex: 1; min-width: 0; height: 36px; border: 0; outline: 0; background: transparent; color: var(--color-text-primary); font: 400 13px var(--font-sans); }
  .picker-bar input::-webkit-search-cancel-button { display: none; }
  .picker-spin { width: 13px; height: 13px; border: 1.5px solid var(--color-border); border-top-color: var(--atmo-highlight); border-radius: 50%; animation: picker-spin .7s linear infinite; }
  @keyframes picker-spin { to { rotate: 1turn; } }
  .picker-note { margin: 9px 2px 0; color: var(--color-text-muted); font-size: 11.5px; line-height: 1.45; }
  .picker-results { display: grid; gap: 2px; margin: 8px 0 0; padding: 0; list-style: none; }
  .picker-results button { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; padding: 5px 8px 5px 5px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-text-secondary); text-align: left; cursor: pointer; transition: background 160ms, border-color 160ms; }
  .picker-results button:hover, .picker-results button:focus-visible { background: color-mix(in srgb, var(--atmo-dominant) 14%, transparent); border-color: var(--atmo-border); }
  .picker-results img, .picker-sample img { border-radius: 5px; object-fit: cover; }
  .picker-results b, .picker-sample b { display: block; overflow: hidden; color: var(--color-text-primary); font-size: 12.5px; font-weight: 500; line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
  .picker-results small, .picker-sample small { display: block; overflow: hidden; color: var(--color-text-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  .picker-results em { color: var(--atmo-highlight); font: 500 9.5px var(--font-mono); font-style: normal; letter-spacing: .06em; text-transform: uppercase; opacity: 0; transition: opacity 160ms; }
  .picker-results button:hover em, .picker-results button:focus-visible em { opacity: 1; }
  .picker-preview { margin-top: 9px; padding: 11px; border: 1px solid color-mix(in srgb, var(--p-high) 45%, transparent); border-radius: 12px; background: linear-gradient(140deg, color-mix(in srgb, var(--p-dom) 22%, transparent), transparent 70%); animation: picker-in 260ms var(--ease-out) both; }
  @keyframes picker-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  .picker-sample { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 11px; align-items: center; }
  .picker-chips { display: flex; gap: 4px; margin-top: 6px; }
  .picker-chips i { width: 18px; height: 8px; border-radius: 4px; border: 1px solid color-mix(in srgb, var(--color-text-primary) 18%, transparent); }
  .picker-actions { display: flex; gap: 8px; margin-top: 11px; }
  .picker-actions button { min-height: 32px; padding: 0 12px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 11.5px var(--font-sans); cursor: pointer; }
  .picker-actions .apply { flex: 1; border-color: var(--p-high); background: var(--p-dom); color: #faf8f5; }
  @media (pointer: coarse) { .picker-bar { min-height: 44px; } .picker-actions button { min-height: 40px; } }
  .picker-live { display: block; margin-bottom: 3px; color: var(--p-high); font: normal 500 9px/1.2 var(--font-mono); letter-spacing: .1em; text-transform: uppercase; }
  @media (prefers-reduced-motion: reduce) { .picker-preview { animation: none; } }
</style>
