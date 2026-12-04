// Staff workspace: sign-in and sessions, role gating, field worker sync API,
// report checking, forms and contacts, stories and consent, staff accounts,
// exports and page weight.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { resetDatabase, closeDatabase, sessionCookie, query, PASSWORD } = require('./helpers/db');
const app = require('../app');
const demo = require('../data/office-demo');
const workRecords = require('../data/work-records');
const supporters = require('../data/supporters');
const stories = require('../data/stories');
const staff = require('../data/staff');
const { can, PERMISSIONS } = require('../lib/permissions');
const { toCsv } = require('../lib/csv');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await closeDatabase();
});
beforeEach(async () => {
  await resetDatabase({ office: true });
  demo.resetDemo();
});

const cookieFrom = (res) => (res.headers.getSetCookie?.() || [res.headers.get('set-cookie')]).map((c) => c.split(';')[0]).join('; ');
const signInAs = (role) => sessionCookie(role);

const get = (path, cookie) => fetch(baseUrl + path, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const post = (path, fields, cookie) => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) for (const item of [].concat(value)) body.append(key, item);
  return fetch(baseUrl + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) }, body });
};
const postJson = (path, json, cookie) =>
  fetch(baseUrl + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(json) });
const signIn = (email, password = PASSWORD) => post('/staff/sign-in', { email, password });
// A photo as the phone sends it: the JPEG bytes, with who/what it shows in a header.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const putPhoto = (recordId, photoId, cookie, { body = JPEG, info = { kind: 'receipt' }, type = 'image/jpeg' } = {}) =>
  fetch(`${baseUrl}/work/api/records/${recordId}/photos/${photoId}`, {
    method: 'PUT',
    headers: { 'Content-Type': type, 'X-Photo-Info': encodeURIComponent(JSON.stringify(info)), ...(cookie ? { cookie } : {}) },
    body,
  });
const storyId = async (slug) => (await query('SELECT story_id::int AS id FROM story WHERE slug = ?', [slug]))[0].id;

test('University projects tab and office page are restricted to admins', async () => {
  for (const role of ['admin', 'editor', 'viewer', 'field_worker']) {
    const cookie = await signInAs(role);
    const response = await get('/office/university', cookie);
    assert.equal(response.status, role === 'admin' ? 200 : 403, role);
    if (role !== 'admin') {
      assert.equal((await post('/office/university', {}, cookie)).status, 403);
      assert.equal((await get('/office/university/reviews/1', cookie)).status, 403);
      assert.equal((await post('/office/university/reviews/1', {}, cookie)).status, 403);
    }
    if (role !== 'field_worker') {
      const home = await (await get('/office', cookie)).text();
      assert.equal(home.includes('href="/office/university"'), role === 'admin', `${role} navigation`);
    }
  }
});

test('University reviews save, reopen and update with audit history and conflict protection', async () => {
  const admin = await signInAs('admin');
  const html = await (await get('/office/university', admin)).text();
  const formToken = html.match(/name="formToken" value="([a-f0-9]+)"/)[1];
  const fields = { formToken, team: 'Island <Team>', school: 'Example University', notes: 'Good fit <script>',
    person: '1', problem: '2', solution: '3', fit: '4', sustain: '3', srcRole: '4' };
  assert.equal((await post('/office/university', { ...fields, formToken: '' }, admin)).status, 403);
  assert.equal((await post('/office/university', { ...fields, fit: '5' }, admin)).status, 422);
  assert.equal((await post('/office/university', { ...fields, team: '' }, admin)).status, 422);
  assert.equal((await query('SELECT * FROM university_review')).length, 0);
  const created = await post('/office/university', fields, admin);
  assert.equal(created.status, 303);
  const location = created.headers.get('location');
  const page = await (await get(location, admin)).text();
  assert.match(page, /Review saved/);
  assert.match(page, /Island &lt;Team&gt;/);
  assert.match(page, /Good fit &lt;script&gt;/);
  assert.match(page, /data-rubric-total>17</);
  const [{ review_id: id, version }] = await query('SELECT review_id,version FROM university_review');
  assert.equal(version, 1);
  assert.equal((await post(`/office/university/reviews/${id}`, { ...fields, version: '1', person: '4', notes: 'Revised' }, admin)).status, 303);
  assert.equal((await post(`/office/university/reviews/${id}`, { ...fields, version: '1', notes: 'Stale change' }, admin)).status, 409);
  assert.equal((await post(`/office/university/reviews/${id}`, { ...fields, version: '999999999999999999999' }, admin)).status, 422);
  const [stored] = await query('SELECT * FROM university_review WHERE review_id = ?', [id]);
  assert.equal(stored.notes, 'Revised');
  assert.equal(stored.version, 2);
  assert.equal(stored.updated_by, 1);
  const events = await query("SELECT action,staff_id,details FROM audit_event WHERE record_type='university_review' ORDER BY audit_event_id");
  assert.deepEqual(events.map(e => e.action), ['created', 'updated']);
  assert.ok(events.every(e => e.staff_id === 1));
  assert.equal(events[1].details.total, 20);
  assert.ok(!JSON.stringify(events).includes('Good fit'), 'audit excludes private notes');
  assert.match(await (await get('/office/university', admin)).text(), new RegExp(`/office/university/reviews/${id}`));
  assert.equal((await get('/office/university/reviews/999999', admin)).status, 404);
});

// ---------------------------------------------------------------- Sign-in

test('staff sign in with their password; wrong passwords and inactive accounts are refused', async () => {
  let res = await signIn('nobody@example.org', 'x');
  assert.equal(res.status, 422);
  assert.match(await res.text(), /match an active staff account/);

  res = await signIn('joseph.r@example.org', 'not the right password');
  assert.equal(res.status, 422);
  assert.match(await res.text(), /match an active staff account/, 'same message as an unknown email');

  res = await signIn('joseph.r@example.org', '');
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Enter your password/);

  for (const email of ['joseph.r@example.org', 'MARY.A@example.org']) {
    res = await signIn(email);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/work?done=signed-in');
    assert.equal((await get('/work', cookieFrom(res))).status, 200);
  }
  res = await signIn('daniel.m@example.org');
  assert.equal(res.headers.get('location'), '/office?done=signed-in');
  assert.equal((await signIn('samuel.k@example.org')).status, 422, 'deactivated account');
  assert.ok((await staff.getStaff(2)).lastSignIn, 'last sign-in recorded');

  for (const path of ['/staff/sign-in/code', '/staff/sign-in/setup', '/staff/sign-in/finish']) {
    assert.equal((await get(path)).headers.get('location'), '/staff/sign-in');
    assert.equal((await post(path, { code: '123456' })).headers.get('location'), '/staff/sign-in');
  }
});

test('sessions: an HttpOnly cookie whose token the database stores only as a hash', async () => {
  const res = await signIn('grace.t@example.org');
  const header = res.headers.getSetCookie().find((cookie) => cookie.startsWith('srca_session='));
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Lax/);
  const cookie = cookieFrom(res);
  const token = cookie.split('=')[1];
  const rows = await query("SELECT encode(token_hash, 'hex') AS hash FROM staff_session WHERE staff_id = 1");
  assert.equal(rows.length, 1);
  assert.ok(!rows[0].hash.includes(Buffer.from(token).toString('hex')), 'the raw token is not stored');
  assert.equal((await get('/office', cookie)).status, 200);

  // A made-up or old demo cookie is not a session.
  assert.equal((await get('/office', 'srca_session=made-up')).status, 303);
  assert.equal((await get('/office', 'srca_demo_staff=1')).status, 303);

  await post('/staff/sign-out', {}, cookie);
  assert.equal((await query('SELECT count(*)::int AS n FROM staff_session WHERE staff_id = 1'))[0].n, 0);
  assert.equal((await get('/office', cookie)).status, 303, 'signed out everywhere this cookie was used');
});

test('expired and idle sessions end', async () => {
  const cookie = await signInAs('editor');
  await query("UPDATE staff_session SET last_seen_at = now() - interval '3 hours'");
  assert.equal((await get('/office', cookie)).status, 303, 'idle for over 2 hours');
  const fresh = cookieFrom(await signIn('daniel.m@example.org'));
  await query("UPDATE staff_session SET created_at = now() - interval '13 hours', expires_at = now() - interval '1 hour'");
  assert.equal((await get('/office', fresh)).status, 303, 'past 12 hours');
});

test('five wrong passwords lock that email for a while', async () => {
  // The lock is kept in server memory for the rest of this test run, so use an
  // account no later test signs in to with a password.
  for (let attempt = 0; attempt < 5; attempt += 1) await signIn('mary.a@example.org', 'wrong password!');
  const locked = await signIn('mary.a@example.org');
  assert.equal(locked.status, 422);
  assert.match(await locked.text(), /Too many attempts/);
  assert.equal((await signIn('daniel.m@example.org')).status, 303, 'other accounts are unaffected');
});

test('office admins can return from every field-work screen without changing accounts', async () => {
  const admin = await signInAs('admin');
  const office = await get('/office', admin);
  assert.match(await office.text(), /href="\/work"/);

  const worker = await signInAs('field_worker');
  for (const path of ['/work', '/work/new', '/work/records', '/work/records/example-record', '/work/help']) {
    const page = await get(path, admin);
    assert.equal(page.status, 200, path);
    assert.match(await page.text(), /href="\/office"[^>]*>[^<]*<svg[\s\S]*?Back to office/, path);
    assert.doesNotMatch(await (await get(path, worker)).text(), /Back to office/, path);
  }
  assert.equal((await get('/office', admin)).status, 200, 'the same admin session still opens the office');
});

test('the sign-in page has no demo accounts or role switcher', async () => {
  const page = await (await get('/staff/sign-in')).text();
  assert.ok(!page.includes('class="proto-bar"'), 'sign-in has no prototype banner');
  assert.doesNotMatch(page, /Prototype sign-in|any nonempty password|grace\.t@example\.org/);
  assert.match(page, /noindex/);
  assert.equal((await post('/staff/demo/role', { role: 'admin' })).status, 404, 'the role switcher is gone');
  const work = await (await get('/work', await signInAs('field_worker'))).text();
  assert.doesNotMatch(work, /\/staff\/demo\/(role|reset)/);
});

// -------------------------------------------------- Sign in with Google

const googleSignIn = require('../lib/google-sign-in');

/**
 * Turns Google sign-in on with a fake Google: the token exchange returns an
 * ID token whose claims are the given ones, plus the nonce and audience the
 * app expects unless the claims override them.
 */
function fakeGoogle(t, claims = {}) {
  const env = { GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret', GOOGLE_REDIRECT_URI: '' };
  const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const realExchange = googleSignIn.google.exchangeCode;
  const calls = [];
  let nonce = null;
  googleSignIn.google.exchangeCode = async (request) => {
    calls.push(request);
    const payload = { iss: 'https://accounts.google.com', aud: env.GOOGLE_CLIENT_ID, exp: Math.floor(Date.now() / 1000) + 300, nonce, email_verified: true, ...claims };
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return { id_token: `${encode({ alg: 'RS256' })}.${encode(payload)}.signature` };
  };
  t.after(() => {
    googleSignIn.google.exchangeCode = realExchange;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return {
    calls,
    /** Goes to Google and back; returns the callback's response. */
    async roundTrip({ next = '', query = (state) => ({ state, code: 'one-time-code' }) } = {}) {
      const res = await get(`/staff/sign-in/google${next ? `?next=${encodeURIComponent(next)}` : ''}`);
      assert.equal(res.status, 302);
      const to = new URL(res.headers.get('location'));
      nonce = to.searchParams.get('nonce');
      return get(`/staff/sign-in/google/callback?${new URLSearchParams(query(to.searchParams.get('state')))}`, cookieFrom(res));
    },
  };
}

test('without Google settings, there is no Google button and its pages go back to sign-in', async () => {
  assert.doesNotMatch(await (await get('/staff/sign-in')).text(), /Sign in with Google/);
  for (const path of ['/staff/sign-in/google', '/staff/sign-in/google/callback?state=x&code=y']) {
    const res = await get(path);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/staff/sign-in');
  }
});

test('Google sends the browser away with state, nonce and PKCE, kept in a short-lived cookie', async (t) => {
  fakeGoogle(t);
  assert.match(await (await get('/staff/sign-in')).text(), /Sign in with Google/);
  const res = await get('/staff/sign-in/google');
  const to = new URL(res.headers.get('location'));
  assert.equal(to.origin + to.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(to.searchParams.get('client_id'), 'test-client.apps.googleusercontent.com');
  assert.equal(to.searchParams.get('redirect_uri'), `${baseUrl}/staff/sign-in/google/callback`);
  assert.equal(to.searchParams.get('scope'), 'openid email');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');
  for (const key of ['state', 'nonce', 'code_challenge']) assert.ok(to.searchParams.get(key).length >= 40, key);
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /^srca_google=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Path=\/staff\/sign-in\/google/);
  assert.match(cookie, /Max-Age=600/);
});

test('a verified Google email that matches an active staff account signs in', async (t) => {
  const google = fakeGoogle(t, { email: 'Daniel.M@example.org' });
  const res = await google.roundTrip({ next: '/office/inquiries' });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/office/inquiries?done=signed-in');
  assert.match(res.headers.getSetCookie().join('\n'), /srca_google=;/, 'the Google cookie is cleared');
  assert.equal((await get('/office', cookieFrom(res))).status, 200);
  assert.equal(google.calls.length, 1);
  assert.equal(google.calls[0].code, 'one-time-code');
  assert.equal(google.calls[0].redirectUri, `${baseUrl}/staff/sign-in/google/callback`);
});

test('Google sign-in never creates an account and refuses anything that does not check out', async (t) => {
  const refused = async (claims, options, pattern) => {
    const google = fakeGoogle(t, claims);
    const res = await google.roundTrip(options);
    assert.equal(res.status, 422, JSON.stringify(claims));
    const html = await res.text();
    assert.match(html, pattern);
    assert.ok(!res.headers.getSetCookie().some((c) => c.startsWith('srca_session=')), 'no session');
    return google;
  };
  await refused({ email: 'stranger@gmail.com' }, {}, /stranger@gmail\.com isn’t linked to an active staff account/);
  await refused({ email: 'samuel.k@example.org' }, {}, /isn’t linked to an active staff account/);
  const didntWork = /Google sign-in didn’t work/;
  await refused({ email: 'daniel.m@example.org', email_verified: false }, {}, didntWork);
  await refused({ email: 'daniel.m@example.org', aud: 'someone-elses-app' }, {}, didntWork);
  await refused({ email: 'daniel.m@example.org', iss: 'https://evil.example' }, {}, didntWork);
  await refused({ email: 'daniel.m@example.org', nonce: 'replayed' }, {}, didntWork);
  await refused({ email: 'daniel.m@example.org', exp: 1 }, {}, didntWork);
  const wrongState = await refused({ email: 'daniel.m@example.org' }, { query: () => ({ state: 'forged', code: 'c' }) }, didntWork);
  assert.equal(wrongState.calls.length, 0, 'a forged state never reaches Google');
  await refused({}, { query: (state) => ({ state, error: 'access_denied' }) }, /Google sign-in was cancelled/);

  const res = await get('/staff/sign-in/google/callback?state=x&code=y');
  assert.equal(res.status, 422, 'no cookie from the start of sign-in');
});

// ------------------------------------------------------ Two-step sign-in

const totp = require('../lib/totp');

/** The secret behind the setup key a page shows ("ABCD EFGH ..."). */
function secretFromPage(html) {
  const key = html.match(/<p class="mfa-key"><code>([A-Z2-7 ]+)<\/code>/)[1].replace(/ /g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of key) {
    value = (value << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

const turnOnMfa = (staffId) => query('UPDATE staff_user SET mfa_enabled = true WHERE staff_id = ?', [staffId]);
const codeFor = (secret, stepsAhead = 0) => totp.currentCode(secret, Date.now() + stepsAhead * 30_000);

/** Signs in with the password and sets up the app; returns { secret, cookie } once signed in. */
async function setUpMfa(email) {
  const first = await signIn(email);
  const pending = cookieFrom(first);
  const secret = secretFromPage(await (await get('/staff/sign-in/code', pending)).text());
  const res = await post('/staff/sign-in/code', { code: codeFor(secret) }, pending);
  assert.equal(res.status, 303);
  return { secret, cookie: cookieFrom(res) };
}

test('authenticator codes follow RFC 6238, and each code works once', () => {
  const secret = Buffer.from('12345678901234567890');
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [2000000000, '279037']]) {
    assert.equal(totp.currentCode(secret, seconds * 1000), code);
  }
  const now = 1234567890 * 1000;
  const step = totp.currentStep(now);
  assert.equal(totp.verify(secret, '005924', 0, now), step);
  assert.equal(totp.verify(secret, '005 924', 0, now), step, 'spaces are fine');
  assert.equal(totp.verify(secret, '005924', step, now), null, 'already used');
  assert.equal(totp.verify(secret, totp.currentCode(secret, now + 30_000), step, now), step + 1, 'one step of clock drift');
  assert.equal(totp.verify(secret, totp.currentCode(secret, now + 90_000), 0, now), null, 'too far off');
  const encrypted = totp.encryptSecret(secret, 7);
  assert.ok(!encrypted.includes(totp.base32(secret)));
  assert.deepEqual(totp.decryptSecret(encrypted, 7), secret);
  assert.throws(() => totp.decryptSecret(encrypted, 8), 'bound to the staff member');
  assert.match(totp.otpauthUrl(secret, 'a@b.org'), /^otpauth:\/\/totp\/SR%26C%20Staff%3Aa%40b\.org\?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=SR%26C\+Staff/);
});

test('with two-step sign-in on, a password opens only the setup page; the first code finishes setup', async () => {
  await turnOnMfa(2);
  const first = await signIn('daniel.m@example.org');
  assert.equal(first.status, 303);
  assert.equal(first.headers.get('location'), '/staff/sign-in/code');
  assert.ok(!first.headers.getSetCookie().some((c) => c.startsWith('srca_session=')), 'no session yet');
  const pending = cookieFrom(first);
  assert.match(first.headers.get('set-cookie'), /srca_pending=.+; Path=\/staff\/sign-in; HttpOnly/);
  assert.equal((await get('/office', pending)).status, 303, 'the pending cookie is not a session');

  let page = await (await get('/staff/sign-in/code', pending)).text();
  assert.match(page, /Set up two-step sign-in/);
  assert.match(page, /class="mfa-qr"[^>]*><svg[^>]*viewBox/);
  const secret = secretFromPage(page);
  assert.deepEqual(secretFromPage(await (await get('/staff/sign-in/code', pending)).text()), secret, 'reloading keeps the same QR code');
  const [row] = await query('SELECT secret_encrypted, confirmed_at FROM staff_mfa WHERE staff_id = 2');
  assert.match(row.secret_encrypted, /^v1\./);
  assert.ok(!row.secret_encrypted.includes(totp.base32(secret)), 'stored encrypted');
  assert.equal(row.confirmed_at, null);

  let res = await post('/staff/sign-in/code', { code: '' }, pending);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Enter the 6-digit code/);
  res = await post('/staff/sign-in/code', { code: codeFor(secret, 3) }, pending);
  assert.equal(res.status, 422);
  page = await res.text();
  assert.match(page, /That code didn’t work/);
  assert.match(page, /Set up two-step sign-in/, 'still on setup');

  res = await post('/staff/sign-in/code', { code: codeFor(secret) }, pending);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/office?done=signed-in');
  assert.match(res.headers.getSetCookie().join('\n'), /srca_pending=;/, 'pending cookie cleared');
  assert.equal((await get('/office', cookieFrom(res))).status, 200);
  assert.ok((await query('SELECT confirmed_at FROM staff_mfa WHERE staff_id = 2'))[0].confirmed_at);
  assert.equal((await query("SELECT count(*)::int AS n FROM audit_event WHERE action = 'mfa' AND record_id = 2"))[0].n, 1);
});

test('after setup, every sign-in needs a fresh code, with a password or with Google', async (t) => {
  await turnOnMfa(2);
  const { secret } = await setUpMfa('daniel.m@example.org');
  const usedCode = codeFor(secret);

  const first = await signIn('daniel.m@example.org', PASSWORD);
  const pending = cookieFrom(first);
  const page = await (await get('/staff/sign-in/code', pending)).text();
  assert.match(page, /Enter your code/);
  assert.doesNotMatch(page, /mfa-qr|mfa-key/, 'no QR code or key once set up');
  let res = await post('/staff/sign-in/code', { code: usedCode }, pending);
  assert.equal(res.status, 422, 'a code works only once');
  res = await post('/staff/sign-in/code', { code: codeFor(secret, 1) }, pending);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/office?done=signed-in');

  const google = fakeGoogle(t, { email: 'daniel.m@example.org' });
  res = await google.roundTrip({ next: '/office/inquiries' });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/staff/sign-in/code');
  assert.ok(!res.headers.getSetCookie().some((c) => c.startsWith('srca_session=')), 'Google alone is not enough');
});

test('the code page needs a genuine, unexpired pending cookie', async () => {
  await turnOnMfa(1);
  let res = await get('/staff/sign-in/code');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/staff/sign-in');

  const pending = cookieFrom(await signIn('grace.t@example.org'));
  const [payload, mac] = pending.slice('srca_pending='.length).split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), s: 2 })).toString('base64url');
  res = await get('/staff/sign-in/code', `srca_pending=${forged}.${mac}`);
  assert.equal(res.headers.get('location'), '/staff/sign-in', 'changing the staff id breaks the signature');
  res = await post('/staff/sign-in/code', { code: '123456' }, `srca_pending=${forged}.${mac}`);
  assert.equal(res.headers.get('location'), '/staff/sign-in');

  // Turned off meanwhile: the pending cookie stops working.
  await query('UPDATE staff_user SET mfa_enabled = false WHERE staff_id = 1');
  res = await get('/staff/sign-in/code', pending);
  assert.equal(res.headers.get('location'), '/staff/sign-in');
});

test('administrators turn two-step sign-in on, reset it and turn it off on the staff page', async () => {
  const admin = await signInAs('admin');
  let res = await post('/office/staff/2/mfa', { mfa: 'on' }, admin);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), /^\/office\/staff\?done=mfa-on/);
  assert.match(await (await get('/office/staff', admin)).text(), /Two-step sign-in: on, app not set up yet/);
  assert.equal((await post('/office/staff/2/mfa', { mfa: 'on' }, await signInAs('editor'))).status, 403, 'admins only');
  assert.equal((await post('/office/staff/2/mfa', { mfa: 'sideways' }, admin)).status, 404);

  await setUpMfa('daniel.m@example.org');
  let html = await (await get('/office/staff', admin)).text();
  assert.match(html, /Two-step sign-in: on</);
  assert.match(html, /Reset \(lost phone\)/);

  await post('/office/staff/2/mfa', { mfa: 'reset' }, admin);
  assert.equal((await query('SELECT count(*)::int AS n FROM staff_mfa WHERE staff_id = 2'))[0].n, 0);
  res = await get('/staff/sign-in/code', cookieFrom(await signIn('daniel.m@example.org')));
  assert.match(await res.text(), /Set up two-step sign-in/, 'reset means setting the app up again');

  await post('/office/staff/2/mfa', { mfa: 'off' }, admin);
  res = await signIn('daniel.m@example.org');
  assert.equal(res.headers.get('location'), '/office?done=signed-in', 'off: straight in');
  const actions = await query("SELECT summary FROM audit_event WHERE action = 'mfa' AND record_id = 2 ORDER BY audit_event_id");
  assert.deepEqual(actions.map((row) => row.summary.split(' ').slice(0, 2).join(' ')), ['Turned on', 'Set up', 'Reset two-step', 'Turned off']);
});

test('five wrong codes lock that account for a while', async () => {
  await turnOnMfa(3);
  const { secret } = await setUpMfa('esther.l@example.org');
  const pending = cookieFrom(await signIn('esther.l@example.org'));
  for (let i = 0; i < 5; i += 1) assert.equal((await post('/staff/sign-in/code', { code: codeFor(secret, 5) }, pending)).status, 422);
  const res = await post('/staff/sign-in/code', { code: codeFor(secret, 1) }, pending);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Too many wrong codes/);
});

// ------------------------------------------------------------ Permissions

test('permission matrix: admin-only staff and exports; viewers read only; evidence for checkers', () => {
  const user = (role) => ({ role, active: true });
  assert.ok(can(user('admin'), 'exports.csv'));
  assert.ok(!can(user('editor'), 'exports.csv'));
  assert.ok(!can(user('editor'), 'staff.manage'));
  assert.ok(can(user('viewer'), 'supporters.view') && !can(user('viewer'), 'supporters.edit'));
  assert.ok(!can(user('viewer'), 'records.evidence'));
  assert.ok(!can(user('field_worker'), 'office.use'));
  assert.ok(!can({ role: 'admin', active: false }, 'office.use'), 'deactivated accounts can do nothing');
  assert.throws(() => can(user('admin'), 'made.up'));
  for (const roles of Object.values(PERMISSIONS)) assert.ok(roles.includes('admin') || roles.includes('field_worker'));
});

test('pages are gated by role, and the nav only shows what the role can use', async () => {
  assert.equal((await get('/office')).status, 303, 'signed out → sign-in');
  const viewer = await signInAs('viewer');
  const viewerHome = await (await get('/office', viewer)).text();
  assert.ok(!viewerHome.includes('href="/office/staff"') && !viewerHome.includes('href="/office/exports"'));
  assert.equal((await get('/office/staff', viewer)).status, 403);
  assert.equal((await get('/office/messages/download.csv', viewer)).status, 403);
  assert.ok(!(await (await get('/office/messages', viewer)).text()).includes('/office/messages/download.csv'), 'no download button for viewers');
  assert.equal((await post('/office/supporters/101/notes', { note: 'hi' }, viewer)).status, 403);

  const worker = await signInAs('field_worker');
  assert.equal((await get('/office', worker)).status, 403);
  assert.equal((await get('/work', worker)).status, 200);

  const admin = await signInAs('admin');
  const adminHome = await (await get('/office', admin)).text();
  assert.ok(adminHome.includes('href="/office/staff"'));
  assert.ok((await (await get('/office/messages', admin)).text()).includes('/office/messages/download.csv'), 'admins can download Messages');
});

test('viewers see records but not receipts or private evidence', async () => {
  const id = '6f1c2a40-0001-4c1a-9b10-000000000001';
  const viewerPage = await (await get(`/office/checks/${id}`, await signInAs('viewer'))).text();
  assert.doesNotMatch(viewerPage, /\/office\/evidence\//);
  assert.doesNotMatch(viewerPage, /Lily P\.|Hillside Primary/);
  assert.match(viewerPage, /only shown to staff who check reports/);
  const editorPage = await (await get(`/office/checks/${id}`, await signInAs('editor'))).text();
  assert.match(editorPage, /\/office\/evidence\//);
  assert.match(editorPage, /Joseph R\./, 'example records keep their fictional worker’s name');
});

// ---------------------------------------------------- Field worker sync API

const newRecord = (overrides = {}) => ({
  id: '11111111-2222-4333-8444-555555555555',
  revision: 'aaaaaaaa-2222-4333-8444-555555555555',
  kind: 'school_payment',
  details: { student: 'Lily P. (Year 4)', school: 'Hillside Primary School', amount: 300, currency: 'SBD' },
  occurredOn: new Date().toISOString().slice(0, 10),
  community: 'East Point',
  location: null,
  baseVersion: 0,
  photoIds: ['bbbbbbbb-2222-4333-8444-555555555555'],
  photosExpected: 1,
  ...overrides,
});

test('a phone sends a record once, even when it retries', async () => {
  const worker = await signInAs('field_worker'); // Joseph R.
  let res = await postJson('/work/api/records', newRecord(), worker);
  assert.equal(res.status, 201);
  assert.equal((await res.json()).record.status, 'submitted');
  assert.ok((await staff.getStaff(4)).lastPhoneContact, 'the phone’s last contact is saved');

  res = await postJson('/work/api/records', newRecord(), worker); // same revision = a retry
  assert.equal(res.status, 200);
  assert.equal((await res.json()).result, 'duplicate');
  assert.equal((await workRecords.listRecords()).filter((r) => r.id === newRecord().id).length, 1);

  const photoId = 'bbbbbbbb-2222-4333-8444-555555555555';
  assert.equal((await putPhoto(newRecord().id, photoId, worker)).status, 201);
  assert.equal((await putPhoto(newRecord().id, photoId, worker)).status, 200, 'photo retry ignored');
  const record = await workRecords.getRecord(newRecord().id);
  assert.equal(record.photosReceived, 1);
  assert.equal(record.photos[0].kind, 'receipt');
  assert.equal(record.worker.name, 'Joseph R.');
  assert.match(record.photos[0].src, /^\/office\/evidence\//, 'evidence uses an authenticated route');
  const evidence = await get(record.photos[0].src, await signInAs('editor'));
  assert.deepEqual(Buffer.from(await evidence.arrayBuffer()), JPEG);
  assert.equal(evidence.headers.get('cache-control'), 'private, no-store');
});

test('Check reports downloads photos only when someone presses Show photos', async () => {
  const worker = await signInAs('field_worker');
  await postJson('/work/api/records', newRecord(), worker);
  await putPhoto(newRecord().id, 'bbbbbbbb-2222-4333-8444-555555555555', worker);
  const page = await (await get(`/office/checks/${newRecord().id}`, await signInAs('editor'))).text();
  const reveal = page.match(/<details class="check-photos__reveal">[\s\S]*?<\/details>/);
  assert.ok(reveal, 'photos sit inside a closed details box');
  assert.match(reveal[0], /Show 1 photo <span class="check-photos__size">\(1 KB\)<\/span>/, 'the button says how much will download');
  const images = [...page.matchAll(/<img [^>]*src="\/office\/evidence\/[^"]+"[^>]*>/g)].map((m) => m[0]);
  assert.equal(images.length, 1);
  assert.ok(images.every((img) => img.includes('loading="lazy"') && reveal[0].includes(img)), 'every photo is lazy and inside the box');
});

test('photos are checked: JPEG only, size-limited, the worker’s own record only', async () => {
  const worker = await signInAs('field_worker'); // Joseph R.
  await postJson('/work/api/records', newRecord(), worker);
  const photoId = 'bbbbbbbb-2222-4333-8444-555555555555';
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { body: Buffer.from('<svg onload=alert(1)>') })).status, 422, 'not a JPEG');
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { type: 'text/plain' })).status, 422, 'wrong type');
  assert.equal((await putPhoto(newRecord().id, 'not-a-uuid', worker)).status, 422, 'photo id must be a UUID');
  const tooBig = Buffer.concat([JPEG, Buffer.alloc(1_300_000)]);
  assert.equal((await putPhoto(newRecord().id, photoId, worker, { body: tooBig })).status, 413);
  assert.equal((await putPhoto(newRecord().id, photoId, '')).status, 401, 'signed out');
  // Mary A. can't add photos to Joseph's record.
  const mary = await sessionCookie(5);
  assert.equal((await putPhoto(newRecord().id, photoId, mary)).status, 403);
  assert.equal((await workRecords.getRecord(newRecord().id)).photosReceived, 0);
});

test('the field app installs: manifest, icons and a service worker limited to /work', async () => {
  const manifest = await get('/work/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type'), /application\/manifest\+json/);
  const json = await manifest.json();
  assert.equal(json.start_url, '/work');
  assert.equal(json.scope, '/work');
  assert.equal(json.display, 'standalone');
  for (const icon of json.icons) {
    const res = await get(icon.src);
    assert.equal(res.status, 200, icon.src);
    assert.equal(res.headers.get('content-type'), 'image/png', icon.src);
  }
  assert.ok(json.icons.some((icon) => icon.purpose === 'maskable'));

  const sw = await get('/work/sw.js');
  assert.equal(sw.status, 200, 'served without sign-in');
  assert.equal(sw.headers.get('service-worker-allowed'), '/work');
  assert.equal(sw.headers.get('cache-control'), 'no-cache');
  const code = await sw.text();
  assert.match(code, /RECORD_SHELL/);
  assert.doesNotMatch(code, /indexedDB/, 'the service worker never touches saved records');

  const worker = await signInAs('field_worker');
  const home = await (await get('/work', worker)).text();
  assert.match(home, /<link rel="manifest" href="\/work\/manifest.webmanifest">/);
  assert.match(home, /data-worker-id="4"/);
  assert.match(home, /src="\/js\/work\/app.js\?v=[\w-]+"/);
  const office = await (await get('/office', await signInAs('admin'))).text();
  assert.doesNotMatch(office, /rel="manifest"|\/js\/work\/app.js/, 'the office is not part of the app');
});

test('the phone gets specific errors, and only for its assigned work', async () => {
  const worker = await signInAs('field_worker');
  let res = await postJson('/work/api/records', newRecord({ details: { student: 'A', school: 'B', amount: '' } }), worker);
  assert.equal(res.status, 422);
  assert.ok((await res.json()).problems.includes('Enter the amount paid.'));
  res = await postJson('/work/api/records', newRecord({ community: '', location: null }), worker);
  assert.ok((await res.json()).problems.includes('We could not find your location. Add the community name.'));
  res = await postJson('/work/api/records', newRecord({ kind: 'water_station' }), worker); // Joseph isn't assigned water work
  assert.ok((await res.json()).problems.includes('This record type isn’t assigned to you.'));
  // Metrics each entry type needs: people served for a water station, sales for a business update.
  const water = (details) => newRecord({ kind: 'water_station', details: { household: 'Family K.', stage: 'Started work', ...details }, photoIds: [], photosExpected: 0 });
  res = await postJson('/work/api/records', water({}), await sessionCookie(5));
  assert.ok((await res.json()).problems.includes('Enter how many people will use the water station.'));
  res = await postJson('/work/api/records', water({ peopleServed: 0 }), await sessionCookie(5));
  assert.ok((await res.json()).problems.includes('Enter how many people will use the water station.'));
  const business = (details) => newRecord({ kind: 'business_update', details: { business: 'Bakery', employees: 3, salesCurrency: 'SBD', ...details }, photoIds: [], photosExpected: 0 });
  for (const sales of [undefined, '', ' ', -5, 'lots']) {
    res = await postJson('/work/api/records', business({ sales }), await sessionCookie(1));
    assert.ok((await res.json()).problems.includes('Enter this month’s sales (0 if there were none).'), `sales ${JSON.stringify(sales)}`);
  }
  res = await postJson('/work/api/records', business({ sales: 0 }), await sessionCookie(1));
  assert.notEqual(res.status, 422, 'no sales this month is a valid answer');
  res = await postJson('/work/api/records', newRecord(), '');
  assert.equal(res.status, 401);
});

test('if the office changed a record meanwhile, both copies are kept', async () => {
  const worker = await signInAs('field_worker');
  const editor = await signInAs('editor');
  await postJson('/work/api/records', newRecord(), worker);
  // Office corrects the amount (version 2)...
  await post(`/office/checks/${newRecord().id}/correct`, { d_amount: '310' }, editor);
  // ...while the phone edits version 1.
  const res = await postJson('/work/api/records', newRecord({ revision: 'cccccccc-2222-4333-8444-555555555555', baseVersion: 1, details: { ...newRecord().details, amount: 350 } }), worker);
  assert.equal(res.status, 409);
  const record = await workRecords.getRecord(newRecord().id);
  assert.equal(record.openConflicts.length, 1);
  assert.equal(record.openConflicts[0].officeCopy.details.amount, '310');
  assert.equal(record.openConflicts[0].phoneCopy.details.amount, 350);

  const page = await (await get(`/office/checks/${record.id}`, editor)).text();
  assert.match(page, /Two copies of this record/);
  await post(`/office/checks/${record.id}/conflicts/${record.openConflicts[0].id}`, { choice: 'used_phone' }, editor);
  assert.equal((await workRecords.getRecord(record.id)).details.amount, 350);
  assert.equal((await workRecords.getRecord(record.id)).openConflicts.length, 0);
});

// ------------------------------------------------------ Checking reports

test('checkers accept a report or ask for a change, and the worker sees it', async () => {
  const editor = await signInAs('editor');
  const [first, second] = await workRecords.listRecords({ status: 'submitted' });
  let res = await post(`/office/checks/${first.id}/accept`, {}, editor);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), new RegExp(`/office/checks/${second.id}\\?done=accepted`), 'goes to the next report');
  assert.equal((await workRecords.getRecord(first.id)).status, 'accepted');
  assert.equal((await workRecords.getRecord(first.id)).reviewer.name, 'Daniel M.');

  res = await post(`/office/checks/${second.id}/request-change`, { note: '' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Write what the worker needs to change/);
  await post(`/office/checks/${second.id}/request-change`, { note: 'Add the community name.' }, editor);
  const changed = await workRecords.getRecord(second.id);
  assert.equal(changed.status, 'changes_requested');
  assert.equal(changed.reviewNote, 'Add the community name.');

  assert.equal((await post(`/office/checks/${first.id}/accept`, {}, await signInAs('viewer'))).status, 403);
});

// -------------------------------------------------------------------- CRM

test('Forms groups submissions and combines category, queue, pillar and support filters', async () => {
  const editor = await signInAs('editor');
  const formList = async (search = '') => {
    const res = await get(`/office/forms${search}`, editor);
    assert.equal(res.status, 200);
    return res.text();
  };
  const ids = (html) => [...html.matchAll(/href="\/office\/supporters\/(\d+)"/g)].map((match) => Number(match[1]));
  const all = await formList();
  assert.match(all, /<h1>Inquiries<\/h1>/);
  assert.match(all, /Project applications/);
  assert.ok(!all.includes('Export all inquiries (CSV)'), 'editors cannot export');
  assert.deepEqual(ids(await formList('?category=universities')), [103]);
  assert.deepEqual(ids(await formList('?category=giving&queue=new&pillar=education&assigned=me')), [108]);
  assert.deepEqual(ids(await formList('?support=equipment')), [104]);
  assert.deepEqual(ids(await formList('?category=giving&pillar=job-creation')), []);
  assert.match(await formList('?category=giving&pillar=job-creation'), /No submissions match/);

  const { inquiry } = await supporters.createContact(2, { name: 'Fictional Added Contact', email: 'added@example.org', inquiryType: 'donor' });
  assert.deepEqual(ids(await formList('?category=contacts')), [inquiry.id]);
  assert.ok(!ids(await formList('?category=giving')).includes(inquiry.id), 'staff contacts have their own category');
  await supporters.updateInquiry(2, 108, { status: 'Closed' });
  assert.ok(!ids(await formList('?queue=due')).includes(108), 'closed submissions are excluded from the due queue');
  assert.deepEqual(ids(await formList('?queue=closed')), [108]);

  const admin = await (await get('/office/forms', await signInAs('admin'))).text();
  assert.match(admin, /Export all inquiries \(CSV\)/);
  assert.equal((await get('/office/forms', await signInAs('field_worker'))).status, 403);
});

test('Forms project inbox displays public applications safely and supports filtering', async () => {
  // The public site no longer has a project form, so add an application directly.
  const slug = 'small-business-bookkeeping';
  await require('../data/university-projects').createApplication({
    problem: slug, teamName: 'Fictional <Team>', university: 'Example University', program: 'Accounting',
    contactName: 'Test Contact', email: 'team@example.org', teamSize: 3, advisor: null,
    approach: 'Test a simple bookkeeping process.', experience: null, availability: 'Next semester',
    milestoneAgreement: true, consentToContact: true,
  });
  const viewer = await signInAs('viewer');
  const inbox = await get(`/office/forms/applications?problem=${slug}&q=Example`, viewer);
  assert.equal(inbox.status, 200);
  const html = await inbox.text();
  assert.match(html, /Fictional &lt;Team&gt;/);
  assert.match(html, /Test a simple bookkeeping process/);
  assert.match(html, /not connected yet/);
  const empty = await (await get('/office/forms/applications?q=nonexistent-team', viewer)).text();
  assert.match(empty, /No applications to show/);
  assert.equal((await get('/office/forms/applications', await signInAs('field_worker'))).status, 403);
});

test('a public inquiry appears in the office from the database', async () => {
  const res = await post('/get-involved', {
    inquiryType: 'other', name: 'Test Person', email: 'test.person@example.org', country: 'Fiji',
    pillars: 'education', supportType: 'not-sure', message: 'Hello there', consent: 'yes',
  });
  assert.equal(res.status, 303);
  const [inquiry] = await supporters.listInquiries({ q: 'test.person' });
  assert.ok(inquiry, 'in the CRM');
  assert.equal(inquiry.contact.name, 'Test Person');
  const page = await (await get(`/office/supporters/${inquiry.id}`, await signInAs('viewer'))).text();
  assert.match(page, /Hello there/);
});

test('staff filter, assign, follow up, note, edit and delete', async () => {
  const editor = await signInAs('editor'); // Daniel M., id 2
  const list = await (await get('/office/supporters?status=New&type=university', editor)).text();
  assert.match(list, /Tom Becker/);
  assert.ok(!list.includes('Rachel Hughes'));
  assert.match(await (await get('/office/supporters?followUp=due', editor)).text(), /Rachel Hughes/);

  await post('/office/supporters/103/update', { status: 'Contacted', assignedTo: '1', followUpOn: '2027-01-10', followUpNote: 'Send project brief' }, editor);
  const inquiry = await supporters.getInquiry(103);
  assert.equal(inquiry.status, 'Contacted');
  assert.equal(inquiry.assignee.name, 'Grace T.');
  assert.equal(inquiry.followUpOn, '2027-01-10', 'dates stay as typed, never shifted by a time zone');
  assert.equal(inquiry.followUpNote, 'Send project brief');
  assert.ok(inquiry.history.some((entry) => entry.summary === 'Assigned to Grace T.' && entry.authorName === 'Daniel M.'));

  assert.equal((await post('/office/supporters/103/notes', { note: '' }, editor)).status, 422);
  await post('/office/supporters/103/notes', { note: 'Called Tom.' }, editor);
  assert.ok((await supporters.getInquiry(103)).notes.some((note) => note.body === 'Called Tom.' && note.authorName === 'Daniel M.'));

  assert.equal((await post('/office/supporters/103/contact', { name: '', email: 'bad' }, editor)).status, 422);
  const taken = await post('/office/supporters/103/contact', { name: 'Tom Becker', email: 'ANNA.LIU@example.org' }, editor);
  assert.equal(taken.status, 422);
  assert.match(await taken.text(), /Another contact already has this email address/);
  assert.equal((await post('/office/supporters/103/delete-contact', {}, editor)).status, 403, 'editors cannot delete');
  await post('/office/supporters/103/delete-contact', {}, await signInAs('admin'));
  assert.equal(await supporters.getInquiry(103), null);
  assert.equal((await query('SELECT count(*)::int AS n FROM inquiry_note WHERE inquiry_id = 103'))[0].n, 0, 'notes are erased too');
  const deletion = await query("SELECT summary FROM audit_event WHERE record_type = 'contact'");
  assert.deepEqual(deletion.map((row) => row.summary), ['Deleted a contact and their messages'], 'history keeps no personal details');
});

test('staff add contacts with an email address no other contact has', async () => {
  const editor = await signInAs('editor');
  let res = await post('/office/supporters', { name: 'Phone Only', phone: '+677 555 0100' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Enter their email address/);
  res = await post('/office/supporters', { name: 'Duplicate', email: 'Rachel.Hughes@example.org' }, editor);
  assert.match(await res.text(), /Another contact already has this email address/);
  res = await post('/office/supporters', { name: 'New Partner', email: 'partner@example.org', organization: 'Partner Co', inquiryType: 'business', newsletter: 'yes' }, editor);
  assert.equal(res.status, 303);
  const [added] = await supporters.listInquiries({ q: 'partner@example.org' });
  assert.equal(added.sourcePage, 'Added by staff');
  assert.equal(added.assignee.name, 'Daniel M.');
  assert.equal(added.contact.organization, 'Partner Co');
  assert.equal(added.contact.newsletter, true);
});

// ------------------------------------------------------ Stories and consent

test('stories keep every version; publishing checks consent', async () => {
  const editor = await signInAs('editor');
  let res = await post('/office/stories', { title: 'Named story', pillar: 'education', body: 'Text', personLabel: 'Ruth' }, editor);
  const id = res.headers.get('location').match(/stories\/(\d+)/)[1];
  res = await post(`/office/stories/${id}/publish`, {}, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Link a consent record before naming a person/);

  // Ruth K.'s consent (id 2) covers the story but not her name.
  await post(`/office/stories/${id}`, { title: 'Named story', pillar: 'education', body: 'Text', personLabel: 'Ruth', consentId: '2' }, editor);
  assert.match(await (await post(`/office/stories/${id}/publish`, {}, editor)).text(), /doesn’t cover using their name/);

  await post(`/office/stories/${id}`, { title: 'Anonymous story', pillar: 'education', body: 'First paragraph.\n\nSecond paragraph.', consentId: '2', changeNote: 'Removed name' }, editor);
  res = await post(`/office/stories/${id}/publish`, {}, editor);
  assert.equal(res.status, 303);
  const story = await stories.getStory(id);
  assert.equal(story.versions.length, 3);
  assert.equal(story.status.label, 'Published');
  assert.equal(story.publishedBy, 2);

  const pillarPage = await (await get('/our-work/education')).text();
  assert.match(pillarPage, /Anonymous story/, 'published stories appear on the public pillar page');
  assert.match(pillarPage, /<p>Second paragraph\.<\/p>/, 'blank lines separate paragraphs');

  await post(`/office/stories/${id}/restore/1`, {}, editor);
  assert.equal((await stories.getStory(id)).latest.changeNote, 'Restored from version 1');
  assert.equal((await stories.getStory(id)).status.label, 'Published · has unpublished changes');
  assert.match(await (await get('/our-work/education')).text(), /Anonymous story/, 'the published version stays until the next publish');

  const preview = await (await get(`/office/stories/${id}/preview?version=1`, editor)).text();
  assert.match(preview, /Preview of “Named story” \(not published\)/);
  assert.match(preview, /id="preview-story"/);

  await post(`/office/stories/${id}/unpublish`, {}, editor);
  assert.doesNotMatch(await (await get('/our-work/education')).text(), /Anonymous story/);
});

test('withdrawing consent takes dependent stories off the public site at once', async () => {
  const editor = await signInAs('editor');
  const id = await storyId('agnes-water-at-home');
  assert.equal((await stories.getStory(id)).isLive, true);
  assert.match(await (await get('/our-work/basic-needs')).text(), /Water at home for Agnes’s family/);

  await post('/office/consent/1/withdraw', { reason: 'Asked by phone' }, editor);
  const story = await stories.getStory(id);
  assert.equal(story.isLive, false);
  assert.equal(story.status.label, 'Off the site: consent withdrawn');
  assert.match(story.publishProblem, /withdrew consent/);
  assert.doesNotMatch(await (await get('/our-work/basic-needs')).text(), /Agnes/);
  assert.ok(story.history.some((entry) => entry.summary === 'Taken off the site: Agnes N. withdrew consent'));
});

test('permission added on a story is saved, and a child needs a guardian', async () => {
  const editor = await signInAs('editor');
  const id = await storyId('agnes-water-at-home');
  let res = await post(`/office/stories/${id}/consent`, { subjectName: 'Child A', subjectIsChild: 'yes', givenBy: 'Parent', method: 'Signed form', covers: 'story', givenOn: '2026-11-01' }, editor);
  assert.equal(res.status, 422);
  assert.match(await res.text(), /A child needs a parent or guardian’s consent/);

  res = await post(`/office/stories/${id}/consent`, { subjectName: 'Child A', subjectIsChild: 'yes', guardianName: 'Parent A', givenBy: 'Parent A (mother)', method: 'Signed form', covers: ['story', 'photo'], givenOn: '2026-11-01' }, editor);
  assert.equal(res.status, 303);
  const saved = (await stories.listConsents()).find((consent) => consent.subjectName === 'Child A');
  assert.equal(saved.guardianName, 'Parent A');
  assert.deepEqual(saved.covers, { photo: true, story: true, name: false });
  assert.equal(saved.givenOn, '2026-11-01');
  assert.equal(saved.recordedByName, 'Daniel M.');
  assert.equal((await stories.getStory(id)).latest.consentId, saved.id, 'linked to the story');
});

test('photo details persist and withdrawal blocks public pages and direct image delivery', async () => {
  const register = require('../data/site-photos');
  const editor = await signInAs('editor');
  const path = '/office/consent/photos/crew-at-tank';
  const form = async (extra = {}) => {
    const page = await (await get(path, editor)).text();
    return { formToken: page.match(/name="formToken" value="([a-f0-9]+)"/)[1], version: String((await register.get('crew-at-tank')).version), ...extra };
  };
  const grid = await (await get('/office/consent', editor)).text();
  assert.ok(grid.includes('crew-at-tank/image/640'));
  assert.ok(!grid.includes('Practice only'));
  const asset = '/img/photos/crew-at-tank-640.jpg';
  const initial = await get(asset);
  assert.equal(initial.status, 200);
  assert.match(initial.headers.get('cache-control'), /no-cache/);
  const lastModified = initial.headers.get('last-modified');
  const fields = { caption: 'Crew at a new tank', alt: 'A crew beside a tank', notes: 'Internal context <private>', confirmedBy: 'Site manager', confirmedOn: '2026-11-20', children: 'no' };
  assert.equal((await post(path, fields, editor)).status, 403, 'form token required');
  assert.equal((await post(path, await form({ ...fields, confirmedOn: '2026-02-30' }), editor)).status, 422);
  const originalForm = await form(fields);
  assert.equal((await post(path, originalForm, editor)).status, 303);
  assert.equal((await post(path, originalForm, editor)).status, 409, 'stale edit rejected');
  demo.resetDemo();
  const edited = await register.get('crew-at-tank');
  assert.equal(edited.caption, fields.caption);
  assert.equal(edited.alt, fields.alt);
  assert.equal(edited.notes, fields.notes);
  assert.match(await (await get(path, editor)).text(), /Internal context &lt;private&gt;/);
  assert.equal((await get(asset)).status, 200);
  await post(path + '/withdraw', await form({ reason: 'Consent withdrawn' }), editor);
  assert.ok((await register.get('crew-at-tank')).withdrawal);
  for (const url of [asset, '/img/photos/crew-at-tank-1280.jpg', '/img//photos/crew-at-tank-640.jpg', '/IMG/photos/crew-at-tank-640.jpg', '/img/photos/crew-at-tank-640%2Ejpg', '/img/photos./crew-at-tank-640.jpg', '/img/photos%20/crew-at-tank-640.jpg']) {
    assert.equal((await get(url)).status, 404, url);
  }
  assert.equal((await fetch(baseUrl + asset, { headers: { 'If-Modified-Since': lastModified } })).status, 404, 'cached image cannot revalidate after withdrawal');
  assert.ok(!(await (await get('/our-work/basic-needs')).text()).includes(asset));
  assert.equal((await get(path + '/image/640')).status, 303, 'staff preview requires sign-in');
  assert.equal((await get(path + '/image/640', editor)).status, 200, 'staff can review a withdrawn photo');
  await post(path + '/restore', await form(), editor);
  assert.equal((await register.get('crew-at-tank')).withdrawal, null);
  assert.equal((await get(asset)).status, 200);
  const guardian = { ...fields, children: 'yes', guardianConsent: 'no' };
  assert.equal((await post(path, await form(guardian), editor)).status, 303);
  assert.equal((await get(asset)).status, 404, 'children need guardian consent');
  await post(path + '/withdraw', await form(), editor);
  assert.equal((await post(path + '/restore', await form(), editor)).status, 422, 'restore cannot bypass guardian requirement');
  await post(path, await form({ ...guardian, guardianConsent: 'yes', guardianName: 'Parent A' }), editor);
  assert.equal((await get(asset)).status, 404, 'editing does not undo withdrawal');
  await post(path + '/restore', await form(), editor);
  assert.equal((await get(asset)).status, 200);
  assert.equal((await post(path, await form(fields), await signInAs('viewer'))).status, 403);
  const events = await query("SELECT action, details FROM audit_event WHERE record_type = 'site_photo' ORDER BY audit_event_id");
  assert.deepEqual(events.map(e => e.action), ['edited', 'withdrawn', 'restored', 'edited', 'withdrawn', 'edited', 'restored']);
  assert.ok(events.every(e => e.details.photoKey === 'crew-at-tank'));
  assert.ok(!JSON.stringify(events).includes('Internal context'), 'audit does not copy private notes');
});

// --------------------------------------------------------- Staff, exports

test('admins add staff with a password, and never remove the last administrator', async () => {
  const admin = await signInAs('admin');
  let res = await post('/office/staff', { name: 'New Worker', email: 'new.worker@example.org', role: 'field_worker', password: 'long enough password' }, admin);
  assert.match(await res.text(), /Choose at least one kind of work/);
  res = await post('/office/staff', { name: 'New Worker', email: 'new.worker@example.org', role: 'field_worker', assignedKinds: 'home_visit', password: 'short' }, admin);
  assert.match(await res.text(), /Use at least 8 characters/);
  res = await post('/office/staff', { name: 'New Worker', email: 'GRACE.T@example.org', role: 'viewer', password: 'long enough password' }, admin);
  assert.match(await res.text(), /Someone already has an account with this email/);
  await post('/office/staff', { name: 'New Worker', email: 'new.worker@example.org', role: 'field_worker', assignedKinds: 'home_visit', password: 'long enough password' }, admin);
  const added = await staff.staffByEmail('new.worker@example.org');
  assert.equal(added.active, true);
  assert.deepEqual(added.assignedKinds, ['home_visit']);
  assert.equal((await signIn('new.worker@example.org', 'long enough password')).headers.get('location'), '/work?done=signed-in');
  const [{ hash }] = await query("SELECT password_hash AS hash FROM staff_user WHERE email = 'new.worker@example.org'");
  assert.match(hash, /^scrypt\$/, 'only a hash is stored');

  const staffPage = await (await get('/office/staff', admin)).text();
  assert.match(staffPage, /Two-step sign-in: off/);
  assert.doesNotMatch(staffPage, /recovery codes|reset-mfa/i, 'no leftovers from the old prototype');
  assert.equal((await post('/office/staff/4/reset-mfa', {}, admin)).status, 404);

  res = await post('/office/staff/1', { role: 'viewer' }, admin);
  assert.match(res.headers.get('location'), /done=last-admin/);
  assert.equal((await staff.getStaff(1)).role, 'admin');
  res = await post('/office/staff/1', { active: 'no' }, admin);
  assert.match(res.headers.get('location'), /done=last-admin/);
});

test('deactivating an account or setting a new password signs that person out', async () => {
  const admin = await signInAs('admin');
  const editor = await signInAs('editor');
  await post('/office/staff/2', { active: 'no' }, admin);
  assert.equal((await get('/office', editor)).status, 303);
  assert.equal((await signIn('daniel.m@example.org')).status, 422);
  await post('/office/staff/2', { active: 'yes' }, admin);

  const viewer = await signInAs('viewer');
  assert.equal((await post('/office/staff/3/password', { password: 'short' }, admin)).status, 422);
  await post('/office/staff/3/password', { password: 'a brand new password' }, admin);
  assert.equal((await get('/office', viewer)).status, 303, 'old session ended');
  assert.equal((await signIn('esther.l@example.org')).status, 422, 'old password no longer works');
  assert.equal((await signIn('esther.l@example.org', 'a brand new password')).status, 303);
});

test('the Messages download is admin-only, follows the filters, and is safe from formula injection', async () => {
  const admin = await signInAs('admin');
  const res = await get('/office/messages/download.csv?view=all', admin);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(res.headers.get('content-disposition'), /srca-messages-/);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
  const csv = bytes.toString('utf8');
  assert.match(csv, /^﻿?Received,Name,Email/);
  assert.match(csv, /Rachel Hughes/);
  const universitiesOnly = await (await get('/office/messages/download.csv?view=all&type=university', admin)).text();
  assert.doesNotMatch(universitiesOnly, /Rachel Hughes/, 'the download follows the filters');
  assert.equal(toCsv([{ a: '=HYPERLINK("x")' }], [{ header: 'A', value: (r) => r.a }]).split('\r\n')[1], `"'=HYPERLINK(""x"")"`);
});

// ----------------------------------------------------------- Performance

test('staff pages stay light: under 100 KB gzip of HTML, CSS and JS on first load, no web fonts', async () => {
  const admin = await signInAs('admin');
  for (const path of ['/work', '/work/new', '/office', '/office/forms', '/office/forms/applications', '/office/supporters', '/office/checks']) {
    const html = await (await get(path, admin)).text();
    assert.ok(!html.includes('fonts.googleapis.com'), `${path} uses system fonts`);
    const assets = [...html.matchAll(/(?:href|src)="(\/(?:css|js|vendor)\/[^"]+\.(?:css|js)(?:\?[^"]*)?)"/g)].map((m) => m[1]);
    let total = gzipSync(html).length;
    for (const asset of new Set(assets)) total += gzipSync(await (await get(asset)).text()).length;
    // Imported JS modules (work app) are counted too.
    if (path.startsWith('/work')) for (const mod of ['/js/work/store.js', '/js/work/sync.js', '/js/work/ui.js']) total += gzipSync(await (await get(mod)).text()).length;
    assert.ok(total < 100 * 1024, `${path} is ${Math.round(total / 1024)} KB gzip`);
  }
});
