// The Install button: the browser's own installer where it offers one, the steps where it doesn't.
let offer = null;
const button = document.querySelector('#install'), steps = document.querySelector('#steps');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });
addEventListener('appinstalled', () => { offer = null; });
const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const HOW = apple ? ['Open Dingo below, in Safari.', 'Tap Share.', 'Tap Add to Home Screen.']
  : /Android/.test(ua) ? ['Open Dingo below, in Chrome.', 'Tap Install Dingo on the first screen, or open the menu and tap Install app.']
  : ['Open Dingo below, in Chrome or Edge.', 'Click Install Dingo on the first screen, or the install icon at the end of the address bar.'];
steps.querySelector('ol').replaceChildren(...HOW.map(t => Object.assign(document.createElement('li'), { textContent: t })));
button.addEventListener('click', async e => {
  e.preventDefault();
  if (!offer) return steps.showModal();
  const o = offer; offer = null;
  await o.prompt();
});
steps.querySelector('button').addEventListener('click', () => steps.close());
steps.addEventListener('click', e => { if (e.target === steps) steps.close(); });
