'use strict';
// Independent visual prototypes. All records below are fictional and memory-only.
const concepts = {
  warm: ['A · Warm professional', 'Forest green, quiet surfaces and a clear daily work list. Inspired by Shopify’s consistency and Tabler’s structure.', 'Best balance of SRCA identity and everyday office efficiency.'],
  minimal: ['B · Compact operational', 'A dark navigation rail, tighter spacing and structured records. Inspired by traditional enterprise workspaces.', 'More information in view; a more formal, utilitarian feel.'],
  community: ['C · Community-focused', 'A welcoming community desk with horizontal navigation, editorial headings and spacious cards.', 'More guidance and warmth; more scrolling as record volumes grow.'],
};
const records = [
  { id: 1, name: 'Maya Bennett', org: 'Brightwater Foundation', type: 'Donor / funder', status: 'New', owner: 'Daniel M.', date: '1 Dec 2026', due: 'Today', message: 'We would like to learn about supporting school fees next year. Could you share the education program priorities?' },
  { id: 2, name: 'Leo Carter', org: 'Harbour University', type: 'University', status: 'In progress', owner: 'Daniel M.', date: '30 Nov 2026', due: 'Overdue', message: 'Our student team is interested in a water access project. We would welcome a conversation about scope and local needs.' },
  { id: 3, name: 'Nina Wilson', org: 'Independent volunteer', type: 'Volunteer', status: 'New', owner: 'Unassigned', date: '30 Nov 2026', due: 'Not set', message: 'I can help with communications and editing community stories for the website.' },
  { id: 4, name: 'Oliver Reed', org: 'Pacific Workshop', type: 'Business', status: 'In progress', owner: 'Daniel M.', date: '29 Nov 2026', due: '4 Dec', message: 'We are exploring a partnership to support practical training and local employment.' },
  { id: 5, name: 'Ava Ellis', org: 'Community supporter', type: 'Donor / funder', status: 'New', owner: 'Unassigned', date: '28 Nov 2026', due: 'Not set', message: 'Please send information about the clean water program and how supporters can get involved.' },
  { id: 6, name: 'Noah Brooks', org: 'Coastal College', type: 'University', status: 'Closed', owner: 'Daniel M.', date: '26 Nov 2026', due: 'Complete', message: 'Thank you for introducing our team to the university project board. We have the information we need.' },
];
const app = document.querySelector('.app');
const workspace = document.querySelector('#workspace');
let theme = 'warm';
let page = 'dashboard';
let queue = 'all';
let query = '';
let status = '';
const badge = (text) => `<span class="badge ${text === 'Overdue' ? 'overdue' : text === 'In progress' ? 'review' : ''}">${text}</span>`;
function dashboard() {
  return `<div class="page-head"><div><span class="eyebrow">TUESDAY, 1 DECEMBER 2026 · DEMO</span><h1>Good morning, Daniel.</h1><p class="subtitle">Here’s where your attention can make a difference today.</p></div><a class="primary" href="#inquiries">Open inquiries</a></div>
    <div class="welcome"><div><span class="eyebrow">TOGETHER, FOR OUR COMMUNITIES</span><h2>Every follow-up moves the work forward.</h2><p>A conversation, a checked report, a story shared with care. Start with the people and tasks waiting for you.</p></div><span class="sun" aria-hidden="true">✺</span></div>
    <section class="metrics" aria-label="Work awaiting attention"><a class="metric" href="#reports"><span class="metric-label">Reports awaiting review</span><strong>8</strong><small>Check field updates</small></a><a class="metric urgent" href="#inquiries" data-due="true"><span class="metric-label">Follow-ups due</span><strong>2</strong><small>1 overdue · needs attention</small></a><a class="metric" href="#consent"><span class="metric-label">Consent withdrawal requests</span><strong>1</strong><small>Review request</small></a></section>
    <div class="columns"><section><div class="section-head"><h2>Your next steps</h2><a href="#inquiries">View inquiries</a></div><div class="panel"><div class="task"><span class="task-icon" aria-hidden="true">▤</span><div><button class="record-link" data-record="2">Follow up with Harbour University</button><p>Leo Carter · Assigned to you</p></div>${badge('Overdue')}</div><div class="task"><span class="task-icon" aria-hidden="true">▤</span><div><button class="record-link" data-record="1">Reply to Brightwater Foundation</button><p>Maya Bennett · Education funding inquiry</p></div>${badge('Today')}</div><div class="task"><span class="task-icon" aria-hidden="true">✓</span><div><a href="#reports">Review school payment reports</a><p>3 new field updates are ready to check</p></div>${badge('Review')}</div><div class="task"><span class="task-icon" aria-hidden="true">◇</span><div><a href="#consent">Check a photo withdrawal request</a><p>Review permission before using the photo</p></div>${badge('Review')}</div></div><div class="note"><h3>Good work starts with clear records.</h3><p>Check the supporting evidence and consent before approving a report or sharing a community story.</p></div></section><section><div class="section-head"><h2>Recent activity</h2></div><div class="panel activity"><div class="activity-item"><strong>New inquiry received</strong><br>Brightwater Foundation asked about education funding.<small>Today · 9:10 am</small></div><div class="activity-item"><strong>Field report submitted</strong><br>A school payment is ready for review.<small>Today · 8:45 am</small></div><div class="activity-item"><strong>Story draft updated</strong><br>Community water access update.<small>Yesterday · 3:20 pm</small></div></div></section></div>`;
}
function inquiries() {
  return `<div class="page-head"><div><span class="eyebrow">PEOPLE & PARTNERSHIPS</span><h1>Inquiries</h1><p class="subtitle">Keep conversations moving with the people supporting SRCA.</p></div><span class="badge review">6 fictional records</span></div><div class="tabs" aria-label="Inquiry views"><button data-queue="all" aria-pressed="${queue === 'all'}">All inquiries</button><button data-queue="mine" aria-pressed="${queue === 'mine'}">Assigned to me</button><button data-queue="due" aria-pressed="${queue === 'due'}">Follow-ups due</button></div><div class="toolbar"><input id="search" type="search" aria-label="Search inquiries" placeholder="Search name, organization or type"><select id="status" aria-label="Filter by status"><option value="">Any status</option><option>New</option><option>In progress</option><option>Closed</option></select><button id="clear-filters">Clear filters</button></div><p class="result-count" id="result-count" role="status"></p><div id="results"></div>`;
}
function renderRecords() {
  const rows = records.filter(r => (!query || `${r.name} ${r.org} ${r.type}`.toLowerCase().includes(query.toLowerCase())) && (!status || r.status === status) && (queue !== 'mine' || r.owner === 'Daniel M.') && (queue !== 'due' || ['Today', 'Overdue'].includes(r.due)));
  document.querySelector('#result-count').textContent = `${rows.length} ${rows.length === 1 ? 'inquiry' : 'inquiries'} · Fictional preview data`;
  document.querySelector('#results').innerHTML = rows.length ? `<div class="panel inquiries-table table-scroll"><table><thead><tr><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Owner</th><th scope="col">Follow-up</th></tr></thead><tbody>${rows.map(r => `<tr><td><button class="record-link" data-record="${r.id}">${r.name}</button><small>${r.org} · ${r.type}</small></td><td>${badge(r.status)}</td><td>${r.owner}</td><td>${badge(r.due)}</td></tr>`).join('')}</tbody></table></div><div class="inquiry-cards">${rows.map(r => `<article class="inquiry-card"><h3><button class="record-link" data-record="${r.id}">${r.name}</button></h3><span class="muted">${r.org}</span><p>${r.message}</p><footer>${badge(r.status)}<span>${r.due === 'Overdue' ? badge(r.due) : r.due}</span></footer></article>`).join('')}</div>` : '<div class="panel empty">No inquiries match. Try a different search or clear the filters.</div>';
}
const secondary = {
  reports: ['Report reviews', 'Check field updates before they contribute to the public picture of SRCA’s work.', [['School fee payment', 'Joseph R. · Education · Ready to check'], ['Water station installation', 'Mary A. · Basic needs · Ready to check'], ['Home visit report', 'Joseph R. · Community support · Changes requested']]],
  stories: ['Stories', 'Share community progress with care and recorded consent.', [['Community water access', 'Draft · Updated yesterday'], ['A new school term', 'In review · Education'], ['Local skills, lasting livelihoods', 'Published · Job creation']]],
  consent: ['Consent', 'Keep people’s choices at the center of every story and photo.', [['Photo withdrawal request', 'Needs review · Received today'], ['Community water access photo', 'Consent recorded · Approved'], ['School term photo', 'Guardian consent recorded · Approved']]],
};
function render() {
  const titles = { dashboard: 'Overview', inquiries: 'Inquiries', reports: 'Report reviews', stories: 'Stories', consent: 'Consent' };
  document.querySelector('#breadcrumb').textContent = titles[page];
  document.querySelectorAll('[data-page]').forEach(a => a.getAttribute('data-page') === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (page === 'dashboard') workspace.innerHTML = dashboard();
  else if (page === 'inquiries') {
    workspace.innerHTML = inquiries();
    document.querySelector('#search').value = query;
    document.querySelector('#status').value = status;
    renderRecords();
  } else {
    const [title, intro, items] = secondary[page];
    workspace.innerHTML = `<div class="page-head"><div><span class="eyebrow">SRCA OFFICE · DEMO</span><h1>${title}</h1><p class="subtitle">${intro}</p></div></div><div class="panel">${items.map(([name, meta]) => `<div class="task"><span class="task-icon" aria-hidden="true">◇</span><div><h3>${name}</h3><p>${meta}</p></div></div>`).join('')}</div><p class="subtitle" style="margin-top:20px">Layout preview only. Open Inquiries to try search, filters and record details.</p>`;
  }
}
function setTheme(value) {
  theme = Object.hasOwn(concepts, value) ? value : 'warm';
  app.dataset.theme = theme;
  const [name, description, tradeoff] = concepts[theme];
  document.querySelector('#concept-name').textContent = name;
  document.querySelector('#concept-description').textContent = description;
  document.querySelector('#concept-tradeoff').textContent = tradeoff;
  document.querySelectorAll('[data-theme]').forEach(button => { if (button.tagName === 'BUTTON') button.setAttribute('aria-pressed', String(button.dataset.theme === theme)); });
  const url = new URL(location.href);
  url.searchParams.set('style', theme);
  history.replaceState(null, '', url);
}
document.addEventListener('click', event => {
  const themeButton = event.target.closest('button[data-theme]');
  if (themeButton) setTheme(themeButton.dataset.theme);
  const queueButton = event.target.closest('[data-queue]');
  if (queueButton) { queue = queueButton.dataset.queue; render(); }
  if (event.target.closest('#clear-filters')) { query = ''; status = ''; queue = 'all'; render(); }
  if (event.target.closest('[data-due]')) { queue = 'due'; if (page === 'inquiries') render(); }
  const record = event.target.closest('[data-record]');
  if (record) {
    const r = records.find(item => item.id === Number(record.dataset.record));
    document.querySelector('#record-content').innerHTML = `<h2 id="dialog-title">${r.name}</h2><p class="muted">${r.org}</p>${badge(r.status)}<dl><dt>Inquiry type</dt><dd>${r.type}</dd><dt>Assigned to</dt><dd>${r.owner}</dd><dt>Received</dt><dd>${r.date}</dd><dt>Follow-up</dt><dd>${r.due}</dd></dl><h3>Message</h3><p>${r.message}</p><p class="muted">This is a fictional record for comparing designs.</p>`;
    document.querySelector('#record-dialog').showModal();
  }
});
document.addEventListener('input', event => { if (event.target.id === 'search') { query = event.target.value; renderRecords(); } });
document.addEventListener('change', event => { if (event.target.id === 'status') { status = event.target.value; renderRecords(); } });
document.querySelector('#close-dialog').addEventListener('click', () => document.querySelector('#record-dialog').close());
document.querySelector('.phone-toggle').addEventListener('click', event => { const active = document.querySelector('#preview').classList.toggle('is-phone'); event.currentTarget.setAttribute('aria-pressed', String(active)); event.currentTarget.textContent = active ? 'Desktop preview' : 'Phone preview'; });
function navigate() { const next = location.hash.slice(1); page = ['dashboard', 'inquiries', 'reports', 'stories', 'consent'].includes(next) ? next : 'dashboard'; render(); }
window.addEventListener('hashchange', navigate);
setTheme(new URLSearchParams(location.search).get('style'));
navigate();
