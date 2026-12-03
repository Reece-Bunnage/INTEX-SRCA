/*
 * Shared confirmation prompts for staff forms.
 */

// Forms that need a check first: <form data-confirm="Question?">
document.addEventListener('submit', (event) => {
  const question = event.target.closest('form[data-confirm]')?.dataset.confirm;
  if (question && !window.confirm(question)) event.preventDefault();
});
