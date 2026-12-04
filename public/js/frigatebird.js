// The frigatebird perched on the header branch. When the cursor moves over it
// (or it is focused or tapped), it hops and says its saying(s) from
// data-sayings in views/partials/frigatebird.ejs, one per visit, in turn.
// Right now that is just "Welcome to the Happy Isles!".
(function () {
  document.querySelectorAll('[data-frigatebird]').forEach((perch) => {
    const bird = perch.querySelector('button');
    const bubble = perch.querySelector('[data-frigatebird-bubble]');
    let sayings = [];
    try { sayings = JSON.parse(bird.getAttribute('data-sayings') || '[]'); } catch { return; }
    if (!sayings.length) return;
    let next = 0;
    let hideTimer;

    const say = () => {
      const saying = sayings[next];
      next = (next + 1) % sayings.length; // the next hover shows the next saying
      bubble.textContent = '';
      const strong = document.createElement('strong');
      strong.textContent = saying.text;
      bubble.append(strong);
      if (saying.english) {
        const english = document.createElement('span');
        english.className = 'frigatebird__english'; // shown on its own line, under the Pijin
        english.textContent = saying.english;
        bubble.append(english);
      }
      bubble.hidden = false;
      perch.classList.remove('is-hopping');
      void perch.offsetWidth; // restart the little hop animation
      perch.classList.add('is-hopping');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { bubble.hidden = true; }, 4000);
    };

    // The words show only while the cursor is on the bird (or it has keyboard
    // focus), and disappear the moment it moves away.
    const hide = () => { clearTimeout(hideTimer); bubble.hidden = true; };
    bird.addEventListener('mouseenter', () => { say(); clearTimeout(hideTimer); });
    bird.addEventListener('mouseleave', hide);
    bird.addEventListener('focus', () => { say(); clearTimeout(hideTimer); });
    bird.addEventListener('blur', hide);
    // Phones have no hover: a tap shows the saying for 4 seconds instead.
    bird.addEventListener('click', (event) => { if (event.detail !== 0 && !window.matchMedia('(hover: hover)').matches) say(); });
  });
}());
