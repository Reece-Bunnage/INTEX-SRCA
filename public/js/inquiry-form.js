/*
 * Inquiry form: show only the fields that apply. Each conditional section has
 * data-show-when="field:value,value" — the same rule the server uses when it
 * renders the form. Semicolons combine conditions that must all match.
 * Hidden sections are also disabled so they aren't sent.
 * Fields with data-required-when="field:value,value" are marked required
 * only for those answers (organization and role, for organizations).
 *
 * Without JavaScript the server shows the right sections after each submit.
 */

document.querySelectorAll('[data-inquiry-form]').forEach((form) => {
  const sections = [...form.querySelectorAll('[data-show-when]')];
  const conditional = [...form.querySelectorAll('[data-required-when]')];
  const matches = (rule) => {
    return rule.split(';').every((condition) => {
      const [field, allowed] = condition.split(':');
      const control = form.elements[field];
      return Boolean(control) && allowed.split(',').includes(control.value);
    });
  };

  const clearHiddenErrors = (section) => {
    section.querySelectorAll('input, select, textarea').forEach((input) => {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      const errorId = `${input.id}-error`;
      const descriptions = (input.getAttribute('aria-describedby') || '').split(' ')
        .filter((id) => id && id !== errorId);
      if (descriptions.length) input.setAttribute('aria-describedby', descriptions.join(' '));
      else input.removeAttribute('aria-describedby');
      form.querySelector(`[id="${errorId}"]`)?.remove();
      form.querySelector(`.error-summary a[href="#${input.id}"]`)?.closest('li')?.remove();
    });
  };

  const update = () => {
    sections.forEach((section) => {
      const show = matches(section.dataset.showWhen);
      section.hidden = !show;
      section.disabled = !show;
      if (!show) clearHiddenErrors(section);
    });
    conditional.forEach((input) => {
      input.required = matches(input.dataset.requiredWhen);
    });
    const summary = form.querySelector('.error-summary');
    if (summary && !summary.querySelector('li')) summary.remove();
  };

  form.querySelectorAll('[data-controls-conditions]').forEach((control) => {
    control.addEventListener('change', update);
  });
  update();
});
