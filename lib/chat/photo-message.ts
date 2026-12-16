import { aeadDecrypt, aeadEncrypt, fromB64, randomBytes, toB64, utf8 } from '@/lib/encryption/primitives';

/**
 * Photos inside an end-to-end encrypted conversation.
 *
 * The image bytes never reach the server in plaintext: the client downscales the photo,
 * encrypts it with a fresh ChaCha20-Poly1305 key (the same AEAD the Signal stack uses),
 * and uploads only the ciphertext blob to the `photos` bucket under
 * `users/<senderId>/chat/<uuid>.enc`. The key, nonce and storage key travel inside the
 * Signal envelope as this descriptor JSON, so only the two conversation participants
 * can ever decrypt the photo — the server stores an opaque blob and an opaque envelope.
 */
export type PhotoDescriptor = {
  t: 'photo';
  /** Storage key of the encrypted blob in the `photos` bucket. */
  k: string;
  /** Base64 AEAD key (32 bytes) and nonce (12 bytes) for the blob. */
  key: string;
  nonce: string;
  /** Pixel size of the downscaled image, for layout before it loads. */
  w: number;
  h: number;
};

const aad = (conversationId: string) => utf8(`piroka-chat-photo:${conversationId}`);

export function encryptPhotoBlob(
  imageBytes: Uint8Array,
  conversationId: string,
): { blob: Uint8Array; key: string; nonce: string } {
  const key = randomBytes(32);
  const nonce = randomBytes(12);
  const blob = aeadEncrypt(key, nonce, aad(conversationId), imageBytes);
  return { blob, key: toB64(key), nonce: toB64(nonce) };
}

export function decryptPhotoBlob(descriptor: PhotoDescriptor, conversationId: string, blob: Uint8Array): Blob {
  const plain = aeadDecrypt(fromB64(descriptor.key), fromB64(descriptor.nonce), aad(conversationId), blob);
  // Copy into a fresh ArrayBuffer-backed view so Blob accepts the type on every TS lib version.
  const copy = new Uint8Array(plain.length);
  copy.set(plain);
  return new Blob([copy.buffer], { type: 'image/jpeg' });
}

export function parsePhotoDescriptor(text: string | null | undefined): PhotoDescriptor | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text) as Partial<PhotoDescriptor>;
    if (
      d.t === 'photo' &&
      typeof d.k === 'string' &&
      /^users\/[0-9a-f-]{36}\/chat\/[0-9a-f-]{36}\.enc$/i.test(d.k) &&
      typeof d.key === 'string' &&
      typeof d.nonce === 'string' &&
      typeof d.w === 'number' &&
      typeof d.h === 'number'
    ) {
      return d as PhotoDescriptor;
    }
  } catch {
    /* not a photo descriptor */
  }
  return null;
}
