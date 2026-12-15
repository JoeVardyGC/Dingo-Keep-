// Words typed into forms before, offered again. They stay on this device and go when its owner signs out.
import { prefs } from './ui.js';

const KEY = 'dingo.words';
export function knownWords() { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch { return []; } }
export function learnWord(w) { if (!prefs.suggest || w.length > 80) return; try { localStorage.setItem(KEY, JSON.stringify([w, ...knownWords().filter(x => x !== w)].slice(0, 30))); } catch { /* not kept */ } }
export const forgetWords = () => localStorage.removeItem(KEY);
