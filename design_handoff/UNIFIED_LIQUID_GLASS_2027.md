# PIROKA 2027 — Universal Liquid Glass implementation

## Scope and architecture
PIROKA currently ships a **Next.js 14 / React 18 web app**. Expo + React Native is a separate mobile application target, **not** a styling plugin and not a drop-in replacement for Next.js. Do not change the web runtime, routes, or backend services merely to adopt the visual direction. The existing shared classes in `app/globals.css` (glass, glass-liquid, glass-hero, glass-solid, pill-glass, btn-primary-glow) already implement much of the desired treatment. This change establishes reusable typed web primitives in `components/design/liquid-glass.tsx` and a single contract for applying them consistently.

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

## Expo native implementation — separate deliverable
Build an Expo Router + React Native app in an independent `apps/mobile` or separate repo **after auditing client/server boundaries**. Port tokens into a shared data-only package, implement native surfaces using platform-appropriate blur with opaque fallbacks, handle deep links and protected navigation, and connect to existing PIROKA APIs safely. Never import Next.js server components, server-only modules, or secrets into the mobile bundle. Require age/safety checks, authentication, precise-location authorization and RLS/API parity before external testing. A web mockup does not constitute a shipped iOS/Android application.

## Acceptance gates before production
1. `npm run typecheck`, `npm run lint`, `npm run build`, regression tests passing on PR head.
2. Screenshot diffs across every major screen and breakpoint; contrast, reduced motion and keyboard tests.
3. Auth + 18+ verification, privacy fuzzing, block/report, notifications, map, billing and opt-out regression.
4. Review with real allowed fixtures and correct reward/plan copy; no fabricated social proof.
5. Do not merge or deploy until gates and product/safety review pass.
