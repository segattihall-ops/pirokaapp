'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AgeCheck } from '@/components/age/age-check';
import { HumanCheck } from '@/components/home/human-check';
import {
  fetchSession,
  isDemoClient,
  recordConsent,
  signInAnonymously,
  signInWithMagicLink,
  signInWithOAuth,
  signOut,
} from '@/lib/auth/client';
import { biometricLabel, passkeysSupported, signInWithPasskey } from '@/lib/auth/passkey-client';
import { APP_PATH, type AuthProvider, type Session } from '@/lib/auth/types';
import { Wordmark } from '@/components/logo';
import { ChevronLeftIcon } from '@/components/map/icons';
import { PI_GLOSSY_SRC } from '@/components/map/pi-glossy';

type Msg = { id: number; isBot?: boolean; isUser?: boolean; text: string; time?: string };
type Step = 'ask' | 'action' | 'wait' | 'consent' | 'face' | 'done' | 'emailWait';
type Pick = Exclude<AuthProvider, 'anonymous'> | 'anon';

const WELCOME: Msg = {
  id: 0,
  isBot: true,
  text: 'Welcome to πroka. How would you like to get in? Everything stays private by default.',
};
const PICK_LABEL: Record<Pick, string> = {
  google: 'With Google',
  facebook: 'With Facebook',
  email: 'With my email',
  anon: 'Stay anonymous',
};
const CONSENT_INTRO: Record<AuthProvider, string> = {
  google: 'Signed in with Google. Two quick confirmations before you enter. πroka is adults only.',
  facebook: 'Signed in with Facebook. Two quick confirmations before you enter. πroka is adults only.',
  email: 'Link confirmed. Two quick confirmations before you enter. πroka is adults only.',
  anonymous: 'You stay anonymous, no name, no email. Two quick confirmations first. πroka is adults only.',
};
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function SignupChat({
  gated,
  signup = false,
  authError = null,
}: {
  gated: boolean;
  signup?: boolean;
  authError?: string | null;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [step, setStep] = useState<Step>('ask');
  const [provider, setProvider] = useState<Pick | null>(null);
  const [mode, setMode] = useState<'auth' | 'email' | 'done'>('auth');
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [view, setView] = useState<'chat' | 'classic'>('chat');
  const [ageOk, setAgeOk] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [humanOk, setHumanOk] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [cEmail, setCEmail] = useState('');
  const [cSent, setCSent] = useState(false);
  const [canPasskey, setCanPasskey] = useState(false);
  const [bioLabel, setBioLabel] = useState('Face ID');
  const [cErr, setCErr] = useState('');
  const [cBusy, setCBusy] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const bot = useCallback(
    (reply: string, after?: () => void, ms = 1100) => {
      setTyping(true);
      setStep('wait');
      later(() => {
        setTyping(false);
        setMessages((m) => [...m, { id: Date.now(), isBot: true, text: reply }]);
        after?.();
      }, ms);
    },
    [later],
  );
  const say = useCallback(
    (userText: string, reply: string, after?: () => void, ms?: number) => {
      setMessages((m) => [...m, { id: Date.now(), isUser: true, text: userText, time: now() }]);
      bot(reply, after, ms);
    },
    [bot],
  );
  const fail = useCallback(
    (e: unknown) =>
      bot(e instanceof Error ? e.message : 'Something went wrong. Try again.', () => setStep('ask'), 500),
    [bot],
  );

  /** Continue from wherever a signed-in visitor is in the gate: consent, face check, or done. */
  const resume = useCallback(
    (s: Session) => {
      setSession(s);
      if (s.ageVerified) {
        bot(
          gated ? "You're verified 18+. Enter πroka to continue." : "Welcome back — you're verified 18+.",
          () => {
            setStep('done');
            setMode('done');
          },
          400,
        );
      } else if (!s.consentAt) {
        bot(CONSENT_INTRO[s.provider], () => setStep('consent'), 400);
      } else if (s.provider === 'anonymous') {
        // Anonymous visitors never meet the provider age check. Their recorded consent is the
        // self confirmed 18+ fact, so a consented anonymous session is through the gate.
        bot(
          gated
            ? 'You confirmed you are 18+. Enter πroka to continue.'
            : 'Welcome back. You are in as an anonymous guest.',
          () => {
            setStep('done');
            setMode('done');
          },
          600,
        );
      } else {
        bot(
          'Last step: a quick on-device face check to estimate your age. The image is never stored.',
          () => setStep('face'),
          400,
        );
      }
    },
    [bot, gated],
  );

  /**
   * Create-account intent (the register banners' /?signup=1): an anonymous visitor who
   * tapped "Create a free account" is NOT resumed as a returning guest. The resume path
   * lands them on "You are in as an anonymous guest" with Enter as the only action, and
   * the card's one account button is Log in, so the tap read as being sent to the login
   * page (owner report, Dec 20, 2026). Instead the picks are presented as what they are
   * for a first account, account creation: Google, Facebook or email. Picking one runs
   * the same act() flows as a first visit, and the new registered session then resumes
   * through its own consent and age check like any new account.
   */
  const startSignup = useCallback(
    (s: Session) => {
      setSession(s);
      bot(
        'Create your free account to keep your chats, photos and connections for next time, on any device. Pick how you want to create it.',
        () => setStep('ask'),
        400,
      );
    },
    [bot],
  );

  /** Resume on mount (OAuth / magic-link return, or a gate redirect). */
  useEffect(() => {
    let cancelled = false;
    fetchSession().then((s) => {
      if (cancelled) return;
      if (s) {
        if (signup && s.provider === 'anonymous') startSignup(s);
        else resume(s);
      } else if (authError) {
        // A failed OAuth / magic-link return: say what went wrong instead of silently showing the welcome.
        bot(
          `That sign-in didn't complete (${authError}). Pick an option below to try again.`,
          () => setStep('ask'),
          400,
        );
        // Drop the error from the address bar so a refresh doesn't repeat it.
        router.replace('/');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [resume, startSignup, signup, authError, bot, router]);

  useEffect(() => {
    const s = scrollRef.current;
    if (s) s.scrollTop = s.scrollHeight;
  }, [messages, typing, step]);

  // When the human check passes, the Continue button below it is what matters next:
  // bring the bottom of the consent card into view so it can be tapped right away.
  // (Bringing the check itself into view when it appears is HumanCheck's own job.)
  useEffect(() => {
    if (!humanOk) return;
    const s = scrollRef.current;
    if (s) s.scrollTop = s.scrollHeight;
  }, [humanOk]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      if (enterTimer.current) clearTimeout(enterTimer.current);
    },
    [],
  );

  // A pick needs no bot reply: the tap itself is the message, and the action button that
  // appears under it says what happens next. Straight to the action, no staged typing wait.
  const pick = (p: Pick) => {
    setMessages((m) => [...m, { id: Date.now(), isUser: true, text: PICK_LABEL[p], time: now() }]);
    setProvider(p);
    setStep('action');
  };

  const toConsent = (prov: AuthProvider) => bot(CONSENT_INTRO[prov], () => setStep('consent'), 400);

  const act = async () => {
    const p = provider;
    if (!p) return;
    try {
      if (p === 'google' || p === 'facebook') {
        setStep('wait');
        await signInWithOAuth(p, '/');
        if (isDemoClient()) {
          setSession(await fetchSession());
          toConsent(p);
        }
        // Supabase mode navigates away to the provider; we resume on return via fetchSession().
      } else if (p === 'email') {
        bot(
          "What's your email?",
          () => {
            setStep('done');
            setMode('email');
            later(() => inputRef.current?.focus(), 50);
          },
          400,
        );
      } else {
        setStep('wait');
        await signInAnonymously();
        const s = await fetchSession();
        if (!s || s.ageVerified || (s.provider === 'anonymous' && s.consentAt)) {
          // Already through the gate: a returning anonymous visitor whose 18+ consent is
          // on record (or a verified session) goes straight into the app.
          router.push(APP_PATH);
        } else {
          // First time here: the 18+ consent card comes first, with the human check on
          // the anonymous path. consent() records consent, then done and Enter lead in.
          resume(s);
        }
      }
    } catch (e) {
      fail(e);
    }
  };

  const send = async () => {
    const t = input.trim();
    if (!t) return;
    setInput('');
    if (mode === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t))
        return say(t, "That doesn't look like an email. Try again?", () => setStep('done'));
      try {
        setStep('wait');
        setMessages((m) => [...m, { id: Date.now(), isUser: true, text: t, time: now() }]);
        await signInWithMagicLink(t, '/');
        if (isDemoClient()) {
          setSession(await fetchSession());
          setMode('auth');
          bot(
            'Link confirmed (demo). Two quick confirmations. πroka is adults only.',
            () => setStep('consent'),
            400,
          );
        } else {
          setMode('auth');
          bot(
            "Link sent — it expires in 15 minutes. Open it on this device and we'll pick up right here.",
            () => setStep('emailWait'),
            900,
          );
        }
      } catch (e) {
        setMode('auth');
        fail(e);
      }
    } else if (step === 'done')
      say(
        t,
        'You are in. Anything on your profile can be set or changed any time under Me, Edit profile.',
        () => setStep('done'),
      );
    else say(t, "Happy to chat once you're in. How would you like to continue?", () => setStep('ask'));
  };

  // The visible human check gates only the anonymous path through the consent card. Google and
  // email visitors share this Continue button and keep going on the two checkboxes alone.
  const isAnonGate = session?.provider === 'anonymous';

  useEffect(() => {
    if (!ageOk || !termsOk) setHumanOk(false);
  }, [ageOk, termsOk]);

  const consent = async () => {
    if (!ageOk || !termsOk) return;
    if (isAnonGate && !humanOk) return;
    try {
      setStep('wait');
      const s = await recordConsent();
      setSession(s);
      if (s.provider === 'anonymous') {
        // ID verification belongs to registration only. An anonymous visitor who confirmed 18+
        // and passed the human check goes straight in, with photos locked as always.
        say(
          "I'm 18+ and I accept the terms",
          'You are in. Photos stay locked for anonymous visits. Register and verify your ID to unlock them.',
          () => {
            setStep('done');
            setMode('done');
          },
          500,
        );
      } else {
        say(
          "I'm 18+ and I accept the terms",
          'Last step: a quick on-device face check to estimate your age. The image is never stored.',
          () => setStep('face'),
          500,
        );
      }
    } catch (e) {
      // Back to the consent card, not the start: the checkboxes and the human check stay
      // done, so Continue is an immediate one-tap retry and nothing is silently lost.
      bot(
        e instanceof Error ? e.message : 'Something went wrong. Tap Continue to try again.',
        () => setStep('consent'),
        500,
      );
    }
  };

  const handleAgeVerified = useCallback(
    (s: Session) => {
      setSession(s);
      later(
        () =>
          bot(
            "Age check passed — you're verified 18+. Welcome to πroka.",
            () => {
              setStep('done');
              setMode('done');
            },
            700,
          ),
        600,
      );
    },
    [bot, later],
  );

  const restart = async () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    await signOut().catch(() => {});
    setSession(null);
    setMessages([WELCOME]);
    setStep('ask');
    setProvider(null);
    setMode('auth');
    setTyping(false);
    setInput('');
    setAgeOk(false);
    setTermsOk(false);
    setHumanOk(false);
  };

  useEffect(() => {
    setCanPasskey(passkeysSupported());
    setBioLabel(biometricLabel());
  }, []);

  const afterSignIn = async () => {
    const s = await fetchSession();
    if (s?.ageVerified || (s?.provider === 'anonymous' && s?.consentAt)) return router.push(APP_PATH);
    // Not through the gate yet: hand over to the chat, which continues at consent or the age check.
    setCBusy('');
    setView('chat');
    if (s) resume(s);
  };

  const emailLink = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cEmail.trim())) return setCErr('Enter a valid email address.');
    setCBusy('Sending link…');
    setCErr('');
    try {
      await signInWithMagicLink(cEmail.trim(), '/');
      if (isDemoClient()) return afterSignIn();
      setCBusy('');
      setCSent(true);
    } catch (e) {
      setCBusy('');
      setCErr(e instanceof Error ? e.message : 'Could not send the link.');
    }
  };

  const passkeyLogin = async () => {
    setCBusy(`Opening ${bioLabel}…`);
    setCErr('');
    try {
      await signInWithPasskey();
      await afterSignIn();
    } catch (e) {
      setCBusy('');
      const msg = e instanceof Error ? e.message : '';
      if (msg !== 'Cancelled.') setCErr(msg || `Could not sign in with ${bioLabel}.`);
    }
  };
  const classicOAuth = async (p: 'google' | 'facebook') => {
    setCBusy(p === 'facebook' ? 'Connecting to Facebook…' : 'Connecting to Google…');
    setCErr('');
    try {
      await signInWithOAuth(p, '/');
      if (isDemoClient()) {
        setView('chat');
        setCBusy('');
        setSession(await fetchSession());
        toConsent(p);
      }
    } catch (e) {
      setCBusy('');
      setCErr(e instanceof Error ? e.message : 'Could not sign in.');
    }
  };

  const idle = !typing;
  const showFace = view === 'chat' && step === 'face';
  const showEnter =
    view === 'chat' &&
    step === 'done' &&
    mode !== 'email' &&
    !typing &&
    Boolean(session?.ageVerified || (session?.provider === 'anonymous' && session?.consentAt));
  // Enter leads straight into the app for everyone (entry simplification, Dec 19, 2026).
  // The entry keeps only the pick and the gate requirements that legally belong at the
  // gate; profile questions no longer sit in the entry path at all, they live in Me and
  // Edit Profile, where the completion prompt points. A consented anonymous guest is
  // through the gate on consent alone (provider age verification is registration-only),
  // and nothing server-side ever forced onboarding before the map, so /app/map is the
  // honest target for verified sessions too. /onboarding stays reachable for verified
  // sessions from inside the app; middleware's verified gating of it is unchanged.
  //
  // Enter is a button running the navigation itself, never a bare <Link> (dead Enter,
  // owner report Dec 20, 2026). Every other way into the app from this screen already
  // navigates with router.push (the returning anonymous pick in act(), the passkey and
  // classic sign-ins in afterSignIn()); the done-state Enter was the one transition
  // left to a Link, whose click rides the router's prefetch and flight cache. That
  // path can silently never commit: the tap is delivered, the flight fetch fires or
  // is suppressed, the URL never changes and the router then ignores further clicks
  // on the link, while a plain browser navigation to the same URL is served at once
  // (reproduced locally in the phone-shaped entry flow; the server gate was verified
  // open for the owner's own session, consent_at on record, so nothing server-side
  // was bouncing him). So: push with the router, and if the navigation has not
  // committed shortly after, fall back to a plain navigation to the same URL. The
  // fallback is a no-op whenever the router did its job, because the pathname has
  // already changed by the time it checks.
  const enterApp = useCallback(() => {
    router.push(APP_PATH);
    if (enterTimer.current) clearTimeout(enterTimer.current);
    enterTimer.current = setTimeout(() => {
      if (window.location.pathname !== APP_PATH) window.location.assign(APP_PATH);
    }, 1200);
  }, [router]);

  return (
    <div className="flex w-full max-w-[440px] flex-1 animate-[piIn_.9s_.15s_cubic-bezier(.2,.7,.2,1)_both] flex-col gap-3 lg:flex-none">
      <section
        className="glass relative flex flex-1 flex-col overflow-hidden rounded-hero lg:flex-none"
        style={{
          background:
            'linear-gradient(155deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.025) 45%, rgba(255,255,255,0.04) 100%)',
          backdropFilter: 'blur(28px) saturate(170%)',
          WebkitBackdropFilter: 'blur(28px) saturate(170%)',
          boxShadow:
            '0 40px 90px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.20), inset 0 -1px 0 rgba(255,255,255,0.04), 0 0 60px rgba(1,251,157,0.06)',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-hero"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 18%), radial-gradient(120% 60% at 0% 0%, rgba(1,251,157,0.07), rgba(1,251,157,0) 60%)',
          }}
        />

        {/* Card header */}
        <div className="flex items-center justify-between border-b border-line-1 px-5 py-[18px]">
          <div className="flex items-center gap-3">
            <div className="flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[rgba(1,251,157,0.45)] bg-ink-900 shadow-[0_0_14px_rgba(1,251,157,0.25)]">
              <img
                src={PI_GLOSSY_SRC}
                alt=""
                draggable={false}
                className="h-[30px] w-[30px] object-contain"
              />
            </div>
            <div className="flex flex-col gap-[3px]">
              <Wordmark size={18} />
              <span className="flex items-center gap-1.5 text-[12px] text-green">
                <span className="h-[7px] w-[7px] animate-[piPulseSm_2s_infinite] rounded-full bg-green" />
                Online
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {view === 'chat' && messages.length > 1 && (
              <button
                type="button"
                onClick={restart}
                title="Start over"
                aria-label="Start over"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-line-2 bg-white/5 text-fg-3 transition-colors hover:border-[rgba(1,251,157,0.45)] hover:text-fg"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
            )}
            {view === 'chat' ? (
              <button
                type="button"
                onClick={() => {
                  setView('classic');
                  setCErr('');
                  setCBusy('');
                }}
                className="h-10 rounded-chip border border-line-2 bg-white/5 px-[13px] text-[12px] font-medium text-fg transition-colors hover:border-[rgba(1,251,157,0.5)]"
              >
                Log in
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('chat')}
                className="flex h-10 items-center gap-1.5 rounded-chip border border-line-2 bg-white/5 px-[13px] text-[12px] font-medium text-fg transition-colors hover:border-[rgba(1,251,157,0.5)]"
              >
                <ChevronLeftIcon size={12} />
                Back to chat
              </button>
            )}
          </div>
        </div>

        {view === 'chat' ? (
          <>
            <div
              ref={scrollRef}
              className="flex min-h-[240px] flex-1 flex-col gap-3.5 overflow-y-auto p-5 max-h-[38dvh] lg:max-h-[min(380px,42dvh)] lg:min-h-[300px] lg:flex-none"
            >
              {messages.map((m) =>
                m.isBot ? (
                  <div key={m.id} className="flex animate-[piIn_.45s_ease-out_both] items-end gap-2.5">
                    <BotAvatar />
                    <div className="max-w-[85%] rounded-[18px_18px_18px_6px] border border-[rgba(255,255,255,0.09)] bg-white/[0.07] px-[15px] py-3 text-[14px] leading-[1.5] text-fg [text-wrap:pretty]">
                      {m.text}
                    </div>
                  </div>
                ) : (
                  <div
                    key={m.id}
                    className="flex animate-[piIn_.35s_ease-out_both] flex-col items-end gap-[5px]"
                  >
                    <div className="max-w-[80%] rounded-[18px_18px_6px_18px] bg-green px-[15px] py-2.5 text-[14px] font-semibold leading-[1.4] text-ink-950">
                      {m.text}
                    </div>
                    <span className="text-[11px] text-fg-4">{m.time}</span>
                  </div>
                ),
              )}

              {idle && step === 'ask' && (
                /* Entry composition (reference 01, Dec 19, 2026): the four ways in read as
                   the reference card's stacked actions, not a chip row. Google is the white
                   pill, Facebook and email are dark glass pills with the green hairline,
                   and Stay anonymous drops to a quiet text link under them. The picks
                   themselves are unchanged: each tap is still the same pick() and the same
                   chat message as before. */
                <div className="flex animate-[piIn_.5s_.05s_ease-out_both] flex-col gap-2 pl-[38px]">
                  <button
                    type="button"
                    onClick={() => pick('google')}
                    className="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-btn bg-white text-[14px] font-semibold text-ink-950 transition-colors hover:bg-fg"
                  >
                    <span className="text-[16px] font-bold">G</span>Continue with Google
                  </button>
                  <button
                    type="button"
                    onClick={() => pick('facebook')}
                    className="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-btn border border-[rgba(1,251,157,0.35)] bg-white/[0.05] text-[14px] font-semibold text-fg transition-colors hover:border-[rgba(1,251,157,0.55)]"
                  >
                    <span className="text-[16px] font-bold">f</span>Continue with Facebook
                  </button>
                  <button
                    type="button"
                    onClick={() => pick('email')}
                    className="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-btn border border-[rgba(1,251,157,0.35)] bg-white/[0.05] text-[14px] font-semibold text-fg transition-colors hover:border-[rgba(1,251,157,0.55)]"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path d="m3 7 9 6 9-6" />
                    </svg>
                    Continue with email
                  </button>
                  {/* In create-account mode the visitor already IS anonymous; offering
                      "Stay anonymous" there would loop them back to the guest state
                      the register banner promised to leave. */}
                  {!signup && (
                    <button
                      type="button"
                      onClick={() => pick('anon')}
                      className="tap-link self-center text-[13px] font-medium text-fg-3 transition-colors hover:text-fg"
                    >
                      Stay anonymous →
                    </button>
                  )}
                </div>
              )}

              {idle && step === 'action' && provider && (
                <div className="flex animate-[piIn_.5s_ease-out_both] flex-col gap-2 pl-[38px]">
                  {provider === 'google' && (
                    <ActionButton onClick={act} variant="white">
                      <span className="text-[16px] font-bold">G</span>Continue with Google
                    </ActionButton>
                  )}
                  {provider === 'facebook' && (
                    <ActionButton onClick={act} variant="subtle">
                      <span className="text-[16px] font-bold">f</span>Continue with Facebook
                    </ActionButton>
                  )}
                  {provider === 'email' && (
                    <ActionButton onClick={act} variant="subtle">
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="m3 7 9 6 9-6" />
                      </svg>
                      Use Email Instead
                    </ActionButton>
                  )}
                  {provider === 'anon' && (
                    <ActionButton onClick={act} variant="subtle">
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9.9 4.2A10 10 0 0 1 12 4c5.5 0 9 6 9 8a13 13 0 0 1-2.2 3.2M6.6 6.6C4.3 8.1 3 10.6 3 12c0 2 3.5 8 9 8a9.7 9.7 0 0 0 5.4-1.6" />
                        <path d="m3 3 18 18" />
                        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
                      </svg>
                      Continue Anonymously
                    </ActionButton>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep('ask');
                      setProvider(null);
                    }}
                    className="self-center p-1.5 text-[12px] font-medium text-fg-3 hover:text-fg"
                  >
                    Choose another way
                  </button>
                </div>
              )}

              {typing && (
                <div className="flex items-end gap-2.5">
                  <BotAvatar />
                  <div className="flex gap-[5px] rounded-[18px_18px_18px_6px] border border-[rgba(255,255,255,0.09)] bg-white/[0.07] px-4 py-[15px]">
                    {[0, 0.15, 0.3].map((d) => (
                      <span
                        key={d}
                        className="h-1.5 w-1.5 rounded-full bg-fg"
                        style={{ animation: `piDot 1.2s ${d}s infinite` }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {view === 'chat' && step === 'consent' && !typing && (
                <div className="ml-[38px] flex animate-[piIn_.45s_ease-out_both] flex-col gap-3.5 rounded-[18px] border border-line-2 bg-white/5 p-4">
                  <ConsentRow checked={ageOk} onToggle={() => setAgeOk((v) => !v)}>
                    <span className="font-semibold">I&apos;m 18 or older.</span> πroka is for adults only.
                  </ConsentRow>
                  <ConsentRow checked={termsOk} onToggle={() => setTermsOk((v) => !v)}>
                    I accept the <PolicyLink href="/help/terms">Terms of Service</PolicyLink>,{' '}
                    <PolicyLink href="/help/privacy">Privacy Policy</PolicyLink> and{' '}
                    <PolicyLink href="/help/guidelines">Community Guidelines</PolicyLink>.
                  </ConsentRow>
                  {isAnonGate && ageOk && termsOk && (
                    <HumanCheck onPassed={() => setHumanOk(true)} />
                  )}
                  <button
                    type="button"
                    onClick={consent}
                    disabled={!(ageOk && termsOk && (!isAnonGate || humanOk))}
                    className="btn-primary-glow h-11 rounded-input text-[14px] font-semibold text-ink-950 disabled:cursor-not-allowed disabled:text-fg-4"
                  >
                    Continue
                  </button>
                </div>
              )}

              {showFace && (
                <div className="ml-[38px] flex animate-[piIn_.45s_ease-out_both] flex-col items-center gap-2.5 rounded-[18px] border border-line-2 bg-white/5 px-4 py-5 text-center">
                  <span className="text-[15px] font-semibold">Verify you are 18+</span>
                  <span className="max-w-[270px] text-[12px] leading-[1.5] text-fg-3">
                    A quick selfie confirms your age. If it&apos;s unclear, we&apos;ll ask for a photo ID. We keep only the result.
                  </span>
                  <AgeCheck onVerified={handleAgeVerified} />
                </div>
              )}
            </div>

            {showEnter && (
              <div className="shrink-0 animate-[piIn_.45s_ease-out_both] pb-4 pl-[58px] pr-5">
                <button
                  type="button"
                  onClick={enterApp}
                  className="btn-primary-glow flex h-[46px] w-full items-center justify-center gap-2 rounded-btn text-[14px] font-semibold text-ink-950"
                >
                  Enter πroka →
                </button>
              </div>
            )}

            <div className="flex shrink-0 gap-2 border-t border-line-1 px-4 pb-[calc(1rem+var(--safe-bottom))] pt-3.5 lg:pb-4">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder={mode === 'email' ? 'you@email.com' : 'Type a message…'}
                type={mode === 'email' ? 'email' : 'text'}
                inputMode={mode === 'email' ? 'email' : 'text'}
                autoComplete={mode === 'email' ? 'email' : 'off'}
                aria-label={mode === 'email' ? 'Your email' : 'Message'}
                className="h-[46px] min-w-0 flex-1 rounded-btn border border-[rgba(255,255,255,0.08)] bg-black/[0.28] px-4 text-[14px] text-fg outline-none transition-colors placeholder:text-fg-4 focus:border-[rgba(1,251,157,0.5)]"
              />
              <button
                type="button"
                onClick={send}
                className="btn-secondary h-[46px] px-5 text-[14px] font-semibold"
              >
                Send
              </button>
            </div>
          </>
        ) : (
          <div className="relative flex min-h-0 flex-1 animate-[piIn_.45s_ease-out_both] flex-col gap-3.5 overflow-y-auto px-5 pb-[22px] pt-6 lg:flex-none lg:overflow-visible">
            <div className="flex flex-col gap-1">
              <span className="text-[20px] font-semibold tracking-[-0.02em]">Log in</span>
              <span className="text-[13px] text-fg-3">Welcome back. No password needed.</span>
            </div>
            {canPasskey && (
              <button
                type="button"
                onClick={passkeyLogin}
                disabled={Boolean(cBusy)}
                className="btn-secondary flex h-[50px] items-center justify-center gap-2 rounded-btn text-[15px] font-semibold disabled:opacity-70"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1M15 9v1M12 9v4h-1M9.5 16a3.5 3.5 0 0 0 5 0" />
                </svg>
                {cBusy.startsWith('Opening') ? cBusy : `Sign in with ${bioLabel}`}
              </button>
            )}
            {cSent ? (
              <div className="flex flex-col gap-1 rounded-card border border-line-2 bg-white/[0.04] p-3.5">
                <span className="text-[14px] font-semibold">Check your inbox</span>
                <span className="text-[12px] text-fg-3">
                  We sent a sign-in link to <span className="text-fg">{cEmail.trim()}</span>. Open it on this
                  device. It expires in 15 minutes.
                </span>
                <button type="button" onClick={() => setCSent(false)} className="mt-1 self-start text-[12px] text-green">
                  Use a different email
                </button>
              </div>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] text-fg-3">Email</span>
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => {
                      setCEmail(e.target.value);
                      setCErr('');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && emailLink()}
                    autoComplete="email webauthn"
                    placeholder="you@email.com"
                    className="input"
                  />
                </label>
                <button
                  type="button"
                  onClick={emailLink}
                  disabled={Boolean(cBusy)}
                  className="btn-primary-glow flex h-[52px] items-center justify-center rounded-btn text-[15px] font-semibold text-ink-950 disabled:opacity-70"
                >
                  {cBusy === 'Sending link…' ? cBusy : 'Email me a sign-in link'}
                </button>
              </>
            )}
            {cErr && (
              <span role="alert" className="text-[12px] text-danger">
                {cErr}
              </span>
            )}
            <div className="flex items-center gap-3 text-[12px] text-fg-4">
              <span className="h-px flex-1 bg-line-2" />
              or
              <span className="h-px flex-1 bg-line-2" />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => classicOAuth('google')}
                className="btn-primary h-11 gap-2"
              >
                <span className="text-[15px] font-bold">G</span>Google
              </button>
              <button
                type="button"
                onClick={() => classicOAuth('facebook')}
                className="btn-secondary h-11 gap-2"
              >
                <span className="text-[15px] font-bold">f</span>Facebook
              </button>
            </div>
            <div className="text-center text-[12px] text-fg-3">
              New to πroka?{' '}
              <button
                type="button"
                onClick={() => setView('chat')}
                className="font-medium text-fg hover:text-green"
              >
                Create account
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function BotAvatar() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(1,251,157,0.35)] bg-ink-900">
      <img src={PI_GLOSSY_SRC} alt="" draggable={false} className="h-6 w-6 object-contain" />
    </div>
  );
}

function ActionButton({
  onClick,
  variant,
  children,
}: {
  onClick: () => void;
  variant: 'white' | 'black' | 'subtle';
  children: React.ReactNode;
}) {
  const cls = {
    white: 'bg-white text-ink-950',
    black: 'border border-[rgba(255,255,255,0.16)] bg-black text-white',
    subtle: 'border border-[rgba(255,255,255,0.14)] bg-white/[0.06] text-fg',
  }[variant];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-[46px] items-center justify-center gap-2.5 rounded-btn text-[14px] font-semibold transition-colors ${cls}`}
    >
      {children}
    </button>
  );
}

function ConsentRow({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  // The row is a div, never a <button>: the policy links inside the label are anchors, and an
  // anchor nested in a button is invalid HTML that made row taps navigate away mid-onboarding.
  // The square and the label text toggle; the links stopPropagation, so only they navigate.
  return (
    <div className="flex items-start gap-3 text-left text-[13px] leading-[1.45] text-fg">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label="Confirm"
        onClick={onToggle}
        className="shrink-0"
      >
        {checked ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-green">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#070707"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
          </span>
        ) : (
          <span className="block h-5 w-5 rounded-[6px] border-[1.5px] border-white/30" />
        )}
      </button>
      <span onClick={onToggle} className="cursor-pointer">
        {children}
      </span>
    </div>
  );
}

function PolicyLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      onClick={(e) => e.stopPropagation()}
      className="text-green underline-offset-2 hover:underline"
    >
      {children}
    </Link>
  );
}
