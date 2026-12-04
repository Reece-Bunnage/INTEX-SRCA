/*
 * Inquiry form: show only the fields that apply. Each conditional section has
 * data-show-when="field:value,value" — the same rule the server uses when it
 * renders the form. Hidden sections are also disabled so they aren't sent.
 * Fields with data-required-when="field:value,value" are marked required
 * only for those answers (organization and role, for organizations).
 *
 * Without JavaScript the server shows the right sections after each submit.
 */

document.querySelectorAll('[data-inquiry-form]').forEach((form) => {
  const sections = [...form.querySelectorAll('[data-show-when]')];
  const conditional = [...form.querySelectorAll('[data-required-when]')];
  const matches = (rule) => {
    const [field, allowed] = rule.split(':');
    const control = form.elements[field];
    return Boolean(control) && allowed.split(',').includes(control.value);
  };

  const update = () => {
    sections.forEach((section) => {
      const show = matches(section.dataset.showWhen);
      section.hidden = !show;
      section.disabled = !show;
    });
    conditional.forEach((input) => {
      input.required = matches(input.dataset.requiredWhen);
    });
  };

  form.querySelectorAll('[data-controls-conditions]').forEach((control) => {
    control.addEventListener('change', update);
  });
  update();
});
