/*
 * Prototype controls (outside the product) and small shared staff helpers.
 */

// Forms that need a check first: <form data-confirm="Question?">
document.addEventListener('submit', (event) => {
  const question = event.target.closest('form[data-confirm]')?.dataset.confirm;
  if (question && !window.confirm(question)) event.preventDefault();
});

// Field worker simulation toggles (only on /work pages).
const simControls = document.querySelector('[data-sim-controls]');
if (simControls) {
  const store = await import('../work/store.js');
  const boxes = simControls.querySelectorAll('[data-sim]');
  const refresh = () => {
    const settings = store.sim();
    boxes.forEach((box) => { box.checked = Boolean(settings[box.dataset.sim]); });
  };
  boxes.forEach((box) => box.addEventListener('change', () => store.setSim({ [box.dataset.sim]: box.checked })));
  window.addEventListener('sim-change', refresh);
  refresh();

  simControls.querySelector('[data-sim-action="clear-phone"]')?.addEventListener('click', async () => {
    if (!window.confirm('Delete every record and photo saved on this phone? Records already sent to the office are kept there.')) return;
    await store.clearPhone();
    window.location.assign('/work');
  });
}
