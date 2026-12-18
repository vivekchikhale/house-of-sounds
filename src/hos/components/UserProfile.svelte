<script>
  /** A listener's profile: who they are, and what their logs say about their taste. */
  import { onDestroy } from 'svelte';
  import { cover } from '../lib/actions.js';
  import { countUp } from '../lib/motion.js';
  import { getCloudSyncState, subscribeCloudSync } from '../lib/cloudSync.js';
  import { ME, albumsIn, buildProfile } from '../lib/community.js';
  import UserAvatar from './UserAvatar.svelte';
  import FollowButton from './FollowButton.svelte';
  import LogCard from './LogCard.svelte';
  import CollectionCard from './CollectionCard.svelte';
  import SonicPathStrip from './SonicPathStrip.svelte';

  let {
    username = ME,
    logs = {},
    social,
    profile,
    userCollections = [],
    userPaths = [],
    communityData = null,
    actions,
    onOpenAlbum,
    onOpenArtist,
    onOpenUser,
    onGoTab,
    onOpenSearch
  } = $props();

  let data = $derived(buildProfile(username || ME, { logs, profile, social, userCollections, userPaths, communityData }));
  let followRequests = $derived((communityData?.members || []).filter((member) => social.followRequests?.[member.username]));
  let editing = $state(false);
  let draftName = $state('');
  let draftBio = $state('');
  let draftPrivate = $state(false);
  let draftAvatar = $state('');
  let avatarError = $state('');
  let shown = $state(5);
  let syncState = $state(getCloudSyncState());
  const stopSync = subscribeCloudSync((next) => (syncState = next));
  onDestroy(stopSync);
  let syncLabel = $derived(syncState.status === 'synced' ? 'Synced' : syncState.status === 'saving' ? 'Saving…' : syncState.status === 'loading' ? 'Loading account…' : syncState.status === 'error' ? 'Sync paused' : 'On this device');

  function startEdit() {
    draftName = profile.name === 'You' ? '' : profile.name;
    draftBio = profile.bio || '';
    draftPrivate = Boolean(profile.isPrivate);
    draftAvatar = profile.avatarUrl || '';
    avatarError = '';
    editing = true;
  }

  async function chooseAvatar(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    avatarError = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      avatarError = 'Choose a JPG, PNG, or WebP image.';
      input.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      avatarError = 'Choose an image smaller than 8 MB.';
      input.value = '';
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const edge = 384;
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const resized = canvas.toDataURL('image/jpeg', 0.78);
      if (resized.length > 240_000) throw new Error('That image could not be reduced enough. Try a smaller photo.');
      draftAvatar = resized;
    } catch (error) {
      avatarError = error instanceof Error ? error.message : 'That image could not be opened.';
    }
    input.value = '';
  }

  function saveEdit(event) {
    event.preventDefault();
    actions.saveProfile({ name: draftName, bio: draftBio, avatarUrl: draftAvatar, isPrivate: draftPrivate });
    editing = false;
  }

  // Constellation: genres orbit the listener; the stronger the affinity, the closer and larger.
  const ORBIT = { w: 520, h: 400, cx: 260, cy: 200 };
  let stars = $derived.by(() => {
    const genres = (data?.genres || []).slice(0, 6);
    return genres.map((genre, index) => {
      const angle = (-90 + (360 / genres.length) * index + (index % 2 ? 9 : -7)) * (Math.PI / 180);
      const radius = 168 - genre.share * 62;
      return {
        ...genre,
        x: ORBIT.cx + Math.cos(angle) * radius * 1.22,
        y: ORBIT.cy + Math.sin(angle) * radius * 0.86,
        r: 7 + genre.share * 15
      };
    });
  });

  let stats = $derived.by(() => {
    if (!data) return [];
    const s = data.stats;
    const list = [
      { label: 'Logs', value: s.logs },
      { label: 'Reviews', value: s.reviews },
      { label: 'Following', value: s.following },
      { label: 'Collections', value: s.collections }
    ];
    if (s.average) list.push({ label: 'Average rating', value: s.average });
    return list;
  });
</script>

{#if !data}
  <section class="pf-missing">
    <h1>No listener by that name.</h1>
    <p>The profile “@{username}” does not exist, or has been removed.</p>
    <button type="button" onclick={() => onGoTab('community')}>Back to the feed</button>
  </section>
{:else}
  <section class="pf" aria-labelledby="pf-name">
    <header class="pf-head">
      {#if editing}
        <div class="pf-avatar-edit">
          <UserAvatar member={{ ...data.member, avatarUrl: draftAvatar }} size={88} ring />
          <label class="pf-photo">{draftAvatar ? 'Change photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" onchange={chooseAvatar} /></label>
          {#if draftAvatar}<button type="button" class="pf-photo-remove" onclick={() => (draftAvatar = '')}>Remove photo</button>{/if}
          {#if avatarError}<p class="pf-avatar-error" role="alert">{avatarError}</p>{/if}
        </div>
      {:else}
        <UserAvatar member={data.member} size={112} ring />
      {/if}
      <div class="pf-id">
        {#if editing}
          <form class="pf-edit" onsubmit={saveEdit}>
            <label>Display name<input bind:value={draftName} maxlength="40" placeholder="Your name" autocomplete="nickname" /></label>
            <label>Bio<textarea bind:value={draftBio} maxlength="160" rows="2" placeholder="What do you listen for?"></textarea></label>
            {#if profile.handle}<label class="pf-private-toggle"><input type="checkbox" bind:checked={draftPrivate} /><span><strong>Private account</strong><small>Approve followers before they can see your shared logs.</small></span></label>{/if}
            <span><button type="submit" class="primary">Save profile</button><button type="button" onclick={() => (editing = false)}>Cancel</button></span>
          </form>
        {:else}
          <h1 id="pf-name">{data.member.name}{#if !data.isMe && !data.member.isAccount}<em class="sample-chip">Sample</em>{/if}</h1>
          <p class="pf-handle">
            {#if data.isMe}{#if data.member.handle}@{data.member.handle} · your account{:else}Guest · kept in this browser{/if}{:else}@{data.member.username}{#if !data.member.isAccount} · sample listener{/if}{#if data.member.joined} · here since {data.member.joined}{/if}{/if}
            {#if data.isMe}<span class="pf-sync" class:error={syncState.status === 'error'} title={syncState.status === 'error' ? 'Your archive remains on this device and will retry when the account service is reachable.' : syncState.status === 'local' ? 'This profile is saved in this browser.' : 'Your listening archive is private to your account.'} aria-live="polite"><i></i>{syncLabel}</span>{/if}
          </p>
          <p class="pf-bio">{data.member.bio || (data.isMe ? 'Add a line about what you listen for.' : '')}</p>
        {/if}
      </div>
      <div class="pf-cta">
        {#if data.isMe}
          {#if !editing}<button type="button" class="ghost" onclick={startEdit}>Edit profile</button>{/if}
          <button type="button" class="ghost" onclick={() => actions.signOut()}>{data.member.handle ? 'Sign out' : 'Create account'}</button>
        {:else if data.blocked}
          <button type="button" class="ghost" onclick={() => actions.unblock(data.member.username)}>Unblock</button>
        {:else}
          <FollowButton following={data.following} pending={Boolean(social.followPending?.[data.member.username])} name={data.member.name} onToggle={() => actions.follow(data.member.username)} />
          <button type="button" class="ghost" onclick={() => (data.muted ? actions.unmute(data.member.username) : actions.mute(data.member.username))}>{data.muted ? 'Unmute' : 'Mute'}</button>
          <button type="button" class="ghost" onclick={() => actions.block(data.member.username)}>Block</button>
        {/if}
      </div>
    </header>

    <dl class="pf-stats">
      {#each stats as stat (stat.label)}
        <div><dd use:countUp={stat.value}>{stat.value}</dd><dt>{stat.label}</dt></div>
      {/each}
    </dl>

    {#if data.isMe && followRequests.length}
      <section class="pf-block pf-requests" aria-labelledby="pf-requests-title">
        <div class="pf-request-head"><h2 id="pf-requests-title">Follow requests</h2><span>{followRequests.length}</span></div>
        <p class="pf-sub">Listeners asking to follow your private account.</p>
        <ul>
          {#each followRequests as requester (requester.id)}
            <li>
              <button type="button" class="pf-request-person" onclick={() => onOpenUser?.(requester.username)}>
                <UserAvatar member={requester} size={38} />
                <span><strong>{requester.name}</strong><small>@{requester.username}</small></span>
              </button>
              <div><button type="button" class="primary" onclick={() => actions.respondFollow(requester.username, true)}>Accept</button><button type="button" class="ghost" onclick={() => actions.respondFollow(requester.username, false)}>Decline</button></div>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if data.blocked}
      <p class="pf-quiet">You have blocked this listener. Their logs are hidden.</p>
    {:else if data.privateLocked}
      <div class="pf-empty pf-private-empty">
        <h2>This account is private.</h2>
        <p>Send a follow request to see @{data.member.username}’s listening journal after they approve it.</p>
      </div>
    {:else if !data.entries.length}
      <div class="pf-empty">
        <h2>{data.isMe ? 'Your listening journal is empty.' : 'Nothing logged yet.'}</h2>
        <p>{data.isMe ? 'Start with one album. Your taste map draws itself from what you log.' : 'When this listener logs a record it will show here.'}</p>
        {#if data.isMe}<button type="button" class="primary" onclick={onOpenSearch}>Log a record</button>{/if}
      </div>
    {:else}
      <div class="pf-taste">
        <section class="pf-sky" aria-labelledby="pf-sky-title">
          <h2 id="pf-sky-title">Taste constellation</h2>
          <p class="pf-sub">Shelves pull closer the more {data.isMe ? 'you rate' : 'they rate'} them.</p>
          <svg viewBox={`0 0 ${ORBIT.w} ${ORBIT.h}`} role="img" aria-label={`Genres by affinity: ${data.genres.map((g) => `${g.name}, ${g.count} ${g.count === 1 ? 'log' : 'logs'}`).join('; ')}`}>
            <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx="205" ry="144" class="orbit" />
            <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx="128" ry="90" class="orbit" />
            {#each stars as star, index (star.name)}
              <line x1={ORBIT.cx} y1={ORBIT.cy} x2={star.x} y2={star.y} class="ray" pathLength="1" style={`--d:${index * 90}ms`} />
            {/each}
            {#each stars as star, index (star.name)}
              <g class="star" style={`--d:${200 + index * 90}ms`}>
                <circle cx={star.x} cy={star.y} r={star.r + 9} class="star-halo" />
                <circle cx={star.x} cy={star.y} r={star.r} class="star-core" style={`--o:${0.45 + star.share * 0.55}`} />
                <text x={star.x} y={star.y + star.r + 20} text-anchor="middle">{star.name}</text>
                <text x={star.x} y={star.y + star.r + 35} text-anchor="middle" class="star-n">{star.count} {star.count === 1 ? 'log' : 'logs'}</text>
              </g>
            {/each}
            <circle cx={ORBIT.cx} cy={ORBIT.cy} r="20" class="me-core" />
            <text x={ORBIT.cx} y={ORBIT.cy + 4.5} text-anchor="middle" class="me-label">{data.isMe ? 'You' : data.member.name.split(' ')[0]}</text>
          </svg>
          {#if data.artists.length}
            <p class="pf-artists">
              Most logged:
              {#each data.artists as artist, index (artist.name)}
                <button type="button" onclick={() => onOpenArtist?.(artist.name)}>{artist.name}</button>{index < data.artists.length - 1 ? ', ' : ''}
              {/each}
            </p>
          {/if}
        </section>

        <section class="pf-dna" aria-labelledby="pf-dna-title">
          <h2 id="pf-dna-title">Taste DNA</h2>
          <p class="pf-sub">Read from {data.entries.length} rated {data.entries.length === 1 ? 'log' : 'logs'}, using the house’s notes on each record.</p>
          <ul class="axes">
            {#each data.axes as axis, index (axis.id)}
              <li style={`--v:${(axis.value * 100).toFixed(1)}%;--d:${index * 70}ms`}>
                <span class="axis-name">{axis.label}</span>
                <span class="axis-track" role="img" aria-label={`${axis.label}: ${Math.round(axis.value * 100)} percent towards ${axis.high.toLowerCase()}`}><i></i></span>
                <span class="axis-ends"><small>{axis.low}</small><small>{axis.high}</small></span>
              </li>
            {/each}
          </ul>

          <div class="pf-mini">
            <div>
              <h3>Ratings</h3>
              <div class="bars" role="img" aria-label={`Rating spread: ${data.ratings.filter((b) => b.count).map((b) => `${b.count} at ${b.rating} stars`).join(', ')}`}>
                {#each data.ratings as bucket (bucket.rating)}<i style={`--h:${Math.max(4, bucket.share * 100)}%`} class:zero={!bucket.count}></i>{/each}
              </div>
              <span class="bars-ends"><small>½</small><small>★★★★★</small></span>
            </div>
            <div>
              <h3>Decades</h3>
              <ul class="decades">
                {#each data.decades as decade (decade.decade)}
                  <li><span>{decade.label}</span><i style={`--w:${decade.share * 100}%`}></i><small>{decade.count}</small></li>
                {/each}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {#if data.paths.length}
        <section class="pf-block" aria-labelledby="pf-paths">
          <h2 id="pf-paths">Sonic paths</h2>
          {#each data.paths as path (path.id)}
            <article class="pf-path">
              <header><h3>{path.title}</h3>{#if path.description}<p>{path.description}</p>{/if}</header>
              <SonicPathStrip albums={albumsIn(path)} {onOpenAlbum} compact label={path.title} />
            </article>
          {/each}
        </section>
      {/if}

      {#if data.collections.length}
        <section class="pf-block" aria-labelledby="pf-cols">
          <h2 id="pf-cols">Collections</h2>
          <div class="pf-grid">
            {#each data.collections as collection (collection.id)}
              <CollectionCard {collection} {profile} liked={Boolean(social.likedCollections?.[collection.id])} onOpen={() => onGoTab('collections')} />
            {/each}
          </div>
        </section>
      {/if}

      <section class="pf-block pf-logs" aria-labelledby="pf-logs">
        <h2 id="pf-logs">Recent logs</h2>
        <div>
          {#each data.posts.filter((post) => post.album).slice(0, shown) as post (post.id)}
            <LogCard {post} compact showFollow={false} {actions} {onOpenAlbum} {onOpenUser} />
          {/each}
        </div>
        {#if data.posts.filter((post) => post.album).length > shown}
          <button type="button" class="ghost" onclick={() => (shown += 5)}>Show more</button>
        {/if}
      </section>
    {/if}
  </section>
{/if}

<style>
  .pf { padding: clamp(34px, 5vw, 72px) 0 40px; }
  .pf-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: clamp(18px, 3vw, 36px); }
  .pf-avatar-edit { display: grid; justify-items: center; gap: 8px; }
  .pf-photo, .pf-photo-remove { min-height: 36px; display: inline-flex; align-items: center; justify-content: center; padding: 0 12px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 11px var(--font-sans); cursor: pointer; }
  .pf-photo:hover, .pf-photo-remove:hover { border-color: var(--atmo-border); color: var(--color-text-primary); }
  .pf-photo input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .pf-photo:focus-within { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }
  .pf-avatar-error { max-width: 18ch; margin: 0; color: #ffb7a9; font-size: 11px; text-align: center; }
  .pf-id h1 { display: flex; align-items: center; gap: 12px; margin: 0; color: var(--color-text-primary); font: 400 var(--text-3xl)/1 var(--font-display); letter-spacing: -0.025em; }
  .sample-chip { margin-left: 12px; padding: 4px 9px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); color: var(--color-text-muted); font: 500 10px/1 var(--font-mono); font-style: normal; letter-spacing: .1em; text-transform: uppercase; vertical-align: middle; }
  .pf-handle { margin: 8px 0 0; color: var(--color-text-muted); font-size: 13px; }
  .pf-sync { display: inline-flex; align-items: center; gap: 6px; margin-left: 8px; color: var(--color-text-secondary); font-size: 11px; }
  .pf-sync i { width: 6px; height: 6px; border-radius: 50%; background: #80c9a0; }
  .pf-sync.error { color: #ffb7a9; }
  .pf-sync.error i { background: #ff8c79; }
  .pf-bio { margin: 10px 0 0; max-width: 48ch; color: var(--color-text-secondary); font: 400 clamp(1.1rem, 1.4vw, 1.3rem)/1.4 var(--font-display); }
  .pf-cta { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .ghost, .pf-edit button, .pf-missing button { min-height: 34px; padding: 0 14px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 12px var(--font-sans); cursor: pointer; }
  .ghost:hover, .pf-edit button:hover { border-color: var(--color-border-strong); color: var(--color-text-primary); }
  .primary { min-height: 40px !important; padding: 0 18px !important; border-color: var(--atmo-highlight) !important; background: var(--atmo-dominant) !important; color: var(--atmo-on-accent) !important; font: 500 13px var(--font-sans); border-radius: var(--radius-pill); border: 1px solid; cursor: pointer; }

  .pf-edit { display: grid; gap: 10px; max-width: 460px; }
  .pf-edit label { display: grid; gap: 5px; color: var(--color-text-muted); font-size: 12px; }
  .pf-edit .pf-private-toggle { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-sm); color: var(--color-text-primary); cursor: pointer; }
  .pf-private-toggle input { width: 16px; min-height: 16px; margin: 2px 0 0; accent-color: var(--atmo-highlight); }
  .pf-private-toggle span { display: grid; gap: 3px; }
  .pf-private-toggle strong { font-size: 12px; font-weight: 500; }
  .pf-private-toggle small { color: var(--color-text-muted); font-size: 11px; line-height: 1.45; }
  .pf-edit input, .pf-edit textarea { padding: 10px 12px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: color-mix(in srgb, var(--color-background) 50%, transparent); color: var(--color-text-primary); font: 14px var(--font-sans); outline: 0; resize: vertical; }
  .pf-edit input:focus, .pf-edit textarea:focus { border-color: var(--atmo-highlight); }
  .pf-edit span { display: flex; gap: 8px; }

  .pf-stats { display: flex; flex-wrap: wrap; gap: 0; margin: clamp(26px, 4vw, 44px) 0 0; border-top: 1px solid var(--feed-rule); border-bottom: 1px solid var(--feed-rule); }
  .pf-stats div { flex: 1 1 120px; display: grid; gap: 4px; padding: 20px 20px 18px 0; }
  .pf-stats div + div { padding-left: 20px; border-left: 1px solid var(--feed-rule); }
  .pf-stats dd { margin: 0; color: var(--color-text-primary); font: 400 clamp(2rem, 3.4vw, 3rem)/1 var(--font-display); letter-spacing: -0.02em; }
  .pf-stats dt { color: var(--color-text-muted); font-size: 12.5px; }

  .pf-taste { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: clamp(28px, 5vw, 76px); margin-top: clamp(34px, 5vw, 64px); align-items: start; }
  .pf h2 { margin: 0; color: var(--color-text-primary); font: 400 var(--text-xl)/1.1 var(--font-display); letter-spacing: -0.01em; }
  .pf-sub { margin: 6px 0 0; color: var(--color-text-muted); font-size: 13px; }

  .pf-sky svg { display: block; width: 100%; height: auto; margin-top: 8px; overflow: visible; }
  .orbit { fill: none; stroke: var(--grid-line); stroke-dasharray: 2 6; }
  .ray { stroke: var(--route-idle); stroke-width: 1.2; stroke-dasharray: 1; stroke-dashoffset: 1; animation: pf-draw 800ms var(--ease-out) var(--d) both; }
  @keyframes pf-draw { to { stroke-dashoffset: 0; } }
  .star { animation: pf-star 520ms var(--ease-out) var(--d) both; transform-box: fill-box; }
  @keyframes pf-star { from { opacity: 0; } }
  .star-halo { fill: var(--node-halo); opacity: 0.35; }
  .star-core { fill: var(--atmo-highlight); opacity: var(--o); }
  .star text { fill: var(--color-text-primary); font: 400 15px var(--font-display); }
  .star .star-n { fill: var(--color-text-muted); font: 500 10px var(--font-sans); }
  .me-core { fill: var(--atmo-dominant); stroke: var(--atmo-highlight); stroke-width: 1.2; }
  .me-label { fill: var(--atmo-on-accent); font: 500 10.5px var(--font-sans); }
  .pf-artists { margin: 6px 0 0; color: var(--color-text-muted); font-size: 13px; line-height: 1.6; }
  .pf-artists button { padding: 0; border: 0; background: none; color: var(--color-text-secondary); font: inherit; cursor: pointer; text-decoration: underline; text-decoration-color: var(--atmo-border); text-underline-offset: 3px; }
  .pf-artists button:hover { color: var(--atmo-highlight); }

  .axes { display: grid; gap: 18px; margin: 22px 0 0; padding: 0; list-style: none; }
  .axes li { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 4px 14px; align-items: center; }
  .axis-name { color: var(--color-text-primary); font: 400 1.1rem/1 var(--font-display); }
  .axis-track { position: relative; height: 2px; border-radius: 2px; background: var(--route-idle); }
  .axis-track i { position: absolute; left: var(--v); top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: var(--atmo-highlight); box-shadow: 0 0 0 4px color-mix(in srgb, var(--atmo-highlight) 18%, transparent); animation: axis-in 900ms var(--ease-out) var(--d) both; }
  @keyframes axis-in { from { left: 50%; opacity: 0; } }
  .axis-ends { grid-column: 2; display: flex; justify-content: space-between; color: var(--color-text-muted); font-size: 11.5px; }

  .pf-mini { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px; margin-top: 34px; padding-top: 24px; border-top: 1px solid var(--feed-rule); }
  .pf-mini h3 { margin: 0 0 12px; color: var(--color-text-secondary); font: 500 13px var(--font-sans); }
  .bars { display: flex; align-items: flex-end; gap: 4px; height: 64px; }
  .bars i { flex: 1; height: var(--h); border-radius: 2px 2px 0 0; background: var(--atmo-highlight); opacity: 0.85; transform-origin: 50% 100%; animation: bar-in 700ms var(--ease-out) both; }
  .bars i.zero { background: var(--route-idle); opacity: 1; }
  @keyframes bar-in { from { transform: scaleY(0); } }
  .bars-ends { display: flex; justify-content: space-between; margin-top: 6px; color: var(--color-text-muted); font-size: 10.5px; }
  .decades { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .decades li { display: grid; grid-template-columns: 44px minmax(0, 1fr) 16px; align-items: center; gap: 10px; color: var(--color-text-secondary); font-size: 12px; }
  .decades i { height: 6px; width: var(--w); min-width: 6px; border-radius: 3px; background: var(--atmo-highlight); opacity: 0.8; }
  .decades small { color: var(--color-text-muted); text-align: right; }

  .pf-block { margin-top: clamp(40px, 6vw, 80px); }
  .pf-requests { max-width: 760px; margin-top: 28px; padding: 20px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md); background: color-mix(in srgb, var(--color-surface) 55%, transparent); }
  .pf-request-head { display: flex; align-items: center; gap: 10px; }
  .pf-request-head span { display: grid; place-items: center; min-width: 22px; height: 22px; border-radius: 50%; background: var(--atmo-dominant); color: var(--atmo-on-accent); font-size: 11px; }
  .pf-requests ul { display: grid; gap: 12px; margin: 16px 0 0; padding: 0; list-style: none; }
  .pf-requests li, .pf-request-person { display: flex; align-items: center; gap: 12px; }
  .pf-requests li { justify-content: space-between; }
  .pf-request-person { padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  .pf-request-person span { display: grid; gap: 3px; }
  .pf-request-person strong { color: var(--color-text-primary); font-size: 13px; font-weight: 500; }
  .pf-request-person small { color: var(--color-text-muted); font-size: 11px; }
  .pf-requests li > div { display: flex; gap: 7px; }
  .pf-path { margin-top: 22px; }
  .pf-path header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; margin-bottom: 10px; }
  .pf-path h3 { margin: 0; color: var(--color-text-primary); font: 400 1.3rem var(--font-display); }
  .pf-path p { margin: 0; color: var(--color-text-muted); font-size: 13px; }
  .pf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: clamp(22px, 3vw, 40px); margin-top: 24px; }
  .pf-logs > div { max-width: 760px; margin-top: 6px; }
  .pf-logs > .ghost { margin-top: 12px; }

  .pf-empty, .pf-missing { display: grid; justify-items: start; gap: 10px; padding: clamp(44px, 8vw, 96px) 0; }
  .pf-empty h2, .pf-missing h1 { margin: 0; max-width: 16ch; color: var(--color-text-primary); font: 400 var(--text-2xl)/1.02 var(--font-display); letter-spacing: -0.02em; }
  .pf-empty p, .pf-missing p, .pf-quiet { margin: 0; max-width: 46ch; color: var(--color-text-secondary); }
  .pf-quiet { padding: 40px 0; }
  .pf-empty .primary, .pf-missing button { margin-top: 10px; }

  @media (max-width: 900px) {
    .pf-head { grid-template-columns: auto minmax(0, 1fr); }
    .pf-cta { grid-column: 1 / -1; justify-content: flex-start; }
    .pf-taste { grid-template-columns: 1fr; }
  }
  @media (max-width: 620px) {
    .pf-head { grid-template-columns: 1fr; justify-items: start; }
    .pf-stats div { flex-basis: 33%; padding: 16px 12px 14px 0; }
    .pf-stats div + div { padding-left: 12px; }
    .pf-mini { grid-template-columns: 1fr; }
    .axes li { grid-template-columns: 78px minmax(0, 1fr); }
  }
  @media (prefers-reduced-motion: reduce) { .ray, .star, .axis-track i, .bars i { animation: none; stroke-dashoffset: 0; } }
</style>
