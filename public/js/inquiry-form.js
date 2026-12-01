/*
 * Inquiry form: show only the fields that apply. Each conditional section has
 * data-show-when="field:value,value" — the same rule the server uses when it
 * renders the form. Hidden sections are also disabled so they aren't sent.
 *
 * Without JavaScript the server shows the right sections after each submit.
 */

document.querySelectorAll('[data-inquiry-form]').forEach((form) => {
  const sections = [...form.querySelectorAll('[data-show-when]')];

  const update = () => {
    sections.forEach((section) => {
      const [field, allowed] = section.dataset.showWhen.split(':');
      const control = form.elements[field];
      const show = Boolean(control) && allowed.split(',').includes(control.value);
      section.hidden = !show;
      section.disabled = !show;
    });
  };

  form.querySelectorAll('[data-controls-conditions]').forEach((control) => {
    control.addEventListener('change', update);
  });
  update();
});
