// Words inside PDFs. Each PDF is read once, newest first, while someone is searching; the installed app
// keeps the words with its copy of the notes, a browser tab only until it's closed.
import { bytes, installed, whyNot } from './store.js';
import { keepText, readText } from './device.js';

const BIG = 60e6;
/** media name → { pages, low } once read; pages is empty for a scan, or a PDF locked with a password. */
const read = new Map(), later = new Set();
let wanted = false, busy = false, list = () => [], left = 0, all = 0, told = 0;
const tell = now => { if (!now && Date.now() - told < 350) return; told = Date.now(); dispatchEvent(new Event('inside')); };
const keep = (name, pages) => read.set(name, { pages, low: pages.map(p => p.toLowerCase()) });

/** Starts (or, with nothing typed, stops) going through what [files] gives. */
export function lookInside(words, files) {
  const on = words.trim().length > 1;
  if (on && !wanted) later.clear();
  wanted = on; list = files;
  if (on) run();
}
async function run() {
  if (busy) return;
  busy = true;
  let one = null;
  try {
    for (;;) {
      const files = list(), f = wanted && files.find(x => !read.has(x.media) && !later.has(x.media));
      all = files.length; left = files.filter(x => !read.has(x.media) && !later.has(x.media)).length;
      if (!f) break;
      tell();
      try {
        const held = installed && await readText(f.media).catch(() => null);
        if (held) { keep(f.media, held); continue; }
        if (f.size > BIG) throw new Error('big');
        const pdf = await import('./pdf.js');
        const pages = await wordsIn(pdf, await bytes(f.media), one ||= await pdf.engine());
        if (!pages) return;
        keep(f.media, pages);
        if (installed) keepText(f.media, pages).catch(() => {});
      } catch (e) {
        // locked or broken stays so; one that couldn't be fetched is tried again at the next search
        if (/Password|InvalidPDF|FormatError/.test(e?.name)) keep(f.media, []); else { later.add(f.media); console.warn('Search:', e?.message || whyNot(e)); }
      }
    }
  } finally { busy = false; one?.destroy(); tell(true); if (wanted && list().some(x => !read.has(x.media) && !later.has(x.media))) setTimeout(run); }
}
async function wordsIn(pdf, blob, one) {
  const doc = await pdf.openPdf(blob, null, one), out = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) { if (!wanted) return null; out.push(await pdf.pageWords(doc, n)); }
  } finally { doc.loadingTask.destroy(); }
  return out.some(p => p.trim()) ? out : [];
}
/** Where [words] first are in this PDF, with a little of what's around them; null if they aren't. */
export function within(f, words) {
  const q = words.trim().toLowerCase(), r = q.length > 1 && read.get(f.media);
  if (!r) return null;
  const n = r.low.findIndex(p => p.includes(q));
  if (n < 0) return null;
  const text = r.pages[n], same = text.length === r.low[n].length, at = same ? r.low[n].indexOf(q) : 0, from = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 24)) + 1), tidy = s => s.replace(/\s+/g, ' ');
  const end = at + q.length, rest = tidy(text.length > end + 60 ? text.slice(end, end + 60).replace(/\S*$/, '').trimEnd() + '…' : text.slice(end));
  return { page: n + 1, before: same ? (from ? '…' : '') + tidy(text.slice(from, at)) : '', match: same ? tidy(text.slice(at, at + q.length)) : words.trim(), after: same ? rest : '' };
}
/** What to say under the search box: how far it has got, and what it couldn't look into. */
export function progress() {
  if (!wanted) return '';
  if (left && busy) return `Looking inside your PDFs: ${all - left} of ${all}`;
  const files = list(), blank = files.filter(f => read.get(f.media)?.pages.length === 0).length, away = files.filter(f => later.has(f.media)).length, pdfs = n => (n === 1 ? '1 PDF' : `${n} PDFs`);
  return [blank && `${pdfs(blank)} ${blank === 1 ? 'is a scan or locked' : 'are scans or locked'}, so only ${blank === 1 ? 'its name' : 'their names'} can be searched. For a scan, choose Make searchable in its menu.`, away && `${pdfs(away)} couldn’t be opened just now.`].filter(Boolean).join(' ');
}
