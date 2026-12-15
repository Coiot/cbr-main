export const INVALID_EMAIL_MESSAGE = 'Enter a valid email address, like reader@example.com.';
const RESEND_INTERVAL_MS = 60_000;
export const SIGN_IN_SCENE_QUERY = 'signin_scene';

const sceneNumber = value => /^[1-9]\d*$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value))
  ? Number(value) : null;

// Supabase uses the URL fragment for authentication. Keep the reading destination
// in a query parameter so it also survives email links opened in another tab.
export function signInReturnScene(location) {
  const hashScene = /^#scene-([1-9]\d*)$/.exec(location.hash || '');
  return sceneNumber(hashScene?.[1]) ?? sceneNumber(new URLSearchParams(location.search || '').get(SIGN_IN_SCENE_QUERY));
}

export function signInRedirect(location, scene) {
  const url = new URL(location.pathname + (location.search || ''), location.origin);
  const target = sceneNumber(scene) ?? signInReturnScene(location);
  url.searchParams.delete(SIGN_IN_SCENE_QUERY);
  if (target) url.searchParams.set(SIGN_IN_SCENE_QUERY, String(target));
  return url.href;
}

export async function sendSignInLink(client, email, { location, history, scene } = {}) {
  email = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, invalidEmail: true, message: email
      ? INVALID_EMAIL_MESSAGE
      : 'Enter your email address to receive a sign-in link.' };
  }
  if (!client) return { ok: false, message: 'Sign-in is unavailable. Please try again.' };
  try {
    const redirect = signInRedirect(location, scene);
    const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
    if (error) return { ok: false, message: error.message || 'Unable to send the sign-in link. Please try again.' };
    if (new URL(redirect).searchParams.has(SIGN_IN_SCENE_QUERY) && signInRedirect(location, scene) === redirect) {
      // Also guard against cloud bookmark loading moving the original tab when
      // authentication arrives there through Supabase's cross-tab notification.
      try { history?.replaceState(history.state, '', redirect + (location.hash || '')); } catch { /* The email link still carries the destination. */ }
    }
    return { ok: true, message: 'Check your email for the sign-in link. You can keep reading while you wait.' };
  } catch {
    return { ok: false, message: 'Unable to send the sign-in link. Check your connection and try again.' };
  }
}

// All forms in this tab share a short cooldown. Never store addresses on disk.
export function createSignInRequests() {
  const pending = new Set();
  const deadlines = new Map();
  const keyFor = email => email.trim().toLowerCase();
  function secondsLeft(email) {
    const until = deadlines.get(keyFor(email)) || 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }
  async function send(client, email, options) {
    const key = keyFor(email);
    if (pending.has(key)) return { ok: false, message: 'A link is already being sent to this address.' };
    if (secondsLeft(email)) return { ok: false, message: 'Check your inbox for the link we just sent.' };
    pending.add(key);
    try {
      const result = await sendSignInLink(client, email, options);
      if (result.ok) {
        const deadline = Date.now() + RESEND_INTERVAL_MS;
        deadlines.set(key, deadline);
        setTimeout(() => {
          if (deadlines.get(key) === deadline) deadlines.delete(key);
        }, RESEND_INTERVAL_MS);
      }
      return result;
    } finally {
      pending.delete(key);
    }
  }
  return { send, secondsLeft };
}
