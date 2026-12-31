# Android App Release & Update Workflow (GitHub Releases)

This document explains how **Tree of Life** (`com.aistudio.treeoflife.agrik`) builds signed Android releases, publishes them to **GitHub Releases** (never GitHub Packages), notifies existing users, and handles in-app update checks safely.

> **Important Distribution Limitation**
>
> GitHub Releases can host signed APK downloads and pair with in-app update notices / optional FCM notifications, **but Android requires manual user action to download and install an APK update**. Installing an APK outside Google Play may also prompt the user to enable **Install unknown apps** for their browser.
>
> **This is NOT an automatic Google Play Store update.** If seamless, background/in-app automatic updates are required, distribute the generated signed `.aab` (Android App Bundle) through **Google Play** and integrate the **Google Play In-App Updates API**.

---

## 1. Versioning Rules

Version values live in `gradle.properties` and can be overridden by environment variables in CI:

- `APP_VERSION_CODE`: strictly increasing positive integer (`1`, `2`, `3`, ...). Android refuses to install an upgrade whose `versionCode` is not higher than the currently installed app.
- `APP_VERSION_NAME`: semantic version string (`1.0.0`, `1.1.0`, `1.2.0`).

---

## 2. One-Time Signing Key Setup (Do NOT Commit Secrets)

Generate a private upload keystore **locally** (outside the repository or ignored by `.gitignore`):

```bash
keytool -genkeypair -v -keystore my-upload-key.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

> Never commit `*.jks`, `*.keystore`, passwords, or service account JSON files to Git. Both `*.jks` and `*.keystore` are listed in `.gitignore`.

Base64-encode the keystore to store it in GitHub Actions Secrets:

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("my-upload-key.jks")) | Set-Clipboard
```

```bash
# macOS / Linux
base64 -i my-upload-key.jks | pbcopy
```

---

## 3. Required GitHub Actions Secrets & Variables

Configure these under **GitHub Repository → Settings → Secrets and variables → Actions**.

### Required Secrets (for Release Signing)
| Secret Name | Description |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded contents of your release `.jks` keystore |
| `ANDROID_STORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_PASSWORD` | Key password |

### Optional Secrets & Variables
| Name | Type | Description |
| :--- | :--- | :--- |
| `ANDROID_KEY_ALIAS` | Secret | Defaults to `upload` if omitted |
| `GOOGLE_SERVICES_JSON_BASE64` | Secret | Optional base64 `app/google-services.json` if not committed |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Secret | Required only if CI sends real FCM release notifications |
| `MONGODB_URI` | Secret | Optional, for syncing release logs to MongoDB from CI |
| `ENABLE_FCM_RELEASE_NOTIFY` | Variable | Set to `true` **only** when ready to send real FCM push alerts. Defaults to disabled (dry-run / skipped) |

---

## 4. How to Publish a New Release

1. Update `APP_VERSION_CODE` and `APP_VERSION_NAME` in `gradle.properties`.
2. Commit and push to `main`:
   ```bash
   git add gradle.properties
   git commit -m "chore(release): bump version to 1.2.0 (code 2)"
   git push origin main
   ```
3. Create and push a version tag matching `v*.*.*`:
   ```bash
   git tag v1.2.0
   git push origin v1.2.0
   ```
4. The GitHub Actions workflow `.github/workflows/android-release.yml` automatically:
   - Validates all signing secrets (fails fast if missing)
   - Decodes the keystore into a temporary runner directory (`$RUNNER_TEMP`)
   - Runs unit tests (`gradle :app:testDebugUnitTest`)
   - Builds signed **APK** (`:app:assembleRelease`) and signed **AAB** (`:app:bundleRelease`)
   - Verifies the APK signature with `apksigner verify`
   - Generates `SHA256SUMS.txt`
   - Publishes APK, AAB, checksums, and release notes to **GitHub Releases**
   - Optionally runs `scripts/send-release-notification.ts --send` **only** if `vars.ENABLE_FCM_RELEASE_NOTIFY == 'true'`
   - Deletes/shreds the temporary keystore (`if: always()`)

> **Never use GitHub Packages** for APK/AAB distribution; GitHub Releases is the official distribution page.

---

## 5. How Existing Users Learn About Updates

1. **In-App Update Check (Primary, Always-On Fallback)**
   - Calls `GET /api/app-release/latest` (configurable via `RELEASE_METADATA_URL`, strictly HTTPS in release builds).
   - Runs **once at startup** and **once when opening Settings / About** (plus manual **Check for Updates** button). No background polling.
   - Evaluates `versionCode`, semantic `versionName`, `minSdk`, and HTTPS URL validity locally.
   - Handles all states gracefully: `UPDATE_AVAILABLE`, `UP_TO_DATE`, `UNSUPPORTED_DEVICE`, and `UNAVAILABLE` (offline/API error).
   - Shows a dismissible dialog with version details, release notes, and an **Open Release Page** button. Never silently downloads or installs APKs.
2. **Optional Firebase Cloud Messaging (FCM) Push Notification**
   - Off by default until the user enables **Notify me of new releases** in **Settings**.
   - Requests `POST_NOTIFICATIONS` permission on Android 13+.
   - Subscribes to topic `app_releases` and registers the device token via `POST /api/app-release/notifications/register`.
   - Turning the toggle off unsubscribes and calls `DELETE /api/app-release/notifications/token`.
   - Duplicate protection: the backend records `versionCode_tagName` in `releaseNotificationLogs` / `release_notification_logs` and refuses to re-send (`ALREADY_NOTIFIED`), and the Android service tracks `last_notified_version_code`.
   - If FCM or Play Services is unavailable, the app degrades cleanly to in-app update notices.

---

## 6. User Installation & Update Steps

1. Open the update notice (**Open Release Page**) or go to **Settings → Open GitHub Releases Page**.
2. On the GitHub Release page, review the release notes and download the signed `app-release.apk`.
3. Tap the downloaded APK to install. If prompted, allow **Install unknown apps** for your browser.
4. Keep your existing app installed so Android preserves your local data while upgrading (requires the new APK to be signed with the same upload keystore and have a higher `versionCode`).

---

## 7. Backend Environment Variables (Optional)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `GITHUB_RELEASES_API_URL` | `https://api.github.com/repos/xErr0Ropx876/Tr33OfLif3/releases/latest` | Fallback metadata source if DB has no published release yet |
| `FCM_RELEASE_TOPIC` | `app_releases` | FCM topic for opted-in release alerts |
| `SEND_RELEASE_NOTIFICATION` | `"false"` | Safety guard — must be `"true"` **and** `dryRun: false` to send real FCM alerts |

### Sending a Dry-Run Check Locally

```bash
# Dry-run (safe default — does NOT send push notifications)
npx tsx scripts/send-release-notification.ts --tag v1.2.0 --version-code 2
```

---

## 8. Manual Setup Checklist Before Your First Public Release

- [ ] Generate `my-upload-key.jks` locally and back it up safely offline (if lost, you cannot publish seamless in-place APK upgrades).
- [ ] Add `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_PASSWORD` (and optional `ANDROID_KEY_ALIAS`) to GitHub Actions Secrets.
- [ ] Confirm `RELEASE_METADATA_URL` points to your deployed HTTPS backend API endpoint (`https://.../api/app-release/latest`).
- [ ] Enable Firebase Cloud Messaging in Firebase Console (`treeoflife-e1838`) if you want push alerts, and add `FIREBASE_SERVICE_ACCOUNT_JSON` secret + `ENABLE_FCM_RELEASE_NOTIFY=true` variable only when ready.
- [ ] Keep `app-release.aab` handy if you later publish to Google Play for Play-managed automatic updates.
