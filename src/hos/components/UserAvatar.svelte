<script>
  /** Genuine user images with consistent initials as the fallback. */
  let { member, size = 40, ring = false } = $props();
  let imageFailed = $state(false);
  $effect(() => {
    member?.avatarUrl;
    imageFailed = false;
  });
  let initials = $derived(
    String(member?.name || member?.username || '?')
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
  );
</script>

<span
  class="avatar"
  class:me={member?.isMe}
  class:ring
  style={`--size:${size}px;--hue:${member?.hue ?? 210}`}
  aria-hidden="true"
>{#if member?.avatarUrl && !imageFailed}<img src={member.avatarUrl} alt="" onerror={() => (imageFailed = true)} />{:else}{initials}{/if}</span>

<style>
  .avatar {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background:
      radial-gradient(circle at 30% 24%, hsl(var(--hue) 46% 62% / 0.9), transparent 62%),
      linear-gradient(150deg, hsl(var(--hue) 34% 34%), hsl(calc(var(--hue) + 38) 30% 20%));
    color: hsl(var(--hue) 40% 94%);
    font: 500 calc(var(--size) * 0.36) / 1 var(--font-display);
    letter-spacing: 0.01em;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
    user-select: none;
    overflow: hidden;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
  }
  .avatar.me {
    background:
      radial-gradient(circle at 30% 24%, color-mix(in srgb, var(--atmo-highlight) 80%, transparent), transparent 64%),
      linear-gradient(150deg, var(--atmo-dominant), var(--atmo-secondary));
    color: var(--atmo-on-accent);
  }
  .avatar.ring { box-shadow: 0 0 0 2px var(--color-background), 0 0 0 3px var(--atmo-border); }
</style>
