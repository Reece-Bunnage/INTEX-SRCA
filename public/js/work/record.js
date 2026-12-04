/*
 * One record: where it is (on this phone, sent, checked), what the office
 * asked for, and the button to continue or edit it.
 */

import * as store from './store.js';
import { syncAll, removeFromPhone, neverSent } from './sync.js';
import { loadAllRecords, el, icon, formatDay, formatWhen, recordTitle, statusChip } from './ui.js';

const view = document.querySelector('[data-record-view]');
// From the address, not the page: offline, every record page is the same saved copy.
const id = decodeURIComponent(window.location.pathname.split('/').pop() || view.dataset.recordId);

async function render() {
  const { records } = await loadAllRecords();
  const record = records.find((item) => item.id === id);
  if (!record) {
    view.replaceChildren(el('h1', {}, 'Record not found'), el('p', {}, 'It isn’t on this phone, and the office doesn’t have it. It may have been cleared from this phone before it was sent.'));
    return;
  }
  const status = record.display;
  const d = record.details || {};
  const facts = Object.entries({
    Student: d.student, School: d.school, 'Amount paid': d.amount ? `${d.amount} ${d.currency || ''}` : null,
    'Family or household': d.household, Stage: d.stage, 'People who will use it': d.peopleServed, Needs: (d.needs || []).join(', '),
    Business: d.business, 'People working there': d.employees, Sales: d.sales ? `${d.sales} ${d.salesCurrency || ''}` : null,
    Notes: d.notes, Date: formatDay(record.occurredOn), Community: record.community,
  }).filter(([, value]) => value !== undefined && value !== null && value !== '');

  const actions = el('div', { class: 'btn-row' });
  if (record.state === 'draft') actions.append(el('a', { class: 'btn btn-primary w-100', href: `/work/new?id=${record.id}` }, icon('edit'), 'Finish this record'));
  if (status.canEdit) actions.append(el('a', { class: 'btn btn-primary w-100', href: `/work/new?id=${record.id}` }, icon('edit'), 'Edit record'));
  if (record.state === 'conflict') actions.append(el('a', { class: 'btn btn-outline-primary w-100', href: '/work/help' }, 'Get help from the office'));
  // Only records the office never received: those exist on this phone alone.
  if (neverSent(record)) {
    const remove = el('button', { class: 'btn btn-outline-danger w-100', type: 'button' }, icon('x'), 'Delete this record');
    remove.addEventListener('click', async () => {
      if (!window.confirm('Delete this record and its photos from this phone? It hasn’t been sent, so the office will never see it. This can’t be undone.')) return;
      remove.disabled = true;
      await removeFromPhone(record.id);
      window.location.assign('/work/records');
    });
    actions.append(remove);
  }

  const photos = record.source === 'phone' ? (await store.photosFor(record.id)).filter((p) => (record.photoIds || []).includes(p.id)) : [];
  const photoLines = photos.map((photo, i) => el('li', {}, `${photo.kind === 'receipt' ? 'Receipt' : `Photo ${i + 1}`}: `,
    photo.uploaded ? 'sent to office'
      : photo.uploadError === 'rejected' ? 'couldn’t be sent. Edit the record and take this photo again.'
        : photo.uploadError ? 'not sent yet. Your photo is saved. We will try again.' : 'saved on this phone, waiting to send'));
  const officePhotos = record.photoIds?.length && record.source === 'office' ? el('p', {}, `The office has ${record.photoIds.length === 1 ? '1 photo' : `${record.photoIds.length} photos`} for this record.`) : null;

  view.replaceChildren(
    el('h1', {}, record.kind ? recordTitle(record) : 'Unfinished record'),
    el('div', { class: `notice notice--${status.tone}` }, icon(status.icon),
      el('div', {}, el('p', { class: 'notice__title' }, status.title), el('p', {}, status.message))),
    actions,
    el('h2', {}, 'Details'),
    el('dl', { class: 'facts panel' }, ...facts.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])),
    photoLines.length ? el('div', {}, el('h2', {}, 'Photos'), el('ul', {}, photoLines)) : officePhotos,
    el('p', { class: 'muted' }, statusChip(status), record.sentAt ? ` Sent ${formatWhen(record.sentAt)}` : record.updatedAt ? ` Last saved ${formatWhen(record.updatedAt)}` : ''),
  );
}

window.addEventListener('records-changed', render);
render().then(() => syncAll());
