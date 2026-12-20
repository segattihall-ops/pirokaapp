import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

/**
 * Coverage for the owner's Dec 20, 2026 messaging order:
 *  1. "Os perfil anônimos podem mandar mensagem" — a consented anonymous
 *     session may start a 1:1 conversation and send TEXT messages. Chat start,
 *     the conversation list, history reads and the text send sit at the
 *     consented tier in the middleware; interest (item 19) stays registered,
 *     and the encryption keys stay in the consented families so an anonymous
 *     peer can publish and be encrypted to.
 *  2. "Não vale para o anônimos" — chat photos do not apply to anonymous:
 *     the photo blob route refuses anonymous uploads and signed reads, the
 *     send route refuses the photo kind, and the chat screen offers an
 *     anonymous viewer no photo button and no recent photos strip.
 * Source-level assertions in the pattern of
 * lib/register-banner-basemap-shield.test.ts.
 */

const read = (path: string) => readFileSync(path, 'utf8');

const PHOTO_MESSAGE = 'Create a free account to use photos in chat';
const CHAT_MESSAGE = 'Create a free account to chat';

describe('anonymous text messaging sits at the consented tier', () => {
  const mw = read('middleware.ts');

  test('the middleware opens the four text chat paths to consented sessions', () => {
    assert.match(mw, /method === 'POST' && p === '\/api\/chat\/start'/);
    assert.match(mw, /method === 'GET' && p === '\/api\/chat\/conversations'/);
    assert.ok(mw.includes('(messages|thread)$'), 'history and thread reads are not in the consented matcher');
    assert.ok(mw.includes('send$/.test(p)'), 'the send path is not in the consented matcher');
    assert.match(mw, /consented && apiChatConsented\(p, method\)/);
  });

  test('interest stays in the registered family and chat stays there for its other paths', () => {
    assert.match(mw, /const API_REGISTERED_TIER = \['\/api\/chat', '\/api\/interest'\];/);
  });

  test('the encryption keys are not in the registered family, so the refusal cannot defeat them', () => {
    assert.ok(!mw.includes("'/api/keys', '/api/interest'"), 'keys crept back into the registered tier');
    assert.ok(!mw.includes("'/api/keys': 'Create a free account"), 'keys kept a register message');
    // Key reads and publishing stay where the Dec 20, 2026 fix put them.
    assert.match(mw, /API_SFW_READ = \[\s*\/\/ Encryption key reads/);
    assert.match(mw, /\{ prefix: '\/api\/keys\/publish', methods: \['POST'\] \}/);
  });

  test('the anonymous refusal covers only the paths that stay registered', () => {
    assert.match(mw, /const anonymousChatRefusal = /);
    assert.match(mw, /if \(apiChatPhoto\(p\)\) return CHAT_PHOTOS_REGISTER_ERROR;/);
    assert.match(mw, /if \(apiChatConsented\(p, method\)\) return null;/);
    assert.match(mw, /return REGISTER_MESSAGE\['\/api\/chat'\];/);
    assert.ok(mw.includes(`const CHAT_PHOTOS_REGISTER_ERROR = '${PHOTO_MESSAGE}';`));
    assert.ok(mw.includes(`'/api/chat': '${CHAT_MESSAGE}'`));
  });

  test('the chat start route carries no anonymous refusal of its own', () => {
    const start = read('app/api/chat/start/route.ts');
    assert.ok(!start.includes("provider === 'anonymous'"), 'chat start refuses anonymous');
    assert.ok(!start.includes(CHAT_MESSAGE), 'chat start carries the register refusal');
  });

  test('the send route stores text for any session and refuses only the photo kind for anonymous', () => {
    const send = read('app/api/chat/[conversationId]/send/route.ts');
    assert.match(
      send,
      /if \(kind === 'photo' && session\.provider === 'anonymous'\)\s*return NextResponse\.json\(\{ error: CHAT_PHOTOS_REGISTER_ERROR \}, \{ status: 403 \}\);/,
    );
    // The refusal sits after the kind validation, so text sends are untouched.
    const kindCheck = send.indexOf("kind !== 'text' && kind !== 'photo'");
    const photoCheck = send.indexOf("kind === 'photo' && session.provider === 'anonymous'");
    assert.ok(kindCheck !== -1 && photoCheck > kindCheck, 'photo refusal moved ahead of kind validation');
  });
});

describe('chat photos do not apply to anonymous', () => {
  test('the shared refusal constant carries the exact words', () => {
    const guard = read('lib/api/guard.ts');
    assert.ok(guard.includes(`export const CHAT_PHOTOS_REGISTER_ERROR = '${PHOTO_MESSAGE}';`));
  });

  test('the photo route refuses anonymous uploads and signed reads alike', () => {
    const photo = read('app/api/chat/[conversationId]/photo/route.ts');
    const refusals = photo.match(/session\.provider === 'anonymous'/g) ?? [];
    assert.equal(refusals.length, 2, 'photo route must refuse anonymous in POST and in GET');
    assert.ok(photo.includes('CHAT_PHOTOS_REGISTER_ERROR'));
  });

  test('the chat screen hides the photo button and the strip from anonymous viewers', () => {
    const chat = read('components/chat/signal-chat.tsx');
    assert.match(chat, /viewerAnonymous = false/);
    assert.match(chat, /\{!viewerAnonymous && chatPhotos\.length > 0 && \(/);
    assert.match(chat, /\{!viewerAnonymous && \(\s*<>\s*<input\s*ref=\{fileRef\}/);
    assert.match(chat, /if \(viewerAnonymous \|\| photoBusy \|\| sending\) return;/);
    assert.ok(chat.includes('Photos are not shown on anonymous visits.'));
  });

  test('the conversation page hands the viewer state down from the session', () => {
    const page = read('app/app/chats/[conversationId]/page.tsx');
    assert.match(page, /viewerAnonymous=\{session\.provider === 'anonymous'\}/);
  });
});

describe('what did not move', () => {
  test('the open city chat still refuses anonymous posting with the register message', () => {
    const open = read('app/api/open-chat/route.ts');
    assert.ok(open.includes(`const OPEN_CHAT_REGISTER_ERROR = '${CHAT_MESSAGE}';`));
    assert.match(open, /if \(g\.session\.provider === 'anonymous'\) \{\s*return NextResponse\.json\(\{ error: OPEN_CHAT_REGISTER_ERROR \}, \{ status: 403 \}\);/);
  });
});
