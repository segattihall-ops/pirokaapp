'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LANDING_CITIES,
  UNIVERSAL,
  US_STATE_CODES,
  landingCityBySlug,
  type LandingCity,
} from '@/lib/landing/cities';
import { track } from '@/lib/analytics/client';
import './landing.css';

const SUPABASE_URL = 'https://vgnqwdpsoosgatvrqvuo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_A5CNT7l2hxpwbAwsYO1WlA_U-Wa2xqY';
const WAITLIST_ENDPOINT = `${SUPABASE_URL}/rest/v1/waitlist`;
const CITY_PROGRESS_ENDPOINT = `${SUPABASE_URL}/rest/v1/rpc/waitlist_city_progress`;
const OPEN_GOAL = 300;

function supabaseHeaders() {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
}

function generateReferralCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  const values = new Uint8Array(10);
  window.crypto.getRandomValues(values);
  for (let i = 0; i < 10; i++) code += alphabet[values[i] % alphabet.length];
  return code;
}

function Headline({ text }: { text: string }) {
  const comma = text.indexOf(',');
  if (comma === -1) return <>{text}</>;
  return (
    <>
      <span className="plx-city">{text.slice(0, comma + 1)}</span>
      {text.slice(comma + 1)}
    </>
  );
}

export function LandingClient({
  initialCitySlug,
  detectedLabel,
}: {
  initialCitySlug: string | null;
  detectedLabel: string | null;
}) {
  const [citySlug, setCitySlug] = useState<string | null>(initialCitySlug);
  const [customName, setCustomName] = useState('');
  const [customState, setCustomState] = useState('TX');
  const [progress, setProgress] = useState<number | null>(null);
  const [showSticky, setShowSticky] = useState(false);
  const [joinInView, setJoinInView] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const city: LandingCity | null = useMemo(() => landingCityBySlug(citySlug), [citySlug]);
  const isCustom = citySlug === 'custom';
  const customStored =
    customName.trim() && customState ? `${customName.trim()}, ${customState}` : '';
  const formCityStored = isCustom ? customStored : city?.stored ?? '';
  const formCityName = isCustom ? customName.trim() : city?.name ?? '';

  const headline = city ? city.headline : UNIVERSAL.headline;
  const heroArt = city ? city.art : UNIVERSAL.art;

  useEffect(() => {
    track('page_view', { surface: 'landing_next', city: citySlug ?? 'universal' });
  }, [citySlug]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const hero = root.querySelector('.plx-hero');
    if (hero) {
      const hio = new IntersectionObserver(
        (entries) => {
          for (const e of entries) setShowSticky(!e.isIntersecting);
        },
        { threshold: 0.12 },
      );
      hio.observe(hero);
      return () => hio.disconnect();
    }
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const join = root.querySelector('#join');
    if (join) {
      const jio = new IntersectionObserver(
        (entries) => {
          for (const e of entries) setJoinInView(e.isIntersecting);
        },
        { threshold: 0.03 },
      );
      jio.observe(join);
      return () => jio.disconnect();
    }
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const els = root.querySelectorAll('.plx-reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('plx-in');
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  /* Millionaire motion: hero parallax layers driven by one rAF-throttled
     scroll listener writing a single CSS variable, plus a pointer tilt on
     the device figures (fine pointers only). Transform and opacity only.
     Fully disabled under prefers-reduced-motion. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const applyScroll = () => {
      raf = 0;
      const max = window.innerHeight * 1.05;
      const y = Math.min(Math.max(window.scrollY, 0), max);
      root.style.setProperty('--plx-sy', `${y.toFixed(1)}px`);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(applyScroll);
    };
    applyScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const cleanups: Array<() => void> = [];
    if (window.matchMedia('(pointer: fine)').matches) {
      root.querySelectorAll<HTMLElement>('.plx-figure-device').forEach((fig) => {
        let resetTimer = 0;
        const enter = () => {
          window.clearTimeout(resetTimer);
          fig.classList.add('plx-tilting');
        };
        const move = (ev: PointerEvent) => {
          const r = fig.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const px = (ev.clientX - r.left) / r.width - 0.5;
          const py = (ev.clientY - r.top) / r.height - 0.5;
          fig.style.setProperty('--plx-ry', `${(px * 6).toFixed(2)}deg`);
          fig.style.setProperty('--plx-rx', `${(-py * 6).toFixed(2)}deg`);
        };
        const leave = () => {
          fig.style.setProperty('--plx-rx', '0deg');
          fig.style.setProperty('--plx-ry', '0deg');
          resetTimer = window.setTimeout(() => fig.classList.remove('plx-tilting'), 280);
        };
        fig.addEventListener('pointerenter', enter);
        fig.addEventListener('pointermove', move);
        fig.addEventListener('pointerleave', leave);
        cleanups.push(() => {
          window.clearTimeout(resetTimer);
          fig.removeEventListener('pointerenter', enter);
          fig.removeEventListener('pointermove', move);
          fig.removeEventListener('pointerleave', leave);
        });
      });
    }
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      cleanups.forEach((fn) => fn());
    };
  }, []);

  useEffect(() => {
    setProgress(null);
    if (!city && !isCustom) return;
    const key = isCustom ? customStored : city!.progressKey;
    if (!key) return;
    let live = true;
    fetch(CITY_PROGRESS_ENDPOINT, {
      method: 'POST',
      headers: supabaseHeaders(),
      body: JSON.stringify({ p_city: key }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('progress'))))
      .then((data) => {
        let count: number | null = null;
        if (typeof data === 'number') count = data;
        else if (Array.isArray(data) && typeof data[0] === 'number') count = data[0];
        else if (data && typeof data.waitlist_city_progress === 'number')
          count = data.waitlist_city_progress;
        if (live) setProgress(count);
      })
      .catch(() => {
        if (live) setProgress(null);
      });
    return () => {
      live = false;
    };
  }, [city, isCustom, customStored]);

  const scrollToCities = () => {
    document.getElementById('cities')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="plx" ref={rootRef}>
      <header className="plx-nav">
        {/* Official glossy π artwork, cropped from the owner logo master. */}
        <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/logo-pi-glossy.png" alt="πroka" />
        <a className="plx-nav-cta" href="#join">
          Join the founding community
        </a>
      </header>

      <section className="plx-hero">
        <div className="plx-hero-art" aria-hidden="true">
          <img src={heroArt} alt="" fetchPriority="high" />
        </div>
        <div className="plx-hero-shade" aria-hidden="true" />
        <div className="plx-hero-radar" aria-hidden="true">
          <span />
          <span />
          <span />
          <i />
        </div>
        <div className="plx-hero-inner">
          <p className="plx-eyebrow">πroka, the founding launch</p>
          <h1 className="plx-display">
            <Headline text={headline} />
          </h1>
          <p className="plx-sub">Discover gay cruising. Reimagined.</p>
          <p className="plx-hero-desc">
            Meet PIROKA. The upcoming 18+ gay cruising map designed around real-world connections,
            privacy and intent.
          </p>
          <p className="plx-offer">Founding members get 2 months free at launch.</p>
          <div className="plx-cta-row">
            <a className="plx-btn" href="#join">
              Join the founding community
            </a>
            <a className="plx-btn plx-btn-ghost" href="#story">
              See how it works
            </a>
          </div>
          <p className="plx-fine" style={{ marginTop: 14 }}>
            No credit card required. Adults 18+ only.
          </p>
          <div className="plx-citychip">
            <span className="plx-dot" aria-hidden="true" />
            {city ? (
              <span>
                Your city is set to <strong>{city.name}</strong>.
                {detectedLabel ? ` ${detectedLabel}` : ''} You can change it any time.
              </span>
            ) : (
              <span>Your city is not set yet. Pick it below and the page adapts to you.</span>
            )}
            <button type="button" onClick={scrollToCities}>
              Change city
            </button>
          </div>
        </div>
      </section>

      <section className="plx-cities plx-wrap" id="cities" aria-label="Choose your city">
        <p className="plx-eyebrow plx-reveal"><span className="plx-idx" aria-hidden="true">01</span>The founding map</p>
        <h2 className="plx-display plx-reveal" style={{ fontSize: 'clamp(30px, 4.6vw, 52px)', margin: '12px 0 8px' }}>
          Eight cities. One map.
        </h2>
        <p className="plx-body plx-reveal" style={{ maxWidth: '62ch' }}>
          Dallas is building its founding community right now. Every city on the founding map opens
          when it reaches 300 verified profiles. Pick your city and join its list today.
        </p>
        <div className="plx-citygrid">
          {LANDING_CITIES.map((c) => (
            <button
              key={c.slug}
              type="button"
              className="plx-citycard plx-reveal"
              aria-pressed={citySlug === c.slug}
              onClick={() => setCitySlug(c.slug)}
            >
              <img src={c.art} alt={`${c.name} skyline at night`} loading="lazy" />
              <span>
                {c.name}
                <small>{c.launch ? 'Founding launch, building now' : 'Founding list open'}</small>
              </span>
            </button>
          ))}
          <button
            type="button"
            className="plx-citycard plx-reveal"
            aria-pressed={isCustom}
            onClick={() => setCitySlug('custom')}
          >
            <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/city-losangeles.webp" alt="Los Angeles skyline at night" loading="lazy" />
            <span>
              Another city
              <small>Join from anywhere</small>
            </span>
          </button>
        </div>
      </section>

      <div id="story" />
      <section className="plx-story plx-wrap">
        <div className="plx-story-grid">
          <div className="plx-reveal">
            <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">02</span>The map</p>
            <h2 className="plx-display">The map is only the beginning.</h2>
            <p className="plx-body">
              πroka opens on a live map of your city. You see who is around you, who is ready now,
              and where the night is moving, all in one glance.
            </p>
            <ul className="plx-points">
              <li>Every pin sits at an approximate location, never an exact address.</li>
              <li>Places and people share one living map of your city.</li>
              <li>Your city opens when it reaches 300 verified profiles.</li>
            </ul>
          </div>
          <figure className="plx-reveal plx-figure-device">
            <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/device-map.webp" alt="Concept view of the πroka live map on a phone, glowing pins at approximate locations" loading="lazy" />
            <figcaption>Concept interface. The live app grows city by city.</figcaption>
            <p className="plx-concept-note">
              App concept previews. Screens show illustrative profiles, activity and figures, not
              live data. Final features and design may change.
            </p>
          </figure>
        </div>
      </section>

      <section className="plx-story plx-wrap">
        <div className="plx-story-grid flip">
          <div className="plx-reveal">
            <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">03</span>Ready now</p>
            <h2 className="plx-display">Know who is ready.</h2>
            <p className="plx-body">
              Ready Now shows who is actually looking right now. When you want it right now, the
              Desperate button tells the guys near you in one tap.
            </p>
            <ul className="plx-points">
              <li>Real intent, shown only while it is true.</li>
              <li>One tap says you are ready, and one tap turns it off.</li>
              <li>Discovery learns your taste and brings the right profiles to you.</li>
            </ul>
          </div>
          <figure className="plx-reveal plx-figure-device">
            <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/device-profile.webp" alt="Concept view of a πroka profile card on a phone, with a verified badge" loading="lazy" />
            <figcaption>Dallas, the founding city.</figcaption>
            <p className="plx-concept-note">
              App concept previews. Screens show illustrative profiles, activity and figures, not
              live data. Final features and design may change.
            </p>
          </figure>
        </div>
      </section>

      <section className="plx-story plx-wrap">
        <div className="plx-story-grid">
          <div className="plx-reveal">
            <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">04</span>Privacy and safety</p>
            <h2 className="plx-display">Your location. Your control.</h2>
            <p className="plx-body">
              The map never receives your exact position. Your pin is displaced by 250 to 800 meters
              before anyone sees it, and you decide when you appear at all.
            </p>
            <ul className="plx-points">
              <li>Profiles can unlock ID verification, so the person behind the photos is real.</li>
              <li>SafeMeet lets you share your meet plan before you go.</li>
              <li>You can share your HIV and STD test results with the person you are about to meet.</li>
              <li>Reporting and blocking are built in, and a real team answers reports.</li>
            </ul>
          </div>
          <figure className="plx-reveal">
            <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/lifestyle-portrait.webp" alt="A man in an elegant lounge checking his phone" loading="lazy" />
            <figcaption>Built for real world meetings, with care.</figcaption>
          </figure>
        </div>
      </section>

      <section className="plx-wrap">
        <div className="plx-dash plx-reveal">
          <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">05</span>Local founding community</p>
          <h2 className="plx-display">
            {city ? `${city.name}, your first move.` : 'Your city. Your first move.'}
          </h2>
          <p className="plx-body" style={{ maxWidth: '64ch' }}>
            {city?.launch
              ? 'Dallas is the founding launch city and its community is being built right now. Founding members get 2 months free at launch.'
              : 'Join the founding list for your city today. A city opens when it reaches 300 verified profiles, and founding members get 2 months free at launch.'}
          </p>
          {progress !== null && (city || isCustom) ? (
            <>
              <div className="plx-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={OPEN_GOAL} aria-label="Founding registrations">
                <i style={{ width: `${Math.min(100, Math.round((progress / OPEN_GOAL) * 100))}%` }} />
              </div>
              <div className="plx-dash-nums">
                <div>
                  <b>{progress}</b>
                  <span>Founding registrations in {formCityName || 'your city'}</span>
                </div>
                <div>
                  <b>{OPEN_GOAL}</b>
                  <span>Verified profiles open a city</span>
                </div>
              </div>
              <p className="plx-fine" style={{ marginTop: 16 }}>
                Counted separately: the live founding list above; 300 counts verified profiles
                inside the app.
              </p>
            </>
          ) : (
            <p className="plx-body" style={{ marginTop: 18 }}>
              Pick your city above and join its founding list. It takes less than a minute and it is
              free.
            </p>
          )}
        </div>
      </section>

      <section className="plx-price plx-wrap">
        <div className="plx-pricecard plx-reveal">
          <div>
            <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">06</span>Pricing</p>
            <h2 className="plx-display">One plan. Every feature.</h2>
            <p className="plx-body">
              πroka Paid is the single plan. There are no extra tiers and no feature tolls. Your
              first week is free, and founding members get 2 months free at launch.
            </p>
            <p className="plx-body" style={{ marginTop: 14 }}>
              The founding list is open now. Paid plans begin at launch, and nobody is charged
              today. You can cancel any time once your plan starts.
            </p>
          </div>
          <ul className="plx-plans">
            <li>
              <span>First week</span>
              <b>Free</b>
            </li>
            <li>
              <span>Per week</span>
              <b>$7.99</b>
            </li>
            <li>
              <span>Per month</span>
              <b>$12.99</b>
            </li>
            <li>
              <span>Three months</span>
              <b>$29.99</b>
            </li>
            <li>
              <span>Six months</span>
              <b>$49.99</b>
            </li>
          </ul>
        </div>
      </section>

      <section className="plx-trust plx-wrap">
        <p className="plx-eyebrow plx-reveal"><span className="plx-idx" aria-hidden="true">07</span>Trust</p>
        <h2 className="plx-display plx-reveal" style={{ fontSize: 'clamp(30px, 4.6vw, 52px)', margin: '12px 0 8px' }}>
          Clear rules, from day one.
        </h2>
        <div className="plx-trustgrid">
          <div className="plx-trustcard plx-reveal">
            <h3>Adults only</h3>
            <p>πroka is for adults 18 and older. You confirm your age when you join, and profiles can complete ID verification inside the app.</p>
          </div>
          <div className="plx-trustcard plx-reveal">
            <h3>Location privacy</h3>
            <p>The app never receives your exact coordinate. Pins are approximate by design, displaced by 250 to 800 meters.</p>
          </div>
          <div className="plx-trustcard plx-reveal">
            <h3>Report and block</h3>
            <p>You can report and block anyone at any time. A real team reviews reports and acts on them.</p>
          </div>
          <div className="plx-trustcard plx-reveal">
            <h3>Your data</h3>
            <p>We do not send sensitive data to advertising platforms. Read the full rules in our privacy policy and terms.</p>
          </div>
        </div>
      </section>

      <section className="plx-join plx-wrap" id="join">
        <JoinForm
          citySlug={citySlug}
          setCitySlug={setCitySlug}
          city={city}
          isCustom={isCustom}
          customName={customName}
          setCustomName={setCustomName}
          customState={customState}
          setCustomState={setCustomState}
          formCityStored={formCityStored}
          formCityName={formCityName}
        />
      </section>

      <footer className="plx-footer">
        <div className="plx-wrap">
          <div className="plx-brand" role="img" aria-label="πroka">
            <img src="https://vgnqwdpsoosgatvrqvuo.supabase.co/storage/v1/object/public/teaser-assets/landing-next/logo-pi-glossy.png" alt="" />
            <span aria-hidden="true">roka</span>
          </div>
          <p className="plx-brand-tag">Know who&rsquo;s ready.</p>
          <p style={{ marginTop: 26 }}>
            πroka is operated by X RankFlow Media Group LLC, Dallas, Texas. Adults 18 and older
            only. Questions and support live at support@pirokaapp.com, and legal notices at
            legal@pirokaapp.com.
          </p>
          <p>
            <a href="https://app.pirokaapp.com/legal">Terms and policies</a>
            {'  ·  '}
            <a href="https://app.pirokaapp.com/policies">Privacy and safety</a>
            {'  ·  '}
            <a href="https://app.pirokaapp.com/how-it-works">How it works</a>
          </p>
          <p>Concept screens on this page are labeled as concept. Community numbers are read live from the founding list and are never invented.</p>
        </div>
      </footer>

      <div
        className="plx-sticky"
        style={
          showSticky && !joinInView
            ? undefined
            : { opacity: 0, pointerEvents: 'none', transform: 'translateY(16px)' }
        }
      >
        <a className="plx-btn" href="#join">
          Join the founding community
        </a>
      </div>
    </div>
  );
}

function JoinForm(props: {
  citySlug: string | null;
  setCitySlug: (s: string | null) => void;
  city: LandingCity | null;
  isCustom: boolean;
  customName: string;
  setCustomName: (v: string) => void;
  customState: string;
  setCustomState: (v: string) => void;
  formCityStored: string;
  formCityName: string;
}) {
  const { city, isCustom, formCityStored, formCityName } = props;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [ageOk, setAgeOk] = useState(false);
  const [consentOk, setConsentOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ link: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    if (!name.trim() || !cleanEmail || !formCityStored) {
      setError('Please fill in every required field and choose your city.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please use a valid email address.');
      return;
    }
    if (!ageOk) {
      setError('Please confirm that you are 18 years or older.');
      return;
    }
    setBusy(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const source = (params.get('source') || params.get('utm_source') || 'web').slice(0, 60);
      const referredBy = (params.get('ref') || '').trim().slice(0, 60) || null;
      const myCode = generateReferralCode();
      const headers = { ...supabaseHeaders(), Prefer: 'return=minimal' };
      const res = await fetch(WAITLIST_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          first_name: name.trim(),
          email: cleanEmail,
          phone: phone.trim() || null,
          city: formCityStored,
          neighborhood: neighborhood.trim() || null,
          age_confirmed: ageOk,
          contact_consent: consentOk,
          source,
          status: 'waiting',
          referral_code: myCode,
          referred_by: referredBy,
        }),
      });
      if (!res.ok) {
        const body = await res.text();
        if (/duplicate|unique|23505/i.test(body)) {
          setError('That email is already on the founding list. Welcome back.');
          return;
        }
        throw new Error(body || `HTTP ${res.status}`);
      }
      try {
        window.localStorage.setItem(
          'piroka_waitlist',
          JSON.stringify({ email: cleanEmail, referral_code: myCode, city: formCityStored }),
        );
      } catch {}
      track('signup', { surface: 'landing_next', city: formCityStored });
      const link = `${window.location.origin}${window.location.pathname}?ref=${myCode}`;
      setDone({ link });
    } catch {
      setError('Something went wrong and your signup was not saved. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    const shareText = encodeURIComponent(
      'I just joined the founding community of πroka, the new gay cruising map. Founding members get 2 months free. Join me:',
    );
    return (
      <div className="plx-formcard plx-success">
        <p className="plx-eyebrow">You are in</p>
        <h2 className="plx-display" style={{ fontSize: 'clamp(30px, 4.6vw, 52px)', margin: '12px 0' }}>
          Welcome to the founding community.
        </h2>
        <p className="plx-body">
          We will email you when {formCityName || 'your city'} opens. Your 2 months of πroka Paid
          free starts at launch.
        </p>
        <p className="plx-body" style={{ marginTop: 14 }}>
          Your personal referral link is ready. Every friend who joins through it brings your city
          closer to opening.
        </p>
        <div className="plx-reflink">
          <input readOnly value={done.link} aria-label="Your referral link" />
          <button
            type="button"
            className="plx-btn"
            style={{ padding: '13px 20px' }}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(done.link);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {}
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="plx-share">
          <a href={`https://wa.me/?text=${shareText}%20${encodeURIComponent(done.link)}`} target="_blank" rel="noreferrer">
            Share on WhatsApp
          </a>
          <a
            href={`https://twitter.com/intent/tweet?text=${shareText}&url=${encodeURIComponent(done.link)}`}
            target="_blank"
            rel="noreferrer"
          >
            Post on X
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="plx-formcard">
      <p className="plx-eyebrow"><span className="plx-idx" aria-hidden="true">08</span>Join the founding community</p>
      <h2 className="plx-display" style={{ fontSize: 'clamp(30px, 4.6vw, 52px)', margin: '12px 0 8px' }}>
        {city ? `${city.name} is calling.` : 'Your city is calling.'}
      </h2>
      <p className="plx-body">
        Joining is free and takes less than a minute. No credit card is required, today or at
        launch, until you choose a plan.
      </p>
      <form className="plx-form" onSubmit={submit} noValidate>
        <div className="plx-field">
          <label htmlFor="plx-name">First name</label>
          <input id="plx-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required />
        </div>
        <div className="plx-field">
          <label htmlFor="plx-email">Email</label>
          <input id="plx-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <div className="plx-field">
          <label htmlFor="plx-phone">Phone, optional</label>
          <input id="plx-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </div>
        <div className="plx-field">
          <label htmlFor="plx-city">City</label>
          <select
            id="plx-city"
            value={props.citySlug ?? ''}
            onChange={(e) => props.setCitySlug(e.target.value || null)}
            required
          >
            <option value="">Select your city</option>
            {LANDING_CITIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}, {c.state}
              </option>
            ))}
            <option value="custom">Another city</option>
          </select>
        </div>
        {isCustom && (
          <>
            <div className="plx-field">
              <label htmlFor="plx-custom-city">Your city</label>
              <input id="plx-custom-city" value={props.customName} onChange={(e) => props.setCustomName(e.target.value)} required />
            </div>
            <div className="plx-field">
              <label htmlFor="plx-custom-state">State</label>
              <select id="plx-custom-state" value={props.customState} onChange={(e) => props.setCustomState(e.target.value)}>
                {US_STATE_CODES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="plx-field full">
          <label htmlFor="plx-hood">Neighborhood, optional</label>
          <input id="plx-hood" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} />
        </div>
        <label className="plx-check" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={ageOk} onChange={(e) => setAgeOk(e.target.checked)} />
          <span>I confirm that I am 18 years or older.</span>
        </label>
        <label className="plx-check" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={consentOk} onChange={(e) => setConsentOk(e.target.checked)} />
          <span>Email me news and offers from πroka. This one is optional and you can leave it off.</span>
        </label>
        {error && (
          <div className="plx-error" role="alert" style={{ gridColumn: '1 / -1' }}>
            {error}
          </div>
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          <button className="plx-btn" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Joining...' : 'Join the founding community'}
          </button>
          <p className="plx-fine" style={{ marginTop: 12 }}>
            We email you when your city opens. Joining the list never charges you anything.
          </p>
        </div>
      </form>
    </div>
  );
}
