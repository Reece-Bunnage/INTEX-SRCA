/**
 * TEMPORARY IN-MEMORY STATE for the parts of the office that have no
 * database tables yet: withdrawal requests and site photo withdrawals.
 *
 * Staff accounts, the forms inbox and contacts, stories, consent and the
 * website editor are in PostgreSQL (data/staff.js, data/supporters.js,
 * data/stories.js, data/site-pages.js).
 *
 * Everything here is lost when the server restarts. Field records and photos
 * are stored separately in PostgreSQL by data/work-records.js.
 */

const content = require('./content');
const staff = require('./staff');
const workOptions = require('./work-options');
const mockContent = require('./mock/content');

const clone = (value) => structuredClone(value);
const now = () => new Date().toISOString();

let state;

function resetDemo() {
  state = {
    withdrawalRequests: clone(mockContent.withdrawalRequests),
    activity: [],
    photoWithdrawals: {},
    photoEdits: {},
    nextId: 1000,
    startedAt: now(),
  };
}
resetDemo();

const nextId = () => state.nextId++;
const getStaff = (id) => (id ? staff.cachedStaff(id) : null);

// Built-in lookups, used by views to show familiar names instead of ids.
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || value || '—';
const pillarLabel = (slug) => optionLabel(content.pillarInterests, slug);
const kindLabel = (kind) => optionLabel(workOptions.recordKinds, kind);

// ------------------------------------------------------------- Activity

/**
 * A plain-language history line ("Daniel M. assigned this to Grace T.").
 * TODO: Write these to the backend's audit log, with the signed-in user,
 * time and IP address recorded by the server.
 */
function logActivity(userId, entityType, entityId, summary) {
  state.activity.unshift({ id: nextId(), userId, entityType, entityId: String(entityId), summary, createdAt: now() });
}

const activityFor = (entityType, entityId) =>
  state.activity.filter((entry) => entry.entityType === entityType && entry.entityId === String(entityId)).map(withAuthor);

const recentActivity = (limit = 8) => state.activity.slice(0, limit).map(withAuthor);

function withAuthor(entry) {
  return { ...entry, authorName: getStaff(entry.userId)?.name || 'System' };
}

// ---------------------------------------------------- Withdrawal requests

/**
 * Requests to take a story or photo off the site. Staff log them from emails
 * or calls; the examples are fictional.
 * TODO: Keep withdrawal requests in the database.
 */
async function listWithdrawalRequests() {
  const stories = require('./stories');
  const requests = await Promise.all(state.withdrawalRequests.map(async (request) => ({
    ...request,
    story: request.storyId ? await stories.getStory(request.storyId) : null,
    // The website photo the request is about, once staff have chosen it.
    photo: request.photoKey ? listSitePhotos().find((photo) => photo.key === request.photoKey) || null : null,
    handledByName: getStaff(request.handledBy)?.name || request.handledByName || null,
  })));
  return requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Confirms or declines a withdrawal request. Confirming takes the story off
 * the site and withdraws the consent its latest version links; declining
 * puts a paused story back.
 */
async function handleWithdrawalRequest(actorId, id, outcome, note, photoKey) {
  const stories = require('./stories');
  const request = state.withdrawalRequests.find((item) => item.id === Number(id));
  if (!request || request.status !== 'open') return null;
  if (photoKey !== undefined) request.photoKey = photoKey || null;
  // Taking a photo request down takes that exact website photo down too.
  if (outcome === 'withdrawn' && request.photoKey && !state.photoWithdrawals[request.photoKey]) {
    withdrawSitePhoto(actorId, request.photoKey, `Take-down request from ${request.name}`);
  }
  const story = request.storyId ? await stories.getStory(request.storyId) : null;
  if (story && outcome === 'withdrawn') {
    await stories.setHidden(actorId, story.id, 'withdrawal');
    if (story.latest.consentId) await stories.withdrawConsent(actorId, story.latest.consentId, `Public withdrawal request from ${request.name}`);
  } else if (story) {
    await stories.setHidden(actorId, story.id, null);
  }
  Object.assign(request, { status: outcome, outcomeNote: note || null, handledBy: actorId, handledAt: now() });
  logActivity(actorId, 'withdrawal', id, outcome === 'withdrawn' ? `Confirmed ${request.name}’s withdrawal request` : `Declined ${request.name}’s withdrawal request`);
  return request;
}

/**
 * The site's built-in photos (data/photos.js), for withdrawing one from the
 * public site.
 * TODO: Withdraw through the backend; the public site's photo register must
 * check the withdrawal list before showing or serving a photo. In this
 * prototype the public site keeps showing it.
 */
function listSitePhotos() {
  const { photos } = require('./photos');
  return Object.values(photos).map((photo) => {
    const changes = state.photoEdits[photo.name] || {};
    const children = changes.children ?? Boolean(photo.includesChildren);
    return {
      key: photo.name,
      src: `/img/photos/${photo.name}-640.jpg`,
      large: `/img/photos/${photo.name}-1280.jpg`,
      alt: photo.alt,
      caption: changes.caption || photo.caption,
      consent: {
        ...photo.consent,
        ...(changes.confirmedBy ? { confirmedBy: changes.confirmedBy } : {}),
        ...(changes.confirmedOn ? { confirmedOn: changes.confirmedOn } : {}),
        ...(changes.guardianConsent !== undefined ? { guardianConsent: changes.guardianConsent } : {}),
        ...(changes.guardianName !== undefined ? { guardianName: changes.guardianName } : {}),
      },
      children,
      editedBy: changes.editedBy || null,
      editedAt: changes.editedAt || null,
      withdrawal: state.photoWithdrawals[photo.name] || null,
    };
  });
}

/** Staff corrections to a photo's details (practice only: kept in memory). */
function editSitePhoto(actorId, key, fields) {
  state.photoEdits[key] = { ...fields, editedBy: getStaff(actorId)?.name, editedAt: now() };
  logActivity(actorId, 'photo', key, `Edited the details of site photo “${key}”`);
}

function restoreSitePhoto(actorId, key) {
  delete state.photoWithdrawals[key];
  logActivity(actorId, 'photo', key, `Put site photo “${key}” back`);
}

function withdrawSitePhoto(actorId, key, reason) {
  state.photoWithdrawals[key] = { reason, withdrawnBy: getStaff(actorId)?.name, withdrawnAt: now() };
  logActivity(actorId, 'photo', key, `Withdrew site photo “${key}”`);
}

// ------------------------------------------------------------- Dashboard

/** Withdrawal preview counts; field record counts come from PostgreSQL. */
function officeSummary() {
  return {
    openWithdrawals: state.withdrawalRequests.filter((request) => request.status === 'open').length,
  };
}

const demoStartedAt = () => state.startedAt;

module.exports = {
  resetDemo,
  demoStartedAt,
  kindLabel,
  pillarLabel,
  recentActivity,
  // withdrawal requests and site photos
  listWithdrawalRequests, handleWithdrawalRequest, listSitePhotos, withdrawSitePhoto, editSitePhoto, restoreSitePhoto,
  officeSummary,
};
