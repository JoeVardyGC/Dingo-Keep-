// Reading PDFs (pdf.js) and making them (pdf-lib). Both load only when a PDF is first needed.
import { h } from './ui.js';

const at = p => new URL('../vendor/' + p, import.meta.url).href;
let reader, maker;
const reading = () => (reader ||= import('../vendor/pdf.min.mjs').then(p => { p.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs'); return p; }).catch(e => { reader = null; throw e; }));
const making = () => (maker ||= import('../vendor/pdf-lib.esm.min.js').catch(e => { maker = null; throw e; }));
const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer());

/** One engine to go through many PDFs with: starting another for each is slow. destroy() it when done. */
export const engine = async () => new (await reading()).PDFWorker();
/** Opens a PDF to read; [password](wrong) is asked for its password. Call loadingTask.destroy() when done. */
export async function openPdf(blob, password, worker) {
  const { getDocument } = await reading();
  const task = getDocument({ data: await bytesOf(blob), cMapUrl: at('cmaps/'), cMapPacked: true, standardFontDataUrl: at('standard_fonts/'), wasmUrl: at('wasm/'), iccUrl: at('iccs/'), ...(worker ? { worker } : {}) });
  if (password) task.onPassword = async (answer, why) => { const word = await password(why === 2); if (word === null) task.destroy(); else answer(word); };
  return task.promise;
}
/** Page [n] (from 1) drawn [width] pixels wide. */
export async function drawPage(doc, n, width, canvas = h('canvas')) {
  const page = await doc.getPage(n), viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}
export async function pageText(doc, n) {
  const { items } = await (await doc.getPage(n)).getTextContent();
  return items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('').trim();
}
/** Page [n]'s words run together as findOn reads them, so what one finds the other does. */
export async function pageWords(doc, n) {
  const page = await doc.getPage(n), { items } = await page.getTextContent();
  page.cleanup();
  return items.map(i => (i.str || '') + (i.hasEOL ? ' ' : '')).join('');
}
/** Where [words] are on page [n], as shares of it. Words split between two pieces of text are found too. */
export async function findOn(doc, n, words) {
  const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), { items } = await page.getTextContent(), out = [];
  let text = ''; const bits = [];
  for (const i of items) { if (!i.str && !i.hasEOL) continue; bits.push({ i, from: text.length, to: text.length + (i.str || '').length }); text += (i.str || '') + (i.hasEOL ? ' ' : ''); }
  const low = text.toLowerCase();
  for (let at = low.indexOf(words); at >= 0 && low.length === text.length; at = low.indexOf(words, at + words.length)) {
    const b = bits.find(x => x.to > at);
    if (!b) break;
    const len = b.to - b.from, a = Math.max(0, at - b.from) / len, z = Math.min(len, at + words.length - b.from) / len, [p, q, , , x, y] = b.i.transform, size = Math.hypot(p, q) || 1, ux = p / size, uy = q / size, tall = b.i.height || size;
    const ends = [[a, -0.2], [z, -0.2], [a, 0.9], [z, 0.9]].map(([s, t]) => v.convertToViewportPoint(x + ux * b.i.width * s - uy * tall * t, y + uy * b.i.width * s + ux * tall * t)), xs = ends.map(e => e[0]), ys = ends.map(e => e[1]);
    out.push({ n, x: Math.min(...xs) / v.width, y: Math.min(...ys) / v.height, w: (Math.max(...xs) - Math.min(...xs)) / v.width, h: (Math.max(...ys) - Math.min(...ys)) / v.height });
  }
  return out;
}
/** Writes words behind a page's picture without showing them: [{ n (from 0), lines: [{ text, from, to, tall }] }], in the PDF's own points. */
export async function hideWords(blob, pages) {
  const L = await making(), doc = await edit(blob), font = await doc.embedFont(L.StandardFonts.Helvetica), can = s => { try { font.encodeText(s); return true; } catch { return false; } };
  for (const { n, lines } of pages) {
    const page = doc.getPage(n), name = page.node.newFontDictionary('DingoWords', font.ref), ops = [L.pushGraphicsState(), L.beginText(), L.setTextRenderingMode(L.TextRenderingMode.Invisible)];
    for (const { text, from, to, tall } of lines) {
      const s = can(text) ? text : [...text.normalize('NFD')].filter(can).join(''), dx = to[0] - from[0], dy = to[1] - from[1], long = Math.hypot(dx, dy), size = Math.max(2, tall * 0.8), w = s && font.widthOfTextAtSize(s, size);
      if (!w || !long) continue;
      const k = long / w, c = dx / long, z = dy / long;
      ops.push(L.setFontAndSize(name, size), L.setTextMatrix(c * k, z * k, -z, c, from[0], from[1]), L.showText(font.encodeText(s + ' ')));
    }
    page.pushOperators(...ops, L.endText(), L.popGraphicsState());
  }
  return save(doc);
}
export const toJpeg = (canvas, quality = 0.9) => new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));

async function edit(blob) {
  const { PDFDocument } = await making();
  try { return await PDFDocument.load(await bytesOf(blob)); } catch (e) { throw /encrypt/i.test(e.message) ? new Error('locked') : e; }
}
const save = async doc => new Blob([await doc.save()], { type: 'application/pdf' });
const A4 = [595.28, 841.89];
/** A JPEG or PNG filling a page of its own. */
async function addPicture(doc, blob, wide) {
  const bytes = await bytesOf(blob), img = await (blob.type === 'image/png' ? doc.embedPng(bytes) : doc.embedJpg(bytes));
  const width = wide || (img.width > img.height ? A4[1] : A4[0]), height = width * img.height / img.width;
  doc.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
}
/** PDFs and pictures (JPEG or PNG) one after another. */
export async function combine(blobs) {
  const doc = await (await making()).PDFDocument.create();
  for (const b of blobs) {
    if (b.type.startsWith('image/')) await addPicture(doc, b);
    else { const from = await edit(b); (await doc.copyPages(from, from.getPageIndices())).forEach(p => doc.addPage(p)); }
  }
  return save(doc);
}
/** The pages asked for, in that order: [{ n (from 0), turn (added degrees) }]. */
export async function rearrange(blob, pages) {
  const { PDFDocument, degrees } = await making(), from = await edit(blob), doc = await PDFDocument.create();
  (await doc.copyPages(from, pages.map(p => p.n))).forEach((p, i) => { if (pages[i].turn) p.setRotation(degrees((p.getRotation().angle + pages[i].turn) % 360)); doc.addPage(p); });
  return save(doc);
}
/** Trims every page: [cut] is the share taken off the top, right, bottom and left, as the page is seen. */
export async function trim(blob, cut) {
  const doc = await edit(blob);
  for (const p of doc.getPages()) {
    const k = ((p.getRotation().angle / 90) % 4 + 4) % 4, [t, r, b, l] = [0, 1, 2, 3].map(i => cut[(i + k) % 4]), box = p.getCropBox();
    p.setCropBox(box.x + box.width * l, box.y + box.height * b, box.width * (1 - l - r), box.height * (1 - t - b));
  }
  return save(doc);
}
/** Puts PNGs on pages: [{ page (from 0), png, x, y, w, h }], as shares of the page as it is seen. */
export async function stamp(blob, marks) {
  const { degrees } = await making(), doc = await edit(blob), seen = await openPdf(blob);
  for (const m of marks) {
    const page = doc.getPage(m.page), view = (await seen.getPage(m.page + 1)).getViewport({ scale: 1 }), img = await doc.embedPng(await bytesOf(m.png));
    const [x, y] = view.convertToPdfPoint(m.x * view.width, (m.y + m.h) * view.height);
    page.drawImage(img, { x, y, width: m.w * view.width, height: m.h * view.height, rotate: degrees(page.getRotation().angle) });
  }
  seen.loadingTask.destroy();
  return save(doc);
}
/** Every page redrawn as a JPEG about [side] pixels long. */
export async function shrinkPdf(blob, side, quality, step) {
  const { PDFDocument } = await making(), from = await openPdf(blob), doc = await PDFDocument.create();
  for (let n = 1; n <= from.numPages; n++) {
    step?.(n, from.numPages);
    const v = (await from.getPage(n)).getViewport({ scale: 1 });
    await addPicture(doc, await toJpeg(await drawPage(from, n, side * Math.min(1, v.width / v.height)), quality), v.width);
  }
  from.loadingTask.destroy();
  return save(doc);
}
/** Words as an A4 PDF. Letters the PDF's own fonts lack (ɛ, ɔ, Arabic …) are drawn as a picture of the page. */
export async function textToPdf(title, body) {
  const { PDFDocument, StandardFonts, rgb } = await making(), doc = await PDFDocument.create(), M = 56, W = A4[0] - M * 2;
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = body.replace(/\r/g, '').replace(/\t/g, '    ');
  let plain = true;
  try { regular.encodeText((title + text).replace(/\n/g, '')); } catch { plain = false; }
  const g = h('canvas').getContext('2d'), face = (b, s) => `${b ? 700 : 400} ${s}px Outfit, system-ui, sans-serif`;
  const width = (s, b, size) => { if (plain) return (b ? bold : regular).widthOfTextAtSize(s, size); g.font = face(b, size); return g.measureText(s).width; };
  const lines = [];
  const flow = (para, b, size, line) => {
    let now = '';
    for (const word of para.split(/(?<=\s)/)) {
      if (width(now + word.trimEnd(), b, size) <= W) { now += word; continue; }
      if (now) lines.push([now, b, size, line]);
      now = word;
      while (width(now, b, size) > W && now.length > 1) { let n = now.length; while (n > 1 && width(now.slice(0, n), b, size) > W) n--; lines.push([now.slice(0, n), b, size, line]); now = now.slice(n); }
    }
    lines.push([now, b, size, line]);
  };
  if (title) { flow(title, true, 22, 28); lines.push(['', false, 12, 10]); }
  for (const p of text.split('\n')) { const head = /^# /.test(p); flow(p.replace(/^# /, '').replace(/\*\*/g, ''), head, head ? 16 : 12, head ? 24 : 17); }
  const sheets = [[]]; let y = M;
  for (const l of lines) { if (y + l[3] > A4[1] - M) { sheets.push([]); y = M; } y += l[3]; sheets.at(-1).push([l, y]); }
  for (const sheet of sheets) {
    if (plain) { const p = doc.addPage(A4); for (const [[s, b, size], low] of sheet) if (s.trim()) p.drawText(s.trimEnd(), { x: M, y: A4[1] - low + size * 0.3, size, font: b ? bold : regular, color: rgb(0.09, 0.13, 0.2) }); continue; }
    const c = h('canvas', { width: Math.round(A4[0] * 2.5), height: Math.round(A4[1] * 2.5) }), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(2.5, 2.5); x.fillStyle = '#172033';
    for (const [[s, b, size], low] of sheet) { x.font = face(b, size); x.fillText(s, M, low - size * 0.3); }
    await addPicture(doc, await toJpeg(c), A4[0]);
  }
  return save(doc);
}
