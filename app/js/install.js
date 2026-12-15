// Installing from inside the app, where the browser offers it.
import { installed } from './device.js';
import { candy, dialog, h } from './ui.js';
let offer = null;
const tell = () => dispatchEvent(new Event('installable'));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; tell(); });
addEventListener('appinstalled', () => { offer = null; tell(); });
export const canInstall = () => !installed;
const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const HOW = apple ? ['Open this page in Safari.', 'Tap Share.', 'Tap Add to Home Screen.']
  : /Android/.test(ua) ? ['Open this page in Chrome.', 'Open the menu, the three dots at the top.', 'Tap Install app, or Add to Home screen.']
  : ['Open this page in Chrome or Edge.', 'Click the install icon at the end of the address bar.', 'If it isn’t there, Dingo may be installed already: look among your apps.'];
/** The browser's own installer where it offers one, the steps where it doesn't. */
export async function install() {
  const o = offer;
  if (!o) return dialog({ title: 'Install Dingo', name: 'smartphone', tint: candy.Sky, body: h('ol', { className: 'howto' }, HOW.map(t => h('li', {}, t))), yes: 'OK', no: null });
  offer = null; await o.prompt(); tell();
}
