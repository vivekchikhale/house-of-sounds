<script>
  /**
   * The feed: a journal of what listeners are hearing.
   * `status` is 'ready' today because the sample data is local; a networked
   * source sets 'loading' or 'error' and the same states below are used.
   */
  import { crossfade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { buildFeed, listPaths, albumsIn, memberFor, suggestedMembers } from '../lib/community.js';
  import { prefersReducedMotion } from '../lib/motion.js';
  import { magnetic } from '../lib/actions.js';
  import LogCard from './LogCard.svelte';
  import UserAvatar from './UserAvatar.svelte';
  import FollowButton from './FollowButton.svelte';

  let {
    logs = {},
    social,
    profile,
    userCollections = [],
    userPaths = [],
    communityData = null,
    actions,
    status = 'ready',
    onRetry = null,
    onOpenAlbum,
    onOpenUser,
    onOpenSearch,
    onGoTab
  } = $props();

  const TABS = [
    { id: 'all', label: 'Everyone' },
    { id: 'following', label: 'Following' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'paths', label: 'Paths & collections' },
    { id: 'mine', label: 'Yours' }
  ];
  const PAGE = 8;
  const reduced = prefersReducedMotion();
  const [send, receive] = crossfade({ duration: reduced ? 0 : 380, easing: cubicOut });

  let filter = $state('all');
  let shown = $state(PAGE);

  let feed = $derived(buildFeed({ logs, profile, social, userCollections, userPaths, filter, communityData }));
  let visible = $derived(feed.slice(0, shown));
  let suggestions = $derived(suggestedMembers({ logs, social, limit: 4, communityData }));
  let paths = $derived(listPaths(userPaths, communityData).filter((path) => !path.own).slice(0, 3));
  let followingCount = $derived(Object.keys(social.follows || {}).length);
  let mutedCount = $derived(Object.keys(social.muted || {}).length + Object.keys(social.blocked || {}).length);

  function pick(id) {
    filter = id;
    shown = PAGE;
  }

  function onTabKey(event) {
    const index = TABS.findIndex((tab) => tab.id === filter);
    const next = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : -1;
    if (next < 0 || next >= TABS.length) return;
    event.preventDefault();
    pick(TABS[next].id);
    event.currentTarget.querySelectorAll('button')[next]?.focus();
  }
</script>

<section class="feed" aria-labelledby="feed-title">
  <header class="feed-head">
    <h1 id="feed-title">What people are <em>hearing.</em></h1>
    <p>Logs, first listens, reviews and paths from other listeners, newest first.</p>
    <p class="feed-note">
      {communityData?.connected
        ? 'Real listener activity, shared across accounts. Your private diary stays yours until you choose to share a log.'
        : 'Explore a few house-written samples. Create an account to follow real listeners and share your logs across devices.'}
    </p>
  </header>

  <div class="feed-layout">
    <div class="feed-col">
      <button type="button" class="composer" onclick={onOpenSearch} use:magnetic={{ strength: 0.05, max: 3 }}>
        <UserAvatar member={{ ...profile, isMe: true }} size={38} />
        <span>What did you hear today?</span>
        <em>Log a record</em>
      </button>

      <div class="tabs" role="tablist" aria-label="Filter the feed" tabindex="-1" onkeydown={onTabKey}>
        {#each TABS as tab (tab.id)}
          <button type="button" role="tab" aria-selected={filter === tab.id} tabindex={filter === tab.id ? 0 : -1} class:on={filter === tab.id} onclick={() => pick(tab.id)}>
            {tab.label}{#if tab.id === 'following' && followingCount}<small>{followingCount}</small>{/if}
            {#if filter === tab.id}<span class="tab-line" in:receive={{ key: 'line' }} out:send={{ key: 'line' }}></span>{/if}
          </button>
        {/each}
      </div>

      {#if status === 'loading'}
        <div class="skeletons" aria-busy="true" aria-label="Loading the feed">
          {#each Array(3) as _, index (index)}
            <div class="skel">
              <span class="skel-row"><i class="dot"></i><i class="bar w30"></i></span>
              <span class="skel-main"><i class="block"></i><span><i class="bar w60 tall"></i><i class="bar w30"></i></span></span>
              <i class="bar w90"></i><i class="bar w70"></i>
            </div>
          {/each}
        </div>
      {:else if status === 'error'}
        <div class="state">
          <h2>The signal dropped.</h2>
          <p>The feed could not be reached just now. Nothing you wrote is lost.</p>
          {#if onRetry}<button type="button" class="state-btn" onclick={onRetry}>Try again</button>{/if}
        </div>
      {:else if !feed.length}
        <div class="state">
          {#if filter === 'following'}
            <h2>Your taste hasn’t found its crowd yet.</h2>
            <p>Follow a few listeners and their logs will gather here.</p>
            <button type="button" class="state-btn" onclick={() => pick('all')}>See everyone</button>
          {:else if filter === 'mine'}
            <h2>Your listening journal is empty.</h2>
            <p>Start with one album.</p>
            <button type="button" class="state-btn" onclick={onOpenSearch}>Log a record</button>
          {:else}
            <h2>Nothing here yet.</h2>
            <p>There are no posts of this kind right now.</p>
            <button type="button" class="state-btn" onclick={() => pick('all')}>See everyone</button>
          {/if}
        </div>
      {:else}
        {#key filter}
          <div class="list" role="feed" aria-label="Listening journal">
            {#each visible as post, index (post.id)}
              <LogCard
                {post}
                lead={index === 0 && filter === 'all' && Boolean(post.album) && post.type !== 'review'}
                {actions}
                canPublish={Boolean(communityData?.connected)}
                {onOpenAlbum}
                {onOpenUser}
                onOpenCollection={() => onGoTab('collections')}
              />
            {/each}
          </div>
        {/key}
        {#if feed.length > shown}
          <button type="button" class="more" onclick={() => (shown += PAGE)}>Show {Math.min(PAGE, feed.length - shown)} more</button>
        {:else if feed.length > PAGE}
          <p class="end">You’re up to date.</p>
        {/if}
      {/if}
    </div>

    <aside class="rail" aria-label="Around the house">
      {#if suggestions.length}
        <section>
          <h2>Listeners to follow</h2>
          <ul class="people">
            {#each suggestions as member (member.username)}
              <li>
                <button type="button" class="person" onclick={() => onOpenUser(member.username)}>
                  <UserAvatar {member} size={38} />
                  <span><strong>{member.name}</strong><small>{member.reason}</small></span>
                </button>
                <FollowButton small following={false} name={member.name} onToggle={() => actions.follow(member.username)} />
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if paths.length}
        <section>
          <h2>Paths to walk</h2>
          <ul class="rail-paths">
            {#each paths as path (path.id)}
              {@const stops = albumsIn(path)}
              <li>
                <button type="button" onclick={() => onGoTab('collections')}>
                  <strong>{path.title}</strong>
                  <small>{stops[0]?.title} to {stops[stops.length - 1]?.title}, {stops.length} stops · @{memberFor(path.user, profile, communityData)?.username}</small>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <details class="rules">
        <summary>House rules</summary>
        <ol>
          <li>Talk about the music, not the person.</li>
          <li>Disagree as much as you like. Be specific about why.</li>
          <li>No spam, no harassment. Report a post and it is hidden for you at once.</li>
        </ol>
        {#if mutedCount}
          <p>{mutedCount} muted or blocked.</p>
          <ul class="muted">
            {#each Object.keys(social.muted || {}) as username (username)}<li>@{username} <button type="button" onclick={() => actions.unmute(username)}>Unmute</button></li>{/each}
            {#each Object.keys(social.blocked || {}) as username (username)}<li>@{username} <button type="button" onclick={() => actions.unblock(username)}>Unblock</button></li>{/each}
          </ul>
        {/if}
      </details>
    </aside>
  </div>
</section>

<style>
  .feed { padding: clamp(34px, 5vw, 72px) 0 40px; }
  .feed-head { display: grid; gap: 12px; max-width: 760px; margin-bottom: clamp(28px, 4vw, 52px); }
  .feed-head h1 { margin: 0; color: var(--color-text-primary); font: 400 var(--text-3xl)/0.98 var(--font-display); letter-spacing: -0.025em; }
  .feed-head em { color: var(--atmo-highlight); }
  .feed-head p { margin: 0; color: var(--color-text-secondary); font-size: var(--text-lg); line-height: 1.5; }
  .feed-head .feed-note { max-width: 62ch; padding-left: 14px; border-left: 1px solid var(--atmo-border); color: var(--color-text-muted); font-size: 13px; line-height: 1.55; }

  .feed-layout { display: grid; grid-template-columns: minmax(0, 720px) minmax(240px, 300px); justify-content: space-between; gap: clamp(32px, 6vw, 96px); align-items: start; }
  .feed-col { min-width: 0; }

  .composer { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 14px; width: 100%; padding: 12px 18px 12px 12px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--color-surface) 60%, transparent); color: var(--color-text-muted); font: 400 1.1rem var(--font-display); text-align: left; cursor: pointer; transition: border-color var(--dur-micro) var(--ease-out), background-color var(--dur-micro) var(--ease-out); }
  .composer:hover { border-color: var(--atmo-border); background: color-mix(in srgb, var(--atmo-dominant) 10%, var(--color-surface)); }
  .composer em { color: var(--atmo-highlight); font: normal 500 13px var(--font-sans); }

  .tabs { display: flex; gap: clamp(14px, 2.4vw, 30px); margin: 26px 0 8px; overflow-x: auto; border-bottom: 1px solid var(--feed-rule); scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tabs button { position: relative; flex: none; display: inline-flex; align-items: center; gap: 7px; padding: 12px 0 13px; border: 0; background: none; color: var(--color-text-muted); font: 500 14px var(--font-sans); cursor: pointer; white-space: nowrap; }
  .tabs button:hover, .tabs button.on { color: var(--color-text-primary); }
  .tabs small { color: var(--atmo-highlight); font: 500 11px var(--font-mono); }
  .tab-line { position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 2px; background: var(--atmo-highlight); }

  .list { animation: list-in var(--dur-base) var(--ease-out) both; }
  @keyframes list-in { from { opacity: 0; transform: translateY(8px); } }

  .more { display: block; margin: 18px auto 0; min-height: 42px; padding: 0 22px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 13px var(--font-sans); cursor: pointer; }
  .more:hover { border-color: var(--atmo-highlight); color: var(--color-text-primary); }
  .end { margin: 26px 0 0; color: var(--color-text-muted); font-size: 13px; text-align: center; }

  .state { display: grid; justify-items: start; gap: 10px; padding: clamp(40px, 7vw, 84px) 0; }
  .state h2 { margin: 0; max-width: 16ch; color: var(--color-text-primary); font: 400 var(--text-2xl)/1.02 var(--font-display); letter-spacing: -0.02em; }
  .state p { margin: 0; color: var(--color-text-secondary); }
  .state-btn { min-height: 42px; margin-top: 10px; padding: 0 20px; border: 1px solid var(--atmo-highlight); border-radius: var(--radius-pill); background: var(--atmo-dominant); color: var(--atmo-on-accent); font: 500 13.5px var(--font-sans); cursor: pointer; }

  .skeletons { display: grid; }
  .skel { display: grid; gap: 14px; padding: 28px 0; border-top: 1px solid var(--feed-rule); }
  .skel:first-child { border-top: 0; }
  .skel i { display: block; border-radius: 6px; background: linear-gradient(100deg, var(--color-surface) 30%, var(--color-surface-raised) 50%, var(--color-surface) 70%); background-size: 220% 100%; animation: hos-shimmer 1.4s linear infinite; }
  .skel-row { display: flex; align-items: center; gap: 12px; }
  .skel .dot { width: 40px; height: 40px; border-radius: 50%; }
  .skel-main { display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: 22px; align-items: end; }
  .skel-main > span { display: grid; gap: 10px; }
  .skel .block { aspect-ratio: 1; border-radius: var(--radius-sm); }
  .skel .bar { height: 12px; }
  .skel .tall { height: 30px; }
  .w30 { width: 30%; } .w60 { width: 60%; } .w70 { width: 70%; } .w90 { width: 90%; }

  .rail { position: sticky; top: 132px; display: grid; gap: 34px; }
  .rail h2 { margin: 0 0 14px; color: var(--color-text-primary); font: 400 1.35rem/1.1 var(--font-display); }
  .people, .rail-paths, .muted { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
  .people li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; }
  .person { display: flex; align-items: center; gap: 11px; min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .person span, .rail-paths button { display: grid; gap: 2px; min-width: 0; }
  .person strong, .rail-paths strong { overflow: hidden; color: var(--color-text-primary); font: 500 13.5px/1.3 var(--font-sans); text-overflow: ellipsis; white-space: nowrap; }
  .person:hover strong, .rail-paths button:hover strong { color: var(--atmo-highlight); }
  .person small, .rail-paths small { color: var(--color-text-muted); font-size: 12px; line-height: 1.4; }
  .person small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rail-paths button { width: 100%; padding: 0 0 0 14px; border: 0; border-left: 1px solid var(--route-idle); background: none; color: inherit; text-align: left; cursor: pointer; transition: border-color var(--dur-micro) var(--ease-out); }
  .rail-paths button:hover { border-left-color: var(--atmo-highlight); }
  .rail-paths strong { font: 400 1.1rem/1.2 var(--font-display); }

  .rules { color: var(--color-text-muted); font-size: 13px; line-height: 1.55; }
  .rules summary { color: var(--color-text-secondary); cursor: pointer; }
  .rules ol { margin: 12px 0 0; padding-left: 18px; display: grid; gap: 6px; }
  .rules p { margin: 14px 0 8px; }
  .muted { gap: 6px; }
  .muted button { margin-left: 6px; padding: 0; border: 0; background: none; color: var(--atmo-highlight); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }

  @media (max-width: 1040px) {
    .feed-layout { grid-template-columns: minmax(0, 1fr); }
    .rail { position: static; grid-template-columns: repeat(2, minmax(0, 1fr)); padding-top: 28px; border-top: 1px solid var(--feed-rule); }
    .rules { grid-column: 1 / -1; }
  }
  @media (max-width: 620px) {
    .rail { grid-template-columns: 1fr; }
    .composer { font-size: 1rem; }
    .composer em { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .list { animation: none; } .skel i { animation: none; } }
</style>
