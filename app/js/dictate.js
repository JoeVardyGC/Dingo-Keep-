// Speaking instead of typing, with the browser's own speech recognition. Some browsers send the sound to
// their maker to turn it into words, so that is said before the first time.
import { candy, dialog, h, icon, toast } from './ui.js';

const Ear = window.SpeechRecognition || window.webkitSpeechRecognition, TOLD = 'dingo.spoke', android = /Android/i.test(navigator.userAgent);
let live = null;
export const stopListening = () => live?.stop();
/** Listens until stopped, or until [at] leaves the screen; [say] gets each thing said. */
export function listen(at, say) {
  if (live) return live.stop();
  if (!Ear) return toast('This browser can’t turn speech into words. Try Chrome, Edge or Safari, or the microphone on your keyboard.');
  let told = false; try { told = !!localStorage.getItem(TOLD); } catch { /* asked each time */ }
  if (told) return start(at, say);
  dialog({ title: 'Speak to type', name: 'mic', tint: candy.Tomato, body: 'Your browser turns your speech into words. Chrome, Edge and Safari may send the sound to Google, Microsoft or Apple to do it. Dingo keeps only the words, not the sound.', yes: 'Start', go: () => { try { localStorage.setItem(TOLD, '1'); } catch { /* asked again next time */ } start(at, say); } });
}
function start(at, say) {
  const ear = new Ear(), words = h('span', { ariaLive: 'polite' }, 'Listening…'), bar = h('div', { className: 'listening', role: 'status' }, h('i', {}, icon('mic', 18)), words, h('button', { onclick: () => me.stop() }, 'Done'));
  let on = true, heard = Date.now();
  const me = live = { stop() { if (!on) return; on = false; live = null; clearInterval(watch); bar.remove(); try { ear.stop(); } catch { /* not started */ } } };
  const watch = setInterval(() => { if (!at.isConnected || document.visibilityState === 'hidden' || Date.now() - heard > 60_000) me.stop(); }, 500);
  // Android's Chrome repeats itself when listening without a break, so there it starts again after each sentence
  Object.assign(ear, { lang: navigator.language, continuous: !android, interimResults: true, maxAlternatives: 1 });
  ear.onresult = e => {
    heard = Date.now(); let now = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (!t) continue; if (e.results[i].isFinal) { if (at.isConnected) say(t); } else now += ' ' + t; }
    words.textContent = now.trim() || 'Listening…';
  };
  ear.onerror = e => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    const was = on; me.stop();
    if (was) toast({ 'not-allowed': 'Allow the microphone for this page, then try again.', 'service-not-allowed': 'Speech typing is turned off in this browser.', network: 'Speech typing needs an internet connection in this browser.', 'audio-capture': 'No microphone was found.', 'language-not-supported': 'This browser can’t type speech in your language.' }[e.error] || 'Speech typing stopped. Try again.');
  };
  ear.onend = () => { if (on) setTimeout(() => { if (on) try { ear.start(); } catch { me.stop(); } }, 250); };
  document.body.append(bar);
  try { ear.start(); } catch { me.stop(); toast('Speech typing couldn’t start. Try again.'); }
}
/** [t] joined on to what's before it: a space where one is needed, a capital where a sentence starts. */
export const joined = (before, t) => (before && !/\s$/.test(before) ? ' ' : '') + (!before.trim() || /[.!?\n]\s*$/.test(before) ? t[0].toUpperCase() + t.slice(1) : t);
