const Store = {
  key: 'jobtrack.v1', broken: false,
  data: { apps: [], saved: [], resumes: [], prefs: {} },
  valid(d) {
    const list = (a, k) => Array.isArray(a) && a.every(x => x && /^[\w-]+$/.test(x.id) && typeof x[k] === 'string');
    return !!d && list(d.apps, 'companyName') && d.apps.every(a => Array.isArray(a.history)) && list(d.saved, 'companyName') && list(d.resumes, 'displayName');
  },
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (this.valid(d)) this.data = d; else this.broken = true;
    } catch { this.broken = true; }
  },
  save() {
    if (this.broken) return false; // never overwrite data we could not read
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); return true; } catch { return false; }
  }
};
