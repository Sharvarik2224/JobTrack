const $ = s => document.querySelector(s), D = () => Store.data;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString('en-CA');
const date = v => v ? new Date(v.length === 10 ? v + 'T00:00' : v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const STATUS = ['Applied', 'Assessment Pending', 'Assessment Completed', 'Interview Scheduled', 'Interview Completed', 'Selected / Offer', 'Rejected', 'No Response'];
const TYPES = ['Full-time', 'Internship'], METHODS = ['Direct Apply', 'Referral'];
const SOURCES = ['LinkedIn', 'Naukri', 'Company Career Page', 'Indeed', 'Wellfound', 'Referral', 'Other'];
const PAGES = { dashboard: 'Dashboard', applications: 'All applications', later: 'Apply later', followups: 'Follow-ups', resumes: 'Resume library', analytics: 'Analytics', settings: 'Settings & backup' };
let filter = { q: '', status: '', jobType: '', applicationMethod: '', from: '', to: '', sort: 'new' }, resumeQuery = '';

const toastEl = document.getElementById('toast');
function toast(msg) { const t = toastEl; t.textContent = msg; ($('dialog[open]') || document.body).append(t); clearTimeout(toast.t); toast.t = setTimeout(() => t.textContent = '', 3500); }
function commit(msg) { const ok = Store.save(); render(); toast(ok ? msg : 'Could not save. Browser storage is full, blocked or unreadable.'); return ok; }
function ask(msg) {
  const d = $('#confirm');
  d.innerHTML = `<p>${esc(msg)}</p><form method="dialog" class="bar"><button value="no">Cancel</button><button class="primary" value="yes">Confirm</button></form>`;
  d.returnValue = ''; d.showModal();
  return new Promise(ok => d.onclose = () => ok(d.returnValue === 'yes'));
}
function showModal(html) { const m = $('#modal'); m.innerHTML = html; if (!m.open) m.showModal(); }
const btn = (act, label, id = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const tag = s => `<span class="tag ${/Offer/.test(s) ? 'ok' : s === 'Rejected' ? 'bad' : /Pending|No Resp/.test(s) ? 'warn' : ''}">${esc(s)}</span>`;
const options = (list, v, blank) => (blank != null ? `<option value="">${blank}</option>` : '') + list.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const table = (heads, rows, empty) => rows.length ? `<div class="box"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${heads[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="box"><p class="mute">${empty}</p></div>`;

/* Forms */
function field(o, name, label, type = 'text', extra = '', when = '') {
  const v = o[name] ?? '';
  const input = Array.isArray(type) ? `<select name="${name}" ${extra}>${options(type, v)}</select>`
    : type === 'area' ? `<textarea name="${name}" rows="3">${esc(v)}</textarea>`
    : `<input name="${name}" type="${type}" value="${esc(v)}" ${extra}>`;
  return `<label class="${type === 'area' ? 'wide' : ''}" ${when ? `data-when="${when}"` : ''}>${label}${input}</label>`;
}
const jobFields = o => field(o, 'companyName', 'Company name') + field(o, 'jobTitle', 'Job title')
  + field(o, 'jobType', 'Job type', TYPES) + field(o, 'internshipDuration', 'Duration (months)', 'number', 'min="1" max="36"', 'jobType=Internship') + field(o, 'location', 'Location');
function conditions() {
  document.querySelectorAll('#modal [data-when]').forEach(el => {
    const [n, v] = el.dataset.when.split('=');
    el.hidden = $(`#modal [name=${n}]`).value !== v;
    el.querySelector('input').disabled = el.hidden;
  });
}
const resumeOptions = a => {
  const list = D().resumes.filter(r => r.available).map(r => [r.id, r.displayName]);
  if (a.resumeId && !list.some(r => r[0] === a.resumeId)) list.push([a.resumeId, a.resumeDisplayName + ' (removed)']);
  return options(list, a.resumeId, 'None');
};
const uploader = () => `<div class="wide bar"><input type="file" id="file" accept=".pdf,.doc,.docx" aria-label="Resume file"><input id="rname" placeholder="Display name" aria-label="Display name">${btn('upload', 'Upload to Drive')}<span id="progress"></span></div>`;

function appForm(app, savedId = '') {
  const a = { status: 'Applied', appliedDate: today(), jobType: 'Full-time', appliedVia: 'LinkedIn', ...app };
  showModal(`<h2>${a.id ? 'Edit' : 'Add'} application</h2><form class="grid" data-kind="apps" data-id="${esc(a.id || '')}" data-saved="${esc(savedId)}">
  <h3>Job</h3>${jobFields(a)}
  <h3>Application</h3>${field(a, 'status', 'Status', STATUS)}${field(a, 'appliedDate', 'Applied date', 'date')}${field(a, 'appliedVia', 'Applied via', SOURCES)}${field(a, 'otherSource', 'Other source', 'text', '', 'appliedVia=Other')}${field(a, 'applicationMethod', 'Application method', METHODS)}${field(a, 'referralPerson', 'Referral person', 'text', '', 'applicationMethod=Referral')}
  <h3>Job description</h3>${field(a, 'jdUrl', 'JD URL', 'text')}${field(a, 'roleSummary', 'Role summary')}
  <h3>Resume submitted</h3><label class="wide">Resume<select name="resumeId">${resumeOptions(a)}</select></label>${uploader()}
  <h3>Follow-up and notes</h3>${field(a, 'followUpDate', 'Follow-up date', 'date')}${field(a, 'notes', 'Notes', 'area')}
  <div class="wide bar"><button class="primary">Save application</button>${btn('close', 'Cancel')}</div></form>`);
  conditions();
}
function savedForm(s = {}) {
  s = { jobType: 'Full-time', source: 'LinkedIn', dateSaved: today(), ...s };
  showModal(`<h2>${s.id ? 'Edit saved job' : 'Save job for later'}</h2><form class="grid" data-kind="saved" data-id="${esc(s.id || '')}">${jobFields(s)}${field(s, 'applicationUrl', 'Application URL', 'text')}${field(s, 'source', 'Source', SOURCES)}${field(s, 'otherSource', 'Other source', 'text', '', 'source=Other')}${field(s, 'dateSaved', 'Date saved', 'date', 'readonly')}${field(s, 'notes', 'Notes', 'area')}<div class="wide bar"><button class="primary">Save job</button>${btn('close', 'Cancel')}</div></form>`);
  conditions();
}
async function setStatus(a, status) {
  if (a.status === status) return;
  a.history.push({ from: a.status, to: status, at: new Date().toISOString() });
  a.status = status; a.updatedAt = new Date().toISOString();
}
document.addEventListener('submit', async e => {
  const f = e.target; if (!f.dataset.kind) return;
  e.preventDefault();
  const kind = f.dataset.kind, v = Object.fromEntries(new FormData(f)), list = D()[kind];
  for (const k in v) v[k] = v[k].trim();
  for (const k of ['jdUrl', 'applicationUrl']) if (v[k] && !/^https?:\/\//i.test(v[k])) v[k] = 'https://' + v[k];
  v.internshipDuration = v.jobType === 'Internship' && v.internshipDuration ? +v.internshipDuration : null;
  if (kind === 'apps') {
    if (v.appliedVia !== 'Other') v.otherSource = '';
    if (v.applicationMethod !== 'Referral') v.referralPerson = '';
    const r = D().resumes.find(x => x.id === v.resumeId), old = list.find(x => x.id === f.dataset.id);
    v.resumeDisplayName = v.resumeId ? r?.displayName ?? old?.resumeDisplayName ?? '' : '';
    v.resumeOriginalFileName = v.resumeId ? r?.originalFileName ?? old?.resumeOriginalFileName ?? '' : '';
  } else if (v.source !== 'Other') v.otherSource = '';
  let item = list.find(x => x.id === f.dataset.id);
  if (!item) {
    const same = x => [x.companyName, x.jobTitle].join('|').toLowerCase() === [v.companyName, v.jobTitle].join('|').toLowerCase();
    if ((v.companyName || v.jobTitle) && list.some(same) && !await ask('This company and job title already exist here. Save another?')) return;
    item = { id: uid(), createdAt: new Date().toISOString() };
    if (kind === 'apps') Object.assign(item, { status: v.status, history: [{ from: null, to: v.status, at: item.createdAt }] });
    list.push(item);
  } else if (kind === 'apps') await setStatus(item, v.status);
  Object.assign(item, v, { updatedAt: new Date().toISOString() });
  const before = D().saved;
  if (f.dataset.saved) D().saved = before.filter(x => x.id !== f.dataset.saved);
  $('#modal').close();
  commit(kind === 'apps' ? 'Application saved' : 'Job saved');
});

/* Pages */
const appRows = list => list.map(a => [`<b>${esc(a.companyName || 'No company name')}</b>`, esc(a.jobTitle), esc(a.jobType), date(a.appliedDate),
  `<select data-status="${a.id}" aria-label="Status">${options(STATUS, a.status)}</select>`, esc(a.applicationMethod), esc(a.resumeDisplayName || 'None'),
  btn('view', 'View', a.id) + btn('edit', 'Edit', a.id) + btn('delApp', 'Delete', a.id, 'danger')]);
function results() {
  const f = filter, list = D().apps.filter(a => (a.companyName + ' ' + a.jobTitle).toLowerCase().includes(f.q.toLowerCase())
    && ['status', 'jobType', 'applicationMethod'].every(k => !f[k] || a[k] === f[k]) && (!f.from || a.appliedDate >= f.from) && (!f.to || (a.appliedDate && a.appliedDate <= f.to)))
    .sort((a, b) => f.sort === 'az' ? a.companyName.localeCompare(b.companyName) : (f.sort === 'old' ? 1 : -1) * a.appliedDate.localeCompare(b.appliedDate));
  return table(['Company', 'Job title', 'Type', 'Applied', 'Status', 'Method', 'Resume', 'Actions'], appRows(list), D().apps.length ? 'No applications match these filters.' : 'No applications yet. Add your first one.');
}
const follows = () => D().apps.filter(a => a.followUpDate && a.status !== 'Rejected').sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
const followTable = (list, edit) => table(['Company', 'Job title', 'Follow-up', 'Status'], list.map(a => [esc(a.companyName), esc(a.jobTitle),
  edit ? `<input type="date" data-follow="${a.id}" value="${a.followUpDate}" aria-label="Follow-up date">` : `<span class="${a.followUpDate < today() ? 'tag warn' : ''}">${date(a.followUpDate)}${a.followUpDate < today() ? ' (overdue)' : ''}</span>`, tag(a.status)]), 'Nothing here.');
const count = test => D().apps.filter(test).length;
const interviewed = a => a.history.some(h => h.to.startsWith('Interview'));
const stats = pairs => `<div class="stats">${pairs.map(([l, n]) => `<div><b>${n}</b>${l}</div>`).join('')}</div>`;
function bars(title, key) {
  const c = {}; D().apps.forEach(a => { const k = key(a); c[k] = (c[k] || 0) + 1; });
  const max = Math.max(1, ...Object.values(c));
  return `<h3>${title}</h3><div class="box">${Object.keys(c).sort().map(k => `<div class="meter"><span>${esc(k)}</span><span><i style="width:${c[k] / max * 100}%"></i></span><b>${c[k]}</b></div>`).join('') || '<p class="mute">No data yet.</p>'}</div>`;
}
const views = {
  dashboard() {
    const apps = D().apps;
    const welcome = apps.length || D().saved.length ? '' : `<div class="box"><h3>Welcome to JobTrack</h3><p>Your job search, organized in one place.</p><div class="bar">${btn('addApp', 'Add your first application', '', 'primary')}${btn('addSaved', 'Save a job for later')}${btn('connect', 'Connect Google Drive')}</div></div>`;
    const activity = apps.flatMap(a => a.history.map(h => ({ ...h, a }))).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 6);
    return welcome + `<div class="bar">${btn('addApp', 'Add application', '', 'primary')}${btn('addSaved', 'Save job for later')}<a href="#resumes">Upload resume</a></div>`
      + stats([['Total', apps.length], ['Applied', count(a => a.status === 'Applied')], ['In progress', count(a => /^(Assessment|Interview)/.test(a.status))], ['Interviews', count(interviewed)], ['Offers', count(a => /Offer/.test(a.status))], ['Rejected', count(a => a.status === 'Rejected')]])
      + '<h3>Recent applications</h3>' + table(['Company', 'Job title', 'Type', 'Applied', 'Status'], [...apps].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map(a => [esc(a.companyName), esc(a.jobTitle), esc(a.jobType), date(a.appliedDate), tag(a.status)]), 'No applications yet.')
      + '<h3>Upcoming follow-ups</h3>' + followTable(follows().slice(0, 5))
      + '<h3>Recent activity</h3>' + table(['Company', 'Change', 'Date'], activity.map(h => [esc(h.a.companyName), h.from ? `${esc(h.from)} to ${esc(h.to)}` : `Added as ${esc(h.to)}`, date(h.at)]), 'No activity yet.');
  },
  applications() {
    const sel = (k, list, blank) => `<select data-filter="${k}" aria-label="${blank || 'Sort'}">${options(list, filter[k], blank)}</select>`;
    return `<div class="bar"><input data-filter="q" placeholder="Search company or title" value="${esc(filter.q)}">${sel('status', STATUS, 'All statuses')}${sel('jobType', TYPES, 'All types')}${sel('applicationMethod', METHODS, 'All methods')}<label>From <input type="date" data-filter="from" value="${filter.from}"></label><label>To <input type="date" data-filter="to" value="${filter.to}"></label>${sel('sort', [['new', 'Newest first'], ['old', 'Oldest first'], ['az', 'Company A–Z']])}${btn('clear', 'Clear filters')}</div><div id="results">${results()}</div>`;
  },
  later: () => table(['Company', 'Job title', 'Type', 'Location', 'Source', 'Saved', 'Actions'], D().saved.map(s => [esc(s.companyName), esc(s.jobTitle), esc(s.jobType), esc(s.location), esc(s.otherSource || s.source), date(s.dateSaved), btn('apply', 'Apply now', s.id, 'primary') + btn('editSaved', 'Edit', s.id) + btn('delSaved', 'Delete', s.id, 'danger')]), 'No saved jobs. Save one to apply later.'),
  followups() {
    const t = today(), l = follows();
    return [['Overdue', a => a.followUpDate < t], ['Due today', a => a.followUpDate === t], ['Upcoming', a => a.followUpDate > t]].map(([n, fn]) => `<h3>${n}</h3>${followTable(l.filter(fn), true)}`).join('');
  },
  resumes() {
    const conn = Drive.connected();
    return `<div class="box"><p>${conn ? 'Connected as ' + esc(Drive.user) : 'Connect Google Drive to upload, preview and download resumes.'}</p><div class="bar">${conn ? btn('disconnect', 'Disconnect') : btn('connect', 'Connect Google Drive', '', 'primary')}</div></div>${uploader()}<input data-resume-search placeholder="Search resumes" value="${esc(resumeQuery)}"><div id="resumeList">${resumeTable()}</div>`;
  },
  analytics: () => stats([['Total', D().apps.length], ['Interviews', count(interviewed)], ['Offers', count(a => /Offer/.test(a.status))], ['Rejections', count(a => a.status === 'Rejected')]])
    + bars('By status', a => a.status) + bars('By job type', a => a.jobType) + bars('By source', a => a.appliedVia) + bars('By month', a => a.appliedDate.slice(0, 7) || 'No date'),
  settings: () => `<div class="box"><h3>Backup</h3><p>Records live only in this browser. Clearing browser data removes them, so export a backup often.</p><div class="bar">${btn('export', 'Export full backup', '', 'primary')}${btn('exportResumes', 'Export resume list')}<label>Import backup <input type="file" id="import" accept=".json"></label></div></div>
    <div class="box"><h3>Storage</h3><p>App data: ${(JSON.stringify(D()).length / 1024).toFixed(1)} KB<br>Google Drive: ${Drive.connected() ? 'connected' : 'not connected'}<br>Resumes: ${D().resumes.filter(r => r.available).length}, ${(D().resumes.filter(r => r.available).reduce((n, r) => n + r.size, 0) / 1048576).toFixed(2)} MB</p><p class="mute">Resume files stay in your Google Drive. Reconnect the same account to reach them.</p></div>`
};
function resumeTable() {
  return table(['Name', 'File', 'Uploaded', 'Size', 'Cloud', 'Actions'], D().resumes.filter(r => r.displayName.toLowerCase().includes(resumeQuery.toLowerCase())).map(r => [esc(r.displayName), esc(r.originalFileName), date(r.uploadedAt), (r.size / 1024).toFixed(0) + ' KB', r.available ? 'In Drive' : 'Removed',
    (r.available ? (r.mimeType === 'application/pdf' ? btn('preview', 'Preview', r.id) : '') + btn('download', 'Download', r.id) : '') + btn('rename', 'Rename', r.id) + btn('delResume', 'Delete', r.id, 'danger')]), 'No resumes yet.');
}
function render() {
  const page = views[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, l]) => `<a href="#${k}" ${k === page ? 'class="on" aria-current="page"' : ''}>${l}</a>`).join('');
  $('#driveDot').textContent = Drive.connected() ? '● Drive connected' : '○ Drive not connected';
  $('#main').innerHTML = `<h2>${PAGES[page]}</h2>` + views[page]();
}

/* Actions */
const find = (k, id) => D()[k].find(x => x.id === id);
const drop = async (k, id, msg) => { if (await ask(msg)) { D()[k] = D()[k].filter(x => x.id !== id); commit('Deleted'); } };
function save(name, data, type = 'application/json') {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
let uploading = false;
const actions = {
  addApp: () => appForm(), addSaved: () => savedForm(),
  close: () => $('#modal').close(),
  edit: id => appForm(find('apps', id)), editSaved: id => savedForm(find('saved', id)),
  delApp: id => drop('apps', id, 'Delete this application and its history?'),
  delSaved: id => drop('saved', id, 'Delete this saved job?'),
  apply(id) {
    const s = find('saved', id);
    if (/^https?:\/\//i.test(s.applicationUrl)) window.open(s.applicationUrl, '_blank', 'noopener');
    const { companyName, jobTitle, jobType, internshipDuration, location, source, otherSource, applicationUrl, notes } = s;
    appForm({ companyName, jobTitle, jobType, internshipDuration, location, appliedVia: source, otherSource, jdUrl: applicationUrl, notes }, id);
  },
  view(id) {
    const a = find('apps', id);
    const rows = [['Job type', a.jobType + (a.internshipDuration ? `, ${a.internshipDuration} months` : '')], ['Location', a.location], ['Applied', date(a.appliedDate)], ['Via', a.otherSource || a.appliedVia], ['Method', a.applicationMethod], ['Referred by', a.referralPerson], ['Role', a.roleSummary], ['Resume', a.resumeDisplayName && `${a.resumeDisplayName} (${a.resumeOriginalFileName})`], ['Follow-up', date(a.followUpDate)], ['Notes', a.notes]];
    showModal(`<h2>${esc(a.companyName)}</h2><p>${esc(a.jobTitle)} ${tag(a.status)}</p>${rows.filter(r => r[1]).map(([k, v]) => `<p style="white-space:pre-wrap"><b>${k}:</b> ${esc(v)}</p>`).join('')}${/^https?:\/\//i.test(a.jdUrl) ? `<p><a href="${esc(a.jdUrl)}" target="_blank" rel="noopener noreferrer">Open job description</a></p>` : ''}<h3>Timeline</h3>${a.history.map(h => `<p>${new Date(h.at).toLocaleString('en-GB')}: ${esc(h.from || 'Created')} to ${esc(h.to)}</p>`).join('')}<div class="bar">${btn('edit', 'Edit', id, 'primary')}${btn('close', 'Close')}</div>`);
  },
  clear() { filter = { q: '', status: '', jobType: '', applicationMethod: '', from: '', to: '', sort: 'new' }; render(); },
  async connect() { await Drive.connect(); render(); toast('Google Drive connected'); },
  disconnect() { Drive.disconnect(); render(); toast('Google Drive disconnected'); },
  async upload() {
    if (uploading) return;
    const file = $('#file').files[0];
    if (!file) throw Error('Choose a resume file first');
    const types = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    const type = types[file.name.split('.').pop().toLowerCase()];
    if (!type || !file.size || file.size > CONFIG.MAX_MB * 1048576) throw Error(`Use a PDF, DOC or DOCX up to ${CONFIG.MAX_MB} MB`);
    const name = $('#rname').value.trim() || file.name, progress = $('#progress');
    uploading = true;
    try {
      const driveId = await Drive.upload(file, type, p => progress.textContent = p + '%');
      const r = { id: uid(), displayName: name, originalFileName: file.name, googleDriveFileId: driveId, mimeType: type, size: file.size, uploadedAt: new Date().toISOString(), available: true };
      D().resumes.push(r);
      const select = $('#modal[open] [name=resumeId]');
      if (select) { // keep the half-filled form
        Store.save(); select.add(new Option(name, r.id, true, true)); progress.textContent = 'Uploaded'; toast('Resume uploaded');
      } else commit('Resume uploaded');
    } catch (e) { progress.textContent = ''; throw e; } finally { uploading = false; }
  },
  async preview(id) {
    const url = URL.createObjectURL(await Drive.blob(find('resumes', id).googleDriveFileId));
    showModal(`<iframe src="${url}" title="Resume preview"></iframe><div class="bar">${btn('close', 'Close')}<a href="${url}" target="_blank">Open in new tab</a></div>`);
  },
  async download(id) { const r = find('resumes', id); save(r.originalFileName, await Drive.blob(r.googleDriveFileId)); },
  rename(id) {
    showModal(`<h2>Rename resume</h2><div class="bar"><input id="newName" value="${esc(find('resumes', id).displayName)}" aria-label="Display name">${btn('doRename', 'Save name', id, 'primary')}${btn('close', 'Cancel')}</div>`);
  },
  doRename(id) { const n = $('#newName').value.trim(); if (!n) throw Error('Enter a name'); find('resumes', id).displayName = n; $('#modal').close(); commit('Renamed'); },
  async delResume(id) {
    const r = find('resumes', id), used = count(a => a.resumeId === id);
    if (!r.available) return drop('resumes', id, 'Remove this entry from the library?');
    if (!await ask(`Move "${r.displayName}" to Google Drive trash?${used ? ` It is used by ${used} application(s), which will keep its name.` : ''}`)) return;
    try { await Drive.trash(r.googleDriveFileId); } catch (e) { if (e.status !== 404) throw e; }
    r.available = false; commit('Resume moved to Drive trash');
  },
  export: () => save(`jobtrack-backup-${today()}.json`, D()),
  exportResumes: () => save('jobtrack-resumes.json', D().resumes.map(r => ({ ...r, usedBy: D().apps.filter(a => a.resumeId === r.id).map(a => ({ id: a.id, company: a.companyName, title: a.jobTitle })) })))
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  try { await actions[b.dataset.act](b.dataset.id); } catch (err) { toast(err.message); }
});
document.addEventListener('input', e => {
  const k = e.target.dataset.filter;
  if (k) { filter[k] = e.target.value; $('#results').innerHTML = results(); }
  if ('resumeSearch' in e.target.dataset) { resumeQuery = e.target.value; $('#resumeList').innerHTML = resumeTable(); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.closest('#modal form')) conditions();
  if (t.dataset.status) { await setStatus(find('apps', t.dataset.status), t.value); commit('Status updated'); }
  if (t.dataset.follow) { find('apps', t.dataset.follow).followUpDate = t.value; commit('Follow-up updated'); }
  if (t.id === 'import') {
    try {
      const d = JSON.parse(await t.files[0].text());
      if (!Store.valid(d)) throw 0;
      if (await ask('Replace all current data with this backup?')) { Store.data = d; Store.broken = false; commit('Backup imported'); }
    } catch { toast('That is not a valid JobTrack backup'); }
    t.value = '';
  }
});
addEventListener('hashchange', render);
addEventListener('storage', () => { Store.load(); render(); });
Store.load(); render();
if (Store.broken) toast('Saved data could not be read. It has not been overwritten.');
