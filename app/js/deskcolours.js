// Dingo wears the colours of the desktop it is linked to (Settings, Link to my desktop). Only the
// computer whose own small program answers has any; everywhere else nothing is asked and nothing changes.
import { linked, onLink } from './desktop.js';
import { wearDesk } from './ui.js';

const AT = 'http://127.0.0.1:47615/theme', KEY = 'dingo.deskcolours';
const good = c => c && [c.accent, c.soft].every(v => /^#[0-9a-f]{6}$/i.test(v));
const rest = ms => new Promise(r => setTimeout(r, ms));
let running = false;
function wear(c) {
  try { c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY); } catch { /* it asks again next time */ }
  wearDesk(c);
}
async function follow() {
  if (running || !linked()) return;
  running = true;
  let version = '', slow = 5000;
  while (linked()) {
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 40_000);
    try {
      const r = await fetch(`${AT}?after=${version}`, { signal: stop.signal, cache: 'no-store', credentials: 'omit' });
      if (!r.ok) throw new Error('desktop ' + r.status);
      const got = await r.json();
      if (!good(got)) throw new Error('no colours');
      if (got.version !== version && linked()) wear({ accent: got.accent, soft: got.soft });
      version = got.version; slow = 5000;
    } catch { version = ''; await rest(slow); slow = Math.min(slow * 2, 300_000); }
    finally { clearTimeout(late); }
  }
  running = false; wear(null);
}
export function startDeskColours() {
  onLink(() => { if (linked()) follow(); else wear(null); });
  if (!linked()) return;
  try { const kept = JSON.parse(localStorage.getItem(KEY)); if (good(kept)) wearDesk(kept); } catch { /* the desktop tells it again */ }
  follow();
}
