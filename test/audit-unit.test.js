const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const { auditFilters, exportDetails } = require('../lib/audit-filters');
const { can, ROLES } = require('../lib/permissions');

test('audit filters reject malformed dates, reversed ranges and invalid identifiers', () => {
  for (const query of [{ from: '2026-02-30' }, { from: '2026-12-03', to: '2026-12-02' },
    { from: '0000-01-01' }, { staff: '-1' }, { action: "exported'; DROP TABLE audit_event;--" }]) {
    assert.ok(Object.keys(auditFilters(query).errors).length);
  }
  assert.deepEqual(auditFilters({ from: '2024-02-29', to: '2024-02-29', staff: '1', action: 'exported' }).errors, {});
});

test('export metadata retains exact included IDs and safe filters, without search text or record bodies', () => {
  const details = exportDetails('all', { q: 'private@example.org', type: 'donor', status: 'New' },
    [{ id: 101, message: 'Sensitive message' }, { id: 102 }]);
  assert.deepEqual(details.recordIds, [101, 102]);
  assert.equal(details.recordCount, 2);
  assert.equal(details.filters.searchApplied, true);
  assert.equal(details.filters.type, 'donor');
  assert.doesNotMatch(JSON.stringify(details), /private@example|Sensitive/);
});

test('only active administrators may view the audit log', () => {
  for (const role of Object.keys(ROLES)) assert.equal(can({ role, active: true }, 'audit.view'), role === 'admin');
  assert.equal(can({ role: 'admin', active: false }, 'audit.view'), false);
  assert.equal(can(null, 'audit.view'), false);
});

test('audit page escapes stored values, renders filters and preserves read-only navigation', async () => {
  const html = await ejs.renderFile(path.join(__dirname, '../views/staff/office/audit.ejs'), {
    pageTitle: 'Audit log', staffMode: 'office', staffUser: { id: 1, role: 'admin', name: 'Admin' },
    currentPath: '/office/audit', roles: ROLES, can: (p) => can({ role: 'admin', active: true }, p), asset: (p) => p,
    errors: {}, filters: auditFilters({}).filters, people: [], actions: ['exported'], types: ['export'],
    pagination: { pages: 2, page: 1, total: 26, from: 1, to: 25 }, pageHref: (p) => `/office/audit?page=${p}`,
    events: [{ summary: '<script>alert(1)</script>', authorName: '<b>Staff</b>', userId: 1,
      createdAt: '2026-12-03T12:00:00Z', action: 'exported', entityType: 'export', entityId: '0', href: null,
      details: { recordCount: 1, recordIds: [101], unsafe: '</pre><script>alert(2)</script>' } }],
  });
  assert.match(html, /Audit log/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /rel="next"/);
  assert.match(html, /UTC/);
  assert.doesNotMatch(html, /method="post" action="\/office\/audit/);
});
