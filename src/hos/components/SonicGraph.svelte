<script>
  /**
   * Sonic map: one record at the centre, its relatives on a hand-laid circuit.
   * Routes are orthogonal with rounded bends, like a transit diagram. Choosing a
   * station moves it to the centre; the previous centre steps back onto the
   * "where you came from" spur, so the map reads as one object changing state.
   */
  import { crossfade } from 'svelte/transition';
  import { cubicOut, expoOut } from 'svelte/easing';
  import { Spring } from 'svelte/motion';
  import { cover } from '../lib/actions.js';
  import { prefersReducedMotion } from '../lib/motion.js';

  let {
    center,
    nodes = [],
    origin = null,
    loading = false,
    onTravel,
    onOpen,
    onBack
  } = $props();

  const VIEW_W = 1000;
  const VIEW_H = 620;
  const CENTER = { x: 500, y: 300 };
  const HALF = 96;
  const BEND = 20;

  /** Each slot: where the station sits and the waypoints its route takes from the centre. */
  const SLOTS = [
    { x: 150, y: 112, route: [[CENTER.x - HALF, 300], [300, 300], [300, 112], [208, 112]] },
    { x: 868, y: 226, route: [[CENTER.x + HALF, 300], [716, 300], [716, 226], [810, 226]] },
    { x: 688, y: 84, route: [[500, CENTER.y - HALF], [500, 84], [630, 84]] },
    { x: 196, y: 472, route: [[CENTER.x - HALF, 300], [300, 300], [300, 472], [254, 472]] },
    { x: 872, y: 424, route: [[CENTER.x + HALF, 300], [716, 300], [716, 424], [814, 424]] },
    { x: 110, y: 318, route: [[CENTER.x - HALF, 300], [236, 300], [236, 318], [168, 318]] },
    { x: 668, y: 496, route: [[500, CENTER.y + HALF], [500, 496], [610, 496]] }
  ];
  const ORIGIN_SLOT = { x: 352, y: 512, route: [[500, CENTER.y + HALF], [500, 512], [398, 512]] };
  const STAGGER = [0, 90, 170, 240, 300, 350, 395];

  const reduced = prefersReducedMotion();
  const [send, receive] = crossfade({
    duration: reduced ? 0 : 820,
    easing: expoOut,
    fallback: (node, params) => ({
      delay: reduced ? 0 : params.delay || 0,
      duration: reduced ? 0 : 440,
      easing: cubicOut,
      css: (t) => `opacity:${t}; scale:${0.84 + 0.16 * t}`
    })
  });

  const springs = [...SLOTS, ORIGIN_SLOT].map(() => new Spring({ x: 0, y: 0 }, { stiffness: 0.09, damping: 0.42 }));

  let stageWidth = $state(VIEW_W);
  let unit = $derived(stageWidth / VIEW_W);
  let active = $state(-1);
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  let dragging = $state(-1);
  let stageEl = $state();

  let stations = $derived(nodes.slice(0, SLOTS.length).map((node, index) => ({ node, index, slot: SLOTS[index] })));
  let ghosts = $derived(loading ? SLOTS.slice(stations.length, 6).map((slot, i) => ({ slot, index: stations.length + i })) : []);
  let activeStation = $derived(active === SLOTS.length ? null : stations[active] || null);
  let focusOrigin = $derived(active === SLOTS.length && origin);

  /** Rounded orthogonal path through the waypoints, ending at the (possibly dragged) station. */
  function routePath(slot, offset) {
    const points = slot.route.map(([x, y]) => [x, y]);
    const last = points.length - 1;
    const dx = offset.x;
    const dy = offset.y;
    if (dx || dy) {
      const horizontal = points[last][1] === points[last - 1][1];
      points[last] = [points[last][0] + dx, points[last][1] + dy];
      if (horizontal) points[last - 1] = [points[last - 1][0], points[last - 1][1] + dy];
      else points[last - 1] = [points[last - 1][0] + dx, points[last - 1][1]];
    }
    let d = `M${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length; i += 1) {
      const [x, y] = points[i];
      const next = points[i + 1];
      if (!next) {
        d += ` L${x} ${y}`;
        break;
      }
      const [px, py] = points[i - 1];
      const inLen = Math.hypot(x - px, y - py);
      const outLen = Math.hypot(next[0] - x, next[1] - y);
      const r = Math.min(BEND, inLen / 2, outLen / 2);
      if (r < 1) {
        d += ` L${x} ${y}`;
        continue;
      }
      const ax = x - ((x - px) / inLen) * r;
      const ay = y - ((y - py) / inLen) * r;
      const bx = x + ((next[0] - x) / outLen) * r;
      const by = y + ((next[1] - y) / outLen) * r;
      d += ` L${ax.toFixed(1)} ${ay.toFixed(1)} Q${x} ${y} ${bx.toFixed(1)} ${by.toFixed(1)}`;
    }
    return d;
  }

  const place = (slot, offset) =>
    `left:${(slot.x / VIEW_W) * 100}%;top:${(slot.y / VIEW_H) * 100}%;translate:calc(-50% + ${(offset.x * unit).toFixed(1)}px) calc(-50% + ${(offset.y * unit).toFixed(1)}px)`;

  /* ---- Drag with spring return ---- */
  let dragState = null;
  let suppressClick = false;

  function startDrag(event, index) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    dragState = { index, x: event.clientX, y: event.clientY, moved: false, id: event.pointerId, el: event.currentTarget };
  }

  function moveDrag(event) {
    if (!dragState || event.pointerId !== dragState.id) return;
    const dx = (event.clientX - dragState.x) / (unit * zoom);
    const dy = (event.clientY - dragState.y) / (unit * zoom);
    if (!dragState.moved && Math.hypot(dx, dy) < 7) return;
    if (!dragState.moved) {
      dragState.moved = true;
      dragging = dragState.index;
      dragState.el.setPointerCapture?.(dragState.id);
    }
    // Rubber band: the further it is pulled, the less it gives.
    const limit = 84;
    const soften = (v) => (limit * v) / (limit + Math.abs(v));
    springs[dragState.index].set({ x: soften(dx) * 1.6, y: soften(dy) * 1.6 }, { instant: true });
  }

  function endDrag(event) {
    if (!dragState || (event && event.pointerId !== dragState.id)) return;
    if (dragState.moved) {
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
      if (reduced) springs[dragState.index].set({ x: 0, y: 0 }, { instant: true });
      else springs[dragState.index].target = { x: 0, y: 0 };
    }
    dragging = -1;
    dragState = null;
  }

  function travel(node) {
    if (suppressClick) return;
    active = -1;
    onTravel?.(node);
  }

  /* ---- Zoom ---- */
  const clampZoom = (value) => Math.min(1.6, Math.max(1, value));
  function setZoom(next) {
    zoom = clampZoom(next);
    const maxX = ((zoom - 1) * stageWidth) / 2;
    const maxY = ((zoom - 1) * stageWidth * (VIEW_H / VIEW_W)) / 2;
    pan = { x: Math.min(maxX, Math.max(-maxX, pan.x)), y: Math.min(maxY, Math.max(-maxY, pan.y)) };
  }
  function onWheel(event) {
    // Plain scrolling stays with the page; pinch or Ctrl/⌘ + wheel zooms the map.
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const step = Math.max(-0.12, Math.min(0.12, -event.deltaY * 0.004));
    setZoom(zoom * (1 + step));
  }
  $effect(() => {
    if (!stageEl) return;
    stageEl.addEventListener('wheel', onWheel, { passive: false });
    return () => stageEl.removeEventListener('wheel', onWheel);
  });

  let panState = null;
  function startPan(event) {
    if (zoom <= 1 || event.target.closest('button')) return;
    panState = { x: event.clientX - pan.x, y: event.clientY - pan.y, id: event.pointerId };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function movePan(event) {
    if (!panState || event.pointerId !== panState.id) return;
    pan = { x: event.clientX - panState.x, y: event.clientY - panState.y };
    setZoom(zoom);
  }
  function endPan() {
    panState = null;
  }

  // A new centre always starts un-highlighted and un-dragged.
  $effect(() => {
    center?.id;
    active = -1;
  });
</script>

<div class="sg" class:is-loading={loading} class:has-active={active >= 0} class:is-dragging={dragging >= 0}>
  <div
    class="sg-stage"
    role="group"
    aria-label={`Sonic map around ${center.title}. ${stations.length} connected records.`}
    bind:this={stageEl}
    bind:clientWidth={stageWidth}
    onpointerdown={startPan}
    onpointermove={movePan}
    onpointerup={endPan}
    onpointercancel={endPan}
    onpointerleave={() => {
      if (!stageEl?.contains(document.activeElement)) active = -1;
    }}
  >
    <div class="sg-plane" style={`transform:translate3d(${pan.x.toFixed(1)}px, ${pan.y.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`}>
      <span class="sg-halo" aria-hidden="true"></span>

      <svg class="sg-routes" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} aria-hidden="true" focusable="false">
        {#key center.id}
          <g>
            {#each ghosts as ghost (ghost.index)}
              <path class="sg-route ghost" d={routePath(ghost.slot, { x: 0, y: 0 })} pathLength="1" style={`--d:${STAGGER[ghost.index]}ms`} />
            {/each}
            {#if origin}
              <path
                id="sg-route-origin"
                class="sg-route origin"
                class:live={active === SLOTS.length}
                d={routePath(ORIGIN_SLOT, springs[SLOTS.length].current)}
                pathLength="1"
                style="--d:120ms"
              />
            {/if}
            {#each stations as station (station.node.id)}
              <path
                id={`sg-route-${station.index}`}
                class="sg-route"
                class:live={active === station.index}
                d={routePath(station.slot, springs[station.index].current)}
                pathLength="1"
                style={`--d:${STAGGER[station.index]}ms`}
              />
            {/each}
            {#if !reduced}
              {#each stations as station (station.node.id)}
                <circle class="sg-spark" class:live={active === station.index} r="3.2">
                  <animateMotion dur={`${5.4 + station.index * 0.7}s`} begin={`${0.9 + station.index * 0.45}s`} repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="linear">
                    <mpath href={`#sg-route-${station.index}`} />
                  </animateMotion>
                </circle>
              {/each}
            {/if}
            <circle class="sg-junction" cx="300" cy="300" r="4" />
            <circle class="sg-junction" cx="716" cy="300" r="4" />
            {#if origin && stations.length > 6}<circle class="sg-junction" cx="500" cy="496" r="4" />{/if}
          </g>
        {/key}
      </svg>

      {#each [center] as record (record.id)}
        <button
          type="button"
          class="sg-center"
          style={`left:${(CENTER.x / VIEW_W) * 100}%;top:${(CENTER.y / VIEW_H) * 100}%`}
          in:receive={{ key: record.id }}
          out:send={{ key: record.id }}
          onclick={() => onOpen?.(record)}
          aria-label={`${record.title} by ${record.artist}, the record you are exploring from. Open record.`}
          data-cursor="view"
          data-cursor-label="Open"
        >
          <img use:cover={record} alt="" draggable="false" />
          <span class="sg-center-ring" aria-hidden="true"></span>
        </button>
      {/each}

      {#if origin}
        {#each [origin] as record (record.id)}
          <button
            type="button"
            class="sg-node is-origin"
            class:active={active === SLOTS.length}
            style={place(ORIGIN_SLOT, springs[SLOTS.length].current)}
            in:receive={{ key: record.id }}
            out:send={{ key: record.id }}
            onclick={() => {
              if (!suppressClick) onBack?.(record);
            }}
            onpointerenter={() => (active = SLOTS.length)}
            onfocus={() => (active = SLOTS.length)}
            onpointerdown={(event) => startDrag(event, SLOTS.length)}
            onpointermove={moveDrag}
            onpointerup={endDrag}
            onpointercancel={endDrag}
            aria-label={`Go back to ${record.title} by ${record.artist}, where you came from`}
            data-cursor="view"
            data-cursor-label={dragging === SLOTS.length ? 'Drag' : 'Back'}
          >
            <span class="sg-art"><img use:cover={record} alt="" draggable="false" /></span>
            <span class="sg-label"><em>Came from</em><strong>{record.title}</strong></span>
          </button>
        {/each}
      {/if}

      {#each stations as station (station.node.id)}
        <button
          type="button"
          class="sg-node"
          class:active={active === station.index}
          class:dragging={dragging === station.index}
          class:label-left={station.slot.x > 760}
          style={place(station.slot, springs[station.index].current)}
          in:receive={{ key: station.node.id, delay: reduced ? 0 : 260 + STAGGER[station.index] }}
          out:send={{ key: station.node.id }}
          onclick={() => travel(station.node)}
          onpointerenter={() => (active = station.index)}
          onfocus={() => (active = station.index)}
          onpointerdown={(event) => startDrag(event, station.index)}
          onpointermove={moveDrag}
          onpointerup={endDrag}
          onpointercancel={endDrag}
          aria-label={`${station.node.title} by ${station.node.artist}. ${station.node.relationLabel}: ${station.node.reason}. Travel here.`}
          data-cursor="view"
          data-cursor-label={dragging === station.index ? 'Drag' : 'Travel'}
        >
          <span class="sg-art"><img use:cover={station.node} alt="" draggable="false" loading="lazy" /></span>
          <span class="sg-label"><strong>{station.node.title}</strong><small>{station.node.artist}</small></span>
        </button>
      {/each}

      {#each ghosts as ghost (ghost.index)}
        <span class="sg-ghost" style={`${place(ghost.slot, { x: 0, y: 0 })};--d:${STAGGER[ghost.index]}ms`} aria-hidden="true"></span>
      {/each}
    </div>

    <div class="sg-tools" role="group" aria-label="Map zoom">
      <button type="button" onclick={() => setZoom(zoom - 0.2)} disabled={zoom <= 1} aria-label="Zoom out">−</button>
      <button type="button" onclick={() => setZoom(zoom + 0.2)} disabled={zoom >= 1.6} aria-label="Zoom in">+</button>
      {#if zoom > 1}
        <button type="button" class="wide" onclick={() => { pan = { x: 0, y: 0 }; zoom = 1; }}>Reset</button>
      {/if}
    </div>
  </div>

  <div class="sg-readout" aria-live="polite">
    {#if activeStation}
      {#key activeStation.node.id}
        <div class="sg-readout-in">
          <span class="sg-relation">{activeStation.node.relationLabel}</span>
          <p><strong>{activeStation.node.title}</strong> — {activeStation.node.reason}</p>
          <span class="sg-readout-actions">
            <button type="button" onclick={() => travel(activeStation.node)}>Travel here</button>
            <button type="button" onclick={() => onOpen?.(activeStation.node)}>Open record</button>
          </span>
        </div>
      {/key}
    {:else if focusOrigin}
      <div class="sg-readout-in">
        <span class="sg-relation">Where you came from</span>
        <p><strong>{origin.title}</strong> — the last stop on your path.</p>
        <span class="sg-readout-actions"><button type="button" onclick={() => onBack?.(origin)}>Go back</button></span>
      </div>
    {:else}
      <p class="sg-hint">
        {#if loading}Tracing what connects to <strong>{center.title}</strong>…
        {:else if !stations.length}No routes out of this record yet.
        {:else}{stations.length} routes out of <strong>{center.title}</strong>. Point at a record to see why it is here. Select it to travel.{/if}
      </p>
    {/if}
  </div>
</div>

<style>
  .sg { --node: 10.6%; --core: 19.2%; position: relative; }

  .sg-stage {
    position: relative;
    width: 100%;
    aspect-ratio: 1000 / 620;
    overflow: hidden;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-xl);
    background:
      radial-gradient(ellipse 58% 62% at 50% 48%, color-mix(in srgb, var(--atmo-dominant) 16%, transparent), transparent 72%),
      color-mix(in srgb, var(--color-surface) 46%, transparent);
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  /* Faint survey grid: gives the routes something to be aligned to. */
  .sg-stage::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
    background-size: 4.8% 7.742%;
    mask-image: radial-gradient(ellipse 70% 70% at 50% 50%, #000 10%, transparent 82%);
    opacity: 0.7;
    pointer-events: none;
  }

  .sg-plane { position: absolute; inset: 0; transform-origin: 50% 50%; transition: transform var(--dur-base) var(--ease-out); }
  .sg-stage:active .sg-plane { transition-duration: 0ms; }

  .sg-halo {
    position: absolute;
    left: 50%;
    top: 48.4%;
    width: 46%;
    aspect-ratio: 1;
    translate: -50% -50%;
    border-radius: 50%;
    background: radial-gradient(circle, var(--node-halo), transparent 66%);
    opacity: calc(0.75 * var(--atmo-intensity, 1));
    pointer-events: none;
  }

  .sg-routes { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }

  .sg-route {
    fill: none;
    stroke: var(--route-idle);
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: sg-draw 900ms var(--ease-out) var(--d, 0ms) both;
    transition: stroke var(--dur-base) var(--ease-out), stroke-width var(--dur-base) var(--ease-out), opacity var(--dur-base) var(--ease-out);
  }
  .sg-route.live { stroke: var(--route-live); stroke-width: 2.4; filter: drop-shadow(0 0 5px color-mix(in srgb, var(--atmo-highlight) 55%, transparent)); }
  .sg-route.origin { stroke-dasharray: 0.02 0.03; animation-name: sg-fade; }
  .sg-route.ghost { opacity: 0.5; animation: sg-draw 1100ms var(--ease-out) var(--d, 0ms) both, sg-breathe 1.8s var(--ease-in-out) 1.1s infinite alternate; }
  .has-active .sg-route:not(.live) { opacity: 0.32; }

  .sg-junction { fill: var(--color-background); stroke: var(--route-idle); stroke-width: 1.4; vector-effect: non-scaling-stroke; animation: sg-fade 500ms var(--ease-out) 380ms both; }

  .sg-spark { fill: var(--atmo-highlight); opacity: 0.42; transition: opacity var(--dur-base) var(--ease-out); }
  .sg-spark.live { opacity: 1; filter: drop-shadow(0 0 4px var(--atmo-highlight)); }
  .has-active .sg-spark:not(.live), .is-dragging .sg-spark { opacity: 0; }

  @keyframes sg-draw { to { stroke-dashoffset: 0; } }
  @keyframes sg-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes sg-breathe { to { opacity: 0.18; } }

  .sg-center, .sg-node { position: absolute; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; touch-action: none; }

  .sg-center {
    width: var(--core);
    aspect-ratio: 1;
    translate: -50% -50%;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-deep), 0 0 0 1px var(--atmo-border);
    z-index: 3;
    view-transition-name: none;
    transition: scale var(--dur-base) var(--spring-soft), box-shadow var(--dur-accent) var(--ease-out);
  }
  .sg-center img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; }
  .sg-center:hover, .sg-center:focus-visible { scale: 1.025; }
  .sg-center-ring {
    position: absolute;
    inset: -9%;
    border: 1px solid var(--atmo-border);
    border-radius: calc(var(--radius-md) + 14px);
    opacity: 0.8;
    pointer-events: none;
    animation: sg-ring 3.6s var(--ease-in-out) infinite alternate;
  }
  @keyframes sg-ring { from { scale: 0.985; opacity: 0.35; } to { scale: 1.02; opacity: 0.85; } }

  .sg-node { width: var(--node); z-index: 2; transition: opacity var(--dur-base) var(--ease-out); }
  .sg-node.dragging { z-index: 5; cursor: grabbing; }
  .sg-art {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-soft), 0 0 0 1px var(--color-border-subtle);
    transition: scale var(--dur-base) var(--spring-soft), box-shadow var(--dur-base) var(--ease-out), filter var(--dur-base) var(--ease-out);
  }
  .sg-art img { width: 100%; height: 100%; object-fit: cover; filter: saturate(0.9) brightness(0.92); transition: filter var(--dur-base) var(--ease-out); }
  .sg-node.active .sg-art, .sg-node:focus-visible .sg-art { scale: 1.05; box-shadow: var(--shadow-lift), 0 0 0 1.5px var(--atmo-highlight), 0 0 28px var(--node-halo); }
  .sg-node.active .sg-art img { filter: none; }
  .sg-node.dragging .sg-art { scale: 1.09; }
  .has-active .sg-node:not(.active) { opacity: 0.42; }
  .sg-node:focus-visible { outline: none; }

  .sg-label {
    position: absolute;
    left: 50%;
    top: calc(100% + 9px);
    width: 190%;
    translate: -50% 0;
    display: grid;
    gap: 1px;
    text-align: center;
    pointer-events: none;
  }
  .sg-label strong { overflow: hidden; color: var(--color-text-primary); font: 400 clamp(0.82rem, 1.1vw, 1.02rem)/1.15 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .sg-label small, .sg-label em { overflow: hidden; color: var(--color-text-muted); font: normal 500 clamp(9px, 0.74vw, 10.5px)/1.3 var(--font-sans); text-overflow: ellipsis; white-space: nowrap; }
  .sg-label em { color: var(--atmo-highlight); font-family: var(--font-mono); letter-spacing: 0.08em; text-transform: uppercase; }

  .sg-node.is-origin { width: calc(var(--node) * 0.78); }
  .sg-node.is-origin .sg-art { border-radius: 50%; }
  .sg-node.is-origin .sg-art img { filter: saturate(0.6) brightness(0.8); }

  .sg-ghost {
    position: absolute;
    width: var(--node);
    aspect-ratio: 1;
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-sm);
    animation: sg-fade 400ms var(--ease-out) calc(500ms + var(--d, 0ms)) both, sg-breathe 1.6s var(--ease-in-out) 1.2s infinite alternate;
  }

  .sg-tools { position: absolute; right: 14px; bottom: 14px; z-index: 6; display: flex; gap: 4px; padding: 4px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: color-mix(in srgb, var(--color-surface-raised) 88%, transparent); }
  .sg-tools button { min-width: 30px; height: 30px; padding: 0 9px; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 14px/1 var(--font-mono); cursor: pointer; }
  .sg-tools button.wide { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; }
  .sg-tools button:hover:not(:disabled) { background: color-mix(in srgb, var(--atmo-highlight) 16%, transparent); color: var(--color-text-primary); }
  .sg-tools button:disabled { opacity: 0.35; cursor: default; }

  .sg-readout { min-height: 74px; margin-top: 16px; padding: 0 4px; }
  .sg-readout-in { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px 18px; animation: sg-readout 260ms var(--ease-out) both; }
  @keyframes sg-readout { from { opacity: 0; transform: translateY(4px); } }
  .sg-relation { padding: 6px 11px; border: 1px solid var(--atmo-border); border-radius: var(--radius-pill); color: var(--atmo-highlight); font: 500 10px/1 var(--font-mono); letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; }
  .sg-readout p { margin: 0; color: var(--color-text-secondary); font-size: var(--text-sm); line-height: 1.5; }
  .sg-readout strong { color: var(--color-text-primary); font-weight: 500; }
  .sg-hint { padding-top: 8px; color: var(--color-text-muted) !important; }
  .sg-readout-actions { display: flex; gap: 6px; }
  .sg-readout-actions button { min-height: 34px; padding: 0 13px; border: 1px solid var(--color-border); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 12px var(--font-sans); cursor: pointer; white-space: nowrap; }
  .sg-readout-actions button:first-child { border-color: var(--atmo-highlight); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .sg-readout-actions button:hover { border-color: var(--color-border-strong); color: var(--color-text-primary); }
  .sg-readout-actions button:first-child:hover { color: var(--atmo-on-accent); }

  @media (max-width: 1100px) {
    .sg { --node: 11.4%; }
    .sg-readout-in { grid-template-columns: 1fr; justify-items: start; }
  }

  @media (prefers-reduced-motion: reduce) {
    .sg-route, .sg-junction, .sg-ghost, .sg-center-ring { animation: none; stroke-dashoffset: 0; }
    .sg-art, .sg-center { transition: none; }
  }
</style>
