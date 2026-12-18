<script>
  import { untrack } from 'svelte';
  import DiscoverCatalogue from './DiscoverCatalogue.svelte';
  import { fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import {
    CATALOG_ALBUMS,
    GENRES
  } from '../data/albums.js';
  import { REGIONS } from '../lib/api.js';
  import ReleaseRadar from './ReleaseRadar.svelte';
  import { searchAppleMusic } from '../lib/musicSearch.js';
  import { matchesDiaryEntry } from '../lib/diary.js';
  import { ERA_FILTERS, matchesEra } from '../lib/backup.js';
  import { groupActivityByDay } from '../lib/taste.js';
  import { DIARY_PROMPTS, LISTEN_MOODS, moodById } from '../data/editorial.js';
  import { cover, reveal, tilt, magnetic } from '../lib/actions.js';
  import Wordmark from './Wordmark.svelte';
  import ListeningDNA from './ListeningDNA.svelte';
  import TasteDNAExperience from './TasteDNAExperience.svelte';
  import ListeningHeatmap from './ListeningHeatmap.svelte';
  import RecommendationRail from './RecommendationRail.svelte';
  import ArtistFlashcards from './ArtistFlashcards.svelte';

  let {
    tab = 'discover',
    showingSaved = false,
    saved = {},
    logs = {},
    activity = [],
    picks = {},
    fav = null,
    activeAtmosphere,
    artistCards = [],
    recommendations = [],
    activeRoom = 'all',
    adjacentLive = [],
    adjacentLoading = false,
    adjacentError = '',
    tasteStats = null,
    tasteProfile = null,
    trKind = 'songs',
    trItems = [],
    trLoading = false,
    trError = '',
    trQuery = $bindable(''),
    trMode = 'chart',
    trRegion = 'in',
    trUpdatedAt = '',
    archiveScope = 'device',
    onGoHome,
    onGoTab,
    onOpenAlbum,
    onOpenArtist,
    onOpenSearch,
    onSetAtmosphere = null,
    onPivotRoom = null,
    onLoadAdjacent = null,
    onToggleSaved,
    onReorderSaved,
    onUpdateSavedNote,
    onRemoveLog,
    onQuickRate = null,
    onRemoveAct,
    onShareDiary,
    onExportBackup = null,
    onImportBackup = null,
    onLoadChart,
    onExploreChart,
    onPickKind,
    onRegionChange,
    onSceneAtmosphere = null,
    pageKey = '',
    socialPages = null
  } = $props();

  let search = $state('');
  let discoverSection = $state('albums');
  let songsQuery = $state('');
  let songsResults = $state([]);
  let songsLoading = $state(false);
  let songsError = $state('');
  let songsController;
  let playingSongId = $state(null);
  let songAudioEl = $state();
  let activeGenre = $state('All');
  let activeEra = $state('all');
  let viewMode = $state('gallery');
  let sortBy = $state('featured');
  let importInputEl = $state();
  let diarySort = $state('newest');
  let diaryMonth = $state('all');
  let diaryType = $state('all');
  let diarySearch = $state('');
  let diaryView = $state('timeline');
  let feedFilter = $state('all');
  let feedMood = $state('all');

  function formatTrackDuration(ms) {
    if (!Number.isFinite(ms)) return '';
    const sec = Math.floor(ms / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function stopDiscoverSong() {
    if (songAudioEl) {
      songAudioEl.pause();
      songAudioEl.removeAttribute('src');
    }
    playingSongId = null;
  }

  function toggleDiscoverSong(track) {
    if (!track?.previewUrl || !songAudioEl) return;
    if (playingSongId === track.trackId) {
      stopDiscoverSong();
      return;
    }
    songAudioEl.src = track.previewUrl;
    songAudioEl.volume = 0.75;
    playingSongId = track.trackId;
    songAudioEl.play().catch(stopDiscoverSong);
  }

  async function loadDiscoverSongs(term = songsQuery.trim() || activeAtmosphere?.artist || 'The Weeknd') {
    songsController?.abort();
    const controller = new AbortController();
    songsController = controller;
    songsLoading = true;
    songsError = '';
    try {
      const res = await searchAppleMusic(term, { signal: controller.signal, country: trRegion });
      if (controller.signal.aborted || songsController !== controller) return;
      songsResults = (res.songs || []).slice(0, 30);
      if (!songsResults.length) songsError = `No songs found for “${term}”.`;
    } catch (err) {
      if (songsController !== controller) return;
      songsError = err?.name === 'AbortError' ? 'Song search timed out.' : 'Could not load songs right now.';
    } finally {
      if (songsController === controller) {
        songsController = null;
        songsLoading = false;
      }
    }
  }

  function switchDiscoverSection(next) {
    discoverSection = next;
    if (next === 'songs' && !songsResults.length && !songsLoading) {
      loadDiscoverSongs();
    }
  }

  function openSongFromDiscover(track) {
    if (!track?.trackId) return;
    onOpenAlbum({
      id: `song-${track.trackId}`,
      mediaType: 'song',
      title: track.title,
      artist: track.artist,
      year: track.year || '',
      genre: track.genre || 'Song',
      cover: track.cover,
      appleUrl: track.appleUrl || '',
      appleTrackId: track.trackId,
      albumTitle: track.album || 'Single',
      albumId: track.albumId || null,
      durationMs: track.durationMs || null,
      source: track.source || 'Apple Music'
    });
  }

  function openParentAlbum(track) {
    if (!track?.albumId) return;
    onOpenAlbum({
      id: `apple-album-${track.albumId}`,
      title: track.album || 'Album',
      artist: track.artist,
      artistId: track.artistId || null,
      year: track.year || '',
      genre: track.genre || 'Music',
      cover: track.cover,
      appleCollectionId: track.albumId,
      appleUrl: track.appleUrl || '',
      source: 'Apple Music'
    });
  }

  let loggedSongsList = $derived(
    Object.values(logs).filter((e) => e?.album && (e.mediaType === 'song' || e.album.mediaType === 'song'))
  );

  let savedCount = $derived(Object.keys(saved).length);
  // The saved shelf can hold any catalogue album, so its genre filters come from what is on it.
  let genreOptions = $derived(
    showingSaved
      ? ['All', ...[...new Set(Object.values(saved).map((album) => album.genre).filter(Boolean))].sort()]
      : GENRES
  );
  const isSaved = (id) => id in saved;

  // Filters chosen on one shelf should not leak into the other.
  $effect(() => {
    const onSaved = showingSaved;
    untrack(() => {
      activeGenre = 'All';
      if (!onSaved && (sortBy === 'recent' || sortBy === 'artist')) sortBy = 'featured';
    });
  });

  let baseList = $derived(showingSaved ? Object.values(saved) : CATALOG_ALBUMS);
  let spotlight = $derived(showingSaved ? baseList[0] || null : activeAtmosphere || CATALOG_ALBUMS[0]);
  let filteredAlbums = $derived.by(() => {
    const q = search.toLowerCase();
    let list = baseList.filter(
      (a) =>
        `${a.title} ${a.artist} ${a.genre}`.toLowerCase().includes(q) &&
        (activeGenre === 'All' || a.genre === activeGenre) &&
        matchesEra(a.year, activeEra)
    );
    if (sortBy === 'newest')
      list = [...list].sort((a, b) => Number(b.year) - Number(a.year));
    else if (sortBy === 'oldest')
      list = [...list].sort((a, b) => Number(a.year) - Number(b.year));
    else if (sortBy === 'az')
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === 'recent')
      list = [...list].sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
    else if (sortBy === 'artist')
      list = [...list].sort((a, b) => a.artist.localeCompare(b.artist) || Number(a.year) - Number(b.year));
    return list;
  });

  function handleBackupFile(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      onImportBackup?.(text);
    });
    event.currentTarget.value = '';
  }

  const genreCount = (g) =>
    g === 'All'
      ? baseList.length
      : baseList.filter((a) => a.genre === g).length;

  function surprise() {
    onOpenAlbum(
      CATALOG_ALBUMS[Math.floor(Math.random() * CATALOG_ALBUMS.length)]
    );
  }

  let diary = $derived.by(() => {
    const l = Object.values(logs).filter((entry) => {
      const isSongEntry = entry.mediaType === 'song' || entry.album?.mediaType === 'song';
      const matchesType =
        diaryType === 'all' ||
        (diaryType === 'albums' && !isSongEntry) ||
        (diaryType === 'songs' && isSongEntry) ||
        (diaryType === 'favorites' && Boolean(entry.favorite));
      return (
        matchesType &&
        matchesDiaryEntry(entry, diarySearch) &&
        (diaryMonth === 'all' || String(entry.date).slice(0, 7) === diaryMonth)
      );
    });
    if (diarySort === 'top')
      return l.sort(
        (a, b) => b.rating - a.rating || b.date.localeCompare(a.date)
      );
    if (diarySort === 'low')
      return l.sort(
        (a, b) => a.rating - b.rating || b.date.localeCompare(a.date)
      );
    return l.sort((a, b) => b.date.localeCompare(a.date));
  });

  let diaryMonths = $derived([...new Set(Object.values(logs)
    .map((entry) => String(entry.date).slice(0, 7))
    .filter((month) => /^\d{4}-\d{2}$/.test(month)))].sort((a, b) => b.localeCompare(a)));

  function formatDiaryMonth(value) {
    const [year, month] = String(value).split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  let pickCount = $derived(
    Object.values(picks).reduce((s, l) => s + l.length, 0)
  );

  let feedAll = $derived.by(() => {
    const mine = activity.map((a) => ({ ...a, who: 'You', mine: true }));
    return mine.sort((a, b) => b.ts - a.ts);
  });

  let feed = $derived(
    feedAll.filter(
      (e) =>
        (feedFilter === 'all' || e.type === feedFilter) &&
        (feedMood === 'all' || e.mood === feedMood)
    )
  );
  let feedGroups = $derived(groupActivityByDay(feed, 10));
  const FEED_TYPE_LABEL = { log: 'Log', pick: 'Pick', special: 'Signature' };
  let feedCounts = $derived.by(() => {
    const counts = { all: activity.length, log: 0, pick: 0, special: 0 };
    for (const item of activity) if (item.type in counts) counts[item.type] += 1;
    return counts;
  });

  // Seven calendar days ending today, counted from this browser's own activity.
  let weekDays = $derived.by(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const from = new Date(start);
      from.setDate(start.getDate() - i);
      const to = new Date(from);
      to.setDate(from.getDate() + 1);
      const count = activity.filter(
        (item) => Number(item.ts) >= from.getTime() && Number(item.ts) < to.getTime()
      ).length;
      days.push({
        key: from.getTime(),
        label: from.toLocaleDateString(undefined, { weekday: 'short' }),
        count,
        today: i === 0
      });
    }
    const max = Math.max(1, ...days.map((day) => day.count));
    return days.map((day) => ({ ...day, level: day.count / max }));
  });
  let weekTotal = $derived(weekDays.reduce((sum, day) => sum + day.count, 0));

  let recentLogged = $derived(
    Object.values(logs)
      .filter((entry) => entry?.album)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 5)
  );

  const shortDate = (value) =>
    new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  const prefersReducedMotion = () =>
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function toCollection() {
    document
      .getElementById('collection')
      ?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
  let chartLead = $derived(trMode === 'chart' && trItems.length ? trItems[0] : null);
  let chartTopTen = $derived(trMode === 'chart' ? trItems.slice(0, 10) : []);
  let chartGenres = $derived.by(() => {
    if (trMode !== 'chart' || !trItems.length) return [];
    const tally = new Map();
    for (const item of trItems) {
      const label = item.genre || 'Other';
      tally.set(label, (tally.get(label) || 0) + 1);
    }
    return [...tally]
      .map(([label, count]) => ({ label, count, percent: Math.round((count / trItems.length) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  });

  let calendarMonthKey = $derived.by(() => {
    if (diaryMonth !== 'all' && /^\d{4}-\d{2}$/.test(diaryMonth)) return diaryMonth;
    if (diaryMonths.length) return diaryMonths[0];
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  let calendarGrid = $derived.by(() => {
    const [year, month] = calendarMonthKey.split('-').map(Number);
    const first = new Date(year, month - 1, 1);
    const totalDays = new Date(year, month, 0).getDate();
    const startOffset = first.getDay();
    const byDay = new Map();
    for (const entry of Object.values(logs)) {
      const date = new Date(entry.date);
      if (Number.isNaN(date.valueOf())) continue;
      if (date.getFullYear() !== year || date.getMonth() + 1 !== month) continue;
      const d = date.getDate();
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(entry);
    }
    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push({ empty: true, key: `pad-${i}` });
    for (let day = 1; day <= totalDays; day++) {
      cells.push({ empty: false, day, key: `${calendarMonthKey}-${day}`, entries: byDay.get(day) || [] });
    }
    return { label: formatDiaryMonth(calendarMonthKey), cells };
  });

  let calendarSummary = $derived.by(() => {
    const entries = calendarGrid.cells.flatMap((cell) => cell.entries || []);
    const days = calendarGrid.cells.filter((cell) => cell.entries?.length).length;
    const avg = entries.length
      ? (entries.reduce((sum, entry) => sum + Number(entry.rating || 0), 0) / entries.length).toFixed(1)
      : null;
    return { listens: entries.length, days, avg };
  });
  let calendarIndex = $derived(diaryMonths.indexOf(calendarMonthKey));
  let todayCellKey = $derived.by(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getDate()}`;
  });

  // diaryMonths is newest-first, so +1 steps back in time.
  function stepCalendar(delta) {
    const next = diaryMonths[calendarIndex + delta];
    if (next) diaryMonth = next;
  }

  let starterRecords = $derived(CATALOG_ALBUMS.slice(0, 4));

  // ---- Personal highlights (diary) and trail (activity): this browser's own data only.
  let fiveStars = $derived(
    Object.values(logs)
      .filter((entry) => entry?.album && Number(entry.rating) >= 5)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 6)
  );

  function tallyArtists(albums) {
    const map = new Map();
    for (const album of albums) {
      if (!album?.artist) continue;
      const row = map.get(album.artist) || { name: album.artist, count: 0, albums: [] };
      row.count += 1;
      row.albums.push(album);
      map.set(album.artist, row);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  let mostSaved = $derived(tallyArtists(Object.values(saved))[0] || null);
  let mostLogged = $derived(
    tallyArtists(Object.values(logs).map((entry) => entry?.album)).slice(0, 4)
  );
  let hasHighlights = $derived(fiveStars.length > 0 || !!mostSaved || mostLogged.length > 0);

  let trailArtists = $derived.by(() => {
    const map = new Map();
    for (const item of activity) {
      const name = item?.album?.artist || item?.artist;
      if (!name) continue;
      const row = map.get(name) || { name, count: 0, last: 0, album: null, image: '' };
      row.count += 1;
      if (Number(item.ts) > row.last) row.last = Number(item.ts);
      if (!row.album && item.album?.title) row.album = item.album;
      if (!row.image && item.cover) row.image = item.cover;
      map.set(name, row);
    }
    return [...map.values()].sort((a, b) => b.last - a.last).slice(0, 8);
  });

  let milestones = $derived.by(() => {
    const entries = Object.values(logs)
      .filter((entry) => entry?.album)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const out = [];
    if (entries.length) {
      out.push({ label: 'First listen logged', value: entries[0].album.title, meta: shortDate(entries[0].date), album: entries[0].album });
    }
    for (const mark of [50, 25, 10, 5]) {
      if (entries.length >= mark) {
        const entry = entries[mark - 1];
        out.push({ label: `Record no. ${mark}`, value: entry.album.title, meta: shortDate(entry.date), album: entry.album });
        break;
      }
    }
    const latestFive = [...entries].reverse().find((entry) => Number(entry.rating) >= 5);
    if (latestFive) {
      out.push({ label: 'Latest five-star', value: latestFive.album.title, meta: shortDate(latestFive.date), album: latestFive.album });
    }
    const byDay = new Map();
    for (const item of activity) {
      const day = new Date(Number(item.ts));
      if (Number.isNaN(day.valueOf())) continue;
      day.setHours(0, 0, 0, 0);
      byDay.set(day.getTime(), (byDay.get(day.getTime()) || 0) + 1);
    }
    const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];
    if (busiest && busiest[1] > 1) {
      out.push({ label: 'Busiest day', value: `${busiest[1]} moments`, meta: shortDate(busiest[0]), album: null });
    }
    if (Number(tasteStats?.longestStreak) > 1) {
      out.push({ label: 'Longest streak', value: `${tasteStats.longestStreak} days`, meta: 'in a row', album: null });
    }
    return out;
  });

  function ago(ts) {
    const m = Math.max(1, Math.round((Date.now() - ts) / 60000));
    if (m < 60) return `${m}m`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
  }
</script>

<audio bind:this={songAudioEl} onended={stopDiscoverSong}></audio>

<main class="app-shell">
  {#key tab + (showingSaved ? 'w' : '') + pageKey}
    <div class="page page-enter">
      {#if tab === 'discover'}

        {#if !showingSaved && discoverSection === 'songs'}
          <section class="songs-discover-section" aria-label="Discover Songs">
            <div class="songs-hero">
              <div>
                <span class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span> Discover · Songs</span>
                <h1>Songs worth <em>keeping.</em></h1>
                <p>Explore individual tracks via Apple Music, preview 30-second clips, jump to the parent album, or log a song directly to your archive.</p>
              </div>
              <form
                class="songs-search-form"
                onsubmit={(e) => {
                  e.preventDefault();
                  loadDiscoverSongs(songsQuery.trim() || activeAtmosphere?.artist || 'The Weeknd');
                }}
              >
                <input
                  bind:value={songsQuery}
                  type="search"
                  placeholder="Search songs or artists (e.g. Snooze, Happier, Bill)…"
                  aria-label="Search songs in catalog"
                />
                <button type="submit" disabled={songsLoading}>
                  {songsLoading ? 'Searching…' : 'Search songs'}
                </button>
              </form>
            </div>

            {#if loggedSongsList.length}
              <div class="logged-songs-strip">
                <span class="hos-eyebrow">Your logged songs ({loggedSongsList.length})</span>
                <div class="logged-songs-row">
                  {#each loggedSongsList.slice(0, 6) as entry (entry.album.id)}
                    <button type="button" onclick={() => onOpenAlbum(entry.album)}>
                      <img use:cover={entry.album} alt="" loading="lazy" />
                      <span>
                        <b>{entry.album.title}</b>
                        <small>{entry.album.artist} · {entry.rating}★</small>
                      </span>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}

            {#if songsLoading}
              <div class="songs-loading" role="status">Loading songs from Apple Music…</div>
            {:else if songsError}
              <div class="songs-error" role="status">
                <p>{songsError}</p>
                <button type="button" class="ghost-btn" onclick={() => loadDiscoverSongs()}>Retry</button>
              </div>
            {:else if songsResults.length}
              <div class="songs-discover-list" role="list" aria-label="Discovered songs">
                {#each songsResults as track, i (track.id)}
                  <div class="songs-discover-row" role="listitem">
                    <span class="song-idx">{String(i + 1).padStart(2, '0')}</span>
                    {#if track.previewUrl}
                      <button
                        type="button"
                        class="song-preview-btn"
                        class:playing={playingSongId === track.trackId}
                        onclick={() => toggleDiscoverSong(track)}
                        aria-label={playingSongId === track.trackId ? `Pause ${track.title}` : `Play preview of ${track.title}`}
                      >
                        {playingSongId === track.trackId ? '❚❚' : '▶'}
                      </button>
                    {:else}
                      <span class="song-no-preview" aria-hidden="true">♪</span>
                    {/if}
                    <img class="song-art" src={track.cover} alt="" loading="lazy" />
                    <div class="song-info">
                      <strong>{track.title}</strong>
                      <small>
                        <button type="button" class="song-inline-link" onclick={() => onOpenArtist(track.artist)}>
                          {track.artist}
                        </button>
                        {#if track.album && track.album !== 'Single'}
                          <span> · </span>
                          {#if track.albumId}
                            <button type="button" class="song-inline-link" onclick={() => openParentAlbum(track)}>
                              {track.album}
                            </button>
                          {:else}
                            <span>{track.album}</span>
                          {/if}
                        {/if}
                      </small>
                    </div>
                    <span class="song-dur">{formatTrackDuration(track.durationMs) || '—'}</span>
                    <button
                      type="button"
                      class="song-log-action"
                      onclick={() => openSongFromDiscover(track)}
                    >
                      {logs[`song-${track.trackId}`] ? `Logged ${logs[`song-${track.trackId}`].rating}★` : 'Log song'}
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
          </section>
        {:else}
        {#snippet discoverHero()}
        <section class="hero">
          <div class="hero-copy">
            <span class="eyebrow">
              <span class="eyebrow-dot" aria-hidden="true"></span>
              {showingSaved ? 'Saved records' : 'House of Sounds catalog'}
            </span>
            <h1>
              {#if showingSaved}
                Worth <em>keeping.</em>
              {:else}
                Find a record.<br />Stay for the <em>feeling.</em>
              {/if}
            </h1>
            <div class="hero-actions">
              <button
                type="button"
                class="primary-btn"
                onclick={toCollection}
                use:magnetic={{ strength: 0.1, max: 4 }}
              >
                <span>Explore the records</span>
                <span aria-hidden="true">↓</span>
              </button>
              <button type="button" class="ghost-btn" onclick={surprise}>
                Surprise me
              </button>
              <button type="button" class="ghost-btn quiet" onclick={() => onGoTab('diary')}>
                Open diary
              </button>
            </div>
            <div class="hero-stats">
              <div class="hero-stat">
                <b>{filteredAlbums.length}</b>
                <span>{showingSaved ? 'saved records' : 'records in view'}</span>
              </div>
              <div class="hero-stat">
                <b>{Object.keys(logs).length}</b>
                <span>logged listens</span>
              </div>
              <div class="hero-stat">
                <b>{savedCount}</b>
                <span>on your shelf</span>
              </div>
            </div>
          </div>

          {#if spotlight}
            <button
              type="button"
              class="hero-feature"
              use:tilt
              onclick={() => onOpenAlbum(spotlight)}
              aria-label={`View ${spotlight.title} by ${spotlight.artist}`}
              data-cursor="view"
              data-cursor-label="Open"
            >
              <span class="aura" aria-hidden="true"></span>
              <span class="orbit orbit-a" aria-hidden="true"></span>
              <span class="orbit orbit-b" aria-hidden="true"></span>
              <span class="disc-wrap" aria-hidden="true">
                <span class="disc spin"></span>
                <span class="disc-sheen"></span>
              </span>
              <span class="feature-cover">
                <img
                  use:cover={spotlight}
                  alt={`${spotlight.title} by ${spotlight.artist}`}
                />
                <span class="feature-sheen" aria-hidden="true"></span>
              </span>
              <span class="feature-caption">
                <span class="feature-kicker">
                  <i aria-hidden="true"></i>
                  {showingSaved ? 'From your shelf' : 'Atmosphere'}
                </span>
                <strong>{spotlight.title}</strong>
                <span>{spotlight.artist}{spotlight.year ? ` · ${spotlight.year}` : ''}</span>
              </span>
              <span class="feature-open">Open record <i aria-hidden="true">↗</i></span>
            </button>
          {:else}
            <div class="wishlist-hero-empty">
              <span class="empty-note">Saved records</span>
              <h3>Nothing saved yet.</h3>
              <p>Use the heart on any sleeve in the catalog. Saved records appear here, in your own order.</p>
              <div class="wishlist-empty-actions">
                <button type="button" class="primary-btn" onclick={() => onGoTab('discover')}>
                  Browse the catalog <span aria-hidden="true">→</span>
                </button>
                <button type="button" class="hos-link" onclick={surprise}>Surprise me</button>
              </div>
            </div>
          {/if}
        </section>

        <nav class="genre-index" aria-label="Browse the records by genre">
          <span class="genre-index-label">Browse by genre</span>
          {#each genreOptions.filter((genre) => genre !== 'All' && genreCount(genre) > 0).slice(0, 6) as genre (genre)}
            <button
              type="button"
              class:on={activeGenre === genre}
              aria-pressed={activeGenre === genre}
              onclick={() => {
                activeGenre = genre;
                toCollection();
              }}
            >
              <em>{genre}</em>
              <span>{genreCount(genre)} {genreCount(genre) === 1 ? 'record' : 'records'}</span>
            </button>
          {/each}
        </nav>
        {/snippet}
        {#if showingSaved}
          {@render discoverHero()}
        {:else}
          <DiscoverCatalogue
            {logs}
            {saved}
            region={trRegion}
            regionLabel={REGIONS.find((region) => region.id === trRegion)?.label || ''}
            {onOpenAlbum}
            {onOpenArtist}
            {onToggleSaved}
          >
            {@render discoverHero()}
          </DiscoverCatalogue>
        {/if}

        {#if recommendations.length && !showingSaved}
          <section class="platform-rail hos-reveal" use:reveal aria-label="Recommendations for you">
            <RecommendationRail
              items={recommendations}
              profile={tasteProfile}
              {activeRoom}
              {adjacentLive}
              {adjacentLoading}
              {adjacentError}
              {onPivotRoom}
              {onLoadAdjacent}
              title="More to discover"
              eyebrow="For you"
              note=""
              {onOpenAlbum}
              {onOpenArtist}
              onOpenAll={() => {
                document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </section>
        {/if}

        {#if artistCards.length && !showingSaved}
          <section class="platform-rail artist-strip hos-reveal" use:reveal aria-label="Artist flashcards">
            <div class="rail-head">
              <div>
                <span class="hos-eyebrow">Artist flashcards</span>
                <h2>Artists in the house.</h2>
              </div>
            </div>
            <ArtistFlashcards
              artists={artistCards.slice(0, 8)}
              {fav}
              {onOpenArtist}
              variant="compact"
              label="Artists in the house"
            />
          </section>
        {/if}

        <section class="collection" id="collection">
          <div class="section-heading">
            <div class="heading-copy">
              <span class="hos-eyebrow">{showingSaved ? 'Your shelf' : 'The collection'}</span>
              <h2>{showingSaved ? 'Worth keeping.' : 'The collection.'}</h2>
            </div>
            <div class="heading-meta">
              <span class="result-count">
                {filteredAlbums.length} {filteredAlbums.length === 1 ? 'album' : 'albums'}
                {#if !showingSaved}· curated by House of Sounds{/if}
              </span>
              {#if !showingSaved}
                <button type="button" class="search-catalog-btn" onclick={onOpenSearch}>
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
                  Search all music
                </button>
                <button type="button" class="hos-pill" onclick={surprise}>
                  Surprise me <span aria-hidden="true">↗</span>
                </button>
              {/if}
            </div>
          </div>

          <div class="filter-bar">
            <label class="search-field">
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
                bind:value={search}
                placeholder="Album or artist"
                aria-label="Filter albums"
              />
              {#if search}
                <button
                  type="button"
                  class="clear-button"
                  onclick={() => (search = '')}
                  aria-label="Clear search"
                >
                  ×
                </button>
              {/if}
            </label>

            <div class="genre-list">
              {#each genreOptions as genre}
                <button
                  type="button"
                  class:chosen={activeGenre === genre}
                  aria-pressed={activeGenre === genre}
                  class="genre-button"
                  onclick={() => (activeGenre = genre)}
                >
                  {genre} <span class="gc">{genreCount(genre)}</span>
                </button>
              {/each}
            </div>

            <label class="sort">
              Sort
              <select bind:value={sortBy} aria-label="Sort albums">
                <option value="featured">{showingSaved ? 'Your order' : 'Featured'}</option>
                {#if showingSaved}
                  <option value="recent">Recently saved</option>
                  <option value="artist">Artist</option>
                {/if}
                <option value="newest">Newest release</option>
                <option value="oldest">Oldest release</option>
                <option value="az">Title A to Z</option>
              </select>
            </label>
          </div>

          <div class="era-view-bar">
            <div class="era-chips" role="group" aria-label="Filter by decade or era">
              {#each ERA_FILTERS as era (era.id)}
                <button
                  type="button"
                  class:on={activeEra === era.id}
                  aria-pressed={activeEra === era.id}
                  onclick={() => (activeEra = era.id)}
                >
                  {era.label}
                </button>
              {/each}
            </div>
            <div class="view-mode-switch" role="tablist" aria-label="Collection view layout">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'gallery'}
                class:on={viewMode === 'gallery'}
                onclick={() => (viewMode = 'gallery')}
              >
                Gallery
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'ledger'}
                class:on={viewMode === 'ledger'}
                onclick={() => (viewMode = 'ledger')}
              >
                Ledger
              </button>
            </div>
          </div>

          {#if filteredAlbums.length}
            {#if viewMode === 'ledger' && !showingSaved}
              <div class="catalog-ledger" role="table" aria-label="Catalog ledger">
                <div class="ledger-head" role="row">
                  <span>#</span>
                  <span>Record</span>
                  <span>Genre</span>
                  <span>Year</span>
                  <span>Rating</span>
                  <span>Keep</span>
                </div>
                {#each filteredAlbums as album, i (album.id)}
                  <div class="ledger-row" role="row">
                    <span class="ledger-num">{String(i + 1).padStart(2, '0')}</span>
                    <button type="button" class="ledger-main" onclick={() => onOpenAlbum(album)}>
                      <img use:cover={album} alt="" loading="lazy" />
                      <span>
                        <strong>{album.title}</strong>
                        <small>{album.artist}</small>
                      </span>
                    </button>
                    <span class="ledger-genre">{album.genre}</span>
                    <span class="ledger-year">{album.year}</span>
                    <div class="ledger-stars" role="group" aria-label={`Quick rate ${album.title}`}>
                      {#if onQuickRate}
                        {#each [1, 2, 3, 4, 5] as star}
                          <button
                            type="button"
                            class:on={(logs[album.id]?.rating || 0) >= star}
                            onclick={() => onQuickRate(album, star)}
                            aria-label={`Rate ${album.title} ${star} stars`}
                          >
                            ★
                          </button>
                        {/each}
                      {/if}
                    </div>
                    <button
                      type="button"
                      class="ledger-save"
                      class:saved={isSaved(album.id)}
                      onclick={() => onToggleSaved(album)}
                      aria-label={isSaved(album.id) ? `Remove ${album.title} from saved` : `Save ${album.title}`}
                    >
                      {isSaved(album.id) ? '♥' : '♡'}
                    </button>
                  </div>
                {/each}
              </div>
            {:else}
            <div class="album-grid">
              {#each filteredAlbums as album, i (album.id)}
                <article
                  class="album-card hos-reveal"
                  use:reveal
                  style={`--stagger:${i % 6}`}
                >
                  <div class="album-art" use:tilt>
                    <button
                      type="button"
                      class="art-button"
                      onclick={() => onOpenAlbum(album)}
                      aria-label={`View ${album.title}`}
                      data-cursor="view"
                      data-cursor-label="Open"
                    >
                      <img
                        use:cover={album}
                        alt={`${album.title} by ${album.artist}`}
                        loading="lazy"
                      />
                      <span class="card-index">{String(i + 1).padStart(2, '0')}</span>
                      <span class="art-overlay">Open record <i aria-hidden="true">↗</i></span>
                    </button>
                    <button
                      type="button"
                      class:saved={isSaved(album.id)}
                      class="wishlist-button"
                      onclick={() => onToggleSaved(album)}
                      aria-label={isSaved(album.id)
                        ? 'Remove from wishlist'
                        : 'Add to wishlist'}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill={isSaved(album.id) ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        stroke-width="1.8"
                        aria-hidden="true"
                      >
                        <path d="M12 20s-7-4.5-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.5-9 9-9 9z" />
                      </svg>
                    </button>
                  </div>
                  <div class="album-details">
                    <div class="title-line">
                      <h3>{album.title}</h3>
                      <span>{album.year}</span>
                    </div>
                    <p>{album.artist}</p>
                    <div class="details-bottom">
                      <span class="genre-label">
                        {#if logs[album.id]}
                          <i class="log-star" aria-hidden="true">★</i> {logs[album.id].rating}.0
                        {:else}
                          {album.genre}
                        {/if}
                      </span>
                      <div class="card-quick-actions">
                        {#if onSetAtmosphere}
                          <button
                            type="button"
                            class="card-atmo-btn"
                            class:active={activeAtmosphere?.id === album.id}
                            onclick={() => onSetAtmosphere(album)}
                            title="Set album as site atmosphere"
                            aria-label={`Set ${album.title} as atmosphere`}
                          >
                            ☀
                          </button>
                        {/if}
                        {#if onQuickRate}
                          <span class="quick-stars" role="group" aria-label={`Quick rate ${album.title}`}>
                            {#each [1, 2, 3, 4, 5] as star}
                              <button
                                type="button"
                                class:on={(logs[album.id]?.rating || 0) >= star}
                                onclick={() => onQuickRate(album, star)}
                                aria-label={`Quick rate ${album.title} ${star} stars`}
                              >
                                ★
                              </button>
                            {/each}
                          </span>
                        {/if}
                        <button type="button" onclick={() => onOpenAlbum(album)}>
                          {logs[album.id] ? 'Logged ✓' : 'Log'}
                        </button>
                      </div>
                    </div>
                    {#if showingSaved}
                      <div class="saved-tools">
                        <label class="saved-note-label">
                          <span>Private note</span>
                          <textarea
                            rows="2"
                            value={album.note || ''}
                            placeholder="Why you saved it…"
                            aria-label={`Private note for ${album.title}`}
                            oninput={(event) => onUpdateSavedNote?.(album.id, event.currentTarget.value)}
                          ></textarea>
                        </label>
                        <div class="saved-order">
                          <button
                            type="button"
                            disabled={baseList.findIndex((item) => item.id === album.id) === 0}
                            onclick={() => onReorderSaved?.(album.id, -1)}
                            aria-label={`Move ${album.title} up`}
                          >↑ Move up</button>
                          <button
                            type="button"
                            disabled={baseList.findIndex((item) => item.id === album.id) === baseList.length - 1}
                            onclick={() => onReorderSaved?.(album.id, 1)}
                            aria-label={`Move ${album.title} down`}
                          >↓ Move down</button>
                        </div>
                      </div>
                    {/if}
                  </div>
                </article>
              {/each}
            </div>
            {/if}
          {:else}
            <div class="empty-state">
              <span class="empty-state-mark" aria-hidden="true">—</span>
              <h3>
                {showingSaved && !savedCount
                  ? 'Your wishlist is empty.'
                  : 'Nothing found.'}
              </h3>
              <p>
                {#if showingSaved && !savedCount}
                  Save a record with the heart on any sleeve and it will appear here, ready to reorder.
                {:else}
                  Try a different spelling or genre.
                {/if}
              </p>
              <div class="empty-state-actions">
                <button
                  type="button"
                  class="hos-link"
                  onclick={() => {
                    search = '';
                    activeGenre = 'All';
                    activeEra = 'all';
                    if (showingSaved && !savedCount) onGoTab('discover');
                  }}
                >
                  {showingSaved && !savedCount
                    ? 'Browse the collection'
                    : 'Clear filters'}
                </button>
                <button type="button" class="hos-link" onclick={surprise}>
                  Pick something at random →
                </button>
              </div>
            </div>
          {/if}
        </section>
      {/if}
      {:else if tab === 'trending'}
        <section class="tr">
          <div class="tr-head">
            <h2 class="tr-title">
              {trMode === 'search'
                ? 'Search results'
                : trKind === 'songs'
                  ? 'Top songs'
                  : 'Top albums'}
            </h2>
            <div class="tr-side">
              <div class="tr-tabs">
                <button
                  type="button"
                  class:on={trKind === 'songs' && trMode === 'chart'}
                  aria-pressed={trKind === 'songs' && trMode === 'chart'}
                  onclick={() => onPickKind('songs')}
                >
                  Songs
                </button>
                <button
                  type="button"
                  class:on={trKind === 'albums' && trMode === 'chart'}
                  aria-pressed={trKind === 'albums' && trMode === 'chart'}
                  onclick={() => onPickKind('albums')}
                >
                  Albums
                </button>
              </div>
              <ReleaseRadar
                region={trRegion}
                regionLabel={REGIONS.find((region) => region.id === trRegion)?.label || ''}
                {onOpenAlbum}
              />
              <a
                class="hos-link"
                href={`https://music.apple.com/${trRegion}/charts`}
                target="_blank"
                rel="noreferrer"
              >
                Apple Music ↗
              </a>
            </div>
          </div>

          {#if chartLead && !trLoading}
            <div class="chart-spotlight">
              <button
                type="button"
                class="chart-feature"
                onclick={() =>
                  chartLead.kind === 'album'
                    ? onOpenAlbum(chartLead)
                    : window.open(
                        chartLead.appleUrl ||
                          `https://music.apple.com/${trRegion}/search?term=${encodeURIComponent(`${chartLead.title} ${chartLead.artist}`)}`,
                        '_blank',
                        'noopener,noreferrer'
                      )}
                data-cursor="view"
                data-cursor-label={chartLead.kind === 'album' ? 'Open' : 'Play'}
                aria-label={`Open ${chartLead.title} by ${chartLead.artist}`}
              >
                <img use:cover={chartLead} alt="" />
                <span class="chart-feature-shade"></span>
                <span class="chart-feature-rank">01</span>
                <span class="chart-feature-copy">
                  <span class="chart-feature-kicker">Number one right now</span>
                  <strong>{chartLead.title}</strong>
                  <span>{chartLead.artist} · {chartLead.genre}</span>
                </span>
                <span class="chart-feature-action">
                  {chartLead.kind === 'album' ? 'Open record' : 'Listen on Apple Music'} ↗
                </span>
              </button>

              <div class="chart-pulse">
                <div class="pulse-head">
                  <span class="hos-eyebrow">Genres in the top {trItems.length}</span>
                  <span>{REGIONS.find((region) => region.id === trRegion)?.label || trRegion}</span>
                </div>
                {#if trError}
                  <p>Showing the last saved chart.</p>
                {/if}
                <ul class="pulse-genres">
                  {#each chartGenres as genre, index (genre.label)}
                    <li
                      style={`--w:${((genre.count / chartGenres[0].count) * 100).toFixed(1)}%;--i:${index}`}
                      data-tip={`${genre.percent}% of the chart`}
                    >
                      <span class="pg-label">{genre.label}</span>
                      <span class="pg-track"><i></i></span>
                      <b>{genre.count}</b>
                    </li>
                  {/each}
                </ul>
              </div>
            </div>

            {#if chartTopTen.length > 1}
              <div class="chart-horizon" aria-label="Top ten highlight rail">
                <div class="chart-horizon-arc" aria-hidden="true"></div>
                <div class="chart-horizon-head">
                  <span class="hos-eyebrow">Top ten now</span>
                  <span>{REGIONS.find((region) => region.id === trRegion)?.label || trRegion} · {trKind}</span>
                </div>
                <div class="chart-top-rail">
                  {#each chartTopTen as entry (entry.id)}
                    <button
                      type="button"
                      class="top-rank-card"
                      data-cursor="view"
                      data-cursor-label={entry.kind === 'album' ? 'Open' : 'Listen'}
                      onclick={() =>
                        entry.kind === 'album'
                          ? onOpenAlbum(entry)
                          : window.open(
                              entry.appleUrl ||
                                `https://music.apple.com/${trRegion}/search?term=${encodeURIComponent(`${entry.title} ${entry.artist}`)}`,
                              '_blank',
                              'noopener,noreferrer'
                            )}
                    >
                      <span class="rank-numeral" aria-hidden="true">{entry.rank}</span>
                      <span class="rank-sleeve">
                        <img use:cover={entry} alt={`${entry.title} by ${entry.artist}`} loading="lazy" />
                      </span>
                      <span class="rank-caption">
                        <strong>{entry.title}</strong>
                        <small>{entry.artist}</small>
                      </span>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          {/if}

          <form class="tr-explore" onsubmit={onExploreChart}>
            <input
              bind:value={trQuery}
              placeholder="Explore an artist or album on iTunes"
              aria-label="Explore music"
            />
            <button type="submit" disabled={trLoading}>
              {trLoading && trMode === 'search' ? 'Searching…' : 'Explore'}
            </button>
          </form>

          <div class="tr-source">
            <label>
              Storefront
              <select
                value={trRegion}
                onchange={(e) => onRegionChange(e.currentTarget.value)}
                aria-label="Chart storefront"
              >
                {#each REGIONS as region}
                  <option value={region.id}>{region.label}</option>
                {/each}
              </select>
            </label>
            <span>
              {trMode === 'chart'
                ? `Apple top 25 · ${REGIONS.find((r) => r.id === trRegion)?.label || trRegion}${trUpdatedAt ? ` · ${trError ? 'last updated' : 'updated'} ${new Date(trUpdatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
                : `iTunes Search API · ${REGIONS.find((r) => r.id === trRegion)?.label || trRegion}`}
            </span>
          </div>

          {#if trError}
            <div class="tr-error" role="status">
              <p class="tr-msg">{trError}</p>
              <button
                type="button"
                class="hos-link"
                onclick={() =>
                  trMode === 'chart'
                    ? onLoadChart()
                    : onExploreChart({ preventDefault() {} })}
              >
                Try again
              </button>
            </div>
          {/if}

          {#if trLoading}
            <div class="tr-rows">
              {#each Array(8) as _}
                <div class="tr-skel"></div>
              {/each}
            </div>
          {:else if !trItems.length && trError}
            <section class="chart-fallback" aria-label="Curated records from the House of Sounds catalog">
              <div class="chart-fallback-head">
                <span class="hos-eyebrow">From the house catalog</span>
                  <h3>Start with these records.</h3>
                  <p>House of Sounds catalogue picks. Chart positions are unavailable right now.</p>
              </div>
              <div class="chart-fallback-grid">
                {#each CATALOG_ALBUMS.slice(0, 3) as album (album.id)}
                  <button
                    type="button"
                    class="chart-fallback-card"
                    onclick={() => onOpenAlbum(album)}
                    data-cursor="view"
                    data-cursor-label="Open"
                  >
                    <img use:cover={album} alt="" loading="lazy" />
                    <span>
                      <strong>{album.title}</strong>
                      <small>{album.artist} · {album.year}</small>
                      <i>{album.genre}</i>
                    </span>
                    <b aria-hidden="true">↗</b>
                  </button>
                {/each}
              </div>
            </section>
          {:else if !trItems.length}
            <div class="empty-state">
              <h3>
                {trMode === 'search'
                  ? 'Search for an artist or album.'
                  : 'The chart is not loaded yet.'}
              </h3>
              {#if trMode !== 'search'}
                <button type="button" class="hos-link" onclick={() => onLoadChart()}>Load the chart</button>
              {/if}
            </div>
          {:else}
            <div class="tr-rows">
              {#each trItems as t, i (t.id)}
                <div
                  class="tr-row hos-reveal"
                  use:reveal
                  style={`--stagger:${i % 6}`}
                >
                  <span class="tr-rank">
                    {t.rank ? String(t.rank).padStart(2, '0') : '·'}
                  </span>
                  {#if t.kind === 'song'}
                    <a
                      class="tr-cover"
                      href={t.appleUrl ||
                        `https://music.apple.com/${trRegion}/search?term=${encodeURIComponent(`${t.title} ${t.artist}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${t.title} on Apple Music`}
                    >
                      <img use:cover={t} alt="" loading="lazy" />
                    </a>
                  {:else}
                    <button
                      type="button"
                      class="tr-cover"
                      onclick={() => onOpenAlbum(t)}
                      aria-label={`Open ${t.title}`}
                    >
                      <img use:cover={t} alt="" loading="lazy" />
                    </button>
                  {/if}
                  <div class="tr-info">
                    <b>{t.title}</b>
                    <button
                      type="button"
                      class="tr-artist"
                      onclick={() => onOpenArtist(t.artist)}
                    >
                      {t.artist}
                    </button>
                  </div>
                  <span class="tr-genre">{t.genre}</span>
                  <a
                    class="tr-sp"
                    href={t.appleUrl ||
                      `https://music.apple.com/${trRegion}/search?term=${encodeURIComponent(`${t.title} ${t.artist}`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apple Music ↗
                  </a>
                  {#if t.kind === 'album'}
                    <button
                      type="button"
                      class="tr-heart"
                      class:on={isSaved(t.id)}
                      onclick={() => onToggleSaved(t)}
                      aria-label={isSaved(t.id)
                        ? 'Remove from wishlist'
                        : 'Add to wishlist'}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill={isSaved(t.id) ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        stroke-width="1.8"
                        aria-hidden="true"
                      >
                        <path d="M12 20s-7-4.5-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.5-9 9-9 9z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="tr-log"
                      onclick={() => onOpenAlbum(t)}
                    >
                      {logs[t.id] ? 'Logged ✓' : 'Log'}
                    </button>
                  {:else}
                    <span class="tr-song-tag">Song</span>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </section>
      {:else if tab === 'dna'}
        <TasteDNAExperience
          {logs}
          {saved}
          {picks}
          {fav}
          {archiveScope}
          stats={tasteStats}
          profile={tasteProfile}
          {onOpenAlbum}
          {onOpenArtist}
          onGoDiscover={() => onGoTab('discover')}
          onGoDiary={() => onGoTab('diary')}
          {onToggleSaved}
          onAtmosphere={onSceneAtmosphere}
          region={trRegion}
        />
      {:else if tab === 'community' || tab === 'collections' || tab === 'profile'}
        {@render socialPages?.()}
      {:else if tab === 'feed'}
        <section class="collection feed-page">
          <div class="feed-hero">
            <div class="feed-hero-copy">
              <span class="hos-eyebrow">Activity · only you · {archiveScope === 'account' ? 'synced to your account' : 'on this device'}</span>
              <h1>Your <em>activity.</em></h1>
            </div>
            <div class="feed-hero-side">
              <div
                class="week-chart"
                role="img"
                aria-label={`${weekTotal} ${weekTotal === 1 ? 'event' : 'events'} in the last 7 days`}
              >
                <div class="week-chart-head">
                  <span>Last 7 days</span>
                  <b>{weekTotal} {weekTotal === 1 ? 'event' : 'events'}</b>
                </div>
                <div class="week-bars" aria-hidden="true">
                  {#each weekDays as day, index (day.key)}
                    <span class="week-day" class:today={day.today} class:has={day.count > 0}>
                      <em>{day.count || ''}</em>
                      <i style={`--h:${Math.max(0.05, day.level)};--d:${index}`}></i>
                      <small>{day.label}</small>
                    </span>
                  {/each}
                </div>
              </div>
              <div class="feed-hero-stats">
                <div><b>{activity.length}</b><span>events kept</span></div>
                <div><b>{tasteStats?.streak || 0}</b><span>day streak</span></div>
                <div><b>{pickCount}</b><span>artist picks</span></div>
              </div>
            </div>
          </div>

          <div class="feed-toolbar">
            <div class="feed-filters-wrap">
              <div class="chips">
                {#each [['all', 'Everything'], ['log', 'Logs'], ['pick', 'Picks'], ['special', 'Signature artists']] as [k, l]}
                  <button
                    type="button"
                    class:on={feedFilter === k}
                    aria-pressed={feedFilter === k}
                    onclick={() => (feedFilter = k)}
                  >
                    {l} <span class="gc">{feedCounts[k]}</span>
                  </button>
                {/each}
              </div>
              <div class="feed-mood-pills" aria-label="Filter activity by mood">
                <button
                  type="button"
                  class:on={feedMood === 'all'}
                  aria-pressed={feedMood === 'all'}
                  onclick={() => (feedMood = 'all')}
                >
                  All moods
                </button>
                {#each LISTEN_MOODS as mood (mood.id)}
                  <button
                    type="button"
                    class:on={feedMood === mood.id}
                    aria-pressed={feedMood === mood.id}
                    style={`--mood:${mood.tone}`}
                    onclick={() => (feedMood = feedMood === mood.id ? 'all' : mood.id)}
                  >
                    <i aria-hidden="true"></i>{mood.label}
                  </button>
                {/each}
              </div>
            </div>
            <span class="feed-toolbar-note" role="status">{feed.length} of {activity.length} shown · newest first</span>
          </div>

          <div class="feed-layout">
            {#key `${feedFilter}-${feedMood}`}
            <div class="timeline view-swap">
              {#if feedGroups.length}
                {#each feedGroups as group (group.key)}
                  {@const groupIndex = feedGroups.indexOf(group)}
                  <div class="timeline-group hos-reveal" use:reveal style={`--stagger:${groupIndex % 4}`}>
                    <div class="timeline-date">
                      <span class="timeline-dot" aria-hidden="true"></span>
                      <span>{group.label}</span>
                      <i>{group.items.length} {group.items.length === 1 ? 'event' : 'events'}</i>
                    </div>
                    <div class="timeline-items">
                      {#each group.items as e (e.id)}
                        {@const item = e.album ?? { title: e.artist, cover: e.cover }}
                        {@const mood = moodById(e.mood)}
                        <article
                          class={`timeline-card type-${e.type}`}
                          style={mood ? `--card-mood:${mood.tone}` : ''}
                        >
                          <button
                            type="button"
                            class="timeline-art"
                            onclick={() =>
                              e.album ? onOpenAlbum(e.album) : onOpenArtist(e.artist)}
                            aria-label={`Open ${item.title}`}
                            data-cursor="view"
                            data-cursor-label="Open"
                          >
                            <img use:cover={item} alt="" loading="lazy" />
                            <span class="timeline-type">{FEED_TYPE_LABEL[e.type] || e.type}</span>
                          </button>

                          <div class="timeline-body">
                            <div class="timeline-line">
                              <span>
                                You
                                {#if e.type === 'log'}logged a listen
                                {:else if e.type === 'pick'}added an artist pick
                                {:else}chose a signature artist{/if}
                              </span>
                              <time>{ago(e.ts)}</time>
                            </div>

                            {#if e.type === 'log'}
                              <button type="button" class="timeline-title" onclick={() => onOpenAlbum(e.album)}>
                                {e.album.title}
                              </button>
                              <p class="timeline-meta">
                                {e.album.artist} · {e.album.year} · {e.album.genre}
                              </p>
                              <div class="timeline-rating">
                                <span class="stars static">{'★'.repeat(e.rating)}<i>{'★'.repeat(5 - e.rating)}</i></span>
                                {#if mood}
                                  <span class="timeline-mood" style={`--mood:${mood.tone}`}><i></i>{mood.label}</span>
                                {/if}
                              </div>
                              {#if e.track}
                                <p class="timeline-track"><span>Track</span>{e.track}</p>
                              {/if}
                              {#if e.review}
                                <p class="timeline-review">“{e.review}”</p>
                              {/if}
                            {:else if e.type === 'pick'}
                              <button type="button" class="timeline-title" onclick={() => onOpenAlbum(e.album)}>
                                {e.album.title}
                              </button>
                              <p class="timeline-meta">
                                New pick for
                                <button type="button" class="inline-link" onclick={() => onOpenArtist(e.artist)}>
                                  {e.artist}
                                </button>
                              </p>
                            {:else}
                              <button type="button" class="timeline-title" onclick={() => onOpenArtist(e.artist)}>
                                {e.artist}
                              </button>
                              <p class="timeline-meta">Now your signature artist</p>
                            {/if}
                          </div>

                          <div class="timeline-actions">
                            {#if e.album}
                              <button type="button" onclick={() => onOpenAlbum(e.album)}>
                                {logs[e.album.id] ? 'Open log' : 'Log it'}
                              </button>
                            {:else}
                              <button type="button" onclick={() => onOpenArtist(e.artist)}>Profile</button>
                            {/if}
                            {#if e.mine}
                              <button type="button" class="muted" onclick={() => onRemoveAct(e.id)}>
                                Remove
                              </button>
                            {/if}
                          </div>
                        </article>
                      {/each}
                    </div>
                  </div>
                {/each}
              {:else}
                <div class="feed-empty">
                  <div class="feed-empty-art" aria-hidden="true">
                    {#each CATALOG_ALBUMS.slice(0, 3) as album, index (album.id)}
                      <span class={`feed-fan f-${index}`}><img use:cover={album} alt="" loading="lazy" /></span>
                    {/each}
                  </div>
                  <div class="feed-empty-copy">
                    <span class="hos-eyebrow">{activity.length ? 'No matches' : 'No activity yet'}</span>
                    {#if activity.length}
                      <h3>Nothing matches these filters.</h3>
                      <p>Change the event type or mood to see the rest of your activity.</p>
                    {:else}
                      <h3>Nothing logged yet.</h3>
                      <p>
                        Log a record, add an artist pick or choose a signature artist.
                        Each one appears here, grouped by day.
                      </p>
                    {/if}
                    <div class="feed-empty-actions">
                      {#if activity.length}
                        <button
                          type="button"
                          class="primary-btn"
                          onclick={() => {
                            feedFilter = 'all';
                            feedMood = 'all';
                          }}
                        >
                          Clear filters
                        </button>
                      {:else}
                        <button type="button" class="primary-btn" onclick={() => onGoTab('discover')}>
                          Log your first listen <span aria-hidden="true">→</span>
                        </button>
                      {/if}
                      <button type="button" class="hos-link" onclick={() => onGoTab('diary')}>
                        See the diary
                      </button>
                    </div>
                    <div class="starter-shelf" aria-label="Quick start records">
                      <span class="starter-label">Log one from the catalog</span>
                      <div class="starter-row">
                        {#each starterRecords as album (album.id)}
                          <button
                            type="button"
                            class="starter-item"
                            onclick={() => onOpenAlbum(album)}
                            data-cursor="view"
                            data-cursor-label="Log"
                          >
                            <img use:cover={album} alt="" loading="lazy" />
                            <span><b>{album.title}</b><small>{album.artist}</small></span>
                          </button>
                        {/each}
                      </div>
                    </div>
                  </div>
                </div>
              {/if}
            </div>
            {/key}

            <aside class="side">
              <div class="card snapshot-card">
                <div class="card-head">
                  <p class="card-title">Archive snapshot</p>
                  <button type="button" class="card-link" onclick={() => onGoTab('diary')}>Diary →</button>
                </div>
                <div class="snapshot-stats">
                  <div><b>{tasteStats?.count || 0}</b><span>logged</span></div>
                  <div><b>{tasteStats?.avg || '0.0'}</b><span>average</span></div>
                  <div><b>{tasteStats?.longestStreak || 0}</b><span>best streak</span></div>
                </div>
                <ListeningHeatmap days={tasteStats?.heatmap || []} compact />
              </div>

              <div class="card">
                <p class="card-title">Your corner</p>
                {#if fav}
                  <button
                    type="button"
                    class="side-fav"
                    onclick={() => onOpenArtist(fav.name)}
                  >
                    <img use:cover={fav} alt="" />
                    <span><i>Signature artist</i><b>{fav.name}</b></span>
                  </button>
                {:else}
                  <p class="hint">
                    Choose a signature artist from any artist page.
                  </p>
                {/if}
                <div class="side-stats">
                  <span><b>{diary.length}</b> logged</span>
                  <span><b>{pickCount}</b> picks</span>
                </div>
              </div>

              <div class="card next-card">
                <div class="card-head">
                  <p class="card-title">Next in the house</p>
                  <button type="button" class="card-link" onclick={() => onGoTab('discover')}>For you →</button>
                </div>
                {#each recommendations.slice(0, 4) as item (item.album.id)}
                  <button
                    type="button"
                    class="hot-row"
                    onclick={() => onOpenAlbum(item.album)}
                  >
                    <img use:cover={item.album} alt="" />
                    <span class="hr-t">
                      <b>{item.album.title}</b>
                      <i>{item.reasons[0]}</i>
                    </span>
                  </button>
                {/each}
              </div>
            </aside>
          </div>
          {#if trailArtists.length || milestones.length}
            <div class="feed-trail hos-reveal" use:reveal>
              {#if trailArtists.length}
                <div class="trail-artists">
                  <div class="trail-head">
                    <span class="hos-eyebrow">Recently in your orbit</span>
                    <span class="trail-count">{trailArtists.length} {trailArtists.length === 1 ? 'artist' : 'artists'}</span>
                  </div>
                  <div class="trail-row">
                    {#each trailArtists as item, index (item.name)}
                      <button
                        type="button"
                        class="trail-artist"
                        style={`--stagger:${index}`}
                        onclick={() => onOpenArtist(item.name)}
                        data-cursor="view"
                        data-cursor-label="Profile"
                      >
                        <span class="trail-art">
                          {#if item.album}
                            <img use:cover={item.album} alt="" loading="lazy" />
                          {:else if item.image}
                            <img src={item.image} alt="" loading="lazy" referrerpolicy="no-referrer" />
                          {:else}
                            <b>{item.name.slice(0, 1)}</b>
                          {/if}
                        </span>
                        <strong>{item.name}</strong>
                        <small>{item.count} {item.count === 1 ? 'moment' : 'moments'} · {ago(item.last)} ago</small>
                      </button>
                    {/each}
                  </div>
                </div>
              {/if}
              {#if milestones.length}
                <div class="trail-marks">
                  <div class="trail-head">
                    <span class="hos-eyebrow">Milestones</span>
                  </div>
                  <ol>
                    {#each milestones as mark (mark.label)}
                      <li>
                        <span class="mark-label">{mark.label}</span>
                        {#if mark.album}
                          <button type="button" class="mark-value" onclick={() => onOpenAlbum(mark.album)}>{mark.value}</button>
                        {:else}
                          <span class="mark-value">{mark.value}</span>
                        {/if}
                        <span class="mark-meta">{mark.meta}</span>
                      </li>
                    {/each}
                  </ol>
                </div>
              {/if}
            </div>
          {/if}
        </section>
      {:else}
        <section class="collection diary">
          <div class="diary-hero">
            <div class="diary-hero-copy">
              <span class="hos-eyebrow">Listening diary · {archiveScope === 'account' ? 'private to your account' : 'on this device'}</span>
              <h1>The <em>diary.</em></h1>
              <div class="diary-hero-actions">
                {#if Object.keys(logs).length}
                  <button type="button" class="ghost-btn" onclick={onShareDiary} use:magnetic={{ strength: 0.1, max: 4 }}>
                    Copy my diary
                  </button>
                {/if}
                {#if onExportBackup}
                  <button type="button" class="ghost-btn backup-btn" onclick={onExportBackup}>
                    Export JSON
                  </button>
                {/if}
                {#if onImportBackup}
                  <button type="button" class="ghost-btn backup-btn" onclick={() => importInputEl?.click()}>
                    Import JSON
                  </button>
                  <input
                    bind:this={importInputEl}
                    type="file"
                    accept="application/json,.json"
                    onchange={handleBackupFile}
                    hidden
                  />
                {/if}
                <button type="button" class="hos-link" onclick={onOpenSearch}>
                  Find music →
                </button>
              </div>
            </div>
            <div class="diary-hero-side">
            {#if !recentLogged.length}
              <div class="diary-visual-actions" aria-label="Add music to your diary">
                <button type="button" class="diary-visual-card search" onclick={onOpenSearch}>
                  <img src="/images/blue-hour-room.svg" alt="" loading="lazy" decoding="async" />
                  <span class="diary-visual-shade"></span>
                  <span class="diary-visual-copy"><small>SEARCH APPLE MUSIC</small><strong>Find an album or song</strong></span>
                  <span class="diary-visual-arrow" aria-hidden="true">↗</span>
                </button>
                <button type="button" class="diary-visual-card browse" onclick={() => onGoTab('discover')}>
                  <img src="/images/needle-light.svg" alt="" loading="lazy" decoding="async" />
                  <span class="diary-visual-shade"></span>
                  <span class="diary-visual-copy"><small>THE HOUSE EDIT</small><strong>Browse the collection</strong></span>
                  <span class="diary-visual-arrow" aria-hidden="true">↗</span>
                </button>
              </div>
            {/if}
            {#if recentLogged.length}
              <div class="sleeve-stack" role="group" aria-label="Most recent diary entries">
                {#each recentLogged as entry, index (entry.album.id)}
                  <button
                    type="button"
                    class="sleeve"
                    style={`--i:${index};--n:${recentLogged.length}`}
                    onclick={() => onOpenAlbum(entry.album)}
                    aria-label={`Open ${entry.album.title} by ${entry.album.artist}, logged ${shortDate(entry.date)}`}
                    data-cursor="view"
                    data-cursor-label="Open"
                  >
                    <img use:cover={entry.album} alt="" loading="lazy" />
                    <span class="sleeve-tag">{shortDate(entry.date)}</span>
                  </button>
                {/each}
              </div>
            {/if}
            <div class="diary-hero-score">
              <div class="score-main">
                <b>{tasteStats?.count || 0}</b>
                <span>{tasteStats?.count === 1 ? 'listen logged' : 'listens logged'}</span>
              </div>
              <div class="score-row">
                <span><b>{tasteStats?.avg || '0.0'}</b><small>/5 average</small></span>
                <span><b>{tasteStats?.streak || 0}</b><small>day streak</small></span>
                <span><b>{tasteStats?.topGenre || '—'}</b><small>top genre</small></span>
              </div>
            </div>
            </div>
          </div>

          {#if hasHighlights}
            <section class="diary-highlights hos-reveal" use:reveal aria-labelledby="diary-highlights-title">
              <div class="highlights-head">
                <h2 id="diary-highlights-title">Personal <em>highlights</em></h2>
                <span>From your ratings and saves</span>
              </div>
              <div class="highlights-grid">
                <div class="hl-block hl-five">
                  <span class="hl-label">Five-star listens<i>{fiveStars.length}</i></span>
                  {#if fiveStars.length}
                    <div class="hl-wall">
                      {#each fiveStars as entry (entry.album.id)}
                        <button
                          type="button"
                          onclick={() => onOpenAlbum(entry.album)}
                          aria-label={`Open ${entry.album.title} by ${entry.album.artist}`}
                          data-cursor="view"
                          data-cursor-label="Open"
                        >
                          <img use:cover={entry.album} alt="" loading="lazy" />
                          <span><b>{entry.album.title}</b><small>{entry.album.artist}</small></span>
                        </button>
                      {/each}
                    </div>
                  {:else}
                    <p class="hl-empty">No record has earned five stars yet.</p>
                  {/if}
                </div>

                <div class="hl-block hl-saved">
                  <span class="hl-label">Most saved artist</span>
                  {#if mostSaved}
                    <button type="button" class="hl-artist" onclick={() => onOpenArtist(mostSaved.name)}>
                      <span class="hl-fan" aria-hidden="true">
                        {#each mostSaved.albums.slice(0, 3) as album, index (album.id)}
                          <img class={`hl-fan-${index}`} use:cover={album} alt="" loading="lazy" />
                        {/each}
                      </span>
                      <strong>{mostSaved.name}</strong>
                      <small>{mostSaved.count} saved {mostSaved.count === 1 ? 'record' : 'records'}</small>
                    </button>
                  {:else}
                    <p class="hl-empty">Save a record and its artist appears here.</p>
                  {/if}
                </div>

                <div class="hl-block hl-logged">
                  <span class="hl-label">Most logged artists</span>
                  {#if mostLogged.length}
                    <ol>
                      {#each mostLogged as item, index (item.name)}
                        <li>
                          <button type="button" onclick={() => onOpenArtist(item.name)}>
                            <i>{String(index + 1).padStart(2, '0')}</i>
                            <img use:cover={item.albums[0]} alt="" loading="lazy" />
                            <strong>{item.name}</strong>
                            <small>{item.count} {item.count === 1 ? 'log' : 'logs'}</small>
                          </button>
                        </li>
                      {/each}
                    </ol>
                  {:else}
                    <p class="hl-empty">Log an album or song to start the list.</p>
                  {/if}
                </div>
              </div>
            </section>
          {/if}

          <div class="diary-overview">
            <div class="diary-dna hos-reveal" use:reveal>
              <ListeningDNA
                stats={tasteStats}
                profile={tasteProfile}
                {logs}
                {saved}
                {picks}
                {fav}
                {archiveScope}
                variant="compact"
                title={Object.keys(logs).length ? 'The shape of your listening.' : 'Your first mark.'}
                note=""
                {onOpenAlbum}
                {onOpenArtist}
                onOpenDiary={() => onGoTab('diary')}
                onBrowse={() => onGoTab('discover')}
              />
            </div>
            <div class="diary-overview-side hos-reveal" use:reveal style="--stagger:1">
              <ListeningHeatmap days={tasteStats?.heatmap || []} />
              <div class="diary-mix">
                <div class="card-head">
                  <p class="card-title">Ratings mix</p>
                  <span class="card-link">{tasteStats?.count || 0} rated</span>
                </div>
                {#each tasteStats?.ratings || [] as rating}
                  <div class="mini-bar">
                    <i>{rating.n}★</i>
                    <div><span style={`width:${rating.percent}%`}></span></div>
                    <em>{rating.count}</em>
                  </div>
                {/each}
              </div>
            </div>
          </div>

          <div class="corner">
            <div class="fav-card">
              {#if fav}
                <img use:cover={fav} alt="" />
                <div>
                  <p class="card-title">Your signature artist</p>
                  <h3>{fav.name}</h3>
                  <button
                    type="button"
                    class="hos-link"
                    onclick={() => onOpenArtist(fav.name)}
                  >
                    Open profile
                  </button>
                </div>
              {:else}
                <div>
                  <p class="card-title">Your signature artist</p>
                  <p class="hint">Choose one from any artist page.</p>
                </div>
              {/if}
            </div>

            <div class="picks-card">
              <p class="card-title">Your House of Sounds picks</p>
              {#each Object.entries(picks) as [name, list] (name)}
                <button
                  type="button"
                  class="pick-line"
                  onclick={() => onOpenArtist(name)}
                >
                  <span class="pk-name">{name}</span>
                  <span class="pk-covers">
                    {#each list as p (p.id)}
                      <img use:cover={p} alt={p.title} title={p.title} />
                    {/each}
                  </span>
                </button>
              {:else}
                <p class="hint">Up to three essential records per artist.</p>
              {/each}
            </div>
          </div>

          {#if Object.keys(logs).length}
            <div class="diary-chapter">
              <h2>Entries</h2>
              <span role="status">
                {diary.length} of {Object.keys(logs).length} shown
              </span>
            </div>
            <div class="diary-toolbar">
              <label class="diary-search">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input
                  bind:value={diarySearch}
                  type="search"
                  placeholder="Title, artist or note"
                  aria-label="Search your diary"
                />
              </label>
              <div class="diary-selects">
                <label class="sort">
                  Type
                  <select bind:value={diaryType} aria-label="Filter collection by type">
                    <option value="all">All items</option>
                    <option value="albums">Albums only</option>
                    <option value="songs">Songs only</option>
                    <option value="favorites">Favorites ♥</option>
                  </select>
                </label>
                <label class="sort">
                  Month
                  <select bind:value={diaryMonth} aria-label="Filter diary by month and year">
                    <option value="all">All months</option>
                    {#each diaryMonths as month (month)}
                      <option value={month}>{formatDiaryMonth(month)}</option>
                    {/each}
                  </select>
                </label>
                <label class="sort">
                  Sort
                  <select bind:value={diarySort} aria-label="Sort diary">
                    <option value="newest">Newest</option>
                    <option value="top">Highest rated</option>
                    <option value="low">Lowest rated</option>
                  </select>
                </label>
              </div>
              <div class="diary-view-switch" role="tablist" aria-label="Diary view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={diaryView === 'timeline'}
                  class:on={diaryView === 'timeline'}
                  onclick={() => (diaryView = 'timeline')}
                >Timeline</button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={diaryView === 'wall'}
                  class:on={diaryView === 'wall'}
                  onclick={() => (diaryView = 'wall')}
                >Sleeve wall</button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={diaryView === 'calendar'}
                  class:on={diaryView === 'calendar'}
                  onclick={() => (diaryView = 'calendar')}
                >Calendar</button>
              </div>
            </div>
          {/if}

          {#if diary.length}
            {#key diaryView}
            <div class="view-swap">
            {#if diaryView === 'wall'}
              <div class="diary-wall" aria-label="Sleeve wall">
                {#each diary as e (e.album.id)}
                  {@const entryMood = moodById(e.mood)}
                  <button
                    type="button"
                    class="wall-card"
                    class:big={e.rating === 5}
                    onclick={() => onOpenAlbum(e.album)}
                    data-cursor="view"
                    data-cursor-label="Open"
                  >
                    <img use:cover={e.album} alt={`${e.album.title} by ${e.album.artist}`} loading="lazy" />
                    <span class="wall-shade"></span>
                    {#if entryMood}
                      <span class="wall-mood" style={`--mood:${entryMood.tone}`}><i aria-hidden="true"></i>{entryMood.label}</span>
                    {/if}
                    <span class="wall-meta">
                      <span class="wall-stars" aria-label={`Rated ${e.rating} of 5`}>{'★'.repeat(e.rating)}</span>
                      <strong>{e.album.title}</strong>
                    <small>{e.mediaType === 'song' ? 'Song · ' : ''}{e.album.artist} · {shortDate(e.date)}</small>
                    </span>
                  </button>
                {/each}
              </div>
            {:else if diaryView === 'calendar'}
              <div class="diary-calendar" aria-label={`Listening calendar for ${calendarGrid.label}`}>
                <div class="calendar-head">
                  <div class="calendar-title">
                    <h3>{calendarGrid.label}</h3>
                    <p>
                      {calendarSummary.listens} {calendarSummary.listens === 1 ? 'listen' : 'listens'}
                      · {calendarSummary.days} {calendarSummary.days === 1 ? 'day' : 'days'}
                      {#if calendarSummary.avg}· {calendarSummary.avg} average{/if}
                    </p>
                  </div>
                  <div class="cal-nav" role="group" aria-label="Change calendar month">
                    <button
                      type="button"
                      aria-label="Earlier month with entries"
                      disabled={calendarIndex < 0 || calendarIndex >= diaryMonths.length - 1}
                      onclick={() => stepCalendar(1)}
                    >← Earlier</button>
                    <button
                      type="button"
                      aria-label="Later month with entries"
                      disabled={calendarIndex <= 0}
                      onclick={() => stepCalendar(-1)}
                    >Later →</button>
                  </div>
                </div>
                <div class="calendar-weekdays" aria-hidden="true">
                  <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
                </div>
                <div class="calendar-grid">
                  {#each calendarGrid.cells as cell (cell.key)}
                    {#if cell.empty}
                      <div class="cal-cell empty"></div>
                    {:else}
                      <div class="cal-cell" class:has-entry={cell.entries.length > 0} class:today={cell.key === todayCellKey}>
                        <span class="cal-day">{cell.day}</span>
                        {#if cell.entries.length}
                          <div class="cal-covers">
                            {#each cell.entries.slice(0, 2) as entry (entry.album.id)}
                              <button
                                type="button"
                                class="cal-cover"
                                onclick={() => onOpenAlbum(entry.album)}
                                title={`${entry.album.title} (${entry.rating}★)`}
                                aria-label={`Open ${entry.album.title}, rated ${entry.rating} of 5`}
                              >
                                <img use:cover={entry.album} alt="" loading="lazy" />
                              </button>
                            {/each}
                            {#if cell.entries.length > 2}
                              <b class="cal-more">+{cell.entries.length - 2}</b>
                            {/if}
                          </div>
                        {/if}
                      </div>
                    {/if}
                  {/each}
                </div>
              </div>
            {:else}
              <div class="entries">
                {#each diary as e, index (e.album.id)}
                  {@const month = String(e.date).slice(0, 7)}
                  {@const entryMood = moodById(e.mood)}
                  {#if diarySort === 'newest' && (index === 0 || String(diary[index - 1]?.date).slice(0, 7) !== month)}
                    <h3 class="diary-month-heading">{formatDiaryMonth(month)}<span>{diary.filter((entry) => String(entry.date).slice(0, 7) === month).length} listens</span></h3>
                  {/if}
                  <article class="entry hos-reveal" use:reveal>
                    <button
                      type="button"
                      class="entry-cover"
                      onclick={() => onOpenAlbum(e.album)}
                      aria-label={`Open ${e.album.title}`}
                      data-cursor="view"
                      data-cursor-label="Open"
                    >
                      <img use:cover={e.album} alt="" />
                      <span class="entry-day">
                        {new Date(e.date).toLocaleDateString(undefined, { day: 'numeric' })}
                        <i>{new Date(e.date).toLocaleDateString(undefined, { month: 'short' })}</i>
                      </span>
                    </button>
                    <div class="entry-body">
                      <div class="entry-kicker">
                      <span>{e.mediaType === 'song' ? 'Song' : 'Album'} · {e.album.genre || 'Music'}{e.album.year ? ` · ${e.album.year}` : ''}</span>
                        {#if entryMood}
                          <span class="entry-mood" style={`--mood:${entryMood.tone}`}><i></i>{entryMood.label}</span>
                        {/if}
                      </div>
                      <div class="title-line">
                        <h3>{e.album.title}</h3>
                        <span>
                          {new Date(e.date).toLocaleDateString(undefined, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </span>
                      </div>
                      <p class="entry-artist">{e.album.artist}</p>
                      <div class="entry-rating-row">
                        <div class="stars static">
                          {'★'.repeat(e.rating)}<i>{'★'.repeat(5 - e.rating)}</i>
                        </div>
                        <span class="entry-score">{e.rating}.0 / 5</span>
                      </div>
                      {#if e.track}
                        <p class="entry-track"><span>Standout track</span>{e.track}</p>
                      {/if}
                      {#if e.review}
                        <p class="entry-review">{e.review}</p>
                      {/if}
                      {#if e.notes}
                        <p class="entry-private-note">
                          <span>Private note · {archiveScope === 'account' ? 'your account' : 'this device'}</span>
                          {e.notes}
                        </p>
                      {/if}
                      <div class="entry-actions">
                        <button type="button" onclick={() => onOpenAlbum(e.album)}>
                          Edit entry
                        </button>
                        <button
                          type="button"
                          onclick={() => onRemoveLog(e.album.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </article>
                {/each}
              </div>
            {/if}
            </div>
            {/key}
          {:else if Object.keys(logs).length}
            <div class="empty-state">
              <h3>No diary entries match.</h3>
              <p>Try a different word or month.</p>
              <button type="button" class="hos-link" onclick={() => { diarySearch = ''; diaryMonth = 'all'; }}>
                Clear diary filters
              </button>
            </div>
          {:else}
            <div class="diary-empty">
              <div class="diary-empty-art" aria-hidden="true">
                <figure class="diary-photo-frame">
                  <img src="/images/editorial-journal-desk.jpg" alt="" loading="lazy" decoding="async" />
                </figure>
                {#each CATALOG_ALBUMS.slice(3, 6) as album, index (album.id)}
                  <span class={`diary-fan f-${index}`}><img use:cover={album} alt="" loading="lazy" /></span>
                {/each}
              </div>
              <div class="diary-empty-copy">
                <span class="hos-eyebrow">No entries yet</span>
                <h3>Start a listening diary.</h3>
                <p>
                  Search for an album or song. Rate it, add a note, and keep it in {archiveScope === 'account' ? 'your private account archive' : 'your private device archive'}.
                </p>
                <div class="diary-prompts">
                  {#each DIARY_PROMPTS.slice(0, 3) as prompt}
                    <span>{prompt}</span>
                  {/each}
                </div>
                <button type="button" class="primary-btn" onclick={onOpenSearch}>
                  Search albums and songs <span aria-hidden="true">→</span>
                </button>
                <div class="starter-shelf" aria-label="Quick start records">
                  <span class="starter-label">Or log one from the catalog</span>
                  <div class="starter-row">
                    {#each starterRecords as album (album.id)}
                      <button
                        type="button"
                        class="starter-item"
                        onclick={() => onOpenAlbum(album)}
                        data-cursor="view"
                        data-cursor-label="Log"
                      >
                        <img use:cover={album} alt="" loading="lazy" />
                        <span><b>{album.title}</b><small>{album.artist}</small></span>
                      </button>
                    {/each}
                  </div>
                </div>
              </div>
            </div>
          {/if}
        </section>
      {/if}
    </div>
  {/key}

  <footer class="app-footer">
    <Wordmark compact onclick={onGoHome} />
    <button
      type="button"
      class="top-link"
      onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      Back to top ↑
    </button>
  </footer>
</main>

<style>
  .app-shell {
    position: relative;
    z-index: 2;
    width: min(var(--container-max), 100%);
    margin: 0 auto;
    padding: 0 var(--gutter) 48px;
    overflow-x: clip;
    /* Short pages keep the footer at the bottom of the window. */
    min-height: calc(100svh - 124px);
    display: flex;
    flex-direction: column;
  }

  .hero > * {
    min-width: 0;
    max-width: 100%;
  }

  .page {
    min-height: 0;
  }

  .eyebrow {
    display: inline-block;
    margin-bottom: 12px;
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--atmo-highlight);
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 0.8fr;
    align-items: center;
    gap: 35px;
    padding: 52px 0 48px;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .hero-copy h1 {
    margin: 0 0 18px;
    font: 400 clamp(2.8rem, 5.4vw, 5.2rem) / 0.96 var(--font-display);
    letter-spacing: -0.025em;
    color: var(--atmo-headline);
  }

  .hero-copy h1 em {
    font-style: italic;
    color: var(--atmo-highlight);
  }

  .hero-actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    align-items: center;
  }

  .primary-btn {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 10px 18px;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-sm);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .ghost-btn {
    min-height: 44px;
    padding: 10px 18px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-primary);
    font-size: 14px;
    cursor: pointer;
  }

  .ghost-btn:hover {
    border-color: var(--atmo-highlight);
  }

  .hero-feature {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 290px;
    max-width: 100%;
    overflow: hidden;
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  .aura {
    position: absolute;
    width: 320px;
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(circle, var(--atmo-glow), transparent 68%);
  }

  .disc {
    position: absolute;
    width: min(210px, 68%);
    aspect-ratio: 1;
    border-radius: 50%;
    background: repeating-radial-gradient(
      circle,
      #1a1a1d 0 2px,
      #0c0c0e 2px 4px
    );
    transform: translateX(34%);
  }

  .disc::after {
    content: '';
    position: absolute;
    inset: 35%;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--color-background) 0 10%,
      var(--atmo-dominant) 11% 100%
    );
  }

  .disc.spin {
    animation: spin 16s linear infinite;
  }

  .feature-cover {
    position: relative;
    z-index: 1;
    width: min(210px, 68%);
    aspect-ratio: 1;
    margin-right: 12%;
    overflow: hidden;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    box-shadow: 0 22px 46px rgba(0, 0, 0, 0.55);
  }

  .feature-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .collection {
    padding: 38px 0 50px;
    scroll-margin-top: 84px;
  }

  .section-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .section-heading h2 {
    margin: 0;
    font: 400 clamp(2.2rem, 4.4vw, 3.6rem) / 1 var(--font-display);
    letter-spacing: -0.02em;
  }

  .demo {
    margin-left: 10px;
    padding: 3px 9px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    color: var(--color-text-muted);
    font: 400 11px var(--font-mono);
    vertical-align: middle;
  }

  .result-count {
    color: var(--color-text-muted);
    font: 12.5px var(--font-mono);
  }

  .filter-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px 20px;
    padding: 13px 0;
    margin-bottom: 28px;
    border-top: 1px solid var(--color-border-subtle);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .search-field {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 240px;
    color: var(--atmo-highlight);
  }

  .search-field input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 14px;
  }

  .clear-button {
    border: 0;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 18px;
    cursor: pointer;
  }

  .genre-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .genre-button {
    padding: 7px 13px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 13px;
    cursor: pointer;
  }

  .genre-button:hover,
  .genre-button.chosen {
    color: var(--color-text-primary);
    border-color: var(--atmo-border);
    background: var(--color-surface);
  }

  .gc {
    margin-left: 4px;
    color: var(--atmo-highlight);
    font: 11px var(--font-mono);
  }

  .sort {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--color-text-muted);
    font-size: 13px;
  }

  .sort select {
    padding: 7px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
    font-size: 13px;
  }

  .album-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 148px), 1fr));
    gap: 30px clamp(12px, 1.6vw, 22px);
    align-items: start;
  }

  .album-card { min-width: 0; max-width: 210px; width: 100%; justify-self: center; }

  .wishlist-hero-empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    min-height: 230px;
    max-width: 400px;
    padding: clamp(20px, 4vw, 44px);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: linear-gradient(135deg, color-mix(in srgb, var(--atmo-dominant) 16%, var(--color-surface)), var(--color-surface));
  }

  .wishlist-hero-empty > span {
    color: var(--atmo-highlight);
    font: 10px var(--font-mono);
    letter-spacing: .12em;
    text-transform: uppercase;
  }

  .wishlist-hero-empty p {
    margin: 12px 0 18px;
    color: var(--color-text-secondary);
    font-size: clamp(14px, 1.5vw, 18px);
    line-height: 1.5;
  }

  .album-art {
    position: relative;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-md);
    background: var(--color-surface);
    border: 1px solid var(--color-border-subtle);
    transform: perspective(900px) rotateX(var(--rx, 0deg))
      rotateY(var(--ry, 0deg)) translateY(var(--ty, 0px));
    transition:
      transform 0.55s var(--ease-out),
      border-color var(--dur-micro) var(--ease-out);
  }

  .art-button {
    position: absolute;
    inset: 0;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    overflow: hidden;
  }

  .art-button img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.8s var(--ease-out);
  }

  .art-overlay {
    position: absolute;
    bottom: 12px;
    left: 12px;
    padding: 6px 12px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-background) 88%, transparent);
    border: 1px solid var(--atmo-border);
    font-size: 12px;
    opacity: 0;
    transform: translateY(6px);
    transition:
      opacity var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .album-card:hover .album-art {
    --ty: -3px;
    border-color: var(--atmo-border);
  }

  .album-card:hover .art-button img {
    transform: scale(1.04);
  }

  .album-card:hover .art-overlay {
    opacity: 1;
    transform: none;
  }

  .wishlist-button {
    position: absolute;
    z-index: 2;
    top: 10px;
    right: 10px;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-background) 82%, transparent);
    color: var(--color-text-primary);
    cursor: pointer;
  }

  .wishlist-button.saved {
    color: var(--atmo-highlight);
    border-color: var(--atmo-highlight);
  }

  .album-details {
    padding-top: 12px;
  }

  .title-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  .title-line h3 {
    margin: 0;
    font: 400 1.35rem / 1.15 var(--font-display);
  }

  .title-line > span {
    color: var(--color-text-muted);
    font: 12px var(--font-mono);
  }

  .album-details > p {
    margin: 3px 0 10px;
    color: var(--color-text-secondary);
    font-size: 14px;
  }

  .details-bottom {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .genre-label {
    padding: 4px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .details-bottom button {
    border: 0;
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 13px;
    cursor: pointer;
  }

  .empty-state {
    padding: clamp(26px, 4vw, 44px) 18px;
    text-align: center;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
  }

  .empty-state h3 {
    margin: 0 0 10px;
    font: 400 clamp(22px, 3vw, 28px) var(--font-display);
  }

  .saved-tools {
    display: grid;
    gap: 8px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .saved-note-label { display: grid; gap: 5px; color: var(--color-text-muted); font: 10px var(--font-mono); text-transform: uppercase; }
  .saved-note-label textarea {
    width: 100%;
    min-height: 48px;
    resize: vertical;
    padding: 8px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
    font: 12px/1.45 var(--font-sans);
    text-transform: none;
  }
  .saved-order { display: flex; gap: 8px; }
  .saved-order button {
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 10px;
    cursor: pointer;
  }
  .saved-order button:hover:not(:disabled) { color: var(--atmo-highlight); }
  .saved-order button:disabled { opacity: .35; cursor: default; }

  /* Charts / Trending */
  .tr {
    padding: 48px 0 70px;
  }

  .tr-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
  }

  .tr-title {
    margin: 0;
    font: 400 clamp(2.2rem, 4.4vw, 3.6rem) / 1 var(--font-display);
    letter-spacing: -0.02em;
  }

  .tr-side {
    display: flex;
    align-items: center;
    gap: 20px;
    flex-wrap: wrap;
  }

  .tr-tabs,
  .chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .tr-tabs button,
  .chips button {
    padding: 8px 14px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 13px;
    cursor: pointer;
  }

  .tr-tabs button.on,
  .chips button.on {
    color: var(--atmo-on-accent);
    background: var(--atmo-dominant);
    border-color: var(--atmo-highlight);
  }

  .tr-explore {
    display: flex;
    gap: 10px;
    margin: 24px 0 20px;
  }

  .tr-explore input {
    flex: 1;
    padding: 12px 16px;
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    color: var(--color-text-primary);
    font-size: 14.5px;
  }

  .tr-explore button {
    padding: 0 22px;
    border: 1px solid var(--atmo-highlight);
    border-radius: var(--radius-sm);
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
    font-size: 13.5px;
    font-weight: 500;
    cursor: pointer;
  }

  .tr-source {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 18px;
    color: var(--color-text-muted);
    font: 11px var(--font-mono);
    flex-wrap: wrap;
  }

  .tr-source select {
    margin-left: 8px;
    padding: 6px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-primary);
  }

  .tr-error {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 0;
  }

  .tr-msg {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 13.5px;
  }

  .chart-fallback {
    margin-top: 20px;
    padding-top: 22px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .chart-fallback-head {
    margin-bottom: 16px;
  }

  .chart-fallback-head h3 {
    margin: 10px 0 4px;
    font: 400 clamp(1.45rem, 1.2rem + 1.1vw, 2rem)/1.05 var(--font-display);
  }

  .chart-fallback-head p {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .chart-fallback-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .chart-fallback-card {
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr) 18px;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 98px;
    padding: 10px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: transform var(--dur-micro) var(--ease-out), border-color var(--dur-micro), background var(--dur-micro);
  }

  .chart-fallback-card:hover {
    transform: translateY(-2px);
    border-color: var(--atmo-border);
    background: var(--color-surface);
  }

  .chart-fallback-card > img {
    width: 74px;
    aspect-ratio: 1;
    border-radius: var(--radius-xs);
    object-fit: cover;
  }

  .chart-fallback-card > span {
    display: grid;
    min-width: 0;
    gap: 4px;
  }

  .chart-fallback-card strong,
  .chart-fallback-card small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chart-fallback-card strong {
    font: 400 1.1rem/1.05 var(--font-display);
  }

  .chart-fallback-card small {
    color: var(--color-text-secondary);
    font-size: 10px;
  }

  .chart-fallback-card i {
    color: var(--atmo-highlight);
    font: 8px var(--font-mono);
    letter-spacing: .07em;
    text-transform: uppercase;
  }

  .chart-fallback-card > b {
    color: var(--atmo-highlight);
    font-size: 12px;
    font-weight: 400;
  }

  .tr-rows {
    display: grid;
    gap: 6px;
  }

  .tr-row {
    display: grid;
    grid-template-columns: 40px 60px 1fr 120px auto 34px auto;
    align-items: center;
    gap: 16px;
    padding: 10px 14px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .tr-rank {
    color: var(--atmo-highlight);
    font: 400 22px var(--font-display);
  }

  .tr-cover {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .tr-cover img {
    width: 60px;
    height: 60px;
    border-radius: 4px;
    object-fit: cover;
  }

  .tr-info {
    min-width: 0;
    display: grid;
    gap: 2px;
    justify-items: start;
  }

  .tr-info b {
    max-width: 100%;
    font: 400 18px var(--font-display);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tr-artist {
    max-width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: 13.5px;
    cursor: pointer;
  }

  .tr-artist:hover {
    color: var(--atmo-highlight);
    text-decoration: underline;
  }

  .tr-genre {
    color: var(--color-text-muted);
    font-size: 12.5px;
  }

  .tr-sp {
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .tr-heart {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }

  .tr-heart.on {
    color: var(--atmo-highlight);
    border-color: var(--atmo-highlight);
  }

  .tr-log {
    padding: 7px 14px;
    border: 1px solid var(--atmo-border);
    border-radius: 999px;
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 12.5px;
    cursor: pointer;
  }

  .tr-song-tag {
    justify-self: end;
    color: var(--color-text-muted);
    font: 11px var(--font-mono);
    text-transform: uppercase;
  }

  .tr-skel {
    height: 80px;
    border-radius: var(--radius-md);
    background: linear-gradient(
      90deg,
      var(--color-surface) 25%,
      var(--color-surface-raised) 50%,
      var(--color-surface) 75%
    );
    background-size: 200% 100%;
    animation: shimmer 1.3s infinite;
  }

  /* Feed */
  .feed-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 32px;
    align-items: start;
  }

  .inline-link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .stars.static {
    margin: 6px 0;
    color: var(--atmo-highlight);
    font-size: 15px;
    letter-spacing: 2px;
  }

  .side {
    position: sticky;
    top: 86px;
    display: grid;
    gap: 14px;
  }

  .card {
    padding: 18px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .card-title {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .hint {
    margin: 10px 0 0;
    color: var(--color-text-muted);
    font-size: 13.5px;
  }

  .side-fav {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    margin-top: 14px;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .side-fav img {
    width: 50px;
    height: 50px;
    border-radius: 50%;
    object-fit: cover;
  }

  .side-fav span {
    display: grid;
  }

  .side-fav i,
  .hot-row i {
    color: var(--color-text-muted);
    font-size: 12px;
    font-style: normal;
  }

  .side-fav b {
    font: 400 19px var(--font-display);
  }

  .side-stats {
    display: flex;
    gap: 20px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--color-border-subtle);
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .hot-row {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    width: 100%;
    margin-top: 12px;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .hot-row img {
    width: 40px;
    height: 40px;
    border-radius: 4px;
    object-fit: cover;
  }

  .hr-t {
    display: grid;
    min-width: 0;
  }

  .hr-t b {
    overflow: hidden;
    font: 400 15px var(--font-display);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Diary */
  .diary-tools {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }

  .diary-search input {
    width: min(220px, 52vw);
    min-height: 38px;
    padding: 8px 11px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-background);
    color: var(--color-text-primary);
    font: inherit;
    font-size: 12px;
  }

  .diary-search input:focus-visible {
    outline: 2px solid var(--atmo-highlight);
    outline-offset: 2px;
  }

  .corner {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 12px;
    margin-bottom: 14px;
  }

  .fav-card,
  .picks-card {
    padding: 20px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .fav-card {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .fav-card img {
    width: 82px;
    height: 82px;
    border-radius: 50%;
    object-fit: cover;
    border: 1px solid var(--atmo-border);
  }

  .fav-card h3 {
    margin: 6px 0 10px;
    font: 400 30px / 1 var(--font-display);
  }

  .pick-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    width: 100%;
    margin-top: 10px;
    padding: 8px 0 0;
    border: 0;
    border-top: 1px solid var(--color-border-subtle);
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .pk-name {
    font: 400 18px var(--font-display);
  }

  .pk-covers {
    display: flex;
    gap: 6px;
  }

  .pk-covers img {
    width: 38px;
    height: 38px;
    border-radius: 4px;
    object-fit: cover;
  }

  .mini-bar {
    display: grid;
    grid-template-columns: 74px 1fr 28px;
    gap: 10px;
    align-items: center;
    font-size: 13px;
  }

  .mini-bar i {
    color: var(--color-text-secondary);
    font: 12px var(--font-mono);
    font-style: normal;
  }

  .mini-bar div {
    height: 6px;
    border-radius: 6px;
    background: var(--color-background);
    overflow: hidden;
  }

  .mini-bar div span {
    display: block;
    height: 100%;
    background: var(--atmo-dominant);
  }

  .mini-bar em {
    color: var(--color-text-secondary);
    font: 12px var(--font-mono);
    font-style: normal;
    text-align: right;
  }

  .entries {
    display: grid;
    gap: 10px;
  }

  .diary-month-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin: 20px 0 2px;
    padding: 0 2px 9px;
    border-bottom: 1px solid var(--color-border);
    color: var(--color-text-primary);
    font: 400 22px var(--font-display);
  }

  .diary-month-heading span {
    color: var(--color-text-muted);
    font: 10px var(--font-mono);
    text-transform: uppercase;
  }

  .entry {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 16px;
    padding: 14px 16px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .entry-cover {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .entry-cover img {
    width: 84px;
    aspect-ratio: 1;
    border-radius: 4px;
    object-fit: cover;
  }

  .entry-artist {
    margin: 4px 0;
    color: var(--color-text-secondary);
    font-size: 14px;
  }

  .entry-review {
    margin: 10px 0;
    color: var(--color-text-secondary);
    font-size: 14.5px;
  }

  .entry-private-note {
    display: grid;
    gap: 4px;
    margin: 10px 0;
    padding-left: 10px;
    border-left: 1px solid var(--atmo-border);
    color: var(--color-text-secondary);
    font-size: 13px;
    white-space: pre-wrap;
  }

  .entry-private-note span {
    color: var(--color-text-muted);
    font: 10px var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .entry-actions {
    display: flex;
    gap: 16px;
  }

  .entry-actions button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font-size: 12.5px;
    cursor: pointer;
  }

  .entry-actions button:hover {
    color: var(--atmo-highlight);
  }

  .app-footer {
    min-height: 64px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .top-link {
    padding: 8px 0;
    border: 0;
    background: transparent;
    color: var(--atmo-highlight);
    font-size: 13px;
    cursor: pointer;
  }

  /* ---------- Editorial platform additions ---------- */
  .eyebrow-dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    margin-right: 8px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 10px currentColor;
    animation: hos-pulse 3s var(--ease-in-out) infinite;
    vertical-align: middle;
  }

  .hero {
    position: relative;
    grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
    align-items: center;
    gap: clamp(24px, 3.4vw, 52px);
    padding: clamp(38px, 5vw, 58px) 0 clamp(40px, 5vw, 58px);
    border-bottom: 0;
  }

  .hero-copy h1 {
    margin-bottom: 14px;
    font-size: clamp(2.8rem, 5.6vw, 5.3rem);
    line-height: 0.94;
    letter-spacing: -0.04em;
    text-wrap: balance;
  }

  .hero-sub {
    max-width: 46ch;
    margin: 0 0 20px;
    color: var(--color-text-secondary);
    font-size: 13px;
    line-height: 1.65;
  }

  .ghost-btn.quiet {
    min-height: 40px;
    padding: 8px 14px;
    border-color: transparent;
    color: var(--color-text-muted);
    font-size: 12px;
  }

  .ghost-btn.quiet:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
  }

  .hero-stats {
    display: flex;
    align-items: stretch;
    gap: 0;
    max-width: 460px;
    margin-top: 26px;
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .hero-stat {
    display: grid;
    gap: 2px;
    flex: 1;
    padding-right: 16px;
  }

  .hero-stat + .hero-stat {
    padding-left: 16px;
    border-left: 1px solid var(--color-border-subtle);
  }

  .hero-stat b {
    font-family: var(--font-display);
    font-size: 1.55rem;
    font-weight: 400;
    line-height: 1;
  }

  .hero-stat span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.06em;
    line-height: 1.3;
    text-transform: uppercase;
  }

  .hero-feature {
    position: relative;
    isolation: isolate;
    min-height: clamp(330px, 34vw, 430px);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 50% 55% at 68% 32%, color-mix(in srgb, var(--atmo-glow) 90%, transparent), transparent 72%),
      linear-gradient(150deg, color-mix(in srgb, var(--color-surface) 64%, transparent), color-mix(in srgb, var(--color-background) 84%, transparent));
    overflow: hidden;
    transition: border-color var(--dur-micro), transform 620ms var(--ease-out);
  }

  .hero-feature:hover {
    border-color: var(--atmo-border);
    transform: translateY(-3px);
  }

  .hero-feature .aura {
    width: min(360px, 80%);
    filter: blur(4px);
  }

  .orbit {
    position: absolute;
    z-index: 0;
    width: min(330px, 72%);
    aspect-ratio: 1;
    border: 1px dashed color-mix(in srgb, var(--atmo-highlight) 24%, transparent);
    border-radius: 50%;
    pointer-events: none;
  }

  .orbit-a {
    transform: rotate(-12deg);
    animation: hos-spin-slow 70s linear infinite;
  }

  .orbit-b {
    width: min(260px, 58%);
    transform: rotate(24deg);
    border-style: solid;
    border-color: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
    animation: hos-spin-slow 50s linear infinite reverse;
  }

  .hero-feature .disc {
    width: min(232px, 58%);
    transform: translateX(38%);
  }

  .hero-feature .feature-cover {
    width: min(236px, 58%);
    margin-right: 15%;
    margin-bottom: 14px;
    border-color: var(--atmo-border);
    box-shadow: 0 30px 64px rgba(0, 0, 0, 0.6);
    transition: transform 700ms var(--ease-out);
  }

  .hero-feature:hover .feature-cover {
    transform: translateY(-5px) rotate(-1deg);
  }

  .feature-sheen {
    position: absolute;
    inset: 0;
    background: linear-gradient(132deg, rgba(255, 255, 255, 0.18), transparent 42%);
    pointer-events: none;
  }

  .feature-caption {
    position: absolute;
    z-index: 3;
    left: 20px;
    bottom: 18px;
    display: grid;
    gap: 2px;
    text-align: left;
    max-width: 62%;
  }

  .feature-kicker {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .feature-kicker i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
  }

  .feature-caption strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: clamp(1.4rem, 1.1rem + 0.9vw, 1.85rem);
    font-weight: 400;
    line-height: 1.02;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .feature-caption > span:last-child {
    color: var(--color-text-muted);
    font-size: 10px;
  }

  .feature-open {
    position: absolute;
    z-index: 3;
    right: 18px;
    bottom: 18px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 7px 11px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface-raised) 82%, transparent);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    backdrop-filter: blur(8px);
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .feature-open i {
    font-style: normal;
    transition: translate 260ms var(--ease-out);
  }

  .hero-feature:hover .feature-open {
    color: var(--atmo-on-accent);
    border-color: var(--atmo-highlight);
    background: var(--atmo-dominant);
  }

  .hero-feature:hover .feature-open i {
    translate: 2px -2px;
  }

  .wishlist-hero-empty {
    min-height: 330px;
    max-width: none;
    justify-content: center;
    padding: clamp(26px, 4vw, 46px);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 70% 60% at 80% 10%, var(--atmo-glow), transparent 68%),
      linear-gradient(140deg, color-mix(in srgb, var(--atmo-dominant) 18%, var(--color-surface)), var(--color-surface));
  }

  .wishlist-hero-empty h3 {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: clamp(1.8rem, 1.4rem + 1.4vw, 2.5rem);
    font-weight: 400;
    line-height: 1.02;
  }

  .wishlist-hero-empty p {
    max-width: 38ch;
    margin: 12px 0 22px;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.65;
  }

  .wishlist-empty-actions {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .platform-marquee {
    margin: 0 calc(-1 * var(--gutter));
    border-top: 1px solid var(--color-border-subtle);
  }

  .platform-rail {
    padding: clamp(30px, 4vw, 46px) 0 clamp(28px, 3.6vw, 42px);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .rail-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .rail-head h2 {
    margin: 9px 0 0;
    font-family: var(--font-display);
    font-size: clamp(1.7rem, 1.4rem + 1.2vw, 2.35rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.02em;
  }

  .rail-head p {
    max-width: 34ch;
    margin: 0 0 3px;
    color: var(--color-text-muted);
    font-size: 11px;
    line-height: 1.55;
  }

  .heading-copy .hos-eyebrow {
    margin-bottom: 9px;
  }

  .section-heading {
    align-items: flex-end;
    margin-bottom: 18px;
  }

  .heading-meta {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }

  .section-heading h2 {
    font-size: clamp(2.1rem, 1.7rem + 2vw, 3.4rem);
  }

  .card-index {
    position: absolute;
    z-index: 2;
    top: 11px;
    left: 12px;
    color: rgba(255, 255, 255, 0.72);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.1em;
    mix-blend-mode: difference;
  }

  .art-overlay i {
    font-style: normal;
  }

  .log-star {
    color: var(--atmo-highlight);
    font-style: normal;
  }

  .empty-state p {
    max-width: 42ch;
    margin: 0 auto 18px;
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  .empty-state-mark {
    display: inline-block;
    margin-bottom: 12px;
    color: var(--atmo-highlight);
    font-size: 22px;
    animation: hos-spin-slow 22s linear infinite;
  }

  .empty-state-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 20px;
    flex-wrap: wrap;
  }

  /* Charts spotlight */
  .chart-spotlight {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.65fr);
    gap: clamp(12px, 2vw, 20px);
    margin: 24px 0 6px;
  }

  .chart-feature {
    position: relative;
    min-height: clamp(230px, 28vw, 320px);
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    overflow: hidden;
    cursor: pointer;
    text-align: left;
    transition: border-color var(--dur-micro), transform 600ms var(--ease-out);
  }

  .chart-feature:hover {
    border-color: var(--atmo-highlight);
    transform: translateY(-3px);
  }

  .chart-feature > img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 900ms var(--ease-out);
  }

  .chart-feature:hover > img {
    transform: scale(1.04);
  }

  .chart-feature-shade {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(90deg, rgba(9, 8, 10, 0.94) 0%, rgba(9, 8, 10, 0.55) 55%, rgba(9, 8, 10, 0.18) 100%),
      linear-gradient(0deg, rgba(9, 8, 10, 0.6), transparent 55%);
  }

  .chart-feature-rank {
    position: absolute;
    top: 16px;
    left: 18px;
    color: var(--atmo-highlight);
    font-family: var(--font-display);
    font-size: 2.4rem;
    line-height: 1;
  }

  .chart-feature-copy {
    position: absolute;
    left: 18px;
    right: 20px;
    bottom: 52px;
    display: grid;
    gap: 4px;
    max-width: 70%;
  }

  .chart-feature-kicker {
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .chart-feature-copy strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: clamp(1.8rem, 1.4rem + 1.6vw, 2.7rem);
    font-weight: 400;
    line-height: 0.98;
    letter-spacing: -0.025em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chart-feature-copy > span:last-child {
    color: rgba(255, 255, 255, 0.7);
    font-size: 11px;
  }

  .chart-feature-action {
    position: absolute;
    left: 18px;
    bottom: 18px;
    color: rgba(255, 255, 255, 0.72);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .chart-pulse {
    display: flex;
    flex-direction: column;
    padding: 18px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 62%, transparent);
    overflow: hidden;
  }

  .pulse-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 14px;
  }

  .pulse-grid span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.04em;
    line-height: 1.35;
    text-transform: uppercase;
  }

  .chart-pulse p {
    margin: 14px 0 0;
    color: var(--color-text-muted);
    font-size: 10px;
    line-height: 1.55;
  }

  .pulse-bars {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 58px;
    margin-top: auto;
    padding-top: 16px;
  }

  .pulse-bars span {
    flex: 1;
    min-height: 6px;
    border-radius: 2px 2px 0 0;
    background: linear-gradient(180deg, var(--atmo-highlight), color-mix(in srgb, var(--atmo-dominant) 55%, transparent));
    opacity: calc(0.35 + var(--i) * 0.045);
    animation: pulse-bar 3.2s var(--ease-in-out) infinite alternate;
    animation-delay: calc(var(--i) * 90ms);
  }

  @keyframes pulse-bar {
    to { transform: scaleY(0.62); opacity: 0.3; }
  }

  /* Feed */
  .feed-hero {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(250px, 0.75fr);
    gap: clamp(22px, 4vw, 56px);
    align-items: end;
    padding: clamp(36px, 5vw, 56px) 0 28px;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .feed-hero h1,
  .diary-hero h1 {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: clamp(2.7rem, 2rem + 3.4vw, 4.8rem);
    font-weight: 400;
    line-height: 0.94;
    letter-spacing: -0.04em;
    color: var(--atmo-headline);
  }

  .feed-hero h1 em,
  .diary-hero h1 em {
    color: var(--atmo-highlight);
    font-style: italic;
  }

  .feed-hero-copy p,
  .diary-hero-copy p {
    max-width: 46ch;
    margin: 14px 0 0;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.68;
  }

  .feed-hero-stats {
    display: flex;
    gap: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 55%, transparent);
    overflow: hidden;
  }

  .feed-hero-stats div {
    flex: 1;
    display: grid;
    gap: 3px;
    padding: 14px 12px;
  }

  .feed-hero-stats div + div {
    border-left: 1px solid var(--color-border-subtle);
  }

  .feed-hero-stats b {
    font-family: var(--font-display);
    font-size: 1.5rem;
    font-weight: 400;
    line-height: 1;
  }

  .feed-hero-stats span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.05em;
    line-height: 1.3;
    text-transform: uppercase;
  }

  .feed-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding: 16px 0;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .feed-toolbar-note {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .feed-layout {
    grid-template-columns: minmax(0, 1fr) 306px;
    gap: clamp(20px, 3vw, 36px);
    padding-top: 24px;
  }

  .timeline {
    position: relative;
    display: grid;
    gap: 26px;
  }

  .timeline-group {
    position: relative;
  }

  .timeline-date {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 10px;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .timeline-date i {
    margin-left: auto;
    color: var(--color-text-muted);
    font-style: normal;
  }

  .timeline-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--atmo-highlight);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 12%, transparent);
  }

  .timeline-items {
    display: grid;
    gap: 7px;
  }

  .timeline-card {
    display: grid;
    grid-template-columns: 78px minmax(0, 1fr) auto;
    align-items: start;
    gap: 14px;
    padding: 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 62%, transparent);
    transition: border-color var(--dur-micro), background var(--dur-micro), transform var(--dur-micro);
  }

  .timeline-card:hover {
    border-color: var(--atmo-border);
    background: var(--color-surface);
    transform: translateX(2px);
  }

  .timeline-art {
    position: relative;
    width: 78px;
    height: 78px;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-xs);
    overflow: hidden;
    background: var(--color-surface-raised);
    cursor: pointer;
  }

  .timeline-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .timeline-type {
    position: absolute;
    left: 4px;
    bottom: 4px;
    padding: 1px 5px;
    border-radius: 3px;
    background: rgba(10, 9, 11, 0.78);
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 6px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .timeline-body {
    min-width: 0;
  }

  .timeline-line {
    display: flex;
    align-items: baseline;
    gap: 10px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .timeline-line time {
    margin-left: auto;
    flex: none;
  }

  .timeline-title {
    display: block;
    margin: 5px 0 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1.35rem;
    font-weight: 400;
    line-height: 1.06;
    text-align: left;
    cursor: pointer;
  }

  .timeline-title:hover {
    color: var(--atmo-highlight);
  }

  .timeline-meta {
    margin: 3px 0 0;
    color: var(--color-text-secondary);
    font-size: 10px;
  }

  .timeline-rating {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 7px;
  }

  .timeline-rating .stars.static {
    margin: 0;
    font-size: 12px;
  }

  .timeline-rating .stars i,
  .entry-rating-row .stars i {
    color: color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    font-style: normal;
  }

  .timeline-mood,
  .entry-mood {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 7px;
    border: 1px solid color-mix(in srgb, var(--mood) 50%, transparent);
    border-radius: var(--radius-pill);
    color: var(--mood);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .timeline-mood i,
  .entry-mood i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--mood);
  }

  .timeline-track {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 8px 0 0;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1rem;
  }

  .timeline-track span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .timeline-review {
    margin: 8px 0 0;
    color: var(--color-text-secondary);
    font-size: 11px;
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .timeline-actions {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 5px;
    padding-top: 2px;
  }

  .timeline-actions button {
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
  }

  .timeline-actions button.muted {
    color: var(--color-text-muted);
  }

  .timeline-actions button:hover {
    color: var(--color-text-primary);
  }

  .feed-empty,
  .diary-empty {
    display: grid;
    grid-template-columns: minmax(200px, 0.8fr) minmax(0, 1.2fr);
    align-items: center;
    gap: clamp(20px, 4vw, 50px);
    padding: clamp(22px, 4vw, 44px);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 50% 70% at 16% 50%, color-mix(in srgb, var(--atmo-glow) 70%, transparent), transparent 72%),
      color-mix(in srgb, var(--color-surface) 46%, transparent);
    overflow: hidden;
  }

  .feed-empty-art,
  .diary-empty-art {
    position: relative;
    min-height: 240px;
    border-radius: 14px;
    overflow: hidden;
  }

  .diary-photo-frame {
    position: absolute;
    inset: 0;
    margin: 0;
    z-index: 1;
    border-radius: inherit;
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
  }

  .diary-photo-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.42;
    filter: saturate(0.85) contrast(1.06);
    transition: transform 720ms var(--ease-out), opacity 420ms var(--ease-out);
  }

  .diary-empty:hover .diary-photo-frame img {
    transform: scale(1.04);
    opacity: 0.56;
  }

  .diary-photo-frame::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, color-mix(in srgb, var(--color-background) 40%, transparent), color-mix(in srgb, var(--color-background) 78%, transparent));
  }

  .feed-fan,
  .diary-fan {
    position: absolute;
    width: 132px;
    aspect-ratio: 1;
    padding: 3px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(10, 9, 11, 0.5);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  }

  .feed-fan img,
  .diary-fan img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .f-0 { left: 4%; top: 8%; transform: rotate(-9deg); z-index: 3; }
  .f-1 { left: 30%; top: 0; transform: rotate(3deg); z-index: 4; }
  .f-2 { left: 16%; top: 37%; transform: rotate(10deg); z-index: 4; }

  .feed-empty-copy h3,
  .diary-empty-copy h3 {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: clamp(1.7rem, 1.4rem + 1.2vw, 2.4rem);
    font-weight: 400;
    line-height: 1.02;
    letter-spacing: -0.02em;
  }

  .feed-empty-copy p,
  .diary-empty-copy p {
    max-width: 44ch;
    margin: 12px 0 0;
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.65;
  }

  .feed-empty-actions {
    display: flex;
    align-items: center;
    gap: 17px;
    flex-wrap: wrap;
    margin-top: 20px;
  }

  .feed-prompts,
  .diary-prompts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 20px;
  }

  .feed-prompts span,
  .diary-prompts span {
    padding: 5px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    color: var(--color-text-muted);
    font-size: 9px;
  }

  .card-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  .card-link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    cursor: pointer;
  }

  .snapshot-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    margin: 14px 0;
  }

  .snapshot-stats div {
    display: grid;
    gap: 2px;
    padding: 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-background) 52%, transparent);
  }

  .snapshot-stats b {
    font-family: var(--font-display);
    font-size: 1.2rem;
    font-weight: 400;
    line-height: 1;
  }

  .snapshot-stats span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    text-transform: uppercase;
  }

  .next-card .hot-row:first-of-type {
    margin-top: 12px;
  }

  /* Diary */
  .diary-hero {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(260px, 0.75fr);
    gap: clamp(22px, 4vw, 56px);
    align-items: end;
    padding: clamp(36px, 5vw, 56px) 0 30px;
  }

  .diary-hero-actions {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-top: 20px;
  }

  .diary-hero-score {
    padding: 18px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background:
      radial-gradient(ellipse 80% 90% at 90% 0%, color-mix(in srgb, var(--atmo-glow) 70%, transparent), transparent 70%),
      color-mix(in srgb, var(--color-surface) 62%, transparent);
  }

  .score-main {
    display: flex;
    align-items: baseline;
    gap: 9px;
    padding-bottom: 13px;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .score-main b {
    font-family: var(--font-display);
    font-size: clamp(2.8rem, 2rem + 2.4vw, 4rem);
    font-weight: 400;
    line-height: 0.9;
    letter-spacing: -0.04em;
  }

  .score-main span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .score-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 13px;
  }

  .score-row span {
    display: grid;
    gap: 2px;
  }

  .score-row b {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.1rem;
    font-weight: 400;
    line-height: 1.05;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .score-row small {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }

  .diary-toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    padding: 13px 0;
    border-top: 1px solid var(--color-border-subtle);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .diary-search {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 190px;
    max-width: 330px;
    padding: 0 11px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 54%, transparent);
    color: var(--atmo-highlight);
  }

  .diary-search input {
    flex: 1;
    min-width: 0;
    padding: 9px 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 11.5px;
  }

  .diary-selects {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }

  .diary-toolbar-count {
    margin-left: auto;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    text-transform: uppercase;
  }

  .diary-overview {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(250px, 0.55fr);
    gap: clamp(12px, 2vw, 20px);
    margin: 22px 0 18px;
  }

  .diary-overview-side {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 10px;
  }

  .diary-mix {
    padding: 14px 16px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 58%, transparent);
  }

  .diary-mix .mini-bar {
    margin-top: 7px;
  }

  .diary .corner {
    gap: 10px;
  }

  .entry {
    grid-template-columns: 108px minmax(0, 1fr);
    gap: 18px;
    padding: 14px;
    border-radius: var(--radius-md);
    transition: border-color var(--dur-micro), background var(--dur-micro);
  }

  .entry:hover {
    border-color: var(--atmo-border);
    background: color-mix(in srgb, var(--color-surface) 84%, transparent);
  }

  .entry-cover {
    position: relative;
    width: 108px;
    flex: none;
    border-radius: var(--radius-xs);
    overflow: hidden;
  }

  .entry-cover img {
    width: 108px;
    aspect-ratio: 1;
    object-fit: cover;
  }

  .entry-day {
    position: absolute;
    left: 6px;
    bottom: 6px;
    display: grid;
    place-items: center;
    min-width: 32px;
    padding: 4px 6px;
    border-radius: 5px;
    background: rgba(10, 9, 11, 0.72);
    color: #fff;
    font-family: var(--font-display);
    font-size: 1.05rem;
    line-height: 0.9;
    backdrop-filter: blur(5px);
  }

  .entry-day i {
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 6px;
    font-style: normal;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .entry-kicker {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
    margin-bottom: 5px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .entry-rating-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 6px 0;
  }

  .entry-rating-row .stars.static {
    margin: 0;
    font-size: 13px;
  }

  .entry-score {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .entry-track {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 7px 0 0;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1.02rem;
  }

  .entry-track span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .diary-empty {
    margin-top: 20px;
  }

  .diary-fan {
    width: 138px;
  }

  .diary-empty-copy .primary-btn {
    margin-top: 22px;
  }

  .app-footer {
    margin-top: auto;
    padding-top: 18px;
  }
  .page { margin-bottom: 28px; }
  .top-link { transition: translate 260ms var(--ease-out), color 180ms; }
  .top-link:hover { translate: 0 -2px; color: var(--color-text-primary); }

  /* Netflix-inspired Top 10 Ranked Horizon Rail */
  .chart-horizon {
    position: relative;
    margin: 22px 0 8px;
    padding-top: 22px;
  }

  .chart-horizon-arc {
    position: absolute;
    top: 0;
    left: 2%;
    right: 2%;
    height: 32px;
    border-top: 2px solid color-mix(in srgb, var(--atmo-highlight) 58%, transparent);
    border-radius: 50% 50% 0 0 / 100% 100% 0 0;
    background: radial-gradient(ellipse 65% 80% at 50% 0%, color-mix(in srgb, var(--atmo-glow) 60%, transparent), transparent 72%);
    pointer-events: none;
  }

  .chart-horizon-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .chart-top-rail {
    display: flex;
    gap: 18px;
    overflow-x: auto;
    padding: 4px 4px 18px;
    scrollbar-width: none;
    scroll-snap-type: x proximity;
  }

  .chart-top-rail::-webkit-scrollbar {
    display: none;
  }

  .top-rank-card {
    position: relative;
    flex: 0 0 182px;
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr);
    grid-template-rows: auto auto;
    align-items: end;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    scroll-snap-align: start;
  }

  .rank-numeral {
    grid-column: 1;
    grid-row: 1;
    z-index: 2;
    margin-right: -20px;
    margin-bottom: -6px;
    font-family: var(--font-display);
    font-size: 5.2rem;
    font-weight: 400;
    line-height: 0.78;
    color: rgba(16, 14, 15, 0.85);
    -webkit-text-stroke: 1.5px color-mix(in srgb, var(--atmo-highlight) 82%, #fff);
    text-shadow: 0 10px 26px rgba(0, 0, 0, 0.75);
    transition: transform var(--dur-micro) var(--ease-out), color var(--dur-micro);
  }

  .rank-sleeve {
    grid-column: 2;
    grid-row: 1;
    aspect-ratio: 1;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--color-surface);
    box-shadow: 0 18px 36px rgba(0, 0, 0, 0.45);
    transition: transform 420ms var(--ease-out), border-color var(--dur-micro);
  }

  .rank-sleeve img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .top-rank-card:hover .rank-sleeve {
    transform: translateY(-5px);
    border-color: var(--atmo-highlight);
  }

  .top-rank-card:hover .rank-numeral {
    transform: translateX(-3px);
    color: var(--atmo-dominant);
  }

  .rank-caption {
    grid-column: 1 / -1;
    grid-row: 2;
    display: grid;
    gap: 2px;
    padding: 9px 0 0 18px;
  }

  .rank-caption strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.05rem;
    font-weight: 400;
    line-height: 1.08;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rank-caption small {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Feed mood filters & differentiated event accents */
  .feed-filters-wrap {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .feed-mood-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .feed-mood-pills button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    cursor: pointer;
    transition: color var(--dur-micro), border-color var(--dur-micro), background var(--dur-micro);
  }

  .feed-mood-pills button i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--mood, var(--atmo-highlight));
  }

  .feed-mood-pills button.on {
    border-color: color-mix(in srgb, var(--mood, var(--atmo-highlight)) 72%, transparent);
    background: color-mix(in srgb, var(--mood, var(--atmo-dominant)) 18%, var(--color-surface));
    color: var(--color-text-primary);
  }

  .timeline-card.type-log {
    border-left: 3px solid var(--card-mood, var(--atmo-dominant));
  }

  .timeline-card.type-special {
    background:
      radial-gradient(ellipse 65% 80% at 100% 0%, color-mix(in srgb, var(--atmo-glow) 36%, transparent), transparent 70%),
      color-mix(in srgb, var(--color-surface) 74%, transparent);
    border-color: var(--atmo-border);
  }

  /* Starter shelf in empty Feed & Diary */
  .starter-shelf {
    margin-top: 24px;
    padding-top: 18px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .starter-label {
    display: block;
    margin-bottom: 11px;
    color: var(--atmo-highlight);
    font-family: var(--font-mono);
    font-size: 8.5px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .starter-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .starter-item {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-background) 55%, transparent);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--dur-micro), transform var(--dur-micro), background var(--dur-micro);
  }

  .starter-item:hover {
    border-color: var(--atmo-highlight);
    background: var(--color-surface);
    transform: translateY(-2px);
  }

  .starter-item img {
    width: 44px;
    height: 44px;
    border-radius: 4px;
    object-fit: cover;
  }

  .starter-item span {
    display: grid;
    min-width: 0;
    gap: 1px;
  }

  .starter-item b {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 0.98rem;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .starter-item small {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: 9.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Diary view switcher, Sleeve Wall & Calendar */
  .diary-view-switch {
    display: inline-flex;
    gap: 3px;
    padding: 3px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 60%, transparent);
  }

  .diary-view-switch button {
    padding: 6px 11px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 11px;
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro);
  }

  .diary-view-switch button.on {
    background: var(--atmo-dominant);
    color: var(--atmo-on-accent);
  }

  .diary-wall {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 14px;
    margin-top: 8px;
  }

  .wall-card {
    position: relative;
    aspect-ratio: 1;
    padding: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--color-surface);
    text-align: left;
    cursor: pointer;
    transition: transform 420ms var(--ease-out), border-color var(--dur-micro), box-shadow 420ms var(--ease-out);
  }

  .wall-card:hover {
    transform: translateY(-4px);
    border-color: var(--atmo-highlight);
    box-shadow: 0 22px 48px rgba(0, 0, 0, 0.44);
  }

  .wall-card img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 700ms var(--ease-out);
  }

  .wall-card:hover img {
    transform: scale(1.05);
  }

  .wall-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, transparent 35%, rgba(9, 8, 10, 0.92) 100%);
  }

  .wall-mood {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--mood);
    box-shadow: 0 0 10px var(--mood);
  }

  .wall-meta {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 10px;
    display: grid;
    gap: 2px;
  }

  .wall-stars {
    color: var(--atmo-highlight);
    font-size: 11px;
    letter-spacing: 1px;
  }

  .wall-meta strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.05rem;
    font-weight: 400;
    line-height: 1.08;
    color: #fff;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wall-meta small {
    overflow: hidden;
    color: rgba(255, 255, 255, 0.7);
    font-size: 9.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .diary-calendar {
    margin-top: 8px;
    padding: 18px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 58%, transparent);
  }

  .calendar-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }

  .calendar-head h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.65rem;
    font-weight: 400;
  }

  .calendar-head span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
    text-transform: uppercase;
  }

  .calendar-weekdays,
  .calendar-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 6px;
  }

  .calendar-weekdays {
    margin-bottom: 6px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.08em;
    text-align: center;
    text-transform: uppercase;
  }

  .cal-cell {
    min-height: 82px;
    padding: 6px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--color-background) 55%, transparent);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .cal-cell.empty {
    border-color: transparent;
    background: transparent;
  }

  .cal-cell.has-entry {
    border-color: var(--atmo-border);
    background: color-mix(in srgb, var(--atmo-secondary) 32%, var(--color-surface));
  }

  .cal-day {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
  }

  .cal-cell.has-entry .cal-day {
    color: var(--atmo-highlight);
  }

  .cal-covers {
    display: flex;
    gap: 4px;
    margin-top: 6px;
  }

  .cal-cover {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 3px;
    overflow: hidden;
    background: var(--color-surface);
    cursor: pointer;
    transition: transform var(--dur-micro);
  }

  .cal-cover:hover {
    transform: scale(1.1);
  }

  .cal-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }

  @media (max-width: 960px) {
    .hero,
    .feed-layout,
    .corner {
      grid-template-columns: 1fr;
    }

    .side {
      position: static;
    }

    .album-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 148px), 1fr)); }
  }

  @media (max-width: 760px) {
    .app-shell {
      padding-bottom: 92px;
    }

    .tr-row {
      grid-template-columns: 28px 52px 1fr 34px auto;
      gap: 10px;
    }

    .tr-genre,
    .tr-sp {
      display: none;
    }

    .chart-fallback-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .album-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px 12px;
    }

    .album-card { max-width: 100%; }

    .chart-fallback-grid {
      grid-template-columns: 1fr;
    }

    .wishlist-hero-empty { min-height: 190px; padding: 20px; }

    .entry {
      grid-template-columns: 68px minmax(0, 1fr);
      gap: 12px;
      padding: 12px;
    }

    .entry-cover img {
      width: 68px;
    }

    .diary-month-heading { margin-top: 14px; font-size: 19px; }
  }

  @media (max-width: 1180px) {
    .chart-spotlight {
      grid-template-columns: minmax(0, 1.2fr) minmax(220px, 0.8fr);
    }

    .diary-overview {
      grid-template-columns: minmax(0, 1.2fr) minmax(230px, 0.8fr);
    }
  }

  @media (max-width: 1020px) {
    .feed-hero,
    .diary-hero {
      grid-template-columns: 1fr;
      align-items: start;
      gap: 24px;
    }

    .feed-hero-stats {
      max-width: 420px;
    }

    .diary-hero-score {
      max-width: 430px;
    }

    .chart-spotlight {
      grid-template-columns: 1fr;
    }

    .chart-pulse {
      min-height: 190px;
    }

    .pulse-bars {
      height: 42px;
    }

    .diary-overview {
      grid-template-columns: 1fr;
    }

    .diary-overview-side {
      grid-template-columns: minmax(0, 1fr) minmax(220px, 0.7fr);
      grid-template-rows: auto;
    }
  }

  @media (max-width: 960px) {
    .hero-feature {
      min-height: 360px;
    }

    .feed-layout {
      grid-template-columns: 1fr;
    }

    .side {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .side .snapshot-card {
      grid-column: 1 / -1;
    }

    .diary-overview-side {
      grid-template-columns: 1fr 1fr;
    }
  }

  @media (max-width: 760px) {
    .hero-stats {
      max-width: none;
    }

    .hero-feature {
      min-height: 300px;
    }

    .feature-caption {
      max-width: 58%;
    }

    .feature-open {
      display: none;
    }

    .platform-rail {
      padding: 28px 0;
    }

    .chart-feature {
      min-height: 220px;
    }

    .feed-toolbar {
      align-items: flex-start;
    }

    .feed-toolbar-note {
      width: 100%;
    }

    .timeline-card {
      grid-template-columns: 64px minmax(0, 1fr);
      gap: 11px;
    }

    .timeline-art {
      width: 64px;
      height: 64px;
    }

    .timeline-actions {
      grid-column: 2;
      flex-direction: row;
      justify-content: flex-start;
      padding-top: 2px;
    }

    .timeline-title {
      font-size: 1.16rem;
    }

    .feed-empty,
    .diary-empty {
      grid-template-columns: 1fr;
    }

    .feed-empty-art,
    .diary-empty-art {
      min-height: 180px;
      max-width: 360px;
    }

    .feed-fan,
    .diary-fan {
      width: 112px;
    }

    .diary-overview-side {
      grid-template-columns: 1fr;
    }

    .diary-toolbar {
      align-items: stretch;
    }

    .diary-search {
      max-width: none;
    }

    .diary-toolbar-count {
      margin-left: 0;
      width: 100%;
    }
  }

  @media (max-width: 600px) {
    .hero {
      padding-top: 26px;
    }

    .hero-actions {
      gap: 8px;
    }

    .hero-stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      width: 100%;
    }

    .hero-stat {
      min-width: 0;
    }

    .hero-stat span {
      font-size: 9px;
      line-height: 1.3;
    }

    .hero-feature {
      width: 100%;
      min-height: 270px;
    }

    .hero-feature .feature-cover {
      width: 52%;
    }

    .feature-caption strong {
      font-size: 1.3rem;
    }

    .feed-hero-stats {
      flex-direction: column;
    }

    .feed-hero-stats div + div {
      border-left: 0;
      border-top: 1px solid var(--color-border-subtle);
    }

    .diary-hero-score {
      padding: 14px;
    }

    .timeline-card {
      padding: 10px;
    }

    .timeline-line {
      flex-wrap: wrap;
    }

    .timeline-line time {
      margin-left: 0;
    }

    .entry {
      grid-template-columns: 88px minmax(0, 1fr);
      gap: 12px;
      padding: 11px;
    }

    .entry-cover,
    .entry-cover img {
      width: 88px;
    }

    .entry-day {
      min-width: 26px;
      font-size: 0.9rem;
    }

    .chart-feature-copy {
      max-width: 82%;
    }

    .chart-feature-copy strong {
      font-size: 1.65rem;
    }

    .diary-fan {
      width: 104px;
    }

    .starter-row {
      grid-template-columns: 1fr;
    }

    .cal-cell {
      min-height: 54px;
      padding: 4px;
    }

    .cal-cover {
      width: 24px;
      height: 24px;
    }
  }

  /* ==========================================================
     Design pass — tactile controls, Activity and Diary rhythm.
     Sits last on purpose: it refines the rules above without
     renaming any class. Mobile overrides are at the end.
     ========================================================== */

  /* ---- 1. One control language: chips, tabs, segments ---- */
  .genre-button,
  .chips button,
  .tr-tabs button,
  .feed-mood-pills button,
  .cal-nav button,
  .timeline-actions button,
  .entry-actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 36px;
    padding: 7px 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--color-text-primary) 6%, transparent);
    color: var(--color-text-secondary);
    font-family: var(--font-sans);
    font-size: 12.5px;
    letter-spacing: 0;
    line-height: 1.1;
    text-transform: none;
    white-space: nowrap;
    cursor: pointer;
    transition:
      color var(--dur-micro) var(--ease-out),
      border-color var(--dur-micro) var(--ease-out),
      background var(--dur-micro) var(--ease-out),
      box-shadow var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .genre-button:hover,
  .chips button:hover,
  .tr-tabs button:hover,
  .feed-mood-pills button:hover,
  .cal-nav button:hover:not(:disabled),
  .timeline-actions button:hover,
  .entry-actions button:hover {
    border-color: var(--atmo-border);
    background: var(--color-surface-raised);
    color: var(--color-text-primary);
    transform: translateY(-1px);
  }

  .genre-button:active,
  .chips button:active,
  .tr-tabs button:active,
  .feed-mood-pills button:active,
  .diary-view-switch button:active,
  .genre-index button:active,
  .cal-nav button:active:not(:disabled),
  .timeline-actions button:active,
  .entry-actions button:active {
    transform: translateY(0) scale(0.97);
    box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.38);
  }

  .genre-button:focus-visible,
  .chips button:focus-visible,
  .tr-tabs button:focus-visible,
  .feed-mood-pills button:focus-visible,
  .diary-view-switch button:focus-visible,
  .genre-index button:focus-visible,
  .cal-nav button:focus-visible,
  .timeline-actions button:focus-visible,
  .entry-actions button:focus-visible,
  .sleeve:focus-visible,
  .sort select:focus-visible {
    outline: 2px solid var(--atmo-highlight);
    outline-offset: 2px;
  }

  .genre-button.chosen,
  .chips button.on,
  .tr-tabs button.on {
    border-color: var(--atmo-highlight);
    background: var(--atmo-dominant);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.16),
      0 8px 20px -10px var(--atmo-glow);
    color: var(--atmo-on-accent);
    font-weight: 500;
  }

  .genre-button.chosen .gc,
  .chips button.on .gc {
    color: inherit;
    opacity: 0.8;
  }

  .cal-nav button:disabled {
    opacity: 0.38;
    cursor: not-allowed;
    box-shadow: none;
  }

  /* Mood filters keep their own colour as the selected state */
  .feed-mood-pills button {
    min-height: 32px;
    padding: 5px 12px;
    font-size: 12px;
  }

  .feed-mood-pills button i {
    width: 7px;
    height: 7px;
    flex: none;
  }

  .feed-mood-pills button.on {
    border-color: var(--mood, var(--atmo-highlight));
    background: color-mix(in srgb, var(--mood, var(--atmo-dominant)) 26%, var(--color-surface));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--mood, var(--atmo-highlight)) 45%, transparent);
    color: var(--color-text-primary);
    font-weight: 500;
  }

  /* Segmented view switch */
  .diary-view-switch {
    gap: 2px;
    padding: 3px;
    border-color: var(--color-border);
    background: color-mix(in srgb, var(--color-background) 60%, var(--color-surface));
    box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.3);
  }

  .diary-view-switch button {
    min-height: 32px;
    padding: 6px 14px;
    font-size: 12.5px;
    transition:
      background var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out),
      box-shadow var(--dur-micro) var(--ease-out);
  }

  .diary-view-switch button:hover {
    color: var(--color-text-primary);
    background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
  }

  .diary-view-switch button.on {
    background: var(--atmo-dominant);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 4px 12px -6px rgba(0, 0, 0, 0.6);
    color: var(--atmo-on-accent);
    font-weight: 500;
  }

  /* Small row actions */
  .timeline-actions button,
  .entry-actions button {
    min-height: 32px;
    padding: 5px 12px;
    font-size: 12px;
    color: var(--color-text-primary);
  }

  .timeline-actions button.muted,
  .entry-actions button:last-child {
    border-color: var(--color-border-subtle);
    background: transparent;
    box-shadow: none;
    color: var(--color-text-muted);
  }

  .entry-actions {
    gap: 8px;
    margin-top: 14px;
  }

  /* Selects */
  .sort {
    gap: 9px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .sort select {
    appearance: none;
    -webkit-appearance: none;
    min-height: 36px;
    padding: 7px 34px 7px 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background-color: color-mix(in srgb, var(--color-surface) 72%, transparent);
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path d='M1 1l4 4 4-4' fill='none' stroke='%23c1b4aa' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/></svg>");
    background-repeat: no-repeat;
    background-position: right 13px center;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--color-text-primary) 6%, transparent);
    color: var(--color-text-primary);
    font-family: var(--font-sans);
    font-size: 12.5px;
    letter-spacing: 0;
    text-transform: none;
    cursor: pointer;
    transition:
      border-color var(--dur-micro) var(--ease-out),
      background-color var(--dur-micro) var(--ease-out);
  }

  .sort select:hover {
    border-color: var(--atmo-border);
    background-color: var(--color-surface-raised);
  }

  .sort select option {
    background: var(--color-surface-raised);
    color: var(--color-text-primary);
  }

  /* Search fields */
  .search-field,
  .diary-search {
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-background) 55%, var(--color-surface));
    box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.28);
    transition:
      border-color var(--dur-micro) var(--ease-out),
      box-shadow var(--dur-micro) var(--ease-out);
  }

  .search-field:hover,
  .diary-search:hover {
    border-color: var(--color-border-strong);
  }

  .search-field:focus-within,
  .diary-search:focus-within {
    border-color: var(--atmo-highlight);
    box-shadow:
      inset 0 1px 4px rgba(0, 0, 0, 0.28),
      0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 22%, transparent);
  }

  .search-field input,
  .diary-search input {
    font-size: 13px;
  }

  .clear-button {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    flex: none;
    border-radius: 50%;
    line-height: 1;
    transition: background var(--dur-micro) var(--ease-out), color var(--dur-micro) var(--ease-out);
  }

  .clear-button:hover {
    background: color-mix(in srgb, var(--color-text-primary) 10%, transparent);
    color: var(--color-text-primary);
  }

  /* ---- 2. Catalog: filter panel and genre index ---- */
  .filter-bar {
    gap: 12px 18px;
    padding: 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 48%, transparent);
  }

  .genre-list {
    flex: 1;
    min-width: 0;
  }

  .gc {
    margin-left: 0;
    font-size: 10.5px;
  }

  .result-count {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .genre-index {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    margin: 0 calc(-1 * var(--gutter));
    padding: 0 var(--gutter);
    border-top: 1px solid var(--color-border-subtle);
    border-bottom: 1px solid var(--color-border-subtle);
    background: color-mix(in srgb, var(--color-surface) 38%, transparent);
  }

  .genre-index-label {
    display: flex;
    align-items: center;
    padding: 0 22px 0 0;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .genre-index button {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex: 1 1 150px;
    gap: 12px;
    min-height: 58px;
    padding: 14px 18px;
    border: 0;
    border-left: 1px solid var(--color-border-subtle);
    background: transparent;
    color: var(--color-text-secondary);
    text-align: left;
    cursor: pointer;
    transition:
      background var(--dur-micro) var(--ease-out),
      color var(--dur-micro) var(--ease-out),
      transform var(--dur-micro) var(--ease-out);
  }

  .genre-index button em {
    font-family: var(--font-display);
    font-size: clamp(1.15rem, 1rem + 0.6vw, 1.5rem);
    font-style: italic;
    line-height: 1;
    color: var(--atmo-headline);
  }

  .genre-index button span {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .genre-index button:hover {
    background: color-mix(in srgb, var(--atmo-dominant) 12%, transparent);
  }

  .genre-index button.on {
    background: color-mix(in srgb, var(--atmo-dominant) 24%, transparent);
    box-shadow: inset 0 -2px 0 var(--atmo-highlight);
  }

  .genre-index button.on span {
    color: var(--atmo-highlight);
  }

  /* ---- 3. Shared: readable metadata, view change ---- */
  .feed-toolbar-note,
  .diary-chapter span,
  .feed-hero-stats span,
  .score-main span,
  .score-row small,
  .calendar-weekdays,
  .cal-day,
  .timeline-type {
    font-size: 10px;
  }

  .feed-hero-copy p,
  .diary-hero-copy p {
    font-size: var(--text-sm);
  }

  .view-swap {
    animation: view-in var(--dur-base) var(--ease-out) both;
  }

  @keyframes view-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }

  /* ---- 4. Activity ---- */
  .feed-hero-side {
    display: grid;
    gap: 10px;
    min-width: 0;
  }

  .week-chart {
    padding: 16px 18px 14px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background:
      radial-gradient(ellipse 80% 90% at 92% 0%, color-mix(in srgb, var(--atmo-glow) 60%, transparent), transparent 70%),
      color-mix(in srgb, var(--color-surface) 62%, transparent);
  }

  .week-chart-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }

  .week-chart-head span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .week-chart-head b {
    font-family: var(--font-display);
    font-size: 1.35rem;
    font-weight: 400;
    line-height: 1;
    color: var(--atmo-headline);
  }

  .week-bars {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 8px;
    align-items: end;
  }

  .week-day {
    display: grid;
    grid-template-rows: 14px 64px auto;
    gap: 5px;
    justify-items: center;
  }

  .week-day em {
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 10px;
    font-style: normal;
    line-height: 14px;
  }

  .week-day i {
    align-self: end;
    width: 100%;
    max-width: 30px;
    height: 64px;
    border-radius: 5px 5px 2px 2px;
    background: color-mix(in srgb, var(--color-text-primary) 10%, transparent);
    transform: scaleY(var(--h, 0.05));
    transform-origin: bottom;
    animation: bar-rise var(--dur-accent) var(--ease-out) calc(var(--d, 0) * 45ms) both;
  }

  .week-day.has i {
    background: linear-gradient(180deg, var(--atmo-highlight), var(--atmo-dominant));
  }

  .week-day small {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .week-day.today small {
    color: var(--atmo-highlight);
  }

  @keyframes bar-rise {
    from {
      transform: scaleY(0.05);
    }
  }

  .feed-hero-stats b {
    font-size: 1.7rem;
  }

  /* Timeline spine: one rail, a marker per day */
  .timeline {
    gap: 34px;
  }

  .timeline-group {
    padding-left: 28px;
  }

  .timeline-group::before {
    content: '';
    position: absolute;
    top: 16px;
    bottom: -34px;
    left: 5px;
    width: 1px;
    background: linear-gradient(180deg, var(--atmo-border), var(--color-border-subtle));
  }

  .timeline-group:last-child::before {
    bottom: 0;
  }

  .timeline-date {
    position: relative;
    align-items: baseline;
    margin-bottom: 14px;
    font-size: 10px;
  }

  .timeline-date > span:nth-child(2) {
    color: var(--atmo-headline);
    font-family: var(--font-display);
    font-size: clamp(1.3rem, 1.1rem + 0.6vw, 1.7rem);
    letter-spacing: -0.015em;
    line-height: 1;
    text-transform: none;
  }

  .timeline-dot {
    position: absolute;
    top: 50%;
    left: -28px;
    width: 11px;
    height: 11px;
    border: 2px solid var(--color-background);
    transform: translateY(-50%);
    box-shadow: 0 0 0 1px var(--atmo-highlight);
  }

  .timeline-items {
    gap: 8px;
  }

  .timeline-card.type-pick {
    border-left: 3px solid color-mix(in srgb, var(--atmo-highlight) 55%, var(--color-border));
  }

  .timeline-card.type-special {
    border-left: 3px solid var(--atmo-highlight);
  }

  .timeline-line {
    font-size: 12px;
  }

  .timeline-actions {
    gap: 6px;
  }

  /* ---- 5. Diary ---- */
  .diary-hero-side {
    display: grid;
    gap: 18px;
    min-width: 0;
  }

  /* Latest logged sleeves, overlapped like a stack pulled from a shelf */
  .sleeve-stack {
    display: flex;
    justify-content: flex-end;
    padding: 10px 6px 4px 30px;
  }

  .sleeve {
    position: relative;
    z-index: calc(10 - var(--i, 0));
    flex: 0 1 clamp(84px, 9vw, 132px);
    aspect-ratio: 1;
    min-width: 0;
    margin-left: -26px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--color-text-primary) 18%, transparent);
    border-radius: var(--radius-xs);
    overflow: hidden;
    background: var(--color-surface);
    box-shadow: -10px 14px 30px rgba(0, 0, 0, 0.45);
    cursor: pointer;
    transform: rotate(calc((var(--i, 0) - (var(--n, 1) - 1) / 2) * 2.4deg));
    animation: sleeve-in var(--dur-accent) var(--ease-out) calc(var(--i, 0) * 70ms) both;
    transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out);
  }

  .sleeve img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .sleeve-tag {
    position: absolute;
    right: 5px;
    bottom: 5px;
    padding: 3px 6px;
    border-radius: 4px;
    background: rgba(10, 9, 11, 0.74);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.03em;
  }

  .sleeve:hover,
  .sleeve:focus-visible {
    z-index: 20;
    transform: translateY(-8px) rotate(0deg);
    box-shadow: 0 22px 44px rgba(0, 0, 0, 0.55);
  }

  @keyframes sleeve-in {
    from {
      opacity: 0;
      transform: translateX(28px) rotate(0deg);
    }
  }

  .diary-chapter {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 14px;
    margin: 34px 0 12px;
  }

  .diary-chapter h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 400;
    letter-spacing: -0.03em;
    line-height: 1;
    color: var(--atmo-headline);
  }

  .diary-chapter span {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .diary-toolbar {
    margin-bottom: 8px;
    padding: 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--color-surface) 48%, transparent);
  }

  .diary-view-switch {
    margin-left: auto;
  }

  /* Timeline view: journal rows instead of boxed cards */
  .entries {
    gap: 0;
  }

  .diary-month-heading {
    margin: 36px 0 0;
    padding: 0 0 12px;
    font-size: clamp(1.7rem, 1.35rem + 1.5vw, 2.6rem);
    letter-spacing: -0.03em;
    line-height: 1;
    color: var(--atmo-headline);
  }

  .diary-month-heading span {
    color: var(--atmo-highlight);
    font-size: 10px;
    letter-spacing: 0.12em;
  }

  .entry {
    grid-template-columns: 132px minmax(0, 1fr);
    gap: clamp(16px, 2.4vw, 30px);
    padding: 22px 0;
    border: 0;
    border-bottom: 1px solid var(--color-border-subtle);
    border-radius: 0;
    background: transparent;
  }

  .entry:hover {
    border-color: var(--atmo-border);
    background: transparent;
  }

  .entry-cover {
    width: 132px;
    align-self: start;
    box-shadow: var(--shadow-soft);
    transition: transform var(--dur-base) var(--ease-out);
  }

  .entry-cover img {
    width: 132px;
  }

  .entry:hover .entry-cover,
  .entry-cover:focus-visible {
    transform: translateY(-3px) rotate(-1.2deg);
  }

  .entry .title-line h3 {
    font-size: clamp(1.5rem, 1.2rem + 1vw, 2.1rem);
    letter-spacing: -0.02em;
    line-height: 1.05;
  }

  .entry-review {
    max-width: 62ch;
    padding-left: 14px;
    border-left: 2px solid var(--atmo-border);
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1.15rem;
    line-height: 1.45;
  }

  /* Sleeve wall: five-star records take a double tile */
  .diary-wall {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    grid-auto-flow: dense;
    gap: 10px;
  }

  .wall-card {
    border-radius: var(--radius-sm);
  }

  .wall-card.big {
    grid-column: span 2;
    grid-row: span 2;
  }

  .wall-card.big .wall-meta {
    left: 18px;
    right: 18px;
    bottom: 16px;
    gap: 4px;
  }

  .wall-card.big .wall-meta strong {
    font-size: clamp(1.5rem, 1.2rem + 1vw, 2.1rem);
    white-space: normal;
  }

  .wall-card.big .wall-stars {
    font-size: 14px;
  }

  .wall-meta small {
    font-size: 11px;
  }

  .wall-mood {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    width: auto;
    height: auto;
    padding: 3px 8px;
    border-radius: var(--radius-pill);
    background: rgba(10, 9, 11, 0.7);
    box-shadow: none;
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .wall-mood i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--mood);
  }

  /* Calendar: month summary and stepping */
  .calendar-head {
    align-items: center;
    margin-bottom: 18px;
  }

  .calendar-head h3 {
    font-size: clamp(1.7rem, 1.35rem + 1.5vw, 2.6rem);
    letter-spacing: -0.03em;
    line-height: 1;
    color: var(--atmo-headline);
  }

  .calendar-title p {
    margin: 8px 0 0;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 10.5px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .cal-nav {
    display: flex;
    gap: 6px;
  }

  .cal-cell.today {
    border-color: var(--color-border-strong);
  }

  .cal-cell.today .cal-day {
    color: var(--color-text-primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .cal-covers {
    align-items: center;
  }

  .cal-more {
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 400;
  }

  .cal-cover:focus-visible {
    outline: 2px solid var(--atmo-highlight);
    outline-offset: 2px;
  }

  /* ---- 6. Responsive overrides for this pass ---- */
  @media (max-width: 1020px) {
    .feed-hero-side,
    .diary-hero-side {
      max-width: 520px;
    }

    .sleeve-stack {
      justify-content: flex-start;
    }
  }

  @media (max-width: 760px) {
    .search-field {
      width: 100%;
    }

    .genre-index {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      padding: 0;
    }

    .genre-index-label {
      grid-column: 1 / -1;
      padding: 12px var(--gutter) 10px;
    }

    .genre-index button {
      padding: 12px var(--gutter);
      border-top: 1px solid var(--color-border-subtle);
    }

    .genre-index button:nth-of-type(odd) {
      border-left: 0;
    }

    .diary-view-switch {
      width: 100%;
      margin-left: 0;
    }

    .diary-view-switch button {
      flex: 1;
    }

    .calendar-head {
      align-items: flex-start;
    }
  }

  @media (max-width: 600px) {
    .entry {
      grid-template-columns: 84px minmax(0, 1fr);
      gap: 14px;
      padding: 16px 0;
    }

    .entry-cover,
    .entry-cover img {
      width: 84px;
    }

    .diary-month-heading {
      margin-top: 26px;
    }

    .timeline-group {
      padding-left: 22px;
    }

    .timeline-dot {
      left: -22px;
    }

    .timeline-actions {
      flex-direction: row;
      flex-wrap: wrap;
      align-items: center;
    }

    .week-bars {
      gap: 5px;
    }

    .sleeve {
      flex-basis: 76px;
      margin-left: -20px;
    }

    .sleeve-stack {
      padding-left: 24px;
    }
  }

  @media (max-width: 360px) {
    .wall-card.big {
      grid-column: span 1;
      grid-row: span 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .view-swap,
    .sleeve,
    .week-day i {
      animation: none;
    }

    .sleeve:hover,
    .sleeve:focus-visible,
    .entry:hover .entry-cover,
    .entry-cover:focus-visible {
      transform: none;
    }
  }

  /* ---- Design pass 2: activity trail and diary highlights ---- */
  .feed-trail {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: clamp(22px, 3vw, 46px);
    margin-top: clamp(28px, 4vw, 52px);
    padding-top: clamp(22px, 3vw, 34px);
    border-top: 1px solid var(--color-border-subtle);
  }

  .trail-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .trail-count {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .trail-row {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
    gap: 18px 14px;
  }

  .trail-artist {
    display: grid;
    gap: 4px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
  }

  .trail-art {
    display: grid;
    place-items: center;
    width: 100%;
    aspect-ratio: 1;
    margin-bottom: 6px;
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--atmo-highlight);
    font-family: var(--font-display);
    font-size: 2rem;
    transition: border-color 300ms var(--ease-out), transform 560ms cubic-bezier(0.22, 1.18, 0.36, 1);
  }

  .trail-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: saturate(0.85);
    transition: transform 700ms var(--ease-out), filter 300ms var(--ease-out);
  }

  .trail-artist:hover .trail-art,
  .trail-artist:focus-visible .trail-art {
    border-color: var(--atmo-highlight);
    transform: translateY(-4px);
  }

  .trail-artist:hover img {
    filter: none;
    transform: scale(1.08);
  }

  .trail-artist strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.05rem;
    font-weight: 400;
    line-height: 1.15;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .trail-artist small,
  .mark-meta,
  .mark-label {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .trail-marks ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .trail-marks li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 12px;
    align-items: baseline;
    padding: 12px 0;
    border-top: 1px solid var(--color-border-subtle);
  }

  .trail-marks li:first-child {
    border-top: 0;
    padding-top: 0;
  }

  .mark-label {
    grid-column: 1 / -1;
    color: var(--atmo-highlight);
  }

  .mark-value {
    overflow: hidden;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    font-family: var(--font-display);
    font-size: 1.25rem;
    line-height: 1.15;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button.mark-value {
    cursor: pointer;
  }

  button.mark-value:hover {
    color: var(--atmo-highlight);
  }

  .diary-highlights {
    margin: clamp(22px, 3vw, 40px) 0;
    padding: clamp(20px, 2.6vw, 34px) 0;
    border-top: 1px solid var(--color-border-subtle);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .highlights-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 22px;
  }

  .highlights-head h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.7rem, 1.4rem + 1.2vw, 2.5rem);
    font-weight: 400;
    line-height: 1;
    letter-spacing: -0.025em;
  }

  .highlights-head h2 em {
    color: var(--atmo-highlight);
  }

  .highlights-head > span,
  .hl-label {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .highlights-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.8fr) minmax(0, 1fr);
    gap: clamp(20px, 3vw, 44px);
  }

  .hl-block {
    min-width: 0;
  }

  .hl-block + .hl-block {
    padding-left: clamp(20px, 3vw, 44px);
    border-left: 1px solid var(--color-border-subtle);
  }

  .hl-label {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
  }

  .hl-label i {
    color: var(--atmo-highlight);
    font-style: normal;
  }

  .hl-empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: 12.5px;
  }

  .hl-wall {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .hl-wall button {
    position: relative;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
  }

  .hl-wall img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--radius-xs);
    box-shadow: 0 14px 30px rgba(0, 0, 0, 0.4);
    transition: transform 560ms cubic-bezier(0.22, 1.18, 0.36, 1), box-shadow 560ms var(--ease-out);
  }

  .hl-wall button:hover img,
  .hl-wall button:focus-visible img {
    transform: translateY(-6px) scale(1.03);
    box-shadow: 0 26px 44px rgba(0, 0, 0, 0.55);
  }

  .hl-wall span {
    display: grid;
    gap: 1px;
    margin-top: 8px;
  }

  .hl-wall b,
  .hl-wall small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hl-wall b {
    font-size: 12.5px;
    font-weight: 550;
  }

  .hl-wall small {
    color: var(--color-text-muted);
    font-size: 11px;
  }

  .hl-artist {
    display: grid;
    gap: 4px;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
  }

  .hl-fan {
    position: relative;
    display: block;
    height: clamp(120px, 12vw, 160px);
    margin-bottom: 12px;
  }

  .hl-fan img {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 86%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--radius-xs);
    box-shadow: 0 16px 34px rgba(0, 0, 0, 0.5);
    transform-origin: bottom left;
    transition: transform 620ms cubic-bezier(0.22, 1.18, 0.36, 1);
  }

  .hl-fan-0 { z-index: 3; }
  .hl-fan-1 { z-index: 2; transform: translateX(22%) rotate(7deg); }
  .hl-fan-2 { z-index: 1; transform: translateX(42%) rotate(14deg); }

  .hl-artist:hover .hl-fan-1 { transform: translateX(34%) rotate(10deg); }
  .hl-artist:hover .hl-fan-2 { transform: translateX(64%) rotate(20deg); }

  .hl-artist strong {
    font-family: var(--font-display);
    font-size: clamp(1.5rem, 1.2rem + 1vw, 2.1rem);
    font-weight: 400;
    line-height: 1.05;
    letter-spacing: -0.02em;
  }

  .hl-artist small,
  .hl-logged small {
    color: var(--color-text-muted);
    font-size: 11.5px;
  }

  .hl-logged ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .hl-logged li + li {
    border-top: 1px solid var(--color-border-subtle);
  }

  .hl-logged button {
    display: grid;
    grid-template-columns: 22px 38px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 9px 0;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: color 200ms var(--ease-out);
  }

  .hl-logged button:hover {
    color: var(--atmo-highlight);
  }

  .hl-logged i {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    font-style: normal;
  }

  .hl-logged img {
    width: 38px;
    height: 38px;
    object-fit: cover;
    border-radius: 4px;
  }

  .hl-logged strong {
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.1rem;
    font-weight: 400;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    .feed-trail,
    .highlights-grid {
      grid-template-columns: 1fr;
    }

    .hl-block + .hl-block {
      padding: 20px 0 0;
      border-left: 0;
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  @media (max-width: 520px) {
    .hl-wall {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  /* ---- Design pass 3: page transition, compact vinyl, charts, spacing ---- */
  .page-enter {
    animation: page-in 540ms var(--ease-out) both;
  }

  @keyframes page-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.996);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  /* Opening sleeve + vinyl */
  .hero {
    padding: clamp(24px, 3.2vw, 38px) 0 clamp(26px, 3.4vw, 40px);
  }

  .hero-copy h1 {
    margin-bottom: 22px;
  }

  .hero-feature {
    min-height: 0;
    aspect-ratio: 1 / 0.9;
    perspective: 900px;
    border-radius: var(--radius-lg);
  }

  .hero-feature:hover {
    transform: none;
  }

  .hero-feature .orbit {
    width: min(300px, 76%);
    margin-bottom: 40px;
  }

  .hero-feature .orbit-b {
    width: min(236px, 60%);
  }

  .hero-feature .aura {
    width: min(300px, 78%);
    margin-bottom: 40px;
  }

  .hero-feature .feature-cover {
    width: min(204px, 52%);
    margin-right: 18%;
    margin-bottom: 40px;
    transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
    transition: transform 700ms var(--ease-out), box-shadow 700ms var(--ease-out);
    box-shadow: 0 26px 54px rgba(0, 0, 0, 0.62), 14px 0 26px -10px rgba(0, 0, 0, 0.7);
  }

  .hero-feature:hover .feature-cover {
    transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translate3d(-8px, -4px, 26px);
  }

  .hero-feature .feature-sheen {
    background: radial-gradient(circle at var(--mx, 24%) var(--my, 12%), rgba(255, 255, 255, 0.22), transparent 52%);
  }

  .disc-wrap {
    position: absolute;
    z-index: 0;
    width: min(198px, 50%);
    aspect-ratio: 1;
    margin-bottom: 40px;
    border-radius: 50%;
    transform: translateX(46%) rotateX(calc(var(--rx, 0deg) * 0.6)) rotateY(calc(var(--ry, 0deg) * 0.6));
    transition: transform 900ms cubic-bezier(0.3, 1.2, 0.5, 1);
    box-shadow:
      0 20px 44px rgba(0, 0, 0, 0.6),
      0 0 0 1px rgba(255, 255, 255, 0.05);
  }

  .hero-feature:hover .disc-wrap {
    transform: translateX(60%) rotateX(calc(var(--rx, 0deg) * 0.6)) rotateY(calc(var(--ry, 0deg) * 0.6));
  }

  .hero-feature .disc-wrap .disc {
    position: absolute;
    inset: 0;
    width: auto;
    transform: none;
    animation: hos-spin-slow 14s linear infinite;
    background:
      radial-gradient(circle, transparent 0 34.5%, rgba(0, 0, 0, 0.6) 35% 36.2%, transparent 36.8%),
      radial-gradient(circle, transparent 0 55%, rgba(255, 255, 255, 0.045) 55.4% 56.2%, transparent 56.6%),
      radial-gradient(circle, transparent 0 76%, rgba(255, 255, 255, 0.04) 76.4% 77.2%, transparent 77.6%),
      radial-gradient(circle, transparent 0 96%, rgba(255, 255, 255, 0.07) 97% 100%),
      repeating-radial-gradient(circle, #090808 0 1px, #1d1a19 1.5px 2.7px);
  }

  .hero-feature .disc-wrap .disc::after {
    inset: 33%;
    background:
      radial-gradient(circle, var(--color-background) 0 9%, rgba(0, 0, 0, 0.35) 9.5% 12%, transparent 12.5%),
      conic-gradient(
        from 0deg,
        var(--atmo-dominant),
        color-mix(in srgb, var(--atmo-highlight) 78%, var(--atmo-dominant)) 22%,
        var(--atmo-dominant) 46%,
        color-mix(in srgb, var(--atmo-secondary) 46%, var(--atmo-dominant)) 72%,
        var(--atmo-dominant)
      );
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.45), 0 0 0 3px rgba(0, 0, 0, 0.35);
  }

  .disc-sheen {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: conic-gradient(
      from 28deg,
      transparent 0 7%,
      rgba(255, 255, 255, 0.2) 12%,
      transparent 18% 49%,
      rgba(255, 255, 255, 0.12) 57%,
      transparent 65% 100%
    );
    mask-image: radial-gradient(circle, transparent 0 33%, #000 34%);
    box-shadow: inset 0 -8px 16px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }

  @media (min-width: 961px) {
    .hero {
      grid-template-columns: minmax(0, 1fr) clamp(300px, 31vw, 392px);
    }
  }

  @media (max-width: 960px) {
    .hero-feature {
      width: min(100%, 400px);
      justify-self: center;
    }
  }

  /* Charts */
  .pulse-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .pulse-genres {
    display: grid;
    align-content: center;
    flex: 1;
    gap: 13px;
    margin: 18px 0 2px;
    padding: 0;
    list-style: none;
  }

  .pulse-genres li {
    position: relative;
    display: grid;
    grid-template-columns: minmax(74px, 0.8fr) minmax(0, 1.4fr) 22px;
    align-items: center;
    gap: 12px;
    font-size: 12px;
    color: var(--color-text-secondary);
    transition: color var(--dur-micro) var(--ease-out);
  }

  .pg-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pg-track {
    height: 5px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-text-primary) 7%, transparent);
    overflow: hidden;
  }

  .pg-track i {
    display: block;
    width: var(--w);
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--atmo-dominant), var(--atmo-highlight));
    transform-origin: left;
    animation: pg-grow 900ms var(--ease-out) both;
    animation-delay: calc(var(--i) * 80ms + 160ms);
  }

  @keyframes pg-grow {
    from {
      transform: scaleX(0);
    }
  }

  .pulse-genres b {
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .pulse-genres li::after {
    content: attr(data-tip);
    position: absolute;
    right: 0;
    bottom: calc(100% + 4px);
    padding: 4px 8px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-xs);
    background: var(--color-surface-raised);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.04em;
    white-space: nowrap;
    opacity: 0;
    transform: translateY(4px);
    pointer-events: none;
    transition: opacity 180ms var(--ease-out), transform 260ms var(--ease-out);
    z-index: 2;
  }

  .pulse-genres li:hover {
    color: var(--color-text-primary);
  }

  .pulse-genres li:hover::after {
    opacity: 1;
    transform: none;
  }

  .chart-feature img {
    transition: transform 1400ms var(--ease-out);
  }

  .chart-feature:hover img {
    transform: scale(1.04);
  }

  .tr-rows {
    gap: 0;
    border-top: 1px solid var(--color-border-subtle);
  }

  .tr-row {
    position: relative;
    padding: 9px 12px;
    border: 0;
    border-bottom: 1px solid var(--color-border-subtle);
    border-radius: 0;
    background: transparent;
    transition: background 240ms var(--ease-out), padding-left 420ms var(--ease-out);
  }

  .tr-row::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 2px;
    background: var(--atmo-highlight);
    transform: scaleY(0);
    transition: transform 420ms var(--ease-out);
  }

  .tr-row:hover,
  .tr-row:focus-within {
    padding-left: 18px;
    background: color-mix(in srgb, var(--color-surface) 86%, transparent);
  }

  .tr-row:hover::before,
  .tr-row:focus-within::before {
    transform: scaleY(1);
  }

  .tr-row .tr-cover img {
    width: 52px;
    height: 52px;
    transition: transform 520ms var(--ease-out);
  }

  .tr-row:hover .tr-cover img {
    transform: scale(1.06);
  }

  .tr-row .tr-rank {
    font-size: 20px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
    transition: color 240ms var(--ease-out);
  }

  .tr-row:hover .tr-rank {
    color: var(--atmo-highlight);
  }

  .tr-row .tr-info b {
    font-family: var(--font-sans);
    font-size: 14px;
    font-weight: 550;
    letter-spacing: -0.012em;
    line-height: 1.3;
  }

  .tr-row .tr-genre {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .rank-caption strong {
    font-family: var(--font-sans);
    font-size: 13px;
    font-weight: 550;
    letter-spacing: -0.012em;
  }

  .top-rank-card .rank-sleeve {
    transition: transform 620ms cubic-bezier(0.3, 1.3, 0.5, 1), box-shadow 620ms var(--ease-out);
  }

  .top-rank-card:hover .rank-sleeve,
  .top-rank-card:focus-visible .rank-sleeve {
    transform: translateY(-8px) rotate(-1.2deg);
    box-shadow: 0 24px 44px rgba(0, 0, 0, 0.55);
  }

  .tr-source select {
    appearance: none;
    padding: 7px 30px 7px 13px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background:
      linear-gradient(45deg, transparent 50%, var(--color-text-secondary) 50%) calc(100% - 16px) 52% / 5px 5px no-repeat,
      linear-gradient(-45deg, transparent 50%, var(--color-text-secondary) 50%) calc(100% - 11px) 52% / 5px 5px no-repeat,
      color-mix(in srgb, var(--color-surface) 80%, transparent);
    color: var(--color-text-primary);
    font: 500 12px var(--font-sans);
    transition: border-color var(--dur-micro) var(--ease-out);
  }

  .tr-source select:hover {
    border-color: var(--atmo-border);
  }

  /* Activity, Diary, Saved: tighter vertical rhythm */
  .collection.feed-page,
  .collection.diary {
    padding-top: 10px;
  }

  .feed-hero,
  .diary-hero {
    align-items: center;
    padding: clamp(18px, 2.6vw, 30px) 0 22px;
  }

  .feed-layout .timeline {
    align-self: start;
    align-content: start;
    gap: 18px;
  }

  .diary-highlights {
    margin-top: 4px;
  }

  .diary-overview {
    margin: 14px 0;
  }

  .search-catalog-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid var(--atmo-border);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--atmo-dominant) 22%, var(--color-surface));
    color: var(--color-text-primary);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    transition: transform var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), background var(--dur-micro) var(--ease-out);
  }

  .search-catalog-btn:hover {
    transform: translateY(-2px);
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 38%, var(--color-surface));
  }

  .search-catalog-btn:focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }

  .hero {
    gap: clamp(22px, 3vw, 34px);
    padding-block: 36px 34px;
  }

  .hero-copy h1 {
    max-width: 12ch;
    font-size: clamp(2.65rem, 4.5vw, 4.6rem);
    line-height: .94;
    text-wrap: balance;
  }

  .diary-chapter { margin-top: 26px; }
  .diary-overview { margin: 12px 0; }

  .diary-visual-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .diary-visual-card {
    position: relative;
    display: flex;
    align-items: end;
    min-width: 0;
    min-height: 116px;
    overflow: hidden;
    padding: 11px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 10px;
    background: var(--color-surface);
    color: #f5f8fa;
    text-align: left;
    cursor: pointer;
    isolation: isolate;
    transition: transform 220ms var(--ease-out), border-color 220ms var(--ease-out), box-shadow 220ms var(--ease-out);
  }

  .diary-visual-card img,
  .diary-visual-shade { position: absolute; z-index: -2; inset: 0; width: 100%; height: 100%; }
  .diary-visual-card img { object-fit: cover; transition: transform 420ms var(--ease-out), filter 420ms var(--ease-out); }
  .diary-visual-shade { z-index: -1; background: linear-gradient(180deg, rgba(5, 12, 19, .02) 10%, rgba(5, 12, 19, .78) 100%); }
  .diary-visual-card:hover { transform: translateY(-3px); border-color: var(--atmo-border); box-shadow: 0 12px 30px rgba(0, 0, 0, .2); }
  .diary-visual-card:hover img { transform: scale(1.045); filter: saturate(1.08); }
  .diary-visual-card:focus-visible { outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }
  .diary-visual-copy { display: grid; gap: 4px; max-width: calc(100% - 20px); }
  .diary-visual-copy small { color: #c8d9e5; font: 8px var(--font-mono); letter-spacing: .08em; }
  .diary-visual-copy strong { font: 400 clamp(14px, 1.15vw, 17px)/1.08 var(--font-display); text-wrap: balance; }
  .diary-visual-arrow { position: absolute; top: 9px; right: 10px; color: #e9f2f7; font-size: 16px; transition: transform 180ms var(--ease-out); }
  .diary-visual-card:hover .diary-visual-arrow { transform: translate(2px, -2px); }

  @media (max-width: 600px) {
    .diary-hero-side { gap: 12px; }
    .diary-visual-actions { gap: 7px; }
    .diary-visual-card { min-height: 96px; padding: 8px; }
    .diary-visual-copy small { font-size: 7px; }
    .diary-visual-copy strong { font-size: 13px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .diary-visual-card,
    .diary-visual-card img,
    .diary-visual-arrow { transition: none; }
    .diary-visual-card:hover,
    .diary-visual-card:hover img,
    .diary-visual-card:hover .diary-visual-arrow { transform: none; }
  }

  @media (max-width: 700px) {
    .search-catalog-btn { min-height: 38px; padding-inline: 11px; font-size: 10px; }
    .hero { gap: 18px; padding-block: 26px 24px; }
    .hero-copy h1 { font-size: clamp(2.55rem, 10vw, 3.6rem); }
  }

  @media (prefers-reduced-motion: reduce) {
    .page-enter,
    .pg-track i,
    .hero-feature .disc-wrap .disc {
      animation: none;
    }

    .hero-feature .feature-cover,
    .hero-feature:hover .feature-cover {
      transform: none;
    }

    .disc-wrap,
    .hero-feature:hover .disc-wrap {
      transform: translateX(46%);
    }
  }

  /* ---- Elite Pass: Era chips, Archive Ledger, Quick Stars & Backup buttons ---- */
  .era-view-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin: 12px 0 24px;
  }

  .era-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .era-chips button,
  .view-mode-switch button {
    padding: 6px 12px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-muted);
    font: 500 11px/1.2 var(--font-mono);
    cursor: pointer;
    transition: border-color var(--dur-micro), color var(--dur-micro), background var(--dur-micro);
  }

  .era-chips button.on,
  .view-mode-switch button.on {
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--atmo-dominant) 26%, var(--color-surface));
    color: var(--color-text-primary);
  }

  .view-mode-switch {
    display: inline-flex;
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface) 72%, transparent);
  }

  .view-mode-switch button {
    border-color: transparent;
  }

  .catalog-ledger {
    display: grid;
    gap: 4px;
    border-top: 1px solid var(--color-border-subtle);
  }

  .ledger-head,
  .ledger-row {
    display: grid;
    grid-template-columns: 38px minmax(0, 1.8fr) 110px 68px auto 46px;
    align-items: center;
    gap: 14px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .ledger-head {
    color: var(--color-text-muted);
    font: 500 10px/1.2 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .ledger-row {
    border-radius: 10px;
    transition: background var(--dur-micro);
  }

  .ledger-row:hover {
    background: color-mix(in srgb, var(--color-surface) 84%, transparent);
  }

  .ledger-num,
  .ledger-year {
    color: var(--color-text-muted);
    font: 400 12px var(--font-mono);
  }

  .ledger-genre {
    color: var(--color-text-secondary);
    font-size: 12.5px;
  }

  .ledger-main {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
  }

  .ledger-main img {
    width: 44px;
    height: 44px;
    border-radius: 5px;
    object-fit: cover;
    flex: none;
  }

  .ledger-main span {
    display: grid;
    min-width: 0;
  }

  .ledger-main strong,
  .ledger-main small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ledger-main strong {
    font: 400 16px/1.15 var(--font-display);
  }

  .ledger-main small {
    color: var(--color-text-secondary);
    font-size: 12.5px;
  }

  .ledger-stars,
  .quick-stars {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .ledger-stars button,
  .quick-stars button {
    padding: 2px;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
    opacity: 0.5;
    transition: opacity var(--dur-micro), color var(--dur-micro), transform var(--dur-micro);
  }

  .ledger-stars button.on,
  .quick-stars button.on,
  .ledger-stars button:hover,
  .quick-stars button:hover {
    color: var(--atmo-highlight);
    opacity: 1;
    transform: scale(1.14);
  }

  .ledger-save {
    justify-self: end;
    width: 34px;
    height: 34px;
    border: 1px solid var(--color-border-subtle);
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 14px;
    cursor: pointer;
  }

  .ledger-save.saved {
    border-color: var(--atmo-highlight);
    color: var(--atmo-highlight);
  }

  .card-quick-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .quick-stars {
    opacity: 0;
    transition: opacity var(--dur-micro);
  }

  .album-card:hover .quick-stars,
  .album-card:focus-within .quick-stars {
    opacity: 1;
  }

  .backup-btn {
    min-height: 36px;
    padding: 6px 12px;
    font-size: 11.5px;
  }

  @media (max-width: 760px) {
    .ledger-head {
      display: none;
    }

    .ledger-row {
      grid-template-columns: 26px minmax(0, 1fr) auto 36px;
      gap: 10px;
      padding: 10px 6px;
    }

    .ledger-genre,
    .ledger-year {
      display: none;
    }

    .quick-stars {
      display: none;
    }
  }

  /* Discover Albums | Songs navigation bar & Songs discovery section */
  .discover-mode-bar {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 5px;
    margin: 0 0 22px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: var(--color-surface);
  }

  .discover-mode-bar button {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    min-height: 38px;
    padding: 8px 18px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font: 500 13.5px/1 var(--font-sans);
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro), transform var(--dur-micro);
  }

  .discover-mode-bar button small {
    font: 400 11px/1 var(--font-mono);
    opacity: 0.72;
  }

  .discover-mode-bar button:hover {
    color: var(--color-text-primary);
  }

  .discover-mode-bar button.active {
    background: var(--atmo-dominant);
    color: var(--color-accent-ink);
  }

  .songs-discover-section {
    display: grid;
    gap: 26px;
    padding: 6px 0 36px;
  }

  .songs-hero {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px 32px;
    padding: 18px 0 26px;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .songs-hero h1 {
    margin: 10px 0 10px;
    font: 400 clamp(30px, 4.2vw, 48px) / 1.04 var(--font-display);
    letter-spacing: -0.024em;
  }

  .songs-hero p {
    max-width: 56ch;
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 14.5px;
    line-height: 1.55;
  }

  .songs-search-form {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 300px;
    max-width: 440px;
  }

  .songs-search-form input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 10px 14px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-pill);
    background: var(--color-surface);
    color: var(--color-text-primary);
    font: inherit;
  }

  .songs-search-form button[type='submit'] {
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--atmo-dominant);
    color: var(--color-accent-ink);
    font: 500 13px/1 var(--font-sans);
    cursor: pointer;
    transition: transform var(--dur-micro), opacity var(--dur-micro), background var(--dur-micro);
  }

  .songs-search-form button[type='submit']:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .logged-songs-strip {
    display: grid;
    gap: 12px;
  }

  .logged-songs-row {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    padding-bottom: 6px;
  }

  .logged-songs-row button {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 220px;
    max-width: 280px;
    padding: 8px 12px 8px 8px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: border-color var(--dur-micro), transform var(--dur-micro);
  }

  .logged-songs-row button:hover {
    border-color: var(--atmo-highlight);
    transform: translateY(-1px);
  }

  .logged-songs-row button img {
    width: 40px;
    height: 40px;
    border-radius: 6px;
    object-fit: cover;
  }

  .logged-songs-row button span {
    min-width: 0;
  }

  .logged-songs-row button b {
    display: block;
    font-size: 13.5px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .logged-songs-row button small {
    display: block;
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .songs-loading,
  .songs-error {
    padding: 28px 20px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text-secondary);
    text-align: center;
  }

  .songs-error p {
    margin: 0 0 12px;
  }

  .songs-discover-list {
    display: grid;
    gap: 6px;
  }

  .songs-discover-row {
    display: grid;
    grid-template-columns: 28px 36px 48px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    transition: border-color var(--dur-micro), background var(--dur-micro);
  }

  .songs-discover-row:hover {
    border-color: var(--color-border-strong);
    background: var(--color-surface-raised);
  }

  .song-idx {
    color: var(--color-text-muted);
    font: 500 12px/1 var(--font-mono);
  }

  .song-preview-btn,
  .song-no-preview {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 1px solid var(--color-border-strong);
    background: transparent;
    color: var(--color-text-primary);
    font-size: 11px;
  }

  .song-preview-btn {
    cursor: pointer;
    transition: background var(--dur-micro), color var(--dur-micro), border-color var(--dur-micro);
  }

  .song-preview-btn.playing {
    border-color: transparent;
    background: var(--atmo-dominant);
    color: var(--color-accent-ink);
  }

  .song-no-preview {
    opacity: 0.45;
  }

  .song-art {
    width: 48px;
    height: 48px;
    border-radius: 6px;
    object-fit: cover;
    background: var(--color-surface-raised);
  }

  .song-info {
    min-width: 0;
  }

  .song-info strong {
    display: block;
    font: 500 14.5px/1.25 var(--font-sans);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .song-info small {
    display: block;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .song-inline-link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .song-inline-link:hover {
    color: var(--atmo-highlight);
    text-decoration: underline;
  }

  .song-dur {
    color: var(--color-text-muted);
    font: 500 12px/1 var(--font-mono);
  }

  .song-log-action {
    min-height: 34px;
    padding: 0 14px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-primary);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: border-color var(--dur-micro), background var(--dur-micro), color var(--dur-micro);
  }

  .song-log-action:hover {
    border-color: var(--atmo-highlight);
    color: var(--atmo-highlight);
  }

  .card-atmo-btn {
    position: absolute;
    left: 10px;
    bottom: 10px;
    z-index: 2;
    width: 32px;
    height: 32px;
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    background: var(--color-surface);
    color: var(--color-text-secondary);
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    transform: translateY(4px);
    transition: opacity var(--dur-micro), transform var(--dur-micro), color var(--dur-micro), border-color var(--dur-micro);
  }

  .album-card:hover .card-atmo-btn,
  .album-card:focus-within .card-atmo-btn,
  .card-atmo-btn:focus-visible {
    opacity: 1;
    transform: translateY(0);
  }

  .card-atmo-btn:hover {
    color: var(--atmo-highlight);
    border-color: var(--atmo-highlight);
  }

  @media (max-width: 760px) {
    .songs-discover-row {
      grid-template-columns: 32px 44px minmax(0, 1fr) auto;
      gap: 10px;
    }

    .song-idx,
    .song-dur {
      display: none;
    }

    .card-atmo-btn {
      opacity: 0.92;
      transform: none;
    }
  }

  /* ---- Elite pass 2: readable chart lead, tidy collection cards, livelier surfaces ---- */
  .chart-feature-copy { color: #f6f2ea; }
  .chart-feature-rank,
  .chart-feature-kicker { color: color-mix(in srgb, var(--atmo-highlight) 45%, #f6f2ea); }
  .chart-feature-kicker,
  .chart-feature-action { font-size: 9.5px; }
  .chart-feature-action { transition: letter-spacing 420ms var(--ease-out), color 200ms; }
  .chart-feature:hover .chart-feature-action { letter-spacing: 0.14em; color: #fff; }

  .details-bottom {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px 10px;
  }
  .card-quick-actions { display: contents; }
  .genre-label {
    justify-self: start;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .details-bottom .quick-stars {
    grid-column: 1 / -1;
    grid-row: 2;
    opacity: 0.55;
  }
  .album-card:hover .details-bottom .quick-stars,
  .album-card:focus-within .details-bottom .quick-stars { opacity: 1; }
  .details-bottom > .card-quick-actions > button:last-child {
    padding: 4px 0 4px 8px;
    transition: letter-spacing 300ms var(--ease-out), color 180ms;
  }
  .details-bottom > .card-quick-actions > button:last-child:hover { letter-spacing: 0.04em; color: var(--color-text-primary); }

  .wishlist-button { transition: scale 260ms var(--ease-out), background-color 200ms, color 200ms; }
  .wishlist-button:hover { scale: 1.1; }
  .wishlist-button.saved svg { animation: heart-pop 520ms var(--ease-out); }
  @keyframes heart-pop { 0% { scale: 0.6; } 45% { scale: 1.4; } 100% { scale: 1; } }

  .genre-index button { transition: background-color 260ms var(--ease-out), padding-left 320ms var(--ease-out); }
  .genre-index button:hover { padding-left: 24px; }
  .genre-index button em { transition: translate 320ms var(--ease-out); }

  @media (prefers-reduced-motion: reduce) {
    .wishlist-button.saved svg { animation: none; }
    .genre-index button:hover { padding-left: 18px; }
  }

  /* Quiet polish for the catalogue, charts and personal activity. */
  .tr-head { padding-bottom: 16px; border-bottom: 1px solid var(--color-border-subtle); }
  .tr-side { gap: 12px; }
  .tr-tabs {
    align-items: center;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-surface) 70%, transparent);
  }
  .tr-tabs button {
    min-height: 34px;
    padding: 0 14px;
    border-color: transparent;
    transition: color 180ms var(--ease-out), background-color 180ms var(--ease-out), border-color 180ms var(--ease-out);
  }
  .tr-tabs button:hover:not(.on) { color: var(--color-text-primary); }
  .tr-tabs button:focus-visible,
  .tr-explore button:focus-visible,
  .tr-heart:focus-visible,
  .tr-log:focus-visible,
  .chart-feature:focus-visible,
  .top-rank-card:focus-visible {
    outline: 2px solid var(--atmo-highlight);
    outline-offset: 3px;
  }
  .tr-explore input {
    transition: border-color 180ms var(--ease-out), box-shadow 180ms var(--ease-out), background-color 180ms var(--ease-out);
  }
  .tr-explore input:focus-visible {
    outline: none;
    border-color: var(--atmo-highlight);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 16%, transparent);
  }
  .tr-explore button { transition: transform 180ms var(--ease-out), background-color 180ms var(--ease-out), border-color 180ms var(--ease-out); }
  .tr-explore button:hover:not(:disabled) { transform: translateY(-1px); border-color: var(--atmo-highlight); }
  .tr-explore button:active:not(:disabled) { transform: scale(.98); }
  .chart-feature img { transition: transform 760ms var(--ease-out); }
  .tr-row { transition: background-color 180ms var(--ease-out), padding-left 200ms var(--ease-out); }
  .tr-row::before { transition: transform 200ms var(--ease-out); }
  .tr-row:hover, .tr-row:focus-within { padding-left: 16px; }
  .tr-row .tr-cover img { transition: transform 320ms var(--ease-out); }
  .tr-heart { transition: transform 150ms var(--ease-out), color 180ms var(--ease-out), border-color 180ms var(--ease-out), background-color 180ms var(--ease-out); }
  .tr-heart.on { background: color-mix(in srgb, var(--atmo-highlight) 12%, transparent); }
  .tr-heart:active { transform: scale(.9); }
  .top-rank-card .rank-sleeve { transition: transform 280ms var(--ease-out), box-shadow 280ms var(--ease-out); }
  .top-rank-card:hover .rank-sleeve, .top-rank-card:focus-visible .rank-sleeve { transform: translateY(-4px) rotate(-.5deg); }

  .feed-toolbar-note { font-size: 9.5px; letter-spacing: .04em; text-transform: none; }
  .feed-hero-stats span { font-size: 8.5px; }
  .timeline-date { font-size: 9.5px; letter-spacing: .07em; }
  .timeline-line { font-size: 9px; letter-spacing: .035em; }
  .timeline-meta { font-size: 11px; line-height: 1.45; }
  .timeline-type { font-size: 7px; }
  .timeline-card { transition: border-color 180ms var(--ease-out), background-color 180ms var(--ease-out), transform 180ms var(--ease-out); }
  .timeline-card:hover, .timeline-card:focus-within {
    border-color: var(--atmo-border);
    background: var(--color-surface);
    transform: translateX(2px);
  }
  .timeline-art img { transition: transform 320ms var(--ease-out); }
  .timeline-card:hover .timeline-art img, .timeline-card:focus-within .timeline-art img { transform: scale(1.035); }
  .timeline-title:focus-visible { color: var(--atmo-highlight); outline: 2px solid var(--atmo-highlight); outline-offset: 3px; }

  @media (prefers-reduced-motion: reduce) {
    .tr-tabs button, .tr-explore input, .tr-explore button, .tr-row, .tr-row::before,
    .tr-row .tr-cover img, .tr-heart, .top-rank-card .rank-sleeve, .chart-feature img,
    .timeline-card, .timeline-art img { transition: none; }
    .tr-heart:active { transform: none; }
    .tr-explore button:hover:not(:disabled), .tr-explore button:active:not(:disabled),
    .top-rank-card:hover .rank-sleeve, .top-rank-card:focus-visible .rank-sleeve,
    .timeline-card:hover, .timeline-card:focus-within,
    .timeline-card:hover .timeline-art img, .timeline-card:focus-within .timeline-art img { transform: none; }
  }
</style>
