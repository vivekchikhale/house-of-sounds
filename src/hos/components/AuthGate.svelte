<script>
  /**
   * The door between the landing page and the house: create an account, sign
   * in, recover a password, or look around as a guest. Accounts are real
   * (see src/hos/lib/auth.js) and follow the listener to any device.
   *
   * Motion: one entrance for the whole screen. After that, things only move
   * in answer to the listener: the record slides further out of its sleeve
   * for "Create account" and turns while a request is in flight.
   */
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import {
    MIN_PASSWORD,
    accountBackendConfigured,
    checkUsername,
    continueAsGuest,
    currentAccount,
    hasSignedInBefore,
    normalizeUsername,
    passwordStrength,
    requestPasswordReset,
    resendConfirmation,
    signIn,
    signInWith,
    signUp,
    updatePassword,
    usernameProblem
  } from '../lib/auth.js';
  import { listMembers } from '../lib/community.js';

  let { cover = '', album = null, initialView = '', light = false, onDone, onBack } = $props();

  // in | up | sent | forgot | forgot-sent | reset | expired
  // svelte-ignore state_referenced_locally
  let view = $state(initialView || (hasSignedInBefore() ? 'in' : 'up'));
  let busy = $state('');
  let errors = $state({});
  let showPassword = $state(false);
  let name = $state('');
  let username = $state('');
  let email = $state('');
  let password = $state('');
  let sentTo = $state('');
  let resendIn = $state(0);
  let resendNote = $state('');
  let handleState = $state('idle'); // idle | checking | free | taken | invalid | unknown
  const accountServiceReady = accountBackendConfigured();
  const googleAuthEnabled = import.meta.env.VITE_ENABLE_GOOGLE_AUTH === 'true';

  const reserved = listMembers().map((member) => member.username);
  const STRENGTH = ['', 'Too short', 'Fair', 'Good', 'Strong'];
  let strength = $derived(passwordStrength(password));
  let showsAccountForm = $derived(view === 'in' || view === 'up');

  const HEADINGS = {
    in: ['Welcome back.', 'Sign in to pick up your diary where you left it.'],
    up: ['Take a name in the house.', 'A minute now, and your listening follows you to every device.'],
    sent: ['Check your inbox.', ''],
    forgot: ['Forgot your password?', 'Enter your e-mail and we will send a link to choose a new one.'],
    'forgot-sent': ['Check your inbox.', ''],
    reset: ['Choose a new password.', 'Pick something you do not use anywhere else.'],
    expired: ['That link has expired.', 'Reset links work once, and only for a short while. Ask for a fresh one.']
  };

  async function go(next, focusId = '') {
    view = next;
    errors = {};
    password = '';
    showPassword = false;
    resendNote = '';
    await tick();
    const target = focusId ? document.getElementById(focusId) : document.getElementById('auth-title');
    target?.focus({ preventScroll: true });
  }

  // Say whether the handle is free while it is being typed.
  $effect(() => {
    const handle = normalizeUsername(username);
    if (view !== 'up' || !handle) {
      handleState = 'idle';
      return;
    }
    const problem = usernameProblem(handle, reserved);
    if (problem) {
      handleState = problem.includes('taken') ? 'taken' : handle.length < 3 ? 'idle' : 'invalid';
      return;
    }
    handleState = 'checking';
    let stale = false;
    const timer = setTimeout(async () => {
      const free = await checkUsername(handle);
      if (stale) return;
      handleState = free === null ? 'unknown' : free ? 'free' : 'taken';
    }, 380);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });

  $effect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => (resendIn -= 1), 1000);
    return () => clearTimeout(timer);
  });

  function clearError(field) {
    if (errors[field] || errors.form) errors = { ...errors, [field]: '', form: '', unconfirmed: false };
  }

  function focusFirstError() {
    const first = ['name', 'username', 'email', 'password'].find((field) => errors[field]);
    if (first) document.getElementById(`auth-${first}`)?.focus();
  }

  async function run(kind, task) {
    if (busy) return;
    busy = kind;
    errors = {};
    try {
      await task();
    } catch (error) {
      const detail = String(error?.message || '');
      errors = { form: detail.includes('Missing Supabase environment variable')
        ? 'Account sign-in is not connected yet. Guest mode keeps your listening data on this device.'
        : 'Something went wrong. Check your connection and try again.' };
    } finally {
      busy = '';
    }
  }

  function submit(event) {
    event.preventDefault();
    run('form', async () => {
      if (view === 'up') {
        const result = await signUp({ name, username, email, password }, { reserved });
        if (!result.ok) {
          errors = result.errors || {};
          await tick();
          focusFirstError();
          return;
        }
        if (result.needsConfirm) {
          sentTo = result.email;
          resendIn = 30;
          await go('sent');
          return;
        }
        onDone?.(result.account);
      } else if (view === 'in') {
        const result = await signIn({ email, password });
        if (!result.ok) {
          errors = result.errors || {};
          if (result.unconfirmed) {
            sentTo = email.trim();
            errors = { ...errors, unconfirmed: true };
          }
          return;
        }
        onDone?.(result.account);
      } else if (view === 'forgot') {
        const result = await requestPasswordReset(email);
        if (!result.ok) {
          errors = result.errors || {};
          await tick();
          focusFirstError();
          return;
        }
        sentTo = email.trim();
        await go('forgot-sent');
      } else if (view === 'reset') {
        const result = await updatePassword(password);
        if (!result.ok) {
          errors = result.errors || {};
          if (errors.form) await go('expired');
          else {
            await tick();
            focusFirstError();
          }
          return;
        }
        onDone?.(currentAccount());
      }
    });
  }

  function provider(id) {
    run(id, async () => {
      const result = await signInWith(id);
      if (!result.ok) {
        errors = result.errors || {};
        return;
      }
      if (result.account) onDone?.(result.account);
    });
  }

  function resend() {
    if (resendIn > 0) return;
    run('resend', async () => {
      const result = await resendConfirmation(sentTo);
      resendNote = result.ok ? 'Sent again.' : 'That did not go through. Try again in a minute.';
      resendIn = 30;
      if (view === 'in') {
        errors = {};
        await go('sent');
        resendNote = result.ok ? 'Sent again.' : resendNote;
      }
    });
  }

  function guest() {
    continueAsGuest();
    onDone?.(null);
  }
</script>

<main class="door" aria-labelledby="auth-title">
  <div class="stage" aria-hidden="true">
    <div class="record" class:out={view === 'up'} class:turning={Boolean(busy)}>
      <div class="disc">
        <div class="disc-face">
          <span class="disc-label" style:background-image={cover ? `url("${cover}")` : 'none'}></span>
        </div>
      </div>
      <div class="sleeve">
        {#if cover}<img src={cover} alt="" decoding="async" />{/if}
      </div>
    </div>
    <div class="stage-copy">
      <p class="stage-line">Every record you love, kept under one name.</p>
      {#if album?.title}
        <p class="stage-credit">In the room now: {album.title}{album.artist ? `, ${album.artist}` : ''}</p>
      {/if}
    </div>
  </div>

  <section class="panel">
    <button type="button" class="back" onclick={onBack}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.5 3.5 5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      Back to the front door
    </button>

    {#if showsAccountForm}
      <div class="tabs" role="tablist" aria-label="Account" data-active={view}>
        <span class="tabs-thumb" aria-hidden="true"></span>
        <button type="button" role="tab" id="tab-up" aria-selected={view === 'up'} onclick={() => view !== 'up' && go('up', 'auth-name')}>Create account</button>
        <button type="button" role="tab" id="tab-in" aria-selected={view === 'in'} onclick={() => view !== 'in' && go('in', 'auth-email')}>Sign in</button>
      </div>
    {/if}

    {#key view}
      <div class="view" in:fade={{ duration: 180 }}>
        <h1 id="auth-title" tabindex="-1">{HEADINGS[view][0]}</h1>

        {#if view === 'sent'}
          <p class="lede">We sent a link to <strong>{sentTo}</strong>. Open it and you are in. It can take a minute, and it sometimes lands in spam.</p>
          <div class="stack">
            <button type="button" class="secondary" onclick={resend} disabled={resendIn > 0 || busy === 'resend'}>
              {busy === 'resend' ? 'Sending…' : resendIn > 0 ? `Send it again in ${resendIn}s` : 'Send it again'}
            </button>
            {#if resendNote}<p class="note" role="status">{resendNote}</p>{/if}
            <p class="switch">
              Wrong address? <button type="button" onclick={() => go('up', 'auth-email')}>Use a different e-mail</button>
            </p>
            <p class="switch">
              Already confirmed? <button type="button" onclick={() => go('in', 'auth-password')}>Sign in</button>
            </p>
          </div>
        {:else if view === 'forgot-sent'}
          <p class="lede">If <strong>{sentTo}</strong> has an account, a link to choose a new password is on its way. It works once, for a short while.</p>
          <div class="stack">
            <button type="button" class="secondary" onclick={() => go('in', 'auth-password')}>Back to sign in</button>
          </div>
        {:else if view === 'expired'}
          <p class="lede">{HEADINGS.expired[1]}</p>
          <div class="stack">
            <button type="button" class="submit" onclick={() => go('forgot', 'auth-email')}><span>Ask for a new link</span></button>
          </div>
        {:else}
          <p class="lede">{view === 'up' && !accountServiceReady ? 'Once your Supabase project is connected, your listening can follow your account between devices.' : HEADINGS[view][1]}</p>
          {#if showsAccountForm && !accountServiceReady}
            <p class="service-note" role="status">Account sign-in needs a connected Supabase project. You can still continue as a guest.</p>
          {/if}

          <form onsubmit={submit} novalidate>
            {#if view === 'up'}
              <div class="field">
                <label for="auth-name">Name</label>
                <input id="auth-name" oninput={() => clearError('name')} type="text" autocomplete="name" maxlength="40" bind:value={name} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'auth-name-err' : undefined} />
                {#if errors.name}<p class="err" id="auth-name-err">{errors.name}</p>{/if}
              </div>

              <div class="field">
                <label for="auth-username">Handle</label>
                <div class="affix">
                  <span class="at" aria-hidden="true">@</span>
                  <input id="auth-username" oninput={() => clearError('username')} class="has-at has-status" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" bind:value={username} aria-invalid={Boolean(errors.username) || handleState === 'taken'} aria-describedby="auth-username-note" />
                  {#if handleState === 'checking'}
                    <span class="status" aria-hidden="true"><span class="dot-spin"></span></span>
                  {:else if handleState === 'free'}
                    <span class="status good" aria-hidden="true">
                      <svg viewBox="0 0 16 16" width="16" height="16"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </span>
                  {/if}
                </div>
                <p class={errors.username || handleState === 'taken' || handleState === 'invalid' ? 'err' : 'hint'} id="auth-username-note" aria-live="polite">
                  {#if errors.username}{errors.username}
                  {:else if handleState === 'taken'}That handle is taken. Try another.
                  {:else if handleState === 'invalid'}Use 3 to 20 letters, numbers, dots or underscores.
                  {:else if handleState === 'free'}@{normalizeUsername(username)} is yours if you want it.
                  {:else}How other listeners will find you.{/if}
                </p>
              </div>
            {/if}

            {#if view !== 'reset'}
              <div class="field">
                <label for="auth-email">E-mail</label>
                <input id="auth-email" oninput={() => clearError('email')} type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" bind:value={email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'auth-email-err' : undefined} />
                {#if errors.email}<p class="err" id="auth-email-err">{errors.email}</p>{/if}
              </div>
            {/if}

            {#if view !== 'forgot'}
              <div class="field">
                <div class="label-row">
                  <label for="auth-password">{view === 'reset' ? 'New password' : 'Password'}</label>
                  {#if view === 'in'}<button type="button" class="link" onclick={() => go('forgot', 'auth-email')}>Forgot it?</button>{/if}
                </div>
                <div class="affix">
                  <input id="auth-password" oninput={() => clearError('password')} class="has-toggle" type={showPassword ? 'text' : 'password'} autocomplete={view === 'in' ? 'current-password' : 'new-password'} bind:value={password} aria-invalid={Boolean(errors.password)} aria-describedby={view === 'in' ? undefined : 'auth-password-note'} />
                  <button type="button" class="toggle" onclick={() => (showPassword = !showPassword)} aria-pressed={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                </div>
                {#if view !== 'in'}
                  <div class="meter" data-level={strength} aria-hidden="true"><span></span><span></span><span></span><span></span></div>
                  <p class={errors.password ? 'err' : 'hint'} id="auth-password-note" aria-live="polite">
                    {#if errors.password}{errors.password}
                    {:else if strength}{STRENGTH[strength]}{strength === 1 ? `. Use at least ${MIN_PASSWORD} characters.` : ''}
                    {:else}At least {MIN_PASSWORD} characters.{/if}
                  </p>
                {/if}
              </div>
            {/if}

            {#if errors.form}
              <p class="err form" role="alert">
                {errors.form}
                {#if errors.unconfirmed}<button type="button" class="link" onclick={resend}>Send the link again</button>{/if}
              </p>
            {/if}

            <button type="submit" class="submit" disabled={Boolean(busy)} aria-busy={busy === 'form'}>
              <span class:hidden={busy === 'form'}>
                {view === 'up' ? 'Create account' : view === 'in' ? 'Sign in' : view === 'forgot' ? 'Send reset link' : 'Save new password'}
              </span>
              {#if busy === 'form'}<span class="spinner" aria-label="One moment"></span>{/if}
            </button>
          </form>

          {#if showsAccountForm && googleAuthEnabled}
            <div class="or"><span>or</span></div>
            <div class="providers">
              <button type="button" class="provider google" class:light onclick={() => provider('google')} disabled={Boolean(busy)}>
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
                Continue with Google
              </button>
            </div>
          {:else if view === 'forgot'}
            <p class="switch"><button type="button" onclick={() => go('in', 'auth-email')}>Back to sign in</button></p>
          {/if}
        {/if}
      </div>
    {/key}

    {#if showsAccountForm}
      <div class="foot">
        <button type="button" class="link" onclick={guest}>Look around without an account</button>
        <p>As a guest, what you log stays in this browser only.</p>
      </div>
    {/if}
  </section>
</main>

<style>
  .door {
    position: relative;
    z-index: var(--z-content);
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    align-items: center;
    gap: clamp(28px, 6vw, 96px);
    width: min(100%, 1180px);
    min-height: 100dvh;
    margin-inline: auto;
    padding: clamp(24px, 4vw, 56px) clamp(20px, 5vw, 56px);
  }

  /* ---------- The record ---------- */
  .stage {
    display: grid;
    gap: clamp(24px, 3.4vw, 40px);
    justify-items: start;
    animation: stage-in 620ms var(--ease-out) both;
  }
  @keyframes stage-in { from { opacity: 0; transform: translateY(18px); } }

  .record {
    --size: clamp(220px, 27vw, 380px);
    position: relative;
    width: var(--size);
    aspect-ratio: 1;
    margin-right: calc(var(--size) * 0.5);
  }
  .sleeve {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: 3px;
    background: color-mix(in srgb, var(--atmo-dominant) 42%, var(--color-background));
    box-shadow: var(--shadow-lift), inset 0 0 0 1px color-mix(in srgb, #fff 9%, transparent);
  }
  .sleeve img { width: 100%; height: 100%; object-fit: cover; }
  .disc {
    position: absolute;
    inset: 2.5%;
    transform: translateX(22%);
    transition: transform var(--dur-accent) var(--ease-out);
    animation: disc-out 760ms var(--ease-out) 160ms backwards;
  }
  @keyframes disc-out { from { transform: translateX(0); } }
  .record.out .disc { transform: translateX(47%); }
  .disc-face {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background:
      radial-gradient(circle, transparent 0 17%, rgba(255, 255, 255, 0.05) 17.2% 17.8%, transparent 18%),
      conic-gradient(from 20deg, #0b0b0d, #1c1c20 12%, #0b0b0d 25%, #19191d 38%, #0b0b0d 50%, #1c1c20 62%, #0b0b0d 75%, #19191d 88%, #0b0b0d),
      #0b0b0d;
    background-blend-mode: normal, normal;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  }
  .disc-face::before {
    content: '';
    grid-area: 1 / 1;
    width: 96%;
    height: 96%;
    border-radius: 50%;
    background: repeating-radial-gradient(circle, transparent 0 2px, rgba(255, 255, 255, 0.035) 2px 3px);
  }
  .disc-label {
    grid-area: 1 / 1;
    position: relative;
    width: 34%;
    aspect-ratio: 1;
    border-radius: 50%;
    background-color: var(--atmo-dominant);
    background-position: center;
    background-size: cover;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5);
  }
  .disc-label::after {
    content: '';
    position: absolute;
    inset: 44%;
    border-radius: 50%;
    background: var(--color-background);
  }
  .record.turning .disc-face { animation: turn 2.4s linear infinite; }
  @keyframes turn { to { transform: rotate(360deg); } }

  .stage-copy { display: grid; gap: 12px; max-width: 26ch; }
  .stage-line { margin: 0; color: var(--atmo-headline); font: 400 clamp(1.7rem, 2.6vw, 2.5rem)/1.1 var(--font-display); letter-spacing: -0.01em; text-wrap: balance; }
  .stage-credit { margin: 0; color: var(--color-text-muted); font-size: 13px; line-height: 1.4; }

  /* ---------- The form ---------- */
  .panel {
    width: min(100%, 420px);
    justify-self: center;
    animation: panel-in 460ms var(--ease-out) 90ms both;
  }
  @keyframes panel-in { from { opacity: 0; } }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    margin: 0 0 22px -4px;
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: 500 13px var(--font-sans);
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out);
  }
  .back:hover { color: var(--color-text-primary); }

  .tabs {
    position: relative;
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 4px;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-background) 55%, transparent);
  }
  .tabs-thumb {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 4px;
    width: calc(50% - 4px);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-text-primary) 12%, transparent);
    box-shadow: inset 0 0 0 1px var(--color-border-subtle);
    transition: transform 260ms var(--ease-out);
  }
  .tabs[data-active='in'] .tabs-thumb { transform: translateX(100%); }
  .tabs button {
    position: relative;
    min-height: 40px;
    border: 0;
    border-radius: var(--radius-pill);
    background: none;
    color: var(--color-text-muted);
    font: 500 14px var(--font-sans);
    cursor: pointer;
    transition: color var(--dur-micro) var(--ease-out);
  }
  .tabs button:hover { color: var(--color-text-secondary); }
  .tabs button[aria-selected='true'] { color: var(--color-text-primary); }

  h1 {
    margin: 26px 0 8px;
    color: var(--color-text-primary);
    font: 400 clamp(2rem, 3.2vw, 2.6rem)/1.06 var(--font-display);
    letter-spacing: -0.012em;
    text-wrap: balance;
  }
  h1:focus { outline: none; }
  .lede { margin: 0 0 22px; color: var(--color-text-secondary); font-size: 15px; line-height: 1.55; text-wrap: pretty; }
  .lede strong { color: var(--color-text-primary); font-weight: 500; overflow-wrap: anywhere; }

  form { display: grid; gap: 16px; }
  .field { display: grid; gap: 6px; }
  label { color: var(--color-text-secondary); font: 500 13px var(--font-sans); }
  .label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }

  input {
    width: 100%;
    min-height: 48px;
    padding: 0 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-background) 62%, transparent);
    color: var(--color-text-primary);
    font: 400 16px var(--font-sans);
    transition: border-color var(--dur-micro) var(--ease-out), box-shadow var(--dur-micro) var(--ease-out), background-color var(--dur-micro) var(--ease-out);
  }
  input:hover { border-color: var(--color-border-strong); }
  input:focus-visible {
    outline: none;
    border-color: var(--atmo-highlight);
    background: color-mix(in srgb, var(--color-background) 80%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--atmo-highlight) 26%, transparent);
  }
  input[aria-invalid='true'] { border-color: #e2725b; }
  input[aria-invalid='true']:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, #e2725b 26%, transparent); }

  .affix { position: relative; }
  .at { position: absolute; top: 50%; left: 14px; transform: translateY(-50%); color: var(--color-text-muted); font: 400 16px var(--font-sans); pointer-events: none; }
  .has-at { padding-left: 32px; }
  .has-status { padding-right: 42px; }
  .has-toggle { padding-right: 70px; }
  .status { position: absolute; top: 50%; right: 14px; display: grid; place-items: center; width: 16px; height: 16px; transform: translateY(-50%); color: var(--color-text-muted); pointer-events: none; }
  .status.good { color: #7fd1a3; animation: pop 220ms var(--ease-out); }
  @keyframes pop { from { opacity: 0; transform: translateY(-50%) scale(0.6); } }
  .dot-spin, .spinner {
    width: 14px;
    height: 14px;
    border: 1.6px solid color-mix(in srgb, currentColor 28%, transparent);
    border-top-color: currentColor;
    border-radius: 50%;
    animation: turn 700ms linear infinite;
  }
  .toggle {
    position: absolute;
    top: 50%;
    right: 6px;
    min-width: 54px;
    min-height: 36px;
    padding: 0 10px;
    transform: translateY(-50%);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-secondary);
    font: 500 13px var(--font-sans);
    cursor: pointer;
  }
  .toggle:hover { color: var(--color-text-primary); }

  .meter { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-top: 2px; }
  .meter span { height: 3px; border-radius: 2px; background: var(--color-border); transition: background-color var(--dur-micro) var(--ease-out); }
  .meter[data-level='1'] span:nth-child(-n + 1) { background: #e2725b; }
  .meter[data-level='2'] span:nth-child(-n + 2) { background: #d9b45f; }
  .meter[data-level='3'] span:nth-child(-n + 3) { background: #9fcf8a; }
  .meter[data-level='4'] span { background: #7fd1a3; }

  .hint, .err, .note { margin: 0; font-size: 13px; line-height: 1.4; }
  .hint, .note { color: var(--color-text-muted); }
  .err { color: #f0907c; }
  .err.form { padding: 10px 12px; border: 1px solid color-mix(in srgb, #e2725b 40%, transparent); border-radius: var(--radius-sm); background: color-mix(in srgb, #e2725b 10%, transparent); }
  .err.form .link { margin-left: 6px; }

  .submit, .secondary, .provider {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 48px;
    border-radius: var(--radius-pill);
    font: 600 15px var(--font-sans);
    cursor: pointer;
    transition: transform 120ms var(--ease-out), filter var(--dur-micro) var(--ease-out), border-color var(--dur-micro) var(--ease-out), background-color var(--dur-micro) var(--ease-out);
  }
  .submit { margin-top: 6px; border: 1px solid var(--atmo-border); background: var(--atmo-dominant); color: var(--atmo-on-accent); }
  .submit:hover:not(:disabled) { filter: brightness(1.1); }
  .submit:active:not(:disabled), .secondary:active:not(:disabled), .provider:active:not(:disabled) { transform: scale(0.98); }
  .submit:disabled, .secondary:disabled, .provider:disabled { cursor: default; opacity: 0.62; }
  .submit[aria-busy='true'] { opacity: 1; }
  .service-note { margin: -8px 0 14px; padding: 10px 12px; border-left: 2px solid var(--atmo-highlight); color: var(--color-text-secondary); font-size: 12px; line-height: 1.5; }
  .submit .hidden { visibility: hidden; }
  .submit .spinner { position: absolute; }
  .secondary { border: 1px solid var(--color-border); background: none; color: var(--color-text-primary); font-weight: 500; }
  .secondary:hover:not(:disabled) { border-color: var(--color-border-strong); }

  .or { display: flex; align-items: center; gap: 14px; margin: 20px 0 14px; color: var(--color-text-muted); font-size: 13px; }
  .or::before, .or::after { content: ''; flex: 1; height: 1px; background: var(--color-border-subtle); }

  .providers { display: grid; gap: 10px; }
  .provider { gap: 10px; padding: 0 12px; font: 500 14px/20px var(--font-sans); }
  /* Google's dark theme, as its brand guidelines specify. */
  .provider.google { border: 1px solid #8e918f; background: #131314; color: #e3e3e3; }
  .provider.lovable { border: 1px solid var(--color-border); background: none; color: var(--color-text-primary); }
  .provider.lovable:hover:not(:disabled) { border-color: var(--color-border-strong); }
  .provider.google:hover:not(:disabled) { filter: brightness(1.25); }
  .provider.google.light { border-color: #747775; background: #ffffff; color: #1f1f1f; }
  .provider.google.light:hover:not(:disabled) { filter: brightness(0.97); }

  .stack { display: grid; gap: 14px; }
  .switch { margin: 0; color: var(--color-text-secondary); font-size: 14px; }
  .switch button, .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--atmo-highlight);
    font: 500 13.5px var(--font-sans);
    text-decoration: underline;
    text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .switch button:hover, .link:hover { text-decoration-color: currentColor; }
  form + .switch { margin-top: 18px; }

  .foot { margin-top: 26px; padding-top: 18px; border-top: 1px solid var(--color-border-subtle); }
  .foot p { margin: 6px 0 0; color: var(--color-text-muted); font-size: 13px; line-height: 1.5; }

  @media (max-width: 860px) {
    .door { grid-template-columns: 1fr; align-items: start; align-content: start; gap: 22px; padding-top: 20px; }
    .stage { grid-template-columns: auto 1fr; align-items: center; gap: 18px; width: min(100%, 420px); justify-self: center; }
    .record { --size: 84px; margin-right: 40px; }
    .stage-copy { max-width: none; }
    .stage-line { font-size: 1.15rem; }
    .stage-credit { display: none; }
    .back { margin-bottom: 14px; }
    h1 { margin-top: 22px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .stage, .panel, .disc, .status.good { animation: none; }
    .disc, .tabs-thumb { transition: none; }
    .record.turning .disc-face { animation: none; }
  }
</style>
