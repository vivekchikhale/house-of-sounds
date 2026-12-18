<script>
  let { days = [], compact = false, label = 'Last 13 weeks of listening' } = $props();

  let activeDays = $derived(days.filter((day) => day.count > 0).length);
</script>

<div class="heatmap" class:compact aria-label={label}>
  <div class="heatmap-top">
    <span class="heatmap-title">Listening activity</span>
    <span class="heatmap-sum">{activeDays} active {activeDays === 1 ? 'day' : 'days'}</span>
  </div>

  <div class="heatmap-grid" role="img" aria-label={label}>
    {#each days as day (day.key)}
      <span
        class="heat-cell"
        class:level-1={day.level === 1}
        class:level-2={day.level === 2}
        class:level-3={day.level === 3}
        class:level-4={day.level === 4}
        title={`${day.label} · ${day.count} ${day.count === 1 ? 'record' : 'records'}`}
      ></span>
    {/each}
  </div>

  <div class="heatmap-legend">
    <span>Quiet</span>
    <span class="legend-cell"></span>
    <span class="legend-cell level-1"></span>
    <span class="legend-cell level-2"></span>
    <span class="legend-cell level-3"></span>
    <span class="legend-cell level-4"></span>
    <span>Loud</span>
  </div>
</div>

<style>
  .heatmap {
    padding: 16px 18px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-surface) 66%, transparent);
  }

  .heatmap-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }

  .heatmap-title {
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .heatmap-sum {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 8.5px;
  }

  .heatmap-grid {
    display: grid;
    grid-template-rows: repeat(7, 1fr);
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 3px;
  }

  .heat-cell {
    aspect-ratio: 1;
    min-height: 8px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color-text-primary) 6%, transparent);
    transition: background var(--dur-micro) var(--ease-out), transform var(--dur-micro) var(--ease-out);
  }

  .heat-cell:hover {
    transform: scale(1.35);
    outline: 1px solid var(--atmo-highlight);
  }

  .heat-cell.level-1,
  .legend-cell.level-1 {
    background: color-mix(in srgb, var(--atmo-dominant) 32%, transparent);
  }

  .heat-cell.level-2,
  .legend-cell.level-2 {
    background: color-mix(in srgb, var(--atmo-dominant) 58%, transparent);
  }

  .heat-cell.level-3,
  .legend-cell.level-3 {
    background: color-mix(in srgb, var(--atmo-highlight) 74%, transparent);
  }

  .heat-cell.level-4,
  .legend-cell.level-4 {
    background: var(--atmo-highlight);
    box-shadow: 0 0 7px color-mix(in srgb, var(--atmo-highlight) 46%, transparent);
  }

  .heatmap-legend {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 11px;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .heatmap-legend span:first-child {
    margin-right: 2px;
  }

  .heatmap-legend span:last-child {
    margin-left: 2px;
  }

  .legend-cell {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color-text-primary) 6%, transparent);
  }

  .compact {
    padding: 12px 14px;
  }

  .compact .heatmap-grid {
    gap: 2px;
  }

  .compact .heatmap-legend {
    display: none;
  }
</style>
