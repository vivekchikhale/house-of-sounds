<script>
  import { genreFamily } from '../lib/discovery.js';

  let { albums = [], onOpenAlbum } = $props();

  const W = 640;
  const H = 216;
  const PAD = 30;
  const AMP = 58;
  const CY = 104;
  const TURNS = 2.2;
  const PHASE = 0.5;
  const TONES = [
    'var(--atmo-highlight)',
    'color-mix(in srgb, var(--atmo-highlight) 45%, #c9895a)',
    'color-mix(in srgb, var(--atmo-highlight) 40%, #7fae95)',
    'color-mix(in srgb, var(--atmo-highlight) 40%, #a98bc4)',
    'color-mix(in srgb, var(--atmo-highlight) 40%, #c9b56a)',
    'var(--color-text-muted)'
  ];

  let records = $derived(
    albums
      .filter((album) => album?.title)
      .slice(0, 24)
      .map((album) => ({ album, family: genreFamily(album.genre) || 'Unsorted' }))
  );
  let slots = $derived(Math.max(records.length, 14));
  let families = $derived.by(() => {
    const counts = new Map();
    for (const record of records) counts.set(record.family, (counts.get(record.family) || 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count], index) => ({ name, count, tone: TONES[Math.min(index, TONES.length - 1)] }));
  });
  const toneFor = (family) => families.find((item) => item.name === family)?.tone || TONES[5];

  const xAt = (t) => PAD + t * (W - PAD * 2);
  const wave = (t) => Math.sin(t * Math.PI * 2 * TURNS + PHASE);
  const strand = (sign) => {
    let d = '';
    for (let step = 0; step <= 96; step += 1) {
      const t = step / 96;
      d += `${step ? 'L' : 'M'}${xAt(t).toFixed(1)} ${(CY + sign * AMP * wave(t)).toFixed(1)}`;
    }
    return d;
  };
  const strandA = strand(1);
  const strandB = strand(-1);

  let rungs = $derived(
    Array.from({ length: slots }, (_, index) => {
      const t = (index + 0.5) / slots;
      const lift = wave(t);
      return {
        index,
        x: xAt(t),
        y1: CY + AMP * lift,
        y2: CY - AMP * lift,
        depth: 0.4 + Math.abs(lift) * 0.6,
        record: records[index] || null
      };
    })
  );

  let active = $state(-1);
  let hotFamily = $state('');
  let activeRecord = $derived(active >= 0 ? records[active] : null);
</script>

<figure class="strand" class:empty={!records.length}>
  <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={records.length ? `Your collection as a strand: ${records.length} records across ${families.length} styles` : 'An empty strand. Records you log fill it in.'}>
    <path class="strand-line a" d={strandA} pathLength="1" />
    <path class="strand-line b" d={strandB} pathLength="1" />
    {#each rungs as rung (rung.index)}
      {#if rung.record}
        {@const tone = toneFor(rung.record.family)}
        <g
          class="rung live"
          class:on={active === rung.index}
          class:dim={(hotFamily && hotFamily !== rung.record.family) || (active >= 0 && active !== rung.index)}
          role="button"
          tabindex="0"
          aria-label={`${rung.record.album.title} by ${rung.record.album.artist}, ${rung.record.family}`}
          style={`--tone:${tone}; --i:${rung.index}; --depth:${rung.depth.toFixed(2)}`}
          onpointerenter={() => (active = rung.index)}
          onpointerleave={() => (active = -1)}
          onfocus={() => (active = rung.index)}
          onblur={() => (active = -1)}
          onclick={() => onOpenAlbum?.(rung.record.album)}
          onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onOpenAlbum?.(rung.record.album);
            }
          }}
        >
          <line class="hit" x1={rung.x} y1={Math.min(rung.y1, rung.y2) - 10} x2={rung.x} y2={Math.max(rung.y1, rung.y2) + 10} />
          <line class="bar" x1={rung.x} y1={rung.y1} x2={rung.x} y2={rung.y2} />
          <circle cx={rung.x} cy={rung.y1} r="4.2" />
          <circle cx={rung.x} cy={rung.y2} r="4.2" />
        </g>
      {:else}
        <g class="rung ghost" style={`--i:${rung.index}; --depth:${rung.depth.toFixed(2)}`} aria-hidden="true">
          <line class="bar" x1={rung.x} y1={rung.y1} x2={rung.x} y2={rung.y2} />
          <circle cx={rung.x} cy={rung.y1} r="2.4" />
          <circle cx={rung.x} cy={rung.y2} r="2.4" />
        </g>
      {/if}
    {/each}
  </svg>

  <figcaption>
    <p class="strand-read" aria-live="polite">
      {#if activeRecord}
        <strong>{activeRecord.album.title}</strong>
        <span>{activeRecord.album.artist}{activeRecord.album.year ? ` · ${activeRecord.album.year}` : ''} · {activeRecord.family}</span>
      {:else if records.length}
        <strong>{records.length} {records.length === 1 ? 'record' : 'records'}, {families.length} {families.length === 1 ? 'style' : 'styles'}</strong>
        <span>Each pair is one record you kept. Point at one to read it.</span>
      {:else}
        <strong>An empty strand</strong>
        <span>Every record you log or save adds one pair, coloured by its style.</span>
      {/if}
    </p>
    {#if families.length}
      <ul class="strand-key" aria-label="Styles in your collection">
        {#each families.slice(0, 6) as family (family.name)}
          <li>
            <button
              type="button"
              style={`--tone:${family.tone}`}
              class:on={hotFamily === family.name}
              aria-pressed={hotFamily === family.name}
              onpointerenter={() => (hotFamily = family.name)}
              onpointerleave={() => (hotFamily = '')}
              onclick={() => (hotFamily = hotFamily === family.name ? '' : family.name)}
            >
              <i aria-hidden="true"></i>{family.name}<small>{family.count}</small>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </figcaption>
</figure>

<style>
  .strand { position: relative; min-width: 0; margin: 0; padding: 18px 18px 16px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background:
    radial-gradient(ellipse 70% 80% at 50% 40%, color-mix(in srgb, var(--atmo-glow) 55%, transparent), transparent 100%),
    color-mix(in srgb, var(--color-surface) 70%, transparent); }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  .strand-line { fill: none; stroke: var(--color-text-primary); stroke-width: 1.4; stroke-linecap: round; opacity: .55; stroke-dasharray: 1; stroke-dashoffset: 0; animation: strand-draw 1500ms var(--ease-out) both; }
  .strand-line.b { opacity: .3; animation-delay: 140ms; }
  @keyframes strand-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  .rung { opacity: 0; animation: rung-in 520ms var(--ease-out) forwards; animation-delay: calc(260ms + var(--i) * 42ms); }
  @keyframes rung-in { from { opacity: 0; transform: translateY(6px); } to { opacity: var(--depth, 1); transform: none; } }
  .rung .bar { stroke: var(--color-text-muted); stroke-width: 1; stroke-dasharray: 2 4; }
  .rung.ghost circle { fill: var(--color-text-muted); opacity: .6; }
  .rung.live { cursor: pointer; outline: none; transition: opacity 200ms var(--ease-out); }
  .rung.live .bar { stroke: var(--tone); stroke-width: 2.2; stroke-dasharray: none; stroke-linecap: round; transition: stroke-width 200ms var(--ease-out); }
  .rung.live circle { fill: var(--tone); stroke: var(--color-background); stroke-width: 1.5; transform-box: fill-box; transform-origin: center; transition: transform 220ms var(--ease-spring); }
  .rung .hit { stroke: transparent; stroke-width: 18; }
  .rung.live.on, .rung.live:focus-visible { opacity: 1 !important; }
  .rung.live.on .bar, .rung.live:focus-visible .bar { stroke-width: 3.4; }
  .rung.live.on circle, .rung.live:focus-visible circle { transform: scale(1.5); }
  .rung.live.dim { opacity: .22 !important; }
  figcaption { display: grid; gap: 12px; margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--color-border-subtle); }
  .strand-read { min-height: 38px; margin: 0; display: grid; gap: 3px; }
  .strand-read strong { overflow: hidden; color: var(--color-text-primary); font: 400 1.2rem/1.1 var(--font-display); text-overflow: ellipsis; white-space: nowrap; }
  .strand-read span { color: var(--color-text-muted); font-size: 12px; line-height: 1.4; }
  .strand-key { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
  .strand-key button { display: inline-flex; align-items: center; gap: 7px; min-height: 28px; padding: 0 10px; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-pill); background: transparent; color: var(--color-text-secondary); font: 500 11px var(--font-sans); cursor: pointer; transition: border-color 160ms, color 160ms, background 160ms; }
  .strand-key button:hover, .strand-key button.on { border-color: var(--tone); color: var(--color-text-primary); background: color-mix(in srgb, var(--tone) 12%, transparent); }
  .strand-key i { width: 8px; height: 8px; border-radius: 50%; background: var(--tone); }
  .strand-key small { color: var(--color-text-muted); font: 10px var(--font-mono); }
  @media (pointer: coarse) { .strand-key button { min-height: 36px; } }
  @media (prefers-reduced-motion: reduce) {
    .strand-line { animation: none; }
    .rung { animation: none; opacity: var(--depth, 1); }
    .rung.live circle { transition: none; }
  }
</style>
