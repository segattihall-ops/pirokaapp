'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Action,
  ActionRow,
  ConsoleHeader,
  DetailBlock,
  DetailHead,
  Facts,
  FilterChips,
  LoadError,
  NoSelection,
  NoteBox,
  QueueLayout,
  Warn,
  type QueueRow,
} from '@/components/admin/console/ui';
import { useToast } from '@/components/admin/console/shell';

type ApiPhoto = {
  id: string;
  userId: string;
  ownerHandle: string | null;
  ownerHeld: boolean;
  reportCount: number;
  reportReasons: string[];
  slot: number;
  url: string | null;
  isExplicit: boolean;
  isPublic: boolean;
  createdAt: string;
  status: 'live' | 'removed';
  removedAt: string | null;
  removedBy: string | null;
  reason: string | null;
  restoreBlock: 'not_removed' | 'file_deleted' | null;
};

type FilterKey = 'all' | 'reported' | 'removed';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'unknown');

export default function PhotosPage() {
  const toast = useToast();
  const [loadError, setLoadError] = useState(false);
  const [photos, setPhotos] = useState<ApiPhoto[]>([]);
  const [filt, setFilt] = useState<FilterKey>('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/photos?filter=all', { cache: 'no-store' }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as { photos: ApiPhoto[] };
      setLoadError(false);
      setPhotos(j.photos);
    } else {
      // A failed load is an error state, never seeded rows that look real.
      setLoadError(true);
      setPhotos([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const inFilter = useCallback(
    (p: ApiPhoto) =>
      filt === 'all'
        ? true
        : filt === 'removed'
          ? p.status === 'removed'
          : p.reportCount > 0 || p.ownerHeld,
    [filt],
  );

  const rows: QueueRow[] = useMemo(() => {
    const ql = q.toLowerCase();
    return photos
      .filter((p) => inFilter(p) && (!ql || JSON.stringify(p).toLowerCase().includes(ql)))
      .map((p) => ({
        id: p.id,
        dot: p.status === 'removed' ? '#78847F' : p.ownerHeld ? '#f87171' : p.reportCount > 0 ? '#fbbf24' : '#34d399',
        title: `${p.ownerHandle ? `@${p.ownerHandle}` : p.userId.slice(0, 8)} · slot ${p.slot}`,
        meta: `${when(p.createdAt)}${p.isExplicit ? ' · explicit' : ''}${p.isPublic ? ' · public' : ''}`,
        tag: p.status === 'removed' ? 'removed' : p.reportCount > 0 ? `${p.reportCount} reports` : p.ownerHeld ? 'held member' : 'live',
        tagCol: p.status === 'removed' ? '#78847F' : p.reportCount > 0 || p.ownerHeld ? '#fbbf24' : '#34d399',
      }));
  }, [photos, inFilter, q]);

  const x = photos.find((p) => p.id === sel && inFilter(p)) ?? null;

  const act = (action: 'remove' | 'restore') => async () => {
    if (!x || busy) return;
    setBusy(true);
    const r = await fetch('/api/admin/photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photoId: x.id, action, reason: note || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      const j = r ? await r.json().catch(() => null) : null;
      return toast(j?.error ?? 'Could not save the action.');
    }
    await load();
    setSel(null);
    setNote('');
    toast(action === 'remove' ? 'Photo removed. It no longer appears anywhere.' : 'Photo restored.');
  };

  return (
    <>
      <ConsoleHeader
        title="Photos"
        sub="Reactive review of member photos. Photos of reported or held members come first."
        search
        q={q}
        onQ={setQ}
      />
      {loadError ? (
        <LoadError onRetry={() => void load()} />
      ) : (
        <>
          <FilterChips
            filters={[
              { key: 'all', label: 'All', n: photos.length },
              {
                key: 'reported',
                label: 'Reported or held members',
                n: photos.filter((p) => p.reportCount > 0 || p.ownerHeld).length,
              },
              { key: 'removed', label: 'Removed', n: photos.filter((p) => p.status === 'removed').length },
            ]}
            active={filt}
            onPick={(k) => (setFilt(k as FilterKey), setSel(null))}
          />
          <QueueLayout
            rows={rows}
            selectedId={sel}
            onSelect={(id) => (setSel(id), setNote(''))}
            emptyLabel="No photos in this view."
            detail={
              !x ? (
                <NoSelection label="Select a photo to review." />
              ) : (
                <>
                  <DetailHead title={`Photo · ${x.ownerHandle ? `@${x.ownerHandle}` : x.userId.slice(0, 8)}`} id={x.id} />
                  {x.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={x.url}
                      alt="Member photo under review"
                      className="max-h-[420px] w-full rounded-input border border-line-1 object-contain"
                    />
                  ) : (
                    <DetailBlock label="Photo file">
                      <span className="text-[13px] text-fg-3">
                        The file was deleted when this photo was removed, so it cannot be shown or restored.
                      </span>
                    </DetailBlock>
                  )}
                  <Facts
                    items={[
                      { k: 'Owner', v: x.ownerHandle ? `@${x.ownerHandle}` : x.userId },
                      { k: 'Slot', v: String(x.slot) },
                      { k: 'Uploaded', v: when(x.createdAt) },
                      { k: 'Status', v: x.status },
                      { k: 'Explicit', v: x.isExplicit ? 'yes' : 'no' },
                      { k: 'Public photo', v: x.isPublic ? 'yes' : 'no' },
                      { k: 'Open reports about owner', v: String(x.reportCount) },
                      { k: 'Owner on hold', v: x.ownerHeld ? 'yes' : 'no' },
                    ]}
                  />
                  {x.reportReasons.length > 0 && (
                    <DetailBlock label="Report reasons about this member">
                      <span className="text-[13px]">{x.reportReasons.join(' · ')}</span>
                    </DetailBlock>
                  )}
                  {x.status === 'removed' ? (
                    <>
                      <Facts
                        items={[
                          { k: 'Removed at', v: when(x.removedAt) },
                          { k: 'Removed by', v: x.removedBy ?? 'unknown' },
                          { k: 'Reason', v: x.reason ?? 'none recorded' },
                        ]}
                      />
                      <Warn>
                        Restore is not available for this photo. Removal deletes the stored file, so there is
                        nothing left to bring back. The member can upload a new photo in its place.
                      </Warn>
                      <ActionRow>
                        <Action label="Restore photo" onClick={act('restore')} disabled title="The file was deleted at removal" />
                      </ActionRow>
                    </>
                  ) : (
                    <>
                      <NoteBox
                        value={note}
                        onChange={setNote}
                        placeholder="Reason for removal (recorded with the action, shown to admins)"
                      />
                      <ActionRow>
                        <Action label="Remove photo" onClick={act('remove')} kind="danger" disabled={busy} />
                      </ActionRow>
                      <Warn>
                        Removal is permanent. The photo stops appearing everywhere at once and its file is
                        deleted, so it cannot be restored later.
                      </Warn>
                    </>
                  )}
                </>
              )
            }
          />
        </>
      )}
    </>
  );
}
