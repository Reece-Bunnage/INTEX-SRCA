const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const content = require('../data/content');
const { LIMITS, validateInquiry, toInquiryRecord } = require('../lib/validation');

const base = {
  name: 'Alex Example', email: 'alex@example.com', country: 'United States',
  organization: 'Example Organization', role: 'Coordinator',
  university: 'Example University', program: 'Engineering',
  pillars: ['education'], message: 'I would like to help.', consent: 'yes',
  equipmentDescription: 'Two working phones', wantsInstructions: 'yes',
};

test('giving range follows the way to help for every audience, including storage', () => {
  for (const { value: inquiryType } of content.inquiryTypes) {
    for (const { value: supportType } of content.supportTypes) {
      const scenario = `${inquiryType}/${supportType}`;
      const needsRange = supportType === 'financial' && ['donor', 'funder'].includes(inquiryType);
      const missing = validateInquiry({ ...base, inquiryType, supportType });
      assert.equal(Boolean(missing.errors.givingRange), needsRange, scenario);
      const submitted = validateInquiry({ ...base, inquiryType, supportType, givingRange: '500-1999' });
      assert.deepEqual(submitted.errors, {}, scenario);
      assert.equal(toInquiryRecord(submitted.values, '/get-involved').givingRange,
        needsRange ? '500-1999' : null, scenario);
    }
  }
});

test('rendered questions use the same conditions for every audience and way to help', async () => {
  for (const { value: inquiryType } of content.inquiryTypes) {
    for (const { value: supportType } of content.supportTypes) {
      const { values } = validateInquiry({ ...base, inquiryType, supportType });
      const html = await ejs.renderFile(path.join(__dirname, '../views/partials/inquiry-form.ejs'), {
        values, errors: {}, limits: LIMITS, formAction: '/get-involved', sourcePage: '/get-involved',
        inquiryTypes: content.inquiryTypes, supportTypes: content.supportTypes,
        givingRanges: content.givingRanges, pillarInterests: content.pillarInterests,
        countryGroups: { common: ['United States'], other: [] },
      });
      for (const [rule, visible] of [
        ['supportType:financial;inquiryType:donor,funder', supportType === 'financial' && ['donor', 'funder'].includes(inquiryType)],
        ['supportType:equipment', supportType === 'equipment'],
        ['supportType:proposal', supportType === 'proposal'],
        ['inquiryType:university', inquiryType === 'university'],
        ['inquiryType:funder,business,university', ['funder', 'business', 'university'].includes(inquiryType)],
      ]) {
        const tag = html.match(new RegExp(`<fieldset[^>]*data-show-when="${rule}"[^>]*>`))?.[0];
        assert.ok(tag, rule);
        assert.equal(tag.includes(' hidden'), !visible, `${inquiryType}/${supportType}: ${rule}`);
        assert.equal(tag.includes(' disabled'), !visible, `${rule}: hidden fields cannot be submitted`);
      }
    }
  }
});

test('equipment and university details keep their existing conditional requirements', () => {
  const input = { ...base, university: '', program: '', equipmentDescription: '' };
  const skills = validateInquiry({ ...input, inquiryType: 'donor', supportType: 'skills' });
  assert.deepEqual(skills.errors, {});
  const equipment = validateInquiry({ ...input, inquiryType: 'donor', supportType: 'equipment' });
  assert.deepEqual(Object.keys(equipment.errors), ['equipmentDescription']);
  const university = validateInquiry({ ...input, inquiryType: 'university', supportType: 'partnership' });
  assert.deepEqual(Object.keys(university.errors), ['university', 'program']);
});

test('changing either dropdown updates giving question visibility and submission eligibility', () => {
  const section = { dataset: { showWhen: 'supportType:financial;inquiryType:donor,funder' }, querySelectorAll: () => [] };
  const callbacks = [];
  const controls = ['inquiryType', 'supportType'].map(() => ({
    value: '', addEventListener: (_event, callback) => callbacks.push(callback),
  }));
  const form = {
    elements: { inquiryType: controls[0], supportType: controls[1] },
    querySelector: () => null,
    querySelectorAll: (selector) => selector === '[data-show-when]' ? [section]
      : selector === '[data-required-when]' ? [] : controls,
  };
  vm.runInNewContext(readFileSync(path.join(__dirname, '../public/js/inquiry-form.js'), 'utf8'), {
    document: { querySelectorAll: () => [form] },
  });
  assert.equal(section.hidden, true);
  for (const { value: inquiryType } of content.inquiryTypes) {
    for (const { value: supportType } of content.supportTypes) {
      controls[0].value = inquiryType;
      controls[1].value = supportType;
      callbacks.forEach((update) => update());
      const visible = supportType === 'financial' && ['donor', 'funder'].includes(inquiryType);
      assert.equal(section.hidden, !visible, `${inquiryType}/${supportType}`);
      assert.equal(section.disabled, !visible);
    }
  }
});

test('organization and role are required only for organization-based audiences', () => {
  for (const { value: inquiryType } of content.inquiryTypes) {
    const { errors } = validateInquiry({ ...base, inquiryType, supportType: 'skills', organization: '', role: '' });
    const required = ['funder', 'business', 'university'].includes(inquiryType);
    assert.equal(Boolean(errors.organization), required, inquiryType);
    assert.equal(Boolean(errors.role), required, inquiryType);
  }
});

test('hiding a conditional question clears its obsolete errors and preserves its hint', () => {
  const removed = [];
  const attributes = new Map([['aria-invalid', 'true'], ['aria-describedby', 'f-givingRange-hint f-givingRange-error']]);
  const input = {
    id: 'f-givingRange', classList: { remove: (name) => removed.push(name) },
    getAttribute: (name) => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
  };
  const section = { dataset: { showWhen: 'supportType:financial' }, querySelectorAll: () => [input] };
  const form = {
    elements: { supportType: { value: 'skills' } },
    querySelectorAll: (selector) => selector === '[data-show-when]' ? [section] : [],
    querySelector: (selector) => {
      if (selector.startsWith('[id=')) return { remove: () => removed.push('inline error') };
      if (selector.includes('a[href=')) return { closest: () => ({ remove: () => removed.push('summary item') }) };
      return { querySelector: () => null, remove: () => removed.push('empty summary') };
    },
  };
  vm.runInNewContext(readFileSync(path.join(__dirname, '../public/js/inquiry-form.js'), 'utf8'), {
    document: { querySelectorAll: () => [form] },
  });
  assert.equal(section.hidden, true);
  assert.equal(section.disabled, true);
  assert.equal(attributes.has('aria-invalid'), false);
  assert.equal(attributes.get('aria-describedby'), 'f-givingRange-hint');
  assert.deepEqual(removed, ['is-invalid', 'inline error', 'summary item', 'empty summary']);
});
