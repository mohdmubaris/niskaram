# Security Audit Report - SalahMate (Niskaram) 0.1.0
Date: 2026-12-04 | Method: Secu28 static review + build checks | ASVS target: Level 2

Scope inspected: `firestore.rules`, `firebase.json`, `functions/index.js`, `app/src` (auth, store, admin, push, Qibla,
family, period tracker), `app/android` (manifest, gradle, native Java list), `app/ios` (Info.plist, AppDelegate,
CapacitorView, widget), `desktop/main.cjs` + `preload.cjs`, `.github/workflows`, Git history (secret scan),
`npm audit` for app / functions / desktop.

Stack: React 19 + Vite web app, Capacitor 9 (Android/iOS), Electron desktop, Firebase Auth + Firestore + Hosting +
Cloud Functions (FCM), GitHub Actions CI.

## 1. Executive summary
The main weakness was in the Firestore rules: family membership was taken from a field each user can edit on
their own profile, and every invite code could be listed. Together these let any signed-in account read and
change any family's data, including children's prayer logs and parental controls. That is fixed and deployed.
The admin dashboard itself is protected by the rules: its data can only be read by accounts listed in the
`admins` collection. The app-side check was hardened as well.

Totals: Critical 1 | High 1 | Medium 4 | Low 4 | Info 3
Fixed 9 | Potential (needs verification) 2 | Not fixed (manual / later) 3

## 2. Threat model
- Assets: children's salah logs and profiles, family reminders (incl. voice notes), parental-control rules,
  the private period tracker, admin analytics (all users), push tokens.
- Attackers: any person who creates a free account; a curious family member (e.g. a child); a stolen/lost phone.
- Main paths: abusing Firestore rules directly with the public web config (no app needed); joining a family
  without an invite; a child changing their own controls; data leaving the phone via backups.

## 3. Findings

| # | Severity | Title | Location | Standard / CWE | Status |
|---|---|---|---|---|---|
| 1 | Critical | Family membership decided by user-writable `familyId`; invite codes listable | firestore.rules (inFamily, sameFamily, familyCodes, families update) | OWASP A01, API1:2023, ASVS V4.2.1 / CWE-639, CWE-284 | Fixed, deployed |
| 2 | High | Joining a family did not require the invite code (only the family id) | firestore.rules families update | A01, API5:2023 / CWE-285 | Fixed, deployed |
| 3 | Medium | Demo-mode fallback made everyone admin if a build ever lacked cloud keys | app/src/lib/store.ts isAdmin | A05, ASVS V4.1.1 / CWE-1188 | Fixed |
| 4 | Medium | Admin flag could carry over briefly when switching accounts | app/src/lib/app.tsx | A01 / CWE-367 | Fixed |
| 5 | Medium | Android backups included app data (period tracker, sign-in tokens) | AndroidManifest.xml allowBackup=true | MASVS-STORAGE-2 / CWE-530 | Fixed |
| 6 | Medium | No way to delete your account (store requirement, privacy) | app (missing) | ASVS V8.3.2, GDPR/PDPL | Fixed: More, Delete my account |
| 7 | Low | Invite codes from Math.random | app/src/lib/store.ts makeCode | ASVS V6.3.1 / CWE-338 | Fixed (crypto.getRandomValues) |
| 8 | Low | Missing security headers on the website | firebase.json | A05, ASVS V14.4 / CWE-693 | Fixed (live-verified) |
| 9 | Low | Nudges could target non-members | firestore.rules nudges create | A01 / CWE-285 | Fixed |
| 10 | Low | Vulnerable transitive @grpc/grpc-js (server-side only, not in browser bundle) | app/package.json | A06 / CWE-1104 | Fixed via override (npm audit: 0) |
| 11 | Info | Donation link not restricted to https | app/src/pages/More.tsx | CWE-79 (javascript: URL), admin-only input | Fixed |
| 12 | Info | Sign-up password minimum 6 | Auth.tsx | ASVS V2.1.1 | Raised to 8 in app; set policy in Firebase (manual) |
| 13 | Info | Test Android signing key is public in the repo | app/android/app/salahmate-test.p12 | MASVS-CODE | Accepted for test builds; use a private key for Play Store |

### #1 - Family membership from a user-writable field (CRITICAL)
- Issue: `inFamily(fid)` was `me().familyId == fid` and `sameFamily()` compared `familyId` fields. Users may
  update their own profile, so anyone could set `familyId` to another family's id. `familyCodes` allowed `list`,
  exposing every family id.
- Risk: any account could read every family's profiles, salah logs, reminders and voice notes, activity and
  requests, send reminders, and (as non-child) rewrite children's parental-control rules.
- Fix: membership now comes from `families/{fid}.members`; `sameFamily` requires both people in that list; a
  user may set `familyId` only to a family whose members list contains them; `familyCodes` allows `get` but
  not `list`, and only the family owner can publish its code.
- Verified by: rules compiled and deployed; every app flow (create, join, leave, view family, reminders,
  controls, requests, delete account) walked through against the new rules. Not runtime-verified with the
  emulator (Java not installed on this machine). See section 6.

### #2 - Join without the invite code (HIGH)
- Fix: adding yourself to `members` requires `joinCode` on your own profile to equal the family's `code`
  (the app saves it first). Removing yourself is unchanged; children still need approval.

## 4. Potential issues requiring verification
- Admin button seen on a phone: in this cloud build the button only appears when `admins/<your account id>`
  exists in Firestore. Check Firestore > admins against the "Account ID" now shown at the bottom of More.
  Remove any id that is not the owner's.
- Firebase API key restrictions and Auth settings (email enumeration protection, password policy) are console
  settings that could not be read from code.

## 5. Coverage matrix
| Area | Status |
|---|---|
| 4.1 Auth & sessions | Inspected (Firebase Auth; native Google/Apple via token exchange) |
| 4.2 Authorization / IDOR | Inspected - findings 1, 2, 9 |
| 4.3 Injection / XSS | Inspected - React escaping, no innerHTML/eval; finding 11 |
| 4.4 Abuse / rate limits | Partially - Firestore has no per-user limits; functions capped at 5 instances |
| 4.5 Secrets | Inspected incl. Git history - only public client config and the test key |
| 4.6 Web | Inspected - headers fixed; full script CSP not yet (roadmap) |
| 4.7 Desktop (Electron) | Inspected - contextIsolation, sandbox, no nodeIntegration, https-only openExternal |
| 4.8 Mobile | Inspected - backups fixed; components not exported except launcher/boot |
| 4.9 AI / LLM | Not applicable (no AI features) |
| 4.10 Crypto | Inspected - finding 7; TLS via Firebase |
| 4.11 Cloud / DB | Inspected - rules deny by default except listed paths |
| 4.12 Logging | Not assessed (Firebase console logging) |
| 4.13 Dependencies | Inspected - npm audit 0 after fix |
| 4.14 CI/CD | Inspected - added security.yml (gitleaks + npm audit); actions not SHA-pinned (roadmap) |
| 4.15 Privacy | Inspected - account deletion added; period data local only |

## 6. Verification
- `tsc -b` and `vite build`: pass. `node --check functions/index.js`: pass. `npm audit` (app/functions/desktop): 0.
- Rules: compiled and deployed by Firebase. Live headers checked on https://niskaram-78425.web.app.
- Not runtime-verified: rules emulator tests, Android/iOS builds (run on GitHub).

## 7. Files changed
firestore.rules, firebase.json, app/src/lib/store.ts, app/src/lib/app.tsx, app/src/pages/More.tsx,
app/src/pages/Auth.tsx, app/package.json, app/package-lock.json,
app/android/app/src/main/AndroidManifest.xml, app/android/app/src/main/res/xml/data_extraction_rules.xml,
.github/workflows/security.yml, .gitleaks.toml, SECURITY-AUDIT.md

## 8. Residual risk and roadmap
- Now: check the `admins` collection (section 4); restrict the Firebase API key; turn on email enumeration
  protection; set password policy to 8+ characters.
- Next: Firestore rules unit tests with the emulator; App Check (Play Integrity / App Attest) to stop scripted
  abuse; per-user limits on reminders.
- Later: full script Content-Security-Policy; pin GitHub Actions to commit SHAs; private Play Store signing key.

## Manual checklist
- [ ] Firestore > `admins`: only the owner's Account ID (shown in More)
- [ ] Google Cloud console > APIs & Services > Credentials: restrict the browser API key to niskaram-78425.web.app / firebaseapp.com, and the Android/iOS keys to their apps
- [ ] Firebase Auth > Settings: enable email enumeration protection; password policy min 8
- [ ] Firebase App Check: enable for Firestore (Play Integrity, App Attest, reCAPTCHA Enterprise for web)
- [ ] Billing budget alert ($1)
- [ ] Play Store: generate a private upload key (never commit it)
- [ ] Apple Developer: APNs key upload (push) and Sign in with Apple
