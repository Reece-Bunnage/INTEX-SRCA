// "Copy email address" buttons: copy the address in data-copy and confirm it.
// The buttons stay hidden unless this script runs, so the page still works without it.
(function () {
  document.querySelectorAll('[data-copy]').forEach((button) => {
    const status = document.getElementById(button.getAttribute('aria-describedby'));
    const label = button.querySelector('[data-copy-label]');
    const original = label ? label.textContent : '';
    button.hidden = false;

    button.addEventListener('click', async () => {
      const text = button.getAttribute('data-copy');
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (error) {
        // Older browsers: copy from a temporary text field.
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.position = 'absolute';
        field.style.left = '-9999px';
        document.body.appendChild(field);
        field.select();
        try { copied = document.execCommand('copy'); } catch (e) { copied = false; }
        field.remove();
      }
      if (label) label.textContent = copied ? 'Copied!' : original;
      if (status) status.textContent = copied ? `Copied ${text}` : `Couldn’t copy. The address is ${text}`;
      setTimeout(() => { if (label) label.textContent = original; }, 2500);
    });
  });
})();
