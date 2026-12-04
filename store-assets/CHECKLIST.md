# SalahMate → App Store: your checklist

Everything in the code, the website and this folder is prepared. These are the steps only you can do
(Apple and Google need the account owner). Tick them in order.

## 1. Wait for Apple to activate the account
- [ ] developer.apple.com → Account shows your name **without “(Pending)”** (can take up to 48 h).
- [ ] Note your **Team ID**: developer.apple.com → Account → Membership details.

## 2. Support email
- [ ] Choose the support email for the store (for example a new Gmail just for SalahMate) and send it to me.
      I’ll put it on the Privacy, Terms and Support pages (they currently show SUPPORT_EMAIL).

## 3. Create the app in App Store Connect
- [ ] appstoreconnect.apple.com → Apps → **+** → New App
  - Platform: iOS · Name: **SalahMate: Family Prayer** · Language: English (U.S.)
  - Bundle ID: **app.niskaram** (if it isn’t listed, step 5’s first build registers it; then come back)
  - SKU: **salahmate-ios** · User access: Full

## 4. App Store Connect API key (lets GitHub build and upload without a Mac)
- [ ] App Store Connect → Users and Access → Integrations → **App Store Connect API** → Team Keys → **+**
  - Name: GitHub · Access: **Admin** → Generate → **Download** the `AuthKey_XXXX.p8` (only downloadable once)
- [ ] Note the **Key ID** and the **Issuer ID** shown on that page.

## 5. Release settings + the one secret
- [ ] Send me your **Team ID** and **Issuer ID** (not secret); I fill them into `app/ios/release.config`.
- [ ] github.com/mohdmubaris/niskaram → Settings → Secrets and variables → Actions → **New repository secret**:
      Name `ASC_KEY_P8` · Secret: open the .p8 file in Notepad and paste **all** of it (including the BEGIN/END lines).
      This is the only secret. The workflow stops with a clear message if anything is missing.

## 6. Push notifications on iPhone (family reminders)
- [ ] developer.apple.com → Certificates, IDs & Profiles → **Keys** → **+** → tick **Apple Push Notifications service (APNs)** → Continue → Register → **Download** the .p8, note its Key ID
- [ ] console.firebase.google.com → niskaram-78425 → ⚙️ Project settings → **Cloud Messaging** → Apple app configuration (app.niskaram) → **APNs Authentication Key → Upload** (the .p8, Key ID, Team ID)

## 7. Sign in with Apple (required by Apple because the app offers Google sign-in)
- [ ] Firebase console → Authentication → Sign-in method → **Apple → Enable** → Save
      (for the iPhone app nothing else is needed; the Services ID is only for Apple sign-in on the website)

## 8. Screen Time locks (optional for the first release)
- [ ] Request Family Controls distribution: https://developer.apple.com/contact/request/family-controls-distribution
      for `app.niskaram`, `app.niskaram.monitor`, `app.niskaram.shield` (the Account Holder must submit it).
      Until it is approved, build with **Screen Time off** (the default). Everything else works, and the
      locks can come in an update.

## 9. Demo account for Apple’s reviewer
- [ ] Tell me “create the review account” and I’ll make `review@…` with a sample family and sample prayers,
      or create it yourself in the app (sign up → create a family). Put the email + password in
      App Store Connect → App Review Information.

## 10. Build and upload
- [ ] Tell me **“publish and push”**: I deploy the website (privacy pages, the new features) and push the code.
- [ ] GitHub → Actions → **iPhone release (TestFlight / App Store)** → Run workflow (Screen Time: off, Upload: on).
      About 20 minutes later the build appears in App Store Connect → TestFlight.
- [ ] Install it with the **TestFlight** app on your iPhone and test everything (sign-in, notifications, adhan, widgets, Qibla, family).

## 11. Fill in the store page and submit
- [ ] App Store tab: paste the texts from **APP-STORE-LISTING.md**, upload the screenshots from `ios/…`
- [ ] App Privacy: answer as in APP-STORE-LISTING.md
- [ ] Choose the TestFlight build → **Add for Review** → **Submit**. Apple usually reviews within 1–3 days.

## Google Play (when you’re ready)
Needs a Google Play Console account ($25 one-time). Tell me and I’ll make the Play release build
(signed app bundle with a private key), the feature graphic and phone screenshots.
