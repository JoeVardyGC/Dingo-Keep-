// What other apps share to Dingo (the service worker sets it aside): words and links become a note,
// photos a photo note, and anything else goes to Files.
import { add, addFile, S } from './store.js';
import { go } from './nav.js';
import { addPhotos } from './desk.js';
import { count, toast } from './ui.js';

/** PDFs opened with Dingo from the computer's own file manager. They wait here until someone is signed in. */
let waiting = [];
export function takeOpened() {
  if (!S.account || !waiting.length) return;
  const files = waiting; waiting = [];
  let last = null;
  for (const x of files) {
    if (x.size > 200e6) { toast(`“${x.name}” is over 200 MB, too big to keep.`); continue; }
    // the same file opened again is not kept twice
    last = S.lib.files.find(f => f.name === x.name && f.size === x.size) || addFile(x, x.name);
  }
  if (last) go({ file: last.id, find: null });
}
window.launchQueue?.setConsumer(async p => {
  try { for (const f of p.files || []) waiting.push(await f.getFile()); takeOpened(); } catch (e) { console.warn('Opened:', e?.message); toast('That file couldn’t be opened.'); }
});
let busy = false;
export async function takeShared() {
  if (busy || !S.account || !window.caches || !await caches.has('shared-dingo')) return;
  busy = true;
  try {
    const c = await caches.open('shared-dingo');
    for (const key of (await c.keys()).filter(k => /\/shared\/\d+$/.test(k.url))) {
      const held = await c.match(key), all = held && await held.json();
      if (!all) continue;
      const files = [];
      for (const f of all.files) { const r = await c.match('shared/' + f.at); if (r) { const b = await r.blob(); files.push(new File([b], f.name || 'Shared file', { type: b.type })); } }
      // taken out first: something that can't be opened mustn't come back at every start
      await c.delete(key); for (const f of all.files) await c.delete('shared/' + f.at);
      const photos = files.filter(f => /^image\//.test(f.type)), rest = files.filter(f => !photos.includes(f)), words = [all.text, all.url && !all.text.includes(all.url) ? all.url : ''].filter(Boolean).join('\n');
      let last = null;
      for (const f of rest) last = { file: addFile(f, f.name).id };
      if (photos.length || words || (all.title && !rest.length)) { const n = add('Text', { title: all.title, body: words }); await addPhotos(n.id, photos); last = { note: n.id }; }
      if (last) { go(last); toast(rest.length > 1 ? `${count(rest.length, 'file', 'files')} saved in Dingo` : 'Saved in Dingo'); }
    }
  } catch (e) { console.warn('Shared:', e?.message); toast('What you shared couldn’t be opened.'); } finally { busy = false; }
}
