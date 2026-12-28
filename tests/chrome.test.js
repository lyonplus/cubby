import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('native app chrome and menu', () => {
  const html = read('index.html');
  const css = read('css/app.css');
  const app = read('js/app.js');
  const sync = read('js/sync.js');

  it('keeps utility actions out of the main header and stats page', () => {
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.equal(header.includes('Sync now'), false);
    assert.equal(header.includes('Backup'), false);
    assert.equal(header.includes('Sync settings'), false);
    assert.equal(header.includes('+ Add item'), false);
    assert.match(header, /id="btn-app-menu"/);
    assert.match(header, /id="desktop-nav"/);
    assert.equal(html.includes('id="btn-sync-now-stats"'), false);
    assert.equal(html.includes('id="btn-io"'), false);
    assert.equal(html.includes('id="io-dialog"'), false);
    const stats = html.slice(html.indexOf('id="view-stats"'), html.indexOf('id="tabbar"'));
    assert.equal(stats.includes('Export JSON'), false);
    assert.equal(stats.includes('Sync now'), false);
  });

  it('puts sync, backup, and account actions in the app menu', () => {
    const menu = html.slice(html.indexOf('id="app-menu"'), html.indexOf('id="delete-dialog"'));
    assert.match(menu, /id="status-pill"/);
    assert.match(menu, /id="sync-pill"/);
    assert.match(menu, /id="btn-sync-now"/);
    assert.match(menu, /id="btn-sync-settings"/);
    assert.match(menu, /Export JSON/);
    assert.match(menu, /Export CSV/);
    assert.match(menu, /Import JSON/);
    assert.match(menu, /id="btn-menu-sign-in"/);
    assert.match(menu, /id="btn-menu-sign-out"/);
    assert.match(menu, /id="btn-menu-users"/);
    assert.match(menu, /role="dialog"/);
    assert.match(menu, /aria-modal="true"/);
    assert.match(html, /aria-controls="app-menu"/);
    assert.match(html, /aria-haspopup="dialog"/);
  });

  it('uses a bottom tab bar on narrow screens and top nav on wide screens', () => {
    assert.match(html, /<nav class="tabbar" id="tabbar"/);
    assert.match(html, /data-tab="new"/);
    assert.match(html, /data-tab="items"/);
    assert.match(html, /data-tab="stats"/);
    assert.equal(html.includes('data-tab="users"'), false);
    assert.match(css, /\.desktop-nav\s*\{\s*display:\s*none;/);
    assert.match(css, /@media \(min-width: 720px\)[\s\S]*\.desktop-nav \{ display: flex; \}/);
    assert.match(css, /@media \(min-width: 720px\)[\s\S]*\.tabbar \{ display: none; \}/);
    assert.match(css, /env\(safe-area-inset-bottom/);
    assert.match(css, /env\(safe-area-inset-top/);
    assert.match(css, /\.app-header \{[\s\S]*position:\s*fixed;/);
    assert.match(css, /overflow-x:\s*hidden/);
  });

  it('opens and closes the menu from the trigger, Escape, and backdrop', () => {
    assert.match(app, /function openAppMenu\(/);
    assert.match(app, /function closeAppMenu\(/);
    assert.match(app, /function toggleAppMenu\(/);
    assert.match(app, /event\.key === 'Escape'/);
    assert.match(app, /app-menu-backdrop/);
    assert.match(app, /aria-expanded/);
    assert.match(app, /btn-menu-users/);
    assert.match(app, /showTab\('users'\)/);
    assert.match(sync, /function updateMenuBadge\(/);
    assert.match(sync, /state === 'pending' \|\| state === 'offline' \|\| state === 'error'/);
    assert.match(sync, /openSettings:/);
    assert.match(sync, /signOut,/);
  });
});
