<div align="center">

<a href="https://github.com/xErr0Ropx876/Tr33OfLif3">
  <img src="app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png" alt="Tree of Life Logo" width="88" height="88" />
</a>

# Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ)

**Dual-stack precision agronomy, plant pathology, 12-month farm planning, and APMC mandi intelligence platform for Karnataka smallholder farmers.**

[![Release](https://img.shields.io/github/v/release/xErr0Ropx876/Tr33OfLif3?style=flat-square&color=2e7d32)](https://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest)
[![Android Release Workflow](https://img.shields.io/github/actions/workflow/status/xErr0Ropx876/Tr33OfLif3/android-release.yml?style=flat-square&label=android%20release)](https://github.com/xErr0Ropx876/Tr33OfLif3/actions/workflows/android-release.yml)
![Android](https://img.shields.io/badge/Android-Kotlin%20%2F%20Compose-3DDC84?style=flat-square&logo=android&logoColor=white)
![Web PWA](https://img.shields.io/badge/Web%20PWA-React%2018%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=111)
![Backend](https://img.shields.io/badge/Backend-Express%20%2B%20TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Database](https://img.shields.io/badge/DB-Firestore%20%2B%20MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)
![License](https://img.shields.io/badge/License-Not%20Specified-lightgrey?style=flat-square)

[Explore Docs](docs/) · [Latest Android Release](https://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest) · [Report Issue](https://github.com/xErr0Ropx876/Tr33OfLif3/issues)

</div>

---

## Table of Contents

- [About the Project](#about-the-project)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Usage](#usage)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Testing & Verification](#testing--verification)
- [Android Releases & Updates](#android-releases--updates)
- [Data Governance, Security & Limitations](#data-governance-security--limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

---

## About the Project

**Tree of Life (Krishi OS)** is a bilingual (**English / ಕನ್ನಡ**) agricultural decision-support system built around Karnataka farming clusters (Haveri, Davanagere, Shivamogga, and Bagalkot). It brings together three workflows in one offline-capable platform:

1. **Honest crop leaf pathology & treatment verification** — multi-angle photo validation, Gemini multimodal analysis, explicit uncertainty disclosure (`UNCALIBRATED`), and an approval-gated treatment registry.
2. **Deterministic farm economics, cash-flow planning & inventory tracking** — 12-month crop-cycle budgeting, scenario comparisons, receivables/payables settlement, input batch lots, and harvested lots with idempotent persistence.
3. **Nearby APMC mandi discovery & historical crop trends** — distance-sorted market lookup (GPS or manual district/taluk/village selection) paired with arrival-honest price/frequency trend analysis.

The repository ships a **native Android app** (`app/`), a **React 18 Web PWA** (`src/`), an **Express + TypeScript API server** (`server/`), an **APMC mandi scraper** (`scraper/`), an **evaluation harness** (`eval/`), and a standalone **Software Quality Assurance reference** (`SQA_Framework/`).

---

## Key Features

### Implemented

| Area | Capabilities |
| :--- | :--- |
| **Two-Stage Crop Pathology** | Stage 1 technical gate (`server/src/image-validator.ts`) checks binary size (≤ 5 MB), magic bytes (`JPEG`/`PNG`/`WebP`), resolution (≥ 224×224 for high/medium grade), duplicate frames, and missing angles (`upper`, `canopy`, `underside`). Stage 2 (`server/src/diagnosis-provider.ts`) performs semantic plant checks (`NOT_A_PLANT`), multi-crop classification, angle-linked visual evidence, and up to 3 competing differentials. API/quota failures return `AI_DIAGNOSIS_UNAVAILABLE` rather than fabricated diagnoses. |
| **Confidence & Follow-Up Integrity** | Model confidence is labeled **AI-Estimated Confidence** with `calibratedProbability: null` and `calibrationStatus: "UNCALIBRATED"` until validated against locked expert cohorts. Longitudinal follow-ups compare against prior diagnoses via `POST /api/diagnose/follow-up`. |
| **Treatment Registry Governance** | Gemini only proposes treatment IDs. `server/src/treatment-registry.ts` filters out unknown, retired, incompatible, or `UNVERIFIED_CANDIDATE` records and requires full safety fields (`activeIngredient`, `formulation`, `dosage`, `applicationMethod`, `applicationInterval`, `phiDays`, `reiHours`, bilingual precautions, citation, verification date). Approval requires `TREATMENT_APPROVER` or `ADMIN` RBAC permission; ordinary `EXPERT_REVIEW` accounts receive `403 Forbidden`. All approvals and verdicts append immutable entries to audit logs. |
| **Deterministic Economics & Farm Planning** | `server/src/economics-engine.ts` separates treatment expenditure, crop value at risk, potential value protected, and net savings—returning `null` (`UNAVAILABLE`) when APMC spot prices or efficacy evidence are missing/stale. `cash-flow-engine.ts`, `crop-cycle-engine.ts`, `inventory-engine.ts`, and `harvest-inventory-engine.ts` manage idempotent 12-month plans, scenarios, settlements, input batches, and harvested lots (with `BigInt` monetary precision in Web tests). |
| **Dual-Database Persistence** | Firebase Auth remains the sole identity provider. `server/src/dual-store.ts` pairs **Cloud Firestore** and **MongoDB** (`DB_MODE=firebase \| mongo \| dual`, `DB_PRIMARY_READ=firebase \| mongo`, `DB_DUAL_WRITE_STRICT=false`) with automatic read fallback, sync health metrics, transaction-backed idempotent plan mutations (with standalone fallback lock), and full multi-collection user export/delete. |
| **Nearby APMC Markets & Trends** | `server/src/market-registry.ts` and `server/src/market-analytics.ts` provide WGS84 Haversine radius search across Karnataka APMCs (25 markets, 26 area centers) and historical crop trend summaries. Implemented in both Web PWA (`src/pages/MarketScreen.tsx`) and Android (`MarketScreen.kt`). Missing arrival counts remain `null` (`arrivalsAvailable: false`) and are never coerced to `0`. |
| **Offline-First & Bilingual UI** | English and Kannada (`src/i18n/en.json`, `src/i18n/kn.json`; Android Compose toggles). Consent-gated offline photo queues (`Room` + `WorkManager` on Android, `IndexedDB` on Web) pause stale (>24h) items for re-confirmation and delete raw photo blobs immediately after sync or cancellation. |
| **GitHub Releases & Opt-In Updates** | Tag-triggered CI (`.github/workflows/android-release.yml`) builds, verifies, and publishes signed APK + AAB + `SHA256SUMS.txt` to **GitHub Releases**. The Android app checks `GET /api/app-release/latest` once at startup and in Settings/About, displays a dismissible update notice (never auto-downloading/installing), and supports optional opt-in FCM alerts (`app_releases` topic) with duplicate-version protection. |
| **SQA Documentation Framework** | Standalone academic and practical reference under [`SQA_Framework/`](SQA_Framework/README.md) covering architecture, SDLC quality components, ISO/IEEE standards, certification, metrics, RACI roles, and sample artifacts. |

### Partially Implemented / Planned

- **Local On-Premise Inference (`DIAGNOSIS_PROVIDER=local`)** — REST contract is documented in [`docs/local-inference-contract.md`](docs/local-inference-contract.md) (planned FastAPI service with EfficientNet-B0 / Florence-2 / Qwen2.5-VL); no Python inference service is implemented in this repository.
- **Calibrated Diagnostic Probabilities** — `calibratedProbability` remains `null` (`UNCALIBRATED`) pending curated, plot-grouped, expert-adjudicated field datasets.
- **Live KSAMB Arrivals Integration** — `scraper/src/adapters/karnataka-board.ts` exists, but upstream KSAMB endpoints are frequently unreachable; live Agmarknet (`data.gov.in`) records currently omit arrival quantities and may lag in date.
- **Automated Play Store Updates** — GitHub Releases hosts direct APK downloads only; seamless automatic updates require Google Play distribution and the Play In-App Updates API.

---

## Technology Stack

| Layer | Technologies (Verified from Manifests) |
| :--- | :--- |
| **Android App (`app/`)** | Kotlin `2.2.10`, Jetpack Compose (`compose-bom 2024.09.00`), Material 3, Navigation Compose `2.8.9`, CameraX `1.5.0`, Room `2.7.0`, WorkManager `2.10.0`, DataStore `1.1.7`, Retrofit `2.12.0`, OkHttp `4.10.0`, Moshi `1.15.2`, Coil `2.7.0`, Credential Manager `1.5.0`, Firebase BoM `34.17.0` (Auth, Firestore, Messaging, App Check, AI) |
| **Web PWA (`src/`)** | React `18.3.1`, TypeScript `5.7.2`, Vite `6.0.7`, Tailwind CSS `3.4.17`, React Router `6.28.1`, Firebase Web SDK `11.1.0`, IndexedDB |
| **Backend API (`server/`)** | Node.js (ESM), Express `4.21.2`, TypeScript / `tsx 4.19.2`, Zod `3.24.1`, `firebase-admin 12.7.0`, `mongodb 7.10.1`, `@google/genai 3.1.0`, `axios 1.7.9`, `cors 2.8.5`, `dotenv 16.4.7` |
| **Scraper (`scraper/`)** | TypeScript, `axios`, `cheerio 1.0.0`, `commander 12.1.0`, Agmarknet (`data.gov.in`) & KSAMB adapters, Firestore + MongoDB dual writers, JSON fallback cache |
| **Testing & Eval** | Node built-in test runner (`node --import tsx --test`), Firestore rules test (`firestore.test.js`), JUnit `4.13.2`, Robolectric `4.16.1`, Compose UI Test, Coroutines Test `1.10.2`, custom evaluation harness (`eval/run-evaluation.ts`) |
| **CI/CD & Build** | Gradle `9.6.0`, AGP `9.5.1`, KSP `2.3.6`, Secrets Gradle Plugin `2.0.1`, Google Services Plugin `4.5.0`, GitHub Actions (`.github/workflows/android-release.yml`, `softprops/action-gh-release@v2`) |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        AND["Android App (Kotlin / Jetpack Compose)<br/>CameraX · Room · WorkManager · CredentialManager"]
        WEB["Web PWA (React 18 / Vite / Tailwind)<br/>IndexedDB · EN/KN i18n · Firebase Auth"]
    end

    subgraph API["Express API Server (server/src/)"]
        MW["Auth / App Check / RBAC Middleware<br/>(Firebase Admin ID Tokens)"]
        PATH["Pathology Pipeline<br/>image-validator.ts → diagnosis-provider.ts<br/>→ treatment-registry.ts → economics-engine.ts"]
        PLAN["Farm Planning & Inventory Engines<br/>cash-flow · crop-cycle · inventory · harvest · idempotency"]
        MKT["Market Discovery & Trends<br/>market-registry.ts · market-analytics.ts"]
        REL["Release & Notification Service<br/>release-service.ts (FCM Topic + Duplicate Guard)"]
    end

    subgraph Data["Dual-Database & External Services"]
        FB[("Cloud Firestore<br/>(Authoritative Admin SDK writes)")]
        MG[("MongoDB<br/>(Dual-write / Read fallback)")]
        GEM["Google Gemini Multimodal API<br/>(Server-side only)"]
        SCR["APMC Mandi Scraper<br/>(scraper/src/ → Agmarknet / KSAMB)"]
        GHR["GitHub Releases API<br/>(APK / AAB / SHA256SUMS.txt)"]
        FCM["Firebase Cloud Messaging<br/>(Topic: app_releases, opt-in)"]
    end

    AND -->|HTTPS / Retrofit| MW
    WEB -->|HTTPS / fetch| MW
    MW --> PATH
    MW --> PLAN
    MW --> MKT
    MW --> REL

    PATH --> GEM
    PATH --> FB
    PATH --> MG
    PLAN --> FB
    PLAN --> MG
    MKT --> FB
    MKT --> MG
    REL --> GHR
    REL --> FCM
    REL --> FB
    REL --> MG
    SCR --> FB
    SCR --> MG
```

### Key Persistence & Security Design
- **No inline raw images in DB:** Diagnosis documents persist SHA-256 digests, angle labels, dimensions, and metadata only.
- **Zero-trust client rules:** `firestore.rules` blocks direct client writes on authoritative collections; the Express server performs writes via `firebase-admin`.
- **Server-side secrets:** `GEMINI_API_KEY`, `MONGODB_URI`, `DATA_GOV_API_KEY`, and Firebase Admin credentials stay on the server (never prefixed with `VITE_`).
- **Dual-DB sync:** Writes target both Firestore and MongoDB in `DB_MODE=dual`. Reads hit `DB_PRIMARY_READ` and automatically fall back to the secondary DB if the primary fails or returns null.

---

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended; required for `node --test` and ESM) and **npm**
- **JDK 17** for local Windows Gradle builds (`gradle/gradle-daemon-jvm.properties` pins `toolchainVersion=17`) and **JDK 21** for running Robolectric `4.16.1` SDK 36 tests (used in CI)
- **Android SDK** (compileSdk `36`, minSdk `24`, targetSdk `36`) — for building the Android app
- **Firebase project** (`Auth`, `Firestore`, optional `App Check` & `FCM`) and/or **MongoDB Atlas / replica set** — optional for offline/in-memory development
- **Gemini API key** — required for live multimodal pathology analysis

### 1. Clone & Install Node Dependencies

```bash
git clone https://github.com/xErr0Ropx876/Tr33OfLif3.git
cd Tr33OfLif3
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your local credentials (never commit `.env`). See [Environment Variables](#environment-variables) for the complete reference.

### 3. Optional: Seed Demo Data & Backfill MongoDB

```bash
# Write local fallback cache public/mandi_data_cache.json
npm run seed:demo

# Copy existing Firestore documents into MongoDB idempotently (requires both DB creds)
npm run sync:mongo
```

### 4. Start the Full Local Stack

```bash
npm run dev
```

This runs concurrently:
- **Express API server** → `http://localhost:3001` (`npm run dev:server`)
- **Vite Web PWA** → `http://localhost:3000` (`npm run dev:client`)
- **Scheduled APMC scraper** (every 15m) (`npm run dev:scraper`)

### 5. Verify Startup

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/mandi/latest
```

### 6. Build & Run the Android App

> Place your Firebase config at `app/google-services.json` (git-ignored; required for Firebase Auth/Messaging) or provide it in CI via `GOOGLE_SERVICES_JSON_BASE64`.

Debug builds point `API_BASE_URL` to `http://10.0.2.2:3001/` (the Android Emulator's loopback to your host machine's `localhost:3001`).

```powershell
# Windows (Gradle wrapper provided as gradlew.bat)
.\gradlew.bat :app:assembleDebug
```

For a **physical Android device** connected over USB, forward the API port:

```powershell
adb reverse tcp:3001 tcp:3001
```

---

## Environment Variables

All variables below are verified directly from `.env.example`. **Never commit real credentials or prefix backend secrets with `VITE_`.**

| Variable | Purpose | Required | Example / Default |
| :--- | :--- | :---: | :--- |
| `PORT` | Express API server port | No | `3001` |
| `VITE_API_URL` | API base URL used by Web PWA | No | `http://localhost:3001` |
| `GEMINI_API_KEY` | Google Gemini API key (server-side only) | For live AI | `<your_gemini_api_key>` |
| `GEMINI_MODEL_VISION` | Multimodal pathology vision model | No | `gemini-3.6-flash` |
| `GEMINI_MODEL_LIVE` | Voice & chat farmer assistant model | No | `gemini-3.8-live` |
| `GEMINI_MODEL_CHAT` | Alias for farmer assistant model | No | `gemini-3.8-live` |
| `GEMINI_MODEL_PLANNING` | 12-month planning & preferences model | No | `gemini-3.5-flash-lite` |
| `GEMINI_MODEL_FALLBACK` | Fallback chain model | No | `gemini-3.5-flash-lite` |
| `DIAGNOSIS_PROVIDER` | Pathology provider (`gemini` or planned `local`) | No | `gemini` |
| `LOCAL_INFERENCE_URL` | URL for future local inference microservice | No | `http://localhost:8000` |
| `VITE_FIREBASE_API_KEY` | Public Firebase Web API key | For Web Auth | `<firebase_web_api_key>` |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain | For Web Auth | `<project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID (Web) | For Web Auth | `<project_id>` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket (Web) | No | `<project>.appspot.com` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase sender ID (Web) | No | `<sender_id>` |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID | For Web Auth | `1:<id>:web:<hash>` |
| `FIREBASE_PROJECT_ID` | Firebase Admin project ID | For Firestore | `<project_id>` |
| `FIREBASE_CLIENT_EMAIL` | Service account email (server) | For Firestore | `<sa>@<project>.iam.gserviceaccount.com` |
| `FIREBASE_PRIVATE_KEY` | Service account private key (server) | For Firestore | `<pem_private_key>` |
| `FIREBASE_SERVICE_ACCOUNT` | Inline JSON service account (alternative) | For Firestore | `<json_string>` |
| `DATA_GOV_API_KEY` | Agmarknet `data.gov.in` API key | For live scrape | `<data_gov_api_key>` |
| `SCRAPER_RATE_LIMIT_MS` | Delay between scraper requests (ms) | No | `1000` |
| `MONGODB_URI` | MongoDB Atlas / replica set URI (server only) | For MongoDB | `mongodb+srv://<user>:<pass>@<cluster>/` |
| `MONGODB_DB_NAME` | MongoDB database name | No | `tree_of_life_krishi` |
| `DB_MODE` | Active DB strategy (`firebase` \| `mongo` \| `dual`) | No | `dual` |
| `DB_PRIMARY_READ` | Primary read DB (`firebase` \| `mongo`) | No | `firebase` |
| `DB_DUAL_WRITE_STRICT` | Fail request if secondary write fails (`true`/`false`) | No | `false` |
| `GITHUB_RELEASES_API_URL` | Fallback release metadata API endpoint | No | `https://api.github.com/repos/xErr0Ropx876/Tr33OfLif3/releases/latest` |
| `FCM_RELEASE_TOPIC` | FCM topic for opted-in release alerts | No | `app_releases` |
| `SEND_RELEASE_NOTIFICATION` | Safety guard — must be `"true"` to send live FCM | No | `false` |

---

## Usage

### Common npm Scripts

```bash
npm run dev              # Run API (:3001), Web PWA (:3000), and 15m scraper together
npm run dev:server       # Express API only
npm run dev:client       # Vite Web PWA only
npm run dev:scraper      # Scheduled APMC scraper (15m interval)
npm run scrape:live      # Scheduled APMC scraper (5m interval)
npm run scrape           # Single CLI scraper run (scraper/src/cli.ts)
npm run capture-fixture  # Capture scraper fixture data
npm run seed:demo        # Generate public/mandi_data_cache.json
npm run sync:mongo       # Idempotent Firestore -> MongoDB backfill
npm run set-expert       # Assign expert RBAC custom claims (scripts/set-expert.ts)
npm run eval             # Run evaluation harness (eval/run-evaluation.ts)
npm run preview          # Preview built Web PWA on :3000
```

### Release Notification Dry-Run (Safe Default)

```bash
npx tsx scripts/send-release-notification.ts --tag v1.0.0 --version-code 1
```

Real sends require both `--send` and `SEND_RELEASE_NOTIFICATION=true`, and are deduplicated by `versionCode_tagName`.

### Checking Nearby APMC Markets & Trends

```bash
# By manual district / taluk / village
curl "http://localhost:3001/api/mandi/nearby?district=Haveri&radiusKm=75"

# By WGS84 coordinates
curl "http://localhost:3001/api/mandi/nearby?lat=14.795&lng=75.405&radiusKm=100"

# Historical crop & arrival trends for a market
curl "http://localhost:3001/api/mandi/markets/haveri/trends?days=30"
```

---

## API Reference

All routes below are verified from `server/src/server.ts`. Protected routes require a Firebase ID token (`Authorization: Bearer <id_token>`) and respect App Check when configured.

### Diagnostics, OCR & Assistant

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/diagnose` | Auth + Rate Limit | Two-stage plant pathology analysis (`X-Idempotency-Key` supported) |
| `POST` | `/api/diagnose/follow-up` | Auth + Rate Limit | Longitudinal follow-up comparison against `priorDiagnosisId` |
| `GET` | `/api/diagnoses/history` | Auth | Farmer's stored diagnosis history |
| `GET` | `/api/diagnoses/:id` | Auth | Single diagnosis record (ownership enforced) |
| `POST` | `/api/ocr-seed-tag` | Auth | Seed packet label OCR extraction |
| `POST` | `/api/assistant` | Auth | Bilingual Krishi assistant interaction |
| `POST` | `/api/report/generate` | Auth | Generate structured farm report |

### Farm Planning, Cash Flow & Inventory

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/plan/current` | Auth | Active 12-month farm plan |
| `GET` | `/api/plan/template` | Auth | Starter plan template |
| `GET` | `/api/plan/history` | Auth | Versioned plan history |
| `GET` | `/api/plan/:planId` | Auth | Retrieve a specific plan version |
| `POST` | `/api/plan/generate` | Auth | Generate a new farm plan |
| `POST` | `/api/plan/merge` | Auth | Merge plan changes idempotently |
| `POST` | `/api/plan/scenarios/preview` | Auth | Preview what-if scenario without committing |
| `POST` | `/api/plan/scenarios/apply` | Auth | Apply selected scenario |
| `POST` | `/api/plan/expenses/upsert` | Auth | Add/update expense line item |
| `POST` | `/api/plan/sales` | Auth | Record harvest sale |
| `POST` | `/api/plan/receivables/settle` | Auth | Settle outstanding receivable |
| `POST` | `/api/plan/payables/settle` | Auth | Settle outstanding payable |
| `POST` | `/api/plan/inventory/purchase` | Auth | Record input batch purchase |
| `POST` | `/api/plan/inventory/consume` | Auth | Consume input batch stock |
| `POST` | `/api/plan/inventory/write-off` | Auth | Write off spoiled/expired stock |
| `POST` | `/api/plan/actuals` | Auth | Record actual farm outcomes |

### Reference, Expert Portal & Governance

| Method | Endpoint | Auth / Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/reference/haveri-taluks` | Public | Haveri taluk reference list |
| `GET` | `/api/reference/all` | Public | Verified treatments, candidate treatments, and crop varieties |
| `POST` | `/api/admin/treatments/:id/verify` | `TREATMENT_APPROVER` / `ADMIN` | Approve/reject treatment record with audit log |
| `GET` | `/api/expert/cases` | Auth | Retrieve expert escalation queue |
| `POST` | `/api/expert/submit` | Auth | Escalate a diagnosis case (consent required) |
| `POST` | `/api/expert/verdict` | `EXPERT_REVIEW` | Submit expert clinical verdict with audit log |

### APMC Mandi, Alerts & Operations

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/mandi/locations` | Rate-limited | Supported districts, taluks, villages, and market registry |
| `GET` | `/api/mandi/nearby` | Rate-limited | Distance-sorted APMCs by `lat`/`lng` or manual area + `radiusKm` |
| `GET` | `/api/mandi/markets/:marketId/trends` | Rate-limited | Historical crop price & frequency trends (`days` or `startDate`/`endDate`) |
| `GET` | `/api/mandi/latest` | Public | Latest APMC snapshot + freshness classification |
| `GET` | `/api/alerts/:district` | Public | District weather, pest, price, and advisory alerts |
| `GET` | `/api/ops/stats` | Public | Operational telemetry and DB connectivity stats |
| `GET` | `/` , `/api/health` | Public | Service health check (Firebase + MongoDB status) |

### App Releases, Notifications & User Privacy

| Method | Endpoint | Auth / Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/app-release/latest` | Public | Latest release metadata + optional update evaluation (`currentVersionCode`, `currentVersionName`, `deviceSdk`, `refresh`) |
| `POST` | `/api/app-release/notifications/register` | Auth | Register/refresh opted-in FCM device token |
| `DELETE` | `/api/app-release/notifications/token` | Auth | Opt out and delete stored FCM token(s) |
| `POST` | `/api/admin/app-release/publish` | `ADMIN` | Publish release metadata (dry-run notifications by default) |
| `GET` | `/api/user/export` | Auth | Export all user-owned data across active DB(s) |
| `DELETE` | `/api/user/delete` | Auth | Delete all user-owned records across active DB(s) |

---

## Project Structure

```text
tree-of-life/
├── .github/workflows/
│   └── android-release.yml          # Tag-triggered signed APK/AAB release pipeline
├── app/                             # Native Android app (Kotlin / Jetpack Compose)
│   ├── build.gradle.kts
│   └── src/
│       ├── main/java/com/example/
│       │   ├── MainActivity.kt      # Navigation host + startup update notice dialog
│       │   ├── data/                # FarmRepository, Room DB, Retrofit, FCM, AppUpdateChecker
│       │   ├── ui/                  # Compose screens, components & retro theme
│       │   └── util/                # AppCheckUtil
│       └── test/java/com/example/   # JUnit & Robolectric unit/UI tests
├── src/                             # React 18 + Vite Web PWA
│   ├── i18n/                        # English (en.json) & Kannada (kn.json) bundles
│   ├── lib/                         # apiClient, firebase, money (BigInt), offlineStore
│   ├── pages/                       # 16 PWA screens including Market, Plan, Expert, Ops
│   └── tests/                       # Web unit tests
├── server/                          # Express + TypeScript backend API
│   ├── src/                         # Pathology, planning, market, dual-DB, release services
│   └── tests/                       # 9 Node test suites + helpers
├── scraper/                         # Karnataka APMC scraper & dual-DB writers
│   └── src/adapters/                # Agmarknet & KSAMB adapters
├── scripts/                         # seed-demo, sync-firebase-to-mongo, set-expert, release notify
├── eval/                            # GOVERNANCE.md, dataset manifest & evaluation runner
├── docs/                            # Additional engineering documentation
│   ├── ALERTS_SYSTEM.md
│   ├── ANDROID_LOCAL_NETWORK_SETUP.md
│   ├── ANDROID_RELEASE_AND_UPDATES.md
│   ├── MARKET_DISCOVERY_AND_TRENDS.md
│   └── local-inference-contract.md
├── SQA_Framework/                   # Academic & practical SQA reference (8 modules)
├── firestore.rules                  # Zero-trust Firestore security rules
├── firestore.indexes.json           # Composite Firestore indexes
├── firestore.test.js                # Firestore rules tests
├── ASSUMPTIONS.md                   # Domain & data-source assumptions
├── gradle/libs.versions.toml        # Android dependency version catalog
├── gradle.properties                # Android release version & metadata URL config
└── package.json                     # Node workspace scripts & dependencies
```

---

## Testing & Verification

```bash
# Node backend + Web PWA test suites
npm test

# Firestore security rules test
npm run test:rules

# Evaluation benchmark harness
npm run eval

# Web PWA production build
npx vite build

# Android unit tests (JDK 21 required for Robolectric 4.16.1 SDK 36)
.\gradlew.bat :app:testDebugUnitTest
```

### Verification Notes (Last Executed in This Session)
- `npm test`: **50 / 50 passed** across 14 suites (including pathology pipeline, dual MongoDB + Firestore store, governance/economics, inventory idempotency, market discovery & trends, planning engine, release updates, security follow-up, and Web PWA tests).
- `server/tests/release-updates.test.ts`: **6 / 6 passed** after fixing bold markdown `Version Code` parsing in `server/src/release-service.ts`.
- Android `:app:testDebugUnitTest`: **Passed in GitHub Actions** run `52902090786` on JDK 21 (all unit & Robolectric SDK 36 tests); local Windows `AppUpdateCheckerTest` also passed (`BUILD SUCCESSFUL`).
- **Known pre-existing issue:** `npm run build` (`tsc -b && vite build`) reports pre-existing Zod inference mismatches in `server/src/server.ts` and `server/tests/planning-engine.test.ts`; `npx vite build` builds the Web PWA cleanly.

---

## Android Releases & Updates

Signed releases are published automatically via [`.github/workflows/android-release.yml`](.github/workflows/android-release.yml) whenever a semver tag (`v*.*.*`) is pushed to GitHub.

- **Latest release:** [Tree of Life v1.0.0](https://github.com/xErr0Ropx876/Tr33OfLif3/releases/tag/v1.0.0) (`tree-of-life-v1.0.0.apk`, `tree-of-life-v1.0.0.aab`, `SHA256SUMS.txt`).
- **Important limitation:** Installing an APK from GitHub Releases requires user action and may prompt Android to allow **"Install unknown apps"** for your browser. It is **not** an automatic Google Play Store update. For seamless automatic updates, distribute the signed `.aab` via Google Play with the **Play In-App Updates API**.
- **Full guide (secrets, signing, version bumps, FCM opt-in/out & troubleshooting):** [`docs/ANDROID_RELEASE_AND_UPDATES.md`](docs/ANDROID_RELEASE_AND_UPDATES.md).

---

## Data Governance, Security & Limitations

- **Consent separation:** Clinical expert escalation consent (`consentGiven`) and research/evaluation dataset consent (`evaluationConsent`) are strictly separate; evaluation consent defaults to `false`. See [`eval/GOVERNANCE.md`](eval/GOVERNANCE.md).
- **Farmer data deletion & export:** `GET /api/user/export` and `DELETE /api/user/delete` cover user profile, plans, inventory, diagnoses, follow-ups, and idempotency records across active DBs.
- **No committed signing/API secrets:** `.env`, `*.jks`, `*.keystore`, `android-release-secrets.local.*`, `serviceAccountKey.json`, and `app/google-services.json` are git-ignored.
- **Deployment configs:** No `Dockerfile`, `docker-compose.yml`, `firebase.json`, or `.firebaserc` files are currently present in this repository. Production hosting requires pointing `API_BASE_URL` and `RELEASE_METADATA_URL` to your deployed HTTPS backend.
- **Mandi source limitations:** See [`docs/MARKET_DISCOVERY_AND_TRENDS.md`](docs/MARKET_DISCOVERY_AND_TRENDS.md) and [`ASSUMPTIONS.md`](ASSUMPTIONS.md) for coordinate matching (OpenStreetMap / GeoNames WGS84 town centroids), straight-line Haversine distance disclaimers, and Agmarknet arrival-field availability.

---

## Roadmap

Based on existing contracts, documentation, and open gaps in the repository:

- [x] Two-stage crop pathology pipeline with honest `UNCALIBRATED` & `AI_DIAGNOSIS_UNAVAILABLE` states
- [x] Dual-database persistence layer (Cloud Firestore + MongoDB)
- [x] Nearby APMC discovery and arrival-honest crop trend analytics (Web + Android)
- [x] Signed GitHub Releases CI/CD pipeline (`v1.0.0` published) + in-app update notices + opt-in FCM support
- [x] SQA documentation framework (`SQA_Framework/`)
- [ ] Resolve pre-existing TypeScript/Zod inference errors in `server/src/server.ts` and `server/tests/planning-engine.test.ts` so `npm run build` exits cleanly
- [ ] Curate plot-grouped, expert-adjudicated dataset to replace `UNCALIBRATED` model scores
- [ ] Implement optional local on-premise inference microservice matching [`docs/local-inference-contract.md`](docs/local-inference-contract.md)
- [ ] Add live KSAMB / arrival-quantity data adapter where upstream access permits
- [ ] Optional Google Play Console distribution using the generated `.aab` and Play In-App Updates API
- [ ] Add a formal open-source `LICENSE` file and `CONTRIBUTING.md`

---

## Contributing

No `CONTRIBUTING.md` file is present yet; standard GitHub pull request workflow applies:

1. Fork the repository (`https://github.com/xErr0Ropx876/Tr33OfLif3`).
2. Create a feature branch (`git checkout -b feat/your-change`).
3. Make focused changes without committing secrets (`.env`, keystores, `google-services.json`, or service accounts).
4. Run relevant checks (`npm test`, and Android unit tests if touching `app/`).
5. Open a Pull Request describing what changed and how you verified it.

---

## License

No `LICENSE` or `LICENSE.md` file was found in this repository (`package.json` marks the project `"private": true` without a `license` field). Please contact the repository maintainer before redistributing or reusing this code.

---

## Acknowledgements

- [othneildrew/Best-README-Template](https://github.com/othneildrew/Best-README-Template) — Structural and presentation reference for this README
- [Google Gemini API (`@google/genai`)](https://ai.google.dev/) — Multimodal crop pathology & bilingual assistant capabilities
- [Firebase](https://firebase.google.com/) — Authentication, Cloud Firestore, App Check, and Cloud Messaging
- [MongoDB Node.js Driver](https://www.mongodb.com/docs/drivers/node/) — Dual-database persistence layer
- [Open Data Government India / Agmarknet](https://data.gov.in/) — Public mandi price records
- [OpenStreetMap](https://www.openstreetmap.org/) / [GeoNames](https://www.geonames.org/) — Reference WGS84 coordinates for Karnataka APMC towns and area centers
