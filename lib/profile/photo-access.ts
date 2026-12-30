import type { Session } from '@/lib/auth/types';
import { isPhotoRemoved } from '@/lib/photos/moderation';

/**
 * The single choke point for the photo visibility rule (migration 062).
 *
 * Every profile photo has two server-side facts: `is_explicit` (18+ content)
 * and `is_public` (the one designated public photo per member). Storage keys
 * are predictable and the bucket is private, so the ONLY thing that decides
 * what a viewer can see is which key a route chooses to sign. Every route
 * that hands out a photo URL resolves the key through here:
 *
 * - Pins, icons, avatars and thumbnails serve the PUBLIC photo's original
 *   (non-explicit by construction: a photo can never be both), or the main
 *   photo's BLUR derivative when the member has no public photo.
 * - An EXPLICIT photo's original is signed only for its owner or for a
 *   registered, ID-verified viewer (non-anonymous provider AND idVerified:
 *   a provider ID check, Didit, approved them — the 18+ self confirmation
 *   at signup is not enough, Dec 30, 2026). Everyone else gets the blur
 *   derivative, regardless of chats, mutual status, Meets or album grants.
 * - Non-explicit photos keep the existing relationship rules
 *   (lib/profile/photo-visibility.ts); this module only decides how the
 *   explicit/public facts interact with the caller's own clear/blur verdict.
 */

export type PhotoFacts = {
  slot: number;
  storage_key: string;
  blur_key: string;
  is_explicit?: boolean | null;
  is_public?: boolean | null;
  /** Moderation status (070). A removed photo is never served to anyone. */
  mod_status?: string | null;
};

export type ResolvedPhoto = {
  /** The storage key the route may sign for this viewer. Never an explicit original for an unauthorized viewer. */
  key: string;
  blurred: boolean;
  explicit: boolean;
};

/** Registered AND ID-verified: the only viewer class (besides the owner) that may see an explicit photo in full. */
export function viewerCanSeeExplicit(session: Session | null, ownerId: string): boolean {
  if (!session) return false;
  if (session.userId === ownerId) return true;
  return session.provider !== 'anonymous' && session.idVerified === true;
}

/**
 * Whether this viewer may receive ANY user photo at all. The owner's three-tier
 * ruling (Dec 17, 2026): an anonymous session gets no photos anywhere — not the
 * public photo, not a blur derivative — on pins, cards, profiles or chat. Only a
 * registered account (any non-anonymous provider) sees photos, under the rules
 * in this module. Fails closed: no session, no photos.
 */
export function viewerSeesPhotos(session: Session | null): boolean {
  return Boolean(session) && session!.provider !== 'anonymous';
}

/** The member's designated public photo, if any. Public photos are never explicit (DB check + API validation). A photo removed by moderation (070) never resolves, here or anywhere. */
export function publicPhotoOf<T extends PhotoFacts>(photos: T[]): T | null {
  return photos.find((p) => p.is_public && !isPhotoRemoved(p)) ?? null;
}

/** The member's main photo (slot 0), if any and not removed by moderation. */
export function mainPhotoOf<T extends PhotoFacts>(photos: T[]): T | null {
  return photos.find((p) => p.slot === 0 && !isPhotoRemoved(p)) ?? null;
}

/**
 * Key for map pins, icons, avatars and list thumbnails: the public photo's
 * original, else the main photo's blur derivative, else null. An explicit
 * original can never come out of here, for any viewer class. An anonymous
 * viewer gets nothing at all (viewerSeesPhotos): pins and cards render their
 * π placeholder instead.
 */
export function pinPhotoKey(photos: PhotoFacts[], session: Session | null): string | null {
  if (!viewerSeesPhotos(session)) return null;
  const pub = publicPhotoOf(photos);
  if (pub) return pub.storage_key;
  const main = mainPhotoOf(photos);
  if (main) return main.blur_key;
  // No main photo but album photos exist: still never an original, and never a removed photo.
  const any = [...photos].filter((p) => !isPhotoRemoved(p)).sort((a, b) => a.slot - b.slot)[0];
  return any ? any.blur_key : null;
}

/**
 * Resolve one profile photo for one viewer. `relationshipClear` is the
 * caller's existing verdict for non-explicit photos (self, album grant,
 * mutual/Meet reveal). Explicit photos ignore it: only the owner or a
 * registered age-verified viewer gets the original.
 */
export function profilePhotoFor(
  photo: PhotoFacts,
  args: { self: boolean; canSeeExplicit: boolean; relationshipClear: boolean },
): ResolvedPhoto {
  const explicit = Boolean(photo.is_explicit);
  if (explicit) {
    const clear = args.self || args.canSeeExplicit;
    return { key: clear ? photo.storage_key : photo.blur_key, blurred: !clear, explicit: true };
  }
  const clear = args.relationshipClear;
  return { key: clear ? photo.storage_key : photo.blur_key, blurred: !clear, explicit: false };
}
