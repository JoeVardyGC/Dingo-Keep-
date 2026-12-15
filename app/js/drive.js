// Google Drive, only the app's own hidden folder (appDataFolder).
const API = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export class DriveError extends Error { constructor(status) { super('drive-' + status); this.status = status; } }

export class Drive {
  constructor(token, fetcher = (...a) => fetch(...a)) { this.token = token; this.fetch = fetcher; }
  async call(url, options = {}) {
    const res = await this.fetch(url, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + this.token } });
    if (!res.ok) throw new DriveError(res.status);
    return res;
  }
  async user() { return (await (await this.call(`${API}/about?fields=${encodeURIComponent('user(emailAddress,displayName)')}`)).json()).user; }
  async list() {
    const out = []; let page = '';
    do {
      const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: 'nextPageToken,files(id,name,size,version,modifiedTime)' });
      if (page) q.set('pageToken', page);
      const body = await (await this.call(`${API}/files?${q}`)).json();
      out.push(...(body.files || [])); page = body.nextPageToken || '';
    } while (page);
    return out;
  }
  async text(id) { return (await this.call(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text(); }
  async blob(id) { return (await this.call(`${API}/files/${encodeURIComponent(id)}?alt=media`)).blob(); }
  async create(name, blob) {
    const edge = 'artefact-' + crypto.randomUUID();
    const meta = JSON.stringify({ name, parents: ['appDataFolder'] });
    // Drive takes up to 5 MB in one request; anything larger goes through an upload session
    if (blob.size > 5_000_000) {
      const res = await this.call(`${UPLOAD}/files?uploadType=resumable&fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: meta });
      const to = new URL(res.headers.get('Location'));
      if (to.origin !== 'https://www.googleapis.com') throw new DriveError(0);
      await this.call(to.href, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
      return;
    }
    const body = new Blob([`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${edge}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${edge}--\r\n`]);
    await this.call(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + edge }, body });
  }
  async update(id, blob) {
    await this.call(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'Content-Type': blob.type }, body: blob });
  }
  async remove(id) { await this.call(`${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(e => { if (e.status !== 404) throw e; }); }
}

/** The same folder kept in this tab's memory: sample notes and tests. */
export class MemoryDrive {
  constructor() { this.files = new Map(); this.next = 1; }
  async list() { return [...this.files.values()].map(({ blob, ...f }) => ({ ...f, size: blob.size })); }
  async text(id) { return this.files.get(id).blob.text(); }
  async blob(id) { return this.files.get(id).blob; }
  async create(name, blob) { const id = 'f' + this.next++; this.files.set(id, { id, name, blob, version: 1, modifiedTime: new Date().toISOString() }); }
  async update(id, blob) { const f = this.files.get(id); f.blob = blob; f.version++; f.modifiedTime = new Date().toISOString(); }
  async remove(id) { this.files.delete(id); }
}
