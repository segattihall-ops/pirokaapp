/**
 * Photo moderation (migration 070): the pure half.
 *
 * The product promise is reactive review, so a photo is 'live' from upload and
 * stays live until a moderator removes it. Removal is recorded on the row
 * (mod_status, mod_removed_at, mod_removed_by, mod_reason) and the admin route
 * deletes the stored objects at removal time. Two consequences shape this
 * module:
 *
 *  - Every read path serves only live photos. The resolvers in
 *    lib/profile/photo-access.ts skip removed rows, and the routes that map
 *    rows one by one filter through livePhotos below.
 *  - Restore is impossible once a photo has been removed, because the file no
 *    longer exists. photoRestoreBlock states that honestly instead of letting
 *    a caller pretend a restore happened; the member uploads a new photo.
 */

export type PhotoModStatus = 'live' | 'removed';

export type PhotoModFacts = {
  mod_status?: string | null;
  mod_removed_at?: string | null;
  mod_removed_by?: string | null;
  mod_reason?: string | null;
};

/** A row counts as removed only on the explicit status; a missing field (pre-070 row shape) is live. */
export function isPhotoRemoved(photo: PhotoModFacts | null | undefined): boolean {
  return photo?.mod_status === 'removed';
}

/** The rows a read path may serve, in the order they arrived. */
export function livePhotos<T extends PhotoModFacts>(photos: readonly T[]): T[] {
  return photos.filter((p) => !isPhotoRemoved(p));
}

export type RestoreBlock = 'not_removed' | 'file_deleted';

/**
 * Why a restore cannot happen for this row, or null when it can. Removal
 * deletes the stored objects, so a removed photo always blocks with
 * 'file_deleted'; a live photo was never removed, so 'not_removed'.
 */
export function photoRestoreBlock(photo: PhotoModFacts | null | undefined): RestoreBlock | null {
  if (!isPhotoRemoved(photo)) return 'not_removed';
  return 'file_deleted';
}

export type QueuePhoto = {
  id: string;
  userId: string;
  createdAt: string;
  removed: boolean;
  /** The photo's owner is under a protective hold right now. */
  ownerHeld: boolean;
  /** Open reports about the owner (open or under review). */
  reportCount: number;
};

/**
 * Admin queue order: photos of reported or held members first (a hold outranks
 * a bare report count, then more reports outrank fewer), everything else after,
 * newest first inside each group. Removed photos keep the same ordering so the
 * removed filter reads consistently.
 */
export function sortPhotoQueue<T extends QueuePhoto>(photos: readonly T[]): T[] {
  const rank = (p: QueuePhoto) => (p.ownerHeld ? 0 : p.reportCount > 0 ? 1 : 2);
  return [...photos].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (a.reportCount !== b.reportCount) return b.reportCount - a.reportCount;
    return b.createdAt.localeCompare(a.createdAt);
  });
}
