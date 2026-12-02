/*
 * Shared helpers for the field worker pages: config, icons, dates, record
 * titles, and the merged list of records (on this phone + from the office).
 */

import * as store from './store.js';
import { describe, isOnline, pendingPhotoCount, refreshFromOffice } from './sync.js';

export const config = JSON.parse(document.getElementById('work-config')?.textContent || '{}');

/** An icon from the server-rendered <template data-icon="…"> set. */
export function icon(name) {
  const template = document.querySelector(`template[data-icon="${name}"]`) || document.querySelector('template[data-icon="file"]');
  return template.content.firstElementChild.cloneNode(true);
}

/** Small element builder: el('p', { class: 'x' }, 'text', child) */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' });
export const formatDay = (isoDate) => (isoDate ? dayFormat.format(new Date(`${isoDate}T12:00:00`)) : '');
export const formatTime = (iso) => (iso ? timeFormat.format(new Date(iso)) : '');
export function formatWhen(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? `today at ${formatTime(iso)}` : `${dayFormat.format(date)} at ${formatTime(iso)}`;
}

export const kindLabel = (kind) => config.kindLabels?.[kind] || 'Work record';

/** "School payment — Lily P. (Year 4), Hillside Primary School" (matches the office). */
export function recordTitle(record) {
  const d = record.details || {};
  const subject = {
    school_payment: [d.student, d.school],
    water_station: [d.household, record.community],
    home_visit: [d.household, record.community],
    business_update: [d.business],
  }[record.kind] || [];
  const detail = subject.filter(Boolean).join(', ');
  return detail ? `${kindLabel(record.kind)} — ${detail}` : kindLabel(record.kind) || 'New record';
}

export function statusChip(status) {
  return el('span', { class: `status status--${status.tone}` }, icon(status.icon), el('span', { text: status.title }));
}

/**
 * Every record this worker has: the phone's own copies, plus records the
 * office has that aren't on this phone (for example, from another phone).
 */
export async function loadAllRecords() {
  let local = [];
  let localError = null;
  try {
    local = await store.listRecords();
  } catch (err) {
    localError = err;
  }
  const fresh = isOnline() ? await refreshFromOffice() : null;
  if (fresh) local = await store.listRecords().catch(() => local);
  const cached = store.cachedServerRecords();
  const server = fresh || cached?.records || config.serverRecords || [];
  const serverTime = fresh ? new Date().toISOString() : cached?.serverTime || config.serverTime;

  const byId = new Map(local.map((record) => [record.id, { ...record, source: 'phone' }]));
  for (const record of server) {
    if (!byId.has(record.id)) byId.set(record.id, { ...record, source: 'office', state: 'sent', serverStatus: record.status });
  }
  const records = [...byId.values()];
  for (const record of records) {
    record.photosPending = record.source === 'phone' ? await pendingPhotoCount(record).catch(() => 0) : 0;
    record.display = describe(record, { photosPending: record.photosPending });
  }
  records.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return { records, serverTime, fromCache: !fresh, localError };
}

export function recordCard(record) {
  const attention = record.display.canEdit || record.display.tone === 'danger' || record.display.tone === 'warning';
  const meta = [
    record.occurredOn ? `Done ${formatDay(record.occurredOn)}` : null,
    record.state === 'draft' && record.updatedAt ? `Last saved ${formatWhen(record.updatedAt)}` : null,
  ].filter(Boolean);
  return el('li', {},
    el('div', { class: `item-card${attention ? ' item-card--attention' : ''}` },
      el('a', { class: 'item-card__link', href: `/work/records/${record.id}` }, record.kind ? recordTitle(record) : 'Unfinished record'),
      el('div', { class: 'item-card__meta' }, statusChip(record.display), meta.join(' · ')),
      attention ? el('p', { class: 'item-card__note' }, record.display.message) : null,
    ),
  );
}

/** The connection banner shown at the top of home and My records. */
export function connectionNotice(records, { serverTime, fromCache } = {}) {
  const waiting = records.filter((record) => record.state === 'queued').length;
  const photos = records.reduce((total, record) => total + (record.photosPending || 0), 0);
  const signedOut = records.some((record) => record.lastError === 'signed-out');
  if (signedOut) {
    return notice('offline', 'lock', 'Please sign in again', 'Your records are saved on this phone. Sign in and we will send them.', el('a', { href: '/staff/sign-in?next=/work' }, 'Sign in'));
  }
  if (!isOnline()) {
    const message = waiting
      ? `${waiting === 1 ? '1 record is' : `${waiting} records are`} saved on this phone and waiting to send.`
      : 'You can keep working. New records are saved on this phone.';
    const updated = serverTime ? `Office statuses last updated ${formatWhen(serverTime)}.` : null;
    return notice('offline', 'wifiOff', 'No internet', message, updated);
  }
  if (waiting) return notice('offline', 'refresh', 'Sending your records…', `${waiting === 1 ? '1 record is' : `${waiting} records are`} saved on this phone.`);
  if (photos) return notice('offline', 'image', 'Photo not sent yet', 'Your photo is saved. We will try again.');
  return fromCache ? null : null;
}

function notice(tone, iconName, title, ...lines) {
  return el('div', { class: `notice notice--${tone}`, role: 'status' },
    icon(iconName),
    el('div', {}, el('p', { class: 'notice__title' }, title), ...lines.filter(Boolean).map((line) => el('p', {}, line))),
  );
}
