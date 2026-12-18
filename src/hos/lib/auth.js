/**
 * Accounts, backed by Supabase Auth.
 *
 * Sign-up, sign-in, password reset and sessions are handled by the hosted
 * auth service. The signed-in listener is mirrored into `hos-session` so the
 * rest of the interface can ask "who is signed in?" synchronously and
 * `storage.js` can keep each account's listening data apart on this device.
 *
 * This file is the only place the interface talks to the account service.
 */
import { supabase } from '@/integrations/supabase/client';
import { SESSION_KEY, USER_KEYS, accountKey } from './storage.js';
import { isValidEmail, normalizeEmail, normalizeUsername, validateSignUp, MIN_PASSWORD } from './authRules.js';

export * from './authRules.js';

export const GUEST_KEY = 'hos-guest';
const ADOPTED_KEY = 'hos-guest-adopted';
const PENDING_KEY = 'hos-auth-pending';

/** The browser-facing auth values are public, but they must point at a real project. */
export function accountBackendConfigured() {
  return Boolean(import.meta.env?.VITE_SUPABASE_URL && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be blocked; the session still lives in memory
  }
}

function remove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage restrictions
  }
}

const origin = () => (typeof window === 'undefined' ? '' : window.location.origin);

/** The signed-in account as last confirmed by the account service, or null. */
export function currentAccount() {
  const session = read(SESSION_KEY, null);
  if (!session?.username || !session?.id) return null;
  const { id, username, name, email } = session;
  return { id, username, name, email };
}

export function isGuest() {
  return read(GUEST_KEY, false) === true;
}

export function continueAsGuest() {
  write(GUEST_KEY, true);
}

/** The first account on a device keeps what a guest had already logged here. */
function adoptGuestData(username) {
  if (read(ADOPTED_KEY, false)) return;
  try {
    const hasOwn = USER_KEYS.some((key) => localStorage.getItem(accountKey(key, username)) !== null);
    if (!hasOwn) {
      for (const key of USER_KEYS) {
        const existing = localStorage.getItem(key);
        if (existing !== null) localStorage.setItem(accountKey(key, username), existing);
      }
    }
    write(ADOPTED_KEY, true);
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Ask the account service who is signed in and mirror the answer locally.
 * Returns the account, or null when nobody is signed in.
 */
export async function refreshAccount() {
  let session = null;
  try {
    session = (await supabase.auth.getSession()).data.session;
  } catch {
    return currentAccount();
  }
  if (!session?.user) {
    remove(SESSION_KEY);
    return null;
  }
  const user = session.user;
  const { data: profile } = await supabase
    .from('profiles')
    .select('username, display_name')
    .eq('id', user.id)
    .maybeSingle();
  const cached = currentAccount();
  if (!profile) {
    // Offline or a brief hiccup: keep what we knew if it is the same person.
    return cached?.id === user.id ? cached : null;
  }
  const account = {
    id: user.id,
    username: profile.username,
    name: profile.display_name || profile.username,
    email: user.email || ''
  };
  adoptGuestData(account.username);
  write(SESSION_KEY, { ...account, at: new Date().toISOString() });
  remove(GUEST_KEY);
  const savedProfile = read(accountKey('hos-profile', account.username), null) || {};
  if (!savedProfile.name || savedProfile.handle !== account.username) {
    write(accountKey('hos-profile', account.username), {
      ...savedProfile,
      name: savedProfile.name || account.name,
      handle: account.username
    });
  }
  return account;
}

/** Whether a handle is free. Returns null when the check could not be made. */
export async function checkUsername(username) {
  const handle = normalizeUsername(username);
  const { data, error } = await supabase.rpc('username_available', { candidate: handle });
  if (error) return null;
  return data === true;
}

/**
 * Create an account. With e-mail confirmation on, the listener is not signed
 * in yet: `{ ok: true, needsConfirm: true }` asks the screen to say so.
 */
export async function signUp(details, { reserved = [] } = {}) {
  const errors = validateSignUp(details, reserved);
  if (Object.keys(errors).length) return { ok: false, errors };

  const username = normalizeUsername(details.username);
  const email = normalizeEmail(details.email);
  const free = await checkUsername(username);
  if (free === false) return { ok: false, errors: { username: 'That handle is taken. Try another.' } };

  const { data, error } = await supabase.auth.signUp({
    email,
    password: details.password,
    options: {
      emailRedirectTo: origin(),
      data: { username, name: String(details.name).trim() }
    }
  });
  if (error) {
    const message = String(error.message || '').toLowerCase();
    if (message.includes('email_address_not_authorized') || message.includes('email address not authorized') || message.includes('error sending confirmation email')) {
      return { ok: false, errors: { form: 'Email delivery is not set up for this address yet. Please try again later.' } };
    }
    if (message.includes('already registered') || message.includes('already been registered')) {
      return { ok: false, errors: { email: 'That e-mail already has an account. Sign in instead.' } };
    }
    if (message.includes('password')) return { ok: false, errors: { password: error.message } };
    if (message.includes('rate') || error.status === 429) {
      return { ok: false, errors: { form: 'Too many attempts. Wait a minute and try again.' } };
    }
    return { ok: false, errors: { form: 'The account could not be created. Try again.' } };
  }
  // The service answers an already-used e-mail with a user that has no identities.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { ok: false, errors: { email: 'That e-mail already has an account. Sign in instead.' } };
  }
  if (!data.session) return { ok: true, needsConfirm: true, email };
  return { ok: true, account: await refreshAccount() };
}

/** Sign in with e-mail and password. The same message covers both wrong parts. */
export async function signIn({ email, password } = {}) {
  if (!isValidEmail(email) || !password) return { ok: false, errors: { form: 'Enter your e-mail and your password.' } };
  const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
  if (error) {
    const message = String(error.message || '').toLowerCase();
    if (message.includes('not confirmed')) {
      return { ok: false, unconfirmed: true, errors: { form: 'Confirm your e-mail first. The link is in your inbox.' } };
    }
    if (message.includes('rate') || error.status === 429) {
      return { ok: false, errors: { form: 'Too many attempts. Wait a minute and try again.' } };
    }
    if (message.includes('invalid')) return { ok: false, errors: { form: 'That e-mail or password is not right.' } };
    return { ok: false, errors: { form: 'Sign-in did not go through. Check your connection and try again.' } };
  }
  const account = await refreshAccount();
  if (!account) return { ok: false, errors: { form: 'Signed in, but your profile did not load. Try again.' } };
  return { ok: true, account };
}

/** Google OAuth is opt-in and must also be configured in the Supabase dashboard. */
export async function signInWith(provider) {
  if (provider !== 'google') return { ok: false, errors: { form: 'That sign-in method is not available.' } };
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: origin() }
  });
  if (error) {
    clearPendingSignIn();
    return { ok: false, errors: { form: 'That sign-in was cancelled or did not finish. Try again.' } };
  }
  return { ok: true, redirected: true };
}

export function hasPendingSignIn() {
  try {
    return sessionStorage.getItem(PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearPendingSignIn() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export async function resendConfirmation(email) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: normalizeEmail(email),
    options: { emailRedirectTo: origin() }
  });
  return { ok: !error };
}

/** Always reports success for a well-formed address, so it never reveals who has an account. */
export async function requestPasswordReset(email) {
  if (!isValidEmail(email)) return { ok: false, errors: { email: 'Enter a valid e-mail address.' } };
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: `${origin()}/reset-password`
  });
  if (error && (error.status === 429 || String(error.message).toLowerCase().includes('rate'))) {
    return { ok: false, errors: { form: 'Too many requests. Wait a minute and try again.' } };
  }
  return { ok: true };
}

/** Set a new password from a recovery link. */
export async function updatePassword(password) {
  if (String(password || '').length < MIN_PASSWORD) {
    return { ok: false, errors: { password: `Use at least ${MIN_PASSWORD} characters.` } };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const message = String(error.message || '');
    if (/different|same/i.test(message)) return { ok: false, errors: { password: 'Choose a password you have not used here before.' } };
    if (/password/i.test(message)) return { ok: false, errors: { password: message } };
    return { ok: false, errors: { form: 'This link has expired. Ask for a new one.' } };
  }
  await refreshAccount();
  return { ok: true };
}

export async function signOut() {
  remove(SESSION_KEY);
  remove(GUEST_KEY);
  try {
    await supabase.auth.signOut();
  } catch {
    // the local session is already gone
  }
}

/** Calls back when the session ends elsewhere (another tab, an expired token). */
export function onSignedOut(callback) {
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') callback();
  });
  return () => data.subscription.unsubscribe();
}

/** True once any account has been used in this browser: the door then opens on "Sign in". */
export function hasSignedInBefore() {
  return read(ADOPTED_KEY, false) === true;
}
