// Draws Dingo's name by hand: one round brush, leaning, as a mark and as the app's icon. node tools/logo.mjs
import { writeFileSync } from 'node:fs';
const out = p => new URL('../app/' + p, import.meta.url);
// each letter as its strokes, upright; the lean is added to the whole word
const word = [
  'M70 34 C66 66 64 100 62 134', 'M34 46 C78 20 146 30 150 78 C153 120 108 142 44 134', // D
  'M184 84 C181 102 176 134 192 134 C206 134 214 112 218 88', 'M190 54 L190.1 54', // i
  'M218 88 C216 106 215 122 214 134 C218 108 234 82 250 86 C268 91 246 134 268 134 C284 134 294 120 300 108', // n
  'M348 94 C326 74 298 92 298 113 C298 138 332 142 346 112 C350 103 351 96 352 88 C352 126 350 158 338 174 C324 192 296 184 302 168 C309 150 352 146 382 122', // g
  'M414 86 C392 84 382 102 384 116 C387 134 404 138 417 133 C434 126 440 106 431 94 C426 87 418 85 408 90 C422 106 446 106 466 88', // o
];
const strokes = (w, colour) => `<g fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" transform="translate(34 0) skewX(-14)">${word.map(d => `<path d="${d}"/>`).join('')}</g>`;
writeFileSync(out('assets/img/mark.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 14 478 188">${strokes(17, '#fff')}</svg>\n`);

const blobs = `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd34d"/><stop offset="1" stop-color="#ff7a3c"/></linearGradient><linearGradient id="b" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#7a3df0"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff5b6e"/><stop offset="1" stop-color="#b02be0"/></linearGradient></defs>
<path fill="url(#a)" opacity=".92" d="M96 92C176 18 330 14 396 92C452 160 418 262 318 270C236 276 190 330 112 296C34 260 28 156 96 92Z"/>
<path fill="url(#b)" opacity=".86" d="M404 168C486 186 526 290 472 380C424 460 300 470 236 418C176 368 200 300 262 262C318 226 344 154 404 168Z"/>
<path fill="url(#c)" opacity=".8" d="M74 224C150 168 262 214 338 232C424 252 440 340 366 396C286 456 142 470 72 402C16 346 12 270 74 224Z"/>`;
const icon = full => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${full ? `<rect width="512" height="512" fill="#ff8a4a"/><g transform="translate(-118 -118) scale(1.46)">${blobs}</g><g transform="translate(52 170) scale(.81)">${strokes(27, '#fff')}</g>` : `${blobs}<g transform="translate(34 162) scale(.88)">${strokes(25, '#fff')}</g>`}</svg>\n`;
writeFileSync(out('icon.svg'), icon(false));
if (process.argv[2]) writeFileSync(process.argv[2], icon(true)); // the square one, for the PNGs
