# Niskaram

A completely free family salah (prayer) tracker for web, Android, iPhone, Windows and macOS.

## What's inside

- **Bismillah splash**, clean green and pastel-yellow design, light and dark mode, lots of gentle animations (loops, loaders, skeletons, confetti on 5/5).
- **Accounts**: email sign up / sign in, remember me, forgot password (reset email), Google and Apple sign in (web today; phones next).
- **Prayer times anywhere in the world**: GPS or city search, calculation method picked automatically from the country (or chosen manually), Shafi‘i/Hanafi Asr.
- **Reminders** a few minutes before each prayer and at adhan time.
- **Salah tracking**: jamaah / prayed / late / missed, fasting, streaks, 4-week heatmap, qada counter, tasbih counter.
- **Qibla compass** with distance to Makkah.
- **Duas & guidance**: duas with Arabic, transliteration and meaning, how to pray, how to make wudu.
- **Family**: create a family, share a 6-letter invite code, see everyone's salah today, send kind reminders.
- **Parental screen time**: parents lock a child's phone for 10 to 120 minutes (Android: real full-screen lock; iPhone, desktop and web: in-app lock screen).
- **Android home-screen widget**: next prayer, today's progress and the ayah of the day.
- **Admin dashboard** (owner only): users, roles, suspend, announcement, donation link, extra duas and ayahs.
- **English, العربية (RTL) and മലയാളം.**

## Layout

| Folder | What |
| --- | --- |
| `app/` | The one shared app (Vite + React + TypeScript). Capacitor wraps it for Android (`app/android`) and iOS (`app/ios`). |
| `desktop/` | Electron shell that packages the same app for Windows and macOS. |
| `firestore.rules` | Security rules (family privacy, owner-only admin). |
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
4. Make yourself admin: in Firestore create a document `admins/<your user id>` (any content).

## Builds

Every push to `main` builds all platforms in GitHub Actions and creates a release named **Test build N** with:
`Niskaram-android.apk`, `Niskaram-Setup-x.exe` / `Niskaram-Portable-x.exe`, `Niskaram-x-mac.dmg`, `Niskaram-ios-unsigned.ipa` and `Niskaram-web.zip`.

The iOS file is unsigned until an Apple Developer account is added. Sign in with Apple and iPhone widgets also need that account.
