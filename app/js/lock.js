// App lock: this device's own fingerprint, face or PIN, asked for through the browser. It hides what is
// on the screen from someone holding the device; what protects the notes themselves is the Google account.
import { S, signOut } from './store.js';
import { candy, h, icon, pill, toast } from './ui.js';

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
export function lockNow() {
  if (!lockOn() || !S.account || cover) return;
  const open = async () => { try { await ask(); cover.close(); cover.remove(); cover = null; } catch { line.textContent = 'That didn’t work. Try again.'; } };
  const line = h('p', {}, 'Use your fingerprint, face or device PIN.');
  cover = h('dialog', { className: 'locked', oncancel: e => e.preventDefault(), onkeydown: e => { if (e.key === 'Escape') e.preventDefault(); } }, h('span', { className: 'mark' }), icon('lock', 34), h('h2', {}, 'Dingo is locked'), line, pill('Unlock', open, { tint: candy.Sky }), h('button', { className: 'textbutton', onclick: signOut }, 'Sign out instead'));
  document.body.append(cover); cover.showModal(); open();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') left = Date.now(); else if (left && Date.now() - left > away) lockNow(); });
