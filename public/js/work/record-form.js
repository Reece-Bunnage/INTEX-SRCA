/*
 * "Add work record": a short guided form in four steps.
 *   1 What did you do?   2 Add details   3 Add evidence   4 Check and save
 *
 * Every change is saved as a draft on the phone (IndexedDB). "Saved on this
 * phone" only appears after the write succeeds. Values are kept when moving
 * back, changing a photo, or fixing an error. Photos are resized and
 * re-encoded on the phone (which also removes their location metadata)
 * before they are stored or sent.
 */

import * as store from './store.js';
import { syncAll, describe } from './sync.js';
import { config, el, icon, formatDay, formatTime, kindLabel } from './ui.js';

const form = document.querySelector('[data-record-form]');
const done = document.querySelector('[data-done]');
const saveState = form.querySelector('[data-save-state]');
const errorsBox = form.querySelector('[data-errors]');
const sections = [...form.querySelectorAll('[data-step]')];
const backButton = form.querySelector('[data-back]');
const nextButton = form.querySelector('[data-next]');
const saveButton = form.querySelector('[data-save]');
const laterButton = form.querySelector('[data-later]');

const MAX_PHOTOS = 3;

// Photos are made smaller on the phone, automatically. Receipts stay sharper
// so amounts and names remain readable. Each step down is tried only if the
// photo is still too big; the office accepts up to 1.2 MB.
const COMPRESSION = {
  photo: { edges: [1600, 1280, 1024], qualities: [0.72, 0.6, 0.5], target: 500_000 },
  receipt: { edges: [2000, 1600, 1280], qualities: [0.85, 0.75, 0.65], target: 900_000 },
};
const MAX_BYTES = 1_100_000;

let record;
let photos = [];             // this record's photos on the phone
const thumbs = new Map();    // photo id -> data URL for previews
let current = 1;
let locating = false;
let locationError = null;     // code from the last failed location request (not saved)

// ---------------------------------------------------------------- Start

async function start() {
  const id = new URLSearchParams(window.location.search).get('id');
  try {
    record = id ? await store.getRecord(id) : null;
  } catch {
    record = null;
    showSaveState('error', 'This phone can’t save records. Open the app in Chrome, and don’t use a private window.');
  }
  if (!record && id) record = importOfficeCopy(id);
  if (!record) {
    record = { id: store.newId(), workerId: store.currentWorkerId(), state: 'draft', details: {}, occurredOn: config.today, photoIds: [], serverPhotoIds: [], createdAt: new Date().toISOString() };
  }
  record.photoIds ||= [];
  record.serverPhotoIds ||= [];

  const status = record.serverStatus || record.status;
  if (status === 'accepted' && record.state === 'sent') {
    form.replaceWith(el('div', { class: 'notice notice--success' }, icon('checkCircle'),
      el('div', {}, el('p', { class: 'notice__title' }, 'This record was accepted'),
        el('p', {}, 'The office has checked it, so it can’t be changed here. Ask the office if something is wrong.'),
        el('p', {}, el('a', { href: '/work' }, 'Go to My work')))));
    return;
  }

  photos = (await store.photosFor(record.id).catch(() => [])).filter((photo) => record.photoIds.includes(photo.id));
  fillForm();
  showReviewNote();
  form.hidden = false;
  goTo(id ? Math.max(2, record.kind ? 2 : 1) : record.step || 1, { focus: false });
}

/** A record the office has but this phone doesn't (e.g. a change request). */
function importOfficeCopy(id) {
  const server = (store.cachedServerRecords()?.records || config.serverRecords || []).find((item) => item.id === id);
  if (!server) return null;
  return {
    id: server.id,
    workerId: store.currentWorkerId(),
    kind: server.kind,
    details: { ...server.details },
    occurredOn: server.occurredOn,
    community: server.community,
    location: server.location,
    locationStatus: server.location ? 'found' : 'none',
    photoIds: [],
    serverPhotoIds: server.photoIds || [],
    state: 'sent',
    serverStatus: server.status,
    reviewNote: server.reviewNote,
    version: server.version,
    baseVersion: server.version,
    createdAt: server.sentAt,
  };
}

function showReviewNote() {
  const box = form.querySelector('[data-review-note]');
  box.replaceChildren();
  if ((record.serverStatus === 'changes_requested') && record.reviewNote) {
    box.append(el('div', { class: 'notice notice--warning' }, icon('edit'),
      el('div', {}, el('p', { class: 'notice__title' }, 'The office asked for a change'), el('p', {}, record.reviewNote))));
  }
  if (record.lastError === 'invalid' && record.problems?.length) {
    box.append(el('div', { class: 'notice notice--danger' }, icon('alert'),
      el('div', {}, el('p', { class: 'notice__title' }, 'The office couldn’t accept this record yet'), ...record.problems.map((p) => el('p', {}, p)))));
  }
}

// ----------------------------------------------------- Form <-> record

const activeGroup = () => form.querySelector(`[data-kind-fields~="${record.kind}"]:not([data-kind-fields*=" "])`);
const field = (name, scope = form) => scope.querySelector(`[name="${name}"]`);

function fillForm() {
  if (record.kind) {
    const radio = form.querySelector(`input[name="kind"][value="${record.kind}"]`);
    if (radio) radio.checked = true;
  }
  const d = record.details || {};
  const group = activeGroup();
  if (group) {
    for (const input of group.querySelectorAll('input, select, textarea')) {
      const value = d[input.name];
      if (input.type === 'radio') input.checked = value === input.value;
      else if (input.type === 'checkbox') input.checked = Array.isArray(value) && value.includes(input.value);
      else if (value !== undefined && value !== null) input.value = value;
    }
  }
  const notes = field('notes');
  if (notes) notes.value = d.notes || '';
  field('occurredOn').value = record.occurredOn || config.today;
  field('community').value = record.community || '';
  showKindFields();
}

function collect() {
  const kind = form.querySelector('input[name="kind"]:checked')?.value || record.kind;
  if (kind !== record.kind) {
    record.kind = kind;
    record.details = {};
    showKindFields();
  }
  const details = {};
  const group = activeGroup();
  if (group) {
    for (const input of group.querySelectorAll('input, select, textarea')) {
      if (input.type === 'radio') { if (input.checked) details[input.name] = input.value; }
      else if (input.type === 'checkbox') { details[input.name] ||= []; if (input.checked) details[input.name].push(input.value); }
      else details[input.name] = input.value.trim();
    }
  }
  if (record.kind && record.kind !== 'school_payment') details.notes = field('notes').value.trim();
  record.details = details;
  record.occurredOn = field('occurredOn').value;
  record.community = field('community').value.trim();
  record.step = current;
}

function showKindFields() {
  for (const group of form.querySelectorAll('[data-kind-fields]')) {
    const show = group.dataset.kindFields.split(' ').includes(record.kind);
    group.hidden = !show;
    // Inputs in hidden groups mustn't be submitted or focused.
    group.querySelectorAll('input, select, textarea').forEach((input) => { input.disabled = !show; });
  }
}

// ------------------------------------------------------------ Saving

let saveTimer = null;

async function saveDraft() {
  if (!record.kind) return true; // nothing worth saving before step 1
  if (['queued', 'sent', 'conflict'].includes(record.state)) {
    // Changing a record that was finished: it becomes a draft again until saved.
    record.baseVersion = record.version ?? record.baseVersion ?? 0;
    record.state = 'draft';
  }
  try {
    await store.putRecord(record);
    showSaveState('ok', `Saved on this phone · ${formatTime(new Date().toISOString())}`);
    return true;
  } catch {
    showSaveState('error', 'Not saved. Your phone may be full. Free some space, then try again. Don’t close this page.');
    return false;
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  showSaveState('pending', 'Saving…');
  saveTimer = setTimeout(() => { collect(); saveDraft(); }, 500);
}

function showSaveState(kind, text) {
  saveState.className = `save-state${kind === 'ok' ? ' save-state--ok' : kind === 'error' ? ' save-state--error' : ''}`;
  saveState.replaceChildren(kind === 'ok' ? icon('phoneSaved') : kind === 'error' ? icon('alert') : '', text);
}

form.addEventListener('input', (event) => {
  if (event.target.type === 'file') return;
  scheduleSave();
});
form.addEventListener('change', (event) => {
  if (event.target.name === 'kind') { collect(); saveDraft(); }
});

// -------------------------------------------------------- Navigation

function goTo(step, { focus = true } = {}) {
  current = step;
  sections.forEach((section) => { section.hidden = Number(section.dataset.step) !== step; });
  form.querySelectorAll('.steps li').forEach((li, i) => {
    li.className = i + 1 < step ? 'is-done' : i + 1 === step ? 'is-current' : '';
  });
  backButton.hidden = step === 1;
  nextButton.hidden = step === 4;
  saveButton.hidden = step !== 4;
  clearErrors();
  if (step === 2) renderLocation();
  if (step === 3) renderEvidence();
  if (step === 4) renderSummary();
  if (focus) {
    window.scrollTo({ top: 0 });
    sections[step - 1].querySelector('h1').focus();
  }
}

nextButton.addEventListener('click', async () => {
  collect();
  const errors = validate(current);
  if (showErrors(errors)) return;
  await saveDraft();
  goTo(current + 1);
});

backButton.addEventListener('click', () => {
  collect();
  saveDraft();
  goTo(current - 1);
});

laterButton.addEventListener('click', async () => {
  collect();
  if (await saveDraft()) window.location.assign('/work');
});

saveButton.addEventListener('click', async () => {
  collect();
  for (const step of [1, 2, 3]) {
    const errors = validate(step);
    if (Object.keys(errors).length) {
      goTo(step);
      showErrors(errors);
      return;
    }
  }
  const finished = { ...record, state: 'queued', revision: store.newId(), step: 4, lastError: null, problems: [], details: normalize(record.details), savedAt: new Date().toISOString() };
  try {
    await store.putRecord(finished);
  } catch {
    errorsBox.replaceChildren(el('div', { class: 'notice notice--danger', role: 'alert', tabindex: '-1' }, icon('alert'),
      el('div', {}, el('p', { class: 'notice__title' }, 'Your record could not be saved on this phone'),
        el('p', {}, 'Nothing was sent. Your answers are still on this screen. Free some space on the phone, then press Save record again.'))));
    errorsBox.firstElementChild.focus();
    return;
  }
  record = finished;
  saveButton.disabled = true;
  await Promise.race([syncAll(), new Promise((resolve) => setTimeout(resolve, 4000))]);
  showDone(await store.getRecord(record.id));
});

/** Numbers typed as text become numbers once the record is finished. */
function normalize(details) {
  const out = { ...details };
  for (const key of ['amount', 'sales']) if (out[key] !== undefined && out[key] !== '') out[key] = Number(String(out[key]).replace(/,/g, ''));
  for (const key of ['peopleServed', 'employees']) if (out[key] !== undefined && out[key] !== '') out[key] = Number(out[key]);
  return out;
}

async function showDone(saved) {
  const pending = (await store.photosFor(saved.id)).filter((p) => saved.photoIds.includes(p.id) && !p.uploaded).length;
  const status = describe(saved, { photosPending: pending });
  form.hidden = true;
  done.hidden = false;
  done.replaceChildren(
    el('h1', {}, status.title),
    el('div', { class: `notice notice--${status.tone}` }, icon(status.icon), el('div', {}, el('p', { class: 'notice__title' }, status.title), el('p', {}, status.message))),
    el('div', { class: 'btn-row' },
      el('a', { class: 'btn btn-primary w-100', href: '/work/new' }, icon('plus'), 'Add another record'),
      el('a', { class: 'btn btn-outline-primary w-100', href: '/work' }, 'Go to My work')),
  );
  done.focus();
}

// --------------------------------------------------------- Validation

const isNumber = (value) => value !== '' && value !== undefined && !Number.isNaN(Number(String(value).replace(/,/g, '')));

function validate(step) {
  const errors = {};
  const d = record.details || {};
  if (step === 1 && !record.kind) errors['f-kind'] = 'Choose what you did.';
  if (step === 2) {
    if (record.kind === 'school_payment') {
      if (!d.student) errors['f-student'] = 'Enter the student’s name.';
      if (!d.school) errors['f-school'] = 'Enter the school.';
      if (!d.amount) errors['f-amount'] = 'Enter the amount paid.';
      else if (!isNumber(d.amount) || Number(String(d.amount).replace(/,/g, '')) <= 0) errors['f-amount'] = 'Enter the amount using numbers only, like 450.';
    }
    if (record.kind === 'water_station') {
      if (!d.household) errors['f-household-water'] = 'Enter the family or household.';
      if (!d.stage) errors['f-stage'] = 'Choose how far the work has got.';
      if (!/^\d{1,3}$/.test(String(d.peopleServed ?? '')) || Number(d.peopleServed) < 1) errors['f-peopleServed'] = 'Enter how many people will use it, like 6.';
    }
    if (record.kind === 'home_visit' && !d.household) errors['f-household-visit'] = 'Enter the family or household.';
    if (record.kind === 'business_update') {
      if (!d.business) errors['f-business'] = 'Choose the business.';
      if (!/^\d{1,4}$/.test(String(d.employees ?? ''))) errors['f-employees'] = 'Enter how many people work there now, like 3.';
      if (!isNumber(d.sales) || Number(String(d.sales).replace(/,/g, '')) < 0) errors['f-sales'] = 'Enter this month’s sales using numbers only, like 850. Enter 0 if there were none.';
    }
    if (!record.occurredOn) errors['f-occurredOn'] = 'Enter the date.';
    else if (record.occurredOn > config.today) errors['f-occurredOn'] = 'This date is in the future. Check the date.';
    if (!record.location && !record.community) errors['f-community'] = record.locationStatus === 'failed' ? 'We could not find your location. Add the community name.' : 'Add the community name, or tap Use my location.';
  }
  if (step === 3) {
    const receipt = photos.find((p) => p.kind === 'receipt');
    if (record.kind === 'school_payment' && !receipt && !record.serverPhotoIds.length) errors['evidence-receipt'] = 'Add a photo of the receipt.';
    for (const photo of photos.filter((p) => p.kind === 'photo')) {
      const n = photos.filter((p) => p.kind === 'photo').indexOf(photo) + 1;
      if (photo.showsPerson == null) errors[`q-${photo.id}-person`] = `Photo ${n}: does it show a person?`;
      else if (photo.showsPerson) {
        if (photo.subjectIsChild == null) errors[`q-${photo.id}-child`] = `Photo ${n}: is anyone in it under 18?`;
        else if (photo.consentGiven == null) errors[`q-${photo.id}-consent`] = `Photo ${n}: say whether ${photo.subjectIsChild ? 'a parent or guardian' : 'the person'} agreed.`;
        else if (photo.consentGiven && !photo.consentBy) errors[`q-${photo.id}-by`] = `Photo ${n}: enter the name of the person who agreed.`;
      }
    }
  }
  return errors;
}

function clearErrors() {
  errorsBox.replaceChildren();
  form.querySelectorAll('.field-error[data-js]').forEach((node) => node.remove());
  form.querySelectorAll('.field--error').forEach((node) => node.classList.remove('field--error'));
  form.querySelectorAll('[aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
}

/** Shows errors at the top and beside each field. Returns true if there were any. */
function showErrors(errors) {
  clearErrors();
  const entries = Object.entries(errors);
  if (!entries.length) return false;
  for (const [id, message] of entries) {
    const target = document.getElementById(id);
    if (!target) continue;
    const wrapper = target.closest('.field, fieldset, .photo-slot') || target.parentElement;
    wrapper.classList.add('field--error');
    if (target.matches('input, select, textarea')) target.setAttribute('aria-invalid', 'true');
    wrapper.append(el('p', { class: 'field-error', 'data-js': true }, icon('alert'), message));
  }
  const summary = el('div', { class: 'error-summary', tabindex: '-1', role: 'alert' },
    el('h2', { class: 'error-summary__title' }, entries.length === 1 ? 'Please fix 1 thing' : `Please fix ${entries.length} things`),
    el('ul', {}, entries.map(([id, message]) => el('li', {}, el('a', { href: `#${id}` }, message)))));
  summary.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    const target = document.getElementById(link.hash.slice(1));
    target?.scrollIntoView({ block: 'center' });
    (target?.matches('input, select, textarea, button') ? target : target?.querySelector('input, button'))?.focus({ preventScroll: true });
  });
  errorsBox.append(summary);
  summary.focus();
  return true;
}

// ---------------------------------------------------------- Location
//
// The browser shows its own "Allow location?" question only while the site
// has no answer. Tap Block, or dismiss that question a few times, and the
// browser refuses every later request at once, without asking, until the
// user changes it in the browser's settings. A page can't ask again after
// that. So: when the browser hasn't decided, explain first and let the user
// tap a button that brings up the browser's question; when location is
// blocked, say how to allow it; and when the user comes back from the
// settings, try again by itself.

let geoPermission;            // PermissionStatus; null when the browser can't tell us; undefined until checked

async function checkGeoPermission() {
  try {
    geoPermission = await navigator.permissions.query({ name: 'geolocation' });
    geoPermission.addEventListener('change', recheckLocation);
  } catch {
    geoPermission = null;
  }
}

// After the user allows location in the settings and comes back to the app.
function recheckLocation() {
  if (current !== 2 || record.location || locating || document.hidden) return;
  if (geoPermission?.state === 'granted' && record.locationStatus === 'failed') {
    record.locationStatus = null;
    locationError = null;
  }
  renderLocation();
}
document.addEventListener('visibilitychange', recheckLocation);

const locationBlocked = () => geoPermission?.state === 'denied' || locationError?.code === 1;

function renderLocation() {
  const box = form.querySelector('[data-location]');
  const optional = form.querySelector('[data-community-optional]');
  if (record.location) {
    optional.hidden = false;
    box.replaceChildren(el('p', { class: 'mb-0' }, icon('pin'), ' ', el('strong', {}, 'Location found'), ` · accurate to about ${Math.round(record.location.accuracy || 0)} m`));
    return;
  }
  if (!('geolocation' in navigator)) {
    optional.hidden = true;
    box.replaceChildren(el('p', { class: 'mb-0' }, icon('pin'), ' This phone can’t share its location. Add the community name below.'));
    return;
  }
  if (geoPermission === undefined) {
    checkGeoPermission().then(() => { if (current === 2) renderLocation(); });
    return;
  }
  if (locating) {
    optional.hidden = false;
    box.replaceChildren(el('p', { class: 'mb-0' }, icon('pin'), ' Finding your location…'));
    return;
  }
  if (locationBlocked()) {
    optional.hidden = true;
    box.replaceChildren(
      el('p', { class: 'mb-0' }, icon('pin'), ' ', el('strong', {}, 'Location is turned off for this app.'), ' Add the community name below, or turn location on:'),
      allowLocationSteps(),
      retryButton());
    return;
  }
  if (record.locationStatus === 'failed') {
    optional.hidden = true;
    box.replaceChildren(
      el('p', { class: 'mb-0' }, icon('pin'), ' ', el('strong', {}, 'We could not find your location.'), ' Add the community name below.'),
      locationHelp(),
      retryButton());
    return;
  }
  if (geoPermission?.state === 'granted') {
    locate();
    return;
  }
  // The browser will ask. Say why first, so the user taps Allow.
  optional.hidden = true;
  const ask = el('button', { class: 'btn btn-primary mt-2', type: 'button' }, icon('pin'), 'Use my location');
  ask.addEventListener('click', locate);
  box.replaceChildren(
    el('p', { class: 'mb-0' }, el('strong', {}, 'Add where you are?'), ' Your location shows the office where this work happened.'),
    el('p', { class: 'small text-body-secondary mt-1 mb-0' }, 'Tap the button, then tap Allow when your phone asks. Or add the community name below.'),
    ask);
}

function retryButton() {
  const retry = el('button', { class: 'btn btn-sm btn-outline-primary mt-2', type: 'button' }, 'Try again');
  retry.addEventListener('click', () => { record.locationStatus = null; locationError = null; locate(); });
  return retry;
}

function locate() {
  if (locating) return;
  locating = true;
  renderLocation();
  const found = (position) => {
    locating = false;
    locationError = null;
    record.location = { lat: Number(position.coords.latitude.toFixed(5)), lon: Number(position.coords.longitude.toFixed(5)), accuracy: position.coords.accuracy };
    record.locationStatus = 'found';
    saveDraft();
    if (current === 2) renderLocation();
  };
  const failed = (error) => {
    locating = false;
    locationError = error ? { code: error.code, message: error.message || '' } : null;
    record.locationStatus = 'failed';
    saveDraft();
    if (current === 2) renderLocation();
  };
  // GPS first. Indoors it often times out or finds nothing, so then ask once
  // more for the phone's rougher Wi-Fi and mobile network location.
  navigator.geolocation.getCurrentPosition(
    found,
    (error) => {
      if (error?.code === 1) return failed(error);
      navigator.geolocation.getCurrentPosition(found, failed, { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 });
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 5 * 60 * 1000 },
  );
}

// The installed app has no address bar or menu. It shares Chrome's settings
// for this site, so the steps go through the Chrome app.
function allowLocationSteps() {
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const site = window.location.host;
  const steps = installed
    ? [
        'Open the Chrome app (the browser, not this app).',
        'Tap ⋮ at the top right, then Settings, then Site settings, then Location.',
        `Under Blocked, tap ${site}, then choose Allow.`,
        `If ${site} isn’t listed, go back to Site settings, tap All sites, tap ${site}, then Clear & reset.`,
        'Come back to this app. It will try again by itself. If your phone asks, tap Allow.',
      ]
    : [
        'Tap the icon to the left of the web address, then Permissions (or Site settings).',
        'Tap Location, then choose Allow. If you don’t see Location there, tap Reset permission.',
        'Tap Try again. If your phone asks, tap Allow.',
      ];
  return el('ol', { class: 'small mt-2 mb-0 ps-3' }, steps.map((step) => el('li', {}, step)));
}

// Why the phone couldn't find a location, when it wasn't a block.
function locationHelp() {
  if (!locationError) return '';
  const note = (text) => el('p', { class: 'small text-body-secondary mt-2 mb-0' }, text);
  const advice = {
    2: 'Your phone could not get a location. Check that Location is on in your phone’s quick settings, then tap Try again.',
    3: 'Finding your location took too long. Try again outside or near a window.',
  }[locationError.code];
  // The browser's own words help the office work out what went wrong.
  const detail = `Phone said: ${locationError.message || 'no reason given'} (code ${locationError.code})`;
  return el('div', {}, advice ? note(advice) : '', note(detail));
}

// ---------------------------------------------------------- Evidence

async function thumbFor(photo) {
  if (!thumbs.has(photo.id)) {
    thumbs.set(photo.id, await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(photo.blob);
    }));
  }
  return thumbs.get(photo.id);
}

function fileButtons(label, onFile, { primary = true, idPrefix }) {
  const make = (text, iconName, capture, cls, id) => {
    const input = el('input', { type: 'file', accept: 'image/*', capture: capture ? 'environment' : null, id, 'aria-label': text });
    input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); });
    return el('label', { class: `btn ${cls} file-button` }, icon(iconName), text, input);
  };
  return el('div', { class: 'photo-slot__actions' },
    make(label, 'camera', true, primary ? 'btn-primary' : 'btn-outline-primary', idPrefix),
    make('Choose from gallery', 'image', false, 'btn-outline-primary'));
}

async function renderEvidence() {
  const box = form.querySelector('[data-evidence]');
  const focusedId = document.activeElement?.id;
  const parts = [];

  if (record.kind === 'school_payment') {
    const receipt = photos.find((p) => p.kind === 'receipt');
    const slot = el('div', { class: 'photo-slot', id: 'evidence-receipt', tabindex: '-1' },
      el('h2', { class: 'h3 mt-0' }, 'Receipt photo'),
      el('p', { class: 'form-hint' }, 'Receipts stay private. Only office staff can see them.'));
    if (receipt) {
      slot.append(await previewBlock(receipt, 'Receipt', (file) => addPhoto(file, 'receipt', receipt)));
    } else if (record.serverPhotoIds.length) {
      slot.append(el('p', {}, icon('checkCircle'), ' The office already has a receipt for this record.'),
        fileButtons('Take a new receipt photo', (file) => addPhoto(file, 'receipt'), { primary: false, idPrefix: 'add-receipt' }));
    } else {
      slot.append(fileButtons('Add receipt photo', (file) => addPhoto(file, 'receipt'), { idPrefix: 'add-receipt' }));
    }
    parts.push(slot);
  } else {
    const list = photos.filter((p) => p.kind === 'photo');
    parts.push(el('p', {}, 'Photos are ', el('strong', {}, 'optional'), '. Take one if it helps the office see the work.'));
    if (record.serverPhotoIds.length && !list.length) parts.push(el('p', {}, icon('checkCircle'), ` The office already has ${record.serverPhotoIds.length === 1 ? '1 photo' : `${record.serverPhotoIds.length} photos`} for this record.`));
    for (const [index, photo] of list.entries()) {
      const slot = el('div', { class: 'photo-slot', id: `slot-${photo.id}` }, el('h2', { class: 'h3 mt-0' }, `Photo ${index + 1}`));
      slot.append(await previewBlock(photo, `Photo ${index + 1}`, (file) => addPhoto(file, 'photo', photo)), consentQuestions(photo));
      parts.push(slot);
    }
    if (new Set([...record.serverPhotoIds, ...record.photoIds]).size < MAX_PHOTOS) {
      parts.push(el('div', { class: 'photo-slot' }, el('h2', { class: 'h3 mt-0' }, list.length ? 'Add another photo' : 'Add a photo'),
        fileButtons('Take a photo', (file) => addPhoto(file, 'photo'), { idPrefix: 'add-photo' })));
    }
  }
  box.replaceChildren(...parts);
  if (focusedId) document.getElementById(focusedId)?.focus();
}

async function previewBlock(photo, label, onRetake) {
  const remove = el('button', { class: 'btn btn-sm btn-outline-danger', type: 'button' }, icon('x'), 'Remove');
  remove.addEventListener('click', () => removePhoto(photo));
  const retake = el('input', { type: 'file', accept: 'image/*', capture: 'environment', 'aria-label': `Retake ${label}` });
  retake.addEventListener('change', () => { if (retake.files[0]) onRetake(retake.files[0]); });
  return el('div', { class: 'photo-preview' },
    el('img', { src: await thumbFor(photo), alt: `${label} you added` }),
    el('div', {},
      el('p', { class: 'mb-2' }, icon('phoneSaved'), ' Saved on this phone'),
      el('div', { class: 'btn-row mt-0' }, el('label', { class: 'btn btn-sm btn-outline-primary file-button' }, icon('camera'), 'Retake', retake), remove)));
}

/** Consent questions for a photo of people. Receipts never ask these. */
function consentQuestions(photo) {
  const wrap = el('div', { class: 'mt-3' });
  const yesNo = (key, question, id) => {
    const set = el('fieldset', { id }, el('legend', {}, question));
    const options = el('div', { class: 'pill-options' });
    for (const [value, text] of [[true, 'Yes'], [false, 'No']]) {
      const inputId = `${id}-${value}`;
      const input = el('input', { type: 'radio', name: id, id: inputId, checked: photo[key] === value });
      input.addEventListener('change', () => updatePhoto(photo, { [key]: value }));
      options.append(el('span', { class: 'pill-option' }, input, el('label', { for: inputId }, text)));
    }
    set.append(options);
    return set;
  };
  wrap.append(yesNo('showsPerson', 'Does this photo show a person?', `q-${photo.id}-person`));
  if (photo.showsPerson) {
    wrap.append(yesNo('subjectIsChild', 'Is anyone in the photo under 18?', `q-${photo.id}-child`));
    if (photo.subjectIsChild != null) {
      wrap.append(yesNo('consentGiven', photo.subjectIsChild ? 'Has a parent or guardian agreed to SR&C using this photo?' : 'Has the person agreed to SR&C using this photo?', `q-${photo.id}-consent`));
    }
    if (photo.consentGiven) {
      const id = `q-${photo.id}-by`;
      const input = el('input', { class: 'form-control', id, value: photo.consentBy || '', autocomplete: 'off' });
      input.addEventListener('change', () => updatePhoto(photo, { consentBy: input.value.trim() }, { rerender: false }));
      wrap.append(el('div', { class: 'field' }, el('label', { class: 'form-label', for: id }, photo.subjectIsChild ? 'Parent or guardian’s name' : 'Name of the person who agreed'), input));
    }
    if (photo.consentGiven === false) {
      wrap.append(el('div', { class: 'notice notice--info' }, icon('lock'), el('p', {}, 'That’s fine. This photo will stay private to the office and won’t be used on the website.')));
    }
    if (photo.subjectIsChild) {
      wrap.append(el('p', { class: 'muted' }, 'Photos showing children are never put on the public website, even with agreement.'));
    }
  }
  return wrap;
}

async function updatePhoto(photo, changes, { rerender = true } = {}) {
  Object.assign(photo, changes);
  if (changes.showsPerson === false) Object.assign(photo, { subjectIsChild: null, consentGiven: null, consentBy: null });
  if (changes.consentGiven === false) photo.consentBy = null;
  try {
    await store.putPhoto(photo);
    showSaveState('ok', `Saved on this phone · ${formatTime(new Date().toISOString())}`);
  } catch {
    showSaveState('error', 'Not saved. Your phone may be full.');
  }
  if (rerender) renderEvidence();
}

async function addPhoto(file, kind, replacing = null) {
  showSaveState('pending', 'Preparing photo…');
  let prepared;
  try {
    prepared = await compress(file, kind);
  } catch {
    showSaveState('error', 'This photo could not be added. Try taking it again.');
    return;
  }
  const photo = {
    id: store.newId(), recordId: record.id, kind, ...prepared, uploaded: false,
    showsPerson: kind === 'receipt' ? false : replacing?.showsPerson ?? null,
    subjectIsChild: replacing?.subjectIsChild ?? null,
    consentGiven: replacing?.consentGiven ?? null,
    consentBy: replacing?.consentBy ?? null,
    createdAt: new Date().toISOString(),
  };
  try {
    await store.putPhoto(photo);
  } catch {
    showSaveState('error', 'Not saved. Your phone may be full. Free some space, then try again.');
    return;
  }
  if (replacing) await removePhoto(replacing, { rerender: false });
  if (kind === 'receipt') record.serverPhotoIds = []; // a new receipt replaces the office's copy
  photos.push(photo);
  record.photoIds = photos.map((p) => p.id);
  await saveDraft();
  renderEvidence();
}

async function removePhoto(photo, { rerender = true } = {}) {
  photos = photos.filter((p) => p.id !== photo.id);
  record.photoIds = photos.map((p) => p.id);
  thumbs.delete(photo.id);
  await store.deletePhoto(photo.id).catch(() => {});
  await saveDraft();
  if (rerender) renderEvidence();
}

/** Opens the camera's image, the fast way if the browser has it. */
async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* try the next way */ }
    try { return await createImageBitmap(file); } catch { /* try the next way */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toBlob = (canvas, quality) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', quality));

/**
 * Resizes and re-encodes as JPEG on the phone, with no internet needed.
 * Re-encoding drops the camera's hidden details, including GPS. Tries the
 * best quality first and steps down only while the photo is too big; if the
 * phone runs out of memory on a large picture, tries a smaller size.
 */
async function compress(file, kind) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('not-an-image');
  const settings = COMPRESSION[kind] || COMPRESSION.photo;
  const source = await decode(file);
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  let best = null;
  try {
    for (const edge of settings.edges) {
      const canvas = document.createElement('canvas');
      try {
        const scale = Math.min(1, edge / Math.max(width, height));
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
        for (const quality of settings.qualities) {
          const blob = await toBlob(canvas, quality);
          best = { blob, width: canvas.width, height: canvas.height, bytes: blob.size };
          if (blob.size <= settings.target) return best;
        }
      } catch {
        // Not enough memory for this size: try the next, smaller one.
      } finally {
        canvas.width = 0; // frees the canvas memory on low-end phones
        canvas.height = 0;
      }
      if (best && best.bytes <= MAX_BYTES) return best;
    }
  } finally {
    source.close?.();
  }
  if (best && best.bytes <= MAX_BYTES) return best;
  throw new Error('too-big');
}

// ----------------------------------------------------------- Summary

async function renderSummary() {
  const box = form.querySelector('[data-summary]');
  const d = record.details;
  const rows = {
    school_payment: [['Student', d.student], ['School', d.school], ['Amount paid', d.amount ? `${d.amount} ${d.currency || ''}` : ''], ['For', d.paidFor]],
    water_station: [['Family or household', d.household], ['Stage', d.stage], ['People who will use it', d.peopleServed], ['Notes', d.notes]],
    home_visit: [['Family or household', d.household], ['Needs', (d.needs || []).join(', ')], ['Notes', d.notes]],
    business_update: [['Business', d.business], ['People working there', d.employees], ['Sales this month', d.sales ? `${d.sales} ${d.salesCurrency || ''}` : ''], ['Notes', d.notes]],
  }[record.kind] || [];
  rows.push(['Date', formatDay(record.occurredOn)]);
  rows.push(['Location', record.location ? `Found (about ${Math.round(record.location.accuracy || 0)} m)` : 'Not found']);
  rows.push(['Community', record.community]);

  const group = (title, step, ...content) => {
    const edit = el('button', { class: 'btn btn-link p-0', type: 'button' }, icon('edit'), 'Edit', el('span', { class: 'visually-hidden' }, ` ${title.toLowerCase()}`));
    edit.addEventListener('click', () => goTo(step));
    return el('div', { class: 'summary-group' }, el('div', { class: 'summary-group__head' }, el('h2', { class: 'h3' }, title), edit), ...content);
  };
  const facts = el('dl', { class: 'facts mt-2' }, ...rows.filter(([, value]) => value !== undefined && value !== '' && value !== null).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))]));

  const evidence = [];
  if (photos.length) {
    const thumbsRow = el('div', { class: 'thumbs' });
    for (const photo of photos) thumbsRow.append(el('img', { src: await thumbFor(photo), alt: photo.kind === 'receipt' ? 'Receipt photo' : 'Photo' }));
    evidence.push(thumbsRow);
    for (const photo of photos.filter((p) => p.kind === 'photo' && p.showsPerson)) {
      evidence.push(el('p', { class: 'muted mt-2 mb-0' }, photo.consentGiven ? `Agreement given by ${photo.consentBy}.` : 'No agreement: this photo stays private to the office.'));
    }
  } else if (record.serverPhotoIds.length) {
    evidence.push(el('p', { class: 'mb-0' }, 'The office already has the evidence for this record.'));
  } else {
    evidence.push(el('p', { class: 'mb-0' }, 'No photos.'));
  }

  box.replaceChildren(
    group('What you did', 1, el('p', { class: 'mb-0 mt-2' }, kindLabel(record.kind))),
    group('Details', 2, facts),
    group('Evidence', 3, ...evidence),
  );
}

start();
