import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  isPhotoRemoved,
  livePhotos,
  photoRestoreBlock,
  sortPhotoQueue,
  type QueuePhoto,
} from './moderation';
import { mainPhotoOf, pinPhotoKey, publicPhotoOf, type PhotoFacts } from '../profile/photo-access';
import type { Session } from '../auth/types';

/**
 * Photo moderation (070), enforcement proof at the data layer.
 *
 * Every surface that serves a member photo resolves its key from a PhotoFacts
 * list through lib/profile/photo-access.ts (pins, cards, peer cards, the
 * conversation list) or filters the list through livePhotos (the profile
 * route). These tests pin the behaviour those paths share: a removed photo
 * resolves to nothing everywhere, a live photo is untouched, and the tier
 * rules (an anonymous viewer receives no photos at all) do not move.
 */

const registered: Session = {
  userId: 'viewer-1',
  provider: 'email',
  email: 'viewer@example.com',
  anonymous: false,
  consentAt: '2026-12-20T00:00:00.000Z',
  ageVerified: true,
  ageMethod: 'id',
  idVerified: true,
};
const anonymous: Session = { ...registered, userId: 'viewer-2', provider: 'anonymous', anonymous: true };

const live = (slot: number, extra: Partial<PhotoFacts> = {}): PhotoFacts => ({
  slot,
  storage_key: `users/u/photos/${slot}.original.jpg`,
  blur_key: `users/u/photos/${slot}.blur.jpg`,
  is_explicit: false,
  is_public: false,
  mod_status: 'live',
  ...extra,
});
const removed = (slot: number, extra: Partial<PhotoFacts> = {}): PhotoFacts =>
  live(slot, { ...extra, mod_status: 'removed' });

describe('the moderation facts', () => {
  test('only the explicit removed status counts as removed', () => {
    assert.equal(isPhotoRemoved({ mod_status: 'removed' }), true);
    assert.equal(isPhotoRemoved({ mod_status: 'live' }), false);
    assert.equal(isPhotoRemoved({}), false);
    assert.equal(isPhotoRemoved(null), false);
    assert.equal(isPhotoRemoved(undefined), false);
  });

  test('livePhotos drops removed rows and keeps order', () => {
    const rows = [live(0), removed(1), live(2)];
    assert.deepEqual(
      livePhotos(rows).map((p) => p.slot),
      [0, 2],
    );
  });

  test('restore is blocked honestly: a removed photo lost its file at removal', () => {
    assert.equal(photoRestoreBlock({ mod_status: 'removed' }), 'file_deleted');
    assert.equal(photoRestoreBlock({ mod_status: 'live' }), 'not_removed');
    assert.equal(photoRestoreBlock(null), 'not_removed');
  });
});

describe('a removed photo is absent on every resolver read path', () => {
  test('the profile list filter leaves nothing of the removed photo behind', () => {
    const album = livePhotos([live(0), removed(1), live(2)]);
    assert.equal(album.length, 2);
    assert.ok(album.every((p) => p.mod_status !== 'removed'));
  });

  test('a removed main photo never resolves as the main photo', () => {
    assert.equal(mainPhotoOf([removed(0), live(1)]), null);
    assert.equal(mainPhotoOf([live(0)])?.slot, 0);
  });

  test('a removed public photo never serves its original as the pin', () => {
    const photos = [removed(0, { is_public: true }), live(1)];
    assert.equal(publicPhotoOf(photos), null);
    // The pin falls back to a live photo blur, never to the removed original.
    assert.equal(pinPhotoKey(photos, registered), 'users/u/photos/1.blur.jpg');
  });

  test('when every photo is removed the pin is empty', () => {
    assert.equal(pinPhotoKey([removed(0), removed(1)], registered), null);
  });

  test('a live photo is untouched by the moderation filter', () => {
    const photos = [live(0, { is_public: true }), live(1)];
    assert.equal(pinPhotoKey(photos, registered), 'users/u/photos/0.original.jpg');
    assert.equal(mainPhotoOf(photos)?.storage_key, 'users/u/photos/0.original.jpg');
  });

  test('the anonymous tier still receives no photos, removed or not', () => {
    assert.equal(pinPhotoKey([live(0, { is_public: true })], anonymous), null);
    assert.equal(pinPhotoKey([removed(0)], anonymous), null);
  });
});

describe('held members: the photo layer changes nothing about the hold', () => {
  // A protective hold hides the member himself (profile 404, absent from
  // nearby, chat refused) through the member level rules. The photo layer must
  // not hide a held member's live photos on its own, and the queue must pin
  // the held member's photos first so a human looks at them.
  const qp = (over: Partial<QueuePhoto>): QueuePhoto => ({
    id: 'p',
    userId: 'u',
    createdAt: '2026-12-20T00:00:00.000Z',
    removed: false,
    ownerHeld: false,
    reportCount: 0,
    ...over,
  });

  test('a held member live photo stays live at the photo layer', () => {
    assert.deepEqual(livePhotos([live(0)]).length, 1);
  });

  test('the queue pins held members first, then reported, newest first inside a group', () => {
    const sorted = sortPhotoQueue([
      qp({ id: 'plain-old', createdAt: '2026-12-19T00:00:00.000Z' }),
      qp({ id: 'plain-new', createdAt: '2026-12-20T00:00:00.000Z' }),
      qp({ id: 'reported-2', reportCount: 2, createdAt: '2026-12-18T00:00:00.000Z' }),
      qp({ id: 'reported-5', reportCount: 5, createdAt: '2026-12-17T00:00:00.000Z' }),
      qp({ id: 'held', ownerHeld: true, createdAt: '2026-12-16T00:00:00.000Z' }),
    ]);
    assert.deepEqual(
      sorted.map((p) => p.id),
      ['held', 'reported-5', 'reported-2', 'plain-new', 'plain-old'],
    );
  });
});

describe('the shipped wiring', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  test('migration 070 adds the moderation columns with live as the default', () => {
    const sql = read('supabase/migrations/20261220230000_070_photo_moderation.sql');
    assert.match(sql, /mod_status text not null default 'live'/);
    assert.match(sql, /mod_removed_at timestamptz/);
    assert.match(sql, /mod_removed_by uuid/);
    assert.match(sql, /mod_reason text/);
  });

  test('the admin route is guarded, deletes the objects, audits and alerts', () => {
    const route = read('app/api/admin/photos/route.ts');
    assert.match(route, /requireAdmin\(\)/);
    assert.match(route, /\.storage\s*\n?\s*\.from\('photos'\)\s*\n?\s*\.remove\(keys\)/);
    assert.match(route, /action: 'photo\.removed'/);
    assert.match(route, /opsAlert\(/);
    assert.match(route, /photoRestoreBlock/);
  });

  test('every member facing read path carries the moderation state', () => {
    for (const path of [
      'app/api/users/[id]/route.ts',
      'app/api/nearby/route.ts',
      'lib/users/cards.ts',
      'lib/chat/server.ts',
      'app/api/chat/conversations/route.ts',
      'app/api/me/profile/route.ts',
      'app/api/me/photo/route.ts',
      'app/app/me/page.tsx',
    ]) {
      assert.match(read(path), /mod_status/, `${path} does not read mod_status`);
    }
    assert.match(read('app/api/users/[id]/route.ts'), /livePhotos\(/);
  });

  test('a fresh upload into a slot resets the moderation state', () => {
    const upload = read('app/api/onboarding/photos/upload/route.ts');
    assert.match(upload, /mod_status: 'live'/);
    assert.match(upload, /mod_removed_at: null/);
  });

  test('the member copy exists in all three locales with no hyphens', () => {
    for (const loc of ['en', 'pt-BR', 'es']) {
      const messages = JSON.parse(read(`messages/${loc}.json`)) as {
        edit: Record<string, string>;
      };
      for (const key of ['photoRemovedTitle', 'photoRemovedBody', 'photoRemovedAppeal']) {
        const value = messages.edit[key];
        assert.ok(value, `${loc} is missing edit.${key}`);
        assert.ok(!value.includes('-'), `${loc} edit.${key} contains a hyphen: ${value}`);
        assert.ok(/[.!?]$/.test(value) || key === 'photoRemovedAppeal' || key === 'photoRemovedTitle',
          `${loc} edit.${key} is not a complete sentence: ${value}`);
      }
    }
  });
});
