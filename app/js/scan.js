// The camera's two jobs: scanning paper into a PDF, and reading (or making) QR codes.
import { add, tried } from './store.js';
import { keep } from './files.js';
import { readNew } from './tools.js';
import { candy, circle, dialog, h, icon, pickFiles, pill, saveBlob, toast } from './ui.js';
import { go } from './nav.js';
import { combine, toJpeg } from './pdf.js';
import { room, today } from './tools.js';

/** The back camera in a video, or the reason it can't be had. */
async function camera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
  if (!video.wanted) { stream.getTracks().forEach(t => t.stop()); return; }
  video.srcObject = stream; await video.play().catch(() => {});
}
const lens = () => Object.assign(h('video', { className: 'lens', muted: true, playsInline: true, ariaLabel: 'Camera' }), { wanted: true });
const off = video => { video.wanted = false; video.srcObject?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
const why = e => (e.name === 'NotAllowedError' ? 'Dingo can’t use the camera. Allow it in your browser’s settings for this site, or choose a photo.' : 'No camera was found on this device. Choose a photo instead.');
/** A picture or video frame on a canvas at most [max] px a side. */
function still(source, w, tall, max = 2400) {
  const k = Math.min(1, max / Math.max(w, tall)), c = h('canvas', { width: Math.round(w * k), height: Math.round(tall * k) });
  c.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, c.width, c.height);
  return c;
}

// ---- paper -------------------------------------------------------------------------------------------
/** What turns the square (0..1) into the four [corners], clockwise from the top left. */
function square([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
  return (u, v) => { const w = g * u + k * v + 1; return [((x1 - x0 + g * x1) * u + (x3 - x0 + k * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + k * y3) * v + y0) / w]; };
}
/** The paper between the [corners] (shares of the photo), laid flat. */
export function flatten(photo, corners) {
  const p = corners.map(([x, y]) => [x * (photo.width - 1), y * (photo.height - 1)]), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const w = Math.max(40, Math.round(Math.max(far(p[0], p[1]), far(p[3], p[2])))), tall = Math.max(40, Math.round(Math.max(far(p[0], p[3]), far(p[1], p[2])))), at = square(p);
  const from = photo.getContext('2d').getImageData(0, 0, photo.width, photo.height).data, W = photo.width, H = photo.height, c = h('canvas', { width: w, height: tall }), g = c.getContext('2d', { willReadFrequently: true }), out = g.createImageData(w, tall), to = out.data;
  for (let y = 0, o = 0; y < tall; y++) for (let x = 0; x < w; x++, o += 4) {
    const [sx, sy] = at(x / (w - 1), y / (tall - 1)), ix = Math.min(W - 2, Math.max(0, sx | 0)), iy = Math.min(H - 2, Math.max(0, sy | 0)), fx = Math.min(1, Math.max(0, sx - ix)), fy = Math.min(1, Math.max(0, sy - iy)), i = (iy * W + ix) * 4;
    for (let k = 0; k < 3; k++) to[o + k] = (from[i + k] * (1 - fx) + from[i + 4 + k] * fx) * (1 - fy) + (from[i + W * 4 + k] * (1 - fx) + from[i + W * 4 + 4 + k] * fx) * fy;
    to[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c;
}
export const FILTERS = ['Original', 'Auto colour', 'Grayscale', 'Whiteboard'];
/** Original leaves it; the others lift the paper to white, each part by the light that fell on it. */
export function clean(c, filter) {
  if (filter === 'Original') return c;
  const out = h('canvas', { width: c.width, height: c.height }), g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(c, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data, n = 24, cols = Math.ceil(c.width / n) + 1, rows = Math.ceil(c.height / n) + 1, light = new Float32Array(cols * rows);
  // the brightest of each small square is the paper there; then smoothed, so print doesn't show in it
  for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) { const i = (y * c.width + x) * 4, at = ((y / n) | 0) * cols + ((x / n) | 0), v = Math.max(d[i], d[i + 1], d[i + 2]); if (v > light[at]) light[at] = v; }
  let soft = light;
  for (let round = 0; round < 3; round++) {
    const next = new Float32Array(soft.length);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0, m = 0; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const v = soft[(y + j) * cols + x + k]; if (y + j >= 0 && y + j < rows && x + k >= 0 && x + k < cols && v) { s += v; m++; } } next[y * cols + x] = m ? s / m : 255; }
    soft = next;
  }
  const tint = [0, 0, 0]; let lit = 0;
  for (let y = 0; y < c.height; y += 5) for (let x = 0; x < c.width; x += 5) { const i = (y * c.width + x) * 4, v = soft[((y / n) | 0) * cols + ((x / n) | 0)]; if (Math.max(d[i], d[i + 1], d[i + 2]) > v * 0.88) { lit++; for (let k = 0; k < 3; k++) tint[k] += d[i + k] / v; } }
  const [wr, wg, wb] = tint.map(t => (lit ? Math.max(0.6, t / lit) : 1));
  const hard = filter === 'Whiteboard' ? 1.7 : 1.22;
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    const gx = x / n, gy = y / n, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, a = iy * cols + ix, r = Math.min(ix + 1, cols - 1) - ix, b = (Math.min(iy + 1, rows - 1) - iy) * cols;
    const paper = Math.max(60, (soft[a] * (1 - fx) + soft[a + r] * fx) * (1 - fy) + (soft[a + b] * (1 - fx) + soft[a + b + r] * fx) * fy);
    let R = d[i] / paper / wr, G = d[i + 1] / paper / wg, B = d[i + 2] / paper / wb;
    if (filter === 'Grayscale') R = G = B = 0.3 * R + 0.59 * G + 0.11 * B;
    d[i] = (1 - (1 - R) * hard) * 255; d[i + 1] = (1 - (1 - G) * hard) * 255; d[i + 2] = (1 - (1 - B) * hard) * 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

export function scanScreen() {
  const video = lens(), view = h('div', { className: 'finder' }, video), strip = h('div', { className: 'strip' }), pages = [];
  const done = pill('Save PDF', save, { tint: candy.Sky }), root = room('New scan', done), shoot = h('button', { className: 'shutter', ariaLabel: 'Take the picture', onclick: () => { if (video.videoWidth) edit(still(video, video.videoWidth, video.videoHeight)); else toast('The camera isn’t ready yet.'); } });
  const choose = circle('images', 'Choose photos', async () => { for (const f of await pickFiles('image/*', true)) { try { const b = await createImageBitmap(f); await edit(still(b, b.width, b.height)); } catch { toast(`“${f.name}” can’t be opened as a photo. Try a JPG or PNG.`); } } }, 54, 24);
  const draw = () => {
    done.disabled = !pages.length;
    strip.replaceChildren(...pages.map((p, i) => h('button', { ariaLabel: `Remove page ${i + 1}`, title: 'Remove', onclick: () => dialog({ title: `Remove page ${i + 1}?`, name: 'trash-2', danger: true, yes: 'Remove', go: () => { pages.splice(i, 1); draw(); } }) }, h('img', { src: p.small, alt: `Page ${i + 1}` }), h('b', {}, String(i + 1)))));
  };
  let filter = 'Auto colour';
  /** Corners to drag onto the paper's, and how it should look. Resolves when it's added or dropped. */
  function edit(photo) {
    return new Promise(finish => {
      const corners = [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]], line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), shape = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      line.setAttribute('viewBox', '0 0 100 100'); line.setAttribute('preserveAspectRatio', 'none'); line.append(shape);
      const dots = corners.map((c, i) => h('button', { className: 'corner', ariaLabel: ['Top left', 'Top right', 'Bottom right', 'Bottom left'][i] + ' corner', onpointerdown: e => { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.onpointermove = m => { const r = box.getBoundingClientRect(); put(i, (m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height); }; }, onpointerup: e => { e.currentTarget.onpointermove = null; }, onkeydown: e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); put(i, corners[i][0] + d[0] * 0.01, corners[i][1] + d[1] * 0.01); } } }));
      const put = (i, x, y) => { corners[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; show(); };
      const show = () => { shape.setAttribute('points', corners.map(c => `${c[0] * 100},${c[1] * 100}`).join(' ')); dots.forEach((d, i) => { d.style.left = corners[i][0] * 100 + '%'; d.style.top = corners[i][1] * 100 + '%'; }); };
      const box = h('div', { className: 'photoof' }, photo, line, dots), chips = h('div', { className: 'chips' });
      const looks = () => chips.replaceChildren(...FILTERS.map(f => h('button', { className: 'chip glass' + (f === filter ? ' on' : ''), ariaPressed: String(f === filter), onclick: () => { filter = f; looks(); } }, f)));
      const shut = () => { over.remove(); finish(); };
      const use = pill('Add page', async () => { use.disabled = true; use.textContent = 'Adding…'; await new Promise(r => setTimeout(r, 30)); const made = clean(flatten(photo, corners), filter); pages.push({ blob: await toJpeg(made, 0.88), small: URL.createObjectURL(await toJpeg(still(made, made.width, made.height, 240), 0.8)) }); draw(); shut(); }, { tint: candy.Sky });
      const over = h('div', { className: 'page workroom trimmer' }, h('header', { className: 'top' }, circle('x', 'Throw this picture away', shut), h('b', {}, 'Match the corners'), use), box, chips);
      looks(); show(); root.append(over);
    });
  }
  function save() { done.disabled = true; combine(pages.map(p => p.blob)).then(b => { readNew(keep(b, `Scan ${today()}.pdf`)); tried('scan'); }, () => { done.disabled = false; toast('The PDF couldn’t be made. Try again.'); }); }
  root.append(view, strip, h('div', { className: 'shootbar' }, choose, shoot, h('i')));
  camera(video).catch(e => { if (video.wanted) { video.replaceWith(h('p', { className: 'tell' }, why(e))); shoot.disabled = true; } });
  root.quit = () => off(video); draw();
  return root;
}

// ---- QR codes ----------------------------------------------------------------------------------------
let reading;
const reader = () => (reading ||= new Promise((ok, no) => document.head.append(h('script', { src: 'vendor/jsQR.js', onload: () => ok(window.jsQR), onerror: () => { reading = null; no(new Error('offline')); } }))));
async function readCode(c) { const jsQR = await reader(), d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return jsQR(d.data, c.width, c.height)?.data || ''; }
const linkIn = t => { try { const u = new URL(t.trim()); return ['http:', 'https:'].includes(u.protocol) ? u : null; } catch { return null; } };
async function makeCode(text) {
  const { default: qrcode } = await import('../vendor/qrcode.mjs'), bytes = [...new TextEncoder().encode(text)];
  qrcode.stringToBytes = () => bytes;
  const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount(), s = Math.floor(960 / (n + 8)), c = h('canvas', { width: s * (n + 8), height: s * (n + 8) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#10152b';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
  return c;
}
export function qrScreen() {
  const root = room('QR codes'), body = h('div', { className: 'work' }), tabs = h('div', { className: 'tabs glass' }); let video = null, gone = false;
  const found = text => {
    const link = linkIn(text);
    navigator.vibrate?.(20);
    dialog({ title: link ? 'A link' : 'What it says', name: 'qr-code', tint: candy.Sky, no: 'Done', body: h('div', {}, h('p', { className: 'found' }, text), link && h('p', {}, `Goes to ${link.hostname}. Open it only if you trust where the code came from.`),
      h('div', { className: 'pair' }, pill('Copy', () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Couldn’t copy it.')), { name: 'copy' }), pill('Keep as a note', e => { e.target.closest('dialog').close(); go({ tool: null, note: add('Text', { title: 'QR code', body: text }).id }); }, { name: 'square-pen' }))),
    yes: link && 'Open link', go: () => { if (link) window.open(link.href, '_blank', 'noopener,noreferrer'); } }).addEventListener('close', () => { if (video) watch(); });
  };
  async function watch() {
    const v = video; let busy = false;
    const look = async () => {
      if (gone || video !== v || document.querySelector('dialog[open]')) return;
      if (v.videoWidth && !busy) { busy = true; const text = await readCode(still(v, v.videoWidth, v.videoHeight, 800)).catch(() => ''); busy = false; if (text && !gone && video === v) return found(text); }
      setTimeout(look, 160);
    };
    look();
  }
  const scan = () => {
    video = lens();
    const fromPhoto = pill('Read from a photo', async () => { const [f] = await pickFiles('image/*'); if (!f) return; try { const b = await createImageBitmap(f); let text = ''; for (const max of [1600, 800, 400]) if (!text) text = await readCode(still(b, b.width, b.height, max)); if (text) found(text); else toast('No QR code was found in that picture.'); } catch { toast(`“${f.name}” can’t be opened as a photo.`); } }, { name: 'images' });
    body.replaceChildren(h('div', { className: 'finder square' }, video, h('i', { className: 'aim' })), h('p', { className: 'tell' }, 'Point the camera at a QR code.'), fromPhoto);
    const mine = video;
    camera(mine).then(() => { if (video === mine) watch(); }, e => { if (video === mine && !gone) mine.parentElement?.replaceWith(h('p', { className: 'tell' }, why(e))); });
  };
  const make = () => {
    const box = h('textarea', { rows: 3, placeholder: 'A link, a phone number, any words', ariaLabel: 'What the code says', maxLength: 1200 }), well = h('div', { className: 'codewell' }), keepIt = pill('Download', () => well.firstChild.toBlob(b => { saveBlob(b, 'QR code.png'); toast('Saved to Downloads'); }), { tint: candy.Sky, name: 'file-down' });
    let turn = 0;
    const draw = async () => { const mine = ++turn, t = box.value.trim(); keepIt.disabled = true; if (!t) return well.replaceChildren(icon('qr-code', 72)); try { const c = await makeCode(t); if (mine === turn) { well.replaceChildren(c); keepIt.disabled = false; } } catch { well.replaceChildren(h('p', {}, 'That’s too long for a QR code.')); } };
    box.oninput = draw; draw();
    body.replaceChildren(well, h('div', { className: 'field' }, box), keepIt); box.focus();
  };
  const show = at => { if (video) off(video); video = null; tabs.replaceChildren(...[['Scan', scan], ['Create', make]].map(([t], i) => h('button', { ariaPressed: String(i === at), onclick: () => show(i) }, t))); [scan, make][at](); };
  root.append(tabs, body); show(0);
  root.quit = () => { gone = true; if (video) off(video); };
  return root;
}
