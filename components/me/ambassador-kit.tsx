'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CONTACT_EMAIL } from '@/lib/contact';
import { prepareImage } from '@/lib/upload/client';
import { PHOTO_CERTIFICATION_VERSION } from '@/lib/upload/certification';
import { PhotoCertify } from '@/components/me/photo-certify';
import { composeBrandedPhoto, brandedBlob } from '@/lib/ambassadors/branded-photo';
import { TEE_SIZES } from '@/lib/ambassadors/kit';

type KitRequest = {
  id: string;
  full_name: string;
  size: string;
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  phone: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

type Photo = { url: string; img: HTMLImageElement };

const empty = { fullName: '', size: 'M', street: '', city: '', state: '', postalCode: '', country: '', phone: '' };

/**
 * ME → Ambassador → the consolidated ambassador form (Dec 22, 2026). One form, one
 * submit: the tee request (name, size, mailing address, optional phone) plus an
 * OPTIONAL photo. The request is stored by /api/ambassadors/kit and notified to
 * the ambassadors mailbox; it stays editable here until it ships. When a photo
 * is included, submitting also composes the branded Ambassador picture in the
 * browser (lib/ambassadors/branded-photo): downloadable for socials, and
 * settable as the profile photo through the normal certified upload path. With
 * no photo the form completes with just the tee request. Nothing is published
 * anywhere automatically.
 */
export function AmbassadorKit({ founding }: { founding: boolean }) {
  const t = useTranslations('me');
  const locale = useLocale();
  const [req, setReq] = useState<KitRequest | null | undefined>(undefined);
  const [handle, setHandle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState(empty);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [branded, setBranded] = useState<{ url: string; blob: Blob } | null>(null);
  const [certified, setCertified] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileDone, setProfileDone] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const photoUrlRef = useRef('');

  const load = useCallback(() => {
    fetch('/api/ambassadors/kit', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { request: null }))
      .then((j) => {
        setReq(j.request ?? null);
        setHandle(j.handle ?? null);
        if (j.request) {
          setF({
            fullName: j.request.full_name ?? '',
            size: j.request.size ?? 'M',
            street: j.request.street ?? '',
            city: j.request.city ?? '',
            state: j.request.state ?? '',
            postalCode: j.request.postal_code ?? '',
            country: j.request.country ?? '',
            phone: j.request.phone ?? '',
          });
        }
      })
      .catch(() => setReq(null));
  }, []);
  useEffect(load, [load]);

  useEffect(
    () => () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    },
    [],
  );

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setErr('');
    try {
      const prepared = await prepareImage(file, 1600);
      const url = URL.createObjectURL(prepared);
      const img = new Image();
      img.onload = () => {
        if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
        photoUrlRef.current = url;
        setPhoto({ url, img });
        setBranded(null);
        setProfileDone(false);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    } catch {
      setErr(t('somethingWentWrong'));
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const removePhoto = () => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = '';
    setPhoto(null);
    setBranded(null);
    setProfileDone(false);
  };

  const submit = async () => {
    const required = [f.fullName, f.street, f.city, f.state, f.postalCode, f.country];
    if (required.some((v) => v.trim().length < 1)) return setErr(t('kitRequired'));
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/ambassadors/kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: f.fullName.trim(),
          size: f.size,
          street: f.street.trim(),
          city: f.city.trim(),
          state: f.state.trim(),
          postalCode: f.postalCode.trim(),
          country: f.country.trim(),
          phone: f.phone.trim() || undefined,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? t('kitSaveFail'));
      setReq(j.request ?? null);
      setEditing(false);
      if (photo) {
        const canvas = composeBrandedPhoto(photo.img, {
          founding,
          handle,
          badgeLabel: founding ? t('kitBadgeFounding') : t('kitBadge'),
        });
        const blob = await brandedBlob(canvas);
        if (blob) setBranded({ url: URL.createObjectURL(blob), blob });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('kitSaveFail'));
    } finally {
      setBusy(false);
    }
  };

  const useAsProfile = async () => {
    if (!branded || !certified) return;
    setProfileBusy(true);
    setProfileErr('');
    const fd = new FormData();
    fd.append('file', branded.blob, 'piroka-ambassador.jpg');
    fd.append('slot', '0');
    fd.append('certified', 'true');
    fd.append('certificationVersion', PHOTO_CERTIFICATION_VERSION);
    const r = await fetch('/api/onboarding/photos/upload', { method: 'POST', body: fd }).catch(() => null);
    setProfileBusy(false);
    if (!r?.ok) {
      return setProfileErr((await r?.json().catch(() => ({})))?.error ?? t('kitProfileFail'));
    }
    setProfileDone(true);
  };

  if (req === undefined) return null;

  const shipped = req?.status === 'shipped';
  const showForm = !req || editing;
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  const field = (
    label: string,
    k: keyof typeof empty,
    opts?: { optional?: boolean; maxLength?: number; autoComplete?: string },
  ) => (
    <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
      {label}{' '}
      {opts?.optional && <span className="font-normal text-fg-4">{t('optional')}</span>}
      <input
        value={f[k]}
        onChange={set(k)}
        maxLength={opts?.maxLength ?? 120}
        autoComplete={opts?.autoComplete}
        className="input h-11 font-normal text-fg"
      />
    </label>
  );

  const summaryRow = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] font-semibold text-fg-3">{label}</span>
      <span className="text-right text-[13px] text-fg">{value}</span>
    </div>
  );

  return (
    <div className="mt-1 flex flex-col gap-2 border-t border-line-1 pt-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-3">{t('kitHeading')}</p>

      {!showForm && req ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-semibold text-green">{t('kitSavedTitle')}</p>
          <p className="text-[12px] leading-[1.5] text-fg-4">
            {shipped
              ? t('kitShippedBody')
              : `${t('kitSavedBody')} ${t('kitRequestedOn', {
                  date: new Date(req.created_at).toLocaleDateString(locale),
                })}`}
          </p>
          <div className="mt-1 flex flex-col gap-1 rounded-input border border-line-1 p-3">
            {summaryRow(t('kitFullName'), req.full_name)}
            {summaryRow(t('kitSize'), req.size)}
            {summaryRow(t('kitStreet'), req.street)}
            {summaryRow(t('kitCity'), req.city)}
            {summaryRow(t('kitState'), req.state)}
            {summaryRow(t('kitPostal'), req.postal_code)}
            {summaryRow(t('kitCountry'), req.country)}
            {req.phone && summaryRow(t('kitPhone'), req.phone)}
          </div>
          {!shipped && (
            <button type="button" onClick={() => setEditing(true)} className="btn-secondary mt-1 h-10 text-[13px]">
              {t('kitEdit')}
            </button>
          )}
          <p className="text-[12px] leading-[1.5] text-fg-4">
            {t('kitChangesNote')}{' '}
            <a href={`mailto:${CONTACT_EMAIL.ambassadors}`} className="underline hover:text-fg-2">
              {CONTACT_EMAIL.ambassadors}
            </a>
            .
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] leading-[1.5] text-fg-2">{t('kitIntro')}</p>
          {field(t('kitFullName'), 'fullName', { maxLength: 120, autoComplete: 'name' })}
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-fg-3">
            {t('kitSize')}
            <select value={f.size} onChange={set('size')} className="input h-11 font-normal text-fg">
              {TEE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          {field(t('kitStreet'), 'street', { maxLength: 200, autoComplete: 'street-address' })}
          <div className="grid grid-cols-2 gap-2">
            {field(t('kitCity'), 'city', { autoComplete: 'address-level2' })}
            {field(t('kitState'), 'state', { autoComplete: 'address-level1' })}
            {field(t('kitPostal'), 'postalCode', { maxLength: 24, autoComplete: 'postal-code' })}
            {field(t('kitCountry'), 'country', { autoComplete: 'country-name' })}
          </div>
          {field(t('kitPhone'), 'phone', { optional: true, maxLength: 40, autoComplete: 'tel' })}

          <div className="mt-1 flex flex-col gap-2 rounded-input border border-line-1 p-3">
            <p className="text-[12px] font-semibold text-fg-3">
              {t('kitPhotoHeading')} <span className="font-normal text-fg-4">{t('optional')}</span>
            </p>
            <p className="text-[12px] leading-[1.5] text-fg-4">{t('kitPhotoIntro')}</p>
            {photo ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt="" className="h-16 w-16 rounded-input border border-line-2 object-cover" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="btn-secondary h-9 px-3 text-[12px]"
                  >
                    {t('kitPhotoChange')}
                  </button>
                  <button type="button" onClick={removePhoto} className="btn-ghost h-9 px-3 text-[12px]">
                    {t('kitPhotoRemove')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="btn-secondary h-10 text-[13px]"
              >
                {t('kitPhotoAdd')}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => onPhoto(e.target.files?.[0])}
            />
          </div>

          {err && (
            <p role="alert" className="text-[12px] text-danger">
              {err}
            </p>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="btn-primary-glow tap inline-flex h-10 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
          >
            {busy ? t('kitSubmitting') : req ? t('kitUpdate') : t('kitSubmit')}
          </button>
        </div>
      )}

      {branded && (
        <div className="mt-1 flex flex-col gap-2 rounded-input border border-line-1 p-3">
          <p className="text-[13px] font-semibold text-fg">{t('kitBrandedTitle')}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={branded.url}
            alt={t('kitBrandedTitle')}
            className="aspect-square w-full rounded-card border border-line-2 object-cover"
          />
          <p className="text-[12px] leading-[1.5] text-fg-4">{t('kitBrandedBody')}</p>
          <a href={branded.url} download="piroka-ambassador.jpg" className="btn-secondary flex h-10 items-center justify-center text-[13px]">
            {t('kitDownload')}
          </a>
          {profileDone ? (
            <p className="text-[12px] text-green">{t('kitProfileDone')}</p>
          ) : (
            <>
              <PhotoCertify checked={certified} onChange={setCertified} />
              {profileErr && (
                <p role="alert" className="text-[12px] text-danger">
                  {profileErr}
                </p>
              )}
              <button
                type="button"
                onClick={useAsProfile}
                disabled={!certified || profileBusy}
                className="btn-primary-glow tap inline-flex h-10 items-center justify-center rounded-btn px-4.5 text-[13px] font-semibold text-ink-950"
              >
                {profileBusy ? t('kitProfileSetting') : t('kitUseProfile')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
