<script>
  /**
   * One entry in the listening journal. The layout follows the kind of entry:
   * a log leads with its sleeve, a review with its words, a recommendation with
   * the two records it joins, a path with its line.
   */
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { cover } from '../lib/actions.js';
  import { POST_VERBS, QUICK_REACTIONS } from '../data/community.js';
  import { prefersReducedMotion, timeAgo } from '../lib/motion.js';
  import UserAvatar from './UserAvatar.svelte';
  import Rating from './Rating.svelte';
  import FollowButton from './FollowButton.svelte';
  import SonicPathStrip from './SonicPathStrip.svelte';

  let {
    post,
    lead = false,
    compact = false,
    canPublish = false,
    showFollow = true,
    actions,
    onOpenAlbum,
    onOpenUser,
    onOpenCollection = null
  } = $props();

  const reduced = prefersReducedMotion();
  let expanded = $state(false);
  let threadOpen = $state(false);
  let menuOpen = $state(false);
  let draft = $state('');
  let replyTo = $state(null);
  let burst = $state(0);
  let menuEl = $state();

  let long = $derived(String(post.text || '').length > 300);
  let paragraphs = $derived(String(post.text || '').split(/\n{2,}/).filter(Boolean));
  let verb = $derived(POST_VERBS[post.type] || 'logged');
  let topLevel = $derived(post.comments.filter((comment) => !comment.replyTo));
  const repliesTo = (id) => post.comments.filter((comment) => comment.replyTo === id);

  function like() {
    if (!post.liked) burst += 1;
    actions.like(post.id);
  }

  function submit(event) {
    event.preventDefault();
    if (actions.comment(post.id, draft, { replyTo, existing: post.comments })) {
      draft = '';
      replyTo = null;
    }
  }

  function closeMenu(event) {
    if (menuOpen && !menuEl?.contains(event.target)) menuOpen = false;
  }
</script>

<svelte:window onclick={closeMenu} onkeydown={(event) => event.key === 'Escape' && (menuOpen = false)} />

<article class={`log log-${post.type}`} class:lead class:compact class:own={post.own} aria-label={`${post.member.name} ${verb}${post.album ? ` ${post.album.title}` : ''}`}>
  {#if post.context}<p class="log-context">{post.context}</p>{/if}

  <header class="log-head">
    <button type="button" class="log-who" onclick={() => onOpenUser?.(post.user)} aria-label={`Open ${post.member.name}'s profile`}>
      <UserAvatar member={post.member} size={compact ? 32 : 40} />
      <span>
        <strong>{post.member.isMe ? 'You' : post.member.name}{#if !post.member.isMe && !post.own && !post.member.isAccount}<em class="sample-chip">Sample</em>{/if}</strong>
        <small>{verb}{post.type === 'relisten' && post.listens > 1 ? ` · listen ${post.listens}` : ''} · <time datetime={new Date(post.ts).toISOString()}>{timeAgo(post.ts)}</time></small>
      </span>
    </button>
    {#if post.own}
      <span class="log-private" title={post.remote ? 'Visible in the shared listener feed' : 'Private until you choose to share this log'}>{post.remote ? 'Shared' : 'Only you'}</span>
    {:else if showFollow && !post.following}
      <FollowButton small following={false} name={post.member.name} onToggle={() => actions.follow(post.user)} />
    {/if}
  </header>

  {#if post.type === 'path'}
    <div class="log-path">
      <h3>{post.path.title}</h3>
      <SonicPathStrip albums={post.albums} {onOpenAlbum} label={post.path.title} />
    </div>
  {:else if post.type === 'collection'}
    <button type="button" class="log-collection" onclick={() => onOpenCollection?.(post.collection)} data-cursor="view" data-cursor-label="Open">
      <span class="fan">
        {#each post.albums.slice(0, 5) as album, index (album.id)}<img use:cover={album} alt="" loading="lazy" style={`--i:${index}`} />{/each}
      </span>
      <span class="log-collection-meta"><h3>{post.collection.title}</h3><small>{post.albums.length} records</small></span>
    </button>
  {:else if post.type === 'recommendation' && post.likeAlbum}
    <div class="log-rec">
      <button type="button" class="art small" onclick={() => onOpenAlbum?.(post.likeAlbum)} aria-label={`Open ${post.likeAlbum.title}`} data-cursor="view" data-cursor-label="View">
        <img use:cover={post.likeAlbum} alt="" loading="lazy" />
      </button>
      <span class="log-rec-link" aria-hidden="true"><i></i></span>
      <button type="button" class="art" onclick={() => onOpenAlbum?.(post.album)} aria-label={`Open ${post.album.title}`} data-cursor="view" data-cursor-label="View">
        <img use:cover={post.album} alt="" loading="lazy" />
      </button>
      <div class="log-rec-copy">
        <small>If you like {post.likeAlbum.title}</small>
        <h3>{post.album.title}</h3>
        <p class="log-artist">{post.album.artist}</p>
      </div>
    </div>
  {:else}
    <div class="log-main">
      <button type="button" class="art" onclick={() => onOpenAlbum?.(post.album)} aria-label={`Open ${post.album.title} by ${post.album.artist}`} data-cursor="view" data-cursor-label="View">
        <img use:cover={post.album} alt="" loading="lazy" />
      </button>
      <div class="log-title">
        {#if post.type === 'first-listen'}<span class="log-flag">First listen</span>{/if}
        {#if post.type === 'song' && post.track}
          <h3>{post.track}</h3>
          <p class="log-artist">{post.album.artist} · from {post.album.title}</p>
        {:else}
          <h3>{post.album.title}</h3>
          <p class="log-artist">{post.album.artist}{post.album.year ? `, ${post.album.year}` : ''}</p>
        {/if}
        {#if post.rating}<Rating value={post.rating} size={lead ? 17 : 14} />{/if}
        {#if post.title}<p class="log-headline">{post.title}</p>{/if}
      </div>
    </div>
  {/if}

  {#if post.text}
    <div class="log-text" class:clamped={long && !expanded} id={`log-text-${post.id}`}>
      {#each paragraphs as paragraph, index (index)}<p>{paragraph}</p>{/each}
    </div>
    {#if long}
      <button type="button" class="log-more" aria-expanded={expanded} aria-controls={`log-text-${post.id}`} onclick={() => (expanded = !expanded)}>
        {expanded ? 'Show less' : 'Read the full review'}
      </button>
    {/if}
  {/if}

  {#if post.favoriteTrack || post.leastFavoriteTrack || post.moods?.length || post.replay}
    <dl class="log-facts">
      {#if post.favoriteTrack}<div><dt>Favourite track</dt><dd>{post.favoriteTrack}</dd></div>{/if}
      {#if post.leastFavoriteTrack}<div><dt>Least favourite</dt><dd>{post.leastFavoriteTrack}</dd></div>{/if}
      {#if post.moods?.length}<div><dt>Mood</dt><dd>{post.moods.join(', ')}</dd></div>{/if}
      {#if post.replay}<div><dt>Replay</dt><dd>{post.replay}</dd></div>{/if}
    </dl>
  {/if}

  <footer class="log-actions">
    {#if !post.own}
      <button type="button" class="act like" class:on={post.liked} aria-pressed={post.liked} aria-label={`${post.liked ? 'Unlike' : 'Like'}. ${post.likeCount} likes`} onclick={like}>
        <span class="heart">
          {#key burst}
            <svg viewBox="0 0 24 24" width="18" height="18" class:pop={burst > 0 && post.liked} aria-hidden="true"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z" /></svg>
            {#if burst > 0 && post.liked && !reduced}
              <span class="sparks" aria-hidden="true">{#each Array(6) as _, index (index)}<i style={`--a:${index * 60 + 18}deg`}></i>{/each}</span>
            {/if}
          {/key}
        </span>
        {#key post.likeCount}<span class="num">{post.likeCount}</span>{/key}
      </button>
    {/if}
    <button type="button" class="act" class:on={threadOpen} aria-expanded={threadOpen} aria-controls={`thread-${post.id}`} onclick={() => (threadOpen = !threadOpen)} aria-label={`${post.comments.length} comments`}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 5h14v10H10l-5 4z" /></svg>
      <span class="num">{post.comments.length}</span>
    </button>
    {#if !post.own}
      <button type="button" class="act save" class:on={post.saved} aria-pressed={post.saved} aria-label={post.saved ? 'Remove from saved posts' : 'Save this post'} onclick={() => actions.save(post.id)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4h10v16l-5-4-5 4z" /></svg>
        <span class="txt">{post.saved ? 'Saved' : 'Save'}</span>
      </button>
    {/if}
    <button type="button" class="act" onclick={() => actions.share(post)} aria-label="Share this post">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v6h14v-6" /></svg>
      <span class="txt">Share</span>
    </button>

    <div class="log-menu" bind:this={menuEl}>
      <button type="button" class="act dots" aria-haspopup="menu" aria-expanded={menuOpen} aria-label="More options" onclick={() => (menuOpen = !menuOpen)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></svg>
      </button>
      {#if menuOpen}
        <div class="menu" role="menu">
          {#if post.own}
            {#if post.album}<button type="button" role="menuitem" onclick={() => { menuOpen = false; onOpenAlbum?.(post.album); }}>Edit this log</button>{/if}
            {#if canPublish && post.remote}<button type="button" role="menuitem" onclick={() => { menuOpen = false; actions.unpublish(post); }}>Remove from public feed</button>
            {:else if canPublish && post.id.startsWith('me-')}<button type="button" role="menuitem" onclick={() => { menuOpen = false; actions.publish(post); }}>Share with listeners</button>{/if}
            <button type="button" role="menuitem" class="danger" onclick={() => { menuOpen = false; actions.removePost(post); }}>Delete</button>
          {:else}
            <button type="button" role="menuitem" onclick={() => { menuOpen = false; actions.mute(post.user); }}>Mute @{post.user}</button>
            <button type="button" role="menuitem" onclick={() => { menuOpen = false; actions.block(post.user); }}>Block @{post.user}</button>
            <button type="button" role="menuitem" class="danger" onclick={() => { menuOpen = false; actions.report(post.id); }}>Report this post</button>
          {/if}
        </div>
      {/if}
    </div>
  </footer>

  {#if threadOpen}
    <section class="thread" id={`thread-${post.id}`} aria-label="Discussion" transition:slide={{ duration: reduced ? 0 : 320, easing: cubicOut }}>
      {#if !post.own}
        <div class="quick" role="group" aria-label="Quick reactions">
          {#each QUICK_REACTIONS as reaction (reaction.id)}
            <button type="button" class:on={post.reaction === reaction.id} aria-pressed={post.reaction === reaction.id} onclick={() => actions.react(post.id, reaction.id)}>{reaction.label}</button>
          {/each}
        </div>
      {/if}

      {#if topLevel.length}
        <ul class="comments">
          {#each topLevel as comment (comment.id)}
            <li>
              {@render line(comment, true)}
              {#if repliesTo(comment.id).length}
                <ul class="replies">
                  {#each repliesTo(comment.id) as reply (reply.id)}<li>{@render line(reply, false)}</li>{/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="thread-empty">No one has replied yet.</p>
      {/if}

      <form class="reply" onsubmit={submit}>
        {#if replyTo}
          <p class="replying">Replying to {post.comments.find((comment) => comment.id === replyTo)?.member.name} <button type="button" onclick={() => (replyTo = null)}>Cancel</button></p>
        {/if}
        <label class="hos-sr" for={`reply-${post.id}`}>Write a reply</label>
        <input id={`reply-${post.id}`} bind:value={draft} maxlength="500" placeholder="Say something about the music" autocomplete="off" />
        <button type="submit" disabled={!draft.trim()}>Reply</button>
      </form>
    </section>
  {/if}
</article>

{#snippet line(comment, canReply)}
  <div class="comment">
    <button type="button" class="c-who" onclick={() => onOpenUser?.(comment.user)} aria-label={`Open ${comment.member.name}'s profile`}><UserAvatar member={comment.member} size={26} /></button>
    <div>
      <p><strong>{comment.member.isMe ? 'You' : comment.member.name}</strong> {comment.text}</p>
      <span class="c-meta">
        {timeAgo(comment.ts)}
        {#if canReply}<button type="button" onclick={() => { replyTo = comment.id; document.getElementById(`reply-${post.id}`)?.focus(); }}>Reply</button>{/if}
        {#if comment.own}<button type="button" onclick={() => actions.deleteComment(post.id, comment.id)}>Delete</button>{/if}
      </span>
    </div>
  </div>
{/snippet}

<style>
  .log { --art: 132px; position: relative; display: grid; gap: 16px; padding: clamp(22px, 2.6vw, 34px) 0; border-top: 1px solid var(--feed-rule); }
  .log.lead { --art: clamp(180px, 22vw, 264px); border-top: 0; padding-top: 4px; }
  .log.compact { --art: 84px; gap: 12px; padding: 20px 0; }

  .log-context { margin: 0 0 -4px; color: var(--atmo-highlight); font: 500 12px/1.4 var(--font-sans); }
  .log-context::before { content: ''; display: inline-block; width: 14px; height: 1px; margin-right: 8px; vertical-align: middle; background: currentColor; opacity: 0.7; }

  .log-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .log-who { display: flex; align-items: center; gap: 11px; min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .log-who span { display: grid; gap: 1px; min-width: 0; }
  .log-who strong { display: inline-flex; align-items: center; gap: 6px; color: var(--color-text-primary); font: 500 14px/1.3 var(--font-sans); }
  .log-who:hover strong { color: var(--atmo-highlight); }
  .log-who small { color: var(--color-text-muted); font-size: 12.5px; }
  .sample-chip { margin-left: 7px; padding: 2px 6px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); color: var(--color-text-muted); font: 500 8.5px/1 var(--font-mono); font-style: normal; letter-spacing: .1em; text-transform: uppercase; vertical-align: middle; }
  .log-private { padding: 5px 9px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); color: var(--color-text-muted); font-size: 11px; white-space: nowrap; }

  .log-main { display: grid; grid-template-columns: var(--art) minmax(0, 1fr); gap: clamp(16px, 2vw, 26px); align-items: end; }
  .log.lead .log-main { align-items: end; }
  .art { position: relative; display: block; width: var(--art); aspect-ratio: 1; padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-sm); background: var(--color-surface-raised); box-shadow: var(--shadow-soft); cursor: pointer; transition: box-shadow var(--dur-base) var(--ease-out), translate var(--dur-base) var(--ease-out); }
  .art img { width: 100%; height: 100%; object-fit: cover; transition: scale var(--dur-accent) var(--ease-out); }
  .art::after { content: ''; position: absolute; inset: 0; background: linear-gradient(128deg, rgba(255, 255, 255, 0.2), transparent 42%); opacity: 0; transition: opacity var(--dur-base) var(--ease-out); pointer-events: none; }
  .art:hover, .art:focus-visible { translate: 0 -3px; box-shadow: var(--shadow-lift); }
  .art:hover img { scale: 1.035; }
  .art:hover::after { opacity: 1; }

  .log-title { display: grid; justify-items: start; gap: 6px; min-width: 0; padding-bottom: 2px; }
  .log-title h3, .log-path h3, .log-rec h3, .log-collection h3 { margin: 0; color: var(--color-text-primary); font: 400 clamp(1.5rem, 2.2vw, 2.1rem)/1.04 var(--font-display); letter-spacing: -0.015em; text-wrap: balance; }
  .log.lead .log-title h3 { font-size: clamp(2.1rem, 4vw, 3.5rem); }
  .log.compact .log-title h3 { font-size: 1.25rem; }
  .log-artist { margin: 0; color: var(--color-text-secondary); font-size: 14px; }
  .log-flag { padding: 4px 9px; border: 1px solid var(--atmo-border); border-radius: var(--radius-pill); color: var(--atmo-highlight); font-size: 11px; }
  .log-headline { margin: 8px 0 0; max-width: 30ch; color: var(--color-text-primary); font: italic 400 clamp(1.15rem, 1.5vw, 1.4rem)/1.25 var(--font-display); }

  /* Reviews lead with the words; the sleeve steps aside. */
  .log-review { --art: 104px; }
  .log-review .log-main { grid-template-columns: minmax(0, 1fr) var(--art); align-items: start; }
  .log-review .art { order: 2; }
  .log-review .log-headline { max-width: 26ch; margin-top: 12px; font-size: clamp(1.5rem, 2.4vw, 2.2rem); line-height: 1.1; }
  .log-review .log-title h3 { font: 500 14px/1.4 var(--font-sans); letter-spacing: 0; }

  .log-text { max-width: var(--feed-measure); color: var(--color-text-secondary); font-size: var(--text-base); line-height: 1.68; }
  .log-text p { margin: 0 0 0.9em; }
  .log-text p:last-child { margin-bottom: 0; }
  .log:not(.log-review) .log-text p:first-child { color: var(--color-text-primary); font: 400 clamp(1.1rem, 1.35vw, 1.3rem)/1.45 var(--font-display); }
  .log-text.clamped { display: -webkit-box; -webkit-line-clamp: 5; line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; mask-image: linear-gradient(#000 62%, transparent); }
  .log-more { justify-self: start; margin-top: -6px; padding: 0 0 3px; border: 0; border-bottom: 1px solid var(--atmo-border); background: none; color: var(--atmo-highlight); font: 500 13px var(--font-sans); cursor: pointer; }

  .log-facts { display: flex; flex-wrap: wrap; gap: 10px 28px; margin: 0; }
  .log-facts div { display: grid; gap: 2px; }
  .log-facts dt { color: var(--color-text-muted); font-size: 11.5px; }
  .log-facts dd { margin: 0; color: var(--color-text-primary); font-size: 13.5px; }

  .log-rec { display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); align-items: center; gap: 0 14px; }
  .log-rec .art.small { --art: 76px; filter: saturate(0.75); }
  .log-rec-link { position: relative; width: clamp(24px, 4vw, 54px); height: 1.5px; background: var(--route-idle); }
  .log-rec-link i { position: absolute; right: -1px; top: -3px; width: 7px; height: 7px; border-top: 1.5px solid var(--atmo-highlight); border-right: 1.5px solid var(--atmo-highlight); rotate: 45deg; }
  .log-rec-copy { display: grid; gap: 4px; padding-left: 8px; }
  .log-rec-copy small { color: var(--color-text-muted); font-size: 12.5px; }

  .log-path { display: grid; gap: 14px; min-width: 0; }
  .log-collection { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: end; gap: 22px; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .fan { position: relative; display: block; height: clamp(120px, 15vw, 170px); }
  .fan img { position: absolute; bottom: 0; left: calc(var(--i) * 15%); height: 100%; aspect-ratio: 1; border-radius: var(--radius-xs); object-fit: cover; box-shadow: -8px 8px 22px rgba(0, 0, 0, 0.4); z-index: calc(6 - var(--i)); rotate: calc(var(--i) * 2deg - 3deg); transform-origin: 50% 100%; transition: translate var(--dur-base) var(--ease-out); }
  .log-collection:hover .fan img { translate: calc(var(--i) * 6px) -4px; }
  .log-collection-meta { display: grid; gap: 4px; padding-bottom: 4px; }
  .log-collection-meta small { color: var(--color-text-muted); font-size: 12.5px; }

  .log-actions { display: flex; align-items: center; gap: 4px; margin: 2px 0 0 -9px; }
  .act { position: relative; display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 10px; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--color-text-muted); font: 500 12.5px/1 var(--font-sans); cursor: pointer; }
  .act:hover, .act.on { color: var(--color-text-primary); background: color-mix(in srgb, var(--color-text-primary) 6%, transparent); }
  .act svg { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .act .num { min-width: 1ch; font-variant-numeric: tabular-nums; animation: num-in var(--dur-micro) var(--ease-out) both; }
  @keyframes num-in { from { opacity: 0; transform: translateY(6px); } }

  .like.on { color: var(--atmo-highlight); }
  .like.on svg { fill: currentColor; }
  .heart { position: relative; display: grid; place-items: center; width: 18px; height: 18px; }
  .heart svg.pop { animation: heart-pop 520ms var(--spring-soft) both; }
  @keyframes heart-pop { 0% { scale: 0.72; } 100% { scale: 1; } }
  .sparks { position: absolute; inset: 0; pointer-events: none; }
  .sparks i { position: absolute; left: 50%; top: 50%; width: 3px; height: 3px; margin: -1.5px; border-radius: 50%; background: var(--atmo-highlight); rotate: var(--a); animation: spark 520ms var(--ease-out) 60ms both; }
  @keyframes spark { from { opacity: 1; transform: translateY(-6px) scale(1); } to { opacity: 0; transform: translateY(-17px) scale(0.3); } }

  .save.on { color: var(--atmo-highlight); }
  .save.on svg { fill: currentColor; transform-origin: 50% 0; animation: fold 420ms var(--ease-out) both; }
  @keyframes fold { from { transform: scaleY(0.35); } }
  .dots svg { fill: currentColor; }
  .log-menu { position: relative; margin-left: auto; }
  .menu { position: absolute; right: 0; bottom: calc(100% + 6px); z-index: 5; display: grid; min-width: 190px; padding: 5px; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--shadow-lift); transform-origin: 100% 100%; animation: menu-in var(--dur-micro) var(--ease-out) both; }
  @keyframes menu-in { from { opacity: 0; transform: scale(0.96); } }
  .menu button { padding: 9px 11px; border: 0; border-radius: var(--radius-sm); background: none; color: var(--color-text-secondary); font: 13px var(--font-sans); text-align: left; cursor: pointer; }
  .menu button:hover, .menu button:focus-visible { background: color-mix(in srgb, var(--color-text-primary) 7%, transparent); color: var(--color-text-primary); }
  .menu .danger { color: #d8705c; }

  .thread { display: grid; gap: 14px; max-width: var(--feed-measure); padding-top: 4px; }
  .quick { display: flex; flex-wrap: wrap; gap: 6px; }
  .quick button { min-height: 32px; padding: 0 12px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 12.5px var(--font-sans); cursor: pointer; }
  .quick button:hover { border-color: var(--color-border-strong); color: var(--color-text-primary); }
  .quick button.on { border-color: var(--atmo-highlight); background: color-mix(in srgb, var(--atmo-dominant) 26%, transparent); color: var(--color-text-primary); }
  .comments, .replies { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
  .replies { margin: 12px 0 0 36px; padding-left: 14px; border-left: 1px solid var(--feed-rule); }
  .comment { display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 10px; }
  .c-who { padding: 0; border: 0; background: none; cursor: pointer; }
  .comment p { margin: 0; color: var(--color-text-secondary); font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
  .comment strong { margin-right: 4px; color: var(--color-text-primary); font-weight: 500; }
  .c-meta { display: flex; gap: 12px; margin-top: 3px; color: var(--color-text-muted); font-size: 12px; }
  .c-meta button, .replying button { padding: 0; border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; }
  .c-meta button:hover, .replying button:hover { color: var(--atmo-highlight); }
  .thread-empty, .replying { margin: 0; color: var(--color-text-muted); font-size: 13px; }
  .reply { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .replying { grid-column: 1 / -1; }
  .reply input { min-height: 40px; padding: 0 14px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--color-background) 50%, transparent); color: var(--color-text-primary); font: 14px var(--font-sans); outline: 0; }
  .reply input:focus { border-color: var(--atmo-highlight); box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 16%, transparent); }
  .reply button[type='submit'] { min-height: 40px; padding: 0 16px; border: 1px solid var(--atmo-highlight); border-radius: var(--radius-pill); background: var(--atmo-dominant); color: var(--atmo-on-accent); font: 500 13px var(--font-sans); cursor: pointer; }
  .reply button[type='submit']:disabled { opacity: 0.4; cursor: default; }

  @media (max-width: 620px) {
    .log { --art: 104px; }
    .log.lead { --art: 100%; }
    .log.lead .log-main { grid-template-columns: 1fr; }
    .log-review .log-main { grid-template-columns: minmax(0, 1fr) 72px; }
    .log-review { --art: 72px; }
    .log-rec { grid-template-columns: auto auto auto; row-gap: 14px; }
    .log-rec-copy { grid-column: 1 / -1; padding-left: 0; }
    .log-collection { grid-template-columns: 1fr; }
    .act .txt { display: none; }
    .replies { margin-left: 12px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .art, .art img, .fan img { transition: none; }
    .heart svg.pop, .save.on svg, .act .num, .menu { animation: none; }
  }
</style>
