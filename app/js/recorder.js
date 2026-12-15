// Voice: recording in the dock, and playing a memo right on its card.
import { add, keepMedia, note, url } from './store.js';
import { toast } from './ui.js';

const LIMIT = 30 * 60_000, RATE = 16000;
let live = null;
export const recording = () => live;

export async function startRecording(onchange) {
  if (live) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('This browser can’t record. Use Import audio instead.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { return toast(e.name === 'NotAllowedError' ? 'Allow the microphone for this page, then try again.' : 'The microphone couldn’t be started. Another app may be using it.'); }
  if (live) { stream.getTracks().forEach(t => t.stop()); return; }
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), rec = new MediaRecorder(stream), parts = [];
  ear.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(ear);
  const buf = new Float32Array(ear.fftSize), me = live = { since: Date.now(), levels: [], rec };
  rec.ondataavailable = e => parts.push(e.data);
  const beat = setInterval(() => {
    ear.getFloatTimeDomainData(buf);
    me.levels.push(Math.min(1, Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length) * 5));
    if (Date.now() - me.since > LIMIT) me.stop();
    dispatchEvent(new Event('voicebeat'));
  }, 50);
  const end = () => { clearInterval(beat); stream.getTracks().forEach(t => t.stop()); live = null; onchange(); };
  const halt = () => new Promise(r => { if (rec.state === 'inactive') return r(); rec.onstop = r; rec.stop(); });
  me.cancel = async () => { await halt(); end(); ctx.close(); };
  me.stop = async () => {
    if (me.ending) return;
    me.ending = true;
    await halt(); end();
    try {
      const sound = await ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
      if (sound.duration < 0.5) toast('Too short to keep. Hold on a little longer.');
      else {
        const n = await keepSound(sound);
        toast('Voice note saved', 'Name it', () => dispatchEvent(new CustomEvent('namevoice', { detail: n.id })));
      }
    } catch { toast('Nothing was recorded.'); }
    ctx.close();
  };
  rec.start(1000); onchange();
}
/** As the phone keeps its memos: 16-bit mono WAV, which every device plays. */
async function keepSound(sound) {
  const off = new OfflineAudioContext(1, Math.ceil(sound.duration * RATE), RATE), src = off.createBufferSource();
  src.buffer = sound; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0), b = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const put = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + pcm.length * 2, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return add('Voice', { audio: keepMedia(new Blob([b], { type: 'audio/wav' }), 'wav'), duration: Math.round(sound.duration * 1000), wave: waveOf(pcm) });
}
function waveOf(pcm) {
  const step = Math.max(1, Math.floor(pcm.length / 48)), out = [];
  for (let i = 0; i < 48; i++) { let s = 0; for (let j = i * step; j < (i + 1) * step && j < pcm.length; j++) s += pcm[j] * pcm[j]; out.push(Math.sqrt(s / step)); }
  const top = Math.max(...out, 0.001);
  return out.map(v => Math.round(v / top * 100) / 100);
}
export async function importSound(file, folder = '') {
  const ext = file.name.split('.').pop().toLowerCase(), known = ['m4a', 'mp3', 'wav', 'aac', 'ogg', 'opus', 'flac', 'mp4'];
  const ctx = new AudioContext();
  try {
    const sound = await ctx.decodeAudioData(await file.arrayBuffer());
    add('Voice', { title: file.name.replace(/\.[^.]+$/, '').slice(0, 80), audio: keepMedia(file, known.includes(ext) ? ext : 'm4a'), duration: Math.round(sound.duration * 1000), wave: waveOf(sound.getChannelData(0)), folder });
    toast('Audio added to your desk');
  } catch { toast(`“${file.name}” can’t be played. Try an MP3, M4A or WAV.`); }
  ctx.close();
}

// ---- playing -----------------------------------------------------------------------------------
const audio = new Audio();
export const playing = { id: null, on: false, at: 0 };
const say = () => { playing.on = !audio.paused; playing.at = audio.duration ? audio.currentTime / audio.duration : 0; dispatchEvent(new Event('voiceplay')); };
for (const e of ['play', 'pause', 'timeupdate', 'ended']) audio.addEventListener(e, say);
export async function play(id) {
  if (playing.id === id) return audio.paused ? audio.play() : audio.pause();
  audio.pause(); playing.id = id;
  try { const u = await url(note(id).audio); if (playing.id !== id) return; audio.src = u; await audio.play(); }
  catch (e) { if (e.name !== 'AbortError') { playing.id = null; toast(e.message === 'missing' ? 'This recording isn’t in Drive yet. Open Dingo on your phone to send it.' : 'This recording can’t be played.'); } }
}
export function quiet() { audio.pause(); playing.id = null; }
