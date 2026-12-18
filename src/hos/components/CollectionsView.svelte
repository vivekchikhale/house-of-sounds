<script>
  /** Collections (curated shelves) and Sonic Paths (records in a deliberate order). */
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { cover } from '../lib/actions.js';
  import { albumsIn, listCollections, listPaths, memberFor } from '../lib/community.js';
  import { prefersReducedMotion } from '../lib/motion.js';
  import CollectionCard from './CollectionCard.svelte';
  import SonicPathStrip from './SonicPathStrip.svelte';
  import RecordPicker from './RecordPicker.svelte';
  import FollowButton from './FollowButton.svelte';

  let {
    social,
    saved = {},
    profile,
    userCollections = [],
    userPaths = [],
    communityData = null,
    archiveScope = 'device',
    actions,
    region = 'us',
    onOpenAlbum,
    onOpenUser,
    onGoTab
  } = $props();

  const reduced = prefersReducedMotion();
  const ease = { duration: reduced ? 0 : 340, easing: cubicOut };

  let collections = $derived(listCollections(userCollections, communityData));
  let mine = $derived(collections.filter((item) => item.own));
  let theirs = $derived(collections.filter((item) => !item.own));
  let paths = $derived(listPaths(userPaths, communityData));
  let savedList = $derived(Object.values(saved || {}));

  let openId = $state(null);
  let open = $derived(collections.find((item) => item.id === openId) || null);
  let openAlbums = $derived(open ? albumsIn(open) : []);
  let detailEl = $state();

  let creating = $state(false);
  let newTitle = $state('');
  let newDesc = $state('');

  let building = $state(false);
  let pathTitle = $state('');
  let pathDesc = $state('');
  let pathStops = $state([]);

  let dragFrom = $state(-1);
  let dragOver = $state(-1);

  function openCollection(collection) {
    openId = openId === collection.id ? null : collection.id;
    if (openId) requestAnimationFrame(() => detailEl?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' }));
  }

  function create(event) {
    event.preventDefault();
    const id = actions.createCollection({ title: newTitle, description: newDesc });
    if (!id) return;
    newTitle = '';
    newDesc = '';
    creating = false;
    openId = id;
  }

  function publishPath(event) {
    event.preventDefault();
    if (!actions.createPath({ title: pathTitle, description: pathDesc, albums: pathStops })) return;
    pathTitle = '';
    pathDesc = '';
    pathStops = [];
    building = false;
  }

  function drop(index) {
    if (open?.own && dragFrom >= 0 && dragFrom !== index) actions.reorderCollection(open.id, dragFrom, index);
    dragFrom = -1;
    dragOver = -1;
  }
</script>

<section class="cv" aria-labelledby="cv-title">
  <header class="cv-head">
    <h1 id="cv-title">Collections <em>&amp; paths.</em></h1>
    <p>A collection is a shelf: records that belong together. A path is a walk: records in the order they should be heard.</p>
  </header>

  <section class="cv-block" aria-labelledby="cv-mine">
    <div class="cv-row">
      <h2 id="cv-mine">Your shelves</h2>
      <button type="button" class="cv-btn" aria-expanded={creating} onclick={() => (creating = !creating)}>{creating ? 'Close' : 'New collection'}</button>
    </div>

    {#if creating}
      <form class="cv-form" onsubmit={create} transition:slide={ease}>
        <label>Title<input bind:value={newTitle} maxlength="60" placeholder="Rainy day records" required /></label>
        <label>What ties them together?<input bind:value={newDesc} maxlength="200" placeholder="Optional" /></label>
        <button type="submit" class="cv-btn solid">Create</button>
      </form>
    {/if}

    <div class="cv-grid">
      <article class="cv-saved">
        <button type="button" onclick={() => onGoTab('wishlist')} data-cursor="view" data-cursor-label="Open">
          <span class="cv-saved-art" class:empty={!savedList.length}>
            {#each savedList.slice(0, 4) as album, index (album.id)}<img use:cover={album} alt="" loading="lazy" style={`--i:${index}`} />{:else}<i>Nothing saved yet</i>{/each}
          </span>
          <strong>Saved records</strong>
          <span>{savedList.length ? 'Records you kept for later.' : 'Find something worth keeping.'}</span>
        </button>
        <footer>{savedList.length} {savedList.length === 1 ? 'record' : 'records'} · private</footer>
      </article>
      {#each mine as collection (collection.id)}
        <CollectionCard {collection} {profile} onOpen={openCollection} />
      {/each}
    </div>
  </section>

  {#if open}
    <section class="cv-detail" bind:this={detailEl} aria-label={`Collection: ${open.title}`} transition:slide={ease}>
      <header>
        <div>
          <h2>{open.title}</h2>
          {#if open.description}<p>{open.description}</p>{/if}
          <p class="cv-by">
            {#if open.own}By you · private · saved {archiveScope === 'account' ? 'to your account' : 'on this device'}{:else}By <button type="button" onclick={() => onOpenUser(open.user)}>@{open.user}</button> · {(open.likes || 0) + (social.likedCollections?.[open.id] ? 1 : 0)} likes · {open.saves} saves{/if}
          </p>
        </div>
        <div class="cv-detail-actions">
          {#if open.own}
            <button type="button" class="cv-btn danger" onclick={() => { actions.deleteCollection(open.id); openId = null; }}>Delete</button>
          {:else}
            <button type="button" class="cv-btn" class:on={social.likedCollections?.[open.id]} aria-pressed={Boolean(social.likedCollections?.[open.id])} onclick={() => actions.likeCollection(open.id)}>{social.likedCollections?.[open.id] ? 'Liked' : 'Like'}</button>
          {/if}
          <button type="button" class="cv-btn" onclick={() => (openId = null)}>Close</button>
        </div>
      </header>

      {#if openAlbums.length}
        <ol class="cv-list">
          {#each openAlbums as album, index (album.id)}
            <li
              class:over={dragOver === index && dragFrom !== index}
              class:lifting={dragFrom === index}
              draggable={open.own}
              ondragstart={(event) => { dragFrom = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }}
              ondragover={(event) => { if (dragFrom >= 0) { event.preventDefault(); dragOver = index; } }}
              ondrop={(event) => { event.preventDefault(); drop(index); }}
              ondragend={() => { dragFrom = -1; dragOver = -1; }}
            >
              {#if open.own}<span class="grip" aria-hidden="true" data-cursor="view" data-cursor-label="Drag"><i></i><i></i><i></i></span>{/if}
              <span class="cv-n">{String(index + 1).padStart(2, '0')}</span>
              <button type="button" class="cv-rec" onclick={() => onOpenAlbum(album)} data-cursor="view" data-cursor-label="Open">
                <img use:cover={album} alt="" loading="lazy" />
                <span><strong>{album.title}</strong><small>{album.artist}{album.year ? `, ${album.year}` : ''}</small></span>
              </button>
              {#if open.own}
                <span class="cv-move">
                  <button type="button" disabled={index === 0} onclick={() => actions.reorderCollection(open.id, index, index - 1)} aria-label={`Move ${album.title} up`}>↑</button>
                  <button type="button" disabled={index === openAlbums.length - 1} onclick={() => actions.reorderCollection(open.id, index, index + 1)} aria-label={`Move ${album.title} down`}>↓</button>
                  <button type="button" onclick={() => actions.removeFromCollection(open.id, album.id)} aria-label={`Remove ${album.title}`}>×</button>
                </span>
              {/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="cv-quiet">This shelf is empty. Add its first record below.</p>
      {/if}

      {#if open.own}
        <div class="cv-add">
          <h3>Add a record</h3>
          <RecordPicker {region} exclude={open.albumIds} placeholder="Search for a record to add" onPick={(album) => actions.addToCollection(open.id, album)} />
        </div>
      {/if}
    </section>
  {/if}

  <section class="cv-block" aria-labelledby="cv-theirs">
    <h2 id="cv-theirs">From other listeners</h2>
    <p class="cv-sub">Sample collections, written by the house until accounts open.</p>
    <div class="cv-grid">
      {#each theirs as collection (collection.id)}
        <CollectionCard {collection} {profile} liked={Boolean(social.likedCollections?.[collection.id])} onOpen={openCollection} {onOpenUser} />
      {/each}
    </div>
  </section>

  <section class="cv-block" aria-labelledby="cv-paths">
    <div class="cv-row">
      <h2 id="cv-paths">Sonic paths</h2>
      <button type="button" class="cv-btn" aria-expanded={building} onclick={() => (building = !building)}>{building ? 'Close' : 'Map a path'}</button>
    </div>
    <p class="cv-sub">One record leads to the next. Follow a path to keep it close.</p>

    {#if building}
      <form class="cv-builder" onsubmit={publishPath} transition:slide={ease}>
        <div class="cv-builder-fields">
          <label>Name the path<input bind:value={pathTitle} maxlength="60" placeholder="One long night" required /></label>
          <label>Where does it go?<input bind:value={pathDesc} maxlength="200" placeholder="Optional" /></label>
        </div>
        {#if pathStops.length}
          <div class="cv-builder-strip">
            <SonicPathStrip albums={pathStops} compact label="Your path so far" />
            <button type="button" class="cv-link" onclick={() => (pathStops = pathStops.slice(0, -1))}>Remove last stop</button>
          </div>
        {:else}
          <p class="cv-quiet">Choose the record the path starts from.</p>
        {/if}
        <RecordPicker {region} exclude={pathStops.map((album) => album.id)} placeholder={pathStops.length ? 'Where does it lead next?' : 'Search for the first record'} onPick={(album) => (pathStops = [...pathStops, album].slice(0, 8))} />
        <button type="submit" class="cv-btn solid" disabled={pathStops.length < 2 || !pathTitle.trim()}>Publish path</button>
      </form>
    {/if}

    <div class="cv-paths">
      {#each paths as path (path.id)}
        {@const owner = memberFor(path.user, profile, communityData)}
        <article class="cv-path">
          <header>
            <div>
              <h3>{path.title}</h3>
              <p>
                {#if path.description}{path.description} · {/if}
                {#if path.own}by you{:else}<button type="button" onclick={() => onOpenUser(path.user)}>@{owner?.username}</button> · sample{social.followedPaths?.[path.id] ? ' · you follow this' : ''}{/if}
              </p>
            </div>
            {#if path.own}
              <button type="button" class="cv-btn danger" onclick={() => actions.deletePath(path.id)}>Delete</button>
            {:else}
              <FollowButton small following={Boolean(social.followedPaths?.[path.id])} name={`the path ${path.title}`} onToggle={() => actions.followPath(path.id)} />
            {/if}
          </header>
          <SonicPathStrip albums={albumsIn(path)} {onOpenAlbum} label={path.title} />
        </article>
      {/each}
    </div>
  </section>
</section>

<style>
  .cv { padding: clamp(34px, 5vw, 72px) 0 40px; }
  .cv-head { display: grid; gap: 12px; max-width: 720px; }
  .cv-head h1 { margin: 0; color: var(--color-text-primary); font: 400 var(--text-3xl)/0.98 var(--font-display); letter-spacing: -0.025em; }
  .cv-head em { color: var(--atmo-highlight); }
  .cv-head p { margin: 0; color: var(--color-text-secondary); font-size: var(--text-lg); line-height: 1.5; }

  .cv-block { margin-top: clamp(40px, 6vw, 84px); }
  .cv-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .cv h2 { margin: 0; color: var(--color-text-primary); font: 400 var(--text-xl)/1.1 var(--font-display); letter-spacing: -0.01em; }
  .cv-sub { margin: 6px 0 0; color: var(--color-text-muted); font-size: 13px; }
  .cv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: clamp(26px, 3.4vw, 48px) clamp(22px, 3vw, 40px); margin-top: 26px; }

  .cv-btn { min-height: 36px; padding: 0 15px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 12.5px var(--font-sans); cursor: pointer; white-space: nowrap; }
  .cv-btn:hover:not(:disabled) { border-color: var(--color-border-strong); color: var(--color-text-primary); }
  .cv-btn.solid, .cv-btn.on { border-color: var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .cv-btn.danger:hover { border-color: #d8705c; color: #d8705c; }
  .cv-btn:disabled { opacity: 0.4; cursor: default; }
  .cv-link { justify-self: start; padding: 0; border: 0; background: none; color: var(--color-text-muted); font: 12.5px var(--font-sans); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  .cv-form, .cv-builder { display: grid; gap: 14px; margin-top: 18px; padding: 20px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--color-surface) 55%, transparent); }
  .cv-form { grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto; align-items: end; }
  .cv-builder-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 14px; }
  .cv-builder > .cv-btn { justify-self: start; }
  .cv-builder-strip { display: grid; gap: 6px; }
  .cv label { display: grid; gap: 6px; color: var(--color-text-muted); font-size: 12px; }
  .cv label input { min-height: 42px; padding: 0 13px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: color-mix(in srgb, var(--color-background) 50%, transparent); color: var(--color-text-primary); font: 14px var(--font-sans); outline: 0; }
  .cv label input:focus { border-color: var(--atmo-highlight); box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 16%, transparent); }

  .cv-saved { display: grid; gap: 12px; }
  .cv-saved > button { display: grid; gap: 5px; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .cv-saved-art { position: relative; display: block; aspect-ratio: 1.86; margin-bottom: 11px; }
  .cv-saved-art img { position: absolute; top: 6%; left: calc(var(--i) * 17%); width: 49%; aspect-ratio: 1; border-radius: var(--radius-xs); object-fit: cover; box-shadow: -8px 10px 26px rgba(0, 0, 0, 0.42); z-index: calc(4 - var(--i)); rotate: calc(var(--i) * 1.6deg - 2deg); }
  .cv-saved-art.empty { display: grid; place-items: center; border: 1px dashed var(--color-border); border-radius: var(--radius-md); }
  .cv-saved-art i { color: var(--color-text-muted); font: normal 12px var(--font-sans); }
  .cv-saved strong { color: var(--color-text-primary); font: 400 clamp(1.25rem, 1.6vw, 1.55rem)/1.1 var(--font-display); }
  .cv-saved > button > span:last-child { color: var(--color-text-secondary); font-size: 13px; }
  .cv-saved footer { color: var(--color-text-muted); font-size: 12px; }

  .cv-detail { margin-top: 34px; padding: clamp(20px, 3vw, 36px); border: 1px solid var(--atmo-border); border-radius: var(--radius-xl); background: linear-gradient(160deg, color-mix(in srgb, var(--atmo-dominant) 12%, transparent), transparent 60%), color-mix(in srgb, var(--color-surface) 70%, transparent); scroll-margin-top: 150px; }
  .cv-detail > header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .cv-detail h2 { font-size: var(--text-2xl); }
  .cv-detail header p { margin: 8px 0 0; max-width: 56ch; color: var(--color-text-secondary); }
  .cv-detail .cv-by, .cv-path p { color: var(--color-text-muted); font-size: 13px; }
  .cv-by button, .cv-path p button { padding: 0; border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; }
  .cv-by button:hover, .cv-path p button:hover { color: var(--atmo-highlight); }
  .cv-detail-actions { display: flex; gap: 8px; }

  .cv-list { display: grid; margin: 24px 0 0; padding: 0; list-style: none; }
  .cv-list li { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 10px 6px; border-top: 1px solid var(--feed-rule); transition: background-color var(--dur-micro) var(--ease-out), opacity var(--dur-micro) var(--ease-out); }
  .cv-list li:not(:has(.grip)) { grid-template-columns: auto minmax(0, 1fr); }
  .cv-list li.over { background: color-mix(in srgb, var(--atmo-highlight) 12%, transparent); box-shadow: inset 0 2px 0 var(--atmo-highlight); }
  .cv-list li.lifting { opacity: 0.4; }
  .grip { display: grid; gap: 3px; padding: 8px 4px; cursor: grab; }
  .grip i { display: block; width: 14px; height: 1.5px; background: var(--color-text-muted); }
  .cv-n { color: var(--color-text-muted); font: 500 11px var(--font-mono); }
  .cv-rec { display: grid; grid-template-columns: 52px minmax(0, 1fr); align-items: center; gap: 14px; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .cv-rec img { width: 52px; height: 52px; border-radius: var(--radius-xs); object-fit: cover; background: var(--color-surface-raised); }
  .cv-rec span { display: grid; gap: 2px; min-width: 0; }
  .cv-rec strong { overflow: hidden; color: var(--color-text-primary); font: 400 1.2rem/1.15 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .cv-rec:hover strong { color: var(--atmo-highlight); }
  .cv-rec small { color: var(--color-text-muted); font-size: 12.5px; }
  .cv-move { display: flex; gap: 4px; }
  .cv-move button { width: 30px; height: 30px; padding: 0; border: 1px solid var(--color-border-subtle); border-radius: 50%; background: transparent; color: var(--color-text-secondary); font: 13px var(--font-sans); cursor: pointer; }
  .cv-move button:hover:not(:disabled) { border-color: var(--atmo-highlight); color: var(--color-text-primary); }
  .cv-move button:disabled { opacity: 0.3; cursor: default; }
  .cv-quiet { margin: 18px 0 0; color: var(--color-text-muted); font-size: 13.5px; }
  .cv-add { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--feed-rule); }
  .cv-add h3 { margin: 0 0 12px; color: var(--color-text-secondary); font: 500 13px var(--font-sans); }

  .cv-paths { display: grid; margin-top: 12px; }
  .cv-path { padding: 26px 0; border-top: 1px solid var(--feed-rule); min-width: 0; }
  .cv-path:first-child { border-top: 0; }
  .cv-path header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 14px; }
  .cv-path h3 { margin: 0; color: var(--color-text-primary); font: 400 clamp(1.5rem, 2.2vw, 2rem)/1.05 var(--font-display); letter-spacing: -0.015em; }
  .cv-path p { margin: 6px 0 0; }

  @media (max-width: 760px) {
    .cv-form, .cv-builder-fields { grid-template-columns: 1fr; }
    .cv-list li { gap: 10px; }
    .grip { display: none; }
    .cv-list li { grid-template-columns: auto minmax(0, 1fr) auto; }
  }
  @media (prefers-reduced-motion: reduce) { .cv-list li { transition: none; } }
</style>
