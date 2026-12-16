import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptPayload, encryptPayload, isVaulted, sealNote } from '../app/js/vault.js';
import { decode, emptyLibrary, encode, merge } from '../app/js/sync.js';

test('AES-256-GCM vault encrypts and decrypts note payloads with random IVs', async () => {
  const payload = { body: 'Top secret bank PIN 9876', items: [{ id: '1', text: 'Call lawyer', done: false }], archived: [] };
  const a = await encryptPayload(payload, 'correct-horse-battery');
  const b = await encryptPayload(payload, 'correct-horse-battery');
  assert.equal(a.alg, 'AES-GCM');
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ct, b.ct);
  assert.deepEqual(await decryptPayload(a, 'correct-horse-battery'), payload);
  await assert.rejects(() => decryptPayload(a, 'wrong-passphrase'));
});

test('sealed notes strip plaintext before Drive sync and survive library merge', async () => {
  const raw = { id: 'secret-1', kind: 'Text', title: 'Private Vault', body: 'My hidden seed phrase alpha beta', items: [], archived: [], created: 1, updated: 10 };
  const sealed = { ...raw, ...(await sealNote(raw, 'my-vault-pass')) };
  assert.equal(isVaulted(sealed), true);
  assert.equal(sealed.body, '');
  const json = encode({ ...emptyLibrary(), notes: [sealed] });
  assert.equal(json.includes('seed phrase'), false);
  const synced = merge(decode(json), emptyLibrary());
  assert.equal(isVaulted(synced.notes[0]), true);
  const plain = await decryptPayload(synced.notes[0].vault, 'my-vault-pass');
  assert.equal(plain.body, 'My hidden seed phrase alpha beta');
});
