const $ = (id) => document.getElementById(id);

chrome.storage.local.get('token').then(({ token }) => {
  if (token) $('token').value = token;
});

$('save').addEventListener('click', async () => {
  await chrome.storage.local.set({ token: $('token').value.trim() });
  $('status').textContent = 'Checking…';
  try {
    const data = await api('/api/queue');
    $('status').textContent = `Connected · ${data.items.length} in the queue`;
  } catch (e) {
    $('status').textContent = e.message === 'bad-token' ? 'That key was refused.' : "Couldn't reach vivekyarla.com.";
  }
});

function findFolder(nodes) {
  for (const n of nodes) {
    if (!n.url && n.title && n.title.trim().toLowerCase() === 'inbound') return n;
    if (n.children) {
      const f = findFolder(n.children);
      if (f) return f;
    }
  }
  return null;
}
function collect(node, out = []) {
  for (const c of node.children || []) c.url ? out.push(c) : collect(c, out);
  return out;
}

$('import').addEventListener('click', async () => {
  const folder = findFolder(await chrome.bookmarks.getTree());
  if (!folder) return ($('importStatus').textContent = 'No "inbound" folder found.');
  const marks = collect((await chrome.bookmarks.getSubTree(folder.id))[0]).filter((b) => /^https?:/.test(b.url));
  $('importStatus').textContent = `Importing ${marks.length}…`;
  let added = 0, skipped = 0;
  try {
    for (let i = 0; i < marks.length; i += 50) {
      const r = await api('/api/queue', {
        method: 'POST',
        body: {
          items: marks.slice(i, i + 50).map((b) => ({
            url: b.url,
            title: b.title,
            via: 'import',
            added_at: b.dateAdded ? new Date(b.dateAdded).toISOString() : undefined,
          })),
        },
      });
      added += r.added;
      skipped += r.skipped;
    }
    $('importStatus').textContent = `Added ${added}, skipped ${skipped}. Text and notes fill in as the hub's Reading tab opens.`;
  } catch (e) {
    $('importStatus').textContent = e.message.includes('token') ? 'Save a working key first.' : 'Import failed partway — run it again (it skips duplicates).';
  }
});
