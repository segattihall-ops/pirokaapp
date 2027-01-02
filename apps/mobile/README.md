# PIROKA mobile — Expo / React Native

Internal hybrid mobile target. The React Native shell contains a native menu, emerald/silver Liquid Glass-inspired design primitives, native toolbar, browser fallback and Quick Exit. The seven destinations load real protected PIROKA web routes using the existing Next.js backend; no fake map, profile, chat, counts or authentication are included.

## Local development

Use Node 24 (the same version as CI).

```sh
cd apps/mobile
npm ci
npm run typecheck
npm run test
npx expo install --check
npm run export
npm start
```

The default origin is `https://app.pirokaapp.com`. To review the matching private web preview, set `EXPO_PUBLIC_PIROKA_ORIGIN` to its clean HTTPS origin before starting/building; see `.env.example`. Never put secrets in Expo public variables. Existing access and age gates remain server-enforced. An external provider may require starting PIROKA in the system browser; browser and embedded sessions are not interchangeable.

The `eas.json` file defines internal Android APK and iOS simulator build profiles; EAS project/signing setup requires authorized accounts. No build submission or store release is configured. The bundle identifiers are provisional, and the existing 192 px official icon is for internal development only.

## Review gates

- Test on physical iOS and Android devices, including small screens and accessibility settings.
- Exercise web authentication (CAPTCHA/PKCE), age and ID checks, location consent, map, messaging and Signal key storage, payment links, report/block and opt-outs in the authorized preview.
- Test Quick Exit, background privacy curtain and external navigation. The curtain is best effort, not OS-level screenshot protection. Quick Exit closes the embedded view and history; it is not logout.
- Verify native build signing, deep links, notification behavior, location permissions, app-store policies and high-resolution icon assets before distribution.
- Full native API-backed screens need audited token authentication and authorization at each backend layer, plus chat encryption/storage parity. Do not bypass web safeguards or extract browser credentials.

The local checks validate types, URL-policy unit tests, dependency versions and JS bundles, not physical-device or production functionality.
