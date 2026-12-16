// A mind map to work on: pick, type, drag, fold, colour, lay out, search, outline, export (ui/notes/MindMap.kt).
import { add, note, patch } from './store.js';
import { back as backButton, candy, circle, h, icon, isDark, lens, menu, pill, saveBlob, titleOf, toast } from './ui.js';
import { back, swap } from './nav.js';
import { badgeAt, branchColours, DIRECTIONS, drawMap, fromArgb, fromOutline, highlights, hit, indent, layoutMap, LAYOUTS, mapImage, newIdea, opml, outdent, outline, readMap, removeIdea, rows, textInks, toArgb } from './mind.js';
import { dropNote, pickFolder } from './desk.js';
import { extras } from './keep.js';

const SIZES = [0.8, 1, 1.25, 1.5, 1.9], MOST = 400;
/** [source]: a text note's outline shown as a map; nothing is kept unless it is made one. */
export function mapEditor(id, source) {
  const doc = source ? fromOutline(titleOf(source), source.body || '') : readMap(note(id).map), still = !!source;
  const canvas = h('canvas', { tabIndex: 0, ariaLabel: 'Mind map' }), g = canvas.getContext('2d'), foot = h('div', { className: 'mapfoot' }), head = h('header', { className: 'top mapbar' }), list = h('div', { className: 'outline', hidden: true });
  const zoomLabel = h('button', { className: 'zoompct', ariaLabel: 'Reset zoom to 100%', title: 'Reset zoom (Ctrl+0)', onclick: () => { zoom(1 / scale, canvas.clientWidth / 2, canvas.clientHeight / 2); } }, '100%');
  const zoomHud = lens(h('div', { className: 'glass mapzoom', role: 'group', ariaLabel: 'Zoom controls' },
    h('button', { className: 'key', ariaLabel: 'Zoom out', title: 'Zoom out (Ctrl+-)', onclick: () => zoom(0.8, canvas.clientWidth / 2, canvas.clientHeight / 2) }, icon('zoom-out', 18)),
    zoomLabel,
    h('button', { className: 'key', ariaLabel: 'Zoom in', title: 'Zoom in (Ctrl++)', onclick: () => zoom(1.25, canvas.clientWidth / 2, canvas.clientHeight / 2) }, icon('zoom-in', 18)),
    h('button', { className: 'key', ariaLabel: 'Fit to screen', title: 'Fit to screen', onclick: () => fit() }, icon('maximize-2', 18))));
  const root = h('div', { className: 'page mapper' }, canvas, list, head, zoomHud, foot);
  let lay = layoutMap(doc), pan = { x: 0, y: 0 }, scale = 1, picked = null, typing = null, styling = false, target = null, find = null, at = 0, fresh = null, fitted = false;
  const undo = [], redo = [];
  const all = () => [{ node: doc.root, parent: null, i: 0 }, ...rows(doc.root)], rowOf = i => all().find(r => r.node.id === i);
  const found = () => { const q = find?.trim().toLowerCase(); return q ? all().filter(r => (r.node.t || '').toLowerCase().includes(q)).map(r => r.node.id) : []; };

  // ---- kept, undone ----
  const now = () => JSON.stringify(doc);
  const load = s => { const o = JSON.parse(s); for (const k of Object.keys(doc)) delete doc[k]; Object.assign(doc, o); };
  const keep = () => { undo.push(now()); if (undo.length > 60) undo.shift(); redo.length = 0; };
  const save = () => { if (!still && note(id)) patch(id, { title: (doc.root.t || '').trim(), map: now(), body: outline(doc.root) }); };
  const changed = () => { lay = layoutMap(doc); save(); paint(); };
  const step = (from, to) => { if (!from.length) return; to.push(now()); load(from.pop()); if (picked && !rowOf(picked)) picked = null; typing = null; changed(); bars(); };

  // ---- drawn ----
  let due = 0;
  const paint = () => { if (!due) due = requestAnimationFrame(() => { due = 0; draw(); }); };
  function draw() {
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth, hh = canvas.clientHeight, dark = isDark();
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); if (!fitted) { fitted = true; fit(); } }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = dark ? '#14152B' : '#F6F7FB'; g.fillRect(0, 0, w, hh);
    let gap = 26 * scale; while (gap < 18) gap *= 2;
    g.fillStyle = dark ? 'rgba(255,255,255,.07)' : 'rgba(30,34,51,.09)';
    for (let x = ((pan.x % gap) + gap) % gap; x < w; x += gap) for (let y = ((pan.y % gap) + gap) % gap; y < hh; y += gap) { g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }
    g.translate(pan.x, pan.y); g.scale(scale, scale);
    drawMap(g, lay, dark, { selected: picked, target, found: found() });
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }
  function fit() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    scale = Math.min(1.15, Math.max(0.2, Math.min((w - 48) / lay.w, (hh - 230) / lay.h)));
    pan = { x: w / 2 - (lay.x + lay.w / 2) * scale, y: hh / 2 - 10 - (lay.y + lay.h / 2) * scale }; paint();
  }
  /** Brings an idea into sight, clear of the bars. */
  function show(i, centre) {
    const b = lay.boxes.find(x => x.node.id === i);
    if (!b) return;
    const w = canvas.clientWidth, hh = canvas.clientHeight, x = b.cx * scale + pan.x, y = b.cy * scale + pan.y, mx = Math.min(w / 2, b.w * scale / 2 + 24);
    if (centre || x < mx || x > w - mx || y < 90 || y > hh - 170) { pan.x += (centre ? w / 2 : Math.min(Math.max(x, mx), w - mx)) - x; pan.y += (centre ? hh / 2 - 40 : Math.min(Math.max(y, 90), hh - 170)) - y; }
    paint();
  }

  // ---- ideas ----
  const full = () => { if (all().length < MOST) return false; toast(`A map holds ${MOST} ideas.`); return true; };
  function addTo(parent, index) {
    if (still || full()) return;
    keep();
    const i = newIdea(); delete parent.f; (parent.k ||= []).splice(index ?? parent.k.length, 0, i);
    fresh = i.id; picked = typing = i.id; changed(); bars(); show(i.id);
  }
  const child = r => addTo(r.node), sibling = r => addTo(r.parent, r.i + 1);
  const type = i => { if (still) return; finish(); keep(); picked = typing = i; styling = false; bars(); show(i); };
  function finish() {
    if (!typing) return;
    const r = rowOf(typing); typing = null;
    // an idea added and left without a word goes again
    if (r?.parent && r.node.id === fresh && !r.node.t?.trim() && !r.node.k) { removeIdea(r); picked = r.parent.id; }
    fresh = null; changed(); bars();
  }
  const drop = r => { keep(); removeIdea(r); picked = r.parent.id; styling = false; changed(); bars(); };
  const fold = n => { keep(); if (n.f) delete n.f; else n.f = true; changed(); bars(); };
  const restyle = (n, fields) => { keep(); for (const [k, v] of Object.entries(fields)) if (v === undefined) delete n[k]; else n[k] = v; changed(); bars(); };

  // ---- the hand on it ----
  const fingers = new Map();
  let press = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.button > 1) return;
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (fingers.size > 1) { press = { ...press, pinch: true }; target = null; return; }
    const x = (e.offsetX - pan.x) / scale, y = (e.offsetY - pan.y) / scale, badge = badgeAt(lay, x, y), b = badge ? null : hit(lay, x, y);
    press = { x: e.offsetX, y: e.offsetY, badge, b, moving: !still && e.button === 0 && b?.parent ? b : null, gone: false };
  });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId);
    if (!f) { const x = (e.offsetX - pan.x) / scale, y = (e.offsetY - pan.y) / scale; canvas.style.cursor = badgeAt(lay, x, y) || hit(lay, x, y) ? 'pointer' : 'grab'; return; }
    const dx = e.offsetX - f.x, dy = e.offsetY - f.y;
    if (fingers.size > 1) {
      const other = [...fingers.entries()].find(([i]) => i !== e.pointerId)[1], was = Math.hypot(f.x - other.x, f.y - other.y), is = Math.hypot(e.offsetX - other.x, e.offsetY - other.y);
      zoom(is / (was || 1), (e.offsetX + other.x) / 2, (e.offsetY + other.y) / 2); pan.x += dx / 2; pan.y += dy / 2;
    } else if (press && !press.pinch) {
      if (!press.gone && Math.hypot(e.offsetX - press.x, e.offsetY - press.y) > 6) { press.gone = true; if (press.moving) { finish(); keep(); picked = press.moving.node.id; styling = false; bars(); } }
      if (press.gone && press.moving) {
        const n = press.moving.node; n.dx = (n.dx || 0) + dx / scale; n.dy = (n.dy || 0) + dy / scale; lay = layoutMap(doc);
        const me = lay.boxes.find(b => b.node.id === n.id), over = hit(lay, (e.offsetX - pan.x) / scale, (e.offsetY - pan.y) / scale, me);
        target = over && over !== me?.parent ? over.node.id : null;
      } else if (press.gone) { pan.x += dx; pan.y += dy; canvas.style.cursor = 'grabbing'; }
    }
    f.x = e.offsetX; f.y = e.offsetY; paint();
  });
  const lift = (e, off) => {
    if (!fingers.delete(e.pointerId) || fingers.size) return;
    const p = press; press = null;
    if (!p) return;
    if (p.moving && p.gone) {
      const r = rowOf(p.moving.node.id), to = target && rowOf(target);
      if (r && to && !p.pinch) { removeIdea(r); delete r.node.dx; delete r.node.dy; delete to.node.f; (to.node.k ||= []).push(r.node); }
      target = null; return changed();
    }
    if (off || p.gone || p.pinch) return;
    if (p.badge) return fold(p.badge.node);
    if (!p.b) { finish(); picked = null; styling = false; paint(); return bars(); }
    const i = p.b.node.id;
    if (typing === i) return;
    if (!typing && picked === i) return type(i);
    finish(); styling = false; picked = rowOf(i) ? i : null; paint(); bars();
  };
  canvas.addEventListener('pointerup', e => lift(e)); canvas.addEventListener('pointercancel', e => lift(e, true));
  const zoom = (k, x, y) => { const next = Math.min(3, Math.max(0.2, scale * k)); pan.x = x - (x - pan.x) * next / scale; pan.y = y - (y - pan.y) * next / scale; scale = next; paint(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) >= 50 && !e.deltaX) zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.offsetX, e.offsetY); else { pan.x -= e.shiftKey ? e.deltaY : e.deltaX; pan.y -= e.shiftKey ? 0 : e.deltaY; paint(); } }, { passive: false });
  root.addEventListener('keydown', e => {
    const field = e.target.matches('input,textarea'), mod = e.ctrlKey || e.metaKey, r = picked && rowOf(picked);
    if (mod && !field && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? step(redo, undo) : step(undo, redo); }
    if (mod && !field && (e.key === '+' || e.key === '=')) { e.preventDefault(); return zoom(1.25, canvas.clientWidth / 2, canvas.clientHeight / 2); }
    if (mod && !field && e.key === '-') { e.preventDefault(); return zoom(0.8, canvas.clientWidth / 2, canvas.clientHeight / 2); }
    if (mod && !field && e.key === '0') { e.preventDefault(); return fit(); }
    if (field || !r || still || mod) return;
    if (e.key === 'Tab' && !e.shiftKey && document.activeElement === canvas) { e.preventDefault(); child(r); }
    else if (e.key === 'Enter' && document.activeElement === canvas) { e.preventDefault(); r.parent ? sibling(r) : child(r); }
    else if (e.key === 'F2') { e.preventDefault(); type(picked); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && r.parent) { e.preventDefault(); drop(r); }
    else if (e.key === 'Escape') { e.stopPropagation(); picked = null; styling = false; paint(); bars(); }
  });

  // ---- the bars ----
  const key = (name, label, act, { lit, off, colour } = {}) => h('button', { className: 'key' + (lit ? ' lit' : ''), ariaLabel: label, title: label, disabled: off, style: colour ? `color:${colour}` : null, onclick: act }, icon(name, 20));
  const bar = (...kids) => lens(h('div', { className: 'glass bar' }, kids));
  const swatch = (colour, on, label, act) => h('button', { className: 'swatch' + (on ? ' on' : ''), style: `background:${colour}`, ariaLabel: label, title: label, ariaPressed: String(on), onclick: act });
  function bars() {
    const exp = circle('file-down', 'Export mind map', () => menu(exp, [['Save as PNG image', 'image-plus', () => send('png')], ['Save as PDF', 'file-text', () => send('pdf')], ['Export as OPML', 'file-output', () => send('opml')]]));
    const more = circle('ellipsis', 'More options', () => options(more));
    head.replaceChildren(...(find !== null ? finder() : [backButton(() => { if (outlining()) return outlineOff(); finish(); back(); }), h('b', {}, still ? 'Mind map' : titleOf({ ...note(id), title: doc.root.t })),
      !still && circle('undo-2', 'Undo', () => step(undo, redo)), !still && circle('redo-2', 'Redo', () => step(redo, undo)), exp, more].filter(Boolean)));
    zoomHud.hidden = outlining();
    const r = picked && rowOf(picked), n = r?.node;
    if (still) return foot.replaceChildren(pill('Make it a mind map', () => { const made = add('Map', { title: (doc.root.t || '').trim(), map: now(), body: outline(doc.root), folder: source.folder }); swap({ note: made.id, map: null }); }, { tint: candy.Sky, name: 'list-tree' }), circle('maximize-2', 'Fit to screen', fit, 48));
    if (outlining()) return foot.replaceChildren();
    if (typing && n) {
      const t = h('textarea', { rows: 1, value: n.t || '', placeholder: r.parent ? 'New idea' : 'Central idea', ariaLabel: 'Idea',
        oninput: e => { n.t = e.target.value.replace(/\n/g, ' '); e.target.style.height = 'auto'; e.target.style.height = Math.min(90, e.target.scrollHeight) + 'px'; changed(); show(n.id); },
        onkeydown: e => {
          if (e.isComposing) return;
          if (e.key === 'Enter') { e.preventDefault(); finish(); canvas.focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); canvas.focus(); }
          else if (e.key === 'Tab' && !e.shiftKey && n.t?.trim()) { e.preventDefault(); const x = n.id; finish(); child(rowOf(x)); }
        } });
      const next = f => () => { const x = n.id; finish(); const y = rowOf(x); if (y) f(y); };
      foot.replaceChildren(h('p', { className: 'maphint' }, 'Enter to save · Tab for child branch · Esc to finish'), h('div', { className: 'glass bar typing' }, t, circle('plus', 'Child', next(child), 44), r.parent && circle('rows-3', 'Sibling', next(sibling), 44), h('button', { className: 'circle go', ariaLabel: 'Done', onclick: () => { finish(); canvas.focus(); } }, icon('check', 20))));
      t.focus({ preventScroll: true }); return t.select();
    }
    if (n) {
      const depth = lay.boxes.find(b => b.node === n)?.depth ?? 0, bold = n.b ?? depth <= 1, size = n.z || 1, align = n.al || 0, put = f => () => restyle(n, f);
      const colDot = n.c >= 0 ? branchColours[n.c % branchColours.length] : null;
      return foot.replaceChildren(...(styling ? [
        bar(key('bold', 'Bold', put({ b: !bold }), { lit: bold }), key('italic', 'Italic', put({ i: n.i ? undefined : true }), { lit: n.i }), key('underline', 'Underline', put({ u: n.u ? undefined : true }), { lit: n.u }), key('strikethrough', 'Strikethrough', put({ s: n.s ? undefined : true }), { lit: n.s }),
          key('a-arrow-down', 'Smaller', put({ z: SIZES.findLast(s => s < size - 0.01) }), { off: size <= SIZES[0] }), key('a-arrow-up', 'Larger', put({ z: SIZES.find(s => s > size + 0.01) }), { off: size >= SIZES.at(-1) }),
          key(align < 0 ? 'align-left' : align ? 'align-right' : 'align-center', 'Alignment', put({ al: align === 0 ? -1 : align < 0 ? 1 : undefined }), { lit: align })),
        bar(swatch('currentColor', !n.tc, 'Text colour', put({ tc: undefined })), ...textInks.map(c => swatch(c, !!n.tc && fromArgb(n.tc).toUpperCase() === c, 'Text colour ' + c, put({ tc: toArgb(c) }))), h('hr'), swatch('transparent', !n.hc, 'No highlight', put({ hc: undefined })), ...highlights.map(c => swatch(c, !!n.hc && fromArgb(n.hc).toUpperCase() === c, 'Highlight ' + c, put({ hc: toArgb(c) })))),
        r.parent && bar(swatch(`conic-gradient(${[...branchColours, branchColours[0]].join()})`, !(n.c >= 0), 'Branch colour', put({ c: undefined })), ...branchColours.map((c, i) => swatch(c, n.c === i, 'Branch colour ' + c, put({ c: i })))),
      ].filter(Boolean) : [h('p', { className: 'maphint' }, 'Tab: child · Enter: sibling · F2: edit · Del: delete')]), bar(key('plus', 'Child', () => child(r)), r.parent && key('rows-3', 'Sibling', () => sibling(r)), key('pencil', 'Edit', () => type(n.id)), key('palette', 'Colours & style', () => { styling = !styling; bars(); }, { lit: styling, colour: colDot }),
        n.k?.length && key(n.f ? 'eye' : 'eye-off', n.f ? 'Unfold' : 'Fold', () => fold(n)), r.parent && key('trash-2', 'Delete', () => drop(r), { colour: candy.Tomato })));
    }
    foot.replaceChildren(h('p', { className: 'maphint' }, 'Click an idea to pick · Double-click to edit · Drag to pan or reparent'), h('div', { className: 'pair' }, pill('Add idea', () => child(all()[0]), { tint: candy.Sky, name: 'plus' }), circle('maximize-2', 'Fit to screen', fit, 48)));
  }
  function finder() {
    const n = h('small', {}), to = d => { const f = found(); if (!f.length) return; at = (at + d + f.length) % f.length; picked = f[at]; show(picked, true); tell(); }, tell = () => { const f = found(); n.textContent = !find.trim() ? '' : f.length ? `${at + 1} of ${f.length}` : 'No matches'; };
    const i = h('input', { value: find, placeholder: 'Find in this map', ariaLabel: 'Find in this map', oninput: e => { find = e.target.value; at = 0; to(0); tell(); paint(); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); to(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); shut(); } } });
    const shut = () => { find = null; paint(); bars(); };
    setTimeout(() => i.focus());
    return [h('div', { className: 'glass bar finding' }, icon('search', 18), i, n, key('chevron-up', 'Previous', () => to(-1)), key('chevron-down', 'Next', () => to(1)), key('x', 'Close search', shut))];
  }
  function options(at2) {
    const pick = (items, now2, act) => menu(at2, items.map(([k, label]) => [label, '', () => act(k), { ticked: (now2 || items[0][0]) === k }]));
    menu(at2, [
      ['Fit to screen', 'maximize-2', fit], !outlining() && ['Search in map', 'search', () => { finish(); find = ''; at = 0; bars(); }], !still && [outlining() ? 'Map view' : 'Outline view', 'list', () => (outlining() ? outlineOff() : outlineOn())],
      ['Layout', 'list-tree', () => pick(LAYOUTS, doc.layout === 'balanced' ? 'both' : doc.layout, k => { keep(); doc.layout = k; changed(); fit(); })],
      ['Direction', 'align-right', () => pick(DIRECTIONS, doc.dir, k => { keep(); if (k === 'auto') delete doc.dir; else doc.dir = k; changed(); fit(); })],
      ['Save as image', 'image-plus', () => send('png')], ['Save as PDF', 'file-text', () => send('pdf')], ['Export as OPML', 'file-output', () => send('opml')],
      ...(still ? [] : [[note(id).pinned ? 'Unpin' : 'Pin to the top', 'pin', () => patch(id, { pinned: !note(id).pinned })], ['Move to folder', 'folder-open', () => pickFolder(id, at2)], ...extras(id), ['Delete', 'trash-2', () => dropNote(id), { danger: true }]]),
    ]);
  }
  function send(kind) {
    const name = (doc.root.t || 'Mind map').trim().slice(0, 60);
    const done = b => { saveBlob(b, `${name}.${kind}`); toast('Saved to Downloads'); };
    if (kind === 'opml') return done(new Blob([opml(doc)], { type: 'text/x-opml' }));
    const c = mapImage(doc, kind === 'png' && isDark());
    if (kind === 'png') return c.toBlob(done, 'image/png');
    c.toBlob(b => import('./pdf.js').then(({ combine }) => combine([b])).then(done, () => toast('The PDF couldn’t be made. Try again.')), 'image/jpeg', 0.95);
  }

  // ---- as an outline ----
  const outlining = () => !list.hidden;
  const outlineOn = focus => { finish(); picked = null; styling = false; list.hidden = false; drawOutline(focus); bars(); };
  const outlineOff = () => { list.hidden = true; lay = layoutMap(doc); bars(); fit(); };
  function drawOutline(focus) {
    const ideas = rows(doc.root), after = f => { save(); drawOutline(f); };
    const addRow = r => { if (full()) return; const i = newIdea(); if (r) r.parent.k.splice(r.i + 1, 0, i); else (doc.root.k ||= []).push(i); after(i.id); };
    const line = (r, x) => h('li', { style: `--d:${Math.min(r.depth, 8)}` }, h('i', {}), h('input', { value: r.node.t || '', placeholder: 'New idea', ariaLabel: 'Idea', data: { id: r.node.id }, onfocus: keep, oninput: e => { r.node.t = e.target.value; save(); }, onkeydown: e => {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); addRow(r); } else if (e.key === 'Tab') { e.preventDefault(); (e.shiftKey ? outdent : indent)(r); after(r.node.id); }
      else if (e.key === 'Backspace' && !e.target.value && !r.node.k) { e.preventDefault(); removeIdea(r); after(ideas[x - 1]?.node.id); }
    } }), key('chevron-left', 'Outdent', () => { outdent(r); after(r.node.id); }, { off: !r.above }), key('chevron-right', 'Indent', () => { indent(r); after(r.node.id); }, { off: !r.i }), key('x', 'Delete', () => { keep(); removeIdea(r); after(); }));
    list.replaceChildren(h('div', { className: 'sheetof' }, h('input', { className: 'name', value: doc.root.t || '', placeholder: 'Central idea', ariaLabel: 'Central idea', oninput: e => { doc.root.t = e.target.value; save(); } }), h('ul', {}, ideas.map(line)), h('button', { className: 'additem', onclick: () => addRow() }, icon('plus', 24), 'Add idea')));
    if (focus) list.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  }

  new ResizeObserver(paint).observe(canvas);
  root.refresh = () => { if (still || typing || press || outlining()) return; const s = note(id)?.map; if (s && s !== now()) { load(s); lay = layoutMap(doc); if (picked && !rowOf(picked)) picked = null; paint(); bars(); } };
  root.repaint = paint;
  bars();
  if (!still && !doc.root.t && !doc.root.k) { picked = typing = doc.root.id; setTimeout(bars); }
  return root;
}
