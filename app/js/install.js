// Installing from inside the app, where the browser offers it.
import { installed } from './device.js';
let offer = null;
const tell = () => dispatchEvent(new Event('installable'));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; tell(); });
addEventListener('appinstalled', () => { offer = null; tell(); });
export const canInstall = () => !installed && !!offer;
export async function install() { const o = offer; if (!o) return; offer = null; await o.prompt(); tell(); }
