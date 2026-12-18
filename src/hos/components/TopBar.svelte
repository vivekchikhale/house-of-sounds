<script>
  import { untrack } from 'svelte';
  import { onMount } from 'svelte';
  import Wordmark from './Wordmark.svelte';
  import AtmospherePicker from './AtmospherePicker.svelte';
  import UserAvatar from './UserAvatar.svelte';
  import NotificationBell from './NotificationBell.svelte';
  import { magnetic } from '../lib/actions.js';
  import { getAlbumTheme, resolveCoverUrl } from '../data/albums.js';

  let {
    tab = 'discover',
    showingSaved = false,
    diaryCount = 0,
    savedCount = 0,
    featuredAlbums = [],
    activeAtmosphere = null,
    atmosphereMode = 'auto',
    surfaceMode = 'auto',
    activeTheme = null,
    globalQuery = $bindable(''),
    searchInput = $bindable(),
    onGoHome,
    onSelectTab,
    onSearchOpen,
    onSearchInput,
    onSearchSubmit,
    onOpenDeck,
    onSetSurfaceMode = null,
    onSetAtmosphereMode = null,
    onPreviewAtmosphere = null,
    profile = null,
    profileActive = false,
    onOpenProfile = null,
    accountHandle = '',
    archiveSyncStatus = 'local',
    onAccount = null,
    logs = {},
    saved = {},
    region = 'us',
    onOpenAlbum = null,
    socialNotifications = [],
    onMarkSocialNotifications = null,
    onOpenSocialUser = null
  } = $props();

  let archiveSyncLabel = $derived.by(() => {
    if (!accountHandle) return 'Local';
    if (archiveSyncStatus === 'loading') return 'Syncing';
    if (archiveSyncStatus === 'saving') return 'Saving';
    if (archiveSyncStatus === 'error') return 'Retrying';
    return 'Synced';
  });
  let archiveSyncDescription = $derived.by(() => {
    if (!accountHandle) return 'Guest archive is saved on this device. Sign in to sync it across devices.';
    if (archiveSyncStatus === 'loading') return 'Loading your private archive from your account.';
    if (archiveSyncStatus === 'saving') return 'Saving your private archive to your account.';
    if (archiveSyncStatus === 'error') return 'Your local changes are saved. Archive sync will retry when the account service is reachable.';
    return 'Your private listening archive is synced to your account.';
  });

  const navItems = [
    {
      id: 'discover',
      label: 'Discover',
      icon: 'M12 3a9 9 0 100 18 9 9 0 000-18z M15.5 8.5l-2 5-5 2 2-5z'
    },
    {
      id: 'trending',
      label: 'Charts',
      wide: true,
      icon: 'M3 17l6-6 4 4 8-8 M15 7h6v6'
    },
    {
      id: 'dna',
      label: 'Taste DNA',
      short: 'DNA',
      icon: 'M6 6h5v5H6z M13 13h5v5h-5z M11 8.5h4.5V13 M8.500 11v4.500H13'
    },
    {
      id: 'community',
      label: 'Feed',
      icon: 'M4 6h16 M4 12h10 M4 18h13 M18 11l2 1-2 1z'
    },
    {
      id: 'collections',
      label: 'Collections',
      short: 'Lists',
      icon: 'M4 5h7v7H4z M13 5h7v7h-7z M4 14h7v5H4z M13 14h7v5h-7z'
    },
    {
      id: 'diary',
      label: 'Diary',
      icon: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z M5 17a3 3 0 013-3h11'
    },
    {
      id: 'wishlist',
      label: 'Saved',
      wide: true,
      icon: 'M12 20s-7-4.5-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.5-9 9-9 9z'
    }
  ];

  let segEl = $state();
  let menuRoot = $state();
  let atmoRoot = $state();
  let archiveMenuOpen = $state(false);
  let atmoMenuOpen = $state(false);
  let ind = $state({ x: 0, w: 0, on: false, animate: false });
  let progress = $state(0);
  let searchModifier = $state('Ctrl');

  let menuGroups = $derived([
    {
      title: 'Explore your listening',
      items: [
        { id: 'discover', label: 'Discover', detail: 'Explore the record collection' },
        { id: 'trending', label: 'Charts', detail: 'Explore public Apple Music charts' },
        { id: 'dna', label: 'Taste DNA', detail: 'See the patterns and connections in your listening' }
      ]
    },
    {
      title: 'Hear it with others',
      items: [
        { id: 'community', label: 'Feed', detail: 'A journal of what listeners are hearing' },
        { id: 'collections', label: 'Collections & paths', detail: 'Curated shelves and record-to-record journeys' },
        { id: 'profile', label: 'Your profile', detail: 'Your taste, drawn from your diary' },
        accountHandle
          ? { id: 'account', label: 'Sign out', detail: `Signed in as @${accountHandle}` }
          : { id: 'account', label: 'Sign in or create account', detail: 'You are looking around as a guest' }
      ]
    },
    {
      title: 'Keep what you hear',
      items: [
        { id: 'diary', label: 'Listening diary', detail: 'Your notes, dates and ratings' },
        { id: 'feed', label: 'Recent activity', detail: 'A timeline of your listening' },
        { id: 'wishlist', label: 'Saved records', detail: 'Albums to come back to' }
      ]
    }
  ]);

  function measure() {
    const activeBtn = segEl?.querySelector('button.active');
    if (activeBtn && activeBtn.offsetWidth > 0) {
      // Read the previous indicator without subscribing: this runs inside an
      // effect, and tracking `ind` here would make the effect retrigger itself.
      const prev = untrack(() => ind);
      const x = activeBtn.offsetLeft;
      const w = activeBtn.offsetWidth;
      if (prev.on && prev.x === x && prev.w === w) return;
      ind = { x, w, on: true, animate: prev.on };
    } else if (untrack(() => ind.on)) {
      // No visible tab is current (a profile, or a tab folded away on phones).
      ind = { ...untrack(() => ind), on: false, animate: false };
    }
  }

  $effect(() => {
    tab;
    showingSaved;
    segEl;
    measure();
    requestAnimationFrame(measure);
    document.fonts?.ready.then(measure);
  });

  const isActive = (id) =>
    id === 'wishlist'
      ? tab === 'discover' && showingSaved
      : id === 'discover'
        ? tab === 'discover' && !showingSaved
        : tab === id;

  function chooseMenuItem(id) {
    archiveMenuOpen = false;
    if (id === 'profile') onOpenProfile?.();
    else if (id === 'account') onAccount?.();
    else onSelectTab(id);
  }

  function handleWindowClick(event) {
    // composedPath() is fixed when the click is dispatched. `contains()` is not:
    // choosing a result replaces that row, so the pressed element is already
    // gone by the time this runs and the panel used to close under the pointer.
    const path = event.composedPath?.() || [];
    const inside = (root) => Boolean(root && (path.includes(root) || root.contains(event.target)));
    if (archiveMenuOpen && !inside(menuRoot)) archiveMenuOpen = false;
    if (atmoMenuOpen && !inside(atmoRoot)) atmoMenuOpen = false;
  }

  function handleWindowKeydown(event) {
    if (event.key === 'Escape') {
      archiveMenuOpen = false;
      atmoMenuOpen = false;
    }
  }

  // The bar folds its tab row away while reading down and returns on the way up.
  let compact = $state(false);
  let scrolled = $state(false);
  let lastY = 0;

  function handleScroll() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    progress = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    scrolled = y > 8;
    const delta = y - lastY;
    // Folding changes the bar's height, and the browser nudges the scroll
    // position to keep the page still. Ignore scroll while the fold settles
    // or that nudge reads as the listener changing direction.
    if (performance.now() < settleUntil) {
      lastY = y;
      if (y < 120) setCompact(false);
      return;
    }
    if (y < 120) setCompact(false);
    else if (delta > 6 && !archiveMenuOpen && !atmoMenuOpen) setCompact(true);
    else if (delta < -6) setCompact(false);
    if (Math.abs(delta) > 6) lastY = y;
  }

  let settleUntil = 0;
  function setCompact(next) {
    if (compact === next) return;
    compact = next;
    settleUntil = performance.now() + 420;
  }

  onMount(() => {
    handleScroll();
    measure();
    const platform = navigator.userAgentData?.platform || navigator.platform || '';
    searchModifier = /Mac|iPhone|iPad/i.test(platform) ? '⌘' : 'Ctrl';
    if (typeof ResizeObserver !== 'undefined' && segEl) {
      const ro = new ResizeObserver(measure);
      ro.observe(segEl);
      return () => ro.disconnect();
    }
  });
</script>

<svelte:window
  onresize={() => {
    measure();
    handleScroll();
  }}
  onscroll={handleScroll}
  onclick={handleWindowClick}
  onkeydown={handleWindowKeydown}
/>

<header class="topbar" class:compact class:scrolled onfocusin={() => (compact = false)}>
  <span class="scroll-progress" style={`transform:scaleX(${progress.toFixed(4)})`} aria-hidden="true"></span>
  <div class="topbar-inner">
    <div class="topbar-brand" bind:this={menuRoot}>
      <Wordmark compact onclick={onGoHome} />
      <button
        class="browse-toggle"
        type="button"
        aria-expanded={archiveMenuOpen}
        aria-controls="archive-menu"
        onclick={() => (archiveMenuOpen = !archiveMenuOpen)}
      >
        <span>Browse</span>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="m3.5 6 4.5 4 4.5-4" />
        </svg>
      </button>

      {#if archiveMenuOpen}
        <div class="archive-menu-panel" id="archive-menu" role="region" aria-label="Browse House of Sounds">
          <div class="archive-menu-intro">
            <span>House of Sounds</span>
            <h2>Follow what stays with you.</h2>
            <p>Move between new discoveries and the records already in your story.</p>
          </div>
          <div class="archive-menu-groups">
            {#each menuGroups as group (group.title)}
              <div class="archive-menu-group">
                <h3>{group.title}</h3>
                {#each group.items as item (item.id)}
                  <button type="button" onclick={() => chooseMenuItem(item.id)}>
                    <span class="archive-menu-item-copy">
                      <strong>{item.label}</strong>
                      <small>{item.detail}</small>
                    </span>
                    {#if item.id === 'diary' && diaryCount}
                      <em>{diaryCount}</em>
                    {:else if item.id === 'wishlist' && savedCount}
                      <em>{savedCount}</em>
                    {/if}
                    <span class="archive-menu-arrow" aria-hidden="true">↗</span>
                  </button>
                {/each}
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <nav class="seg" class:ind-ready={ind.on} aria-label="Main navigation" bind:this={segEl}>
      <span
        class="ind"
        class:on={ind.on}
        class:animate={ind.animate}
        style={`transform:translateX(${ind.x}px);width:${ind.w}px`}
      ></span>
      {#each navItems as n}
        <button
          type="button"
          class:active={isActive(n.id)}
          class:wide-only={n.wide}
          onclick={() => onSelectTab(n.id)}
          aria-current={isActive(n.id) ? 'page' : undefined}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d={n.icon} />
          </svg>
          {#if n.short}<span class="lbl-long">{n.label}</span><span class="lbl-short">{n.short}</span>{:else}<span>{n.label}</span>{/if}
          {#if n.id === 'diary' && diaryCount}
            <em class="badge">{diaryCount}</em>
          {/if}
          {#if n.id === 'wishlist' && savedCount}
            <em class="badge">{savedCount}</em>
          {/if}
        </button>
      {/each}
    </nav>

    <div class="topbar-right">
      <button
        type="button"
        class="mobile-search-button"
        aria-label="Open music search"
        onclick={onSearchOpen}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      </button>
      <form class="global-search-trigger" onsubmit={onSearchSubmit} role="search">
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          bind:this={searchInput}
          bind:value={globalQuery}
          placeholder="Albums, artists, songs"
          aria-label="Search artists, albums, and songs"
          aria-keyshortcuts={searchModifier === '⌘' ? 'Meta+K' : 'Control+K'}
          onfocus={() => onSearchOpen?.()}
          oninput={(event) => onSearchInput?.(event.currentTarget.value)}
        />
        <button class="search-submit" type="submit" aria-label="Search">→</button>
        <kbd>{searchModifier} K</kbd>
      </form>

      {#if onSetAtmosphereMode || onSetSurfaceMode}
        <div class="atmo-control" bind:this={atmoRoot}>
          <button
            type="button"
            class="atmo-pill"
            class:open={atmoMenuOpen}
            aria-expanded={atmoMenuOpen}
            aria-label="Appearance and album atmosphere settings"
            title={`Theme: ${surfaceMode.toUpperCase()} · ${activeTheme?.moodLabel || activeAtmosphere?.title || 'Auto'}`}
            onclick={() => (atmoMenuOpen = !atmoMenuOpen)}
          >
            <span class="atmo-dot" aria-hidden="true"></span>
            <span class="atmo-pill-label">
              {surfaceMode === 'light'
                ? 'Light Paper'
                : surfaceMode === 'dark'
                  ? 'Dark Studio'
                  : activeTheme?.moodLabel || 'Auto Room'}
            </span>
          </button>

          {#if atmoMenuOpen}
            <div class="atmo-popover" role="dialog" aria-label="Appearance and atmosphere">
              <div class="atmo-popover-head">
                <span>Appearance</span>
                <small>{surfaceMode === 'auto' ? 'Follows record' : surfaceMode === 'light' ? 'Gallery Paper' : 'Obsidian Dark'}</small>
              </div>
              {#if onSetSurfaceMode}
                <div class="surface-switch" role="group" aria-label="Surface appearance mode">
                  <button
                    type="button"
                    class:active={surfaceMode === 'auto'}
                    onclick={() => onSetSurfaceMode('auto')}
                  >
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>
                    Auto
                  </button>
                  <button
                    type="button"
                    class:active={surfaceMode === 'dark'}
                    onclick={() => onSetSurfaceMode('dark')}
                  >
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
                    Dark
                  </button>
                  <button
                    type="button"
                    class:active={surfaceMode === 'light'}
                    onclick={() => onSetSurfaceMode('light')}
                  >
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72 1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42m12.72-12.72 1.42-1.42"/></svg>
                    Light
                  </button>
                </div>
              {/if}

              {#if onSetAtmosphereMode}
                <div class="atmo-subhead">
                  <span>Album Palette</span>
                  {#if atmosphereMode === 'locked'}
                    <button
                      type="button"
                      class="atmo-reset-link"
                      onclick={() => onSetAtmosphereMode('default')}
                    >
                      Restore default
                    </button>
                  {:else}
                    <small>Live room</small>
                  {/if}
                </div>
                <div class="atmo-swatches">
                  {#each featuredAlbums as album (album.id)}
                    {@const palette = getAlbumTheme(album, surfaceMode)}
                    {@const isChosen = atmosphereMode === 'locked' && activeAtmosphere?.id === album.id}
                    <button
                      type="button"
                      class:active={isChosen}
                      onclick={() => {
                        onSetAtmosphereMode('locked', album);
                        atmoMenuOpen = false;
                      }}
                    >
                      <img src={resolveCoverUrl(album)} alt="" width="28" height="28" loading="lazy" />
                      <span>
                        <b>{album.title}</b>
                        <small>{palette.moodLabel}</small>
                      </span>
                      <i style={`background: ${palette.highlight};`} aria-hidden="true"></i>
                    </button>
                  {/each}
                </div>
                {#if surfaceMode === 'auto'}
                  <AtmospherePicker
                    light={activeTheme?.colorScheme === 'light'}
                    activeAlbum={activeAtmosphere}
                    locked={atmosphereMode === 'locked'}
                    onPreview={onPreviewAtmosphere}
                    onApply={(album) => {
                      onSetAtmosphereMode('locked', album);
                      atmoMenuOpen = false;
                    }}
                    onReset={() => onSetAtmosphereMode('default')}
                  />
                {/if}
              {/if}
            </div>
          {/if}
        </div>
      {/if}

      {#if onOpenDeck}
        <button
          type="button"
          class="deck-btn"
          onclick={onOpenDeck}
          aria-label="Open local audio deck"
          title="Local audio deck"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </svg>
          <span class="deck-label">Deck</span>
        </button>
      {/if}

      <span
        class="archive-sync"
        class:sync-saving={archiveSyncStatus === 'saving' && Boolean(accountHandle)}
        class:sync-error={archiveSyncStatus === 'error' && Boolean(accountHandle)}
        class:sync-local={!accountHandle}
        role="status"
        aria-live="polite"
        aria-label={archiveSyncDescription}
        title={archiveSyncDescription}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7.5 18.5H17a4 4 0 0 0 .4-8A5.7 5.7 0 0 0 6.3 9a4.8 4.8 0 0 0 1.2 9.5Z" />
          {#if accountHandle && archiveSyncStatus === 'synced'}<path d="m9.3 13.8 1.8 1.8 3.7-4" />{/if}
        </svg>
        <i aria-hidden="true"></i>
        <span class="archive-sync-copy">{archiveSyncLabel}</span>
      </span>

      <NotificationBell {logs} {saved} {region} {onOpenAlbum} {socialNotifications} {onMarkSocialNotifications} {onOpenSocialUser} />

      {#if onOpenProfile}
        <button
          type="button"
          class="profile-btn"
          class:active={profileActive}
          use:magnetic={{ strength: 0.3 }}
          onclick={onOpenProfile}
          aria-label="Open your profile"
          aria-current={profileActive ? 'page' : undefined}
          title="Your profile"
        >
          <UserAvatar member={{ ...profile, isMe: true }} size={34} />
        </button>
      {/if}
    </div>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: var(--z-nav);
    border-bottom: 1px solid transparent;
    background: color-mix(in srgb, var(--color-background) 62%, transparent);
    backdrop-filter: blur(14px);
    transition: background-color var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out);
  }

  .topbar.scrolled {
    border-bottom-color: var(--color-border-subtle);
    background: color-mix(in srgb, var(--color-background) 88%, transparent);
  }

  .topbar-inner { transition: padding var(--dur-base) var(--ease-out); }
  .topbar.compact .topbar-inner { padding-block: 7px; }

  .profile-btn {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
  }
  .profile-btn:hover, .profile-btn.active { border-color: var(--atmo-highlight); }

  .archive-sync {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-muted);
    font: 500 10px/1 var(--font-mono);
    white-space: nowrap;
  }
  .archive-sync svg { flex: none; }
  .archive-sync i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: #8bc8a2; }
  .archive-sync.sync-saving i { background: var(--atmo-highlight); animation: archive-sync-pulse 1.1s ease-in-out infinite; }
  .archive-sync.sync-error { color: #ffb9a9; }
  .archive-sync.sync-error i { background: #ff8a74; }
  .archive-sync.sync-local i { background: var(--color-text-muted); }
  @keyframes archive-sync-pulse { 50% { opacity: .38; transform: scale(.72); } }

  .lbl-short { display: none; }

  .scroll-progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -1px;
    height: 1.5px;
    background: linear-gradient(90deg, var(--atmo-dominant), var(--atmo-highlight));
    transform-origin: 0 50%;
    transition: transform 90ms linear;
    box-shadow: 0 0 10px color-mix(in srgb, var(--atmo-highlight) 45%, transparent);
    pointer-events: none;
  }

  .topbar-inner {
    width: min(var(--container-max), 100%);
    margin: 0 auto;
    padding: 12px var(--gutter);
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
  }

  .topbar-brand {
    position: relative;
    justify-self: start;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .browse-toggle {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12px;
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out);
  }

  .browse-toggle:hover,
  .browse-toggle[aria-expanded='true'] {
    border-color: var(--atmo-border);
    background: var(--color-glass);
    color: var(--color-text-primary);
  }

  .browse-toggle svg {
    transition: transform var(--dur-micro) var(--ease-out);
  }

  .browse-toggle[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }

  .archive-menu-panel {
    position: absolute;
    top: calc(100% + 17px);
    left: 0;
    z-index: 90;
    display: grid;
    grid-template-columns: minmax(180px, 0.82fr) minmax(260px, 1.18fr);
    gap: clamp(20px, 3vw, 36px);
    width: min(680px, calc(100vw - 40px));
    max-height: min(72svh, 520px);
    overflow: auto;
    padding: clamp(20px, 3vw, 30px);
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface-raised) 93%, transparent);
    box-shadow: 0 26px 72px rgba(0, 0, 0, 0.38);
    backdrop-filter: blur(22px);
    animation: archive-menu-in 220ms var(--ease-out) both;
  }

  .archive-menu-intro {
    align-self: stretch;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-end;
    padding: 22px 18px;
    border-radius: var(--radius-md);
    background: linear-gradient(150deg, color-mix(in srgb, var(--atmo-dominant) 34%, var(--color-surface)), var(--color-surface));
  }

  .archive-menu-intro > span {
    color: var(--atmo-highlight);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .archive-menu-intro h2 {
    margin: 15px 0 8px;
    font: 400 clamp(1.65rem, 2vw, 2.2rem) / 0.98 var(--font-display);
    letter-spacing: -0.025em;
  }

  .archive-menu-intro p {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.55;
  }

  .archive-menu-groups {
    display: grid;
    align-content: start;
    gap: 22px;
  }

  .archive-menu-group h3 {
    margin: 0 0 6px;
    color: var(--color-text-muted);
    font-size: 11px;
    font-weight: 500;
  }

  .archive-menu-group button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: background var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out);
  }

  .archive-menu-group button:hover,
  .archive-menu-group button:focus-visible {
    background: color-mix(in srgb, var(--atmo-dominant) 21%, transparent);
  }

  .archive-menu-item-copy {
    display: grid;
    gap: 2px;
    flex: 1;
  }

  .archive-menu-item-copy strong {
    font-size: 13px;
    font-weight: 500;
  }

  .archive-menu-item-copy small {
    color: var(--color-text-muted);
    font-size: 11px;
  }

  .archive-menu-group em {
    min-width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-pill);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 10px;
    font-style: normal;
  }

  .archive-menu-arrow {
    color: var(--atmo-highlight);
    opacity: 0;
    transform: translate(-3px, 3px);
    transition: opacity var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }

  .archive-menu-group button:hover .archive-menu-arrow,
  .archive-menu-group button:focus-visible .archive-menu-arrow {
    opacity: 1;
    transform: translate(0, 0);
  }

  @keyframes archive-menu-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  .seg {
    position: relative;
    display: flex;
    gap: 2px;
    padding: 4px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-surface);
  }

  .ind {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 0;
    border-radius: 999px;
    background: var(--atmo-dominant);
    opacity: 0;
  }

  .ind.animate {
    transition:
      transform 0.55s var(--ease-out),
      width 0.55s var(--ease-out),
      background var(--dur-accent) var(--ease-in-out);
  }

  .ind.on {
    opacity: 1;
  }

  .seg button {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out);
  }

  .seg button:hover {
    color: var(--color-text-primary);
  }

  .seg button.active {
    color: var(--atmo-on-accent);
  }

  .seg:not(.ind-ready) button.active {
    background: var(--atmo-dominant);
  }

  .seg svg {
    width: 16px;
    height: 16px;
    flex: none;
  }

  .badge {
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    display: grid;
    place-items: center;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    color: currentColor;
    font: 500 10.5px var(--font-mono);
    font-style: normal;
  }

  .topbar-right {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .global-search-trigger {
    display: flex;
    align-items: center;
    gap: 7px;
    width: clamp(160px, 14.5vw, 220px);
    min-height: 40px;
    padding: 5px 8px 5px 12px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-surface-raised);
    color: var(--atmo-highlight);
    transition: border-color var(--dur-micro) var(--ease-out), background var(--dur-backdrop) var(--ease-in-out), box-shadow var(--dur-micro) var(--ease-out);
  }

  .mobile-search-button {
    display: none;
    place-items: center;
    flex: none;
    width: 38px;
    height: 38px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--atmo-highlight);
    cursor: pointer;
    transition: border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }

  .mobile-search-button:hover {
    border-color: var(--atmo-highlight);
    background: var(--color-surface-raised);
    transform: translateY(-1px);
  }

  .atmo-control {
    position: relative;
    flex: none;
  }

  .atmo-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 38px;
    padding: 0 11px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-surface);
    color: var(--color-text-secondary);
    font-size: 12px;
    cursor: pointer;
    transition: border-color var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out);
  }

  .atmo-pill:hover,
  .atmo-pill.open {
    border-color: var(--atmo-highlight);
    color: var(--color-text-primary);
  }

  .atmo-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--atmo-highlight);
    box-shadow: 0 0 10px var(--atmo-dominant);
    flex: none;
  }

  .atmo-popover {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    z-index: 90;
    width: min(336px, calc(100vw - 24px));
    padding: 15px;
    border: 1px solid var(--color-border);
    border-radius: 16px;
    background: color-mix(in srgb, var(--color-surface-raised) 96%, transparent);
    backdrop-filter: blur(22px);
    box-shadow: var(--shadow-deep);
    animation: hos-pop-in 180ms var(--ease-out) both;
  }

  @keyframes hos-pop-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  .atmo-popover-head,
  .atmo-subhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 9px;
    font: 500 10px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .atmo-popover-head small,
  .atmo-subhead small {
    color: var(--atmo-highlight);
  }

  .atmo-subhead {
    margin: 14px 0 8px;
  }

  .atmo-reset-link {
    padding: 2px 8px;
    border: 1px solid var(--atmo-border);
    border-radius: 999px;
    background: transparent;
    color: var(--atmo-highlight);
    font: 500 9.5px/1.2 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .surface-switch {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-background) 62%, transparent);
  }

  .surface-switch button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 8px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: var(--color-text-secondary);
    font: 500 11.5px/1.2 var(--font-sans);
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro), border-color var(--dur-micro), transform 140ms var(--ease-out);
  }

  .surface-switch button:hover {
    color: var(--color-text-primary);
  }

  .surface-switch button.active {
    border-color: var(--atmo-border);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  .atmo-swatches {
    display: grid;
    gap: 4px;
    max-height: 176px;
    overflow-y: auto;
  }

  .atmo-swatches button {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 10px;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--color-text-secondary);
    text-align: left;
    cursor: pointer;
    transition: background var(--dur-micro), border-color var(--dur-micro), transform 140ms var(--ease-out);
  }

  .atmo-swatches button:hover,
  .atmo-swatches button.active {
    background: color-mix(in srgb, var(--atmo-dominant) 14%, transparent);
    border-color: var(--atmo-border);
    color: var(--color-text-primary);
  }

  .atmo-swatches img {
    width: 28px;
    height: 28px;
    border-radius: 5px;
    object-fit: cover;
  }

  .atmo-swatches i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    justify-self: end;
  }

  .atmo-swatches b {
    display: block;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .atmo-swatches small {
    display: block;
    font: 400 10px/1.2 var(--font-mono);
    color: var(--color-text-muted);
  }

  .deck-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 38px;
    padding: 0 12px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-surface);
    color: var(--color-text-secondary);
    font-size: 12.5px;
    cursor: pointer;
    flex: none;
    transition:
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .deck-btn:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
  }

  .global-search-trigger:focus-within {
    border-color: var(--atmo-highlight);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 18%, transparent);
  }

  .global-search-trigger:hover {
    border-color: var(--atmo-border);
    background: var(--color-surface-raised);
  }

  .global-search-trigger input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 13px;
  }

  .global-search-trigger input::placeholder {
    color: var(--color-text-muted);
  }

  .global-search-trigger kbd {
    padding: 1px 6px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 4px;
    color: var(--color-text-muted);
    font: 11px var(--font-mono);
  }

  .search-submit {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid var(--atmo-border);
    border-radius: 50%;
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 13px;
    cursor: pointer;
    transition:
      background var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out);
  }

  .search-submit:hover {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  @media (max-width: 1560px) {
    .topbar-inner {
      grid-template-columns: 1fr auto;
    }

    .seg {
      grid-column: 1 / -1;
      order: 3;
      justify-self: center;
    }

    .global-search-trigger {
      width: 100%;
      max-width: 290px;
    }
  }

  /* Two-row bar: the tab row folds away on the way down the page. */
  @media (min-width: 761px) and (max-width: 1560px) {
    .seg {
      transition:
        margin-top var(--dur-base) var(--ease-out),
        opacity var(--dur-micro) var(--ease-out),
        visibility 0s linear 0s;
    }

    .topbar.compact .seg {
      margin-top: -58px;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition:
        margin-top var(--dur-base) var(--ease-out),
        opacity var(--dur-micro) var(--ease-out),
        visibility 0s linear var(--dur-base);
    }
  }

  @media (max-width: 760px) {
    .seg button.wide-only { display: none; }
    .lbl-long { display: none; }
    .lbl-short { display: inline; }
    .profile-btn { width: 36px; height: 36px; }
    /* Narrow phones: the profile stays one tap away in the Browse menu. */
    @media (max-width: 480px) { .profile-btn { display: none; } }

    /* Keep the fixed mobile navigation anchored to the viewport. A backdrop
       filter on this sticky header would otherwise become its containing block. */
    .topbar {
      background: var(--color-background);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    .topbar-inner {
      padding: 10px 16px;
    }

    .browse-toggle {
      width: 38px;
      min-width: 38px;
      justify-content: center;
      padding: 0;
    }

    .browse-toggle span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }

    .archive-menu-panel {
      grid-template-columns: 1fr;
      gap: 14px;
      top: calc(100% + 12px);
      left: -4px;
      max-height: min(72svh, 560px);
      padding: 14px;
    }

    .archive-menu-intro {
      min-height: 130px;
      padding: 16px;
    }

    .archive-menu-intro h2 {
      margin-top: 8px;
      font-size: 1.7rem;
    }

    .seg {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      justify-self: stretch;
      position: fixed;
      left: 10px;
      right: 10px;
      bottom: 10px;
      width: auto;
      max-width: calc(100vw - 20px);
      margin: 0;
      z-index: var(--z-player);
      padding: 4px;
      gap: 2px;
      border-radius: 18px;
      border: 1px solid var(--color-border);
      background: color-mix(in srgb, var(--color-surface-raised) 94%, transparent);
      backdrop-filter: blur(14px);
      box-shadow: var(--shadow-soft);
    }

    .ind {
      top: 4px;
      bottom: 4px;
      border-radius: 14px;
    }

    .seg button {
      min-width: 0;
      flex-direction: column;
      justify-content: center;
      gap: 3px;
      padding: 7px 2px;
      border-radius: 14px;
      font-size: 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .seg svg {
      width: 15px;
      height: 15px;
    }

    .badge {
      position: absolute;
      top: 2px;
      right: 6px;
      min-width: 15px;
      height: 15px;
      font-size: 9px;
    }

    .global-search-trigger kbd,
    .deck-label,
    .atmo-pill-label {
      display: none;
    }

    .atmo-pill {
      width: 38px;
      justify-content: center;
      padding: 0;
    }

    .global-search-trigger {
      display: none;
    }

    .mobile-search-button {
      display: grid;
    }

    .topbar-right {
      gap: 6px;
    }

    .deck-btn {
      width: 38px;
      justify-content: center;
      padding: 0;
    }
  }

  @media (max-width: 1080px) {
    .archive-sync { width: 32px; min-width: 32px; padding: 0; gap: 0; }
    .archive-sync-copy { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  }

  @media (prefers-reduced-motion: reduce) {
    .archive-sync.sync-saving i { animation: none; }
  }

  /* Goduniverse: four controls and the wordmark share a 390px row. Tighten it rather than drop one. */
  @media (max-width: 480px) {
    .topbar .topbar-inner { padding-inline: 12px; gap: 6px; }
    .topbar .topbar-brand { gap: 5px; }
    .topbar .topbar-right { gap: 5px; --bell-size: 34px; }
    .topbar .browse-toggle,
    .topbar .mobile-search-button,
    .topbar .atmo-pill,
    .topbar .deck-btn { width: 34px; min-width: 34px; height: 34px; padding: 0; justify-content: center; }
    .topbar .deck-btn .deck-label { display: none; }
  }
</style>
