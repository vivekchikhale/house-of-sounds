/**
 * Shared motion helpers: view transitions with a travelling album sleeve,
 * animated statistics, and the like-burst used by the feed.
 *
 * Everything here resolves instantly under `prefers-reduced-motion`.
 */
import { flushSync } from 'svelte';

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const ART_NAME = 'album-art';
let lastArt = null;
let lastArtAt = 0;

/**
 * Remember the artwork under the most recent press, so opening a record can
 * carry that exact sleeve into the album view. Listens once, in capture phase,
 * so no component has to pass elements around.
 */
export function trackArtworkSource() {
  if (typeof document === 'undefined') return () => {};
  const remember = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const holder = target.closest('button, a, [role="button"], [data-art]');
    const art = target.closest('img') || holder?.querySelector('img');
    lastArt = art && art.offsetWidth >= 36 ? art : null;
    lastArtAt = performance.now();
  };
  document.addEventListener('pointerdown', remember, true);
  document.addEventListener('keydown', remember, true);
  return () => {
    document.removeEventListener('pointerdown', remember, true);
    document.removeEventListener('keydown', remember, true);
  };
}

function recentArt() {
  if (!lastArt || performance.now() - lastArtAt > 900 || !lastArt.isConnected) return null;
  return lastArt;
}

/**
 * Run a state change inside a view transition when the browser supports it.
 * `shared: true` lets the last pressed sleeve travel to whichever element owns
 * `view-transition-name: album-art` after the update.
 */
export function viewTransition(update, { shared = false } = {}) {
  const run = () => flushSync(update);
  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion()
  ) {
    update();
    return null;
  }
  const source = shared ? recentArt() : null;
  if (source) source.style.viewTransitionName = ART_NAME;
  try {
    const transition = document.startViewTransition(() => {
      if (source) source.style.viewTransitionName = '';
      run();
    });
    // A newer transition skips this one; that is expected, not an error.
    transition.ready?.catch(() => {});
    transition.updateCallbackDone?.catch(() => {});
    transition.finished.catch(() => {}).finally(() => {
      if (source) source.style.viewTransitionName = '';
    });
    return transition;
  } catch {
    if (source) source.style.viewTransitionName = '';
    update();
    return null;
  }
}

const formatter = typeof Intl !== 'undefined' ? new Intl.NumberFormat('en-US') : null;
export const formatCount = (value) => (formatter ? formatter.format(value) : String(value));

/**
 * Count up to a number the first time it scrolls into view.
 * usage: <span use:countUp={2481}></span>
 */
export function countUp(node, value) {
  let target = Number(value) || 0;
  let frame = 0;
  let done = false;
  let observer;
  const decimals = Number.isInteger(target) ? 0 : 1;
  const show = (n) => {
    node.textContent = decimals ? n.toFixed(decimals) : formatCount(Math.round(n));
  };

  function play() {
    cancelAnimationFrame(frame);
    if (prefersReducedMotion() || target === 0) {
      show(target);
      return;
    }
    const start = performance.now();
    const duration = Math.min(1400, 600 + Math.log10(Math.max(10, target)) * 220);
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      show(target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  node.classList.add('hos-count');
  show(prefersReducedMotion() ? target : 0);
  if (typeof IntersectionObserver === 'undefined') {
    show(target);
    done = true;
  } else {
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        done = true;
        play();
      },
      { threshold: 0.4 }
    );
    observer.observe(node);
  }

  return {
    update(next) {
      const value = Number(next) || 0;
      if (value === target) return;
      target = value;
      // After the first reveal a changed number simply updates: no replay.
      if (done) show(target);
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    }
  };
}

/** Short relative time, e.g. "3h ago". */
export function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, now - Number(ts || 0));
  const minute = 60_000;
  if (diff < minute) return 'just now';
  if (diff < 60 * minute) return `${Math.floor(diff / minute)}m ago`;
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))}h ago`;
  const days = Math.floor(diff / (24 * 60 * minute));
  if (days < 7) return `${days}d ago`;
  if (days < 35) return `${Math.floor(days / 7)}w ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
