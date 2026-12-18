<script>
  import { onMount, untrack } from 'svelte';
  import { cover } from '../lib/actions.js';
  import { loadJSON, storeJSON } from '../lib/storage.js';
  import { activityArtists, loadReleases } from '../lib/releases.js';
  import { NOTIFY_KEY, isUnread, markRead, normalizeNotifyState, releaseNotifications, unreadCount } from '../lib/notifications.js';

  let {
    logs = {}, saved = {}, region = 'us', onOpenAlbum = null,
    socialNotifications = [], onMarkSocialNotifications = null, onOpenSocialUser = null
  } = $props();

  let open = $state(false);
  let status = $state('idle'); // idle | loading | ready | error
  let list = $state([]);
  let seen = $state(normalizeNotifyState(loadJSON(NOTIFY_KEY, null)));
  let root = $state();
  let controller = null;

  onMount(() => {
    const applyRemoteSeen = (event) => {
      if (event.detail?.key === NOTIFY_KEY) seen = normalizeNotifyState(event.detail.value);
    };
    window.addEventListener('hos:archive-sync', applyRemoteSeen);
    return () => window.removeEventListener('hos:archive-sync', applyRemoteSeen);
  });

  let artistKey = $derived(activityArtists({ logs, saved }).map((artist) => artist.name).join('|'));
  let socialUnread = $derived(socialNotifications.filter((item) => !item.readAt).length);
  let unread = $derived(unreadCount(list, seen) + socialUnread);

  async function load() {
    controller?.abort();
    if (!untrack(() => artistKey)) {
      list = [];
      status = 'ready';
      return;
    }
    const own = new AbortController();
    controller = own;
    status = 'loading';
    try {
      const data = await loadReleases({ region, logs: untrack(() => logs), saved: untrack(() => saved), signal: own.signal });
      if (controller !== own) return;
      list = releaseNotifications(data.items);
      status = 'ready';
    } catch (error) {
      if (controller !== own || error?.name === 'AbortError') return;
      status = 'error';
    }
  }

  $effect(() => {
    region;
    artistKey;
    // Wait a moment so this never competes with the page the listener asked for.
    const timer = setTimeout(() => untrack(load), 1200);
    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  });

  function persist(next) {
    seen = next;
    storeJSON(NOTIFY_KEY, next);
  }

  function markAll() {
    persist(markRead(seen, list.map((item) => item.id)));
    const unreadIds = socialNotifications.filter((item) => !item.readAt).map((item) => item.id);
    if (unreadIds.length) onMarkSocialNotifications?.(unreadIds);
  }

  function choose(item) {
    persist(markRead(seen, [item.id]));
    open = false;
    onOpenAlbum?.(item.album);
  }

  function socialLabel(item) {
    const subject = item.actor?.name || 'A listener';
    const action = {
      follow: 'started following you',
      follow_request: 'requested to follow you',
      like: 'liked your log',
      comment: 'commented on your log',
      reply: 'replied to your comment'
    }[item.kind] || 'left you an update';
    return `${subject} ${action}`;
  }

  function chooseSocial(item) {
    if (!item.readAt) onMarkSocialNotifications?.([item.id]);
    open = false;
    if (item.actor?.username) onOpenSocialUser?.(item.actor.username);
  }

  function onWindowClick(event) {
    if (!open) return;
    const path = event.composedPath?.() || [];
    if (root && !path.includes(root)) open = false;
  }

  function onWindowKey(event) {
    if (open && event.key === 'Escape') {
      open = false;
      root?.querySelector('button')?.focus();
    }
  }
</script>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKey} />

<div class="bell" bind:this={root}>
  <button
    type="button"
    class="bell-btn"
    class:on={open}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-label={unread ? `Updates, ${unread} unread` : 'Updates'}
    title="Updates"
    onclick={() => (open = !open)}
  >
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 16V11a6 6 0 0112 0v5l1.500 2H4.500z" />
      <path d="M10 20.500a2 2 0 004 0" />
    </svg>
    {#if unread}<span class="bell-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>{/if}
  </button>

  {#if open}
    <div class="bell-panel" role="dialog" aria-label="Updates">
      <header>
        <div>
          <span class="bell-eyebrow">Updates</span>
          <strong>{status === 'loading' || status === 'idle' ? 'Checking' : status === 'error' ? 'Not available' : unread ? `${unread} new` : 'All caught up'}</strong>
        </div>
        {#if unread}<button type="button" class="bell-read" onclick={markAll}>Mark all as read</button>{/if}
      </header>

      {#if socialNotifications.length}
        <ul aria-label="Listener activity">
          {#each socialNotifications.slice(0, 20) as item (item.id)}
            <li>
              <button type="button" class:unread={!item.readAt} onclick={() => chooseSocial(item)}>
                <span class="bell-art bell-person">{#if item.actor?.avatarUrl}<img src={item.actor.avatarUrl} alt="" loading="lazy" />{:else}{(item.actor?.name || 'L').slice(0, 1).toUpperCase()}{/if}</span>
                <span class="bell-copy"><span>{socialLabel(item)}</span><small>{new Date(item.createdAt).toLocaleDateString()}</small></span>
                {#if !item.readAt}<i class="bell-dot" aria-label="Unread"></i>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      {#if status === 'loading' || status === 'idle'}
        <p class="bell-note" role="status">Checking your artists…</p>
      {:else if status === 'error'}
        <p class="bell-note" role="alert">Apple Music could not be reached. <button type="button" onclick={load}>Try again</button></p>
      {:else if !list.length && !socialNotifications.length}
        <p class="bell-note">
          {artistKey
            ? 'No dated releases from the artists in your diary or saved shelf right now.'
            : 'Log or save a record and releases from its artist will be listed here.'}
        </p>
      {:else if list.length}
        <ul>
          {#each list as item (item.id)}
            <li>
              <button type="button" class:unread={isUnread(seen, item.id)} onclick={() => choose(item)}>
                <span class="bell-art"><img use:cover={item.album} alt="" loading="lazy" /></span>
                <span class="bell-copy">
                  <span>{item.text}</span>
                  <small>{item.days > 0 ? `In ${item.days} ${item.days === 1 ? 'day' : 'days'}` : item.days === 0 ? 'Today' : `${-item.days} ${item.days === -1 ? 'day' : 'days'} ago`} · Apple Music</small>
                </span>
                {#if isUnread(seen, item.id)}<i class="bell-dot" aria-label="Unread"></i>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      <footer>Listener activity and release dates from the artists in your diary.</footer>
    </div>
  {/if}
</div>

<style>
  .bell { position: relative; flex: none; }
  .bell-btn { position: relative; display: inline-grid; place-items: center; width: var(--bell-size, 38px); height: var(--bell-size, 38px); padding: 0; border: 1px solid var(--color-border); border-radius: 50%; background: var(--color-surface); color: var(--color-text-secondary); cursor: pointer; }
  .bell-btn:hover, .bell-btn.on { color: var(--color-text-primary); border-color: var(--atmo-highlight); }
  .bell-count { position: absolute; top: -4px; right: -4px; display: grid; place-items: center; min-width: 17px; height: 17px; padding: 0 4px; border: 2px solid var(--color-background); border-radius: 999px; background: var(--atmo-highlight); color: var(--color-background); font: 500 9.5px/1 var(--font-mono); animation: bell-pop 420ms var(--ease-spring) both; }

  .bell-panel { position: absolute; z-index: var(--z-overlay); top: calc(100% + 12px); right: 0; width: min(380px, calc(100vw - 24px)); overflow: hidden; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--shadow-lift); transform-origin: top right; animation: bell-in 220ms var(--ease-out) both; }
  header { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 16px 16px 12px; border-bottom: 1px solid var(--color-border-subtle); }
  header div { display: grid; gap: 4px; }
  .bell-eyebrow { color: var(--atmo-highlight); font: 500 10px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; }
  header strong { color: var(--color-text-primary); font: 400 1.4rem/1 var(--font-display); }
  .bell-read, .bell-note button { padding: 0; border: 0; background: none; color: var(--atmo-highlight); font: 12px var(--font-sans); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .bell-read { min-height: 32px; }

  ul { max-height: min(360px, 52vh); margin: 0; padding: 6px; overflow-y: auto; list-style: none; }
  li button { display: grid; grid-template-columns: 44px minmax(0, 1fr) 8px; align-items: center; gap: 12px; width: 100%; padding: 8px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text-secondary); text-align: left; cursor: pointer; }
  li button:hover { background: color-mix(in srgb, var(--color-text-primary) 6%, transparent); }
  li button.unread { color: var(--color-text-primary); }
  .bell-art { width: 44px; height: 44px; overflow: hidden; border-radius: 4px; background: var(--color-surface); }
  .bell-art img { width: 100%; height: 100%; object-fit: cover; }
  .bell-person { display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--atmo-highlight) 17%, var(--color-surface)); color: var(--atmo-highlight); font: 500 16px var(--font-display); }
  .bell-copy { display: grid; gap: 3px; font-size: 13px; line-height: 1.4; }
  .bell-copy small { color: var(--color-text-muted); font: 10px var(--font-mono); letter-spacing: .05em; }
  .bell-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--atmo-highlight); }

  .bell-note { margin: 0; padding: 22px 16px; color: var(--color-text-secondary); font-size: 13px; line-height: 1.55; }
  footer { padding: 12px 16px 14px; border-top: 1px solid var(--color-border-subtle); color: var(--color-text-muted); font-size: 11.5px; line-height: 1.5; }

  @keyframes bell-in { from { opacity: 0; transform: translateY(-6px) scale(.97); } }
  @keyframes bell-pop { from { transform: scale(0); } }

  @media (max-width: 760px) {
    .bell-panel { position: fixed; top: 64px; right: 12px; left: 12px; width: auto; }
  }
</style>
