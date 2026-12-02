/*
 * Loaded on every field work page:
 *   - installs the service worker so the app opens without internet
 *   - tells the worker when the app is ready to use offline (home page)
 *   - offers "Add to home screen" where Chrome allows it (home page)
 *   - asks the browser not to clear this app's storage when the phone is low
 *   - warns before signing out with records that haven't been sent
 */

import * as store from './store.js';

const readyBox = document.querySelector('[data-offline-ready]');
const installBox = document.querySelector('[data-install]');

// ------------------------------------------------------- Offline install

const canInstallWorker = 'serviceWorker' in navigator && window.isSecureContext;

function askWorker(worker, type) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve({ ready: false }), 60000);
    channel.port1.onmessage = (event) => { clearTimeout(timer); resolve(event.data || {}); };
    worker.postMessage({ type }, [channel.port2]);
  });
}

function showReady(text, tone) {
  if (!readyBox) return;
  readyBox.hidden = false;
  readyBox.className = `offline-ready offline-ready--${tone}`;
  readyBox.textContent = text;
}

async function setUpOffline() {
  if (!canInstallWorker) {
    showReady('This phone can save records, but the app needs internet to open. Ask the office about using a secure (https) address.', 'warning');
    return;
  }
  try {
    await navigator.serviceWorker.register('/work/sw.js', { scope: '/work' });
    const registration = await navigator.serviceWorker.ready;
    let { ready } = await askWorker(registration.active, 'offline-ready');
    if (!ready && navigator.onLine) {
      showReady('Getting the app ready to use without internet…', 'pending');
      ({ ready } = await askWorker(registration.active, 'prepare-offline'));
    }
    if (ready) showReady('Ready to use without internet.', 'ok');
    else showReady('Connect to the internet once more so the app can get ready to use without internet.', 'pending');
  } catch {
    showReady('The app couldn’t get ready to use without internet. Your records are still saved on this phone.', 'warning');
  }
}

// Keep records unless the worker clears them (Chrome may grant this silently).
navigator.storage?.persist?.().catch(() => {});

setUpOffline();

// ------------------------------------------------- Add to home screen

window.addEventListener('beforeinstallprompt', (event) => {
  if (!installBox) return;
  event.preventDefault();
  const button = installBox.querySelector('button');
  installBox.hidden = false;
  button.addEventListener('click', async () => {
    installBox.hidden = true;
    await event.prompt();
  }, { once: true });
});

// --------------------------------------------- Sign-out with unsent records

const signOutForm = document.querySelector('form[action="/staff/sign-out"]');
signOutForm?.addEventListener('submit', async (event) => {
  if (signOutForm.dataset.checked) return;
  event.preventDefault();
  const records = await store.listRecords().catch(() => []);
  const unsent = records.filter((record) => record.state === 'queued' || record.state === 'draft').length;
  const question = unsent
    ? `${unsent === 1 ? '1 record isn’t' : `${unsent} records aren’t`} sent yet. ${unsent === 1 ? 'It stays' : 'They stay'} saved on this phone and will be sent after you sign in again. Sign out?`
    : null;
  if (question && !window.confirm(question)) return;
  // Saved pages contain this worker's records list; the next person mustn't see it.
  if (window.caches) await window.caches.delete('srca-work-pages').catch(() => {});
  signOutForm.dataset.checked = 'yes';
  signOutForm.requestSubmit();
});
