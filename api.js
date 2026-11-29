// The queue on vivekyarla.com (/api/queue), with the key saved in the
// options page (READING_TOKEN on the site).
const BASE = 'https://vivekyarla.com';

async function token() {
  const { token } = await chrome.storage.local.get('token');
  return token || '';
}

async function api(path, { method = 'GET', body } = {}) {
  const t = await token();
  if (!t) throw new Error('no-token');
  const res = await fetch(BASE + path, {
    method,
    headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new Error('bad-token');
  if (!res.ok) throw new Error('http-' + res.status);
  return res.json();
}
