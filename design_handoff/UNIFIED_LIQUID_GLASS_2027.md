# PIROKA 2027 — Universal Liquid Glass implementation

## Scope and architecture
PIROKA currently ships a **Next.js 14 / React 18 web app**. Expo + React Native is a separate mobile application target, **not** a styling plugin and not a drop-in replacement for Next.js. Do not change the web runtime, routes, or backend services merely to adopt the visual direction. The existing shared classes in `app/globals.css` (glass, glass-liquid, glass-hero, glass-solid, pill-glass, btn-primary-glow) are now updated with the unified emerald/silver chrome treatment. The typed web primitives are used in the actual admin console, and the shared application navigation uses the new chrome.

## Official brand tokens (no arbitrary neon substitutes)
- Deep black: `#07110D`
- Emerald: `#00D68F`
- Silver body text: `#E8ECEA` (existing text scales remain authoritative; do not override accessibility)
- Existing canonical sources: `tailwind.config.ts`, `app/globals.css`, `design_handoff/DESIGN_TOKENS.md`
- All prominent green buttons use black text for contrast.
- Brand subscription name is **πroka Paid**. No Plus/Premium marketing labels in new copy.
- Display all user-counts, percentage-complete figures, city presence and verification status from *real data*. Never reproduce the sample mockup's 432 users / 3,812 signups or fabricated verification badges.

## Treatment by context
| Interface | Surface | Behavior |
|---|---|---|
| Global nav, bottom tabs, overlays | `glass-liquid` | Glass chrome, visible focus, 44px touch targets |
| Ordinary cards, profile sections, settings, chats | `glass` | Legible subdued transparency |
| Hero card or highlighted profile | `glass-hero` | One strong accent per view |
| Cards floating over the live map or other text | `glass-solid` | Opaque to prevent ghosted private content |
| Filter/status pill | `pill-glass` | Tokenized selection state |
| Principal conversion action | `btn-primary-glow` | Green action, dark label, disabled state without glow |

## Apply to every screen
Home / waitlist, map, nearby, discovery, profiles, chats, intent/Pulse, places, referrals, onboarding, paid plan, safety, account, settings, reporting, notifications, moderation and admin. Apply **progressively with visual tests**; a shared CSS change is not proof of complete screen parity. Preserve existing map geometry and data, location coarsening and permissions, blocked/hidden users, RLS, report flows, age/ID verification and consent. Do not render the location skyline from a prototype as a real map.

## Responsive, UX, accessibility, performance
- Base at 390px and verify 320px, 820px and desktop, landscape and safe areas.
- Reduced motion preference disables ornamental animation; focus indicator stays clear.
- Keep 44px+ touch targets and 16px mobile input size.
- Blur and glow should not obscure body copy or leak behind-card sensitive text.
- WebGL map should not receive extra global blur or permanent GPU-heavy animation.
- Prefer existing CSS gradients/transparency. Reserve expensive compositing for floating chrome.

## Expo + React Native implementation
The independent `apps/mobile` project uses Expo SDK 56 and React Native 0.85. It implements a native branded entry screen, gradient/blur surfaces, native toolbar, Quick Exit, and seven entry destinations. The actual protected workflows are still rendered by the existing PIROKA web application in an exact-origin HTTPS WebView, preserving the existing SSR authentication and browser-based chat implementation. Browser fallback is available for flows that fail or require third-party providers. No token capture, native credential bridge, client-side bypass of the existing age gate, or production backend changes are introduced.

This is a hybrid mobile entry point, not a full native rewrite of the map, chat, payments, identity verification, or other web screens. The package and bundle identifiers are provisional. Verify physical device behavior and provider sessions, browser sign-in and location permissions, Signal key/storage behavior, deep-link callbacks, app-store eligibility and privacy before distribution. Reuse the existing 192px icon for internal builds only; prepare and approve a high-resolution asset before store submission. The mobile preview configuration uses a build-time HTTPS origin (default: app.pirokaapp.com); use the matching private preview to exercise the PR UI. No native build or store submission is implied by an Expo JavaScript bundle export.

## Acceptance gates before production
1. `npm run typecheck`, `npm run lint`, `npm run build`, regression tests passing on PR head.
2. Screenshot diffs across every major screen and breakpoint; contrast, reduced motion and keyboard tests.
3. Auth + 18+ verification, privacy fuzzing, block/report, notifications, map, billing and opt-out regression.
4. Review with real allowed fixtures and correct reward/plan copy; no fabricated social proof.
5. Do not merge or deploy until gates and product/safety review pass.
