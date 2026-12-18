/**
 * Starts House of Sounds in the browser: settle who is signed in, bring their
 * data down, then mount the interface. The style sheets are linked from
 * src/routes/__root.tsx so they arrive with the first response. Called by src/components/HouseMount.tsx.
 */
import { mount, unmount } from 'svelte';
import App from './App.svelte';
import { clearPendingSignIn, currentAccount, hasPendingSignIn, onSignedOut, refreshAccount } from './lib/auth.js';
import { startCloudSync } from './lib/cloudSync.js';

const AUTH_PARAMS = /(access_token|refresh_token|error_description|error_code|type=(signup|recovery|magiclink))/;

export async function boot(target, { reset = false } = {}) {
  const cameFromLink = AUTH_PARAMS.test(window.location.hash) || new URLSearchParams(window.location.search).has('code');
  const cameFromProvider = hasPendingSignIn();
  const linkFailed = /error_description|error_code/.test(window.location.hash);

  // Waits for the account service to read any sign-in link in the address.
  const account = await refreshAccount();
  clearPendingSignIn();
  await startCloudSync(account);

  if (cameFromLink || (cameFromProvider && account)) {
    // The link has done its job: clear it so it is not mistaken for a page.
    const next = reset ? window.location.pathname : account ? `${window.location.pathname}#/discover` : window.location.pathname;
    history.replaceState(null, '', next);
  }

  const app = mount(App, { target, props: { reset, resetReady: reset && Boolean(account) && !linkFailed } });

  const stop = onSignedOut(() => {
    // Signed out in another tab, or the session ended: start clean.
    if (!currentAccount()) return;
    localStorage.removeItem('hos-session');
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    window.location.reload();
  });

  return () => {
    stop();
    unmount(app);
  };
}
