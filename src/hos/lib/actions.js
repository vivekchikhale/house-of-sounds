import { albumPlaceholder, resolveCoverUrl } from '../data/albums.js';

/**
 * Loads local or remote album artwork with smooth fade-in and placeholder fallback.
 */
export function cover(node, album) {
  let item = album;
  node.style.opacity = '0';
  node.style.transition = 'opacity 0.65s cubic-bezier(0.16, 1, 0.3, 1)';

  const handleLoad = () => {
    node.style.opacity = '1';
  };

  const handleError = () => {
    if (node.dataset.fallbackApplied === '1') return;
    node.dataset.fallbackApplied = '1';
    node.src = albumPlaceholder(item);
  };

  const apply = () => {
    delete node.dataset.fallbackApplied;
    node.src = resolveCoverUrl(item);
    if (node.complete && node.naturalWidth > 0) {
      node.style.opacity = '1';
    }
  };

  node.addEventListener('load', handleLoad);
  node.addEventListener('error', handleError);
  apply();

  return {
    update(nextAlbum) {
      if (nextAlbum?.id === item?.id && nextAlbum?.cover === item?.cover) return;
      item = nextAlbum;
      node.style.opacity = '0';
      apply();
    },
    destroy() {
      node.removeEventListener('load', handleLoad);
      node.removeEventListener('error', handleError);
    }
  };
}

export function imageFallback(event, title) {
  const image = event.currentTarget;
  if (image.dataset.fallbackApplied === '1') return;
  image.dataset.fallbackApplied = '1';
  image.src = albumPlaceholder({ title });
}

/**
 * Editorial IntersectionObserver reveal action.
 */
export function reveal(node) {
  if (
    typeof IntersectionObserver === 'undefined' ||
    (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    node.classList.add('in');
    return;
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        node.classList.add('in');
        io.disconnect();
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
  );

  io.observe(node);
  return {
    destroy() {
      io.disconnect();
    }
  };
}

/**
 * Subtle pointer-driven 3D tilt for album cards in the Discover grid.
 */
export function tilt(node) {
  if (
    typeof matchMedia === 'undefined' ||
    matchMedia('(hover: none)').matches ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  let rafId = null;

  const onMove = (e) => {
    const rect = node.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      node.style.setProperty('--ry', ((x - 0.5) * 7).toFixed(2) + 'deg');
      node.style.setProperty('--rx', ((0.5 - y) * 7).toFixed(2) + 'deg');
      node.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      node.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    });
  };

  const onLeave = () => {
    cancelAnimationFrame(rafId);
    node.style.setProperty('--rx', '0deg');
    node.style.setProperty('--ry', '0deg');
  };

  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerleave', onLeave);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', onLeave);
    }
  };
}

/**
 * Magnetic pull for high-intent actions. Uses the standalone `translate`
 * property so it never fights a component's own transform.
 */
export function magnetic(node, options = {}) {
  if (
    typeof matchMedia === 'undefined' ||
    matchMedia('(hover: none)').matches ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  const strength = options.strength ?? 0.16;
  const max = options.max ?? 7;
  let rafId = null;

  const onMove = (event) => {
    const rect = node.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      const x = Math.max(-max, Math.min(max, dx * strength));
      const y = Math.max(-max, Math.min(max, dy * strength));
      node.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    });
  };

  const onLeave = () => {
    cancelAnimationFrame(rafId);
    node.style.translate = '0px 0px';
  };

  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerleave', onLeave);

  return {
    update(next = {}) {
      options = next;
    },
    destroy() {
      cancelAnimationFrame(rafId);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', onLeave);
      node.style.translate = '';
    }
  };
}

/**
 * Publishes normalized pointer coordinates so surfaces can render a soft
 * spotlight/chrome sheen without extra JS per element.
 */
export function spotlight(node) {
  if (typeof matchMedia === 'undefined' || matchMedia('(hover: none)').matches) return;

  let rafId = null;
  const onMove = (event) => {
    const rect = node.getBoundingClientRect();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      node.style.setProperty('--spot-x', (((event.clientX - rect.left) / rect.width) * 100).toFixed(1) + '%');
      node.style.setProperty('--spot-y', (((event.clientY - rect.top) / rect.height) * 100).toFixed(1) + '%');
    });
  };

  node.addEventListener('pointermove', onMove);
  return {
    destroy() {
      cancelAnimationFrame(rafId);
      node.removeEventListener('pointermove', onMove);
    }
  };
}

/**
 * Scroll-linked conveyor belt. The node's first child holds two identical
 * groups; vertical page scroll is translated into horizontal travel, with a
 * slow idle drift so the strip is never frozen. Runs only while in view.
 */
export function conveyor(node, options = {}) {
  const track = node.firstElementChild;
  if (!track || typeof window === 'undefined') return;
  node.classList.add('hos-conveyor');
  if (
    typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  const direction = options.direction ?? 1;
  const scrollFactor = options.scroll ?? 0.55;
  const drift = options.drift ?? 22;
  let width = 0;
  let offset = 0;
  let pending = 0;
  let lastScroll = window.scrollY;
  let lastTime = 0;
  let rafId = null;
  let visible = false;
  let held = false;

  const measure = () => {
    width = track.scrollWidth / 2;
  };

  const frame = (time) => {
    const dt = lastTime ? Math.min(64, time - lastTime) : 16;
    lastTime = time;
    const y = window.scrollY;
    pending += (y - lastScroll) * scrollFactor;
    lastScroll = y;
    const step = pending * 0.16;
    pending -= step;
    offset += step + (held ? 0 : (drift * dt) / 1000);
    if (width > 0) {
      offset = ((offset % width) + width) % width;
      const x = direction > 0 ? -offset : offset - width;
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
    rafId = visible ? requestAnimationFrame(frame) : null;
  };

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && rafId === null) {
      lastTime = 0;
      lastScroll = window.scrollY;
      rafId = requestAnimationFrame(frame);
    }
  }, { rootMargin: '120px 0px' });
  io.observe(node);

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
  ro?.observe(track);
  measure();

  const hold = () => { held = true; };
  const release = () => { held = false; };
  node.addEventListener('pointerenter', hold);
  node.addEventListener('pointerleave', release);
  node.addEventListener('focusin', hold);
  node.addEventListener('focusout', release);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro?.disconnect();
      node.removeEventListener('pointerenter', hold);
      node.removeEventListener('pointerleave', release);
      node.removeEventListener('focusin', hold);
      node.removeEventListener('focusout', release);
    }
  };
}

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Scroll progress as a CSS variable. Sets --sp from -1 (below the viewport
 * centre) to 1 (above it) on the node; one shared scroll listener and frame
 * serve every node. Pass { parent: true } to measure the parent box, for
 * layers that move inside a clipped frame.
 */
const progressItems = new Set();
let progressFrame = 0;
function progressTick() {
  progressFrame = 0;
  const vh = window.innerHeight;
  for (const item of progressItems) {
    if (!item.visible) continue;
    const rect = item.box.getBoundingClientRect();
    const p = (rect.top + rect.height / 2 - vh / 2) / (vh / 2 + rect.height / 2);
    item.node.style.setProperty('--sp', Math.max(-1, Math.min(1, p)).toFixed(4));
  }
}
function progressSchedule() {
  if (!progressFrame) progressFrame = requestAnimationFrame(progressTick);
}
export function parallax(node, options = {}) {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined' || reducedMotion()) return;
  const item = { node, box: options.parent ? node.parentElement || node : node, visible: false };
  if (!progressItems.size) {
    window.addEventListener('scroll', progressSchedule, { passive: true });
    window.addEventListener('resize', progressSchedule, { passive: true });
  }
  progressItems.add(item);
  const io = new IntersectionObserver(([entry]) => {
    item.visible = entry.isIntersecting;
    if (item.visible) progressSchedule();
  }, { rootMargin: '80px 0px' });
  io.observe(item.box);
  return {
    destroy() {
      io.disconnect();
      progressItems.delete(item);
      if (!progressItems.size) {
        window.removeEventListener('scroll', progressSchedule);
        window.removeEventListener('resize', progressSchedule);
        cancelAnimationFrame(progressFrame);
        progressFrame = 0;
      }
    }
  };
}

/**
 * Pointer position inside the node as unitless --px / --py (-1 to 1), for
 * artwork that leans a few pixels towards the pointer.
 */
export function pointerShift(node) {
  if (typeof matchMedia === 'undefined' || matchMedia('(hover: none)').matches || reducedMotion()) return;
  let rafId = null;
  const onMove = (event) => {
    const rect = node.getBoundingClientRect();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      node.style.setProperty('--px', (((event.clientX - rect.left) / rect.width) * 2 - 1).toFixed(3));
      node.style.setProperty('--py', (((event.clientY - rect.top) / rect.height) * 2 - 1).toFixed(3));
    });
  };
  const onLeave = () => {
    cancelAnimationFrame(rafId);
    node.style.setProperty('--px', '0');
    node.style.setProperty('--py', '0');
  };
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerleave', onLeave);
  return {
    destroy() {
      cancelAnimationFrame(rafId);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', onLeave);
    }
  };
}

/**
 * Moves a horizontally scrollable rail as the page scrolls vertically, so the
 * rail travels without arrows. Manual scrolling and keyboard focus still work.
 */
export function scrollLinked(node, options = {}) {
  const factor = options.factor ?? 0.6;
  if (!factor || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined' || reducedMotion()) return;
  node.classList.add('hos-scroll-linked');
  let last = window.scrollY;
  let visible = false;
  let rafId = 0;
  const apply = () => {
    rafId = 0;
    const y = window.scrollY;
    const delta = y - last;
    last = y;
    if (visible && delta) node.scrollLeft += delta * factor;
  };
  const onScroll = () => {
    if (!rafId) rafId = requestAnimationFrame(apply);
  };
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = window.scrollY;
  });
  io.observe(node);
  window.addEventListener('scroll', onScroll, { passive: true });
  return {
    destroy() {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    }
  };
}
