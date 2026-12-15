// Dingo's logo: a D that is also a page with its corner turned down, and an ear up. node tools/logo.mjs
import { writeFileSync } from 'node:fs';
const defs = `<defs><linearGradient id="p" gradientUnits="userSpaceOnUse" x1="80" y1="70" x2="430" y2="470"><stop stop-color="#ffb12b"/><stop offset=".46" stop-color="#ff5a68"/><stop offset="1" stop-color="#8438f0"/></linearGradient><linearGradient id="q" gradientUnits="userSpaceOnUse" x1="92" y1="92" x2="214" y2="214"><stop stop-color="#fff3cf"/><stop offset="1" stop-color="#ffbf4a"/></linearGradient></defs>`;
const mark = `<path fill="url(#p)" fill-rule="evenodd" d="M196 120H250L338 56C356 42 381 51 385 73L400 166C436 196 456 238 456 286C456 388 380 462 270 462H124C98 462 80 444 80 418V236Z M186 276V352Q186 370 204 370H264C314 370 344 344 344 312C344 282 314 258 268 258H204Q186 258 186 276Z"/><path fill="url(#q)" d="M196 120V196C196 221 181 236 156 236H80Z"/>`;
// Nothing is behind it, except where a phone insists on filling its own shape (maskable) or paints
// see-through parts black (iPhone). 268 256 is the drawing's own middle.
const icon = size => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${size ? '0 0 512 512' : '46 34 444 444'}">${defs}${size ? `<rect width="512" height="512" fill="#fff"/><g transform="translate(256 256) scale(${size}) translate(-268 -256)">${mark}</g>` : mark}</svg>\n`;
writeFileSync(new URL('../app/icon.svg', import.meta.url), icon(0));
// for the PNGs: node tools/logo.mjs <folder>, then draw plain.svg at 192 and 512, mask.svg at 512 and apple.svg at 180
if (process.argv[2]) for (const [name, size] of [['plain', 0], ['mask', .72], ['apple', .9]]) writeFileSync(`${process.argv[2]}/${name}.svg`, icon(size));
