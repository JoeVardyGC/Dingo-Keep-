// The library as a ZIP: notes as Markdown, mind maps as OPML, and every recording, picture and file.
import { blobOf, folderOf, locked, S } from './store.js';
import { titleOf } from './ui.js';
import { opml, readMap } from './mind.js';

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = b => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Stored, not squeezed: pictures, sound and PDFs are small already. [entries]: [name, Uint8Array]. */
export function zip(entries) {
  const enc = new TextEncoder(), out = [], list = []; let at = 0;
  const head = (size, fields) => { const v = new DataView(new ArrayBuffer(size)); let o = 0; for (const [n, x] of fields) { if (n === 4) v.setUint32(o, x, true); else v.setUint16(o, x, true); o += n; } return new Uint8Array(v.buffer); };
  for (const [name, data] of entries) {
    const n = enc.encode(name), same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    out.push(head(30, [[4, 0x04034b50], ...same]), n, data);
    list.push(head(46, [[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += 30 + n.length + data.length;
  }
  const size = list.reduce((s, x) => s + x.length, 0);
  return new Blob([...out, ...list, head(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, at], [2, 0]])], { type: 'application/zip' });
}
export async function library(say = () => {}) {
  const enc = new TextEncoder(), entries = [], used = new Set(); let missing = 0;
  const safe = s => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80) || 'Untitled';
  const put = (dir, name, data) => { const [, stem, ext] = name.match(/^(.*?)(\.[a-z0-9]{1,8})?$/i); let path = `${dir}/${safe(stem)}${ext || ''}`; for (let i = 2; used.has(path.toLowerCase()); i++) path = `${dir}/${safe(stem)} ${i}${ext || ''}`; used.add(path.toLowerCase()); entries.push([path, data]); return path; };
  const media = async (dir, name, as) => { try { return put(dir, as, new Uint8Array(await (await blobOf(name)).arrayBuffer())); } catch { missing++; return ''; } };
  const place = x => (x.folder && folderOf(x.folder) ? safe(folderOf(x.folder).name) : 'Home');
  const notes = S.lib.notes.filter(n => !locked(n));
  let i = 0;
  for (const n of notes) {
    say(`Note ${++i} of ${notes.length}`);
    const title = titleOf(n), dir = `Notes/${place(n)}`;
    if (n.kind === 'Voice') { await media(dir, n.audio, `${title}.${n.audio.split('.').pop()}`); continue; }
    if (n.kind === 'Map') { put(dir, title + '.opml', enc.encode(opml(readMap(n.map)))); continue; }
    const pics = [];
    for (const [k, p] of (n.images || []).entries()) { const path = await media(`${dir}/Pictures`, p, `${title} ${k + 1}.${p.split('.').pop()}`); if (path) pics.push(`![](<Pictures/${path.split('/').pop()}>)`); }
    put(dir, title + '.md', enc.encode([`# ${title}`, '', n.body || '', ...(n.items || []).filter(x => x.text.trim()).map(x => `- [${x.done ? 'x' : ' '}] ${x.text}`), '', ...pics].join('\n').trim() + '\n'));
  }
  i = 0;
  for (const f of S.lib.files) { say(`File ${++i} of ${S.lib.files.length}`); await media(`Files/${place(f)}`, f.media, f.name); }
  return { zip: zip(entries), missing };
}
