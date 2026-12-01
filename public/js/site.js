/*
 * Site-wide enhancements. Everything here is optional: pages work without JS.
 */

// After a failed form submit, move focus to the error summary so keyboard and
// screen-reader users hear what went wrong, and make its links focus the field.
const errorSummary = document.getElementById('error-summary');

if (errorSummary) {
  errorSummary.focus();

  errorSummary.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const target = document.querySelector(link.getAttribute('href'));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ block: 'center' });
    target.focus({ preventScroll: true });
  });
}

// Impact map: highlight the marker that matches the project in the URL hash.
const markers = document.querySelectorAll('.map-marker');

if (markers.length) {
  const syncMarkers = () => {
    markers.forEach((marker) => {
      marker.classList.toggle('is-active', marker.getAttribute('href') === window.location.hash);
    });
  };
  window.addEventListener('hashchange', syncMarkers);
  syncMarkers();
}
