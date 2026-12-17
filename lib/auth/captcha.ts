'use client';

/**
 * Cloudflare Turnstile for Supabase Auth (Authentication → Attack Protection → Captcha).
 * Inactive until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; then every email / anonymous / password
 * sign-in carries a fresh token. Invisible unless Cloudflare decides to show a challenge.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export const captchaEnabled = () => Boolean(SITE_KEY);

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the security check'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

function container(): HTMLElement {
  let el = document.getElementById('piroka-turnstile');
  if (!el) {
    el = document.createElement('div');
    el.id = 'piroka-turnstile';
    // Above every sheet and modal, near the top, so an interactive challenge is never hidden behind buttons.
    el.style.cssText =
      'position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000';
    document.body.appendChild(el);
  }
  return el;
}

/**
 * Resolves with a one-time token, or undefined when CAPTCHA is not configured.
 * The promise ALWAYS settles: a widget that never calls back (blocked script, in-app
 * browser quirks, a challenge that never completes) rejects on the timeout below instead
 * of leaving the caller on a permanent loading state.
 */
const TOKEN_TIMEOUT_MS = 15000;

export async function getCaptchaToken(action = 'signin'): Promise<string | undefined> {
  if (!SITE_KEY || typeof window === 'undefined') return undefined;
  await loadScript();
  const turnstile = window.turnstile!;
  const host = container();
  const slot = document.createElement('div');
  host.appendChild(slot);

  return new Promise<string>((resolve, reject) => {
    let id = '';
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
      setTimeout(() => {
        try {
          if (id) turnstile.remove(id);
        } catch {}
        slot.remove();
      }, 0);
    };
    const timer = setTimeout(
      () => done(() => reject(new Error('Security check timed out — please try again'))),
      TOKEN_TIMEOUT_MS,
    );
    try {
      id = turnstile.render(slot, {
        sitekey: SITE_KEY,
        action,
        appearance: 'interaction-only',
        execution: 'execute',
        theme: 'dark',
        callback: (token: string) => done(() => resolve(token)),
        // Turnstile's error code says why (110xxx: site key or hostname not allowed, 300xxx/600xxx: the
        // browser failed the challenge, e.g. blocked scripts or cookies), so surface it.
        'error-callback': (code?: string | number) => {
          done(() => reject(new Error(`Security check failed${code ? ` (${code})` : ''} — please try again`)));
          return true;
        },
        'expired-callback': () => done(() => reject(new Error('Security check expired — please try again'))),
        'timeout-callback': () => done(() => reject(new Error('Security check timed out — please try again'))),
      });
      turnstile.execute(id);
    } catch (e) {
      done(() => reject(e instanceof Error ? e : new Error('Could not run the security check')));
    }
  });
}
