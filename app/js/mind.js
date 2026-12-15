// Mind maps: the phone app's own format, layouts and drawing (ui/notes/MindMap.kt), on a canvas.
const COLOURS = ['#0A84FF', '#FF4F8B', '#00BFB3', '#FF9F0A', '#5E5CE6', '#FFC21A', '#FF5B4F', '#34C759'];
export const branchColours = COLOURS;
export const branchColour = i => (i < 0 ? COLOURS[0] : COLOURS[i % COLOURS.length]);
export const textInks = ['#FF5B4F', '#FF9F0A', '#2E9E57', '#0A84FF', '#5E5CE6', '#FF4F8B'];
export const highlights = ['#FFF09A', '#B9F2DF', '#C6E2FF', '#FFD0E4'];
export const LAYOUTS = [['both', 'Balanced map'], ['right', 'Logic chart'], ['org', 'Org chart'], ['tree', 'Tree chart'], ['timeline', 'Timeline'], ['radial', 'Radial map']];
export const DIRECTIONS = [['auto', 'Automatic'], ['ltr', 'Left to right'], ['rtl', 'Right to left']];

// The phone keeps colours as signed 32-bit ARGB numbers.
export const toArgb = hex => (0xff000000 | parseInt(hex.slice(1), 16)) | 0;
export const fromArgb = v => '#' + ((v >>> 0) & 0xffffff).toString(16).padStart(6, '0');

export const newIdea = (t = '') => ({ id: crypto.randomUUID().slice(0, 12), t });
export function readMap(s) {
  try { const o = JSON.parse(s); if (o?.root) return o; } catch { /* a new map */ }
  return { v: 1, layout: 'both', root: newIdea() };
}
export function rows(root) {
  const out = [];
  const walk = (n, above, depth) => (n.k || []).forEach((c, i) => { out.push({ node: c, parent: n, above, i, depth }); walk(c, n, depth + 1); });
  walk(root, null, 0);
  return out;
}
export const outline = root => rows(root).filter(r => (r.node.t || '').trim()).map(r => '  '.repeat(r.depth) + r.node.t.replace(/\n/g, ' ').trim()).join('\n');
export function removeIdea(r) { r.parent.k.splice(r.i, 1); if (!r.parent.k.length) delete r.parent.k; }
/** Under the idea above it. */
export function indent(r) { if (!r.i) return; const to = r.parent.k[r.i - 1]; removeIdea(r); (to.k ||= []).push(r.node); }
/** Out to its parent's level, just after the parent. */
export function outdent(r) { if (!r.above) return; removeIdea(r); r.above.k.splice(r.above.k.indexOf(r.parent) + 1, 0, r.node); }
/** An indented outline (a text note's body) as a map. */
export function fromOutline(title, body) {
  const root = newIdea(title), path = [[root, -1]];
  for (const raw of body.split('\n')) {
    const t = raw.trim().replace(/^(#+|[-*•]|\d+[.)])\s+/, '').replace(/\*\*/g, '');
    if (!t) continue;
    const level = raw.replace(/\t/g, '    ').search(/\S/), n = newIdea(t);
    while (path.length > 1 && path.at(-1)[1] >= level) path.pop();
    (path.at(-1)[0].k ||= []).push(n);
    path.push([n, level]);
  }
  return { v: 1, layout: 'both', root };
}
const xml = s => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
export function opml(doc) {
  const line = (n, d) => `${'  '.repeat(d)}<outline text="${xml(n.t || '')}"${n.k?.length ? `>\n${n.k.map(c => line(c, d + 1)).join('\n')}\n${'  '.repeat(d)}</outline>` : '/>'}`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${xml(doc.root.t || '')}</title></head>\n  <body>\n${line(doc.root, 2)}\n  </body>\n</opml>\n`;
}

// ---- laid out ----------------------------------------------------------------------------------
const pen = document.createElement('canvas').getContext('2d');
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/, LETTER = /\p{L}/u;
const firstRtl = s => { for (const c of s || '') if (LETTER.test(c)) return RTL.test(c); return null; };
function reads(doc) {
  if (doc.dir === 'ltr' || doc.dir === 'rtl') return doc.dir === 'rtl';
  for (const n of [doc.root, ...rows(doc.root).map(r => r.node)]) { const v = firstRtl(n.t); if (v !== null) return v; }
  return false;
}
const fontOf = (n, depth) => {
  const weight = n.b === undefined ? (depth === 0 ? 800 : depth === 1 ? 700 : 500) : n.b ? 800 : 400;
  const size = (depth === 0 ? 19 : depth === 1 ? 16 : 15) * (n.z || 1);
  return { css: `${n.i ? 'italic ' : ''}${weight} ${size}px Outfit, sans-serif`, size };
};
function wrap(text, max) {
  const lines = [];
  let line = '';
  const push = word => {
    const next = line ? line + ' ' + word : word;
    if (pen.measureText(next).width <= max || !line) line = next; else { lines.push(line); line = word; }
    while (pen.measureText(line).width > max && line.length > 1) {
      let i = line.length - 1;
      while (i > 1 && pen.measureText(line.slice(0, i)).width > max) i--;
      lines.push(line.slice(0, i)); line = line.slice(i);
    }
  };
  text.split(/\s+/).forEach(push);
  lines.push(line);
  if (lines.length > 6) { lines.length = 6; lines[5] = lines[5].replace(/.?$/, '…'); }
  return lines;
}
const kids = b => (b.node.f ? [] : b.k);

/** Every shown idea with its box, as the phone sets them out. */
export function layoutMap(doc) {
  const boxes = [], rtl = reads(doc);
  const measure = (node, parent, depth, branch) => {
    const b = { node, parent, depth, k: [], dx: node.dx || 0, dy: node.dy || 0 };
    b.tint = depth === 0 ? -1 : node.c >= 0 ? node.c : depth === 1 ? branch : parent.tint;
    const f = fontOf(node, depth);
    pen.font = f.css;
    b.lines = wrap(node.t?.trim() || (depth ? 'New idea' : 'Central idea'), (depth ? 210 : 240) * Math.max(1, node.z || 1));
    b.font = f.css; b.lh = f.size * 1.26; b.size = f.size;
    b.tw = Math.ceil(Math.max(...b.lines.map(l => pen.measureText(l).width)));
    b.w = Math.max(b.tw + [26, 18, 14][Math.min(depth, 2)] * 2, depth ? 56 : 96);
    b.h = b.lines.length * b.lh + [16, 11, 9][Math.min(depth, 2)] * 2;
    boxes.push(b);
    const count = n => (n.k || []).reduce((a, c) => a + 1 + count(c), 0);
    b.hidden = node.f ? count(node) : 0;
    if (!node.f) b.k = (node.k || []).map((c, i) => measure(c, b, depth + 1, depth ? branch : i));
    return b;
  };
  const root = measure(doc.root, null, 0, 0), gap = 12, gapRoot = 24, sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
  root.side = 0; root.x = -root.w / 2; root.y = -root.h / 2;
  const layout = doc.layout === 'balanced' ? 'both' : doc.layout || 'both';
  if (layout === 'org') {
    const width = n => (n.span = Math.max(n.w, sum(kids(n), width) + 14 * Math.max(0, kids(n).length - 1)));
    const place = (n, cx, top) => {
      n.side = 1; n.x = cx - n.w / 2; n.y = top;
      const k = kids(n); let x = cx - (sum(k, c => c.span) + 14 * (k.length - 1)) / 2;
      for (const c of k) { place(c, x + c.span / 2, n.y + n.h + (n.depth ? 40 : 56)); x += c.span + 14; }
    };
    width(root); place(root, 0, -root.h / 2);
  } else if (layout === 'tree') {
    root.x = 0;
    let y = root.y + root.h + 18;
    const place = n => { for (const c of kids(n)) { c.side = 1; c.x = n.x + 30; c.y = y; y = c.y + c.h + 10; place(c); } };
    place(root);
  } else if (layout === 'timeline') {
    root.x = -root.w;
    let x = root.x + root.w + 56;
    kids(root).forEach((stop, i) => {
      stop.side = 1; stop.x = x; stop.y = -stop.h / 2;
      const down = i % 2 === 0; let y = down ? stop.y + stop.h + 26 : stop.y - 26, right = stop.x + stop.w;
      const place = (n, ind) => { for (const c of kids(n)) {
        c.side = 1; c.x = stop.x + ind;
        if (down) { c.y = y; y = c.y + c.h + 10; } else { c.y = y - c.h; y = c.y - 10; }
        right = Math.max(right, c.x + c.w); place(c, ind + 22);
      } };
      place(stop, 22); x = right + 28;
    });
  } else if (layout === 'radial') {
    const leaves = n => (n.span = kids(n).length ? sum(kids(n), leaves) : 1), ring = [], radius = [];
    leaves(root);
    const widths = n => { for (const c of kids(n)) { ring[c.depth] = (ring[c.depth] || 0) + Math.max(c.w, c.h) + 18; widths(c); } };
    widths(root);
    let r = Math.max(root.w, root.h) / 2;
    for (let d = 1; d < ring.length; d++) { r = Math.max(r + 120, ring[d] / (2 * Math.PI)); radius[d] = r; }
    const place = (n, from, to) => {
      let a = from; const each = (to - from) / n.span;
      for (const c of kids(n)) {
        const share = each * c.span, cx = radius[c.depth] * Math.cos(a + share / 2), cy = radius[c.depth] * Math.sin(a + share / 2);
        c.side = cx >= 0 ? 1 : -1; c.x = cx - c.w / 2; c.y = cy - c.h / 2; place(c, a, a + share); a += share;
      }
    };
    place(root, -Math.PI / 2, 1.5 * Math.PI);
  } else {
    const spans = n => (n.span = Math.max(n.h, sum(kids(n), spans) + (n.depth ? gap : gapRoot) * Math.max(0, kids(n).length - 1)));
    spans(root);
    const place = (n, side, edge, cy) => {
      const reach = n.depth === 1 ? 64 : 40;
      n.side = side; n.x = side > 0 ? edge + reach : edge - reach - n.w; n.y = cy - n.h / 2;
      let y = cy - (sum(kids(n), c => c.span) + gap * (kids(n).length - 1)) / 2;
      for (const c of kids(n)) { place(c, side, side > 0 ? n.x + n.w : n.x, y + c.span / 2); y += c.span + gap; }
    };
    for (const side of [1, -1]) {
      const k = kids(root).filter((_, i) => (layout === 'right' ? side > 0 : (i % 2 === 0) === side > 0));
      let y = -(sum(k, c => c.span) + gapRoot * (k.length - 1)) / 2;
      for (const c of k) { place(c, side, side > 0 ? root.x + root.w : root.x, y + c.span / 2); y += c.span + gapRoot; }
    }
  }
  if (rtl) for (const b of boxes) { b.x = -(b.x + b.w); b.side = -b.side; }
  const shift = (b, ox, oy) => { b.x += ox + b.dx; b.y += oy + b.dy; kids(b).forEach(c => shift(c, ox + b.dx, oy + b.dy)); };
  shift(root, 0, 0);
  for (const b of boxes) { b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2; }
  const x0 = Math.min(...boxes.map(b => b.x)) - 12, y0 = Math.min(...boxes.map(b => b.y)) - 4;
  return { boxes, rtl, layout, x: x0, y: y0, w: Math.max(...boxes.map(b => b.x + b.w)) + 12 - x0, h: Math.max(...boxes.map(b => b.y + b.h)) + 6 - y0 };
}
const badgeX = b => (b.side >= 0 ? b.x + b.w : b.x);
export const hit = (l, x, y, skip) => l.boxes.findLast(b => !(skip && within(skip, b)) && x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4);
export const badgeAt = (l, x, y) => l.boxes.find(b => b.hidden && Math.hypot(x - badgeX(b), y - b.cy) <= 17);
const within = (top, b) => { for (let p = b; p; p = p.parent) if (p === top) return true; return false; };

// ---- drawn -------------------------------------------------------------------------------------
/** A branch along a curve, thinning from w0 to w1. */
function taper(g, x0, y0, ax, ay, bx, by, x1, y1, w0, w1) {
  const p = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22, u = 1 - t;
    p.push([u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1, u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1]);
  }
  const left = [], right = [];
  p.forEach(([x, y], i) => {
    const [a, b] = [p[Math.max(i - 1, 0)], p[Math.min(i + 1, 22)]], len = Math.max(0.001, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len, half = (w0 + (w1 - w0) * i / 22) / 2;
    left.push([x - ty * half, y + tx * half]); right.unshift([x + ty * half, y - tx * half]);
  });
  g.beginPath(); [...left, ...right].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
  g.beginPath(); g.arc(x1, y1, w1 / 2, 0, 7); g.fill();
}
const light = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
export function drawMap(g, l, dark, { selected, target, found = [] } = {}) {
  g.save();
  for (const n of l.boxes) {
    const p = n.parent;
    if (!p) continue;
    const toRight = n.cx >= p.cx, [w0, w1] = n.depth === 1 ? [8, 3] : n.depth === 2 ? [3.8, 2] : [2.6, 1.5];
    const elbow = l.rtl ? p.x + p.w - Math.min(16, p.w / 2) : p.x + Math.min(16, p.w / 2), near = l.rtl ? n.x + n.w : n.x;
    g.fillStyle = branchColour(n.tint); g.globalAlpha = dark ? 0.9 : 0.82;
    if (l.layout === 'org') { const my = (p.y + p.h + n.y) / 2; taper(g, p.cx, p.y + p.h, p.cx, my, n.cx, my, n.cx, n.y, w0, w1); }
    else if (l.layout === 'tree' || (l.layout === 'timeline' && n.depth >= 2)) taper(g, elbow, n.cy > p.cy ? p.y + p.h : p.y, elbow, n.cy, elbow, n.cy, near, n.cy, w0, w1);
    else if (l.layout === 'timeline') {
      const before = p.k[p.k.indexOf(n) - 1], from = before || p, x0 = l.rtl ? from.x : from.x + from.w, mx = (x0 + near) / 2;
      taper(g, x0, from.cy, mx, from.cy, mx, n.cy, near, n.cy, before ? w1 * 1.6 : w0, w1 * 1.6);
    } else if (l.layout === 'radial') taper(g, p.cx, p.cy, p.cx + (n.cx - p.cx) / 3, p.cy + (n.cy - p.cy) / 3, p.cx + (n.cx - p.cx) * 2 / 3, p.cy + (n.cy - p.cy) * 2 / 3, n.cx, n.cy, w0, w1);
    else {
      const x0 = p.depth === 0 ? p.cx + (toRight ? 1 : -1) * p.w * 0.3 : toRight ? p.x + p.w : p.x, x1 = toRight ? n.x : n.x + n.w, mx = (x0 + x1) / 2;
      taper(g, x0, p.cy, mx, p.cy, mx, n.cy, x1, n.cy, w0, w1);
    }
  }
  g.globalAlpha = 1; g.textBaseline = 'middle';
  for (const n of l.boxes) {
    const colour = branchColour(n.tint), r = Math.min(n.h / 2, [26, 18, 13][Math.min(n.depth, 2)]);
    const box = (dx = 0, dy = 0, grow = 0) => { g.beginPath(); g.roundRect(n.x - grow + dx, n.y - grow + dy, n.w + grow * 2, n.h + grow * 2, r + grow); };
    g.fillStyle = `rgba(0,0,0,${dark ? 0.3 : 0.08})`; box(0, 2.5); g.fill();
    let ink;
    if (n.depth === 0) { g.fillStyle = dark ? '#F2F4FA' : '#1E2233'; ink = dark ? '#14152B' : '#fff'; }
    else if (n.depth === 1) { g.fillStyle = colour; ink = light(colour) > 0.5 ? '#1B1B1F' : '#fff'; }
    else { g.fillStyle = dark ? '#242842' : '#fff'; ink = dark ? '#F1F3F9' : '#181B26'; }
    box(); g.fill();
    if (n.depth >= 2) { g.lineWidth = 1.6; g.strokeStyle = colour; g.globalAlpha = 0.8; g.stroke(); g.globalAlpha = 1; }
    const blank = !n.node.t?.trim(), al = n.node.al || 0, words = n.node.tc && !blank ? fromArgb(n.node.tc) : ink;
    g.font = n.font;
    n.lines.forEach((line, i) => {
      const w = g.measureText(line).width, x = al < 0 !== l.rtl && al ? n.cx - n.tw / 2 : al ? n.cx + n.tw / 2 - w : n.cx - w / 2, y = n.cy - (n.lines.length - 1) * n.lh / 2 + i * n.lh;
      if (n.node.hc && !blank) { g.fillStyle = fromArgb(n.node.hc); g.fillRect(x, y - n.lh / 2, w, n.lh); }
      g.fillStyle = words; g.globalAlpha = blank ? 0.5 : 1;
      g.textAlign = 'left'; g.direction = 'ltr'; g.fillText(line, x, y + 1);
      if (n.node.u) g.fillRect(x, y + n.size * 0.46, w, 1.4);
      if (n.node.s) g.fillRect(x, y, w, 1.4);
      g.globalAlpha = 1;
    });
    if (n.hidden) {
      const bx = badgeX(n);
      g.beginPath(); g.arc(bx, n.cy, 11, 0, 7); g.fillStyle = n.depth ? colour : COLOURS[0]; g.fill(); g.lineWidth = 2; g.strokeStyle = dark ? '#14152B' : '#fff'; g.stroke();
      g.fillStyle = '#fff'; g.font = '800 11px Outfit, sans-serif'; g.textAlign = 'center'; g.fillText(n.hidden > 99 ? '99+' : n.hidden, bx, n.cy + 0.5);
    }
    const id = n.node.id;
    if (id === target || id === selected || found.includes(id)) { g.lineWidth = 2.5; g.strokeStyle = id === target ? '#00BFB3' : id === selected ? '#0A84FF' : '#FF9F0A'; box(0, 0, 5); g.stroke(); }
  }
  g.restore();
}
/** A map fitted into [w] × [h] on a canvas. */
export function mapPicture(doc, w, h, dark, pad = 10) {
  const c = document.createElement('canvas'), l = layoutMap(doc), k = Math.min((w - pad * 2) / l.w, (h - pad * 2) / l.h, 1), dpr = Math.min(2, devicePixelRatio || 1);
  c.width = w * dpr; c.height = h * dpr; c.style.cssText = `width:${w}px;height:${h}px`;
  const g = c.getContext('2d');
  g.scale(dpr, dpr); g.translate(w / 2 - (l.x + l.w / 2) * k, h / 2 - (l.y + l.h / 2) * k); g.scale(k, k);
  drawMap(g, l, dark);
  return c;
}
/** The whole map as a picture, at most 4096 px a side. */
export function mapImage(doc, dark) {
  const l = layoutMap(doc), pad = 36, k = Math.min(2, 4096 / Math.max(l.w + pad * 2, l.h + pad * 2)), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.round((l.w + pad * 2) * k); c.height = Math.round((l.h + pad * 2) * k);
  g.fillStyle = dark ? '#14152B' : '#F8F9FC'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.translate(pad - l.x, pad - l.y);
  drawMap(g, l, dark);
  return c;
}
