<script>
  import { onDestroy, untrack } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import { cover, pointerShift } from '../lib/actions.js';
  import { prefersReducedMotion } from '../lib/motion.js';

  // When the browser can carry the pressed sleeve into this view, the panel
  // only fades: a second slide would fight the travelling artwork.
  const sharedArt = typeof document !== 'undefined' && typeof document.startViewTransition === 'function' && !prefersReducedMotion();
  import { DIARY_PROMPTS, LISTEN_MOODS, LISTENING_ROOMS } from '../data/editorial.js';

  let {
    album = null,
    archiveScope = 'device',
    isSaved = false,
    isLogged = false,
    isAtmosphere = false,
    canSetAtmosphere = false,
    details = null,
    similar = [],
    draftRating = $bindable(0),
    draftReview = $bindable(''),
    draftDate = $bindable(''),
    draftNote = $bindable(''),
    draftMood = $bindable(''),
    draftTrack = $bindable(''),
    draftTags = $bindable(''),
    draftFavorite = $bindable(false),
    onClose,
    onSaveLog,
    onToggleSaved,
    onOpenArtist,
    onOpenAlbum,
    onViewDiary,
    onSetAtmosphere,
    onExploreRecord
  } = $props();

  let isSong = $derived(album?.mediaType === 'song');
  let modalMode = $state('overview');
  let modalRoom = $derived(
    LISTENING_ROOMS.find((room) => room.albumIds.includes(album?.id)) || null
  );

  let previewAudio = $state();
  let playingTrackId = $state(null);
  let playingTitle = $state('');
  let previewProgress = $state(0);

  function stopPreview() {
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.removeAttribute('src');
    }
    playingTrackId = null;
    playingTitle = '';
    previewProgress = 0;
  }

  function toggleTrackPreview(track) {
    if (!track?.previewUrl || !previewAudio) return;
    if (playingTrackId === track.id) {
      stopPreview();
      return;
    }
    previewAudio.src = track.previewUrl;
    previewAudio.volume = 0.75;
    playingTrackId = track.id;
    playingTitle = track.title;
    previewProgress = 0;
    previewAudio.play().catch(() => {
      stopPreview();
    });
  }

  $effect(() => {
    album?.id;
    stopPreview();
    modalMode = 'overview';
    justSaved = false;
    moreOpen = untrack(() => extraCount > 0);
  });

  onDestroy(stopPreview);

  const formatDuration = (milliseconds) => {
    if (!Number.isFinite(milliseconds)) return '';
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };

  const formatReleaseDate = (value) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? ''
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date);
  };

  // The log asks for a rating, a date and a note. Everything else is optional
  // and stays folded away unless the entry already uses it.
  let moreOpen = $state(false);
  let extraCount = $derived(
    [draftMood, isSong ? '' : draftTrack, draftTags, draftNote].filter((value) => String(value || '').trim()).length
  );
  let justSaved = $state(false);
  let savedTimer = null;

  function save() {
    if (!draftRating) return;
    onSaveLog?.();
    justSaved = true;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (justSaved = false), 2600);
  }

  function toggleMood(id) {
    draftMood = draftMood === id ? '' : id;
  }
</script>

{#if album}
  <audio
    bind:this={previewAudio}
    ontimeupdate={() => {
      if (previewAudio?.duration) {
        previewProgress = (previewAudio.currentTime / previewAudio.duration) * 100;
      }
    }}
    onended={stopPreview}
  ></audio>
  <div
    class="modal-backdrop"
    role="presentation"
    transition:fade={{ duration: 200 }}
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      class="album-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${album.title} details`}
      in:fly={{ y: sharedArt ? 0 : 26, duration: sharedArt ? 300 : 520, easing: expoOut }}
    >
      <span class="modal-glow" aria-hidden="true"></span>
      <span class="modal-grid-lines" aria-hidden="true"></span>

      <button type="button" class="modal-close" onclick={onClose} aria-label="Close">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>

      <div class="modal-top">
        <div class="modal-art-wrap" use:pointerShift>
          <span class="modal-disc" class:spinning={playingTrackId !== null} aria-hidden="true"></span>
          <span class="modal-ring" aria-hidden="true"></span>
          <div class="modal-art">
            <img use:cover={album} alt={`${album.title} cover`} />
            <span class="art-sheen" aria-hidden="true"></span>
          </div>
          <span class="art-note" aria-hidden="true">HOS / {album.year || '——'}</span>
        </div>

        <div class="modal-head">
          <div class="modal-kicker">
            <span class="hos-eyebrow">House of Sounds</span>
            {#if album.genre}
              <span class="genre-label">{album.genre}</span>
            {/if}
            {#if isLogged}
              <span class="logged-flag">In your diary</span>
            {/if}
          </div>

          <h2>{album.title}</h2>
          <button type="button" class="modal-artist" onclick={() => onOpenArtist(album.artist)}>
            {album.artist}
            {#if album.year}<span>·</span> {album.year}{/if}
            <i aria-hidden="true">↗</i>
          </button>

          {#if album.description || isSong}
            <p class="modal-description">{album.description || 'A song to keep in your listening diary.'}</p>
          {:else if album.source === 'Apple Music'}
            <p class="modal-description">From the Apple Music catalogue. Open the tracklist below, or log it to your diary.</p>
          {/if}

          <div class="modal-actions">
            {#if !isSong}
              <button
                type="button"
                class="save-btn"
                class:saved={isSaved}
                onclick={() => onToggleSaved(album)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill={isSaved ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path d="M12 20s-7-4.5-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.5-9 9-9 9z" />
                </svg>
                <span>{isSaved ? 'On your shelf' : 'Save record'}</span>
              </button>
            {/if}

            {#if canSetAtmosphere && onSetAtmosphere}
              <button
                type="button"
                class="atmo-btn"
                class:active={isAtmosphere}
                onclick={() => onSetAtmosphere(album)}
                aria-pressed={isAtmosphere}
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 18h6m-5.5 3h5M8.5 14.5a6 6 0 1 1 7 0c-.7.5-1.2 1.3-1.4 2.5H10c-.2-1.2-.8-2-1.5-2.5Z" />
                  <path d="M12 2v1.5M4.8 5l1 1M19.2 5l-1 1" />
                </svg>
                {isAtmosphere ? 'Atmosphere set' : 'Set atmosphere'}
              </button>
            {/if}

            <button type="button" class="ghost-action" onclick={() => onOpenArtist(album.artist)}>
              Artist profile <span aria-hidden="true">↗</span>
            </button>
          </div>

          <div class="modal-meta">
            <span><i>Genre</i>{album.genre || 'Music'}</span>
            <span><i>Released</i>{album.year || '—'}</span>
            <span><i>Archive</i>{isLogged ? 'Logged locally' : 'Not logged yet'}</span>
          </div>

          {#if !isSong}
            <div class="modal-view-switch" role="tablist" aria-label="Album modal perspective">
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === 'overview'}
                class:active={modalMode === 'overview'}
                onclick={() => (modalMode = 'overview')}
              >
                Record &amp; Log
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === 'explore'}
                class:active={modalMode === 'explore'}
                onclick={() => {
                  modalMode = 'explore';
                  if (!details && !details?.loading) onExploreRecord?.(album);
                }}
              >
                Editorial Explore
              </button>
            </div>
          {/if}
        </div>
      </div>

      {#if modalMode === 'explore' && !isSong}
        <section class="explore-editorial" aria-label="Editorial album exploration">
          <div class="explore-lead">
            <span class="panel-kicker">Sonic Neighbourhood &amp; Context</span>
            <h3>{album.title}, in its room.</h3>
            <p class="explore-copy">
              {album.description || `Released in ${album.year || 'its era'} under ${album.genre || 'music'}.`}
            </p>
            <div class="explore-signals">
              {#if modalRoom}
                <div class="explore-signal">
                  <small>Listening Room</small>
                  <strong>{modalRoom.title}</strong>
                  <span>{modalRoom.line}</span>
                </div>
              {/if}
              <div class="explore-signal">
                <small>Catalog Thread</small>
                <strong>{album.genre || 'Music'} · {album.year || 'Archive'}</strong>
                <span>Connected to {similar.length ? `${similar.length} nearby releases` : album.artist}</span>
              </div>
              <div class="explore-signal">
                <small>Recording Edition</small>
                <strong>{details?.tracks?.length ? `${details.tracks.length} tracks verified` : 'Load tracklist'}</strong>
                <span>{details?.copyright || 'Apple Music metadata check'}</span>
              </div>
            </div>
          </div>
        </section>
      {/if}

      <div class="modal-grid">
        <section class="record-panel" aria-label={isSong ? 'Song details' : 'Track listing'}>
          <div class="panel-head">
            <div>
              <span class="panel-kicker">{isSong ? 'From this release' : 'Side A / Side B'}</span>
              <h3>{isSong ? 'Song details' : 'The record'}</h3>
            </div>
            {#if !isSong}
              <button
                type="button"
                class="explore-record-btn"
                onclick={() => onExploreRecord?.(album)}
                disabled={details?.loading}
              >
                {details?.loading ? 'Loading…' : details ? 'Refresh tracklist' : 'Explore tracklist'}
                <span aria-hidden="true">{details?.loading ? '· · ·' : '↓'}</span>
              </button>
            {/if}
          </div>

          {#if isSong}
            <div class="record-idle song-origin">
              <span>Album</span>
              <h4>{album.albumTitle || 'Single'}</h4>
              <p>This entry is saved as a song. Your rating, mood and notes stay in {archiveScope === 'account' ? 'your private account archive' : 'your private device archive'}.</p>
              {#if album.appleUrl}
                <a href={album.appleUrl} target="_blank" rel="noreferrer">Open song in Apple Music ↗</a>
              {/if}
            </div>
          {:else if details}
            <div class="record-exploration" aria-live="polite">
              {#if details.loading}
                <div class="explore-loading" role="status">
                  <span class="loading-line"></span>
                  <span class="loading-line short"></span>
                  <span class="loading-line"></span>
                  <p>Matching an exact release and its tracklist…</p>
                </div>
              {:else if details.error}
                <p class="explore-status" role="status">{details.error}</p>
              {:else}
                <div class="record-exploration-head">
                  <span>Track listing · {details.source}</span>
                  {#if formatReleaseDate(details.releaseDate)}
                    <time datetime={details.releaseDate}>{formatReleaseDate(details.releaseDate)}</time>
                  {/if}
                </div>
                {#if playingTrackId !== null}
                  <div class="preview-bar" role="status">
                    <span class="preview-dot" aria-hidden="true"></span>
                    <span class="preview-title">Previewing: {playingTitle}</span>
                    <span class="preview-progress"><i style={`width:${previewProgress.toFixed(1)}%`}></i></span>
                    <button type="button" class="preview-stop" onclick={stopPreview}>Stop</button>
                  </div>
                {/if}
                <ol class="record-tracklist">
                  {#each details.tracks as track, index (track.id)}
                    <li class:playing={playingTrackId === track.id}>
                      {#if track.previewUrl}
                        <button
                          type="button"
                          class="track-play"
                          onclick={() => toggleTrackPreview(track)}
                          aria-label={playingTrackId === track.id ? `Pause preview of ${track.title}` : `Play 30-second preview of ${track.title}`}
                          data-cursor="play"
                          data-cursor-label={playingTrackId === track.id ? 'Pause' : 'Listen'}
                        >
                          {#if playingTrackId === track.id}
                            <span class="mini-eq" aria-hidden="true"><i></i><i></i><i></i></span>
                          {:else}
                            ▶
                          {/if}
                        </button>
                      {:else}
                        <span class="track-number">{String(index + 1).padStart(2, '0')}</span>
                      {/if}
                      <span class="track-title">{track.title}</span>
                      <button
                        type="button"
                        class="track-pin"
                        class:pinned={draftTrack === track.title}
                        onclick={() => (draftTrack = draftTrack === track.title ? '' : track.title)}
                        title="Use as standout track in your log"
                      >
                        {draftTrack === track.title ? 'Standout ✓' : '+ Note'}
                      </button>
                      {#if formatDuration(track.durationMs)}
                        <span class="track-duration">{formatDuration(track.durationMs)}</span>
                      {/if}
                    </li>
                  {/each}
                </ol>
                {#if details.copyright}
                  <p class="record-copyright">{details.copyright}</p>
                {/if}
                <datalist id="track-suggestions">
                  {#each details.tracks as track (track.id)}
                    <option value={track.title}></option>
                  {/each}
                </datalist>
              {/if}
            </div>
          {:else}
            <div class="record-idle">
              <p>Ask Apple Music for the exact edition. If the match is not certain, the app will say so instead of guessing.</p>
              <span class="record-idle-mark" aria-hidden="true">A1</span>
            </div>
          {/if}
        </section>

        <section class="log-panel" aria-label="Listening log">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">{isLogged ? 'Existing entry' : 'A new page'}</span>
              <h3>Your listening note</h3>
            </div>
            <span class="log-date-chip">{draftDate || 'Today'}</span>
          </div>

          <div class="log-stars" role="group" aria-label={isSong ? 'Rate this song' : 'Rate this album'}>
            {#each [1, 2, 3, 4, 5] as n}
              <button
                type="button"
                class:on={n <= draftRating}
                onclick={() => (draftRating = draftRating === n ? 0 : n)}
                aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
                aria-pressed={n <= draftRating}
              >
                ★
              </button>
            {/each}
            <span class="rating-word">
              {draftRating === 0 ? 'Rate it' : draftRating >= 5 ? 'Essential' : draftRating >= 4 ? 'Stays with me' : draftRating >= 3 ? 'Good company' : draftRating >= 2 ? 'Not quite' : 'Not for me'}
            </span>
          </div>

          <div class="log-meta-row">
            <label class="diary-date">
              <span>Listened on</span>
              <input type="date" bind:value={draftDate} aria-label="Date logged" required />
            </label>
            <button
              type="button"
              class="fav-log-btn"
              class:on={draftFavorite}
              aria-pressed={draftFavorite}
              onclick={() => (draftFavorite = !draftFavorite)}
            >
              <span>{draftFavorite ? '♥ Favorite' : '♡ Mark favorite'}</span>
            </button>
          </div>

          <label class="note-field">
            <span class="field-label">Liner note</span>
            <div class="prompt-pills" aria-label="Listening prompts">
              {#each DIARY_PROMPTS.slice(0, 3) as prompt}
                <button
                  type="button"
                  onclick={() => {
                    draftReview = draftReview ? `${draftReview.trimEnd()} ` : `${prompt}\n`;
                  }}
                  title="Use prompt starter"
                >
                  + {prompt}
                </button>
              {/each}
            </div>
            <textarea
              bind:value={draftReview}
              rows="3"
              placeholder="Where were you? What did it sound like?"
              aria-label="Review text"
            ></textarea>
          </label>

          <details class="log-more" bind:open={moreOpen}>
            <summary>
              <span>{moreOpen ? 'Fewer details' : 'Add more detail'}</span>
              <small>{extraCount ? `${extraCount} added` : 'Mood, standout track, tags, private note'}</small>
            </summary>
            <div class="log-more-body">
          <div class="mood-block">
            <span class="field-label">How did it feel?</span>
            <div class="mood-chips" role="group" aria-label="Listening mood">
              {#each LISTEN_MOODS as mood}
                <button
                  type="button"
                  class:on={draftMood === mood.id}
                  style={`--mood:${mood.tone}`}
                  onclick={() => toggleMood(mood.id)}
                  aria-pressed={draftMood === mood.id}
                >
                  <i aria-hidden="true"></i>{mood.label}
                </button>
              {/each}
            </div>
          </div>

          {#if !isSong}
            <label class="track-field">
              <span class="field-label">Standout track</span>
              <input
                type="text"
                bind:value={draftTrack}
                list={details?.tracks?.length ? 'track-suggestions' : undefined}
                placeholder="The one that stayed with you"
                maxlength="120"
              />
            </label>
          {/if}

          <label class="track-field">
            <span class="field-label">Tags <small>(comma separated)</small></span>
            <input
              type="text"
              bind:value={draftTags}
              placeholder="late night, analog, acoustic"
              maxlength="140"
            />
          </label>

          <label class="private-note-label" for="private-diary-note">
            Private note <span>{archiveScope === 'account' ? 'Private to your account' : 'Only on this device'}</span>
          </label>
          <textarea
            id="private-diary-note"
            class="private-note"
            bind:value={draftNote}
            rows="2"
            maxlength="2000"
            placeholder="A note for your own archive"
            aria-label="Private diary note"
          ></textarea>

            </div>
          </details>

          <div class="log-actions">
            <button
              type="button"
              class="log-button"
              class:saved={justSaved}
              onclick={save}
              disabled={!draftRating}
              title={draftRating ? '' : 'Choose a star rating first'}
            >
              {justSaved ? 'Saved to your diary ✓' : isLogged ? 'Update diary entry' : 'Keep this listen'}
            </button>
            {#if isLogged && onViewDiary}
              <button type="button" class="hos-link" onclick={onViewDiary}>
                View in diary →
              </button>
            {:else if !draftRating}
              <span class="log-hint">Choose a rating to save. Everything else is optional.</span>
            {/if}
          </div>
        </section>
      </div>

      {#if similar.length && !isSong}
        <section class="similar" aria-label="Similar records">
          <div class="similar-head">
            <div>
              <span class="panel-kicker">Same room</span>
              <h3>If this record stays, try these.</h3>
            </div>
            <span class="similar-note">Matched by artist, genre and era</span>
          </div>
          <div class="similar-rail">
            {#each similar as item (item.album.id)}
              <button
                type="button"
                class="similar-card"
                onclick={() => onOpenAlbum?.(item.album)}
                data-cursor="view"
                data-cursor-label="Open"
              >
                <img use:cover={item.album} alt="" loading="lazy" />
                <span class="similar-copy">
                  <span class="similar-reason">{item.reason}</span>
                  <strong>{item.album.title}</strong>
                  <small>{item.album.artist} · {item.album.year}</small>
                </span>
              </button>
            {/each}
          </div>
        </section>
      {/if}

      <div class="modal-links">
        <button type="button" class="hos-link" onclick={() => onOpenArtist(album.artist)}>
          Explore {album.artist} →
        </button>
        <a
          class="hos-link"
          href={`https://open.spotify.com/search/${encodeURIComponent(`${album.artist} ${album.title}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          Spotify ↗
        </a>
        <span class="modal-links-note">Artwork and metadata remain with their owners.</span>
      </div>
    </div>
  </div>
{/if}

<style>
  .log-more { margin-top: 14px; border-top: 1px solid var(--color-border-subtle); border-bottom: 1px solid var(--color-border-subtle); }
  .log-more summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; cursor: pointer; list-style: none; color: var(--color-text-primary); font: 500 13px var(--font-sans); }
  .log-more summary::-webkit-details-marker { display: none; }
  .log-more summary span::before { content: '+'; display: inline-block; width: 18px; color: var(--atmo-highlight); transition: rotate var(--dur-micro) var(--ease-out); }
  .log-more[open] summary span::before { rotate: 45deg; }
  .log-more summary small { color: var(--color-text-muted); font: 10.5px var(--font-mono); letter-spacing: .04em; text-align: right; }
  .log-more summary:focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }
  .log-more-body { display: grid; gap: 14px; padding: 4px 0 18px; animation: log-more-in 320ms var(--ease-out); }
  @keyframes log-more-in { from { opacity: 0; transform: translateY(-6px); } }
  .log-button.saved { animation: log-saved 520ms var(--ease-out); }
  @keyframes log-saved { 40% { transform: scale(1.03); } }
  @media (prefers-reduced-motion: reduce) { .log-more-body, .log-button.saved { animation: none; } }

  .modal-backdrop {
    position: fixed;
    z-index: 120;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(8, 7, 9, 0.82);
    backdrop-filter: blur(16px);
  }

  .album-modal {
    position: relative;
    width: min(1000px, 100%);
    max-height: min(92svh, 980px);
    overflow-y: auto;
    padding: clamp(20px, 3vw, 38px);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 60% 40% at 86% -4%, color-mix(in srgb, var(--atmo-glow) 85%, transparent), transparent 70%),
      linear-gradient(155deg, color-mix(in srgb, var(--color-surface) 96%, transparent), color-mix(in srgb, var(--color-background) 92%, transparent));
    box-shadow: 0 34px 100px rgba(0, 0, 0, 0.65);
    scrollbar-width: thin;
  }

  .modal-glow {
    position: absolute;
    z-index: 0;
    top: -18%;
    right: -8%;
    width: 52%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--atmo-highlight) 18%, transparent), transparent 68%);
    filter: blur(10px);
    pointer-events: none;
    animation: modal-glow-drift 18s var(--ease-in-out) infinite alternate;
  }

  @keyframes modal-glow-drift {
    to { transform: translate3d(-9%, 7%, 0) scale(1.12); }
  }

  .modal-grid-lines {
    position: absolute;
    inset: 0;
    z-index: 0;
    border-radius: inherit;
    background-image:
      linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
    background-size: 82px 82px;
    mask-image: radial-gradient(circle at 20% 10%, #000, transparent 65%);
    opacity: 0.42;
    pointer-events: none;
  }

  .modal-close {
    position: sticky;
    z-index: 8;
    top: 0;
    float: right;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    margin: -6px -6px 0 12px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: rgba(14, 12, 14, 0.72);
    color: var(--color-text-secondary);
    cursor: pointer;
    backdrop-filter: blur(8px);
    transition: color var(--dur-micro), border-color var(--dur-micro), transform var(--dur-micro);
  }

  .modal-close:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
    transform: rotate(90deg);
  }

  .modal-top {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 0.42fr) minmax(0, 0.58fr);
    gap: clamp(22px, 3.4vw, 44px);
    align-items: center;
  }

  .modal-art-wrap {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 280px;
    padding: 16px;
  }

  .modal-disc {
    position: absolute;
    z-index: 0;
    width: 86%;
    aspect-ratio: 1;
    border-radius: 50%;
    background:
      repeating-radial-gradient(circle, #16151a 0 3px, #0a090c 3px 6px);
    transform: translate(13%, 3%) rotate(14deg);
    /* Depth: the disc sits behind the sleeve and drifts the other way, more slowly. */
    translate: calc(var(--px, 0) * -7px) calc(var(--py, 0) * -5px);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    transition: transform 600ms var(--ease-out), translate 900ms var(--ease-out);
  }

  .modal-disc.spinning {
    animation: hos-disc-spin 4.5s linear infinite;
  }

  @keyframes hos-disc-spin {
    from { transform: translate(18%, 3%) rotate(0deg); }
    to { transform: translate(18%, 3%) rotate(360deg); }
  }

  .modal-disc::after {
    content: '';
    position: absolute;
    inset: 42%;
    border-radius: 50%;
    background: radial-gradient(circle, var(--color-background) 0 26%, var(--atmo-dominant) 28% 100%);
    opacity: 0.8;
  }

  .modal-ring {
    position: absolute;
    z-index: 0;
    width: 108%;
    aspect-ratio: 1;
    border: 1px dashed color-mix(in srgb, var(--atmo-highlight) 26%, transparent);
    border-radius: 50%;
    animation: hos-spin-slow 70s linear infinite;
  }

  .modal-art {
    position: relative;
    z-index: 2;
    width: min(100%, 320px);
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-sm);
    box-shadow:
      calc(var(--px, 0) * -10px) calc(30px + var(--py, 0) * -8px) 70px rgba(0, 0, 0, 0.6),
      0 0 90px color-mix(in srgb, var(--atmo-glow) 70%, transparent);
    transform: perspective(900px) rotate(-1.5deg);
    translate: calc(var(--px, 0) * 5px) calc(var(--py, 0) * 4px);
    transition: transform 700ms var(--ease-out), translate 420ms var(--ease-out), box-shadow 700ms var(--ease-out);
    view-transition-name: album-art;
  }

  .modal-art-wrap:hover .modal-art {
    transform: perspective(900px) rotateX(calc(var(--py, 0) * -2.4deg)) rotateY(calc(var(--px, 0) * 2.8deg)) translateY(-4px);
  }

  .modal-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .art-sheen {
    position: absolute;
    inset: 0;
    background: radial-gradient(
      circle at calc(30% + var(--px, 0) * 34%) calc(22% + var(--py, 0) * 30%),
      rgba(255, 255, 255, 0.22),
      transparent 52%
    );
    pointer-events: none;
  }

  .art-note {
    position: absolute;
    z-index: 3;
    right: 6px;
    bottom: 4px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.1em;
  }

  .modal-kicker {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
  }

  .genre-label {
    padding: 3px 8px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .logged-flag {
    padding: 3px 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    text-transform: uppercase;
  }

  .modal-head h2 {
    margin: 14px 0 0;
    font-family: var(--font-display);
    font-size: clamp(2rem, 1.5rem + 2.4vw, 3.5rem);
    font-weight: 400;
    line-height: 0.96;
    letter-spacing: -0.035em;
  }

  .modal-artist {
    display: inline-flex;
    align-items: baseline;
    gap: 7px;
    margin-top: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: 13px;
    cursor: pointer;
    transition: color var(--dur-micro);
  }

  .modal-artist:hover {
    color: var(--atmo-highlight);
  }

  .modal-artist span {
    color: var(--atmo-highlight);
  }

  .modal-artist i {
    font-style: normal;
    font-size: 10px;
    opacity: 0.6;
  }

  .modal-description {
    max-width: 52ch;
    margin: 15px 0 0;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.7;
  }

  .modal-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 20px;
  }

  .save-btn,
  .atmo-btn,
  .ghost-action {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 38px;
    padding: 8px 13px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 11.5px;
    cursor: pointer;
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .save-btn:hover,
  .atmo-btn:hover,
  .ghost-action:hover {
    color: var(--color-text-primary);
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 16%, transparent);
  }

  .save-btn.saved,
  .atmo-btn.active {
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 22%, transparent);
    color: var(--atmo-highlight);
  }

  .modal-meta {
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
    margin-top: 20px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .modal-meta span {
    display: grid;
    gap: 2px;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 0.98rem;
  }

  .modal-meta i {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    font-style: normal;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .modal-grid {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
    gap: clamp(12px, 1.8vw, 20px);
    margin-top: clamp(18px, 2.6vw, 30px);
  }

  .record-panel,
  .log-panel {
    min-width: 0;
    padding: 16px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-background) 38%, transparent);
  }

  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .panel-kicker {
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .panel-head h3 {
    margin: 5px 0 0;
    font-family: var(--font-display);
    font-size: 1.35rem;
    font-weight: 400;
    line-height: 1.05;
  }

  .explore-record-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 0 4px;
    border: 0;
    border-bottom: 1px solid var(--atmo-border);
    background: none;
    color: var(--atmo-highlight);
    font-size: 10px;
    cursor: pointer;
  }

  .explore-record-btn:disabled {
    opacity: 0.65;
    cursor: wait;
  }

  .record-idle {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    min-height: 150px;
    margin-top: 14px;
    padding: 14px;
    border: 1px dashed var(--color-border-subtle);
    border-radius: var(--radius-sm);
  }

  .record-idle p {
    max-width: 34ch;
    margin: 0;
    color: var(--color-text-muted);
    font-size: 10.5px;
    line-height: 1.6;
  }

  .record-idle-mark {
    color: color-mix(in srgb, var(--atmo-highlight) 34%, transparent);
    font-family: var(--font-display);
    font-size: 3.4rem;
    line-height: 1;
  }

  .song-origin {
    display: grid;
    align-content: center;
    justify-items: start;
    min-height: 176px;
    background:
      radial-gradient(ellipse 76% 92% at 92% 4%, color-mix(in srgb, var(--atmo-glow) 72%, transparent), transparent 72%),
      color-mix(in srgb, var(--color-surface) 52%, transparent);
  }

  .song-origin > span { color: var(--atmo-highlight); font: 9px var(--font-mono); letter-spacing: .09em; text-transform: uppercase; }
  .song-origin h4 { margin: 7px 0 8px; color: var(--color-text-primary); font: 400 clamp(20px, 2.2vw, 27px)/1.08 var(--font-display); }
  .song-origin p { max-width: 40ch; }
  .song-origin a { margin-top: 13px; color: var(--atmo-highlight); font-size: 11px; text-decoration: none; }
  .song-origin a:hover { text-decoration: underline; text-underline-offset: 4px; }

  .record-exploration {
    margin-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .explore-status {
    margin: 0;
    padding: 16px 0;
    color: var(--color-text-secondary);
    font-size: 11px;
    line-height: 1.6;
  }

  .explore-loading {
    position: relative;
    padding: 4px 0 16px;
  }

  .loading-line {
    display: block;
    height: 8px;
    margin-top: 10px;
    border-radius: 4px;
    background: linear-gradient(90deg, var(--color-surface), var(--color-surface-raised), var(--color-surface));
    background-size: 200% 100%;
    animation: shimmer 1.3s infinite;
  }

  .loading-line.short {
    width: 62%;
  }

  .explore-loading p {
    margin: 13px 0 0;
    color: var(--color-text-muted);
    font-size: 10.5px;
  }

  .record-exploration-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
    padding: 9px 0;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .record-tracklist {
    max-height: 240px;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
    scrollbar-width: thin;
  }

  .preview-bar {
    display: grid;
    grid-template-columns: 8px minmax(0, auto) minmax(50px, 1fr) auto;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    padding: 7px 10px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--atmo-dominant) 16%, var(--color-surface));
  }

  .preview-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--atmo-highlight);
    animation: hos-pulse 1.4s infinite;
  }

  .preview-title {
    overflow: hidden;
    color: var(--color-text-primary);
    font-size: 10.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .preview-progress {
    height: 2px;
    background: rgba(255, 255, 255, 0.16);
    border-radius: 999px;
    overflow: hidden;
  }

  .preview-progress i {
    display: block;
    height: 100%;
    background: var(--atmo-highlight);
  }

  .preview-stop {
    padding: 2px 7px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    text-transform: uppercase;
    cursor: pointer;
  }

  .record-tracklist li {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto auto;
    gap: 8px;
    align-items: center;
    padding: 7px 4px;
    border-bottom: 1px solid var(--color-border-subtle);
    font-size: 11.5px;
    transition: background var(--dur-micro);
  }

  .record-tracklist li.playing {
    background: color-mix(in srgb, var(--atmo-dominant) 14%, transparent);
  }

  .track-play {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 8px;
    cursor: pointer;
    transition: background var(--dur-micro), border-color var(--dur-micro), color var(--dur-micro);
  }

  .track-play:hover,
  .record-tracklist li.playing .track-play {
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
    color: var(--atmo-on-accent);
  }

  .track-pin {
    padding: 2px 7px;
    border: 1px solid transparent;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    text-transform: uppercase;
    cursor: pointer;
    opacity: 0;
    transition: opacity var(--dur-micro), border-color var(--dur-micro), color var(--dur-micro);
  }

  .record-tracklist li:hover .track-pin,
  .record-tracklist li:focus-within .track-pin,
  .track-pin.pinned {
    opacity: 1;
  }

  .track-pin.pinned {
    border-color: var(--atmo-border);
    color: var(--atmo-highlight);
  }

  .record-copyright {
    margin: 10px 0 0;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    line-height: 1.45;
  }

  .record-tracklist li:hover {
    background: color-mix(in srgb, var(--color-surface) 46%, transparent);
  }

  .track-number,
  .track-duration {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
  }

  .track-title {
    min-width: 0;
    overflow: hidden;
    color: var(--color-text-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .log-date-chip {
    padding: 3px 7px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
  }

  .log-stars {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 12px;
  }

  .log-stars button {
    padding: 0;
    border: 0;
    background: none;
    color: color-mix(in srgb, var(--color-text-primary) 16%, transparent);
    font-size: 27px;
    line-height: 1;
    cursor: pointer;
    transition: color var(--dur-micro), transform var(--dur-micro) var(--ease-spring);
  }

  .log-stars button:hover {
    transform: scale(1.14) translateY(-1px);
  }

  .log-stars button.on {
    color: var(--atmo-highlight);
    text-shadow: 0 0 18px color-mix(in srgb, var(--atmo-highlight) 42%, transparent);
  }

  .rating-word {
    margin-left: 7px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .log-meta-row {
    margin-top: 12px;
  }

  .diary-date {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: var(--color-text-secondary);
    font-size: 10.5px;
  }

  .diary-date input {
    padding: 6px 8px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-xs);
    background: var(--color-background);
    color: var(--color-text-primary);
    color-scheme: dark;
    font: inherit;
    font-size: 10.5px;
  }

  .field-label {
    display: block;
    margin: 14px 0 6px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .mood-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .mood-chips button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    cursor: pointer;
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .mood-chips button i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--mood);
  }

  .mood-chips button:hover {
    color: var(--color-text-primary);
    border-color: color-mix(in srgb, var(--mood) 60%, transparent);
  }

  .mood-chips button.on {
    color: var(--mood);
    border-color: color-mix(in srgb, var(--mood) 70%, transparent);
    background: color-mix(in srgb, var(--mood) 12%, transparent);
  }

  .track-field input,
  .note-field textarea,
  .private-note {
    width: 100%;
    padding: 9px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-xs);
    background: var(--color-background);
    color: var(--color-text-primary);
    font-size: 11.5px;
    outline: 0;
    transition: border-color var(--dur-micro);
  }

  .track-field input:focus,
  .note-field textarea:focus,
  .private-note:focus {
    border-color: var(--atmo-highlight);
  }

  .note-field textarea,
  .private-note {
    resize: vertical;
    line-height: 1.55;
  }

  .private-note-label {
    display: flex;
    align-items: baseline;
    gap: 7px;
    margin: 12px 0 6px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .private-note-label span {
    color: color-mix(in srgb, var(--color-text-muted) 70%, transparent);
    letter-spacing: 0;
    text-transform: none;
  }

  .log-actions {
    display: flex;
    align-items: center;
    gap: 13px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  .log-button {
    padding: 9px 16px;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-pill);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: filter var(--dur-micro), transform var(--dur-micro);
  }

  .log-button:hover:not(:disabled) {
    filter: brightness(1.08);
    transform: translateY(-1px);
  }

  .log-button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .log-hint {
    color: var(--color-text-muted);
    font-size: 9px;
  }

  .similar {
    position: relative;
    z-index: 1;
    margin-top: clamp(18px, 2.6vw, 28px);
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .similar-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
  }

  .similar-head h3 {
    margin: 5px 0 0;
    font-family: var(--font-display);
    font-size: 1.4rem;
    font-weight: 400;
    line-height: 1.05;
  }

  .similar-note {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    text-transform: uppercase;
  }

  .similar-rail {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-top: 12px;
  }

  .similar-card {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 9px;
    padding: 6px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-surface) 45%, transparent);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--dur-micro), background var(--dur-micro);
  }

  .similar-card:hover {
    border-color: var(--atmo-border);
    background: var(--color-surface);
  }

  .similar-card img {
    width: 44px;
    height: 44px;
    border-radius: 3px;
    object-fit: cover;
  }

  .similar-copy {
    display: grid;
    min-width: 0;
    gap: 1px;
  }

  .similar-reason {
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 6.5px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .similar-copy strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 0.94rem;
    font-weight: 400;
    line-height: 1.05;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .similar-copy small {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: 8px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .modal-links {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .modal-links-note {
    margin-left: auto;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.03em;
  }

  @media (max-width: 860px) {
    .modal-top {
      grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
    }

    .modal-grid {
      grid-template-columns: 1fr;
    }

    .similar-rail {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 680px) {
    .modal-backdrop {
      padding: 8px;
    }

    .album-modal {
      max-height: 94svh;
      padding: 18px 16px 22px;
      border-radius: var(--radius-lg);
    }

    .modal-top {
      grid-template-columns: 1fr;
      gap: 18px;
    }

    .modal-art-wrap {
      min-height: 210px;
      padding: 4px;
    }

    .modal-art {
      width: min(210px, 62%);
    }

    .modal-head h2 {
      font-size: clamp(1.9rem, 8vw, 2.7rem);
    }

    .modal-meta {
      gap: 12px;
    }

    .modal-actions {
      gap: 6px;
    }

    .save-btn,
    .atmo-btn,
    .ghost-action {
      padding: 7px 10px;
      font-size: 10.5px;
    }

    .similar-rail {
      grid-template-columns: 1fr;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .modal-ring,
    .modal-disc {
      animation: none;
    }

    .modal-art {
      transform: none;
    }

    .mini-eq i {
      animation: none;
    }
  }

  .modal-view-switch {
    display: inline-flex;
    gap: 4px;
    margin-top: 16px;
    padding: 4px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-background) 60%, transparent);
  }

  .modal-view-switch button {
    padding: 6px 14px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font: 500 11.5px var(--font-sans);
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro);
  }

  .modal-view-switch button.active {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  .explore-editorial {
    position: relative;
    z-index: 1;
    margin-top: 18px;
    padding: 18px 20px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-md);
    background:
      radial-gradient(ellipse 70% 80% at 90% 0%, color-mix(in srgb, var(--atmo-glow) 60%, transparent), transparent 72%),
      color-mix(in srgb, var(--color-surface) 76%, transparent);
  }

  .explore-editorial h3 {
    margin: 6px 0 8px;
    font: 400 clamp(1.5rem, 2.2vw, 2.1rem)/1.05 var(--font-display);
    color: var(--atmo-headline);
  }

  .explore-copy {
    max-width: 62ch;
    margin: 0 0 16px;
    color: var(--color-text-secondary);
    font-size: 13.5px;
    line-height: 1.6;
  }

  .explore-signals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .explore-signal {
    display: grid;
    gap: 4px;
    padding: 11px 13px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-background) 44%, transparent);
  }

  .explore-signal small {
    color: var(--atmo-highlight);
    font: 500 9px/1.2 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .explore-signal strong {
    font: 500 13.5px/1.25 var(--font-sans);
    color: var(--color-text-primary);
  }

  .explore-signal span {
    font-size: 11.5px;
    color: var(--color-text-muted);
    line-height: 1.35;
  }

  .mini-eq {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 11px;
  }

  .mini-eq i {
    display: block;
    width: 2.5px;
    height: 4px;
    border-radius: 2px;
    background: currentColor;
    animation: hos-mini-eq 680ms var(--ease-in-out) infinite alternate;
  }

  .mini-eq i:nth-child(2) { animation-delay: 140ms; }
  .mini-eq i:nth-child(3) { animation-delay: 280ms; }

  @keyframes hos-mini-eq {
    0% { height: 3px; }
    100% { height: 11px; }
  }

  .prompt-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin: 4px 0 6px;
  }

  .prompt-pills button {
    padding: 4px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface) 70%, transparent);
    color: var(--color-text-muted);
    font-size: 10.5px;
    cursor: pointer;
    transition: border-color var(--dur-micro), color var(--dur-micro);
  }

  .prompt-pills button:hover {
    border-color: var(--atmo-border);
    color: var(--atmo-highlight);
  }

  .fav-log-btn {
    padding: 7px 13px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font: 500 11.5px var(--font-sans);
    cursor: pointer;
    transition: border-color var(--dur-micro), background var(--dur-micro), color var(--dur-micro);
  }

  .fav-log-btn.on {
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 26%, transparent);
    color: var(--atmo-highlight);
  }

  .track-field small {
    font: 400 10px var(--font-sans);
    color: var(--color-text-muted);
    margin-left: 6px;
  }

  @media (max-width: 720px) {
    .explore-signals {
      grid-template-columns: 1fr;
    }
  }
</style>
