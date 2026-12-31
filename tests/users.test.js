import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('admin users screen', () => {
  const html = read('index.html');
  const app = read('js/app.js');
  const auth = read('js/auth.js');
  const css = read('css/app.css');

  it('offers edit, password reset, and delete on the Users screen', () => {
    const users = html.slice(html.indexOf('id="view-users"'), html.indexOf('id="view-stats"'));
    assert.match(users, /id="btn-add-user"/);
    assert.match(users, /Usernames stay the same/);
    assert.match(html, /id="user-dialog"/);
    assert.match(html, /id="user-password-confirm"/);
    assert.match(html, /Username cannot be changed/);
    assert.match(html, /id="delete-user-dialog"/);
    assert.match(html, /can no longer sign in/);
    assert.match(html, /Items and history keep this person's name/);
    assert.match(app, /\['edit', 'Edit'\]/);
    assert.match(app, /\['reset', 'Reset password'\]/);
    assert.match(app, /\['delete', 'Delete'\]/);
    assert.match(app, /function openUserDialog\(/);
    assert.match(app, /function confirmDeleteUser\(/);
    assert.match(app, /Passwords do not match/);
    assert.equal(app.includes('globalThis.prompt'), false);
    assert.match(auth, /export async function deleteUser/);
    assert.match(auth, /method: 'DELETE'/);
  });

  it('keeps username immutable in the edit dialog and hides self-delete', () => {
    assert.match(app, /username\.disabled = mode !== 'add'/);
    assert.match(html, /You cannot change your own role/);
    assert.match(app, /if \(me\?\.id !== user\.id\) buttons\.push\(\['delete', 'Delete'\]\)/);
    assert.match(html, /id="user-role-note"/);
    assert.match(app, /user-role-note/);
    assert.match(css, /\.user-actions \{ display: flex; flex-wrap: wrap;/);
    assert.match(css, /\.user-actions \.btn \{ flex: 1 1 8\.5rem; \}/);
  });
});
