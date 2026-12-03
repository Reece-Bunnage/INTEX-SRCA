// University projects score sheet: adds up the 1-4 scores as staff choose
// them. Nothing is sent to the server.
document.querySelectorAll('[data-rubric]').forEach((sheet) => {
  const total = sheet.querySelector('[data-rubric-total]');
  const update = () => {
    let sum = 0;
    sheet.querySelectorAll('input[type="radio"]:checked').forEach((input) => { sum += Number(input.value) || 0; });
    if (total) total.textContent = String(sum);
  };
  sheet.addEventListener('change', update);
  sheet.addEventListener('reset', () => setTimeout(update, 0));
  // Pressing Enter in a text box must not reload the page and lose the scores.
  sheet.addEventListener('submit', (event) => event.preventDefault());
  update();
});
