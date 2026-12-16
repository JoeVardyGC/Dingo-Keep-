// App lock: this device's own fingerprint, face or PIN, asked for through the browser. It hides what is
// on the screen from someone holding the device; what protects the notes themselves is the Google account.
import { S, signOut, unsaved } from './store.js';
import { dialog, h, icon, pill, prefs, toast } from './ui.js';

const KEY = 'dingo.lock', away = 60_000;
const read = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const lockOn = () => !!read();
const random = n => crypto.getRandomValues(new Uint8Array(n));
const toText = b => btoa(String.fromCharCode(...new Uint8Array(b))), toBytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const ask = () => navigator.credentials.get({ publicKey: { challenge: random(32), allowCredentials: [{ type: 'public-key', id: toBytes(read()), transports: ['internal'] }], userVerification: 'required', timeout: 60_000 } });

export async function setLock(on) {
  try {
    if (!on) { await ask(); localStorage.removeItem(KEY); return toast('App lock is off'); }
    if (!await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()) return toast('Set up a fingerprint, face or PIN on this device first.');
    const made = await navigator.credentials.create({ publicKey: { challenge: random(32), rp: { name: 'Dingo' }, user: { id: random(16), name: 'App lock', displayName: 'Dingo app lock' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60_000 } });
    localStorage.setItem(KEY, toText(made.rawId)); toast('App lock is on');
  } catch { toast(on ? 'App lock wasn’t turned on.' : 'App lock is still on.'); }
}
let cover = null, left = 0;
/** The lock wears the desk's own wallpaper. */
function dress() {
  const wall = document.getElementById('wall'), root = document.documentElement, page = root.dataset.page;
  if (!cover || !wall) return;
  root.dataset.page = 'desk'; cover.style.background = getComputedStyle(wall).background;
  if (page) root.dataset.page = page; else delete root.dataset.page;
}
addEventListener('look', () => setTimeout(dress)); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(dress));
export function lockNow() {
  if (!lockOn() || !S.account || cover) return;
  const open = async () => { try { await ask(); cover.close(); cover.remove(); cover = null; } catch { line.textContent = 'That didn’t work. Try again.'; } };
  const line = h('p', {}, 'Use your fingerprint, face or device PIN.');
  // signing out clears this device's copy, so changes not yet in Drive would go with it
  const leave = () => (unsaved() ? dialog({ title: 'Sign out of Google?', name: 'cloud', danger: true, yes: 'Sign out', body: 'Your latest changes haven’t reached Google Drive. Signing out now loses them.', go: signOut }) : signOut());
  cover = h('dialog', { className: 'locked', oncancel: e => e.preventDefault(), onkeydown: e => { if (e.key === 'Escape') e.preventDefault(); } }, h('span', { className: 'mark', role: 'img', ariaLabel: 'Dingo' }), h('div', { className: 'lockcard glass' }, h('button', { className: 'keyhole', ariaLabel: 'Unlock', onclick: open }, icon('lock', 30)), h('h2', {}, prefs.name ? `Welcome back, ${prefs.name}` : 'Welcome back'), line, pill('Unlock', open, { tint: '#EEF27E' }), h('button', { className: 'textbutton', onclick: leave }, 'Sign out instead')));
  document.body.append(cover); dress(); cover.tabIndex = -1; cover.showModal(); cover.focus(); open();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') left = Date.now(); else if (left && Date.now() - left > away) lockNow(); });
