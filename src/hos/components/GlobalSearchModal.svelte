<script>
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import { cover } from '../lib/actions.js';
  import { normalizeSearchText, pickTopMatch } from '../lib/search.js';
  import UserAvatar from './UserAvatar.svelte';

  let {
    open = false,
    query = $bindable(''),
    searchInput = $bindable(),
    loading = false,
    error = '',
    results = { artists: [], albums: [], songs: [] },
    hints = [],
    suggestions = [],
    recentSearches = [],
    onClose,
    onSubmit,
    onSearchInput,
    onChooseArtist,
    onChooseAlbum,
    onChooseTrack,
    onSetAtmosphere = null,
    onLogTrack,
    onUseSearchTerm,
    onQuickAction = null,
    community = { people: [], collections: [], posts: [], total: 0 },
    onOpenUser = null,
    onOpenShelves = null,
    onOpenFeed = null
  } = $props();

  let category = $state('all');
  let selectedIndex = $state(-1);
  let visibleCounts = $state({ artists: 20, albums: 20, tracks: 20 });
  const categories = [
    { id: 'all', label: 'All' },
    { id: 'artists', label: 'Artists' },
    { id: 'albums', label: 'Albums' },
    { id: 'tracks', label: 'Songs' },
    { id: 'community', label: 'People & posts' }
  ];

  let showCommunity = $derived((category === 'all' || category === 'community') && community.total > 0 && query.trim().length >= 2);

  const quickActions = [
    { id: 'discover', label: 'Discover', detail: 'The curated collection' },
    { id: 'diary', label: 'Diary', detail: 'Your private listening log' },
    { id: 'trending', label: 'Charts', detail: 'Apple top 25' },
    { id: 'feed', label: 'Activity', detail: 'Your local timeline' }
  ];

  let visibleSections = $derived.by(() => {
    const preview = { artists: 4, albums: 6, tracks: 6 };
    const all = [
      { kind: 'artist', key: 'artists', label: 'Artists', items: results.artists || [] },
      { kind: 'album', key: 'albums', label: 'Albums', items: results.albums || [] },
      { kind: 'track', key: 'tracks', label: 'Songs', items: results.songs || [] }
    ];
    return all
      .filter((section) => (category === 'all' || category === section.key) && section.items.length)
      .map((section) => ({
        ...section,
        total: section.items.length,
        items: section.items.slice(0, category === 'all' ? preview[section.key] : (visibleCounts[section.key] || 20))
      }));
  });

  let searchOptions = $derived(visibleSections.flatMap((section) =>
    section.items.map((item) => ({ kind: section.kind, item }))
  ));

  let featured = $derived.by(() => {
    if (category !== 'all') return null;
    const q = normalizeSearchText(query);
    const exactArtist = (results.artists || []).find((item) => normalizeSearchText(item.name) === q);
    const exactAlbum = (results.albums || []).find((item) => normalizeSearchText(item.title) === q);
    const exactTrack = (results.songs || []).find((item) => normalizeSearchText(item.title) === q);
    const option = exactArtist
      ? { kind: 'artist', item: exactArtist, exact: true }
      : exactAlbum
        ? { kind: 'album', item: exactAlbum, exact: true }
        : exactTrack
          ? { kind: 'track', item: exactTrack, exact: true }
          : searchOptions.length
            ? { ...pickTopMatch(query, searchOptions), exact: false }
            : null;
    return option;
  });

  function optionId(option) {
    return `search-option-${option.kind}-${encodeURIComponent(String(option.item.id))}`;
  }

  function choose(option) {
    if (!option) return;
    if (option.kind === 'artist') onChooseArtist?.(option.item);
    else if (option.kind === 'album') onChooseAlbum?.(option.item);
    else onChooseTrack?.(option.item);
  }

  function handleKeydown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!searchOptions.length) return;
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      selectedIndex = (selectedIndex + direction + searchOptions.length) % searchOptions.length;
      requestAnimationFrame(() => {
        const option = searchOptions[selectedIndex];
        if (option) document.getElementById(optionId(option))?.scrollIntoView({ block: 'nearest' });
      });
      return;
    }
    if (event.key === 'Enter' && selectedIndex >= 0 && searchOptions[selectedIndex]) {
      event.preventDefault();
      choose(searchOptions[selectedIndex]);
    }
  }

  function useTerm(term) {
    query = term;
    resetResultWindow();
    onUseSearchTerm?.(term);
    requestAnimationFrame(() => searchInput?.focus());
  }

  function resetResultWindow() {
    visibleCounts = { artists: 20, albums: 20, tracks: 20 };
    selectedIndex = -1;
  }

  function formatDuration(durationMs) {
    if (!Number.isFinite(durationMs) || durationMs <= 0) return '';
    const seconds = Math.floor(durationMs / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
</script>

{#if open}
  <div
    class="global-search-backdrop"
    role="presentation"
    transition:fade={{ duration: 160 }}
    onclick={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}
  >
    <div
      class="global-search-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-title"
      in:fly={{ y: 10, duration: 260, easing: expoOut }}
      out:fade={{ duration: 140 }}
    >
      <div class="global-search-heading">
        <div>
          <span class="eyebrow">HOUSE OF SOUNDS SEARCH</span>
          <h2 id="global-search-title">Find your next <em>listen.</em></h2>
        </div>
        <button type="button" class="search-close" onclick={onClose} aria-label="Close search">×</button>
      </div>

      <form class="global-search-form" onsubmit={onSubmit} role="search">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          bind:this={searchInput}
          bind:value={query}
          oninput={(event) => {
            resetResultWindow();
            onSearchInput?.(event.currentTarget.value);
          }}
          onkeydown={handleKeydown}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={searchOptions.length > 0}
          aria-controls="search-options"
          aria-activedescendant={selectedIndex >= 0 ? optionId(searchOptions[selectedIndex]) : undefined}
          placeholder="Artists, albums, tracks, or @handle"
          aria-label="Search artists, albums, tracks, or a listener handle"
          autocomplete="off"
        />
        {#if query}
          <button type="button" class="search-clear" onclick={() => useTerm('')} aria-label="Clear search">×</button>
        {/if}
        <button type="submit" class="search-submit" disabled={loading}>
          {loading ? 'Searching' : 'Search'}
        </button>
      </form>

      <div class="search-controls">
        <div class="search-categories" role="tablist" aria-label="Filter search results">
          {#each categories as item (item.id)}
            <button
              type="button"
              role="tab"
              aria-selected={category === item.id}
              class:active={category === item.id}
              onclick={() => {
                category = item.id;
                resetResultWindow();
              }}
            >
              {item.label}
              {#if item.id === 'artists' && results.artists?.length}<span>{results.artists.length}</span>{/if}
              {#if item.id === 'albums' && results.albums?.length}<span>{results.albums.length}</span>{/if}
              {#if item.id === 'tracks' && results.songs?.length}<span>{results.songs.length}</span>{/if}
              {#if item.id === 'community' && community.total && query.trim().length >= 2}<span>{community.total}</span>{/if}
            </button>
          {/each}
        </div>
        <span class="search-shortcut"><kbd>↑</kbd><kbd>↓</kbd> to navigate <kbd>Enter</kbd> to open</span>
      </div>

      {#if hints.length && query.trim().length >= 2}
        <div class="search-hints" role="group" aria-label="Autocomplete hints">
          {#each hints as hint (hint)}
            <button type="button" onclick={() => useTerm(hint)}>{hint}</button>
          {/each}
        </div>
      {/if}

      {#if error}
        <p class="global-search-message" role="status">{error}</p>
      {/if}

      {#if loading && !searchOptions.length && category !== 'community'}
        <div class="search-skeleton" role="status" aria-label="Searching Apple Music">
          {#each ['Artists', 'Albums', 'Songs'] as label, group}
            <div class="skeleton-group">
              <span class="skeleton-label">{label}</span>
              {#each Array(group === 0 ? 3 : 4) as _}
                <div class="skeleton-row" class:round={group === 0}><i></i><span><b></b><em></em></span></div>
              {/each}
            </div>
          {/each}
        </div>
      {:else if searchOptions.length}
        {#if featured}
          <button type="button" class="featured-result" onclick={() => choose(featured)}>
            <span class="featured-art">
              {#if featured.kind === 'artist'}
                <span class="artist-avatar">
                  {#if featured.item.artwork}
                    <img src={featured.item.artwork} alt="" referrerpolicy="no-referrer" />
                  {:else}
                    {featured.item.name.slice(0, 1)}
                  {/if}
                </span>
              {:else}
                <img use:cover={featured.item} alt="" />
              {/if}
            </span>
            <span class="featured-copy">
              <span class="featured-label">{featured.exact ? 'Exact match' : 'Top match'} · {featured.kind}</span>
              <strong>{featured.kind === 'artist' ? featured.item.name : featured.item.title}</strong>
              <small>
                {featured.kind === 'artist'
                  ? featured.item.genre
                  : `${featured.item.artist}${featured.kind === 'track' ? ` · ${featured.item.album}` : featured.item.year ? ` · ${featured.item.year}` : ''}`}
              </small>
            </span>
            <span class="featured-arrow" aria-hidden="true">↗</span>
          </button>
        {/if}

        <div
          id="search-options"
          class="global-results"
          class:all={category === 'all'}
          class:filtered={category !== 'all'}
          role="listbox"
          aria-label="Search results"
        >
          {#each visibleSections as section (section.key)}
            {@const offset = searchOptions.findIndex((option) => option.kind === section.kind)}
            <section class={`global-result-group section-${section.key}`} role="group" aria-label={section.label}>
              <h3>
                {section.label}<span>{category === 'all' ? section.total : `${section.items.length}/${section.total}`}</span>
                {#if category === 'all' && section.total > section.items.length}
                  <button
                    type="button"
                    class="see-all"
                    onclick={() => {
                      category = section.key;
                      resetResultWindow();
                    }}
                  >
                    See all <i aria-hidden="true">→</i>
                  </button>
                {/if}
              </h3>
              <div class="result-list">
                {#each section.items as item, index (item.id)}
                  {@const option = { kind: section.kind, item }}
                  {@const optionIndex = offset + index}
                  <div class="global-result-row" class:track-row={section.kind === 'track'}>
                    <button
                      type="button"
                      id={optionId(option)}
                      class="global-result"
                      class:active={selectedIndex === optionIndex}
                      role="option"
                      aria-selected={selectedIndex === optionIndex}
                      onpointermove={() => (selectedIndex = optionIndex)}
                      onclick={() => choose(option)}
                    >
                      {#if section.kind === 'artist'}
                        <span class="global-artist-mark" aria-hidden="true">
                          {#if item.artwork}
                            <img src={item.artwork} alt="" loading="lazy" referrerpolicy="no-referrer" />
                          {:else}
                            {item.name.slice(0, 1)}
                          {/if}
                        </span>
                      {:else}
                        <img class="global-result-cover" use:cover={item} alt="" loading="lazy" />
                      {/if}
                      <span class="global-result-copy">
                        <b>{section.kind === 'artist' ? item.name : item.title}</b>
                        <small>
                          {section.kind === 'artist'
                            ? `${item.genre}${item.inCatalog ? ' · in the house catalog' : ''}`
                            : section.kind === 'track'
                              ? `${item.artist} · ${item.album}${formatDuration(item.durationMs) ? ` · ${formatDuration(item.durationMs)}` : ''}`
                              : `${item.artist}${item.year ? ` · ${item.year}` : ''}`}
                        </small>
                      </span>
                      <span class="result-source" class:apple={item.source === 'Apple Music'}>
                        {item.source === 'Apple Music' ? 'Apple' : 'House'}
                      </span>
                      <span class="global-result-arrow" aria-hidden="true">↗</span>
                    </button>
                    {#if section.kind === 'track'}
                      <button
                        type="button"
                        class="global-result-log"
                        onclick={() => onLogTrack?.(item)}
                        aria-label={`Log ${item.title} by ${item.artist} in your diary`}
                      >Log song ＋</button>
                    {:else if section.kind === 'album' && onSetAtmosphere}
                      <button
                        type="button"
                        class="global-result-log"
                        onclick={() => onChooseAlbum?.(item)}
                        aria-label={`Log ${item.title} by ${item.artist} in your diary`}
                      >Log album ＋</button>
                      <button
                        type="button"
                        class="global-result-log atmo"
                        onclick={() => onSetAtmosphere?.(item)}
                        title="Set as room atmosphere"
                        aria-label={`Set ${item.title} as atmosphere`}
                      >Atmosphere</button>
                    {/if}
                  </div>
                {/each}
              </div>
              {#if category !== 'all' && section.items.length < section.total}
                <button
                  type="button"
                  class="search-more"
                  onclick={() => {
                    visibleCounts = { ...visibleCounts, [section.key]: (visibleCounts[section.key] || 20) + 20 };
                    selectedIndex = -1;
                  }}
                >Show 20 more <span>{section.items.length} of {section.total}</span></button>
              {/if}
            </section>
          {/each}
        </div>
      {:else if query.trim().length >= 2 && !loading && !showCommunity}
        <div class="global-search-empty" role="status">
          <span class="empty-note">NO MATCHES</span>
          <h3>Nothing found for “{query.trim()}”.</h3>
          <p>{category === 'community' ? 'No listener, collection or post matches. Try a name, a handle or a record title.' : 'Try an artist name, album title, or a track.'}</p>
        </div>
      {:else if query.trim().length < 2}
        <div class="search-idle">
          <div class="quick-jump" aria-label="Jump to a view">
            <span class="quick-jump-label">Jump to</span>
            {#each quickActions as action (action.id)}
              <button
                type="button"
                onclick={() => {
                  onClose?.();
                  onQuickAction?.(action.id);
                }}
              >
                <strong>{action.label}</strong>
                <span>{action.detail}</span>
                <i aria-hidden="true">↗</i>
              </button>
            {/each}
          </div>
          {#if recentSearches.length}
            <section class="search-prompt-group" aria-label="Recent searches">
              <div class="search-prompt-heading"><h3>Recent searches</h3><span>Private archive</span></div>
              <div class="recent-searches">
                {#each recentSearches as term (term)}
                  <button type="button" onclick={() => useTerm(term)}><span aria-hidden="true">↺</span>{term}</button>
                {/each}
              </div>
            </section>
          {/if}
          <section class="search-prompt-group" aria-label="Start with a House of Sounds record">
            <div class="search-prompt-heading"><h3>{recentSearches.length ? 'Try a search' : 'Start somewhere familiar'}</h3><span>Curated catalog</span></div>
            <div class="suggestion-list">
              {#each suggestions as item (item.kind + item.query)}
                <button type="button" onclick={() => useTerm(item.query)}><span>{item.kind}</span><strong>{item.query}</strong><i aria-hidden="true">↗</i></button>
              {/each}
            </div>
          </section>
        </div>
      {/if}

      {#if showCommunity}
        <div class="community-results" aria-label="Listeners, collections and posts">
          {#if community.people.length}
            <section class="global-result-group" aria-label="Listeners">
              <h3>Listeners<span>{community.people.length}</span></h3>
              <div class="result-list">
                {#each community.people as member (member.username)}
                  <button type="button" class="global-result" onclick={() => onOpenUser?.(member.username)}>
                    <UserAvatar {member} size={38} />
                    <span class="community-copy"><strong>{member.name}</strong><small>@{member.username}{member.isPrivate ? ' · Private account' : member.bio ? ` · ${member.bio}` : ''}</small></span>
                    <span class="result-source">{member.isPrivate ? 'Private' : member.isAccount ? 'Listener' : 'Sample'}</span>
                  </button>
                {/each}
              </div>
            </section>
          {/if}
          {#if community.collections.length}
            <section class="global-result-group" aria-label="Collections and paths">
              <h3>Collections &amp; paths<span>{community.collections.length}</span></h3>
              <div class="result-list">
                {#each community.collections as item (item.kind + item.id)}
                  <button type="button" class="global-result" onclick={() => onOpenShelves?.(item)}>
                    <span class="community-mark" aria-hidden="true">{item.kind === 'path' ? '→' : '▦'}</span>
                    <span class="community-copy"><strong>{item.title}</strong><small>{item.kind === 'path' ? 'Sonic path' : 'Collection'} · {item.own ? 'yours' : `@${item.user}`}{item.description ? ` · ${item.description}` : ''}</small></span>
                  </button>
                {/each}
              </div>
            </section>
          {/if}
          {#if community.posts.length}
            <section class="global-result-group" aria-label="Posts and reviews">
              <h3>Posts &amp; reviews<span>{community.posts.length}</span></h3>
              <div class="result-list">
                {#each community.posts as post (post.id)}
                  <button type="button" class="global-result" onclick={() => (post.album ? onChooseAlbum?.(post.album) : onOpenFeed?.(post))}>
                    {#if post.album}
                      <img class="community-art" use:cover={post.album} alt="" loading="lazy" />
                    {:else}
                      <span class="community-mark" aria-hidden="true">✎</span>
                    {/if}
                    <span class="community-copy">
                      <strong>{post.title || post.album?.title || post.path?.title || post.collection?.title || 'Post'}</strong>
                      <small>{post.own ? 'Your diary' : `@${post.user}${post.member?.name ? ` · ${post.member.name}` : ''}`}{post.text ? ` · ${post.text}` : ''}</small>
                    </span>
                    {#if post.own}<span class="result-source">Only you</span>{/if}
                  </button>
                {/each}
              </div>
            </section>
          {/if}
        </div>
      {/if}

      <p class="global-search-foot"><b>House</b> results come from the curated House of Sounds catalog. <b>Apple</b> results come from Apple Music’s public artist, album and track directory.</p>
    </div>
  </div>
{/if}

<style>
  .global-search-backdrop {
    position: fixed;
    z-index: 180;
    inset: 0;
    display: grid;
    place-items: start center;
    padding: clamp(12px, 4vh, 42px) 16px;
    overflow-y: auto;
    background: color-mix(in srgb, var(--color-background) 84%, #050505);
    backdrop-filter: blur(16px);
  }

  .global-search-panel {
    width: min(100%, 1040px);
    max-height: calc(100svh - 32px);
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: clamp(18px, 3vw, 34px);
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 96%, var(--atmo-dominant));
    color: var(--color-text-primary);
    box-shadow: 0 28px 90px rgba(0, 0, 0, 0.58);
  }

  .global-search-heading {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 18px;
    margin-bottom: 20px;
  }

  .eyebrow,
  .empty-note {
    color: var(--atmo-highlight);
    font: 10px var(--font-mono);
    letter-spacing: 0.13em;
    text-transform: uppercase;
  }

  .global-search-heading h2 {
    margin: 6px 0 0;
    font: 400 clamp(1.9rem, 4vw, 2.8rem) / 1 var(--font-display);
    letter-spacing: -0.025em;
  }

  .global-search-heading h2 em {
    color: var(--atmo-highlight);
  }

  .search-close {
    flex: none;
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 23px;
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }

  .search-close:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
    transform: rotate(90deg);
  }

  .global-search-form {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 62px;
    padding: 8px 9px 8px 18px;
    border: 1px solid var(--color-border);
    border-radius: 16px;
    background: color-mix(in srgb, var(--color-background) 84%, var(--color-surface-raised));
    color: var(--atmo-highlight);
    transition: border-color var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out);
  }

  .global-search-form:focus-within {
    border-color: var(--atmo-border);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 12%, transparent);
  }

  .global-search-form input {
    flex: 1;
    min-width: 0;
    padding: 8px 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: clamp(14px, 1.5vw, 17px);
  }

  .global-search-form input::placeholder { color: var(--color-text-muted); }

  .search-clear {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 50%;
    background: var(--color-glass);
    color: var(--color-text-secondary);
    font-size: 19px;
    cursor: pointer;
  }

  .search-submit {
    flex: none;
    min-width: 92px;
    min-height: 44px;
    padding: 9px 16px;
    border: 1px solid var(--atmo-highlight);
    border-radius: 12px;
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: transform var(--dur-micro) var(--ease-out), filter var(--dur-micro) var(--ease-out);
  }

  .search-submit:hover { filter: brightness(1.08); transform: translateY(-1px); }
  .search-submit:disabled { opacity: 0.72; cursor: progress; }

  .search-controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin: 16px 0 13px;
  }

  .search-categories {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .search-categories::-webkit-scrollbar { display: none; }

  .search-categories button {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 34px;
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    cursor: pointer;
    transition: background var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out);
  }

  .search-categories button:hover,
  .search-categories button.active {
    border-color: var(--atmo-border);
    background: color-mix(in srgb, var(--atmo-dominant) 22%, var(--color-surface));
    color: var(--color-text-primary);
  }

  .search-categories button span {
    color: var(--atmo-highlight);
    font: 10px var(--font-mono);
  }

  .search-shortcut {
    flex: none;
    color: var(--color-text-muted);
    font-size: 10.5px;
  }

  kbd {
    margin: 0 2px;
    padding: 2px 5px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 4px;
    color: var(--color-text-secondary);
    font: 10px var(--font-mono);
  }

  .global-search-message {
    margin: 0 2px 10px;
    color: var(--atmo-highlight);
    font-size: 12.5px;
  }

  .global-search-loading,
  .global-search-empty {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 8px;
    min-height: 210px;
    padding: 24px 12px;
    color: var(--color-text-secondary);
    text-align: center;
  }

  .search-pulse {
    width: 24px;
    height: 24px;
    border: 2px solid var(--color-border);
    border-top-color: var(--atmo-highlight);
    border-radius: 50%;
    animation: spin 0.85s linear infinite;
  }

  .global-search-empty p { margin: 0; font-size: 12.5px; }
  .global-search-empty h3 { margin: 2px 0 0; color: var(--color-text-primary); font: 400 23px var(--font-display); }

  .featured-result {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) 28px;
    align-items: center;
    gap: 18px;
    width: 100%;
    min-height: 112px;
    margin: 4px 0 16px;
    padding: 12px;
    border: 1px solid var(--atmo-border);
    border-radius: 15px;
    background: linear-gradient(115deg, color-mix(in srgb, var(--atmo-dominant) 19%, var(--color-surface-raised)), var(--color-surface));
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: transform var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out);
  }

  .featured-result:hover {
    transform: translateY(-2px);
    border-color: var(--atmo-highlight);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
  }

  .featured-art,
  .featured-art img,
  .artist-avatar {
    width: 88px;
    height: 88px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 10px;
    background: var(--color-surface);
  }

  .featured-art img { object-fit: cover; }
  .artist-avatar { border: 1px solid var(--atmo-border); color: var(--atmo-highlight); font: 400 40px var(--font-display); }

  .featured-copy { display: grid; gap: 3px; min-width: 0; }
  .featured-label { color: var(--atmo-highlight); font: 10px var(--font-mono); letter-spacing: 0.08em; text-transform: uppercase; }
  .featured-copy strong { overflow: hidden; font: 400 clamp(1.2rem, 2.2vw, 1.65rem) / 1.1 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .featured-copy small { overflow: hidden; color: var(--color-text-secondary); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
  .featured-arrow { color: var(--atmo-highlight); font-size: 19px; }

  .global-results {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-color: var(--color-border) transparent;
  }

  .global-results.all {
    display: grid;
    grid-template-columns: minmax(215px, 0.78fr) minmax(0, 1.22fr);
    align-items: start;
    gap: 12px 20px;
  }

  .global-results.all .section-artists { grid-column: 1; grid-row: 1 / span 2; }
  .global-results.all .section-albums { grid-column: 2; grid-row: 1; }
  .global-results.all .section-tracks { grid-column: 2; grid-row: 2; }
  .global-results.filtered { display: grid; grid-template-columns: minmax(0, 1fr); }

  .global-result-group {
    min-width: 0;
    padding: 13px 14px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 13px;
    background: color-mix(in srgb, var(--color-background) 82%, var(--color-surface));
  }

  .global-result-group h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 6px;
    padding-bottom: 9px;
    border-bottom: 1px solid var(--color-border-subtle);
    color: var(--color-text-secondary);
    font: 10px var(--font-mono);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  .global-result-group h3 span { color: var(--atmo-highlight); }
  .result-list { display: grid; gap: 2px; }

  .community-results { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-top: 12px; }
  .community-copy { display: grid; gap: 2px; min-width: 0; flex: 1; }
  .community-copy strong { overflow: hidden; font-size: 13.5px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
  .community-copy small { overflow: hidden; color: var(--color-text-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
  .community-art, .community-mark { flex: none; width: 38px; height: 38px; border-radius: 5px; object-fit: cover; }
  .community-mark { display: grid; place-items: center; border: 1px solid var(--color-border-subtle); color: var(--atmo-highlight); font-size: 15px; }

  .global-result {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 5px 7px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: background var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }

  .global-result:hover,
  .global-result.active {
    border-color: var(--atmo-border);
    background: var(--color-surface-raised);
  }

  .global-result:active { transform: scale(0.995); }
  .global-result-cover,
  .global-artist-mark { width: 40px; height: 40px; flex: none; }
  .global-result-cover { border-radius: 5px; object-fit: cover; background: var(--color-surface); }
  .global-artist-mark { display: grid; place-items: center; border: 1px solid var(--atmo-border); border-radius: 50%; background: color-mix(in srgb, var(--atmo-dominant) 13%, var(--color-surface)); color: var(--atmo-highlight); font: 400 19px var(--font-display); }
  .global-result-copy { display: grid; gap: 2px; min-width: 0; flex: 1; }
  .global-result-copy b { overflow: hidden; font-size: 12.5px; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; }
  .global-result-copy small { overflow: hidden; color: var(--color-text-secondary); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
  .global-result-arrow { color: var(--color-text-muted); font-size: 14px; }

  .search-idle { display: grid; grid-template-columns: 0.9fr 1.1fr; gap: 18px; padding: 8px 0 2px; }
  .quick-jump { grid-column: 1 / -1; display: grid; grid-template-columns: 58px repeat(4, minmax(0, 1fr)); align-items: stretch; gap: 6px; }
  .quick-jump-label { display: flex; align-items: center; color: var(--color-text-muted); font: 9px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .quick-jump button { display: grid; grid-template-columns: minmax(0, 1fr) 14px; grid-template-rows: auto auto; align-items: center; gap: 1px 6px; padding: 8px 10px; border: 1px solid var(--color-border-subtle); border-radius: 10px; background: color-mix(in srgb, var(--color-background) 78%, var(--color-surface)); color: var(--color-text-primary); text-align: left; cursor: pointer; transition: border-color var(--dur-micro), background var(--dur-micro), transform var(--dur-micro); }
  .quick-jump button:hover { border-color: var(--atmo-border); background: var(--color-surface-raised); transform: translateY(-1px); }
  .quick-jump strong { overflow: hidden; font-size: 11px; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; }
  .quick-jump button span { grid-column: 1; overflow: hidden; color: var(--color-text-muted); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
  .quick-jump i { grid-column: 2; grid-row: 1 / span 2; align-self: center; color: var(--atmo-highlight); font-style: normal; font-size: 11px; opacity: 0; transition: opacity var(--dur-micro); }
  .quick-jump button:hover i { opacity: 1; }
  .search-prompt-group { min-width: 0; padding: 14px; border: 1px solid var(--color-border-subtle); border-radius: 13px; background: color-mix(in srgb, var(--color-background) 82%, var(--color-surface)); }
  .search-prompt-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
  .search-prompt-heading h3 { margin: 0; font: 400 17px var(--font-display); }
  .search-prompt-heading > span { color: var(--color-text-muted); font: 9px var(--font-mono); text-transform: uppercase; }
  .recent-searches { display: flex; flex-wrap: wrap; gap: 7px; }
  .recent-searches button { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 5px 10px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font-size: 11px; cursor: pointer; }
  .recent-searches button:hover { border-color: var(--atmo-border); color: var(--color-text-primary); }
  .recent-searches button span { color: var(--atmo-highlight); }
  .suggestion-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 14px; }
  .suggestion-list button { display: grid; grid-template-columns: 54px minmax(0, 1fr) 14px; align-items: center; gap: 8px; min-width: 0; padding: 8px 2px; border: 0; border-bottom: 1px solid var(--color-border-subtle); background: transparent; color: var(--color-text-primary); text-align: left; cursor: pointer; }
  .suggestion-list button > span { color: var(--color-text-muted); font: 9px var(--font-mono); text-transform: uppercase; }
  .suggestion-list strong { overflow: hidden; font-size: 11.5px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
  .suggestion-list i { color: var(--atmo-highlight); font-style: normal; }
  .suggestion-list button:hover strong { color: var(--atmo-highlight); }

  .global-search-foot { margin: 14px 2px 0; color: var(--color-text-muted); font-size: 10.5px; }

  @keyframes spin { to { transform: rotate(360deg); } }

  @media (max-width: 760px) {
    .global-search-backdrop { display: block; padding: 0; }
    .global-search-panel { width: 100%; min-height: 100svh; max-height: none; padding: 20px 16px 28px; border-radius: 0; border: 0; }
    .global-search-heading { margin-bottom: 16px; }
    .global-search-form { min-height: 56px; gap: 8px; padding-left: 12px; }
    .search-submit { min-width: 72px; min-height: 40px; padding: 8px 10px; }
    .search-shortcut { display: none; }
    .search-controls { margin: 12px 0; }
    .global-results.all { grid-template-columns: minmax(0, 1fr); }
    .global-results.all .section-artists,
    .global-results.all .section-albums,
    .global-results.all .section-tracks { grid-column: 1; grid-row: auto; }
    .featured-result { grid-template-columns: 68px minmax(0, 1fr) 20px; min-height: 82px; gap: 12px; }
    .featured-art, .featured-art img, .artist-avatar { width: 68px; height: 68px; }
    .artist-avatar { font-size: 32px; }
    .search-idle { grid-template-columns: 1fr; gap: 10px; }
    .quick-jump { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .quick-jump-label { grid-column: 1 / -1; }
    .suggestion-list { grid-template-columns: 1fr; }
    .global-results { flex: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .search-pulse { animation-duration: 1.8s; }
  }

  /* Design pass — where a result comes from, and tactile category tabs */
  .result-source {
    flex: none;
    margin-left: auto;
    padding: 3px 7px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    color: var(--atmo-highlight);
    font: 9.5px var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .result-source.apple {
    border-color: var(--color-border);
    color: var(--color-text-muted);
  }

  .global-search-foot b {
    color: var(--color-text-secondary);
    font-weight: 500;
  }

  .search-categories button {
    border-color: var(--color-border-subtle);
    transition:
      background var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out),
      box-shadow var(--dur-micro) var(--ease-out);
  }

  .search-categories button:hover {
    transform: translateY(-1px);
  }

  .search-categories button:active {
    transform: scale(0.97);
    box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.38);
  }

  .search-categories button.active {
    border-color: var(--atmo-highlight);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-weight: 500;
  }

  .search-categories button.active span {
    color: inherit;
    opacity: 0.8;
  }

  .search-categories button:focus-visible {
    outline: 2px solid var(--atmo-highlight);
    outline-offset: 2px;
  }

  .search-submit:disabled {
    opacity: 0.6;
    cursor: progress;
  }

  /* ---- Design pass 2: artist imagery, see-all and skeletons ---- */
  .global-artist-mark,
  .artist-avatar {
    overflow: hidden;
  }

  .artist-avatar {
    border-radius: 50%;
  }

  .global-artist-mark img,
  .artist-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .global-result-group h3 .see-all {
    margin-left: auto;
    padding: 2px 0;
    border: 0;
    background: transparent;
    color: var(--atmo-highlight);
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    cursor: pointer;
  }

  .global-result-group h3 .see-all:hover {
    color: var(--color-text-primary);
  }

  .global-result-group h3 .see-all i {
    font-style: normal;
  }

  .search-skeleton {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
    padding: 12px 0;
  }

  .skeleton-group {
    display: grid;
    align-content: start;
    gap: 8px;
  }

  .skeleton-label {
    padding-bottom: 9px;
    border-bottom: 1px solid var(--color-border-subtle);
    color: var(--color-text-muted);
    font: 10px var(--font-mono);
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  .skeleton-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 46px;
  }

  .skeleton-row i,
  .skeleton-row b,
  .skeleton-row em {
    display: block;
    border-radius: 5px;
    background: linear-gradient(100deg, var(--color-surface) 30%, var(--color-surface-raised) 50%, var(--color-surface) 70%);
    background-size: 220% 100%;
    animation: hos-shimmer 1.4s linear infinite;
  }

  .skeleton-row i {
    width: 40px;
    height: 40px;
    flex: none;
  }

  .skeleton-row.round i {
    border-radius: 50%;
  }

  .skeleton-row span {
    display: grid;
    gap: 6px;
    flex: 1;
  }

  .skeleton-row b {
    width: 70%;
    height: 10px;
  }

  .skeleton-row em {
    width: 44%;
    height: 8px;
  }

  @media (max-width: 720px) {
    .search-skeleton {
      grid-template-columns: 1fr;
    }
  }

  .global-result-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    min-width: 0;
    border-radius: 9px;
  }

  .global-result-row:focus-within {
    outline: 1px solid var(--atmo-border);
    outline-offset: 1px;
  }

  .global-result-log {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 34px;
    margin-right: 6px;
    padding: 0 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
    color: var(--color-text-secondary);
    font-size: 10px;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out);
  }

  .global-result-log span { color: var(--atmo-highlight); font-size: 14px; line-height: 1; }
  .global-result-log:hover { border-color: var(--atmo-highlight); background: color-mix(in srgb, var(--atmo-dominant) 24%, var(--color-surface)); color: var(--color-text-primary); }
  .global-result-log:focus-visible,
  .search-more:focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 2px; }

  .global-results.filtered .section-albums .result-list,
  .global-results.filtered .section-tracks .result-list {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    align-items: start;
    gap: 10px;
  }

  .global-results.filtered .section-albums .global-result-row,
  .global-results.filtered .section-tracks .global-result-row {
    display: flex;
    min-width: 0;
    flex-direction: column;
    align-items: stretch;
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-background) 66%, var(--color-surface));
    transition: transform var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out);
  }

  .global-results.filtered .section-albums .global-result-row:hover,
  .global-results.filtered .section-tracks .global-result-row:hover {
    transform: translateY(-2px);
    border-color: var(--atmo-border);
    background: var(--color-surface);
  }

  .global-results.filtered .section-albums .global-result,
  .global-results.filtered .section-tracks .global-result {
    display: grid;
    align-content: start;
    gap: 8px;
    min-height: 0;
    padding: 7px;
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  .global-results.filtered .section-albums .global-result:hover,
  .global-results.filtered .section-tracks .global-result:hover,
  .global-results.filtered .section-albums .global-result.active,
  .global-results.filtered .section-tracks .global-result.active { background: transparent; }

  .global-results.filtered .section-albums .global-result-cover,
  .global-results.filtered .section-tracks .global-result-cover {
    width: 100%;
    height: auto;
    aspect-ratio: 1;
    border: 1px solid var(--color-border-subtle);
    border-radius: 6px;
    box-shadow: 0 7px 18px rgba(0, 0, 0, .2);
    transition: transform 320ms var(--ease-out), filter 320ms var(--ease-out);
  }

  .global-results.filtered .section-albums .global-result-row:hover .global-result-cover,
  .global-results.filtered .section-tracks .global-result-row:hover .global-result-cover { transform: scale(1.025); filter: saturate(1.08); }
  .global-results.filtered .global-result-copy { gap: 4px; min-height: 44px; }
  .global-results.filtered .global-result-copy b { font-family: var(--font-display); font-size: 15px; font-weight: 400; line-height: 1.15; }
  .global-results.filtered .global-result-copy small { min-height: 26px; font-size: 10px; line-height: 1.35; white-space: normal; }
  .global-results.filtered .global-result-arrow { position: absolute; display: none; }
  .global-results.filtered .result-source { justify-self: start; margin-left: 0; }

  .global-results.filtered .global-result-row.track-row { gap: 0; }
  .global-results.filtered .global-result-log {
    width: calc(100% - 14px);
    min-height: 32px;
    align-self: center;
    margin: 0 7px 7px;
  }

  .search-more {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 42px;
    margin-top: 10px;
    padding: 0 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 8px;
    background: color-mix(in srgb, var(--color-surface) 48%, transparent);
    color: var(--color-text-primary);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    transition: border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out);
  }

  .search-more:hover { border-color: var(--atmo-border); background: var(--color-surface-raised); }
  .search-more span { color: var(--color-text-muted); font: 10px var(--font-mono); }

  @media (max-width: 900px) {
    .global-results.filtered .section-albums .result-list,
    .global-results.filtered .section-tracks .result-list { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }

  .search-hints {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 2px 0 12px;
  }

  .search-hints button {
    padding: 4px 10px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface) 74%, transparent);
    color: var(--color-text-secondary);
    font: 500 11px/1.2 var(--font-sans);
    cursor: pointer;
    transition: border-color var(--dur-micro), color var(--dur-micro), background var(--dur-micro);
  }

  .search-hints button:hover {
    border-color: var(--atmo-highlight);
    color: var(--color-text-primary);
    background: color-mix(in srgb, var(--atmo-dominant) 20%, var(--color-surface));
  }

  /* Album rows carry two actions, so they need a third column. */
  @media (min-width: 601px) {
    .global-results:not(.filtered) .global-result-row:has(.atmo) {
      grid-template-columns: minmax(0, 1fr) auto auto;
    }
  }

  .global-result-log.atmo {
    border-color: var(--color-border-subtle);
    color: var(--color-text-secondary);
  }

  .global-result-log.atmo:hover {
    border-color: var(--atmo-highlight);
    color: var(--atmo-highlight);
  }

  @media (max-width: 600px) {
    .global-results.filtered .section-albums .result-list,
    .global-results.filtered .section-tracks .result-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .global-results.filtered .section-albums .global-result-copy b,
    .global-results.filtered .section-tracks .global-result-copy b { font-size: 14px; }
    .global-result-log { min-height: 32px; padding-inline: 7px; font-size: 9px; }
    .global-result-row .result-source { display: none; }
  }
  /* Full-viewport search: the panel is the whole screen, the header stays put and only results scroll. */
  .global-search-backdrop { display: block; padding: 0; overflow: hidden; background: var(--color-background); backdrop-filter: none; }
  .global-search-panel {
    width: 100%; height: 100svh; max-height: 100svh; min-height: 0;
    padding: clamp(18px, 3.2vh, 40px) max(var(--gutter), calc((100vw - 1320px) / 2)) 0;
    border: 0; border-radius: 0; box-shadow: none;
    background: color-mix(in srgb, var(--color-background) 94%, var(--atmo-dominant));
  }
  .global-search-form { min-height: 72px; }
  .global-search-form input { font-size: clamp(1.1rem, 1rem + .6vw, 1.5rem); }
  .search-close { width: 46px; height: 46px; background: var(--color-surface); }
  .global-results, .search-idle { padding-bottom: 40px; }
  @media (max-width: 760px) {
    .global-search-panel { height: 100dvh; max-height: 100dvh; min-height: 0; padding: 14px 16px 0; overflow: hidden; }
    .global-search-heading h2 { font-size: 1.7rem; }
    .global-search-form { min-height: 56px; }
    .global-results { min-height: 0; overflow-y: auto; }
  }
</style>
