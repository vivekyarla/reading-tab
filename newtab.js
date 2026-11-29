const FOLDER_NAME = 'inbound';
const list = document.getElementById('list');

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

function render(bookmarks) {
  list.replaceChildren();
  if (!bookmarks.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'nothing in inbound';
    list.append(li);
    return;
  }
  for (const b of bookmarks) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'row';
    a.href = b.url;

    const text = document.createElement('span');
    text.className = 'text';

    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = decode(b.title) || host(b.url) || b.url;

    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = host(b.url);
    if (b.dateAdded) {
      const d = document.createElement('span');
      d.className = 'd';
      d.textContent = ` · ${age(b.dateAdded)}`;
      meta.append(d);
    }

    text.append(title, meta);
    a.append(text);
    li.append(a);
    list.append(li);
  }
}

async function load() {
  const tree = await chrome.bookmarks.getTree();
  const folder = findFolder(tree);
  if (!folder) { render([]); return; }
  const [sub] = await chrome.bookmarks.getSubTree(folder.id);
  const items = collectBookmarks(sub).sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
  render(items);
}

load();
for (const ev of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded']) {
  chrome.bookmarks[ev]?.addListener(() => load());
}

const dark = window.matchMedia('(prefers-color-scheme: dark)');
function syncIcon() {
  document.getElementById('icon').href = dark.matches ? 'icon.svg' : 'icon-light.svg';
}
syncIcon();
dark.addEventListener('change', syncIcon);
