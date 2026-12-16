// The installed app's own copy of the notes, so it opens at once and without internet. A browser tab
// never reads or writes one: the computer may be somebody else's. Drive stays the real home.
import { merge } from './sync.js';

export const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)').matches || navigator.standalone === true;
let opening = null;
const open = () => (opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('dingo', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('media'); };
  r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error);
})).catch(e => { opening = null; throw e; });
/** Runs [work] in one transaction; resolves with what [work] passed to its callback once it's on disk. */
async function tx(stores, mode, work) {
  const db = await open();
  return new Promise((ok, no) => { let out; const t = db.transaction(stores, mode); t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error); work(t, v => { out = v; }); });
}

export const readCopy = () => tx(['kv'], 'readonly', (t, done) => { const r = t.objectStore('kv').get('copy'); r.onsuccess = () => done(r.result); });
/** Saves the notes. Another open window may have saved its own, so the two are joined, as with Drive. */
export const keepCopy = (account, lib, dirty) => tx(['kv'], 'readwrite', t => {
  const kv = t.objectStore('kv'), r = kv.get('copy');
  r.onsuccess = () => kv.put({ account, dirty, lib: r.result?.account === account ? merge(r.result.lib, lib) : lib }, 'copy');
});
/** A picture, recording or file. [fresh]: it hasn't reached Drive yet. */
export const putMedia = (name, blob, fresh) => tx(['media'], 'readwrite', t => { t.objectStore('media').put({ blob, fresh }, name); });
export const readMedia = name => tx(['media'], 'readonly', (t, done) => { const r = t.objectStore('media').get(name); r.onsuccess = () => done(r.result?.blob); });
export const mediaHeld = () => tx(['media'], 'readonly', (t, done) => { const r = t.objectStore('media').getAllKeys(); r.onsuccess = () => done(r.result); });
export const freshMedia = () => tx(['media'], 'readonly', (t, done) => { const out = []; done(out); const r = t.objectStore('media').openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (c.value.fresh) out.push([c.key, c.value.blob]); c.continue(); }; });
export const dropMedia = names => tx(['media'], 'readwrite', t => { for (const n of names) t.objectStore('media').delete(n); });
/** The words in a PDF, page by page, so it's read only once. */
export const keepText = (name, pages) => tx(['kv'], 'readwrite', t => { t.objectStore('kv').put(pages, 'text:' + name); });
export const readText = name => tx(['kv'], 'readonly', (t, done) => { const r = t.objectStore('kv').get('text:' + name); r.onsuccess = () => done(r.result); });
/** Lets go of the words of files that are no more. */
export const tidyText = names => tx(['kv'], 'readwrite', t => { const kv = t.objectStore('kv'), r = kv.getAllKeys(); r.onsuccess = () => { for (const k of r.result) if (k.startsWith('text:') && !names.has(k.slice(5))) kv.delete(k); }; });
/** Google's pass for this folder, good for an hour: reopening the app within it needs no sign-in. */
export const keepPass = pass => tx(['kv'], 'readwrite', t => { pass ? t.objectStore('kv').put(pass, 'pass') : t.objectStore('kv').delete('pass'); });
export const readPass = () => tx(['kv'], 'readonly', (t, done) => { const r = t.objectStore('kv').get('pass'); r.onsuccess = () => done(r.result); });
/** Nothing of theirs stays once they sign out. */
export const wipe = () => tx(['kv', 'media'], 'readwrite', t => { t.objectStore('kv').clear(); t.objectStore('media').clear(); });
