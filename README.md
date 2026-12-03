# SalahMate

A completely free family salah (prayer) tracker for web, Android, iPhone, Windows and macOS.

## What's inside

- **Bismillah splash**, green design with an accent colour you choose (sky, teal, lavender, rose, coral, sand), light and dark mode, lots of gentle animations.
- **Accounts**: email sign up / sign in, remember me, forgot password (reset email), Google and Apple sign in (web today; phones next).
- **Prayer times anywhere in the world**: GPS or city search, calculation method picked automatically from the country, Shafi‘i/Hanafi Asr.
- **Today**: sun path from Fajr to Isha, big live countdown to the next prayer (and a small one on the upcoming row only), weather, ayah of the day, shukr journal.
- **Notifications** (shown on the lock screen): before each prayer, at adhan, a "Have you prayed?" check-in with answer buttons, evening shukr and a morning reminder.
- **Salah tracking**: jamaah / prayed / late / missed, fasting, streaks, 4-week heatmap, qada counter, tasbih ring.
- **Qibla compass**: true-north heading, smooth turning, "turn left/right" guidance and a glow when aligned.
- **Duas & guidance**: duas with Arabic, transliteration and meaning, how to pray, how to make wudu.
- **Family**: invite code, everyone's five prayers live with the time they were marked, "due now" alerts, activity feed, privacy switch (children always share with parents), kind reminders that can be answered.
- **Parental controls (Android)**: one-time setup on the child's phone, then from the parent's phone: lock now, lock chosen apps until the prayer is marked, and allow/deny "can I have a few minutes?" requests.
- **Android widgets**: Today, Next prayer (live countdown), Prayer times with location and weather, Qibla, Ayah of the day.
- **Push** (needs the Firebase Blaze plan and the `functions/` deploy): family reminders, answers, unlock requests and children's prayers reach phones even when the app is closed.
- **Admin dashboard** (owner only): users, roles, suspend, announcement, donation link, share link, extra duas and ayahs.
- **English, العربية (RTL) and മലയാളം.**

## Layout

| Folder | What |
| --- | --- |
| `app/` | The one shared app (Vite + React + TypeScript). Capacitor wraps it for Android (`app/android`) and iOS (`app/ios`). |
| `desktop/` | Electron shell that packages the same app for Windows and macOS. |
| `firestore.rules` | Security rules (family privacy, parental controls, owner-only admin). |
| `functions/` | Cloud Functions that send family push notifications. |
| `.github/workflows/build.yml` | Builds every platform and publishes a "Test build" release with downloadable files. |

## Running locally

```bash
cd app
npm install
npm run dev
```

Without Firebase keys the app runs in **demo mode**: accounts and data stay on the device, and a sample family is added so you can see the family screen.

## Turning on cloud accounts (Firebase)

1. Create a Firebase project, add a **Web app**, enable **Authentication** (Email/Password, Google, Apple) and **Firestore**.
2. Put the web config into `app/.env.local` (see `app/.env.example`) and into the repository secrets `VITE_FB_*` so the builds use them.
3. Deploy the rules: `firebase deploy --only firestore:rules`.
4. Push notifications: switch the project to **Blaze**, then `npx firebase-tools login` and `npx firebase-tools deploy --only functions` from the repository root.
5. Make yourself admin: in Firestore create a document `admins/<your user id>` (any content).

## Builds

Every push to `main` builds all platforms in GitHub Actions and creates a release named **Test build N** with:
`SalahMate-android.apk`, `SalahMate-Setup-x.exe` / `SalahMate-Portable-x.exe`, `SalahMate-x-mac.dmg`, `SalahMate-ios-unsigned.ipa` and `SalahMate-web.zip`.

The iOS file is unsigned until an Apple Developer account is added. Sign in with Apple and iPhone widgets also need that account.
