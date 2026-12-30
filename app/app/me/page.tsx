import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getSession } from '@/lib/auth/server';
import { isPhotoRemoved } from '@/lib/photos/moderation';
import { isAdmin } from '@/lib/auth/admin';
import { PushToggle } from '@/components/push/push-toggle';
import { NotifPrefs } from '@/components/me/notif-prefs';
import { HeatPulsePref } from '@/components/me/heat-pulse-pref';
import { SuggestionsPref } from '@/components/me/suggestions-pref';
import { LanguageSelector } from '@/components/i18n/language-selector';
import { SignOutButton } from '@/components/account/sign-out-button';
import { AlbumInbox } from '@/components/me/album-inbox';
import { CompletionPrompt } from '@/components/me/completion-prompt';
import { FavoritesList } from '@/components/me/favorites-list';
import { YourType } from '@/components/me/your-type';
import { TripsList } from '@/components/me/trips-list';
import { DeleteAccount } from '@/components/me/delete-account';
import { AccountData } from '@/components/me/account-data';
import { PasskeySettings } from '@/components/me/passkey-settings';
import { FeedbackButton } from '@/components/growth/feedback-button';
import { ReferralProgram } from '@/components/growth/referral-program';
import { SafeMeetMe } from '@/components/meet/safemeet-me';
import { HealthCardMe } from '@/components/me/health-card-me';
import { AmbassadorApply } from '@/components/me/ambassador-apply';
import { Admirers } from '@/components/me/admirers';
import { PinSettings } from '@/components/safety/pin-lock';
import { EmailVerify } from '@/components/me/email-verify';
import { PhotoVerify } from '@/components/me/photo-verify';
import { IdVerify } from '@/components/me/id-verify';
import { supabaseAdmin } from '@/lib/db/client';
import { photoUrl } from '@/lib/upload/storage';
import { isPaid, planLabel } from '@/lib/billing/plans';
import { ChevronRightIcon, ShieldCheckIcon } from '@/components/map/icons';

export const metadata: Metadata = { title: 'Me' };
export const dynamic = 'force-dynamic';

const ROWS: { key: 'safetyCenter' | 'guidelines' | 'privacySafety' | 'partners'; href: string }[] = [
  { key: 'safetyCenter', href: '/help/safety' },
  { key: 'guidelines', href: '/help/guidelines' },
  { key: 'privacySafety', href: '/help/privacy' },
  { key: 'partners', href: '/partners' },
];

function Section({ title, delay = 0, children }: { title: string; delay?: number; children: React.ReactNode }) {
  return (
    <section className="flex animate-in flex-col gap-3" style={{ animationDelay: `${delay}ms` }}>
      <h2 className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-fg-3">{title}</h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

export default async function MePage() {
  const t = await getTranslations('mePage');
  const session = await getSession();
  if (!session) return null;
  const admin = isAdmin(session);
  const [{ data: me }, { data: photo }] = supabaseAdmin
    ? await Promise.all([
        supabaseAdmin.from('users').select('handle, plan').eq('id', session.userId).maybeSingle(),
        supabaseAdmin
          .from('photos')
          .select('storage_key, mod_status')
          .eq('user_id', session.userId)
          .eq('slot', 0)
          .maybeSingle(),
      ])
    : [{ data: null }, { data: null }];
  const handle = me?.handle ?? null;
  const plan = me?.plan ?? null;
  // A main photo removed by moderation (070) was deleted from storage; never sign it.
  const mainPhoto = photo && !isPhotoRemoved(photo) ? await photoUrl(photo.storage_key) : null;

  return (
    <section className="mx-auto flex w-full max-w-[560px] animate-in flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <span className="eyebrow">{t('eyebrow')}</span>
      <h1 className="text-h2 sm:text-h1">{t('title')}</h1>

      <Section title={t('sections.profile')}>
        <div className="glass-hero flex items-center gap-3 rounded-card px-4 py-3.5">
          <div className="relative shrink-0">
            <Link
              href="/app/me/edit"
              aria-label={t('editProfile')}
              className="block h-[84px] w-[84px] overflow-hidden rounded-full bg-ink-800 shadow-[0_0_18px_rgba(0,229,160,0.45)] ring-2 ring-green"
            >
              {mainPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mainPhoto} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[28px] font-bold text-fg-3">
                  {(handle ?? '?').slice(0, 1).toUpperCase()}
                </span>
              )}
            </Link>
            {session.ageVerified && (
              <span
                aria-hidden
                className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-green text-ink-950 shadow-[0_0_12px_rgba(0,229,160,0.6)] ring-2 ring-ink-950"
              >
                <ShieldCheckIcon size={13} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{handle ? `@${handle}` : t('anonymous')}</p>
            <p className="truncate text-[12px] text-fg-3">{session.email ?? session.provider}</p>
            {(session.ageVerified || isPaid(plan)) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {session.ageVerified && (
                  <span className="pill-glass font-semibold text-green">
                    <ShieldCheckIcon size={12} />
                    {t('verified')}
                  </span>
                )}
                {isPaid(plan) && (
                  <span className="inline-flex items-center rounded-chip bg-green px-2.5 py-0.5 text-[11px] font-bold text-ink-950 shadow-[0_0_14px_rgba(0,229,160,0.45)]">
                    {planLabel(plan)}
                  </span>
                )}
              </div>
            )}
            <Link href="/app/me/edit" className="tap-link gap-0.5 text-[12px] font-semibold text-green">
              {t('editProfile')}
              <ChevronRightIcon size={13} />
            </Link>
          </div>
          <SignOutButton anonymous={session.anonymous} />
        </div>

        <CompletionPrompt anonymous={session.anonymous} />

        <AlbumInbox />

        <YourType />

        <Admirers />

        <FavoritesList />

        <TripsList />
      </Section>

      <Section title={t('sections.account')} delay={70}>
        <LanguageSelector />

        <PasskeySettings />

        <EmailVerify />

        <AccountData />
      </Section>

      <Section title={t('sections.privacy')} delay={140}>
        <SafeMeetMe />

        <HealthCardMe />

        <IdVerify />

        <PhotoVerify />

        <PinSettings />
      </Section>

      <Section title={t('sections.notifications')} delay={210}>
        <PushToggle />

        <NotifPrefs />

        <HeatPulsePref />

        <SuggestionsPref />
      </Section>

      <Section title={t('sections.plan')} delay={280}>
        <Link
          id="billing"
          href="/app/me/plan"
          className="glass flex scroll-mt-4 items-center justify-between rounded-card px-4 py-3.5 text-[14px] font-medium transition-all duration-200 hover:shadow-glow"
        >
          {t('planBilling')}
          <span className="text-fg-4">
            <ChevronRightIcon size={16} />
          </span>
        </Link>

        <ReferralProgram />

        <AmbassadorApply />
      </Section>

      <Section title={t('sections.support')} delay={350}>
        <FeedbackButton />

        <div className="flex flex-col gap-2">
          {ROWS.map((r) => (
            <Link
              key={r.key}
              href={r.href}
              className="glass flex items-center justify-between rounded-card px-4 py-3.5 text-[14px] font-medium transition-all duration-200 hover:shadow-glow"
            >
              {t(`rows.${r.key}`)}
              <span className="text-fg-4">
                <ChevronRightIcon size={16} />
              </span>
            </Link>
          ))}
          {admin && (
            <Link
              href="/admin"
              className="glass flex items-center justify-between rounded-card px-4 py-3.5 text-[14px] font-medium text-green transition-all duration-200 hover:shadow-glow"
            >
              {t('admin')}
              <span className="text-fg-4">
                <ChevronRightIcon size={16} />
              </span>
            </Link>
          )}
        </div>
      </Section>

      <DeleteAccount />
    </section>
  );
}
