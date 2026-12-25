const Drive = {
  token: null, expires: 0, user: '', folder: null,
  connected() { return !!this.token && Date.now() < this.expires; },
  auth() {
    if (this.connected()) return Promise.resolve();
    if (!CONFIG.CLIENT_ID) return Promise.reject(Error('Add your Client ID in js/config.js first'));
    if (!window.google) return Promise.reject(Error('Google sign-in has not loaded. Check your connection.'));
    return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => {
        if (r.error) return no(Error(r.error));
        this.token = r.access_token; this.expires = Date.now() + (r.expires_in - 60) * 1000; ok();
      },
      error_callback: () => no(Error('Google sign-in was closed or blocked'))
    }).requestAccessToken());
  },
  async api(path, opt = {}) {
    await this.auth();
    const url = path.startsWith('http') ? path : 'https://www.googleapis.com/drive/v3/' + path;
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + this.token, ...opt.headers } });
    if (r.status === 401) { this.token = null; throw Error('Access expired. Try again to reconnect.'); }
    if (!r.ok) throw Object.assign(Error(r.status === 404 ? 'File not found in this Drive account' : 'Drive error ' + r.status), { status: r.status });
    return r;
  },
  async connect() {
    const d = await (await this.api('about?fields=user')).json();
    this.user = d.user.emailAddress || d.user.displayName;
  },
  disconnect() {
    if (this.token) google.accounts.oauth2.revoke(this.token, () => {});
    this.token = this.folder = null; this.user = '';
  },
  json(body, method = 'POST') { return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; },
  async getFolder() {
    const mime = 'application/vnd.google-apps.folder';
    const q = encodeURIComponent(`name='${CONFIG.FOLDER}' and mimeType='${mime}' and trashed=false`);
    const found = (await (await this.api('files?q=' + q)).json()).files[0];
    return (found || await (await this.api('files', this.json({ name: CONFIG.FOLDER, mimeType: mime }))).json()).id;
  },
  async upload(file, type, progress) {
    await this.auth();
    const folder = await this.getFolder();
    const start = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', this.json({ name: file.name, mimeType: type, parents: [folder] }));
    const url = start.headers.get('Location');
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('PUT', url);
      x.upload.onprogress = e => progress(Math.round(e.loaded / e.total * 100));
      x.onload = () => x.status < 300 ? ok(JSON.parse(x.responseText).id) : no(Error('Upload failed (' + x.status + ')'));
      x.onerror = () => no(Error('Upload failed. Check your connection.'));
      x.send(file);
    });
  },
  async blob(id) { return (await this.api(`files/${encodeURIComponent(id)}?alt=media`)).blob(); },
  trash(id) { return this.api('files/' + encodeURIComponent(id), this.json({ trashed: true }, 'PATCH')); }
};
