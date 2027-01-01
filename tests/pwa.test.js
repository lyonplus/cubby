import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('manifest, HTML, and service worker consistency', () => {
  const html = read('index.html');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const sw = read('sw.js');

  it('uses relative start_url and scope for subpath hosting', () => {
    assert.equal(manifest.name, 'Cubby');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
  });

  it('declares generated icons that exist on disk', () => {
    const iconSrcs = manifest.icons.map((icon) => icon.src);
    assert.ok(iconSrcs.includes('./icons/icon-192.png'));
    assert.ok(iconSrcs.includes('./icons/icon-512.png'));
    for (const src of ['./icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png']) {
      assert.equal(existsSync(path.join(root, src)), true, `${src} should exist`);
    }
  });

  it('includes iOS standalone tags and relative asset paths in HTML', () => {
    assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
    assert.match(html, /apple-mobile-web-app-capable/);
    assert.match(html, /apple-mobile-web-app-status-bar-style/);
    assert.match(html, /apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/);
    assert.match(html, /href="\.\/css\/app\.css"/);
    assert.match(html, /src="\.\/js\/app\.js"/);
    assert.match(html, /id="status-pill"/);
    assert.match(html, /id="sync-pill"/);
    assert.match(html, /Sync settings/);
    assert.match(html, /Sync now/);
    assert.match(html, /id="sync-server"/);
    assert.match(html, /id="sync-username"/);
    assert.match(html, /id="sync-password"/);
    assert.match(html, /Sign in/);
    assert.match(html, /Sign out/);
    assert.match(html, /Change password/);
    assert.match(html, /id="user-pill"/);
    assert.match(html, /id="btn-menu-users"/);
    assert.match(html, /id="btn-app-menu"/);
    assert.match(html, /id="app-menu"/);
    assert.match(html, /viewport-fit=cover/);
    assert.match(html, /History/);
    assert.match(html, /Update available/);
    assert.match(html, /data-tab="new"/);
    assert.match(html, /data-tab="items"/);
    assert.match(html, /data-tab="stats"/);
    assert.match(html, /id="filter-type"/);
    assert.match(read('js/schema.js'), /household/);
    assert.match(read('js/schema.js'), /tools/);
    assert.match(read('js/schema.js'), /furniture/);
    assert.match(html, /\+ Add item/);
    assert.match(html, /Duplicate last/);
    assert.match(html, /Editing item/);
    assert.match(html, /Share \/ Copy stats/);
    assert.equal(html.includes('window.confirm'), false);
    assert.equal(/\b(?:href|src)="\//.test(html), false);
    assert.match(html, /id="update-banner"[^>]*hidden/);
  });

  it('keeps the hidden update banner from being forced visible by CSS', () => {
    const css = read('css/app.css');
    assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  });

  it('precaches the app shell with a versioned cache-first worker', () => {
    assert.match(sw, /CACHE_VERSION/);
    assert.match(sw, /cubby-shell-v17/);
    assert.match(sw, /SKIP_WAITING/);
    assert.match(sw, /cache:\s*'reload'/);
    assert.match(sw, /self\.skipWaiting\(\)/);
    assert.match(sw, /response\.redirected/);
    const required = [
      './index.html',
      './manifest.webmanifest',
      './css/app.css',
      './js/app.js',
      './js/schema.js',
      './js/items.js',
      './js/query.js',
      './js/db.js',
      './js/io.js',
      './js/stats.js',
      './js/pwa.js',
      './js/sync-logic.js',
      './js/sync.js',
      './js/history.js',
      './js/auth.js',
      './icons/icon-192.png',
      './icons/icon-512.png',
      './icons/apple-touch-icon.png',
    ];
    for (const asset of required) {
      assert.equal(sw.includes(`'${asset}'`), true, `sw.js should precache ${asset}`);
      const diskPath = asset === './' ? 'index.html' : asset.replace(/^\.\//, '');
      assert.equal(existsSync(path.join(root, diskPath)), true, `${diskPath} should exist`);
    }
  });

  it('does not require the removed subtype filter node during boot', () => {
    const app = read('js/app.js');
    assert.equal(html.includes('id="filter-subtype"'), false);
    assert.equal(app.includes("els['filter-subtype']"), false);
    assert.match(app, /els\['filter-type'\]\?\.addEventListener/);
  });

  it('keeps JS module imports relative', () => {
    for (const file of ['js/app.js', 'js/schema.js', 'js/items.js', 'js/query.js', 'js/db.js', 'js/io.js', 'js/stats.js', 'js/pwa.js', 'js/sync-logic.js', 'js/sync.js', 'js/history.js', 'js/auth.js']) {
      const source = read(file);
      const imports = [...source.matchAll(/from ['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of imports) {
        assert.equal(spec.startsWith('.'), true, `${file} import ${spec} should be relative`);
      }
    }
  });
});
