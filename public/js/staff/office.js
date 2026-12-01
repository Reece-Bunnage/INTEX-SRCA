// Native disclosure keeps office navigation usable without JavaScript.
const menu = document.querySelector('.office-menu');
if (menu) {
  const desktop = window.matchMedia('(min-width: 1100px)');
  const adaptMenu = () => { menu.open = desktop.matches; };
  adaptMenu();
  desktop.addEventListener('change', adaptMenu);
}
