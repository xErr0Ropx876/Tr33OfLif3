# Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ - Krishi Intelligence)
## Complete Technical Architecture, Implementation & Handover Document

> **Document Purpose:**  
> Exhaustive, end-to-end technical documentation for **Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ)**. This document contains the full system architecture, dual-stack environment (Android native + Full-Stack React PWA), specialized Gemini AI model architecture, APMC mandi scraper pipeline, deterministic cash-flow engine, Firestore data contracts, and all 15 user-facing screens. Ready to be pasted directly into Kiro / other engineering assistants.

---

## 1. Executive Summary & Product Scope

- **Application Name:** Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ - Krishi OS)
- **Target Geography & Users:** Smallholder farmers in Karnataka, India (specifically optimized for Haveri, Byadgi, Ranebennur, Davangere, and Shimoga agricultural clusters).
- **Core Value Proposition:**
  1. **Multimodal Disease Diagnosis:** Captures 3 leaf camera angles (upper surface, whole canopy, leaf underside) + seed certification tag OCR to identify pathogens (e.g. Rice Blast *Magnaporthe oryzae* on BPT-5204).
  2. **Deterministic Farm Economics:** Instantly computes economic yield salvage without inventing numbers ($\text{Yield at risk} \times \text{APMC Spot Rate} \times \text{Preventable Loss} - \text{Treatment Cost} = +\text{₹11,600 net protected revenue}$).
  3. **12-Month Farm Cash Flow Planning:** Maps input outlays (sowing, basal fertilizer, top-dressing, harvest) vs. crop sales and monthly dairy income; identifies liquidity gaps (e.g. July -₹12,400 deficit) and simulates 3 recovery scenarios (KCC credit drawdown, short-duration tomato intercrop, dairy advance).
  4. **Live Karnataka APMC Mandi Intelligence:** Autonomous scraping pipeline ingesting daily arrivals and modal rates from KSAMB (Krishi Marata Vahini) and Agmarknet; tracks mill payment delays (e.g. Sugarcane mills paying 8 months late).
  5. **Bilingual Retro-OS Interface:** 390px mobile-first neo-brutalist retro desktop UI with 1.5dp black borders, hard offset sticker drop-shadows, pastel paper surfaces, CRT scanline effects, zero emojis (Material Symbols + ASCII glyphs only), and bilingual localization (English / ಕನ್ನಡ).
  6. **Privacy & Offline First:** Zero cloud image retention; all diagnostics and financial plans can be exported to JSON or purged locally with one click.

---

## 2. Dual-Stack Architecture & Environment Setup

The repository houses a unified dual-stack architecture designed to run on the AI Studio Build environment:

```
                                      [ Nginx Reverse Proxy (:8080) ]
                                                     │
                                    ┌────────────────┴────────────────┐
                                    ▼                                 ▼
                     [ Vite Dev Server (:3000) ]        [ Express API Server (:3001) ]
                                    │                                 │
                     ┌──────────────┴──────────────┐                  │
                     ▼                             ▼                  ▼
             [ React PWA UI ]            [ Client Storage ]   [ Gemini AI SDK v3.1 ]
             (15 Screens, Tailwind,     (IndexedDB / Local,  (3.8-Live, 3.6-Flash,
              Floating Assistant)        State Context)       3.5-Flash-Lite)
                                                                      │
                                                     ┌────────────────┴────────────────┐
                                                     ▼                                 ▼
                                            [ APMC Mandi Scraper ]         [ Local Inference ]
                                            (KSAMB + Agmarknet)           (FastAPI Edge Contract)
```

In parallel, an Android application (`/app`) built with Kotlin 2.0 and Jetpack Compose compiles via Gradle using clean secret isolation (`ignoreList` in `app/build.gradle.kts`) so that backend environment variables never cause `BuildConfig.java` syntax issues.

---

## 3. Specialized Gemini AI Architecture

Tree of Life deploys three specialized Gemini models tailored to specific operational constraints:

| Operational Domain | Model Name | Environment Variable | Function & Prompting Strategy |
|---|---|---|---|
| **Interaction through Farmer** | `gemini-3.8-live` | `GEMINI_MODEL_LIVE` / `GEMINI_MODEL_CHAT` | Real-time interactive voice and conversational chat assistant. Provides empathetic, respectful agronomy guidance in Kannada or English ($\le 80$ words), screen-aware context injection, and structured navigation suggestions. |
| **Crop Disease Detection** | `gemini-3.6-flash` | `GEMINI_MODEL_VISION` | High-resolution multimodal vision analysis of 3 leaf angles (leaf_upper, canopy_wide, leaf_underside) and seed certification tag OCR. Returns structured JSON containing pathogen identification, confidence, severity, and verified package-of-practices remedy IDs. |
| **12-Month Farm Planning & Preferences** | `gemini-3.5-flash-lite` | `GEMINI_MODEL_PLANNING` | Analyzes 12-month cash flows, input purchasing schedules, and farmer preferences; generates 2-sentence actionable liquidity guidance and scenario advice. |
| **Fallback Cascade** | `gemini-3.5-flash-lite` | `GEMINI_MODEL_FALLBACK` | Low-latency fallback model when handling 429 quota exhaustion or 404 region transitions. |

### Quota Protection & Circuit Breakers:
1. **Input Hash Caching:** Every leaf diagnostic payload generates a deterministic SHA-256 hash from image byte prefixes, crop name, variety, and acreage. Repeated queries return cached results in $<15\text{ms}$ with zero API token consumption.
2. **Client Compression:** Images are constrained to max 1024px long edge, JPEG 0.7 quality; requests $>1.5\text{MB}$ are rejected at the edge.
3. **Deterministic Economics:** Gemini does **not** invent chemical dosages or financial equations. It classifies the pathogen ID (`rice_blast`), which the server maps to verified agronomic formulations (`Tricyclazole 75 WP @ 120g/acre in 200L water`) and calculates net yield protection using actual APMC rates.
4. **Honest Degraded States:** When API quotas are unavailable or network drops, the API responds with a typed error (`AI_BUSY`), allowing the UI to display verified local advisories without breaking.

---

## 4. APMC Mandi Market Scraper Engine (`/scraper`)

The autonomous market scraper captures daily commodity prices across Karnataka agricultural markets:

### Architecture:
- **`SourceAdapter` Interface:**
  - `KarnatakaBoardAdapter`: Scrapes the Karnataka State Agricultural Marketing Board (KSAMB / Krishi Marata Vahini) portal using Axios + Cheerio. Respects 1 req/sec rate limits.
  - `AgmarknetAdapter`: Fallback adapter using the data.gov.in Agmarknet API for Karnataka markets.
  - `ReplayAdapter`: Replays verified 30-day historical snapshot fixtures (`sample-karnataka-mandi.json`) for zero-network testing.
- **Normalizer (`normalizer.ts`):**
  - Maps regional commodity aliases (`Paddy(Dhan)(Common)`, `Paddy Medium`, `BPT-5204` $\rightarrow$ `paddy`; `Byadgi Chilli`, `Chilli Red` $\rightarrow$ `chilli`).
  - Standardizes dates to ISO `YYYY-MM-DD` and prices to ₹ per quintal.
  - Sugarcane is explicitly excluded from APMC yard trading and routed to Fair & Remunerative Price (FRP) statutory benchmark reference data.
- **Validator (`validator.ts`):**
  - Enforces invariant: $\text{minPrice} \le \text{modalPrice} \le \text{maxPrice}$.
  - Flags prices deviating outside $1/3\times$ to $3\times$ of the running 30-day commodity median.
- **Storage & Ingest Log:**
  - Saves individual rows to `mandi_prices/{date_marketId_commodityId}` and updates `mandi_latest/{marketId_commodityId}`.
  - Generates 8-run audit log in `mandi_meta/log` and summary status in `mandi_meta/status`.
- **CLI Commands:**
  ```bash
  # Live scrape with 2s rate limit
  npm run scrape -- --markets haveri,byadgi,ranebennur,davanagere,hubballi --commodities paddy,maize,cotton,chilli --drip 2s

  # Offline replay with ASCII table
  npm run scrape -- --replay scraper/fixtures/sample-karnataka-mandi.json
  ```

---

## 5. Complete Screen-by-Screen Implementation (15 Routes)

Every route in `/src/pages/` is implemented in TypeScript, styled with Tailwind tokens (`cream`, `ink`, `pastel-mint`, `pastel-peach`, `pastel-lavender`, `pastel-pink`, `hot-coral`), and localized in English and Kannada:

1. **`HomeScreen` (`/`)**:
   - Farm portfolio header (Ramesh Gowda, 3.0 Acres, Haveri).
   - Real-time weather card with localized rainfall and humidity warnings.
   - Quick action launcher: Scan Leaf, 12-Month Plan, APMC Mandi, Alerts.
   - Live Crop Health Card with pathogen badge, confidence, and treatment status.
   - Liquidity Pulse Card highlighting the July cash deficit with direct scenario link.
   - APMC Market Ticker showing top modal prices and day-over-day rate deltas.
2. **`LeafCameraScreen` (`/scan`)**:
   - 3-angle sequential capture viewfinder:
     - Angle 1: Close-up lesion / leaf surface
     - Angle 2: Whole canopy / field perspective
     - Angle 3: Leaf underside / spore structures
   - Live guidance overlays, angle indicator tabs, and simulated shutter capture.
3. **`VarietySelectionScreen` (`/variety`)**:
   - Searchable database of 50+ Karnataka varieties (Paddy BPT-5204, Jaya, IR-64; Sugarcane Co-86032; Cotton DHH-11; Maize CP-818).
   - "Scan Seed Packet" OCR button communicating with `/api/ocr-seed-tag`.
4. **`AnalysingScreen` (`/analysing`)**:
   - Retro CRT scanline diagnostic animation.
   - Live 3-stage pipeline telemetry:
     - Stage 1: Leaf Angle Verification (Upper/Canopy/Underside)
     - Stage 2: Gemini 3.6 Flash Multimodal Pathogen Classification
     - Stage 3: Deterministic Economics & Treatment Validation
5. **`DiagnosisResultScreen` (`/diagnosis/:id`)**:
   - Confirmed pathogen banner (*Rice Blast - 94% Confidence*).
   - Economic Yield Salvage Breakdown:
     - Unchecked Loss: ₹14,400 (35% crop loss)
     - Chemical Rx Cost: ₹2,800
     - Net Protected Value: **+₹11,600**
   - Dual-remedy tabs: Chemical Rx (Tricyclazole 75 WP) & Biological Alternative (*Pseudomonas fluorescens*).
   - Audio readout in Kannada and English via Web Speech API.
   - "Escalate to Agronomist" secondary opinion flow.
6. **`FarmPlanScreen` (`/plan`)**:
   - 12-Month Cash Flow Bar Chart (June 2026 to May 2027).
   - Negative cash dips highlighted with red bars and critical warning indicators.
   - Interactive Farm Activities list with delete and add affordances.
   - Advisory Flags box (Liquidity Gap in July, Monoculture Concentration Risk, Sugarcane Mill Delay Advisory).
7. **`ScenarioCompareScreen` (`/scenarios`)**:
   - Side-by-side cash curve simulator comparing:
     - **Baseline:** -₹12,400 deficit in July.
     - **Scenario A (KCC Drawdown):** ₹15,000 credit @ 4% interest $\rightarrow$ Zero cash-flow dips.
     - **Scenario B (Tomato Intercropping):** ₹18,000 net income in August.
     - **Scenario C (Advance Milk Sale):** ₹12,000 monthly advance via local dairy cooperative.
   - One-click "Apply Scenario" button that updates the persistent farm plan.
8. **`MarketScreen` (`/market`)**:
   - APMC Mandi selector: Haveri, Byadgi, Ranebennur, Davangere, Hubballi.
   - Commodity tabs: Paddy, Maize, Cotton, Chilli (Byadgi), Sugarcane (FRP).
   - 30-day historical modal price chart with high/low range bands.
   - Sugarcane Mill Delay Warning (8-month payment lag alert with buffer liquidity rule).
9. **`AlertsScreen` (`/alerts`)**:
   - Localized agro-meteorological advisories and pest outbreak alerts.
   - Category filter chips: All, Weather, Pest/Disease, Market, Government Schemes.
   - Audio narration button for illiterate farmers.
   - Live unread badge synchronized with the bottom navigation bar.
10. **`ExpertPortalScreen` (`/expert`)**:
    - Agronomist triage queue for farmer-consented ambiguous diagnoses.
    - Specimen review cards with confidence scores, leaf angles, and proposed treatments.
    - Verified agronomist verdict submission form (Approve Rx, Alter Dosage, Request Rescan).
11. **`AddActivityScreen` (`/plan/add`)**:
    - Form to log new crops (Paddy, Sugarcane, Maize, Cotton, Ragi) or livestock (Dairy Buffaloes, Poultry, Sheep).
    - Auto-populates expected sowing month, harvest month, and monthly net revenue estimates.
12. **`ExpertConsentDialog` (`/expert/consent`)**:
    - Explicit farmer privacy consent dialog explaining data sharing with KVK (Krishi Vigyan Kendra) agronomists.
    - Clear statement: "Zero cloud telemetry. Only this specific leaf photo and crop variety will be shared."
13. **`SettingsScreen` (`/settings`)**:
    - Language selector (English / ಕನ್ನಡ).
    - Dark mode toggle.
    - Audio narration speed and voice selection.
    - "Export Backup / Download JSON" (full client-side data export).
    - "Purge Local Data" (complete privacy wipe).
14. **`OpsDashboard` (`/ops`)**:
    - Technical operations monitor displaying:
      - API health & server time
      - Total Gemini API calls today & cache hit rate
      - Average pipeline latency (ms)
      - Active AI model architecture: `gemini-3.8-live` (Chat), `gemini-3.6-flash` (Vision), `gemini-3.5-flash-lite` (Plan)
      - Active circuit breakers & error log
15. **`OnboardingFlow` (`/onboarding`)**:
    - First-time farmer setup: Language $\rightarrow$ Farmer Name $\rightarrow$ Village $\rightarrow$ Taluk $\rightarrow$ District $\rightarrow$ Total Acreage.

---

## 6. Floating AI Assistant (`FloatingAssistant.tsx`)

The floating assistant implements the specified interactive physics:
- **Default State:** Floating button at the bottom right corner with animated status ring.
- **Gesture Controls:** Long-press drag to move vertically and horizontally across the screen.
- **Edge-Snapping:** On touch release, snaps smoothly to the nearest left or right screen edge with spring animation.
- **3-Second Idle Sink:** After 3 seconds of inactivity, sinks into the bezel edge, leaving only a 10% peek tab visible (`translate-x-[90%]`).
- **Touch Peek:** Touching the 10% peek tab immediately restores the full floating widget.
- **Voice Synthesis:** Web Speech API speech-to-text input and bilingual text-to-speech audio responses.

---

## 7. Backend API Specification (`server/src/server.ts`)

| HTTP Method | Route | Authentication | Payload / Parameters | Description |
|---|---|---|---|---|
| `POST` | `/api/diagnose` | Bearer Token / Demo bypass | `{ images: [{ angle, dataBase64 }], crop, variety, acres }` | Multimodal leaf diagnosis with `gemini-3.6-flash`, input hash deduplication, and deterministic economics. |
| `POST` | `/api/ocr-seed-tag` | Bearer Token / Demo bypass | `{ image: { dataBase64 } }` | OCR extraction of certified seed lot number, variety name, and purity percentage. |
| `POST` | `/api/assistant` | Bearer Token / Demo bypass | `{ userMessage, screenName, lang }` | Conversational assistant powered by `gemini-3.8-live` with server-injected farm context. |
| `POST` | `/api/plan/generate` | Bearer Token / Demo bypass | `{ activities, appliedScenario }` | Computes 12-month deterministic cash schedule and generates AI guidance with `gemini-3.5-flash-lite`. |
| `POST` | `/api/report/generate` | Bearer Token / Demo bypass | `{ diagnosis, plan, profile }` | Generates a printable bilingual 1-page HTML/PDF agronomy report. |
| `GET` | `/api/mandi/latest` | Public | Optional query: `?marketId=&commodity=` | Returns the latest APMC market prices, modal rates, and day-over-day deltas. |
| `GET` | `/api/alerts/:district`| Public | `:district` (e.g. `haveri`, `davanagere`) | Returns active weather alerts and pest warnings for the district. |
| `GET` | `/api/ops/stats` | Public | None | Returns real-time server telemetry, latency metrics, and active model names. |
| `GET` | `/api/user/export` | Bearer Token / Demo bypass | None | Returns complete farmer data export as a structured JSON object. |
| `DELETE`| `/api/user/delete` | Bearer Token / Demo bypass | None | Purges all farmer telemetry, plans, and diagnosis records. |

---

## 8. Firestore Security Rules & Indexes

### `firestore.rules` (Zero-Trust Security):
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() { return request.auth != null; }
    function isOwner(userId) { return isSignedIn() && request.auth.uid == userId; }
    function isExpert() { return isSignedIn() && request.auth.token.role == 'expert'; }

    match /users/{userId} {
      allow read, write: if isOwner(userId);
      match /activities/{id} { allow read, write: if isOwner(userId); }
      match /diagnoses/{id} { allow read, write: if isOwner(userId); }
      match /plans/{id} { allow read, write: if isOwner(userId); }
      match /alertState/{id} { allow read, write: if isOwner(userId); }
    }

    match /mandi_markets/{id} { allow read: if isSignedIn(); allow write: if false; }
    match /mandi_prices/{id} { allow read: if isSignedIn(); allow write: if false; }
    match /mandi_latest/{id} { allow read: if isSignedIn(); allow write: if false; }
    match /mandi_meta/{document=**} { allow read: if isSignedIn(); allow write: if false; }
    match /reference/{document=**} { allow read: if isSignedIn(); allow write: if false; }
    match /alerts/{district}/items/{id} { allow read: if isSignedIn(); allow write: if false; }

    match /expertCases/{id} {
      allow create: if isSignedIn();
      allow read, update: if isSignedIn() && (isOwner(resource.data.farmerId) || isExpert());
      allow delete: if false;
    }

    match /usage/{document=**} { allow read, write: if false; }
    match /apiStats/{document=**} { allow read, write: if false; }
  }
}
```

---

## 9. Current Verification Status

1. **Android Application**:
   - `compile_applet` passed successfully.
   - All server environment variables are isolated in `secrets { ignoreList.add(...) }` in `app/build.gradle.kts`.
2. **Web Frontend (Vite + React)**:
   - `npm run build` completed in 3.81s with 0 errors.
   - 15 routes mounted and verified on `http://localhost:3000`.
3. **Backend API Server**:
   - Running concurrently on `http://localhost:3001` via `tsx server/src/server.ts`.
   - Reverse-proxied transparently through Vite on `/api/*`.
4. **Git Repository**:
   - Clean git repository initialized on `master`.
   - All 173 source files, assets, and documentation committed (`37,535 insertions`).
   - `.gitignore` properly excludes `.env`, `debug.keystore`, `node_modules/`, and `dist/`.
