const { randomUUID } = require('node:crypto');
const { types, groups, startingSections } = require('../data/site-sections');
const { getPhoto } = require('../data/photos');

function initialSections(group) {
  return (startingSections[group] || groups[group] || []).map((type) => ({ id: type, type, content: structuredClone(types[type].defaults) }));
}

function validateSections(group, body) {
  const allowed = [...(groups[group] || []), 'text-photo'];
  const errors = {};
  let submitted;
  try {
    submitted = typeof body.sections === 'string' ? JSON.parse(body.sections) : body.sections;
    if (!Array.isArray(submitted) || submitted.length > 18) throw new Error();
  } catch {
    return { sections: [], errors: { sections: 'The section list is invalid. Reload the saved draft before trying again.' } };
  }
  const ids = new Set();
  const builtins = new Set();
  const sections = [];
  for (const item of submitted) {
    if (!item || !allowed.includes(item.type) || typeof item.id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(item.id)
      || ids.has(item.id) || (item.type !== 'text-photo' && builtins.has(item.type))) {
      errors.sections = 'Choose each original section at most once, with unique section identifiers.';
      continue;
    }
    ids.add(item.id); builtins.add(item.type);
    const schema = types[item.type];
    const content = {};
    for (const [name, label, max] of schema.fields) {
      const field = `section.${item.id}.${name}`;
      // A field added to a section type after a page was saved starts with its default.
      const saved = item.content && Object.hasOwn(item.content, name) ? item.content[name] : schema.defaults?.[name];
      const value = Object.hasOwn(body, field) ? body[field] : saved;
      content[name] = typeof value === 'string' ? value.trim() : '';
      if (!content[name]) errors[field] = `Enter ${label.toLowerCase()}.`;
      if (content[name].length > max) errors[field] = `Use ${max} characters or fewer.`;
    }
    for (const [name] of schema.photoFields || []) {
      const field = `section.${item.id}.${name}`;
      const value = Object.hasOwn(body, field) ? body[field] : item.content?.[name];
      content[name] = typeof value === 'string' ? value : '';
      if (content[name] && !getPhoto(content[name])) errors[field] = 'Choose an approved photo or the placeholder.';
    }
    sections.push({ id: item.id, type: item.type, content });
  }
  return { sections, errors };
}

function applyAction(group, sections, action) {
  if (!action) return null;
  if (typeof action !== 'string') return 'Choose a valid section action.';
  const [verb, target, extra] = action.split(':');
  if (extra !== undefined) return 'Choose a valid section action.';
  if (verb === 'add') {
    if (![...(groups[group] || []), 'text-photo'].includes(target)) return 'Choose an available section type.';
    if (sections.length >= 18) return 'A page can contain at most 18 sections.';
    if (target !== 'text-photo' && sections.some((item) => item.type === target)) return 'That section is already on this page.';
    sections.push({ id: target === 'text-photo' ? randomUUID() : target, type: target, content: structuredClone(types[target].defaults) });
    return null;
  }
  const index = sections.findIndex((item) => item.id === target);
  if (index < 0) return 'That section no longer exists. Reload the saved draft.';
  if (verb === 'remove') sections.splice(index, 1);
  else if (verb === 'up' || verb === 'down') {
    const destination = index + (verb === 'up' ? -1 : 1);
    if (destination >= 0 && destination < sections.length) [sections[index], sections[destination]] = [sections[destination], sections[index]];
  } else return 'Choose a valid section action.';
  return null;
}

module.exports = { initialSections, validateSections, applyAction };
