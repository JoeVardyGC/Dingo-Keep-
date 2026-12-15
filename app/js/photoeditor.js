// A note's picture, edited: light and colour, crop, drawing, words, blurred-out parts (ui/notes/PhotoEditor.kt).
import { keepMedia, note, patch, url } from './store.js';
import { askText, back as backButton, candy, dialog, h, icon, lens, pill, toast } from './ui.js';
import { back } from './nav.js';
import { savePicture } from './editor.js';

const ADJUST = [['exposure', 'Exposure', 'sun'], ['contrast', 'Contrast', 'contrast'], ['highlights', 'Highlights', 'sparkles'], ['shadows', 'Shadows', 'moon'], ['whites', 'Whites', 'circle-dot'], ['blacks', 'Blacks', 'circle-dot'], ['vibrance', 'Vibrance', 'droplet'], ['saturation', 'Saturation', 'palette'], ['vignette', 'Vignette', 'image']];
const MODES = [['adjust', 'Adjust', 'sliders-horizontal'], ['crop', 'Crop', 'crop'], ['draw', 'Draw', 'pen-line'], ['hide', 'Pixelate', 'layout-grid'], ['text', 'Text', 'type']];
const SHAPES = [['Free', 0], ['Original', -1], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16]];
const INKS = ['#FFFFFF', '#111318', ...Object.values(candy)];
const mk = (w, hh) => h('canvas', { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(hh)) });

/** Light and colour, worked out pixel by pixel. */
function tone(c, a) {
  if (!Object.values(a).some(Boolean)) return;
  const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height), p = d.data, w = c.width, hh = c.height;
  const ex = 2 ** ((a.exposure || 0) / 50), co = 1 + (a.contrast || 0) / 100 * (a.contrast > 0 ? 1 : 0.7), hi = (a.highlights || 0) / 100 * 0.5, sh = (a.shadows || 0) / 100 * 0.5, wh = (a.whites || 0) / 100 * 0.35, bl = (a.blacks || 0) / 100 * 0.3, vi = (a.vibrance || 0) / 100, sa = 1 + (a.saturation || 0) / 100, vg = (a.vignette || 0) / 100;
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    let v = i / 510 * ex; v = (v - 0.5) * co + 0.5;
    const t = Math.min(1, Math.max(0, v));
    curve[i] = v + hi * t * t * (1 - t) * 2 + sh * (1 - t) * (1 - t) * t * 2 + wh * t ** 3 + bl * (1 - t) ** 3;
  }
  for (let i = 0, n = 0; i < p.length; i += 4, n++) {
    let r = curve[p[i] * 2], q = curve[p[i + 1] * 2], b = curve[p[i + 2] * 2];
    if (vi || sa !== 1) { const l = 0.299 * r + 0.587 * q + 0.114 * b, s = Math.max(r, q, b) - Math.min(r, q, b), k = sa * (1 + vi * (1 - Math.min(1, Math.max(0, s)))); r = l + (r - l) * k; q = l + (q - l) * k; b = l + (b - l) * k; }
    if (vg) { const x = (n % w) / w - 0.5, y = Math.floor(n / w) / hh - 0.5, f = 1 - vg * Math.min(1, (x * x + y * y) * 2) ** 1.3 * 0.9; r *= f; q *= f; b *= f; }
    p[i] = r * 255; p[i + 1] = q * 255; p[i + 2] = b * 255;
  }
  g.putImageData(d, 0, 0);
}

export function photoScreen(id, name) {
  // every place on the picture is a share of its size, so the preview and the saved picture agree
  let s = { turn: 0, flip: false, crop: [0, 0, 1, 1], adj: {}, marks: [] }, was = [], source = null, mode = 'adjust', which = 'exposure', shape = 0, ink = candy.Tomato, size = 0.012, brush = 0.06, toned = null, comparing = false, busy = false;
  const view = h('canvas', {}), g = view.getContext('2d'), stage = h('div', { className: 'stage' }, view), foot = h('div', { className: 'mapfoot' });
  const keep = () => { was.push(JSON.stringify(s)); if (was.length > 40) was.shift(); undo.disabled = false; };
  const undo = h('button', { className: 'glass circle', ariaLabel: 'Undo', title: 'Undo', disabled: true, style: 'width:40px;height:40px', onclick: () => { s = JSON.parse(was.pop()); undo.disabled = !was.length; toned = null; draw(); bars(); } }, icon('undo-2'));
  const leave = () => { if (!was.length) return back(); dialog({ title: 'Discard changes?', name: 'image', danger: true, body: 'The changes to this photo will be lost.', yes: 'Discard', no: 'Keep editing', go: back }); };
  const see = h('button', { className: 'glass circle', ariaLabel: 'Hold to see the original', title: 'Hold to see the original', style: 'width:40px;height:40px', onpointerdown: () => { comparing = true; draw(); }, onpointerup: () => { comparing = false; draw(); }, onpointerleave: () => { if (comparing) { comparing = false; draw(); } } }, icon('eye'));
  const root = h('div', { className: 'page photoroom' }, h('header', { className: 'top' }, backButton(leave), h('b', {}, 'Edit picture'), undo, see, pill('Save', save, { tint: candy.Sky })), stage, foot);

  const oriented = max => {
    const w = source.width, hh = source.height, side = s.turn % 2, k = Math.min(1, max / Math.max(w, hh)), c = mk((side ? hh : w) * k, (side ? w : hh) * k), x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2); if (s.flip) x.scale(-1, 1); x.rotate(s.turn * Math.PI / 2); x.drawImage(source, -w * k / 2, -hh * k / 2, w * k, hh * k);
    return c;
  };
  /** The whole picture with everything done to it but the crop. */
  function full(max, base) {
    const c = base || oriented(max); if (!base) tone(c, s.adj);
    const out = mk(c.width, c.height), x = out.getContext('2d'), W = out.width, H = out.height;
    x.drawImage(c, 0, 0);
    for (const m of s.marks) {
      if (m.kind === 'text') { x.save(); x.translate(m.x * W, m.y * H); x.font = `700 ${m.size * W}px Outfit, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = m.ink; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = m.size * W * 0.12; m.text.split('\n').forEach((l, i, a) => x.fillText(l, 0, (i - (a.length - 1) / 2) * m.size * W * 1.2)); x.restore(); continue; }
      const path = t => { t.lineWidth = m.size * W; t.lineCap = t.lineJoin = 'round'; t.beginPath(); m.pts.forEach(([a, b], i) => (i ? t.lineTo(a * W, b * H) : t.moveTo(a * W, b * H))); if (m.pts.length === 1) t.lineTo(m.pts[0][0] * W + 0.1, m.pts[0][1] * H); t.stroke(); };
      if (m.kind === 'draw') { x.strokeStyle = m.ink; path(x); continue; }
      // what's hidden is made of large squares of the picture itself, then cut to the stroke
      const cell = Math.max(4, W / 46), small = mk(W / cell, H / cell), sg = small.getContext('2d'), big = mk(W, H), bg = big.getContext('2d');
      sg.drawImage(out, 0, 0, small.width, small.height); path(bg); bg.globalCompositeOperation = 'source-in'; bg.imageSmoothingEnabled = false; bg.drawImage(small, 0, 0, W, H); x.drawImage(big, 0, 0);
    }
    return out;
  }
  let box = null, due = 0;
  const draw = () => { if (!due) due = requestAnimationFrame(() => { due = 0; paint(); }); };
  function paint() {
    if (!source || !stage.clientWidth) return;
    if (!toned) { toned = oriented(1200); tone(toned, s.adj); }
    const pic = comparing ? oriented(1200) : full(0, toned), cropping = mode === 'crop', [cx, cy, cw, ch] = cropping || comparing ? [0, 0, 1, 1] : s.crop;
    const sw = pic.width * cw, sh = pic.height * ch, k = Math.min((stage.clientWidth - 32) / sw, (stage.clientHeight - 16) / sh), w = sw * k, hh = sh * k, dpr = Math.min(2, devicePixelRatio || 1);
    view.width = w * dpr; view.height = hh * dpr; view.style.width = w + 'px'; view.style.height = hh + 'px'; box = { cx, cy, cw, ch, w, h: hh };
    g.drawImage(pic, cx * pic.width, cy * pic.height, sw, sh, 0, 0, view.width, view.height);
    if (cropping && !comparing) {
      const [x, y, a, b] = [s.crop[0] * view.width, s.crop[1] * view.height, s.crop[2] * view.width, s.crop[3] * view.height];
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.rect(0, 0, view.width, view.height); g.rect(x, y, a, b); g.fill('evenodd');
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = dpr; for (const t of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(x + a * t, y); g.lineTo(x + a * t, y + b); g.moveTo(x, y + b * t); g.lineTo(x + a, y + b * t); g.stroke(); }
      g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.strokeRect(x, y, a, b); g.lineWidth = 5 * dpr;
      for (const [px, py, ux, uy] of [[x, y, 1, 1], [x + a, y, -1, 1], [x, y + b, 1, -1], [x + a, y + b, -1, -1]]) { const l = Math.min(22 * dpr, a / 3, b / 3); g.beginPath(); g.moveTo(px + ux * l, py); g.lineTo(px, py); g.lineTo(px, py + uy * l); g.stroke(); }
    }
  }
  const aspect = () => { const c = toned || oriented(1200); return c.width / c.height; };
  function fitShape(r) {
    const a = aspect(), want = (r === -1 ? a : r) / a;
    s.crop = want >= 1 ? [0, (1 - 1 / want) / 2, 1, 1 / want] : [(1 - want) / 2, 0, want, 1];
  }
  const spot = e => { const r = view.getBoundingClientRect(); return [box.cx + (e.clientX - r.left) / r.width * box.cw, box.cy + (e.clientY - r.top) / r.height * box.ch]; };
  view.addEventListener('pointerdown', e => {
    if (!box || e.button) return;
    const [x, y] = spot(e); let act = null, gone = false;
    if (mode === 'draw' || mode === 'hide') { keep(); const m = { kind: mode, ink, size: (mode === 'draw' ? size : brush) * s.crop[2], pts: [[x, y]] }; s.marks.push(m); act = (a, b) => m.pts.push([a, b]); draw(); }
    else if (mode === 'text') {
      const a = aspect(), m = s.marks.findLast(t => t.kind === 'text' && Math.abs(t.x - x) < Math.max(0.05, t.text.length * t.size * 0.32) && Math.abs(t.y - y) < t.size * a);
      if (m) { keep(); act = (p, q) => { m.x += p - last[0]; m.y += q - last[1]; }; act.done = () => { if (!gone) words(m); }; }
      else act = Object.assign(() => {}, { done: () => words(null, x, y) });
    } else if (mode === 'crop') {
      const c = [...s.crop], nx = x < c[0] + c[2] / 2 ? 0 : 1, ny = y < c[1] + c[3] / 2 ? 0 : 1, rx = box.w, ry = box.h, corner = Math.abs(x - c[0] - nx * c[2]) * rx < 34 && Math.abs(y - c[1] - ny * c[3]) * ry < 34;
      keep();
      act = (p, q) => {
        if (!corner) { s.crop[0] = Math.min(1 - c[2], Math.max(0, c[0] + p - x)); s.crop[1] = Math.min(1 - c[3], Math.max(0, c[1] + q - y)); return; }
        const fx = c[0] + (1 - nx) * c[2], fy = c[1] + (1 - ny) * c[3];
        let w = Math.max(0.08, Math.abs(Math.min(1, Math.max(0, p)) - fx)), hh = Math.max(0.08, Math.abs(Math.min(1, Math.max(0, q)) - fy));
        if (shape) { const want = (shape === -1 ? aspect() : shape) / aspect(), room = ny ? 1 - fy : fy; hh = w / want; if (hh > room) { hh = room; w = hh * want; } }
        s.crop = [nx ? fx : fx - w, ny ? fy : fy - hh, w, hh];
      };
    }
    if (!act) return;
    let last = [x, y];
    view.setPointerCapture(e.pointerId);
    const move = m => { const p = spot(m); if (Math.hypot((p[0] - x) * box.w, (p[1] - y) * box.h) > 4) gone = true; act(...p); last = p; draw(); };
    const up = () => { view.removeEventListener('pointermove', move); act.done?.(); draw(); };
    view.addEventListener('pointermove', move); view.addEventListener('pointerup', up, { once: true }); view.addEventListener('pointercancel', up, { once: true });
  });
  function words(m, x, y) {
    askText({ title: m ? 'Text' : 'Add text', name: 'type', tint: candy.Grape, value: m?.text, hint: 'Type here', empty: !!m, max: 200, go: t => {
      keep();
      if (m) { const i = s.marks.indexOf(m); if (t) Object.assign(m, { text: t, ink }); else s.marks.splice(i, 1); } else s.marks.push({ kind: 'text', text: t, x, y, size: 0.07 * s.crop[2], ink });
      draw();
    } });
  }
  /** A quarter turn or a mirror takes the crop and the marks with it. */
  function reorient(flip) {
    keep();
    const at = flip ? ([x, y]) => [1 - x, y] : ([x, y]) => [1 - y, x], [x, y, w, hh] = s.crop, [a, b] = [at([x, y]), at([x + w, y + hh])], k = flip ? 1 : aspect();
    s.crop = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    for (const m of s.marks) { if (m.pts) m.pts = m.pts.map(at); else [m.x, m.y] = at([m.x, m.y]); m.size *= k; }
    if (flip) s.flip = !s.flip; else s.turn = (s.turn + (s.flip ? 3 : 1)) % 4;
    toned = null; draw();
  }
  const slide = (value, min, max, step, act, label) => h('input', { type: 'range', min, max, step, value, ariaLabel: label, oninput: e => act(+e.target.value) });
  const colours = () => h('div', { className: 'glass bar' }, INKS.map(c => h('button', { className: 'swatch' + (c === ink ? ' on' : ''), style: `background:${c}`, ariaLabel: 'Colour ' + c, onclick: () => { ink = c; bars(); } })));
  const strip = (...kids) => h('div', { className: 'glass bar wide' }, kids);
  function bars() {
    const row = { adjust: () => {
      const num = h('output', {}, String(s.adj[which] || 0)), one = ADJUST.find(a => a[0] === which)[1];
      let held = false;
      const r = slide(s.adj[which] || 0, which === 'vignette' ? 0 : -100, 100, 1, v => { if (!held) { keep(); held = true; } s.adj[which] = v; num.textContent = v; toned = null; draw(); }, one);
      r.addEventListener('change', () => { held = false; bars(); }); r.addEventListener('dblclick', () => { keep(); s.adj[which] = 0; toned = null; draw(); bars(); });
      return [h('div', { className: 'adjusts' }, ADJUST.map(([k, label, name]) => h('button', { className: 'adj' + (k === which ? ' on' : '') + (s.adj[k] ? ' set' : ''), onclick: () => { which = k; bars(); } }, icon(name, 18), label))), strip(r, num)];
    }, crop: () => [strip(h('div', { className: 'shapes' }, SHAPES.map(([label, r]) => h('button', { className: shape === r ? 'on' : '', onclick: () => { shape = r; if (r) { keep(); fitShape(r); draw(); } bars(); } }, label))), h('button', { className: 'key', ariaLabel: 'Rotate', title: 'Rotate', onclick: () => reorient(false) }, icon('rotate-cw')), h('button', { className: 'key', ariaLabel: 'Mirror', title: 'Mirror', onclick: () => reorient(true) }, icon('flip-horizontal-2')))],
    draw: () => [colours(), strip(h('span', {}, 'Pen'), slide(size, 0.004, 0.04, 0.001, v => { size = v; }, 'Pen'))],
    hide: () => [strip(h('span', {}, 'Brush'), slide(brush, 0.02, 0.16, 0.005, v => { brush = v; }, 'Brush'))],
    text: () => [h('p', {}, 'Tap the picture to write on it. Drag words to move them; tap them to change them.'), colours(), s.marks.some(m => m.kind === 'text') && strip(h('span', {}, 'Size'), slide(s.marks.findLast(m => m.kind === 'text').size, 0.02, 0.25, 0.005, v => { s.marks.findLast(m => m.kind === 'text').size = v; draw(); }, 'Text size'))] }[mode]();
    foot.replaceChildren(...row.filter(Boolean), lens(h('div', { className: 'glass bar modes' }, MODES.map(([k, label, name]) => h('button', { className: k === mode ? 'on' : '', ariaPressed: String(k === mode), onclick: () => { mode = k; bars(); draw(); } }, icon(name, 20), h('span', {}, label))))));
    draw();
  }
  async function save() {
    if (busy || !source) return;
    if (!was.length) return back();
    busy = true;
    try {
      const pic = full(2560), [x, y, w, hh] = s.crop, out = mk(pic.width * w, pic.height * hh);
      out.getContext('2d').drawImage(pic, x * pic.width, y * pic.height, out.width, out.height, 0, 0, out.width, out.height);
      const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.92));
      if (!blob || !note(id)) throw new Error('not made');
      const made = keepMedia(blob, 'jpg'); patch(id, { images: note(id).images.map(i => (i === name ? made : i)) }); was = []; back();
    } catch { toast('The picture couldn’t be saved.'); }
    busy = false;
  }
  root.leave = leave; root.savePicture = () => savePicture(name);
  new ResizeObserver(draw).observe(stage);
  url(name).then(async u => { source = h('img', { src: u }); await source.decode(); source.width = source.naturalWidth; source.height = source.naturalHeight; toned = null; draw(); }, () => toast('This picture isn’t in Drive yet.'));
  bars();
  return root;
}
