/*
 * "My work" home and "My records": the merged record list and the
 * connection banner. Used by both pages (home shows the 5 most recent).
 */

import { syncAll } from './sync.js';
import { loadAllRecords, recordCard, connectionNotice, el, icon } from './ui.js';

const list = document.querySelector('[data-record-list]');
const empty = document.querySelector('[data-empty]');
const connection = document.querySelector('[data-connection]');
const limit = Number(list?.dataset.limit) || Infinity;

async function render() {
  const { records, serverTime, fromCache, localError } = await loadAllRecords();
  connection.replaceChildren();
  if (localError) {
    connection.append(el('div', { class: 'notice notice--danger', role: 'alert' }, icon('alert'),
      el('div', {}, el('p', { class: 'notice__title' }, 'This phone can’t save records'), el('p', {}, 'Your browser is blocking storage on this phone. Open the app in Chrome, and don’t use a private window.'))));
  }
  const banner = connectionNotice(records, { serverTime, fromCache });
  if (banner) connection.append(banner);

  // Records needing the worker's attention first, then newest.
  const ordered = [...records].sort((a, b) => Number(Boolean(b.display.canEdit)) - Number(Boolean(a.display.canEdit)));
  list.replaceChildren(...ordered.slice(0, limit).map(recordCard));
  empty.hidden = records.length > 0;
}

window.addEventListener('records-changed', render);
render().then(() => syncAll());
