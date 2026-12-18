/**
 * Pure account rules: what a valid name, handle, e-mail and password look like.
 * No network and no storage, so they can be tested on their own.
 */
export const MIN_PASSWORD = 8;
export const RESERVED = new Set([
  'you', 'me', 'admin', 'house', 'houseofsounds', 'guest', 'mara.vinyl', 'sundayloud', 'support', 'root', 'system'
]);

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase().replace(/^@+/, '');
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(value));
}

/** '' when the handle is usable, otherwise the reason it is not. */
export function usernameProblem(value, reserved = []) {
  const handle = normalizeUsername(value);
  if (!/^[a-z0-9][a-z0-9._]{2,19}$/.test(handle)) return 'Use 3 to 20 letters, numbers, dots or underscores.';
  if (RESERVED.has(handle) || reserved.includes(handle)) return 'That handle is taken. Try another.';
  return '';
}

/** Field errors for a new account. An empty object means the details are fine. */
export function validateSignUp({ name, username, email, password } = {}, reserved = []) {
  const errors = {};
  if (!String(name || '').trim()) errors.name = 'Tell us what to call you.';
  else if (String(name).trim().length > 40) errors.name = 'Keep your name under 40 characters.';
  const handleError = usernameProblem(username, reserved);
  if (handleError) errors.username = handleError;
  if (!isValidEmail(email)) errors.email = 'Enter a valid e-mail address.';
  if (String(password || '').length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  return errors;
}

/** 0 (nothing typed) to 4 (strong). Length matters most; variety adds to it. */
export function passwordStrength(password) {
  const text = String(password || '');
  if (!text) return 0;
  if (text.length < MIN_PASSWORD) return 1;
  let kinds = 0;
  if (/[a-z]/.test(text)) kinds += 1;
  if (/[A-Z]/.test(text)) kinds += 1;
  if (/\d/.test(text)) kinds += 1;
  if (/[^A-Za-z0-9]/.test(text)) kinds += 1;
  if (text.length >= 14 && kinds >= 2) return 4;
  if (text.length >= 11 && kinds >= 2) return 3;
  if (kinds >= 3) return 3;
  return 2;
}
