// University projects score sheet: adds up the 1-4 scores as staff choose
// them. The form submits normally to save the review, including without JS.
document.querySelectorAll('[data-rubric]').forEach((sheet) => {
  const total = sheet.querySelector('[data-rubric-total]');
  const update = () => {
    let sum = 0;
    sheet.querySelectorAll('input[type="radio"]:checked').forEach((input) => { sum += Number(input.value) || 0; });
    if (total) total.textContent = String(sum);
  };
  sheet.addEventListener('change', update);
  sheet.addEventListener('reset', () => setTimeout(update, 0));
  update();
});
