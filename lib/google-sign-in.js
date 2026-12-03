/**
 * "Sign in with Google" for staff (OpenID Connect, authorization code flow
 * with PKCE).
 *
 * Google only proves who someone is. It never creates an account: the Google
 * email must be verified and must match an active staff account that an
 * administrator already added. Staff without a Google account keep signing in
 * with their password.
 *
 * Turned on by GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. The redirect URI
 * registered in Google Cloud is <site>/staff/sign-in/google/callback; set
 * GOOGLE_REDIRECT_URI to pin it (recommended in production), otherwise it is
 * built from the request's host.
 */

const crypto = require('node:crypto');

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const CALLBACK_PATH = '/staff/sign-in/google/callback';

// Holds state, nonce, PKCE verifier and where to go next while the browser is
// at Google. Only sent to the callback, and gone after ten minutes.
const COOKIE = 'srca_google';
const COOKIE_PATH = '/staff/sign-in/google';
const COOKIE_MAX_AGE = 10 * 60;

const config = () => ({
  clientId: process.env.GOOGLE_CLIENT_ID || '',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
});

const isConfigured = () => {
  const { clientId, clientSecret } = config();
  return Boolean(clientId && clientSecret);
};

const isHttps = (req) => req.secure || req.get('x-forwarded-proto') === 'https';

function redirectUri(req) {
  const fixed = config().redirectUri;
  if (fixed) return fixed;
  return `${isHttps(req) ? 'https' : 'http'}://${req.get('host')}${CALLBACK_PATH}`;
}

const random = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('base64url');

function setCookie(req, res, value, maxAge) {
  res.append('Set-Cookie', `${COOKIE}=${value}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`);
}

/** Sends the browser to Google, remembering what the callback must check. */
function start(req, res, next) {
  const pending = { state: random(), nonce: random(), verifier: random(), next: String(next || '').slice(0, 500) };
  setCookie(req, res, Buffer.from(JSON.stringify(pending)).toString('base64url'), COOKIE_MAX_AGE);
  const params = new URLSearchParams({
    client_id: config().clientId,
    redirect_uri: redirectUri(req),
    response_type: 'code',
    scope: 'openid email',
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: sha256(pending.verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  res.redirect(302, `${AUTHORIZE_URL}?${params}`);
}

function readPending(req, readCookie) {
  const raw = readCookie(req, COOKIE);
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return ['state', 'nonce', 'verifier'].every((key) => typeof value[key] === 'string' && value[key]) ? value : null;
  } catch {
    return null;
  }
}

/** Swaps the one-time code for Google's ID token. Replaced in tests. */
async function exchangeCode({ code, verifier, redirectUri: uri }) {
  const { clientId, clientSecret } = config();
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: uri,
      client_id: clientId,
      client_secret: clientSecret,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status})`);
  return response.json();
}

// The ID token came straight from Google's token endpoint over HTTPS, so its
// signature need not be checked again (OpenID Connect Core 3.1.3.7); its
// claims still are.
function claimsFrom(idToken, nonce) {
  const parts = typeof idToken === 'string' ? idToken.split('.') : [];
  if (parts.length !== 3) return null;
  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const audiences = [].concat(claims.aud);
  const ok =
    ISSUERS.has(claims.iss) &&
    audiences.includes(config().clientId) &&
    Number(claims.exp) * 1000 > Date.now() &&
    claims.nonce === nonce &&
    claims.email_verified === true &&
    typeof claims.email === 'string';
  return ok ? claims : null;
}

const google = { exchangeCode };

/**
 * Finishes the round trip. Returns { email, next } for a verified Google
 * account, { cancelled: true } if the person backed out at Google, or null if
 * anything doesn't check out.
 */
async function finish(req, res, readCookie) {
  const pending = readPending(req, readCookie);
  setCookie(req, res, '', 0);
  if (!pending) return null;
  const { state, code, error } = req.query;
  if (state !== pending.state) return null;
  if (error) return { cancelled: true, next: pending.next };
  if (typeof code !== 'string' || !code) return null;
  try {
    const tokens = await google.exchangeCode({ code, verifier: pending.verifier, redirectUri: redirectUri(req) });
    const claims = claimsFrom(tokens && tokens.id_token, pending.nonce);
    return claims ? { email: claims.email, next: pending.next } : null;
  } catch (err) {
    console.error(err.message);
    return null;
  }
}

module.exports = { isConfigured, start, finish, google, CALLBACK_PATH };
