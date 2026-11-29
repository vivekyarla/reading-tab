// Inbound: a blank new tab showing only the reading queue (vivekyarla.com).
// Looks exactly as before: title over site · age, ten rows, newest first.
// The title is the link; clicking anywhere else on a row opens it in place:
// reading time, the one-line note, and read here / finished / remove.
// Opened at its link, a piece is marked away, and the next new tab asks how
// it went. Without a key (options), it falls back to the "inbound"
// bookmarks folder.

const list = document.getElementById('list');
const FOLDER_NAME = 'inbound';
const DEFAULT_WPM = 238;
let open = null; // the id of the open row

/* ---- helpers ---- */

function age(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  const m = s / 60, h = m / 60, d = h / 24;
  if (h < 1) return 'now';
  if (d < 1) return `${Math.floor(h)}h`;
  if (d < 7) return `${Math.floor(d)}d`;
  if (d < 30) return `${Math.floor(d / 7)}w`;
  if (d < 365) return `${Math.floor(d / 30)}mo`;
  return `${Math.floor(d / 365)}y`;
}

function decode(text) {
  const t = document.createElement('textarea');
  t.innerHTML = text;
  return t.value;
}

function host(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return ''; }
}

function minutes(it, wpm) {
  if (!it.words) return null;
  return Math.max(1, Math.round((it.words * (1 - (it.progress || 0))) / wpm));
}
function fmtMin(m) {
  if (m == null) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/* ---- the queue ---- */

let state = { items: [], wpm: DEFAULT_WPM };

function save() {
  chrome.storage.local.set({ queue: state });
}

function patch(id, body, local) {
  state.items = state.items
    .map((x) => (x.id === id ? { ...x, ...local } : x))
    .filter((x) => x.status === 'queued');
  save();
  render();
  api(`/api/queue/${id}`, { method: 'PATCH', body }).catch(() => {});
}

function goAway(it) {
  patch(it.id, { away: true }, { away_at: new Date().toISOString() });
}

function render() {
  list.replaceChildren();
  const items = state.items;
  const away = items
    .filter((i) => i.away_at)
    .sort((a, b) => Date.parse(b.away_at) - Date.parse(a.away_at))[0];
  if (away) list.append(returnRow(away));

  if (!items.length) {
    const li = el('li', 'empty', 'nothing in inbound');
    list.append(li);
    return;
  }
  for (const it of items) list.append(row(it));
}

function row(it) {
  const li = el('li');
  const r = el('div', 'row');
  r.tabIndex = 0;
  r.setAttribute('role', 'button');
  r.setAttribute('aria-expanded', String(open === it.id));

  const text = el('span', 'text');
  const title = el('a', 'title', it.title || host(it.url) || it.url);
  title.href = it.url;
  title.addEventListener('click', (e) => {
    e.stopPropagation();
    goAway(it);
  });
  title.addEventListener('auxclick', (e) => e.button === 1 && goAway(it));

  const meta = el('span', 'meta', host(it.url));
  meta.append(el('span', 'd', ` · ${age(Date.parse(it.added_at))}`));
  text.append(title, meta);
  r.append(text);

  const toggle = () => {
    open = open === it.id ? null : it.id;
    for (const o of list.querySelectorAll('.panel[data-open]')) {
      if (o !== panel) {
        o.removeAttribute('data-open');
        o.previousElementSibling.setAttribute('aria-expanded', 'false');
      }
    }
    panel.toggleAttribute('data-open', open === it.id);
    r.setAttribute('aria-expanded', String(open === it.id));
    if (open === it.id) {
      setTimeout(() => li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120);
    }
  };
  r.addEventListener('click', toggle);
  r.addEventListener('keydown', (e) => {
    if (e.target !== r) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  });

  const panel = el('div', 'panel');
  if (open === it.id) panel.setAttribute('data-open', '');
  const inner = el('div', 'panel-inner');
  const m = minutes(it, state.wpm);
  const pct = Math.round((it.progress || 0) * 100);
  inner.append(
    el(
      'span',
      'p-meta',
      [
        m != null ? (pct >= 2 ? `${fmtMin(m)} left` : fmtMin(m)) : it.content_status === 'pending' ? 'saving…' : 'read at the link',
        pct >= 2 && pct < 98 ? `${pct}% read` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    )
  );
  if (it.blurb) inner.append(el('span', 'p-blurb', it.blurb));
  const actions = el('span', 'p-actions');
  if (it.content_status === 'ok') {
    const read = el('a', null, pct >= 2 ? 'continue' : 'read here');
    read.href = `${BASE}/admin/reading/${it.id}`;
    actions.append(read);
  }
  const fin = el('button', null, 'finished');
  fin.addEventListener('click', () => {
    open = null;
    patch(it.id, { status: 'done' }, { status: 'done' });
  });
  const rm = el('button', 'faint', 'remove');
  rm.addEventListener('click', () => {
    open = null;
    patch(it.id, { status: 'archived' }, { status: 'archived' });
  });
  actions.append(fin, rm);
  inner.append(actions);
  panel.append(inner);

  li.append(r, panel);
  return li;
}

// Back from reading one at its link: finished it?
function returnRow(it) {
  const li = el('li');
  const r = el('div', 'row back');
  const text = el('span', 'text');
  text.append(el('span', 'title', `Back from ${it.title || host(it.url)}. Finished it?`));
  const meta = el('span', 'meta p-actions');
  const b = (label, cls, fn) => {
    const x = el('button', cls, label);
    x.addEventListener('click', fn);
    meta.append(x);
  };
  b('finished', null, () => patch(it.id, { status: 'done' }, { status: 'done', away_at: null }));
  b('not yet', null, () => patch(it.id, { away: false }, { away_at: null }));
  b('remove', 'faint', () => patch(it.id, { status: 'archived' }, { status: 'archived', away_at: null }));
  text.append(meta);
  r.append(text);
  li.append(r);
  return li;
}

async function load() {
  // last copy first, so the tab is never blank
  const { queue, token } = await chrome.storage.local.get(['queue', 'token']);
  if (!token) return loadBookmarks();
  if (queue) {
    state = queue;
    render();
  }
  try {
    const data = await api('/api/queue');
    state = { items: data.items, wpm: data.wpm || DEFAULT_WPM };
    save();
    render();
  } catch {
    if (!queue) render();
  }
}

/* ---- fallback: the "inbound" bookmarks folder ---- */

function findFolder(nodes) {
  for (const node of nodes) {
    if (!node.url && node.title && node.title.trim().toLowerCase() === FOLDER_NAME) return node;
    if (node.children) {
      const found = findFolder(node.children);
      if (found) return found;
    }
  }
  return null;
}

function collectBookmarks(node, out = []) {
  for (const child of node.children || []) {
    if (child.url) out.push(child);
    else collectBookmarks(child, out);
  }
  return out;
}

async function loadBookmarks() {
  const tree = await chrome.bookmarks.getTree();
  const folder = findFolder(tree);
  const marks = folder
    ? collectBookmarks((await chrome.bookmarks.getSubTree(folder.id))[0]).sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0))
    : [];
  list.replaceChildren();
  if (!marks.length) return list.append(el('li', 'empty', 'nothing in inbound'));
  for (const b of marks) {
    const li = el('li');
    const a = el('a', 'row');
    a.href = b.url;
    const text = el('span', 'text');
    const meta = el('span', 'meta', host(b.url));
    if (b.dateAdded) meta.append(el('span', 'd', ` · ${age(b.dateAdded)}`));
    text.append(el('span', 'title', decode(b.title) || host(b.url) || b.url), meta);
    a.append(text);
    li.append(a);
    list.append(li);
  }
}

load();
// back on the tab (another device may have changed things)
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load());

const dark = window.matchMedia('(prefers-color-scheme: dark)');
function syncIcon() {
  document.getElementById('icon').href = dark.matches ? 'icon.svg' : 'icon-light.svg';
}
syncIcon();
dark.addEventListener('change', syncIcon);
