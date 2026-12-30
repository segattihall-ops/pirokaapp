'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useEffect } from 'react';
import { fetchSession, recordConsent } from '@/lib/auth/client';
import { getPosition, INTENTS } from '@/lib/geo/client';
import { Wordmark } from '@/components/logo';
import { PhotoCertify } from '@/components/me/photo-certify';
import { PHOTO_CERTIFICATION_VERSION } from '@/lib/upload/certification';
import { CheckIcon, CloseIcon, PlusIcon } from '@/components/map/icons';
import { COMM, GENDER, ICONS, ORIENT, PRONOUNS, SHOW_ME, VIS_OPTS } from '@/lib/profile/options';
import { useTranslations } from 'next-intl';

type Step = 1 | 2 | 3 | 4 | 5;

export function OnboardingClient() {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [mode, setMode] = useState<'named' | 'anon'>('named');
  // Signed in anonymously: one quick-setup screen, like the anonymous flow people know from Sniffies.
  const [quick, setQuick] = useState(false);
  const [name, setName] = useState('');
  const [pronouns, setPronouns] = useState<string[]>([]);
  const [customPronoun, setCustomPronoun] = useState('');
  const [gender, setGender] = useState<string[]>([]);
  const [orientation, setOrientation] = useState<string[]>([]);
  const [community, setCommunity] = useState<string[]>([]);
  const [showMe, setShowMe] = useState<string[]>([]);
  const [safety, setSafety] = useState({ blurPhotos: true, verifiedOnly: false, strangerFilter: true });
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoCertified, setPhotoCertified] = useState(false);
  const [location, setLocation] = useState<'idle' | 'asking' | 'ok' | 'denied'>('idle');
  const [visibility, setVisibility] = useState('Neighborhood');
  const [intent, setIntent] = useState('');
  const [icon, setIcon] = useState('πroka');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Anonymous members skip the identity and photo steps: show-up → who to see → location & privacy.
  // Everything skipped can be filled in later from ME → Edit profile.
  const STEPS: Step[] = quick ? [3] : mode === 'anon' ? [1, 3] : [1, 2, 3, 4, 5];
  const stepIndex = Math.max(0, STEPS.indexOf(step));
  const isLast = stepIndex === STEPS.length - 1;

  useEffect(() => {
    fetchSession().then((s) => {
      if (!s) return router.push('/?gate=1');
      // The 18+ gate is the member's own confirmation (Dec 30, 2026): a session with
      // consent on record is through it, registered or anonymous. Registered sessions
      // also carry ageVerified, set by /api/consent with the confirmation; the consent
      // check here covers a session that consented before that change. ID verification
      // is an overlay for specific features and never gates profile setup.
      const selfConfirmed = Boolean(s.consentAt);
      if (!s.ageVerified && !selfConfirmed) return router.push('/?gate=1');
      if (s.provider === 'anonymous') {
        setQuick(true);
        setMode('anon');
        setShowMe((prev) => (prev.length ? prev : ['Everyone']));
        setStep(3);
      }
    });
  }, [router]);

  const toggleArray = (arr: string[], val: string) =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const toggleShowMe = (val: string) => {
    if (val === 'Everyone') {
      setShowMe(showMe.includes('Everyone') ? [] : ['Everyone']);
    } else {
      setShowMe((prev) =>
        prev.includes(val) ? prev.filter((x) => x !== val) : [...prev.filter((x) => x !== 'Everyone'), val],
      );
    }
  };

  const isStep1Ready = mode === 'anon' || name.trim().length >= 2;
  const isStep3Ready = showMe.length > 0;

  const finish = async () => {
    setSaving(true);
    setSaveErr('');
    try {
      const allPronouns = customPronoun.trim() ? [...pronouns, customPronoun.trim()] : pronouns;
      let ref: string | undefined;
      try {
        ref = localStorage.getItem('piroka_ref') ?? undefined;
      } catch {}
      const r = await fetch('/api/onboarding/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anonymous: mode === 'anon',
          displayName: name.trim(),
          pronouns: allPronouns,
          gender,
          orientation,
          communities: community,
          showMe,
          ...safety,
          visibility: visibility.toLowerCase(),
          disguiseIcon: icon === 'πroka' ? 'piroka' : icon.toLowerCase(),
          ...(ref ? { ref } : {}),
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? t('saveError'));

      for (let slot = 0; slot < photos.length; slot++) {
        const blob = await (await fetch(photos[slot])).blob();
        const fd = new FormData();
        fd.append('file', blob, `photo-${slot}.jpg`);
        fd.append('slot', String(slot));
        fd.append('certified', 'true');
        fd.append('certificationVersion', PHOTO_CERTIFICATION_VERSION);
        const u = await fetch('/api/onboarding/photos/upload', { method: 'POST', body: fd });
        if (!u.ok) throw new Error((await u.json().catch(() => ({}))).error ?? t('photoUploadError'));
      }

      if (coords) {
        await fetch('/api/me/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(coords),
        });
      }

      await recordConsent().catch(() => {});
      if (intent) {
        await fetch('/api/me/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ intent, hours: 2, travelMi: intent === 'travel' ? 5 : undefined }),
        }).catch(() => {});
      }
      try {
        localStorage.removeItem('piroka_ref');
      } catch {}
      router.push('/app/map');
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : t('somethingWrong'));
      setSaving(false);
    }
  };

  const handleNext = async () => {
    const next = STEPS[stepIndex + 1];
    if (next) setStep(next);
    else await finish();
  };

  const askLocation = async () => {
    setLocation('asking');
    const p = await getPosition({ ask: true });
    setCoords({ lat: p.lat, lng: p.lon });
    setLocation(p.precise ? 'ok' : 'denied');
  };

  const addFiles = (files: FileList | null) => {
    Array.from(files || [])
      .slice(0, 3 - photos.length)
      .forEach((f) => {
        const r = new FileReader();
        r.onload = () => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            const k = Math.min(1, 1600 / Math.max(img.width, img.height));
            c.width = img.width * k;
            c.height = img.height * k;
            c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
            setPhotos((prev) => [...prev, c.toDataURL('image/jpeg', 0.85)].slice(0, 3));
          };
          img.src = r.result as string;
        };
        r.readAsDataURL(f);
      });
  };

  const stepTitles: Record<Step, [string, string]> = {
    1: [t('steps.step1Title'), mode === 'anon' ? t('steps.step1AnonSub') : t('steps.step1NamedSub')],
    2: [t('steps.step2Title'), t('steps.step2Sub')],
    3:
      mode === 'anon'
        ? [t('steps.quickTitle'), t('steps.quickSub')]
        : [t('steps.step3Title'), t('steps.step3Sub')],
    4: [t('steps.step4Title'), t('steps.step4Sub')],
    5: [t('steps.step5Title'), t('steps.step5Sub')],
  };

  const locationRow = (
    <div className="border-white/8 bg-white/3 flex items-center justify-between gap-3 rounded-[16px] border px-3.5 py-3.5">
      <div className="space-y-0.5">
        <span className="text-sm font-semibold">{t('location.label')}</span>
        <span className="text-xs text-fg-3">
          {location === 'idle' && t('location.idle')}
          {location === 'asking' && t('location.asking')}
          {location === 'ok' && t('location.ok')}
          {location === 'denied' && t('location.denied')}
        </span>
      </div>
      {location === 'idle' && (
        <button onClick={askLocation} className="btn-secondary shrink-0 px-3.5 py-1.5 text-xs">
          {t('location.allow')}
        </button>
      )}
      {location === 'ok' && (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-green">
          <CheckIcon size={12} />
          {t('location.on')}
        </span>
      )}
    </div>
  );

  const [title, subtitle] = stepTitles[step];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-5 px-4 py-[calc(28px+var(--safe-top))] pb-[calc(40px+var(--safe-bottom))]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wordmark size={20} />
        </div>
      </div>

      {/* Progress (reference 02, Dec 19, 2026): one continuous thin neon bar instead of
          segments, with the step count on the left and the flow name on the right. The
          fill is the same step fraction the segments showed; step logic is untouched. */}
      <div className="-mt-2 flex flex-col gap-2">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-fg-3">
            {t('progress.step')} <span className="font-semibold text-green">{stepIndex + 1}</span> {t('progress.of', { total: STEPS.length })}
          </span>
          <span className="text-fg-3">{t('progress.profileSetup')}</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-green shadow-[0_0_8px_rgba(0,229,160,0.6)] transition-all duration-300"
            style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Card — remounts per step (key) so each step enters with the piIn rise. */}
      <section
        key={step}
        className="glass-hero flex animate-[piIn_.4s_ease-out_both] flex-col gap-5 rounded-[28px] px-6 py-7"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-3">{subtitle}</p>
        </div>

        {/* Step 1: Name & Pronouns */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {[
                { k: 'named', l: t('modeNamed.label'), s: t('modeNamed.sub') },
                { k: 'anon', l: t('modeAnon.label'), s: t('modeAnon.sub') },
              ].map((opt) => (
                <button
                  key={opt.k}
                  onClick={() => {
                    setMode(opt.k as 'named' | 'anon');
                    if (opt.k === 'anon' && showMe.length === 0) setShowMe(['Everyone']);
                  }}
                  className={`relative space-y-1 rounded-[16px] border p-3.5 text-left text-sm transition-all ${
                    mode === opt.k
                      ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent'
                      : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
                  }`}
                >
                  <div className="font-semibold">{opt.l}</div>
                  <div className={`text-xs ${mode === opt.k ? 'text-ink-950/70' : 'text-fg-3'}`}>{opt.s}</div>
                </button>
              ))}
            </div>

            {mode === 'named' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-fg-3">{t('displayName')}</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={24}
                  placeholder={t('displayNamePlaceholder')}
                  className="input"
                />
              </label>
            )}

            <div className="space-y-2">
              <span className="text-sm font-semibold">{t('pronouns')}</span>
              <div className="flex flex-wrap gap-1.5">
                {PRONOUNS.map((p) => (
                  <button
                    key={p}
                    onClick={() => setPronouns(toggleArray(pronouns, p))}
                    className={`rounded-full border px-3 py-2 text-xs font-medium transition-all ${
                      pronouns.includes(p)
                        ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent'
                        : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)] text-fg'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customPronoun}
                onChange={(e) => setCustomPronoun(e.target.value)}
                placeholder={t('customPronounPlaceholder')}
                className="input mt-2"
              />
            </div>

            <div className="glass flex items-center gap-3 rounded-[16px] px-4 py-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green shadow-[0_0_18px_rgba(0,229,160,0.45)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#07110D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 3l7 2.8V11c0 4.6-3 7.9-7 9.5C8 18.9 5 15.6 5 11V5.8L12 3z" />
                  <path d="m9 11.5 2 2 4-4" />
                </svg>
              </span>
              <span className="space-y-0.5">
                <span className="block text-sm font-semibold">{t('ageVerified')}</span>
                <span className="block text-xs text-fg-3">{t('birthdayNeverShown')}</span>
              </span>
            </div>
          </div>
        )}

        {/* Step 2: Identities — list pickers instead of 66 chips */}
        {step === 2 && (
          <div className="space-y-4">
            <ListPick label={t('genderLabel')} options={GENDER} value={gender} onChange={setGender} />
            <ListPick label={t('orientationLabel')} options={ORIENT} value={orientation} onChange={setOrientation} />
            <ListPick label={t('communitiesLabel')} options={COMM} value={community} onChange={setCommunity} />
            <p className="text-xs text-fg-3">{t('identitiesNote')}</p>
          </div>
        )}

        {/* Step 3: Show Me & Safety */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="text-sm font-semibold">{t('steps.step3Title')}</span>
              <div className="grid grid-cols-3 gap-2">
                {SHOW_ME.map(([l, s]) => (
                  <button
                    key={l}
                    onClick={() => toggleShowMe(l)}
                    aria-pressed={showMe.includes(l)}
                    className={`space-y-1 rounded-[16px] border p-3 text-left text-xs transition-all ${
                      showMe.includes(l) ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent' : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
                    }`}
                  >
                    <div className="font-semibold">{l}</div>
                    <div className={showMe.includes(l) ? 'text-ink-950/70' : 'text-fg-3'}>{s}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-semibold">{t('yourIntent')} <span className="font-normal text-fg-3">{t('optional')}</span></span>
              <div className="grid grid-cols-3 gap-2">
                {INTENTS.map((i) => (
                  <button
                    key={i.value}
                    type="button"
                    onClick={() => setIntent(intent === i.value ? '' : i.value)}
                    aria-pressed={intent === i.value}
                    className={`space-y-1 rounded-[16px] border p-3 text-left text-xs transition-all ${
                      intent === i.value ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent' : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: intent === i.value ? '#07110D' : i.color }}
                      />
                      {i.label}
                    </span>
                    <span className={`block ${intent === i.value ? 'text-ink-950/70' : 'text-fg-3'}`}>{i.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {mode === 'anon' ? (
              <>
                {locationRow}
                <p className="text-xs text-fg-3">{t('anonSafetyNote')}</p>
              </>
            ) : (
              <div className="space-y-2">
                <span className="text-sm font-semibold">{t('safetyDefaults')}</span>
                <div className="space-y-2">
                  {[
                    { k: 'blurPhotos', l: t('safetyBlur.label'), s: t('safetyBlur.sub') },
                    { k: 'verifiedOnly', l: t('safetyVerified.label'), s: t('safetyVerified.sub') },
                    { k: 'strangerFilter', l: t('safetyFilter.label'), s: t('safetyFilter.sub') },
                  ].map(({ k, l, s }) => (
                    <button
                      key={k}
                      onClick={() => setSafety((prev) => ({ ...prev, [k]: !prev[k as keyof typeof prev] }))}
                      className="border-white/8 bg-white/2 hover:border-white/12 flex items-center justify-between gap-3 rounded-[14px] border px-3.5 py-3 transition-colors"
                    >
                      <div className="space-y-0.5 text-left">
                        <div className="text-xs font-semibold">{l}</div>
                        <div className="text-xs text-fg-3">{s}</div>
                      </div>
                      <div
                        className={`h-6 w-10 flex-shrink-0 rounded-full p-1 transition-all ${
                          safety[k as keyof typeof safety]
                            ? 'justify-end bg-green'
                            : 'bg-white/14 justify-start'
                        } flex`}
                      >
                        <div className="h-4 w-4 rounded-full bg-fg" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 4: Photos */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="grid grid-cols-[1.7fr_1fr_1fr] gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={
                    i === 0
                      ? 'glass relative aspect-[3/4] overflow-hidden rounded-[16px]'
                      : 'bg-white/3 relative aspect-[3/4] overflow-hidden rounded-[16px] border-2 border-dashed border-green/40'
                  }
                >
                  {photos[i] ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photos[i]} alt={t('uploadedAlt')} className="h-full w-full object-cover" />
                      {i === 0 && (
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-green px-2 py-0.5 text-[10px] font-bold text-ink-950 shadow-[0_0_14px_rgba(0,229,160,0.45)]">
                          {t('mainBadge')}
                        </span>
                      )}
                      <button
                        onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                        aria-label={t('removePhoto')}
                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/80 text-fg transition-colors hover:text-green"
                      >
                        <CloseIcon size={13} />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-fg-3 hover:text-fg"
                    >
                      <span className="text-green">
                        <PlusIcon size={24} />
                      </span>
                      <span className="text-xs font-medium">{i === 0 ? t('mainPhoto') : t('album')}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-fg-3">{t('photosNote')}</p>
            {photos.length > 0 && (
              <PhotoCertify checked={photoCertified} onChange={setPhotoCertified} />
            )}
            <button onClick={() => setStep(5)} className="text-xs font-medium text-fg-3 hover:text-fg">
              {t('stayFaceless')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => addFiles(e.currentTarget.files)}
              className="hidden"
            />
          </div>
        )}

        {/* Step 5: Location & Privacy */}
        {step === 5 && (
          <div className="space-y-4">
            {locationRow}

            <div className="space-y-2">
              <span className="text-sm font-semibold">{t('othersSee')}</span>
              <div className="grid grid-cols-3 gap-2">
                {VIS_OPTS.map(([l, s]) => (
                  <button
                    key={l}
                    onClick={() => setVisibility(l)}
                    className={`space-y-0.5 rounded-[14px] border p-3 text-left text-xs transition-all ${
                      visibility === l ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent' : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
                    }`}
                  >
                    <div className="font-semibold">{l}</div>
                    <div className={visibility === l ? 'text-ink-950/70' : 'text-fg-3'}>{s}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-semibold">{t('appIcon')}</span>
              <div className="grid grid-cols-4 gap-2">
                {ICONS.map(([l, g, bg, fg]) => (
                  <button
                    key={l}
                    onClick={() => setIcon(l)}
                    className={`space-y-1.5 rounded-[14px] border p-3 text-center text-xs transition-all ${
                      icon === l ? 'bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent' : 'border-[rgba(255,255,255,0.13)] bg-[linear-gradient(160deg,rgba(255,255,255,0.09),rgba(255,255,255,0.02)_55%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md hover:border-[rgba(0,214,143,0.42)]'
                    }`}
                  >
                    <div
                      className={`mx-auto flex h-10 w-10 items-center justify-center rounded-[11px] ${bg} font-bold ${fg}`}
                    >
                      {g}
                    </div>
                    <div className="text-xs font-medium">{l}</div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-fg-3">{t('appIconNote')}</p>
            </div>
          </div>
        )}
      </section>

      {/* Footer buttons */}
      <div className="flex gap-2">
        {stepIndex > 0 && (
          <button onClick={() => setStep(STEPS[stepIndex - 1])} className="btn-secondary">
            {t('back')}
          </button>
        )}
        <button
          onClick={handleNext}
          disabled={
            saving ||
            (step === 1 && !isStep1Ready) ||
            (step === 3 && !isStep3Ready) ||
            (step === 4 && photos.length > 0 && !photoCertified)
          }
          className="btn-primary-glow h-[50px] flex-1 rounded-[16px] text-[15px] font-bold text-ink-950 disabled:cursor-not-allowed disabled:text-fg-4"
        >
          {saving ? t('saving') : isLast ? t('enter') : t('continueAction')}
        </button>
      </div>
      {saveErr && (
        <p role="alert" className="text-center text-xs text-danger">
          {saveErr}
        </p>
      )}

      <p className="text-center text-xs text-fg-4">{t('changeLater')}</p>
    </div>
  );
}

/** Compact multi-select: chosen items as removable chips plus a native list to add more. */
function ListPick({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const t = useTranslations('onboarding');
  const remaining = options.filter((o) => !value.includes(o));
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs font-semibold">
        <span>{label}</span>
        {value.length > 0 && <span className="text-fg-3">{t('listPick.selected', { count: value.length })}</span>}
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(value.filter((x) => x !== v))}
              aria-label={t('listPick.remove', { value: v })}
              className="bg-green font-semibold text-ink-950 shadow-[0_0_18px_rgba(0,229,160,0.45)] border-transparent flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs"
            >
              {v}
              <span aria-hidden className="text-ink-950/60">
                <CloseIcon size={11} />
              </span>
            </button>
          ))}
        </div>
      )}
      <select
        value=""
        aria-label={t('listPick.addLabel', { label: label.toLowerCase() })}
        onChange={(e) => e.target.value && onChange([...value, e.target.value])}
        className="input h-11"
        disabled={remaining.length === 0}
      >
        <option value="">{remaining.length ? t('listPick.addOption', { label: label.toLowerCase() }) : t('listPick.allAdded')}</option>
        {remaining.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
