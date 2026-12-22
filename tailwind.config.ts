import type { Config } from 'tailwindcss';

// πroka design tokens — mirror of the HTML prototypes (see design_handoff/README.md → Design tokens)
// Brand colours: PIROKA Official Color System v1.0 (Dec 22, 2026) — Signature Green
// "Emerald Signal" #00D68F on Signature Black "Emerald Obsidian" #07110D; the full
// token set also lives in globals.css :root as --piroka-* variables. Text on the
// action green is always ink-950 (#07110D), never white (white on #00D68F = 1.91:1).
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    // The prototype switches from the bottom tab bar to the 80px rail at 820px.
    screens: { sm: '480px', rail: '820px', lg: '1100px', xl: '1400px' },
    extend: {
      colors: {
        ink: { 950: '#07110D', 900: '#0F1A16', 850: '#18221E', 800: '#202925', 750: '#27302C' },
        fg: { DEFAULT: '#F2F7F4', 2: '#C9D4CF', 3: '#A7B3AE', 4: '#78847F' },
        green: { DEFAULT: '#00D68F', hover: '#33DEA5' },
        danger: '#f87171',
        warning: '#fbbf24',
        line: { 1: 'rgba(255,255,255,0.06)', 2: 'rgba(255,255,255,0.1)', 3: 'rgba(255,255,255,0.14)' },
        sel: { border: 'rgba(0,214,143,0.75)', fill: 'rgba(0,214,143,0.14)' },
        // Official Color System v1.0 tokens (Dec 22, 2026), for call sites that name
        // brand roles directly instead of the ink/fg/green scales above.
        piroka: {
          green: { primary: '#00D68F', logo: '#00D68F', action: '#00D68F', 'action-pressed': '#00B87B', soft: '#037D54', glow: '#00E5A0' },
          black: { primary: '#07110D', surface: '#18221E', elevated: '#27302C' },
          border: '#2F3734',
          text: { primary: '#F2F7F4', secondary: '#A7B3AE', 'on-green': '#07110D', 'on-soft': '#FFFFFF' },
        },
      },
      fontFamily: { sans: ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      fontSize: {
        eyebrow: ['11px', { lineHeight: '1', letterSpacing: '0.14em', fontWeight: '700' }],
        nav: ['9px', { lineHeight: '1', letterSpacing: '0.08em', fontWeight: '600' }],
        label: ['12px', { lineHeight: '1.4' }],
        body: ['14px', { lineHeight: '1.5' }],
        title: ['15px', { lineHeight: '1.3', fontWeight: '600' }],
        h2: ['24px', { lineHeight: '1.1', letterSpacing: '-0.03em', fontWeight: '600' }],
        h1: ['32px', { lineHeight: '1.05', letterSpacing: '-0.03em', fontWeight: '600' }],
      },
      spacing: { 4.5: '18px', 5.5: '22px', rail: '80px', tabbar: '66px' },
      borderRadius: { chip: '999px', btn: '14px', input: '13px', card: '20px', sheet: '26px', hero: '28px', logo: '15px' },
      boxShadow: {
        float: '0 18px 50px rgba(0,0,0,0.5)',
        panel: '30px 0 80px rgba(0,0,0,0.55)',
        sheet: '0 -30px 80px rgba(0,0,0,0.6)',
        pin: '0 6px 16px rgba(0,0,0,0.55)',
        glow: '0 0 30px rgba(0,229,160,0.22)',
        pinglow: '0 0 18px rgba(0,229,160,0.55), 0 6px 16px rgba(0,0,0,0.55)',
      },
      backgroundImage: {
        glass: 'linear-gradient(155deg, rgba(255,255,255,0.07), rgba(255,255,255,0.02) 50%)',
        logo: 'linear-gradient(180deg, #27302C, #07110D)',
        rail: 'linear-gradient(180deg, #18221E, #0F1A16)',
      },
      keyframes: {
        piIn: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        slideR: { from: { opacity: '0', transform: 'translateX(24px)' }, to: { opacity: '1', transform: 'none' } },
        pinIn: { from: { opacity: '0', scale: '.5' }, to: { opacity: '1', scale: '1' } },
        piPulse: {
          '0%': { boxShadow: '0 0 0 0 rgba(0,229,160,.6)' },
          '70%': { boxShadow: '0 0 0 16px rgba(0,229,160,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(0,229,160,0)' },
        },
        piBreathe: { '0%,100%': { scale: '.85', opacity: '.55' }, '50%': { scale: '1.08', opacity: '1' } },
        piDash: { to: { strokeDashoffset: '-28' } },
      },
      animation: {
        // One-shot entrances fill backwards, never both: a retained final keyframe (even
        // transform: none) makes the animated wrapper a containing block, which traps
        // position:fixed children (the Pulse Ask πroka FAB landed mid-screen over the
        // stat cards, visual pass Dec 20, 2026). Backwards keeps the entrance identical
        // and lets fixed children anchor to the viewport once the motion ends.
        in: 'piIn .4s ease-out backwards',
        slide: 'slideR .3s ease-out backwards',
        pin: 'pinIn .35s ease-out backwards',
        pulse: 'piPulse 2.2s infinite',
        breathe: 'piBreathe 3.2s ease-in-out infinite',
        dash: 'piDash 1s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
