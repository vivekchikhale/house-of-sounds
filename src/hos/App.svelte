<script>
  import AtmosphereIntro from './components/AtmosphereIntro.svelte';
  import { findLoggedAlbum } from './lib/discovery.js';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { expoOut } from 'svelte/easing';
  import {
    FEATURED_ALBUMS,
    CATALOG_ALBUMS,
    ARTIST_NAMES,
    getAlbumTheme,
    resolveCoverUrl
  } from './data/albums.js';
  import {
    loadJSON,
    storeJSON,
    loadSessionJSON,
    storeSessionJSON,
    removeSessionKey
  } from './lib/storage.js';
  import { syncNormalizedStore } from './lib/catalogStore.js';
  import { extractPaletteSeedFromCover, fallbackPaletteSeed } from './lib/colorExtract.js';
  import {
    requestJSON,
    fetchWikipediaInfo,
    fetchAlbumExploration,
    fetchAdjacentRecords,
    upgradeArtwork
  } from './lib/api.js';
  import { buildSearchHints, normalizeSearchText, rankMusicResults } from './lib/search.js';
  import { searchAppleMusic } from './lib/musicSearch.js';
  import { dateInputToTimestamp, dateInputValue } from './lib/diary.js';
  import { buildArchiveBackup, parseArchiveBackup } from './lib/backup.js';
  import { LISTENING_ROOMS } from './data/editorial.js';
  import { recommendAlbums, similarAlbums, listeningStats } from './lib/taste.js';
  import { buildArtistCards } from './lib/artists.js';
  import LandingPage from './components/LandingPage.svelte';
  import TopBar from './components/TopBar.svelte';
  import AuthGate from './components/AuthGate.svelte';
import { accountBackendConfigured, currentAccount, isGuest, signOut } from './lib/auth.js';
import { subscribeCloudSync } from './lib/cloudSync.js';
import {
  createCommunityComment,
  fileCommunityReport,
  loadCommunity,
  lookupPrivateMemberByHandle,
  markCommunityNotificationsRead,
  publishDiaryPost,
  removeCommunityComment,
  saveAccountProfile,
  respondToFollowRequest,
  setFollow as setRemoteFollow,
  setPostLike,
  setPostReaction,
  setPostSave,
  setUserBlock,
  setUserMute,
  subscribeCommunity,
  unpublishDiaryPost
} from './lib/communityApi.js';
  import PlatformShell from './components/PlatformShell.svelte';
  import GlobalSearchModal from './components/GlobalSearchModal.svelte';
  import AlbumModal from './components/AlbumModal.svelte';
  import ArtistModal from './components/ArtistModal.svelte';
  import LocalPlayer from './components/LocalPlayer.svelte';
  import CustomCursor from './components/CustomCursor.svelte';
  import HouseDock from './components/HouseDock.svelte';
  import { rememberRecord } from './lib/recent.svelte.js';
  import CommunityFeed from './components/CommunityFeed.svelte';
  import CollectionsView from './components/CollectionsView.svelte';
  import UserProfile from './components/UserProfile.svelte';
  import { trackArtworkSource, viewTransition } from './lib/motion.js';
  import {
    ME,
    addComment,
    buildFeed,
    listCollections,
    listMembers,
    listPaths,
    cleanText,
    defaultProfile,
    deleteComment,
    memberFor,
    normalizeSocial,
    removePost,
    reportPost,
    setBlocked,
    setMuted,
    setReaction,
    toggleFollow,
    toggleFollowPath,
    toggleLike,
    toggleLikeCollection,
    toggleSave
  } from './lib/community.js';
  import { searchCommunity } from './lib/communitySearch.js';

  // `reset` is set by the /reset-password page: the door opens on "choose a new password".
  let { reset = false, resetReady = false } = $props();

  const artistCards = buildArtistCards(CATALOG_ALBUMS);

  const VALID_TABS = new Set(['discover', 'trending', 'dna', 'feed', 'diary', 'wishlist', 'community', 'collections']);
  const DEFAULT_ATMOSPHERE_ID = FEATURED_ALBUMS.find((album) => album.id === 3)?.id ?? FEATURED_ALBUMS[0].id;

  function parseHashRoute() {
    if (typeof window === 'undefined') return { entered: false, tab: 'discover', saved: false };
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    // #/user/<username> opens a listener profile.
    const userMatch = hash.match(/^user\/([a-z0-9._-]{1,40})$/);
    if (userMatch) return { entered: true, tab: 'profile', saved: false, user: userMatch[1] };
    // #/profile is the signed-in listener's own page.
    if (hash === 'profile') return { entered: true, tab: 'profile', saved: false, user: ME };
    if (!hash || !VALID_TABS.has(hash)) {
      return { entered: false, tab: 'discover', saved: false };
    }
    if (hash === 'wishlist') return { entered: true, tab: 'discover', saved: true };
    return { entered: true, tab: hash, saved: false };
  }

  // ---------- Reduced motion & OS Color Scheme ----------
  let reducedMotion = $state(
    typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  let osPrefersLight = $state(
    typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-color-scheme: light)').matches
  );

  onMount(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => (reducedMotion = e.matches);
    mq.addEventListener('change', onChange);

    const mqScheme = matchMedia('(prefers-color-scheme: light)');
    const onSchemeChange = (e) => (osPrefersLight = e.matches);
    mqScheme.addEventListener('change', onSchemeChange);

    const onHash = () => {
      const next = parseHashRoute();
      if (next.entered === entered && next.tab === tab && next.saved === showingSaved && (next.user || '') === profileUser) return;
      viewTransition(() => {
        entered = next.entered;
        tab = next.tab;
        showingSaved = next.saved;
        profileUser = next.user || '';
      });
      if (entered && tab === 'trending' && !trItems.length && !trLoading) {
        loadChart();
      }
    };
    window.addEventListener('hashchange', onHash);
    const stopTrackingArt = trackArtworkSource();

    if (entered && tab === 'trending' && !trItems.length && !trLoading) {
      loadChart();
    }

    return () => {
      mq.removeEventListener('change', onChange);
      mqScheme.removeEventListener('change', onSchemeChange);
      window.removeEventListener('hashchange', onHash);
      stopTrackingArt();
    };
  });

  // The chart loads whenever Charts is on screen and empty, however the
  // listener got there (link, back button, tab). One try per chart; the
  // error state offers the retry.
  let chartAttempt = '';
  $effect(() => {
    if (!entered || !authed || tab !== 'trending' || trMode !== 'chart') return;
    const key = `${trRegion}:${trKind}`;
    if (trItems.length || trLoading || trError || chartAttempt === key) return;
    chartAttempt = key;
    untrack(loadChart);
  });

  // ---------- Navigation & Route State ----------
  const initialRoute = parseHashRoute();
  let entered = $state(initialRoute.entered);
  let tab = $state(initialRoute.tab);
  let showingSaved = $state(initialRoute.saved);
  let profileUser = $state(initialRoute.user || '');

  const VALID_SURFACE_MODES = new Set(['auto', 'dark', 'light']);
  let surfaceMode = $state(
    (() => {
      const savedMode = loadJSON('hos-surface-mode', 'auto');
      return VALID_SURFACE_MODES.has(savedMode) ? savedMode : 'auto';
    })()
  );
  $effect(() => {
    storeJSON('hos-surface-mode', surfaceMode);
  });

  // ---------- Single Source of Truth: Album Selection & Unlimited Atmosphere Engine ----------
  const savedAtmoPersistent = loadJSON('hos-atmosphere-active', null);
  const savedAtmoSession = loadSessionJSON('hos-atmosphere', null);
  let customAtmosphere = $state(
    savedAtmoPersistent?.album?.title ? savedAtmoPersistent.album : null
  );
  const savedPinnedAlbumId =
    savedAtmoSession?.locked &&
    savedAtmoSession.albumId !== 11 &&
    (FEATURED_ALBUMS.some((a) => a.id === savedAtmoSession.albumId) || savedAtmoPersistent?.album?.id === savedAtmoSession.albumId)
      ? savedAtmoSession.albumId
      : null;

  let carouselAlbums = $derived.by(() => {
    if (!customAtmosphere || FEATURED_ALBUMS.some((a) => a.id === customAtmosphere.id)) {
      return FEATURED_ALBUMS;
    }
    return [customAtmosphere, ...FEATURED_ALBUMS.slice(0, 6)];
  });

  let atmosphereMode = $state(
    savedAtmoPersistent?.locked || savedPinnedAlbumId ? 'locked' : 'auto'
  );
  let selectedAlbumId = $state(
    savedAtmoPersistent?.album?.id || savedPinnedAlbumId || DEFAULT_ATMOSPHERE_ID
  );
  let atmosphereAlbumId = $state(
    savedAtmoPersistent?.album?.id || savedPinnedAlbumId || DEFAULT_ATMOSPHERE_ID
  );
  let isAtmosphereLocked = $derived(atmosphereMode === 'locked');
  let autoPlay = $state(false);

  let selectedAlbum = $derived(
    carouselAlbums.find((a) => a.id === selectedAlbumId) ||
    (customAtmosphere?.id === selectedAlbumId ? customAtmosphere : null) ||
    FEATURED_ALBUMS[0]
  );
  let activeAtmosphere = $derived(
    (customAtmosphere?.id === atmosphereAlbumId ? customAtmosphere : null) ||
    carouselAlbums.find((a) => a.id === atmosphereAlbumId) ||
    CATALOG_ALBUMS.find((a) => a.id === atmosphereAlbumId) ||
    FEATURED_ALBUMS[0]
  );
  // Transient atmospheres never touch the saved choice:
  //  · previewAtmosphere — a record being tried out (atmosphere picker, hero carousel while pinned)
  //  · sceneAtmosphere   — the record at the centre of the Sonic map
  let previewAtmosphere = $state(null);
  let sceneAtmosphere = $state(null);
  let shownAtmosphere = $derived(previewAtmosphere || activeAtmosphere);
  let transientToken = 0;

  async function withSeed(album, assign) {
    if (!album?.title) {
      assign(null);
      return;
    }
    const token = ++transientToken;
    const curated = Boolean(album.local);
    assign(curated || album.extractedSeed ? album : { ...album, extractedSeed: fallbackPaletteSeed(album) });
    if (curated || album.extractedSeed) return;
    const extractedSeed = await extractPaletteSeedFromCover(resolveCoverUrl(album), album);
    if (token === transientToken) assign({ ...album, extractedSeed });
  }

  function previewAtmosphereFor(album) {
    if (!album) {
      transientToken++;
      previewAtmosphere = null;
      return;
    }
    withSeed(album, (value) => (previewAtmosphere = value));
  }

  function sceneAtmosphereFor(album) {
    if (!album) {
      sceneAtmosphere = null;
      return;
    }
    withSeed(album, (value) => (sceneAtmosphere = value));
  }

  // A short swell of glow and grain whenever the room changes colour.
  let atmoShiftTimer;
  let lastThemeKey = '';
  $effect(() => {
    const key = `${activeTheme.dominant}|${activeTheme.highlight}|${activeTheme.background}`;
    if (typeof document === 'undefined' || key === lastThemeKey) return;
    const first = !lastThemeKey;
    lastThemeKey = key;
    if (first || reducedMotion) return;
    document.documentElement.dataset.atmoShift = '';
    clearTimeout(atmoShiftTimer);
    atmoShiftTimer = setTimeout(() => delete document.documentElement.dataset.atmoShift, 950);
  });

  // Sync contextual theme tokens onto documentElement
  $effect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement.style;
    root.colorScheme = activeTheme.colorScheme || 'dark';
    root.setProperty('--color-background', activeTheme.background);
    root.setProperty('--color-surface', activeTheme.surface);
    root.setProperty('--color-surface-raised', activeTheme.raised);
    root.setProperty('--color-text-primary', activeTheme.text);
    root.setProperty('--color-text-secondary', activeTheme.secondaryText);
    root.setProperty('--color-text-muted', activeTheme.mutedText);
    root.setProperty('--color-border', activeTheme.border);
    root.setProperty('--color-border-subtle', activeTheme.borderSubtle);
    root.setProperty('--color-glass', activeTheme.glass);
    root.setProperty('--atmo-dominant', activeTheme.dominant);
    root.setProperty('--atmo-secondary', activeTheme.secondary);
    root.setProperty('--atmo-highlight', activeTheme.highlight);
    root.setProperty('--cursor-glow', activeTheme.highlight);
    root.setProperty('--cursor-core', activeTheme.text);
    root.setProperty('--atmo-headline', activeTheme.headlineColor);
    root.setProperty('--atmo-border', activeTheme.borderColor);
    root.setProperty('--atmo-glow', activeTheme.glowColor);
    root.setProperty('--atmo-tint', activeTheme.tintBg);
    root.setProperty('--atmo-on-accent', activeTheme.onAccent);
    root.setProperty('--atmo-scrim', activeTheme.scrim);
    document.documentElement.dataset.surfaceMode = surfaceMode;
    document.documentElement.dataset.albumTheme = activeTheme.moodLabel.toLowerCase().replace(/\s+/g, '-');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', activeTheme.background);
  });

  // Gentle ambient slideshow when unlocked and autoPlay enabled
  $effect(() => {
    if (entered || !autoPlay || isAtmosphereLocked || reducedMotion) return;
    const id = setInterval(() => {
      const idx = FEATURED_ALBUMS.findIndex((a) => a.id === selectedAlbumId);
      const next = FEATURED_ALBUMS[(idx + 1) % FEATURED_ALBUMS.length];
      selectedAlbumId = next.id;
      atmosphereAlbumId = next.id;
    }, 7500);
    return () => clearInterval(id);
  });

  let atmoPreviewTimer;
  function handleSelectFeaturedAlbum(album, source = 'carousel') {
    if (!album) return;
    selectedAlbumId = album.id;
    clearTimeout(atmoPreviewTimer);
    if (atmosphereMode !== 'auto') {
      // A pinned atmosphere stays saved, but the hero still answers the record
      // in front of you. The pin returns on entering the app.
      const preview = () => previewAtmosphereFor(album.id === atmosphereAlbumId ? null : album);
      if (source === 'click' || source === 'controls') preview();
      else atmoPreviewTimer = setTimeout(preview, 180);
      return;
    }

    if (source === 'click' || source === 'controls') {
      atmosphereAlbumId = album.id;
    } else {
      // Short debounce during continuous pointer sweep so crossfades stay composed
      atmoPreviewTimer = setTimeout(() => {
        if (atmosphereMode === 'auto') {
          atmosphereAlbumId = album.id;
        }
      }, 180);
    }
  }

  async function activateDynamicAtmosphere(album) {
    if (!album?.title) return;
    previewAtmosphereFor(null);
    const isFeatured = FEATURED_ALBUMS.some((item) => item.id === album.id);
    if (isFeatured) {
      customAtmosphere = null;
      selectedAlbumId = album.id;
      atmosphereAlbumId = album.id;
      atmosphereMode = 'locked';
      autoPlay = false;
      storeSessionJSON('hos-atmosphere', { albumId: album.id, locked: true, mode: 'locked' });
      storeJSON('hos-atmosphere-active', { album, locked: true });
      say(`Room shifted to ${album.title}`);
      return;
    }

    const seededAlbum = {
      ...album,
      extractedSeed: album.extractedSeed || fallbackPaletteSeed(album)
    };
    customAtmosphere = seededAlbum;
    selectedAlbumId = seededAlbum.id;
    atmosphereAlbumId = seededAlbum.id;
    atmosphereMode = 'locked';
    autoPlay = false;
    storeSessionJSON('hos-atmosphere', { albumId: seededAlbum.id, locked: true, mode: 'locked' });
    storeJSON('hos-atmosphere-active', { album: seededAlbum, locked: true });
    say(`Room shifted to ${seededAlbum.title}`);

    const coverUrl = resolveCoverUrl(seededAlbum);
    const extractedSeed = await extractPaletteSeedFromCover(coverUrl, seededAlbum);
    if (atmosphereAlbumId === seededAlbum.id) {
      const updated = { ...seededAlbum, extractedSeed };
      customAtmosphere = updated;
      storeJSON('hos-atmosphere-active', { album: updated, locked: true });
    }
  }

  function restoreDefaultAtmosphere() {
    previewAtmosphereFor(null);
    customAtmosphere = null;
    selectedAlbumId = DEFAULT_ATMOSPHERE_ID;
    atmosphereAlbumId = DEFAULT_ATMOSPHERE_ID;
    atmosphereMode = 'auto';
    removeSessionKey('hos-atmosphere');
    storeJSON('hos-atmosphere-active', null);
    say('Restored default House of Sounds atmosphere');
  }

  function handleSetAtmosphere(album) {
    if (!album) return;
    if (atmosphereMode === 'locked' && atmosphereAlbumId === album.id) {
      restoreDefaultAtmosphere();
      return;
    }
    activateDynamicAtmosphere(album);
  }

  function setSurfacePreference(nextMode) {
    if (!VALID_SURFACE_MODES.has(nextMode)) return;
    surfaceMode = nextMode;
    say(
      nextMode === 'light'
        ? 'Light paper appearance enabled'
        : nextMode === 'dark'
          ? 'Dark studio appearance enabled'
          : 'Auto appearance — follows system preference'
    );
  }

  function setAtmospherePreference(mode, album = null) {
    if (mode === 'auto') {
      atmosphereMode = 'auto';
      if (album && FEATURED_ALBUMS.some((item) => item.id === album.id)) {
        atmosphereAlbumId = album.id;
        selectedAlbumId = album.id;
      }
      removeSessionKey('hos-atmosphere');
      storeJSON('hos-atmosphere-active', null);
      say('Record atmosphere set to Auto');
      return;
    }
    if (mode === 'default') {
      restoreDefaultAtmosphere();
      return;
    }
    if (album) {
      activateDynamicAtmosphere(album);
    }
  }

  function handleToggleAutoPlay() {
    if (atmosphereMode !== 'auto') {
      atmosphereMode = 'auto';
      removeSessionKey('hos-atmosphere');
      autoPlay = true;
      say('Ambient slideshow resumed');
      return;
    }
    autoPlay = !autoPlay;
  }

  // ---------- Modals, Search & Toast ----------
  let modalAlbum = $state(null);
  let activeTheme = $derived(
    getAlbumTheme(modalAlbum || previewAtmosphere || sceneAtmosphere || activeAtmosphere, surfaceMode, osPrefersLight)
  );
  let albumDetails = $state(null);
  let albumDetailsController;
  const albumDetailsCache = new Map();
  let searchInput = $state();
  let globalQuery = $state('');
  let globalSearchOpen = $state(false);
  let globalSearchLoading = $state(false);
  let globalSearchError = $state('');
  let globalSearchResults = $state({ artists: [], albums: [], songs: [] });
  let globalSearchController;
  let globalSearchInput = $state();
  let globalSearchDebounce;
  let globalSearchSequence = 0;
  let recentSearches = $state(loadJSON('hos-search-recent', []));
  const searchSuggestions = [
    ...ARTIST_NAMES.slice(0, 4).map((name) => ({ query: name, kind: 'Artist' })),
    ...CATALOG_ALBUMS.slice(0, 4).map((album) => ({ query: album.title, kind: 'Album' }))
  ];
  let playerRef = $state();
  let toast = $state('');
  let toastTimer;

  function say(msg) {
    toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ''), 2600);
  }

  // ---------- Wishlist (with migration from legacy afterhours keys) ----------
  function loadWish() {
    const w = loadJSON('hos-wish', null, 'afterhours-wish');
    if (w) return w;
    const ids = loadJSON('hos-saved', [], 'afterhours-saved');
    return Object.fromEntries(
      CATALOG_ALBUMS.filter((a) => ids.includes(a.id)).map((a) => [a.id, { ...a }])
    );
  }
  let saved = $state(loadWish());
  $effect(() => {
    storeJSON('hos-wish', saved);
  });

  function toggleSaved(a) {
    if (a.id in saved) {
      delete saved[a.id];
      say('Removed from Saved');
    } else {
      saved[a.id] = { ...a, savedAt: Date.now() };
      say('Saved for later');
    }
  }

  function reorderSaved(id, direction) {
    const list = Object.values(saved);
    const index = list.findIndex((item) => item.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= list.length) return;
    [list[index], list[nextIndex]] = [list[nextIndex], list[index]];
    saved = Object.fromEntries(list.map((item) => [item.id, item]));
  }

  function updateSavedNote(id, note) {
    if (!(id in saved)) return;
    saved = { ...saved, [id]: { ...saved[id], note } };
  }

  // ---------- Activity & Diary ----------
  let activity = $state(loadJSON('hos-activity', [], 'afterhours-activity'));
  $effect(() => {
    storeJSON('hos-activity', activity);
  });
  function pushAct(a) {
    const rest = activity.filter(
      (x) => !(a.type === 'log' && x.type === 'log' && x.album.id === a.album.id)
    );
    activity = [
      { ...a, ts: Date.now(), id: 'me' + Date.now() + Math.random().toString(36).slice(2, 6) },
      ...rest
    ].slice(0, 40);
  }
  function removeAct(id) {
    activity = activity.filter((x) => x.id !== id);
  }

  let logs = $state(loadJSON('hos-logs', {}, 'afterhours-logs'));
  let draftRating = $state(0);
  let draftReview = $state('');
  let draftDate = $state(dateInputValue());
  let draftNote = $state('');
  let draftMood = $state('');
  let draftTrack = $state('');
  let draftTags = $state('');
  let draftFavorite = $state(false);
  $effect(() => {
    storeJSON('hos-logs', logs);
    syncNormalizedStore({ logs, saved, fav, atmosphere: customAtmosphere });
  });

  function saveLog() {
    if (!modalAlbum || !draftRating) return;
    const album = { ...modalAlbum };
    const date = dateInputToTimestamp(draftDate);
    if (!date) {
      say('Choose a valid diary date');
      return;
    }
    const existing = logs[album.id];
    const review = draftReview.trim();
    const tags = String(draftTags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);
    const diaryEntries = Array.isArray(existing?.diaryEntries) ? [...existing.diaryEntries] : [];
    if (!existing || existing.date !== date || existing.review !== review) {
      diaryEntries.unshift({ date, rating: draftRating, review });
    }
    logs[album.id] = {
      album,
      mediaType: album.mediaType || 'album',
      rating: draftRating,
      review,
      notes: draftNote.trim(),
      mood: draftMood || '',
      track: draftTrack.trim(),
      tags,
      favorite: Boolean(draftFavorite),
      diaryEntries: diaryEntries.slice(0, 12),
      date
    };
    if (existing) {
      activity = activity.map((item) =>
        item.type === 'log' && item.album?.id === album.id
          ? { ...item, rating: draftRating, review, mood: draftMood || '', track: draftTrack.trim() }
          : item
      );
      say('Diary entry updated');
    } else {
      pushAct({
        type: 'log',
        album,
        rating: draftRating,
        review,
        mood: draftMood || '',
        track: draftTrack.trim()
      });
      say('Logged to your diary');
    }
  }
  function removeLog(id) {
    delete logs[id];
    activity = activity.filter((item) => !(item.type === 'log' && item.album?.id === id));
    say('Removed from your diary');
  }

  function quickRateAlbum(album, rating) {
    if (!album?.id || !rating) return;
    const existing = logs[album.id];
    const date = existing?.date || dateInputToTimestamp(dateInputValue());
    logs[album.id] = {
      album: { ...album },
      mediaType: album.mediaType || 'album',
      rating,
      review: existing?.review || '',
      notes: existing?.notes || '',
      mood: existing?.mood || '',
      track: existing?.track || '',
      date
    };
    if (existing) {
      activity = activity.map((item) =>
        item.type === 'log' && item.album?.id === album.id
          ? { ...item, rating }
          : item
      );
      say(`${album.title}: updated to ${rating}★`);
    } else {
      pushAct({
        type: 'log',
        album: { ...album },
        rating,
        review: '',
        mood: '',
        track: ''
      });
      say(`Logged ${album.title} · ${rating}★`);
    }
  }

  function exportArchive() {
    const payload = buildArchiveBackup({ logs, saved, picks, fav, starred, activity });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `house-of-sounds-archive-${dateInputValue()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    say(`Exported archive (${Object.keys(logs).length} logs, ${Object.keys(saved).length} saved)`);
  }

  function importArchive(rawText) {
    const result = parseArchiveBackup(rawText);
    if (!result.ok) {
      say(result.error);
      return false;
    }
    const { data, counts } = result;
    logs = { ...logs, ...data.logs };
    saved = { ...saved, ...data.saved };
    picks = { ...picks, ...data.picks };
    starred = [...new Set([...(Array.isArray(starred) ? starred : []), ...Object.keys(data.starred)])];
    if (data.fav && !fav) fav = data.fav;
    if (data.activity?.length) {
      const merged = [...data.activity, ...activity];
      const seen = new Set();
      activity = merged.filter((item) => {
        const key = item.id || `${item.ts}-${item.type}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 40);
    }
    say(`Imported ${counts.logs} logs & ${counts.saved} saved records`);
    return true;
  }

  async function shareDiary() {
    const diaryList = Object.values(logs).sort((a, b) => b.date.localeCompare(a.date));
    const lines = diaryList
      .slice(0, 10)
      .map(
        (e) =>
          `${'★'.repeat(e.rating)}${'☆'.repeat(5 - e.rating)}  ${e.mediaType === 'song' || e.album.mediaType === 'song' ? 'Song: ' : ''}${e.album.title} — ${e.album.artist}`
      );
    try {
      await navigator.clipboard.writeText(`My House of Sounds diary\n${lines.join('\n')}`);
      say('Diary copied');
    } catch {
      say('Could not copy');
    }
  }

  function openAlbum(a) {
    // One diary entry per record: a catalogue result for an album that is
    // already logged (under the house id or another edition) opens that entry.
    const loggedCopy = a && !logs[a.id] ? findLoggedAlbum(a, logs) : null;
    if (loggedCopy) a = { ...a, ...loggedCopy };
    albumDetailsController?.abort();
    albumDetailsController = null;
    // The pressed sleeve travels into the album view where the browser supports it.
    viewTransition(
      () => {
        albumDetails = null;
        modalAlbum = a;
        draftRating = logs[a.id]?.rating ?? 0;
        draftReview = logs[a.id]?.review ?? '';
        draftDate = dateInputValue(logs[a.id]?.date ?? new Date());
        draftNote = logs[a.id]?.notes ?? '';
        draftMood = logs[a.id]?.mood ?? '';
        draftTrack = logs[a.id]?.track ?? '';
        draftTags = Array.isArray(logs[a.id]?.tags) ? logs[a.id].tags.join(', ') : '';
        draftFavorite = Boolean(logs[a.id]?.favorite);
      },
      { shared: !modalAlbum }
    );
    rememberRecord(a);
  }

  function openSongDiaryEntry(track) {
    if (!track?.trackId) return;
    closeGlobalSearch();
    openAlbum({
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
      source: track.source || 'Apple Music'
    });
  }

  async function exploreRecord(album) {
    if (!album) return;
    albumDetailsController?.abort();
    const controller = new AbortController();
    albumDetailsController = controller;
    const cached = albumDetailsCache.get(album.id);
    if (cached) {
      albumDetails = { albumId: album.id, loading: false, ...cached };
      return;
    }

    albumDetails = { albumId: album.id, loading: true, error: '', tracks: [] };
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const details = await fetchAlbumExploration(album, controller.signal, trRegion);
      if (controller.signal.aborted || albumDetailsController !== controller) return;
      albumDetails = { albumId: album.id, loading: false, ...details };
      if (!details.error) albumDetailsCache.set(album.id, details);
    } catch (error) {
      if (controller.signal.aborted && albumDetailsController !== controller) return;
      albumDetails = {
        albumId: album.id,
        loading: false,
        tracks: [],
        error: error?.name === 'AbortError'
          ? 'Album details took too long to load. Try again.'
          : 'Could not load this tracklist. Check your connection and try again.'
      };
    } finally {
      clearTimeout(timeout);
      if (albumDetailsController === controller) albumDetailsController = null;
    }
  }

  // ---------- Routing Navigation ----------
  let enteringVeil = $state(false);
  let enterTimer;

  // One-time explanation of album atmosphere, shown after the first entry to the app.
  let atmoIntroOpen = $state(false);
  function dismissAtmoIntro() {
    atmoIntroOpen = false;
    storeJSON('hos-onboard-atmosphere-v2', true);
  }
  $effect(() => {
    if (!entered || !authed || loadJSON('hos-onboard-atmosphere-v2', false)) return;
    const timer = setTimeout(() => (atmoIntroOpen = true), 1600);
    return () => clearTimeout(timer);
  });

  function enterPlatform(targetTab = 'discover') {
    clearTimeout(enterTimer);
    enterTimer = null;
    modalAlbum = null;
    artist = null;
    previewAtmosphereFor(null);

    if (reducedMotion || entered) {
      enteringVeil = false;
      entered = true;
      goTab(targetTab, { instant: true });
      return;
    }

    // Switch views immediately; the veil adds atmosphere but must never hold
    // navigation behind a delayed state update.
    enteringVeil = true;
    entered = true;
    goTab(targetTab, { instant: true });
    enterTimer = setTimeout(() => {
      enteringVeil = false;
      enterTimer = null;
    }, 300);
  }

  function goHome() {
    clearTimeout(enterTimer);
    enterTimer = null;
    enteringVeil = false;
    entered = false;
    tab = 'discover';
    showingSaved = false;
    modalAlbum = null;
    artist = null;
    if (typeof window !== 'undefined') {
      history.pushState(null, '', window.location.pathname);
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  function goTab(id, { instant = false } = {}) {
    const apply = () => {
      if (id === 'wishlist') {
        tab = 'discover';
        showingSaved = true;
      } else {
        tab = id;
        showingSaved = false;
      }
      profileUser = '';
    };
    // One route change, one transition: when the address changes, the
    // hashchange listener applies the new view inside a view transition.
    const target = `#/${id}`;
    const viaHash = !instant && entered && typeof window !== 'undefined' && window.location.hash !== target;
    if (!viaHash) apply();
    if (typeof window !== 'undefined' && window.location.hash !== target) {
      window.location.hash = target;
    }
    if (id === 'trending' && !trItems.length && !trLoading) loadChart();
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  async function goUser(username) {
    const name = String(username || ME).toLowerCase();
    let member = memberFor(name, socialProfile, communityData);
    if (!member && communityData.connected) {
      try {
        member = await lookupPrivateMemberByHandle(name);
        if (member) communityData = { ...communityData, members: [...communityData.members.filter((item) => item.username !== name), member] };
      } catch {
        return;
      }
    }
    if (!member) return;
    modalAlbum = null;
    artist = null;
    if (typeof window !== 'undefined') {
      // The hashchange listener applies the profile inside a view transition.
      if (window.location.hash !== `#/user/${name}`) window.location.hash = `#/user/${name}`;
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  // ---------- Community account session ----------
  // ---------- Account ----------
  // Listening data is loaded once per page for whoever is signed in, so a
  // change of account reloads the page rather than swapping state in place.
  let account = $state(currentAccount());
  let guest = $state(isGuest());
  let authed = $derived(Boolean(account) || guest);
  let archiveSync = $state({ status: account?.id ? 'loading' : 'local', syncedAt: 0 });
  let archiveScope = $derived(account?.id ? 'account' : 'device');

  onMount(() => subscribeCloudSync((next) => (archiveSync = next)));

  function handleAuthDone(nextAccount) {
    if (nextAccount && typeof window !== 'undefined') {
      // Land inside the house, loaded with this account's data.
      if (reset) {
        window.location.assign('/#/discover');
        return;
      }
      if (!window.location.hash || window.location.hash === '#') window.location.hash = '#/discover';
      window.location.reload();
      return;
    }
    guest = true;
  }

  async function leaveAccount() {
    await signOut();
    if (typeof window === 'undefined') return;
    if (account) {
      window.location.hash = '';
      window.location.reload();
      return;
    }
    // A guest asking for an account goes straight to the door.
    guest = false;
    window.scrollTo({ top: 0 });
  }

  let social = $state(normalizeSocial(loadJSON('hos-social', null)));
  let socialProfile = $state({ ...defaultProfile(), ...(loadJSON('hos-profile', null) || {}), username: ME });
  let userCollections = $state(loadJSON('hos-collections', []));
  let userPaths = $state(loadJSON('hos-paths', []));
  let communityData = $state({ connected: false, status: 'ready', members: [], posts: [], collections: [], paths: [], notifications: [] });
  let privateHandleResult = $state(null);
  let communityController = null;
  let communityRefreshTimer = null;

  async function refreshCommunityData(showLoading = false) {
    if (!account?.id || !accountBackendConfigured()) return;
    communityController?.abort();
    const own = new AbortController();
    communityController = own;
    if (showLoading) communityData = { ...communityData, connected: true, status: 'loading' };
    try {
      const next = await loadCommunity(account.id, { signal: own.signal });
      if (communityController !== own) return;
      communityData = next;
      const cachedSocial = normalizeSocial(loadJSON('hos-social', null));
      const remoteSocial = normalizeSocial(next.social);
      remoteSocial.removed = cachedSocial.removed;
      remoteSocial.reports = cachedSocial.reports;
      remoteSocial.posted = cachedSocial.posted;
      social = remoteSocial;
      socialProfile = { ...defaultProfile(), ...next.profile, username: ME };
    } catch (error) {
      if (communityController !== own || error?.name === 'AbortError') return;
      communityData = { ...communityData, connected: true, status: 'error', members: [], posts: [], collections: [], paths: [] };
    }
  }

  onMount(() => {
    if (!account?.id || !accountBackendConfigured()) return;
    void refreshCommunityData(true);
    const stop = subscribeCommunity(account.id, () => {
      clearTimeout(communityRefreshTimer);
      communityRefreshTimer = setTimeout(() => void refreshCommunityData(), 260);
    });
    return () => {
      communityController?.abort();
      clearTimeout(communityRefreshTimer);
      stop();
    };
  });

  $effect(() => {
    const query = globalQuery.trim();
    const handle = query.startsWith('@') ? query.slice(1).trim().toLowerCase() : '';
    if (!communityData.connected || handle.length < 3 || handle.length > 20 || !/^[a-z0-9][a-z0-9._]*$/.test(handle)) {
      privateHandleResult = null;
      return;
    }
    privateHandleResult = null;
    let active = true;
    const timer = setTimeout(() => {
      void lookupPrivateMemberByHandle(handle).then((member) => {
        if (active && globalQuery.trim().toLowerCase() === `@${handle}`) privateHandleResult = member;
      }).catch(() => {});
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  });

  // Listeners, collections and posts matching the search. Posts come from
  // buildFeed, so anything hidden from the feed stays hidden here too.
  let communityResults = $derived.by(() => {
    if (!globalSearchOpen || globalQuery.trim().length < 2) return { people: [], collections: [], posts: [], total: 0 };
    const result = searchCommunity(globalQuery, {
      members: listMembers(communityData),
      collections: listCollections(userCollections, communityData),
      paths: listPaths(userPaths, communityData),
      posts: buildFeed({ logs, profile: socialProfile, social, userCollections, userPaths, communityData }),
      blocked: social.blocked
    });
    const privateMatch = privateHandleResult?.username === globalQuery.trim().slice(1).toLowerCase()
      && !result.people.some((member) => member.username === privateHandleResult.username)
      ? privateHandleResult
      : null;
    return privateMatch ? { ...result, people: [privateMatch, ...result.people].slice(0, 6), total: result.total + 1 } : result;
  });
  $effect(() => storeJSON('hos-social', social));
  $effect(() => storeJSON('hos-profile', socialProfile));
  $effect(() => storeJSON('hos-collections', userCollections));
  $effect(() => storeJSON('hos-paths', userPaths));

  const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const slimAlbum = (a) => ({ id: a.id, title: a.title, artist: a.artist, year: a.year, genre: a.genre, cover: a.cover, local: a.local, appleCollectionId: a.appleCollectionId, appleUrl: a.appleUrl });
  const remoteMemberId = (username) => communityData.members.find((member) => member.username === username)?.id || null;

  function reportCommunityFailure(error) {
    const message = String(error?.message || '');
    say(message.includes('Slow down') ? message : 'That change could not be saved. Check your connection and try again.');
  }

  function runRemoteAction(task, optimisticSocial = null, onSuccess = null) {
    const previous = social;
    if (optimisticSocial) social = optimisticSocial;
    void Promise.resolve().then(task).then(async (result) => {
      await refreshCommunityData();
      onSuccess?.(result);
    }).catch((error) => {
      if (optimisticSocial) social = previous;
      reportCommunityFailure(error);
    });
  }

  const communityActions = {
    like: (postId) => {
      const next = toggleLike(social, postId);
      if (communityData.connected && account?.id && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(() => setPostLike(account.id, postId, Boolean(next.likes[postId])), next);
      } else social = next;
    },
    save: (postId) => {
      const next = toggleSave(social, postId);
      if (communityData.connected && account?.id && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(
          () => setPostSave(account.id, postId, Boolean(next.saves[postId])),
          next,
          () => say(next.saves[postId] ? 'Kept in your saved posts' : 'Removed from saved posts')
        );
      } else {
        social = next;
        say(social.saves[postId] ? 'Kept in your saved posts' : 'Removed from saved posts');
      }
    },
    follow: (username) => {
      const targetId = remoteMemberId(username);
      if (communityData.connected && account?.id) {
        if (!targetId) return;
        if (social.followPending?.[username]) {
          const next = { ...social, followPending: { ...social.followPending } };
          delete next.followPending[username];
          runRemoteAction(
            () => setRemoteFollow(account.id, targetId, false),
            next,
            () => say('Follow request cancelled')
          );
          return;
        }
        const next = toggleFollow(social, username);
        runRemoteAction(
          () => setRemoteFollow(account.id, targetId, Boolean(next.follows[username])),
          next,
          (result) => say(result?.status === 'pending' ? `Request sent to @${username}` : next.follows[username] ? `Following @${username}` : `Unfollowed @${username}`)
        );
        return;
      }
      const next = toggleFollow(social, username);
      social = next;
      say(social.follows[username] ? `Following @${username}` : `Unfollowed @${username}`);
    },
    respondFollow: (username, accept) => {
      const requesterId = remoteMemberId(username);
      if (!account?.id || !requesterId) return;
      const next = { ...social, followRequests: { ...social.followRequests } };
      delete next.followRequests[username];
      runRemoteAction(
        () => respondToFollowRequest(account.id, requesterId, accept),
        next,
        () => say(accept ? `@${username} can now follow you` : `Declined @${username}'s request`)
      );
    },
    react: (postId, reactionId) => {
      const next = setReaction(social, postId, reactionId);
      if (communityData.connected && account?.id && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(() => setPostReaction(account.id, postId, next.reactions[postId] || ''), next);
      } else social = next;
    },
    comment: (postId, text, options) => {
      const result = addComment(social, postId, text, options);
      if (!result.ok) {
        say(result.error);
        return false;
      }
      if (communityData.connected && account?.id && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(() => createCommunityComment(account.id, postId, result.comment.text, options?.replyTo || null));
      } else social = result.social;
      return result.ok;
    },
    deleteComment: (postId, commentId) => {
      if (communityData.connected && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(() => removeCommunityComment(commentId));
      } else social = deleteComment(social, postId, commentId);
    },
    report: (postId) => {
      social = reportPost(social, postId);
      if (communityData.connected && account?.id && communityData.posts.some((post) => post.id === postId)) {
        runRemoteAction(() => fileCommunityReport(account.id, postId), null, () => say('Reported. This post is hidden for you.'));
      } else say('Reported. This post is hidden for you.');
    },
    mute: (username) => {
      if (communityData.connected && account?.id) {
        const targetId = remoteMemberId(username);
        if (targetId) runRemoteAction(() => setUserMute(account.id, targetId, true), setMuted(social, username, true), () => say(`Muted @${username}`));
      } else {
        social = setMuted(social, username, true);
        say(`Muted @${username}`);
      }
    },
    unmute: (username) => {
      if (communityData.connected && account?.id) {
        const targetId = remoteMemberId(username);
        if (targetId) runRemoteAction(() => setUserMute(account.id, targetId, false), setMuted(social, username, false));
      } else social = setMuted(social, username, false);
    },
    block: (username) => {
      if (communityData.connected && account?.id) {
        const targetId = remoteMemberId(username);
        if (targetId) runRemoteAction(() => setUserBlock(account.id, targetId, true), setBlocked(social, username, true), () => say(`Blocked @${username}`));
      } else {
        social = setBlocked(social, username, true);
        say(`Blocked @${username}`);
      }
    },
    unblock: (username) => {
      if (communityData.connected && account?.id) {
        const targetId = remoteMemberId(username);
        if (targetId) runRemoteAction(() => setUserBlock(account.id, targetId, false), setBlocked(social, username, false));
      } else social = setBlocked(social, username, false);
    },
    removePost: (post) => {
      if (post.remote) communityActions.unpublish(post);
      else if (post.id.startsWith('me-')) removeLog(post.albumId);
      else if (post.collectionId) communityActions.deleteCollection(post.collectionId);
      else if (post.pathId) communityActions.deletePath(post.pathId);
      else social = removePost(social, post.id);
    },
    publish: (post) => {
      if (!account?.id || !communityData.connected) {
        say('Create an account to share your listening with other people.');
        return;
      }
      const existing = communityData.posts.find((item) => item.sourceKey === post.id);
      runRemoteAction(
        () => publishDiaryPost(account.id, post, existing?.id || null),
        null,
        () => say('Shared with the House')
      );
    },
    unpublish: (post) => {
      if (!account?.id || !communityData.connected) return;
      runRemoteAction(() => unpublishDiaryPost(post.id), null, () => say('Removed from your public feed'));
    },
    share: async (post) => {
      const subject = post.album ? `${post.album.title} — ${post.album.artist}` : post.collection?.title || post.path?.title || 'House of Sounds';
      const url = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}#/user/${post.user}` : '';
      const text = `${subject}${post.rating ? ` · ${post.rating}★` : ''}${post.text ? `\n“${post.text.slice(0, 180)}”` : ''}\n${url}`;
      try {
        if (navigator.share) await navigator.share({ title: subject, text });
        else {
          await navigator.clipboard.writeText(text);
          say('Copied to share');
        }
      } catch (error) {
        if (error?.name !== 'AbortError') say('Could not share this post');
      }
    },
    followPath: (pathId) => {
      social = toggleFollowPath(social, pathId);
      say(social.followedPaths[pathId] ? 'Following this path' : 'Stopped following this path');
    },
    likeCollection: (id) => (social = toggleLikeCollection(social, id)),
    signOut: leaveAccount,
    saveProfile: (next) => {
      const avatarUrl = String(next.avatarUrl || '');
      const updated = {
        name: cleanText(next.name, 40) || 'You',
        bio: cleanText(next.bio, 160),
        avatarUrl: avatarUrl.length <= 250_000 && (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(avatarUrl) || avatarUrl.startsWith('https://')) ? avatarUrl : '',
        isPrivate: Boolean(next.isPrivate)
      };
      if (communityData.connected && account?.id) {
        void saveAccountProfile(account.id, updated).then((savedProfile) => {
          socialProfile = { ...socialProfile, ...savedProfile, username: ME };
          say('Profile updated');
          return refreshCommunityData();
        }).catch(reportCommunityFailure);
      } else {
        socialProfile = { ...socialProfile, ...updated };
        say('Profile updated');
      }
    },
    markSocialNotifications: (ids = []) => {
      if (communityData.connected && account?.id) {
        runRemoteAction(() => markCommunityNotificationsRead(account.id, ids));
      }
    },
    createCollection: ({ title, description }) => {
      const name = cleanText(title, 60);
      if (!name) {
        say('Give the collection a title');
        return null;
      }
      const item = { id: newId('col'), title: name, description: cleanText(description, 200), albumIds: [], albums: {}, createdAt: Date.now() };
      userCollections = [item, ...userCollections];
      say(`Created “${name}”`);
      return item.id;
    },
    updateCollection: (id, patch) => {
      userCollections = userCollections.map((item) =>
        item.id === id ? { ...item, title: cleanText(patch.title ?? item.title, 60) || item.title, description: cleanText(patch.description ?? item.description, 200) } : item
      );
    },
    deleteCollection: (id) => {
      userCollections = userCollections.filter((item) => item.id !== id);
      say('Collection deleted');
    },
    addToCollection: (id, album) => {
      userCollections = userCollections.map((item) => {
        if (item.id !== id || item.albumIds.includes(album.id)) return item;
        return { ...item, albumIds: [...item.albumIds, album.id], albums: { ...item.albums, [album.id]: slimAlbum(album) } };
      });
    },
    removeFromCollection: (id, albumId) => {
      userCollections = userCollections.map((item) => {
        if (item.id !== id) return item;
        const albums = { ...item.albums };
        delete albums[albumId];
        return { ...item, albumIds: item.albumIds.filter((x) => x !== albumId), albums };
      });
    },
    reorderCollection: (id, from, to) => {
      userCollections = userCollections.map((item) => {
        if (item.id !== id || from === to || from < 0 || to < 0 || from >= item.albumIds.length || to >= item.albumIds.length) return item;
        const albumIds = [...item.albumIds];
        const [moved] = albumIds.splice(from, 1);
        albumIds.splice(to, 0, moved);
        return { ...item, albumIds };
      });
    },
    createPath: ({ title, description, albums }) => {
      const name = cleanText(title, 60);
      if (!name || !Array.isArray(albums) || albums.length < 2) {
        say('A path needs a title and at least two records');
        return null;
      }
      const item = {
        id: newId('path'),
        title: name,
        description: cleanText(description, 200),
        albumIds: albums.map((a) => a.id),
        albums: Object.fromEntries(albums.map((a) => [a.id, slimAlbum(a)])),
        followers: 0,
        createdAt: Date.now()
      };
      userPaths = [item, ...userPaths];
      say(`Published “${name}”`);
      return item.id;
    },
    deletePath: (id) => {
      userPaths = userPaths.filter((item) => item.id !== id);
      say('Path deleted');
    }
  };

  function onKey(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearch();
      return;
    }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) {
      e.preventDefault();
      openGlobalSearch();
      return;
    }
    if (e.key !== 'Escape') return;
    if (globalSearchOpen) closeGlobalSearch();
    else if (modalAlbum) modalAlbum = null;
    else if (artist) closeArtist();
    else playerRef?.close?.();
  }

  // ---------- Charts / Trending ----------
  let trKind = $state('songs');
  let trItems = $state([]);
  let trLoading = $state(false);
  let trError = $state('');
  let trQuery = $state('');
  let trMode = $state('chart');
  let trRegion = $state(loadJSON('hos-chart-region', 'in', 'afterhours-chart-region'));
  let trUpdatedAt = $state('');
  let trController;

  async function loadChart() {
    trController?.abort();
    const controller = new AbortController();
    trController = controller;
    const kind = trKind;
    const region = trRegion;
    const timeout = setTimeout(() => controller.abort(), 12000);
    trMode = 'chart';
    trLoading = true;
    trError = '';
    trUpdatedAt = '';
    trItems = [];
    storeJSON('hos-chart-region', region);
    try {
      // Apple retired the marketing-tools chart feed (it now answers 403), so
      // the chart reads Apple's public iTunes top-chart feed instead.
      const d = await requestJSON(
        `https://itunes.apple.com/${region}/rss/${kind === 'songs' ? 'topsongs' : 'topalbums'}/limit=25/json`,
        controller.signal
      );
      const rawEntries = d?.feed?.entry;
      const results = Array.isArray(rawEntries) ? rawEntries : rawEntries ? [rawEntries] : null;
      if (!results) {
        throw new Error('The chart response was not in the expected format.');
      }
      const seen = new Set();
      const items = results
        .map((x) => {
          const links = Array.isArray(x?.link) ? x.link : x?.link ? [x.link] : [];
          const page = links.find((link) => link?.attributes?.rel === 'alternate') || links[0];
          const images = Array.isArray(x?.['im:image']) ? x['im:image'] : [];
          return {
            appleId: x?.id?.attributes?.['im:id'] || '',
            title: x?.['im:name']?.label || '',
            artist: x?.['im:artist']?.label || '',
            year: String(x?.['im:releaseDate']?.label || '').slice(0, 4),
            genre: x?.category?.attributes?.label || 'Music',
            cover: String(images[images.length - 1]?.label || '').replace(
              /\/\d+x\d+bb\.(png|jpg)$/,
              '/600x600bb.jpg'
            ),
            appleUrl: page?.attributes?.href || x?.id?.label || ''
          };
        })
        .filter((x) => x.appleId && x.title && x.artist)
        .filter((x) => {
          if (seen.has(x.appleId)) return false;
          seen.add(x.appleId);
          return true;
        })
        .map((x, i) => ({
          rank: i + 1,
          id: `t${x.appleId}`,
          kind: kind === 'songs' ? 'song' : 'album',
          title: x.title,
          artist: x.artist,
          year: x.year,
          genre: x.genre,
          cover: x.cover,
          appleUrl: x.appleUrl,
          appleCollectionId: kind === 'albums' ? x.appleId : null,
          description: `${kind === 'songs' ? 'Song' : 'Album'} listed on Apple’s top ${kind} chart.`
        }));
      if (controller.signal.aborted || trController !== controller) return;
      trItems = items;
      trUpdatedAt = new Date().toISOString();
      if (items.length) {
        storeJSON('hos-chart-cache', {
          ...loadJSON('hos-chart-cache', {}, 'afterhours-chart-cache'),
          [`${region}:${kind}`]: { items, updatedAt: trUpdatedAt }
        });
      } else {
        trError = 'Apple Music returned an empty chart. Try refreshing in a moment.';
      }
    } catch (error) {
      if (controller.signal.aborted && trController !== controller) return;
      const cached = loadJSON(
        'hos-chart-cache',
        {},
        'afterhours-chart-cache'
      )[`${region}:${kind}`];
      if (cached?.items?.length) {
        trItems = cached.items;
        trUpdatedAt = cached.updatedAt || '';
        trError = `Live chart unavailable${error?.status ? ` (HTTP ${error.status})` : error?.name === 'AbortError' ? ' (timed out)' : ''}. Showing cached chart.`;
      } else {
        trError =
          error?.status === 429
            ? 'Apple Music is rate limiting this request. Wait a moment and retry.'
            : error?.status >= 500
              ? `Apple Music is temporarily unavailable (HTTP ${error.status}).`
              : error?.name === 'AbortError'
                ? 'The chart request timed out. Try again.'
                : 'Could not reach Apple’s public chart feed. Check network access and retry.';
      }
    } finally {
      clearTimeout(timeout);
      if (trController === controller) {
        trController = null;
        trLoading = false;
      }
    }
  }

  async function exploreChart(e) {
    e.preventDefault();
    const q = trQuery.trim();
    if (q.length < 2) return loadChart();
    trController?.abort();
    const controller = new AbortController();
    trController = controller;
    const region = trRegion;
    storeJSON('hos-chart-region', region);
    const timeout = setTimeout(() => controller.abort(), 10000);
    trMode = 'search';
    trLoading = true;
    trError = '';
    trUpdatedAt = '';
    trItems = [];
    try {
      const d = await requestJSON(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=album&limit=24&country=${region}`,
        controller.signal
      );
      const results = Array.isArray(d?.results) ? d.results : null;
      if (!results) throw new Error('Unexpected search response.');
      const seen = new Set();
      const items = results
        .filter((x) => x?.collectionId && x?.collectionName && x?.artistName)
        .filter((x) => {
          const id = String(x.collectionId);
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .map((x) => ({
          rank: null,
          id: `t${x.collectionId}`,
          kind: 'album',
          title: x.collectionName,
          artist: x.artistName,
          year: (x.releaseDate || '').slice(0, 4),
          genre: x.primaryGenreName || 'Music',
          cover: upgradeArtwork(x.artworkUrl100),
          appleUrl: x.collectionViewUrl || '',
          appleCollectionId: x.collectionId,
          description: `Album result from Apple’s iTunes Search API for “${q}”.`
        }));
      if (controller.signal.aborted || trController !== controller) return;
      trItems = items;
      if (!items.length) trError = `No albums found for “${q}”. Try another search.`;
    } catch (error) {
      if (controller.signal.aborted && trController !== controller) return;
      trError =
        error?.name === 'AbortError'
          ? 'The search request timed out. Try again.'
          : 'Search failed. Check your connection and try again.';
    } finally {
      clearTimeout(timeout);
      if (trController === controller) {
        trController = null;
        trLoading = false;
      }
    }
  }

  function pickKind(k) {
    trKind = k;
    trQuery = '';
    loadChart();
  }

  function changeRegion(nextRegion) {
    trRegion = nextRegion;
    if (trMode === 'chart') loadChart();
    else exploreChart({ preventDefault() {} });
  }

  // ---------- Global Search ----------
  function closeGlobalSearch() {
    clearTimeout(globalSearchDebounce);
    globalSearchSequence++;
    globalSearchController?.abort();
    globalSearchController = null;
    globalSearchOpen = false;
    globalSearchLoading = false;
    requestAnimationFrame(() => document.querySelector('.topbar-brand button')?.focus());
  }

  function openGlobalSearch() {
    if (!entered) enterPlatform('discover');
    globalSearchOpen = true;
    requestAnimationFrame(() => globalSearchInput?.focus());
    if (globalQuery.trim().length >= 2) scheduleGlobalSearch(globalQuery);
  }

  function scheduleGlobalSearch(value = globalQuery) {
    globalQuery = String(value ?? '');
    clearTimeout(globalSearchDebounce);
    globalSearchController?.abort();
    globalSearchController = null;
    const requestId = ++globalSearchSequence;
    const q = globalQuery.trim();
    globalSearchResults = { artists: [], albums: [], songs: [] };
    globalSearchError = q.length === 1 ? 'Type at least two characters to search.' : '';
    if (q.length < 2) {
      globalSearchLoading = false;
      return;
    }
    globalSearchLoading = true;
    globalSearchDebounce = setTimeout(() => runGlobalSearch(q, requestId), 260);
  }

  function handleGlobalSearchInput(value) {
    scheduleGlobalSearch(value);
  }

  function rememberSearch(query) {
    const normalized = normalizeSearchText(query);
    const next = [query.trim(), ...(Array.isArray(recentSearches) ? recentSearches : [])]
      .filter((item, index, all) =>
        normalizeSearchText(item) &&
        all.findIndex((candidate) => normalizeSearchText(candidate) === normalizeSearchText(item)) === index
      )
      .slice(0, 6);
    if (next.length && normalizeSearchText(next[0]) === normalized) {
      recentSearches = next;
      storeJSON('hos-search-recent', recentSearches);
    }
  }

  async function runGlobalSearch(q, requestId) {
    if (!globalSearchOpen || requestId !== globalSearchSequence) return;
    const controller = new AbortController();
    globalSearchController = controller;
    globalSearchLoading = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    const localArtists = rankMusicResults(
      ARTIST_NAMES.map((name) => ({ id: `local-${name}`, name, genre: 'In catalog', local: true })),
      q,
      'artist'
    );
    const localAlbums = rankMusicResults(CATALOG_ALBUMS, q, 'album').map((item) => ({
      ...item,
      inHouse: true
    }));

    try {
      const live = await searchAppleMusic(q, { signal: controller.signal, country: trRegion });
      if (
        controller.signal.aborted ||
        globalSearchController !== controller ||
        requestId !== globalSearchSequence
      ) return;

      // Apple's artist entry leads; a house artist is only listed on its own
      // when Apple returned no entry under that name.
      const localArtistKeys = new Set(localArtists.map((item) => normalizeSearchText(item.name)));
      // Only the top-ranked Apple entry for a name is tied to the house artist.
      const claimed = new Set();
      const appleArtists = live.artists.map((item) => {
        const key = normalizeSearchText(item.name);
        const inCatalog = localArtistKeys.has(key) && !claimed.has(key);
        if (inCatalog) claimed.add(key);
        return { ...item, inCatalog };
      });
      const appleArtistKeys = new Set(appleArtists.map((item) => normalizeSearchText(item.name)));
      const linkedLocalArtists = localArtists.filter(
        (item) => !appleArtistKeys.has(normalizeSearchText(item.name))
      );
      const remoteArtists = appleArtists;
      const albumKeys = new Set(localAlbums.map((item) =>
        `${normalizeSearchText(item.title)}::${normalizeSearchText(item.artist)}`
      ));
      const remoteAlbums = live.albums.filter((item) => {
        const key = `${normalizeSearchText(item.title)}::${normalizeSearchText(item.artist)}`;
        if (albumKeys.has(key)) return false;
        albumKeys.add(key);
        return true;
      });

      globalSearchResults = {
        artists: rankMusicResults([...remoteArtists, ...linkedLocalArtists], q, 'artist').slice(0, 10),
        albums: rankMusicResults([...localAlbums, ...remoteAlbums], q, 'album').slice(0, 60),
        songs: rankMusicResults(live.songs, q, 'track').slice(0, 60)
      };
      rememberSearch(q);

      const hasLocalMatches = localArtists.length > 0 || localAlbums.length > 0;
      if (live.offline) {
        globalSearchError = hasLocalMatches
          ? 'Apple Music is unavailable. Showing matches from the House of Sounds catalog.'
          : typeof navigator !== 'undefined' && !navigator.onLine
            ? 'You’re offline. Reconnect to search Apple Music.'
            : 'Could not reach Apple Music search. Check your connection and try again.';
      } else if (live.errors.length) {
        globalSearchError = 'Some Apple Music result types are temporarily unavailable.';
      }
    } catch (error) {
      if (requestId === globalSearchSequence && globalSearchController === controller) {
        globalSearchError = error?.name === 'AbortError'
          ? 'Search took too long. Try again.'
          : 'Search could not be completed. Check your connection and try again.';
      }
    } finally {
      clearTimeout(timeout);
      if (requestId === globalSearchSequence && globalSearchController === controller) {
        globalSearchController = null;
        globalSearchLoading = false;
      }
    }
  }

  function searchEverywhere(e) {
    e?.preventDefault?.();
    if (!globalSearchOpen) globalSearchOpen = true;
    const q = globalQuery.trim();
    clearTimeout(globalSearchDebounce);
    globalSearchController?.abort();
    globalSearchController = null;
    if (q.length < 2) {
      globalSearchLoading = false;
      globalSearchResults = { artists: [], albums: [], songs: [] };
      globalSearchError = q ? 'Type at least two characters to search.' : 'Start with an artist, album, or track.';
      requestAnimationFrame(() => globalSearchInput?.focus());
      return;
    }
    const requestId = ++globalSearchSequence;
    globalSearchResults = { artists: [], albums: [], songs: [] };
    globalSearchError = '';
    globalSearchLoading = true;
    runGlobalSearch(q, requestId);
  }

  // ---------- Artist Profile ----------
  let artist = $state(null);
  let artistController;
  let relTab = $state('All');
  let slide = $state(0);

  function loadPicks() {
    const p = loadJSON('hos-picks', {}, 'afterhours-picks');
    const out = {};
    for (const [k, v] of Object.entries(p)) out[k] = Array.isArray(v) ? v : [v];
    return out;
  }
  let picks = $state(loadPicks());
  let fav = $state(loadJSON('hos-fav', null, 'afterhours-fav'));
  let starred = $state(loadJSON('hos-starred', [], 'afterhours-starred'));

  function applyRemoteArchive(event) {
    if (!account?.id) return;
    const { key, value } = event.detail || {};
    switch (key) {
      case 'hos-logs':
        logs = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        break;
      case 'hos-wish':
        saved = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        break;
      case 'hos-saved': {
        const ids = Array.isArray(value) ? value : [];
        saved = Object.fromEntries(CATALOG_ALBUMS.filter((album) => ids.includes(album.id)).map((album) => [album.id, { ...album }]));
        break;
      }
      case 'hos-activity':
        activity = Array.isArray(value) ? value : [];
        break;
      case 'hos-picks':
        picks = Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).map(([name, items]) => [name, Array.isArray(items) ? items : [items]]));
        break;
      case 'hos-fav':
        fav = value || null;
        break;
      case 'hos-starred':
        starred = Array.isArray(value) ? value : [];
        break;
      case 'hos-search-recent':
        recentSearches = Array.isArray(value) ? value : [];
        break;
      case 'hos-collections':
        userCollections = Array.isArray(value) ? value : [];
        break;
      case 'hos-paths':
        userPaths = Array.isArray(value) ? value : [];
        break;
      default:
        break;
    }
  }

  onMount(() => {
    window.addEventListener('hos:archive-sync', applyRemoteArchive);
    return () => window.removeEventListener('hos:archive-sync', applyRemoteArchive);
  });

  const typeMap = { Albums: 'Album', EPs: 'EP', Singles: 'Single' };

  $effect(() => {
    storeJSON('hos-picks', picks);
  });
  $effect(() => {
    storeJSON('hos-fav', fav);
  });
  $effect(() => {
    storeJSON('hos-starred', starred);
  });

  let myPicks = $derived(artist ? picks[artist.name] ?? [] : []);
  let shownReleases = $derived(
    artist?.releases
      ? artist.releases.filter(
          (r) => relTab === 'All' || r.type === typeMap[relTab]
        )
      : []
  );
  let artistDiary = $derived(
    artist && !artist.loading
      ? Object.values(logs)
          .filter((e) => e.album.artist.toLowerCase() === artist.name.toLowerCase())
          .sort((a, b) => b.rating - a.rating || b.date.localeCompare(a.date))
          .slice(0, 6)
      : []
  );
  let artistDiaryMax = $derived(
    Math.max(...artistDiary.map((e) => e.rating), 1)
  );

  async function openArtist(selection) {
    const artistSelection = typeof selection === 'string' ? { name: selection } : selection || {};
    const q = String(artistSelection.name || '').trim();
    if (q.length < 2) return;
    artistController?.abort();
    albumDetailsController?.abort();
    albumDetailsController = null;
    albumDetails = null;
    const controller = new AbortController();
    artistController = controller;
    modalAlbum = null;
    relTab = 'All';
    slide = 0;
    artist = {
      name: q,
      loading: true,
      error: '',
      images: [],
      catalogArt: artistCards.find((card) =>
        normalizeSearchText(card.name) === normalizeSearchText(q)
      )?.covers || [],
      bio: '',
      bioSource: '',
      releases: []
    };
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const found = artistSelection.artistId
        ? { artistId: artistSelection.artistId, artistName: q }
        : (await requestJSON(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=1&country=${trRegion}`,
            controller.signal
          )).results?.[0];
      if (controller.signal.aborted || artistController !== controller) return;
      if (!found?.artistId || !found.artistName) {
        artist = {
          ...artist,
          loading: false,
          error: `No artist found for “${q}”.`
        };
        return;
      }
      const nm = found.artistName;
      const [lk, wiki] = await Promise.all([
        requestJSON(
          `https://itunes.apple.com/lookup?id=${found.artistId}&entity=album&limit=200&country=${trRegion}`,
          controller.signal
        ),
        fetchWikipediaInfo(nm, controller.signal)
      ]);
      if (controller.signal.aborted || artistController !== controller) return;
      const seen = new Set();
      const releases = (Array.isArray(lk?.results) ? lk.results : [])
        .filter((x) => x.wrapperType === 'collection' && x.collectionName)
        .map((x) => {
          const n = x.collectionName;
          const type = / - Single$/.test(n)
            ? 'Single'
            : / - EP$/.test(n)
              ? 'EP'
              : 'Album';
          const yr = (x.releaseDate || '').slice(0, 4);
          return {
            id: 'r' + x.collectionId,
            title: n.replace(/ - (Single|EP)$/, ''),
            artist: nm,
            year: yr,
            type,
            genre: x.primaryGenreName,
            cover: upgradeArtwork(x.artworkUrl100),
            appleCollectionId: x.collectionId,
            date: x.releaseDate || '',
            description: `${type} by ${nm}, released ${yr}.`
          };
        })
        .filter((r) => {
          const k = r.title.toLowerCase() + r.type;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      const images = wiki.images;
      artist = {
        name: nm,
        loading: false,
        error: '',
        images: images.length ? images : [],
        catalogArt: artistCards.find((card) =>
          normalizeSearchText(card.name) === normalizeSearchText(nm)
        )?.covers || [],
        bio: wiki.bio,
        bioSource: wiki.source,
        releases
      };
    } catch {
      if (controller.signal.aborted && artistController !== controller) return;
      artist = {
        ...artist,
        loading: false,
        error: 'Could not load this artist. Check your connection.'
      };
    } finally {
      clearTimeout(timeout);
      if (artistController === controller) artistController = null;
    }
  }

  function closeArtist() {
    artistController?.abort();
    artistController = null;
    artist = null;
  }

  $effect(() => {
    if (!artist || artist.loading || artist.images.length < 2 || reducedMotion) return;
    const n = artist.images.length;
    const id = setInterval(() => (slide = (slide + 1) % n), 5200);
    return () => clearInterval(id);
  });

  function setPick(r) {
    const name = artist.name;
    const list = picks[name] ?? [];
    if (list.some((p) => p.id === r.id)) {
      const next = list.filter((p) => p.id !== r.id);
      if (next.length) picks[name] = next;
      else delete picks[name];
      say('Pick removed');
      return;
    }
    if (list.length >= 3) {
      say('Three picks max. Remove one first.');
      return;
    }
    picks[name] = [...list, { id: r.id, title: r.title, cover: r.cover, local: r.local }];
    pushAct({ type: 'pick', artist: name, album: { ...r } });
    say(`Pick added: ${r.title}`);
  }

  function toggleFav() {
    if (fav?.name === artist.name) {
      fav = null;
      say('Signature artist cleared');
      return;
    }
    fav = {
      name: artist.name,
      title: artist.name,
      cover: artist.images[0] || artist.catalogArt?.[0]
    };
    pushAct({ type: 'special', artist: artist.name, cover: artist.images[0] });
    say(`${artist.name} is your signature artist`);
  }

  function toggleStar(id) {
    starred = starred.includes(id)
      ? starred.filter((s) => s !== id)
      : [...starred, id];
  }

  // ---------- Local taste engine ----------
  let activeRoom = $state('all');
  let adjacentLive = $state([]);
  let adjacentLoading = $state(false);
  let adjacentError = $state('');
  let adjacentController;

  let recommendation = $derived(
    recommendAlbums({
      catalog: CATALOG_ALBUMS,
      logs,
      saved,
      picks,
      fav,
      recentSearches,
      roomId: activeRoom,
      limit: 6
    })
  );
  let tasteProfile = $derived(recommendation.profile);
  let tasteStats = $derived(listeningStats({ logs, saved, picks, fav }));
  let similarForModal = $derived(
    modalAlbum ? similarAlbums(modalAlbum, CATALOG_ALBUMS, logs, 4) : []
  );

  function handlePivotRoom(roomId) {
    if (roomId !== 'all' && !LISTENING_ROOMS.some((room) => room.id === roomId)) return;
    activeRoom = roomId;
    adjacentLive = [];
    adjacentError = '';
  }

  async function loadAdjacent() {
    if (adjacentLoading) return;
    const seeds = [];
    const topArtist = tasteProfile.topArtists[0]?.name || activeAtmosphere?.artist;
    const topGenre = tasteProfile.topGenres[0]?.name || activeAtmosphere?.genre;
    const topEra = tasteProfile.topEras[0]?.name;
    if (topArtist) {
      seeds.push({
        term: topArtist,
        reason: tasteProfile.coldStart
          ? `Adjacent to ${topArtist}`
          : `In your ${topArtist} orbit`
      });
    }
    if (topGenre) {
      seeds.push({
        term: [topGenre, topEra].filter(Boolean).join(' '),
        reason: `Close to your ${topGenre} thread`
      });
    }
    if (!seeds.length) return;

    adjacentController?.abort();
    const controller = new AbortController();
    adjacentController = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    adjacentLoading = true;
    adjacentError = '';
    try {
      const excludeKeys = new Set(
        CATALOG_ALBUMS.map((album) =>
          `${normalizeSearchText(album.title)}::${normalizeSearchText(album.artist)}`
        )
      );
      const matches = await fetchAdjacentRecords(seeds, {
        signal: controller.signal,
        region: trRegion,
        excludeKeys,
        limit: 4
      });
      if (controller.signal.aborted || adjacentController !== controller) return;
      adjacentLive = matches;
      if (!matches.length) {
        adjacentError = 'Apple Music returned no neighboring albums for these archive signals.';
      }
    } catch (error) {
      if (adjacentController !== controller) return;
      adjacentError = error?.name === 'AbortError'
        ? 'The Apple Music search took too long. Try again.'
        : 'Could not reach Apple Music for neighboring albums. Check your connection and retry.';
    } finally {
      clearTimeout(timeout);
      if (adjacentController === controller) {
        adjacentController = null;
        adjacentLoading = false;
      }
    }
  }

  onDestroy(() => {
    clearTimeout(atmoPreviewTimer);
    clearTimeout(atmoShiftTimer);
    clearTimeout(toastTimer);
    clearTimeout(enterTimer);
    trController?.abort();
    artistController?.abort();
    globalSearchController?.abort();
    albumDetailsController?.abort();
    adjacentController?.abort();
  });
</script>

<svelte:head>
  <title>HOUSE OF SOUNDS — {shownAtmosphere?.title || 'Music Discovery'}</title>
</svelte:head>
<svelte:window onkeydown={onKey} />

<div class="hos-atmo-field" aria-hidden="true"></div>
<div class="hos-grain" aria-hidden="true"></div>

<CustomCursor />

<LocalPlayer bind:this={playerRef} />

{#if entered && authed}
  <HouseDock
    {reducedMotion}
    blocked={Boolean(modalAlbum || artist || globalSearchOpen)}
    onSelectTab={goTab}
    onSearch={openGlobalSearch}
  />
{/if}

{#if enteringVeil}
  <div class="enter-veil" aria-hidden="true" transition:fade={{ duration: 240 }}>
    <span class="enter-veil-glow"></span>
  </div>
{/if}

{#if toast}
  <div
    class="toast"
    role="status"
    in:fly={{ y: 16, duration: 380, easing: expoOut }}
    out:fade={{ duration: 180 }}
  >
    {toast}
  </div>
{/if}

{#if atmoIntroOpen && entered && authed && !modalAlbum && !globalSearchOpen}
  <AtmosphereIntro
    {reducedMotion}
    onDismiss={dismissAtmoIntro}
    onChoose={() => {
      dismissAtmoIntro();
      openGlobalSearch();
    }}
  />
{/if}

{#if reset}
  <AuthGate
    cover={selectedAlbum ? resolveCoverUrl(selectedAlbum) : ''}
    album={selectedAlbum}
    light={surfaceMode === 'light' || (surfaceMode === 'auto' && osPrefersLight)}
    initialView={resetReady ? 'reset' : 'expired'}
    onDone={handleAuthDone}
    onBack={() => window.location.assign('/')}
  />
{:else if !entered}
  <LandingPage
    {archiveScope}
    featuredAlbums={carouselAlbums}
    {selectedAlbum}
    activeAtmosphere={shownAtmosphere}
    {isAtmosphereLocked}
    {surfaceMode}
    {activeTheme}
    {autoPlay}
    {reducedMotion}
    {logs}
    {picks}
    {activity}
    {fav}
    {artistCards}
    recommendations={recommendation.items}
    {activeRoom}
    {adjacentLive}
    {adjacentLoading}
    {adjacentError}
    onPivotRoom={handlePivotRoom}
    onLoadAdjacent={loadAdjacent}
    {tasteStats}
    {tasteProfile}
    {saved}
    onSelectAlbum={handleSelectFeaturedAlbum}
    onSetAtmosphere={handleSetAtmosphere}
    onSetSurfaceMode={setSurfacePreference}
    onSetAtmosphereMode={setAtmospherePreference}
    onToggleAutoPlay={handleToggleAutoPlay}
    onEnterPlatform={enterPlatform}
    onOpenAlbum={openAlbum}
    onExploreAlbum={(album) => {
      openAlbum(album);
      exploreRecord(album);
    }}
    onOpenArtist={openArtist}
    onToggleSaved={toggleSaved}
    onOpenSearch={openGlobalSearch}
  />
{:else if !authed}
  <AuthGate
    cover={selectedAlbum ? resolveCoverUrl(selectedAlbum) : ''}
    album={selectedAlbum}
    light={surfaceMode === 'light' || (surfaceMode === 'auto' && osPrefersLight)}
    onDone={handleAuthDone}
    onBack={() => {
      entered = false;
      if (typeof window !== 'undefined') window.location.hash = '';
    }}
  />
{:else}
  <TopBar
    {tab}
    {showingSaved}
    diaryCount={Object.keys(logs).length}
    savedCount={Object.keys(saved).length}
    featuredAlbums={carouselAlbums}
    {activeAtmosphere}
    {atmosphereMode}
    {surfaceMode}
    {activeTheme}
    bind:globalQuery
    bind:searchInput
    onGoHome={goHome}
    onSelectTab={goTab}
    onSearchSubmit={searchEverywhere}
    onSearchOpen={openGlobalSearch}
    onSearchInput={handleGlobalSearchInput}
    onOpenDeck={() => playerRef?.open?.()}
    onSetSurfaceMode={setSurfacePreference}
    onSetAtmosphereMode={setAtmospherePreference}
    onPreviewAtmosphere={previewAtmosphereFor}
    profile={socialProfile}
    profileActive={tab === 'profile' && profileUser === ME}
    onOpenProfile={() => goUser(ME)}
    accountHandle={account?.username || ''}
    archiveSyncStatus={archiveSync.status}
    onAccount={leaveAccount}
    {logs}
    {saved}
    region={trRegion}
    onOpenAlbum={openAlbum}
    socialNotifications={communityData.notifications}
    onMarkSocialNotifications={communityActions.markSocialNotifications}
    onOpenSocialUser={goUser}
  />

  <GlobalSearchModal
    open={globalSearchOpen}
    bind:query={globalQuery}
    bind:searchInput={globalSearchInput}
    loading={globalSearchLoading}
    error={globalSearchError}
    results={globalSearchResults}
    hints={buildSearchHints(globalQuery, { catalog: CATALOG_ALBUMS, recent: recentSearches, logs, saved })}
    suggestions={searchSuggestions}
    {recentSearches}
    onClose={closeGlobalSearch}
    onSubmit={searchEverywhere}
    onSearchInput={handleGlobalSearchInput}
    onUseSearchTerm={handleGlobalSearchInput}
    onChooseArtist={(item) => {
      closeGlobalSearch();
      openArtist(item);
    }}
    onChooseAlbum={(item) => {
      closeGlobalSearch();
      openAlbum(item);
    }}
    onSetAtmosphere={(item) => handleSetAtmosphere(item)}
    onChooseTrack={(item) => {
      closeGlobalSearch();
      const localAlbum = CATALOG_ALBUMS.find((album) =>
        normalizeSearchText(album.title) === normalizeSearchText(item.album) &&
        normalizeSearchText(album.artist) === normalizeSearchText(item.artist)
      );
      if (localAlbum) {
        openAlbum(localAlbum);
      } else if (item.albumId) {
        openAlbum({
          id: `apple-album-${item.albumId}`,
          title: item.album,
          artist: item.artist,
          artistId: item.artistId,
          year: '',
          genre: item.genre,
          cover: item.cover,
          appleCollectionId: item.albumId,
          appleUrl: item.appleUrl,
          source: item.source
        });
      } else if (item.appleUrl) {
        window.open(item.appleUrl, '_blank', 'noopener,noreferrer');
      }
    }}
    onLogTrack={openSongDiaryEntry}
    community={communityResults}
    onOpenUser={(username) => {
      closeGlobalSearch();
      goUser(username);
    }}
    onOpenShelves={() => {
      closeGlobalSearch();
      goTab('collections');
    }}
    onOpenFeed={() => {
      closeGlobalSearch();
      goTab('community');
    }}
    onQuickAction={goTab}
  />

  <PlatformShell
    {tab}
    {showingSaved}
    {saved}
    {logs}
    {activity}
    {picks}
    {fav}
    {activeAtmosphere}
    {artistCards}
    recommendations={recommendation.items}
    {activeRoom}
    {adjacentLive}
    {adjacentLoading}
    {adjacentError}
    onPivotRoom={handlePivotRoom}
    onLoadAdjacent={loadAdjacent}
    {tasteStats}
    {tasteProfile}
    {trKind}
    {trItems}
    {trLoading}
    {trError}
    bind:trQuery
    {trMode}
    {trRegion}
    {trUpdatedAt}
    {archiveScope}
    onGoHome={goHome}
    onGoTab={goTab}
    onOpenAlbum={openAlbum}
    onOpenArtist={openArtist}
    onOpenSearch={openGlobalSearch}
    onSetAtmosphere={handleSetAtmosphere}
    onToggleSaved={toggleSaved}
    onReorderSaved={reorderSaved}
    onUpdateSavedNote={updateSavedNote}
    onRemoveLog={removeLog}
    onQuickRate={quickRateAlbum}
    onRemoveAct={removeAct}
    onShareDiary={shareDiary}
    onExportBackup={exportArchive}
    onImportBackup={importArchive}
    onLoadChart={loadChart}
    onExploreChart={exploreChart}
    onPickKind={pickKind}
    onRegionChange={changeRegion}
    onSceneAtmosphere={sceneAtmosphereFor}
    pageKey={tab === 'profile' ? `profile-${profileUser}` : ''}
  >
    {#snippet socialPages()}
      {#if tab === 'community'}
        <CommunityFeed
          {logs}
          {social}
          profile={socialProfile}
          {userCollections}
          {userPaths}
          {communityData}
          status={communityData.connected ? communityData.status : 'ready'}
          actions={communityActions}
          onOpenAlbum={openAlbum}
          onOpenUser={goUser}
          onOpenSearch={openGlobalSearch}
          onGoTab={goTab}
        />
      {:else if tab === 'collections'}
        <CollectionsView
          {social}
          {saved}
          profile={socialProfile}
          {userCollections}
          {userPaths}
          {communityData}
          {archiveScope}
          actions={communityActions}
          region={trRegion}
          onOpenAlbum={openAlbum}
          onOpenUser={goUser}
          onGoTab={goTab}
        />
      {:else if tab === 'profile'}
        <UserProfile
          username={profileUser}
          {logs}
          {social}
          profile={socialProfile}
          {userCollections}
          {userPaths}
          {communityData}
          actions={communityActions}
          onOpenAlbum={openAlbum}
          onOpenArtist={openArtist}
          onOpenUser={goUser}
          onGoTab={goTab}
          onOpenSearch={openGlobalSearch}
        />
      {/if}
    {/snippet}
  </PlatformShell>
{/if}

<ArtistModal
  {artist}
  bind:slide
  bind:relTab
  {shownReleases}
  {myPicks}
  {fav}
  {starred}
  {artistDiary}
  {artistDiaryMax}
  onClose={closeArtist}
  onToggleFav={toggleFav}
  onSetPick={setPick}
  onToggleStar={toggleStar}
  onOpenAlbum={openAlbum}
/>

<AlbumModal
  album={modalAlbum}
  {archiveScope}
  details={albumDetails?.albumId === modalAlbum?.id ? albumDetails : null}
  isSaved={modalAlbum ? modalAlbum.id in saved : false}
  isLogged={modalAlbum ? Boolean(logs[modalAlbum.id]) : false}
  canSetAtmosphere={modalAlbum ? modalAlbum.mediaType !== 'song' : false}
  isAtmosphere={modalAlbum
    ? isAtmosphereLocked && atmosphereAlbumId === modalAlbum.id
    : false}
  bind:draftRating
  bind:draftReview
  bind:draftDate
  bind:draftNote
  bind:draftMood
  bind:draftTrack
  bind:draftTags
  bind:draftFavorite
  similar={similarForModal}
  onClose={() => (modalAlbum = null)}
  onSaveLog={saveLog}
  onToggleSaved={toggleSaved}
  onOpenAlbum={openAlbum}
  onOpenArtist={(name) => openArtist(name)}
  onViewDiary={() => {
    modalAlbum = null;
    artist = null;
    enterPlatform('diary');
  }}
  onSetAtmosphere={(album) => handleSetAtmosphere(album)}
  onExploreRecord={exploreRecord}
/>

<style>
  .toast {
    position: fixed;
    z-index: var(--z-toast);
    left: 50%;
    bottom: 26px;
    transform: translateX(-50%);
    padding: 10px 20px;
    max-width: calc(100vw - 24px);
    text-align: center;
    border: 1px solid var(--atmo-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-surface-raised) 94%, transparent);
    backdrop-filter: blur(10px);
    color: var(--color-text-primary);
    font-size: 13.5px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  }

  @media (max-width: 760px) {
    .toast {
      bottom: 84px;
      font-size: 12.5px;
      padding: 9px 16px;
    }
  }

  .enter-veil {
    position: fixed;
    inset: 0;
    z-index: 400;
    pointer-events: none;
    background:
      radial-gradient(circle 65vw at 50% 45%, color-mix(in srgb, var(--atmo-glow) 95%, transparent), transparent 72%),
      color-mix(in srgb, var(--color-background) 88%, var(--atmo-secondary));
  }

  .enter-veil-glow {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--atmo-highlight) 18%, transparent), transparent 60%);
  }
</style>
