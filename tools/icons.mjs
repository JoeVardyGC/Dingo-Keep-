// Gathers the project's bundled Lucide icons (ISC licence) into one sheet: node tools/icons.mjs <icons folder>
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const dir = process.argv[2];
const names = `a-arrow-down a-arrow-up align-center align-left align-right align-justify arrow-left audio-lines bold brush-cleaning camera check chevron-down chevron-left chevron-right chevron-up circle-dot cloud cloud-upload code-xml combine contrast copy crop download droplet ellipsis external-link eye eye-off file file-text files flip-horizontal-2 folder folder-open folder-plus grip-vertical heading image image-plus images info italic layers layout-grid list list-checks list-tree lock lock-open maximize-2 mic minus moon move palette pause pen-line pencil pin play plus rotate-ccw rotate-cw rows-3 save scan-text scroll-text search settings share-2 sliders-horizontal smartphone sparkles square-pen strikethrough sun swatch-book trash-2 type underline undo-2 redo-2 user-round wrench x file-down folder-open-dot file-output spline star scan scissors file-archive file-image file-plus file-pen-line file-stack signature headphones volume-2 zoom-in zoom-out house clock arrow-up-down file-scan message-square tag archive bell calendar-plus`.split(' ');
const out = [], missing = [];
for (const n of names) {
  let s; try { s = readFileSync(`${dir}/${n}.svg`, 'utf8'); } catch { missing.push(n); continue; }
  const inner = s.replace(/<!--[\s\S]*?-->/g, '').match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1].replace(/\s+/g, ' ').trim();
  out.push(`<symbol id="${n}" viewBox="0 0 24 24">${inner}</symbol>`);
}
// Lucide's qr-code, which the phone app draws itself
out.push('<symbol id="qr-code" viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"/></symbol>');
writeFileSync(new URL('../app/assets/icons.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg">\n${out.join('\n')}\n</svg>\n`);
copyFileSync(`${dir}/LICENSE-lucide.txt`, new URL('../app/assets/licences/LICENSE-lucide.txt', import.meta.url));
console.log(out.length, 'icons; not bundled:', missing.join(' ') || 'none');
