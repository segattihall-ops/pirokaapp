'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, CloseIcon } from '@/components/map/icons';
import { PhotoCertify } from '@/components/me/photo-certify';
import { PHOTO_CERTIFICATION_VERSION } from '@/lib/upload/certification';

/** Local glyphs in the app's icon recipe (24 grid, 1.8 stroke, round caps). */
function Glyph({ d, size = 20 }: { d: string[]; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
}

const RotateLeftIcon = ({ size }: { size?: number }) => (
  <Glyph size={size} d={['M3 12a9 9 0 1 0 2.6-6.4L3 8', 'M3 3v5h5']} />
);
const FlipIcon = ({ size }: { size?: number }) => (
  <Glyph size={size} d={['M12 3v18', 'M7 8l-4 4 4 4', 'M17 8l4 4-4 4']} />
);

type Stage = 'sheet' | 'edit' | 'certify';
type Edit = { rot: number; flip: boolean; zoom: number; ox: number; oy: number };

const FRAME_RATIO = 4 / 5; // crop frame: width / height
const OUT_W = 1080;
const OUT_H = Math.round(OUT_W / FRAME_RATIO);

const clampOffsets = (img: HTMLImageElement, W: number, H: number, st: Edit): Edit => {
  const swapped = st.rot === 90 || st.rot === 270;
  const ew = swapped ? img.naturalHeight : img.naturalWidth;
  const eh = swapped ? img.naturalWidth : img.naturalHeight;
  const s = Math.max(W / ew, H / eh) * st.zoom;
  const maxOx = Math.max(0, (ew * s - W) / 2);
  const maxOy = Math.max(0, (eh * s - H) / 2);
  return {
    ...st,
    ox: Math.min(maxOx, Math.max(-maxOx, st.ox)),
    oy: Math.min(maxOy, Math.max(-maxOy, st.oy)),
  };
};

const drawEdit = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  W: number,
  H: number,
  st: Edit,
) => {
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, W, H);
  const swapped = st.rot === 90 || st.rot === 270;
  const ew = swapped ? img.naturalHeight : img.naturalWidth;
  const eh = swapped ? img.naturalWidth : img.naturalHeight;
  const s = Math.max(W / ew, H / eh) * st.zoom;
  ctx.save();
  ctx.translate(W / 2 + st.ox, H / 2 + st.oy);
  ctx.rotate((st.rot * Math.PI) / 180);
  ctx.scale((st.flip ? -1 : 1) * s, s);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
};

/**
 * The profile photo upload flow, three beats:
 * 1. "Add photos" sheet carrying the Photo Guidelines link and the Upload action.
 * 2. A simple editor: crop by drag and zoom inside a 4:5 frame, rotate left, flip horizontal.
 * 3. "Certify your photo": the upload button stays disabled until the certification
 *    box is checked; the certification travels with the upload and is stored on the
 *    photos row (migration 059).
 */
export function PhotoUploadFlow({
  slot,
  onClose,
  onDone,
}: {
  slot: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<Stage>('sheet');
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [edit, setEdit] = useState<Edit>({ rot: 0, flip: false, zoom: 1, ox: 0, oy: 0 });
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [certified, setCertified] = useState(false);
  const [explicit, setExplicit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const srcUrlRef = useRef('');

  useEffect(
    () => () => {
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const [mounted, setMounted] = useState(false);

  // Every stage renders through a portal at the document root, the same
  // pattern as the shared Sheet. The flow is mounted inside a .glass card
  // (edit profile's Photos section), and a backdrop-filter ancestor becomes
  // the containing block for fixed descendants, which trapped these stages
  // inside that card: the page, its sticky Back/Save bar and the tab bar
  // painted over them and the actions fell off the screen (owner's phone
  // screenshot, Dec 17, 2026). At the root the fixed stages truly cover the
  // viewport. Body scroll locks while the flow is open so nothing behind
  // it moves or shows through.
  useEffect(() => {
    setMounted(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const portal = (node: ReactNode) => (mounted ? createPortal(node, document.body) : null);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setErr('');
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      srcUrlRef.current = url;
      setImg(image);
      setEdit({ rot: 0, flip: false, zoom: 1, ox: 0, oy: 0 });
      setStage('edit');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setErr('Could not read that image. Try another one.');
    };
    image.src = url;
    if (fileRef.current) fileRef.current.value = '';
  };

  // Keep the editor canvas matched to its frame and redraw on every edit change.
  const redraw = useCallback(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    if (!frame || !canvas || !img) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(frame.clientWidth * dpr);
    const H = Math.round(frame.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) drawEdit(ctx, img, W, H, edit);
  }, [img, edit]);

  useEffect(() => {
    if (stage !== 'edit') return;
    redraw();
    const frame = frameRef.current;
    if (!frame) return;
    const ro = new ResizeObserver(() => redraw());
    ro.observe(frame);
    return () => ro.disconnect();
  }, [stage, redraw]);

  const frameSize = () => {
    const frame = frameRef.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return {
      W: (frame?.clientWidth ?? 0) * dpr,
      H: (frame?.clientHeight ?? 0) * dpr,
      dpr,
    };
  };

  const confirmEdit = () => {
    if (!img) return;
    const out = document.createElement('canvas');
    out.width = OUT_W;
    out.height = OUT_H;
    const ctx = out.getContext('2d');
    if (!ctx) return setErr('Could not prepare that photo. Try again.');
    const { W } = frameSize();
    const k = W > 0 ? OUT_W / W : 1;
    drawEdit(ctx, img, OUT_W, OUT_H, { ...edit, ox: edit.ox * k, oy: edit.oy * k });
    out.toBlob(
      (b) => {
        if (!b) return setErr('Could not prepare that photo. Try again.');
        setBlob(b);
        setPreviewUrl(URL.createObjectURL(b));
        setCertified(false);
        setExplicit(false);
        setErr('');
        setStage('certify');
      },
      'image/jpeg',
      0.85,
    );
  };

  const upload = async () => {
    if (!blob || !certified) return;
    setBusy(true);
    setErr('');
    const fd = new FormData();
    fd.append('file', blob, 'photo.jpg');
    fd.append('slot', String(slot));
    fd.append('certified', 'true');
    fd.append('certificationVersion', PHOTO_CERTIFICATION_VERSION);
    if (explicit) fd.append('explicit', 'true');
    const r = await fetch('/api/onboarding/photos/upload', { method: 'POST', body: fd }).catch(
      () => null,
    );
    setBusy(false);
    if (!r?.ok) {
      return setErr((await r?.json().catch(() => ({})))?.error ?? 'Upload failed. Try again.');
    }
    onDone();
  };

  const hiddenInput = (
    <input
      ref={fileRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="hidden"
      onChange={(e) => onFile(e.target.files?.[0])}
    />
  );

  if (stage === 'sheet') {
    return portal(
      <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute inset-0 bg-black/60"
        />
        <div className="glass animate-in relative z-[1] max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-t-sheet border border-line-2 px-5 pb-[max(20px,var(--safe-bottom,16px))] pt-5 shadow-sheet sm:rounded-sheet">
          <div className="flex flex-col gap-2">
            <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Add photos</h2>
            <p className="text-[14px] leading-snug text-fg-2">
              Photos follow a few rules. Read the{' '}
              <Link href="/help/guidelines" className="font-medium text-green hover:text-green-hover">
                Photo Guidelines
              </Link>{' '}
              before you upload.
            </p>
          </div>
          {err && (
            <p role="alert" className="pt-3 text-[13px] text-danger">
              {err}
            </p>
          )}
          <div className="flex flex-col gap-2 pt-5">
            <button type="button" onClick={() => fileRef.current?.click()} className="btn-primary w-full">
              Upload
            </button>
            <button type="button" onClick={onClose} className="btn-ghost w-full">
              Cancel
            </button>
          </div>
          {hiddenInput}
        </div>
      </div>
    );
  }

  if (stage === 'edit') {
    return portal(
      <div className="fixed inset-0 z-[90] flex flex-col bg-ink-950">
        <div className="flex items-center justify-between px-4 pb-3 pt-[max(12px,var(--safe-top))]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel"
            className="tap flex items-center justify-center text-fg-2 hover:text-fg"
          >
            <CloseIcon size={20} />
          </button>
          <h2 className="text-[15px] font-semibold">Edit photo</h2>
          <button
            type="button"
            onClick={confirmEdit}
            aria-label="Use this photo"
            className="tap flex items-center justify-center rounded-full bg-green text-ink-950 shadow-[0_0_14px_rgba(1,251,157,0.45)]"
          >
            <CheckIcon size={18} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center px-4">
          <div
            ref={frameRef}
            style={{ width: 'min(430px, 100%, max(220px, calc((100dvh - 240px) * 0.8)))' }}
            className="relative aspect-[4/5] max-h-full touch-none overflow-hidden rounded-card border border-line-2 bg-ink-900"
          >
            <canvas
              ref={canvasRef}
              className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
              onPointerDown={(e) => {
                dragRef.current = { x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const last = dragRef.current;
                if (!last || !img) return;
                const { dpr } = frameSize();
                const dx = (e.clientX - last.x) * dpr;
                const dy = (e.clientY - last.y) * dpr;
                dragRef.current = { x: e.clientX, y: e.clientY };
                const { W, H } = frameSize();
                setEdit((st) => clampOffsets(img, W, H, { ...st, ox: st.ox + dx, oy: st.oy + dy }));
              }}
              onPointerUp={() => (dragRef.current = null)}
              onPointerCancel={() => (dragRef.current = null)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 px-5 pb-[max(18px,var(--safe-bottom,16px))] pt-2">
          <div className="flex items-center gap-3">
            <span className="text-[12px] font-medium text-fg-3">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={edit.zoom}
              aria-label="Zoom"
              onChange={(e) => {
                if (!img) return;
                const { W, H } = frameSize();
                setEdit((st) => clampOffsets(img, W, H, { ...st, zoom: Number(e.target.value) }));
              }}
              className="flex-1 accent-[#01fb9d]"
            />
          </div>
          <div className="flex items-center justify-center gap-8 pb-1">
            <button
              type="button"
              onClick={() => {
                if (!img) return;
                const { W, H } = frameSize();
                setEdit((st) =>
                  clampOffsets(img, W, H, { ...st, rot: (st.rot + 270) % 360, ox: 0, oy: 0 }),
                );
              }}
              className="tap flex flex-col items-center gap-1 text-[12px] font-medium text-fg-2 hover:text-fg"
            >
              <RotateLeftIcon size={22} />
              Rotate left
            </button>
            <button
              type="button"
              onClick={() => setEdit((st) => ({ ...st, flip: !st.flip }))}
              aria-pressed={edit.flip}
              className={`tap flex flex-col items-center gap-1 text-[12px] font-medium hover:text-fg ${
                edit.flip ? 'text-green' : 'text-fg-2'
              }`}
            >
              <FlipIcon size={22} />
              Flip horizontal
            </button>
          </div>
          {err && (
            <p role="alert" className="text-center text-[13px] text-danger">
              {err}
            </p>
          )}
        </div>
        {hiddenInput}
      </div>
    );
  }

  // stage === 'certify'
  // The content scrolls in its own region and the actions live in a pinned
  // footer with safe-area padding, so Certify & upload / Back to editor /
  // Cancel are always fully on screen — never under the tab bar, never at
  // the raw screen edge, never pushed off by a tall preview (the preview is
  // height-capped for the same reason).
  return portal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-ink-950">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-4 px-5 pb-4 pt-[max(24px,var(--safe-top))]">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Your edited photo"
              className="aspect-[4/5] max-h-[38dvh] w-full rounded-card border border-line-2 object-cover"
            />
          )}
          <PhotoCertify
            checked={certified}
            onChange={setCertified}
            explicit={explicit}
            onExplicitChange={setExplicit}
          />
          {explicit && (
            <p className="text-[13px] leading-snug text-fg-2">
              Because this photo is explicit, the map and lists will show your public photo, or a
              blurred version of this one until you choose a public photo. You can add a
              non-explicit photo and make it public any time from Edit Profile.
            </p>
          )}
          {err && (
            <p role="alert" className="text-[13px] text-danger">
              {err}
            </p>
          )}
        </div>
      </div>
      <div className="shrink-0 border-t border-line bg-ink-950 px-5 pb-[max(16px,var(--safe-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2">
          <button
            type="button"
            onClick={upload}
            disabled={!certified || busy}
            className="btn-primary w-full"
          >
            {busy ? 'Uploading…' : 'Certify & upload'}
          </button>
          <button type="button" onClick={() => setStage('edit')} disabled={busy} className="btn-ghost w-full">
            Back to editor
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="btn-ghost w-full">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
