<script>
  import { onDestroy } from 'svelte';

  let plOpen = $state(false);
  let plTracks = $state([]);
  let plCurrent = $state(-1);
  let plPlaying = $state(false);
  let plTime = $state(0);
  let plDur = $state(0);
  let plVol = $state(0.8);
  let plRate = $state(1);
  let dragOver = $state(false);
  let plError = $state('');
  let audio;

  const rates = [0.85, 1, 1.15, 1.25];

  const fmt = (s) =>
    isFinite(s)
      ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
      : '0:00';

  function enqueueFiles(fileList) {
    const chosen = [...(fileList || [])];
    const files = chosen.filter((f) => f.type.startsWith('audio/'));
    if (!chosen.length) return;
    plError =
      chosen.length === files.length
        ? ''
        : `${chosen.length - files.length} unsupported file(s) skipped. Choose audio files.`;
    const start = plTracks.length;
    plTracks = [
      ...plTracks,
      ...files.map((f) => ({
        name: f.name.replace(/\.[^.]+$/, ''),
        url: URL.createObjectURL(f)
      }))
    ];
    if (plCurrent < 0 && plTracks.length > start) plPlay(start);
  }

  function plAdd(e) {
    enqueueFiles(e.target.files);
    e.target.value = '';
  }

  function setRate(nextRate) {
    plRate = nextRate;
    if (audio) audio.playbackRate = nextRate;
  }

  function plPlay(i) {
    if (!plTracks[i]) return;
    plError = '';
    plCurrent = i;
    audio.src = plTracks[i].url;
    audio.volume = plVol;
    audio.playbackRate = plRate;
    audio.play().catch(() => {
      plPlaying = false;
      plError = 'This audio file could not be played by your browser.';
    });
  }

  function plToggle() {
    if (!plTracks.length) return;
    if (plCurrent < 0) return plPlay(0);
    if (plPlaying) audio.pause();
    else {
      audio.play().catch(() => {
        plPlaying = false;
        plError = 'This audio file could not be played by your browser.';
      });
    }
  }

  function plRemove(i) {
    const removed = plTracks[i];
    if (!removed) return;
    if (i === plCurrent) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      plPlaying = false;
      plTime = 0;
      plDur = 0;
    }
    URL.revokeObjectURL(removed.url);
    plTracks = plTracks.filter((_, index) => index !== i);
    if (i < plCurrent) plCurrent--;
    else if (i === plCurrent) plCurrent = -1;
  }

  const plNext = () =>
    plTracks.length && plPlay((plCurrent + 1) % plTracks.length);

  const plPrev = () =>
    plTime > 3
      ? (audio.currentTime = 0)
      : plTracks.length && plPlay((plCurrent - 1 + plTracks.length) % plTracks.length);

  export function open() {
    plOpen = true;
  }

  export function close() {
    plOpen = false;
  }

  export function isPlaying() {
    return plPlaying;
  }

  onDestroy(() => {
    audio?.pause();
    plTracks.forEach((track) => URL.revokeObjectURL(track.url));
  });
</script>

<audio
  bind:this={audio}
  onplay={() => (plPlaying = true)}
  onpause={() => (plPlaying = false)}
  ontimeupdate={() => (plTime = audio.currentTime)}
  onloadedmetadata={() => (plDur = audio.duration)}
  onended={plNext}
></audio>

<aside
  class="pl-drawer"
  class:open={plOpen}
  class:dragover={dragOver}
  aria-label="Local music player"
  ondragover={(e) => {
    e.preventDefault();
    dragOver = true;
  }}
  ondragleave={() => (dragOver = false)}
  ondrop={(e) => {
    e.preventDefault();
    dragOver = false;
    enqueueFiles(e.dataTransfer?.files);
  }}
>
  <div class="pl-head">
    <div class="pl-title-wrap">
      <div class="pl-eq" class:active={plPlaying} aria-hidden="true">
        <span></span><span></span><span></span><span></span>
      </div>
      <h3 class="pl-title">
        {plCurrent >= 0 ? plTracks[plCurrent].name : 'Nothing playing'}
      </h3>
    </div>
    <button
      type="button"
      class="pl-close"
      onclick={() => (plOpen = false)}
      aria-label="Close player"
    >
      ×
    </button>
  </div>

  <input
    class="pl-seek"
    type="range"
    min="0"
    max={plDur || 0}
    step="0.1"
    value={plTime}
    oninput={(e) => (audio.currentTime = +e.target.value)}
    aria-label="Seek"
  />
  <div class="pl-times">
    <span>{fmt(plTime)}</span>
    <span>{fmt(plDur)}</span>
  </div>

  <div class="pl-controls">
    <button type="button" onclick={plPrev} aria-label="Previous">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <path d="M6 5h2v14H6zM20 5v14L9 12z" />
      </svg>
    </button>
    <button
      type="button"
      class="main"
      onclick={plToggle}
      aria-label={plPlaying ? 'Pause' : 'Play'}
    >
      {#if plPlaying}
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
          <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
        </svg>
      {:else}
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
      {/if}
    </button>
    <button type="button" onclick={plNext} aria-label="Next">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <path d="M16 5h2v14h-2zM4 5l11 7L4 19z" />
      </svg>
    </button>
  </div>

  <label class="pl-vol">
    Volume
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      bind:value={plVol}
      oninput={() => audio && (audio.volume = plVol)}
    />
  </label>

  <div class="pl-rates" role="group" aria-label="Playback speed">
    <span>Speed</span>
    <div>
      {#each rates as r}
        <button type="button" class:on={plRate === r} onclick={() => setRate(r)}>
          {r}×
        </button>
      {/each}
    </div>
  </div>

  <label class="pl-add">
    + Add or drop audio files
    <input type="file" accept="audio/*" multiple onchange={plAdd} hidden />
  </label>

  {#if plError}
    <p class="pl-error" role="status">{plError}</p>
  {/if}

  <ul class="pl-list">
    {#each plTracks as t, i}
      <li>
        <button
          type="button"
          class:active={i === plCurrent}
          onclick={() => plPlay(i)}
        >
          {t.name}
        </button>
        <button
          type="button"
          class="pl-remove"
          onclick={() => plRemove(i)}
          aria-label={`Remove ${t.name}`}
        >
          ×
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style>
  .pl-drawer {
    position: fixed;
    z-index: 150;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(340px, 92vw);
    padding: 24px;
    overflow-y: auto;
    background: var(--color-surface);
    border-left: 1px solid var(--color-border);
    transform: translateX(100%);
    transition: transform 0.55s var(--ease-out);
  }

  .pl-drawer.open {
    transform: none;
  }

  .pl-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 18px;
  }

  .pl-close {
    flex: none;
    width: 34px;
    height: 34px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 20px;
    cursor: pointer;
  }

  .pl-title {
    margin: 0;
    font: 400 24px / 1.1 var(--font-display);
    min-height: 52px;
  }

  .pl-seek,
  .pl-vol input {
    width: 100%;
    accent-color: var(--atmo-highlight);
  }

  .pl-times {
    display: flex;
    justify-content: space-between;
    color: var(--color-text-muted);
    font: 12px var(--font-mono);
    margin-top: 4px;
  }

  .pl-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 16px;
    margin: 18px 0;
  }

  .pl-controls button {
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
  }

  .pl-controls .main {
    width: 54px;
    height: 54px;
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
    color: var(--atmo-on-accent);
  }

  .pl-vol {
    display: block;
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .pl-add {
    display: block;
    margin: 20px 0 14px;
    padding: 12px;
    border: 1px dashed var(--atmo-border);
    border-radius: var(--radius-sm);
    color: var(--atmo-highlight);
    font-size: 13.5px;
    text-align: center;
    cursor: pointer;
  }

  .pl-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pl-list li {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .pl-list li button {
    min-width: 0;
    padding: 10px 6px;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: 13.5px;
    text-align: left;
    cursor: pointer;
  }

  .pl-list li button:first-child {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pl-list li button.active {
    color: var(--atmo-highlight);
  }

  .pl-list li button.pl-remove {
    flex: none;
    padding: 4px 8px;
    color: var(--color-text-muted);
    font-size: 17px;
  }

  .pl-error {
    margin: 10px 0;
    color: var(--atmo-highlight);
    font-size: 12px;
  }

  .pl-drawer.dragover {
    border-left-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 12%, var(--color-surface));
  }

  .pl-title-wrap {
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  .pl-eq {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 14px;
  }

  .pl-eq span {
    width: 3px;
    height: 4px;
    border-radius: 2px;
    background: var(--color-border-strong);
    transition: height 180ms ease, background 180ms ease;
  }

  .pl-eq.active span {
    background: var(--atmo-highlight);
    animation: hos-eq 920ms var(--ease-in-out) infinite alternate;
  }

  .pl-eq.active span:nth-child(2) { animation-delay: 140ms; }
  .pl-eq.active span:nth-child(3) { animation-delay: 280ms; }
  .pl-eq.active span:nth-child(4) { animation-delay: 90ms; }

  @keyframes hos-eq {
    0% { height: 4px; }
    100% { height: 14px; }
  }

  .pl-rates {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 12px;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .pl-rates div {
    display: flex;
    gap: 5px;
  }

  .pl-rates button {
    padding: 4px 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-muted);
    font: 500 10.5px var(--font-mono);
    cursor: pointer;
  }

  .pl-rates button.on {
    border-color: var(--atmo-highlight);
    color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 22%, transparent);
  }
</style>
