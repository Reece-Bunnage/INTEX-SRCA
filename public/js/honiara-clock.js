// Keeps the footer's "Right now in Honiara" day and time up to date.
// The server prints the time when the page loads; this updates it every
// 30 seconds using Honiara's time zone, whatever the visitor's own zone is.
(function () {
  const clock = document.querySelector('[data-honiara-clock]');
  if (!clock || !window.Intl) return;
  const timeZone = clock.getAttribute('data-time-zone') || 'Pacific/Guadalcanal';
  const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone });
  const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  const update = () => {
    const now = new Date();
    clock.textContent = `${dayFormat.format(now)}, ${timeFormat.format(now).replace(' AM', ' am').replace(' PM', ' pm')}`;
  };
  update();
  setInterval(update, 30 * 1000);
}());
