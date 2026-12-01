/*
 * Donate / Get Involved: choosing a support card opens the inquiry form with
 * that option pre-selected, without a page reload.
 *
 * Without JavaScript the cards are plain links (?type=financial#inquiry) and
 * the server renders the same state, so this file is only an enhancement.
 */

const cards = document.querySelectorAll('[data-support-card]');
const inquirySection = document.getElementById('inquiry');
const typeInput = document.querySelector('[data-support-type-input]');

if (cards.length && inquirySection && typeInput) {
  const selectedTitle = document.querySelector('[data-selected-title]');
  const selectedIntro = document.querySelector('[data-selected-intro]');
  const choosePrompt = document.querySelector('[data-choose-prompt]');
  const heading = document.getElementById('inquiry-title');
  const conditionalFieldsets = document.querySelectorAll('[data-support-fields]');

  const selectOption = (card) => {
    const type = card.dataset.supportCard;

    cards.forEach((other) => {
      const isSelected = other === card;
      other.classList.toggle('is-selected', isSelected);
      if (isSelected) other.setAttribute('aria-current', 'true');
      else other.removeAttribute('aria-current');
      other.querySelector('[data-card-cta]').textContent = isSelected ? 'Selected' : 'Choose this option';
    });

    typeInput.value = type;
    selectedTitle.textContent = card.dataset.title;
    selectedIntro.textContent = card.dataset.intro;

    // Show only the fields for this option. Disabled fieldsets aren't submitted.
    conditionalFieldsets.forEach((fieldset) => {
      const applies = fieldset.dataset.supportFields.split(' ').includes(type);
      fieldset.hidden = !applies;
      fieldset.disabled = !applies;
    });

    inquirySection.hidden = false;
    if (choosePrompt) choosePrompt.hidden = true;

    history.replaceState(null, '', `?type=${encodeURIComponent(type)}#inquiry`);
    heading.scrollIntoView({ block: 'start' });
    heading.focus({ preventScroll: true });
  };

  cards.forEach((card) => {
    card.addEventListener('click', (event) => {
      event.preventDefault();
      selectOption(card);
    });
  });
}
