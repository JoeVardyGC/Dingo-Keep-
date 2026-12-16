// Client-side end-to-end vault encryption (PBKDF2-SHA256 + AES-256-GCM via WebCrypto).
// Plaintext content stays strictly in memory while unlocked and is never written to Drive.
const ITER = 250_000;
const enc = new TextEncoder(), dec = new TextDecoder();
const toB64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
const fromB64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

async function deriveKey(passphrase, salt, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Whether a note is protected with client-side WebCrypto E2E encryption. */
export const isVaulted = n => !!(n && n.vault && typeof n.vault.ct === 'string' && n.vault.ct.length > 0);

/** Encrypts a note's sensitive fields (body, items, archived, map) into a vault envelope. */
export async function encryptPayload(payload, passphrase) {
  if (!passphrase) throw new Error('empty-passphrase');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITER);
  const raw = enc.encode(JSON.stringify(payload));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw));
  return { v: 1, alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', iter: ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

/** Decrypts a vault envelope back into { body, items, archived, map }. Throws on wrong passphrase. */
export async function decryptPayload(vault, passphrase) {
  if (!vault?.ct || !vault?.iv || !vault?.salt) throw new Error('bad-vault');
  const salt = fromB64(vault.salt), iv = fromB64(vault.iv), ct = fromB64(vault.ct);
  const key = await deriveKey(passphrase, salt, Number(vault.iter) || ITER);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  return JSON.parse(dec.decode(plain));
}

/** Strips plaintext fields from a note and attaches its encrypted vault envelope. */
export async function sealNote(n, passphrase) {
  const payload = { body: n.body || '', items: n.items || [], archived: n.archived || [], ...(n.map ? { map: n.map } : {}) };
  const vault = await encryptPayload(payload, passphrase);
  return {
    title: (n.title || '').trim() || 'Encrypted note',
    body: '',
    items: [],
    archived: [],
    map: undefined,
    vault,
  };
}

// ---- session-only unlocked cache (memory only, never persisted) ---------------------------------
const opened = new Map(); // noteId -> { pass, payload }
let lastPass = '';

export const unlockedPayload = id => opened.get(id)?.payload || null;
export const unlockedPass = id => opened.get(id)?.pass || '';
export const unlockedCount = () => opened.size;
export const rememberedPass = () => lastPass;

export async function unlockNote(n, passphrase) {
  const payload = await decryptPayload(n.vault, passphrase);
  lastPass = passphrase;
  opened.set(n.id, { pass: passphrase, payload });
  return payload;
}

export function rememberOpen(id, passphrase, payload) {
  lastPass = passphrase;
  opened.set(id, { pass: passphrase, payload });
}

export function lockNote(id) { opened.delete(id); }

export function lockVault() {
  opened.clear();
  lastPass = '';
}
