importScripts('api.js');

// Quick add from anywhere in Chrome: the toolbar button, ⌥⇧I, or the
// right-click menu. The page is sent as Chrome has it, so a paywalled
// article you're signed in to is saved with its full text.

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'add-page', title: 'Add page to Inbound', contexts: ['page'] });
  chrome.contextMenus.create({ id: 'add-link', title: 'Add link to Inbound', contexts: ['link'] });
});

function badge(tabId, text, color) {
  chrome.action.setBadgeBackgroundColor({ color, tabId });
  chrome.action.setBadgeText({ text, tabId });
  setTimeout(() => chrome.action.setBadgeText({ text: '', tabId }), 2200);
}

async function pageHtml(tabId) {
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => document.documentElement.outerHTML,
    });
    const html = r && r.result;
    return typeof html === 'string' && html.length < 3_000_000 ? html : undefined;
  } catch {
    return undefined; // chrome:// pages, the web store…
  }
}

async function add(tab, url, withPage) {
  if (!/^https?:/i.test(url || '')) return badge(tab.id, '×', '#9a9a9a');
  badge(tab.id, '…', '#9a9a9a');
  try {
    const html = withPage ? await pageHtml(tab.id) : undefined;
    const r = await api('/api/queue', {
      method: 'POST',
      body: { url, title: withPage ? tab.title : undefined, html, via: 'chrome' },
    });
    if (r.duplicate === 'reviewed') badge(tab.id, 'read', '#9a9a9a');
    else if (r.duplicate === 'queue') badge(tab.id, '=', '#6b6b6b');
    else badge(tab.id, '✓', '#111111');
  } catch (e) {
    if (String(e.message).includes('token')) chrome.runtime.openOptionsPage();
    badge(tab.id, '!', '#c0392b');
  }
}

chrome.action.onClicked.addListener((tab) => add(tab, tab.url, true));
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'add-page') add(tab, info.pageUrl, true);
  if (info.menuItemId === 'add-link') add(tab, info.linkUrl, false);
});
