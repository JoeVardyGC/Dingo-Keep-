// Reading the words on scanned pages, on this device: Tesseract looks at each page as a picture, and what
// it finds is written into the PDF unseen, behind the picture. So search, find, read aloud and any other
// PDF app see words. English; the engine and its words come down (about 7 MB) the first time only.
import { blobOf, changeFile, fileOf, keepMedia } from './store.js';
import { drawPage, hideWords, openPdf, pageWords } from './pdf.js';

const at = p => new URL('../vendor/ocr/' + p, import.meta.url).href;
async function reader() {
  const { default: T } = await import('../vendor/ocr/tesseract.esm.min.js');
  return T.createWorker('eng', 1, { workerPath: at('worker.min.js'), corePath: at('').replace(/\/$/, ''), langPath: at('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none', errorHandler: () => {} });
}
/** The same PDF with its words in it, and how many there are. Pages that have words already are left as they are. */
export async function readPages(blob, step, password) {
  const doc = await openPdf(blob, password), pages = []; let one, many = 0;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if ((await pageWords(doc, n)).trim().length > 8) continue;
      step?.(n, doc.numPages); one ||= await reader();
      const page = await doc.getPage(n), size = page.getViewport({ scale: 1 }), width = Math.round(Math.min(2000, 2600 * size.width / size.height)), canvas = await drawPage(doc, n, width);
      const { data } = await one.recognize(canvas, {}, { text: true, blocks: true }), view = page.getViewport({ scale: width / size.width }), lines = [];
      for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
        const words = l.words.filter(w => w.text.trim() && w.confidence > 35), base = l.baseline, slope = base.x1 > base.x0 ? (base.y1 - base.y0) / (base.x1 - base.x0) : 0, y = x => base.y0 + (x - base.x0) * slope;
        if (words.length) { const from = words[0].bbox.x0, to = words.at(-1).bbox.x1; lines.push({ text: words.map(w => w.text).join(' '), from: view.convertToPdfPoint(from, y(from)), to: view.convertToPdfPoint(to, y(to)), tall: (l.bbox.y1 - l.bbox.y0) / view.scale }); }
        many += words.length;
      }
      canvas.width = 0; if (lines.length) pages.push({ n: n - 1, lines });
    }
  } finally { one?.terminate(); doc.loadingTask.destroy(); }
  return { blob: many ? await hideWords(blob, pages) : blob, many };
}
/** Reads file [id] and keeps it with its words, unless it was deleted or changed in the meantime. */
export async function readFile(id, step, password) {
  const f = fileOf(id), was = f.media, { blob, many } = await readPages(await blobOf(was), step, password);
  if (!many || fileOf(id)?.media !== was) return many;
  changeFile(id, { media: keepMedia(blob, 'pdf'), size: blob.size });
  return many;
}
