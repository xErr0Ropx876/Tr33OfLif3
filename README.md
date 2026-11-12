# Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ)
### Full-Stack Precision Agronomy & APMC Mandi Intelligence PWA

A mobile-first, neo-brutalist Progressive Web App engineered for smallholder farmers across Karnataka (Haveri, Davanagere, Shivamogga). Tree of Life bridges optical foliar disease classification, deterministic economic loss forecasting, regional APMC mandi spot prices, and 12-month farm cash liquidity modeling.

---

## Architecture Overview

```
                                 [ EVALUATOR BROWSER / PWA (Port 3000) ]
                                                   |
                             +---------------------+---------------------+
                             |                                           |
                   [ React 18 + Vite SPA ]                     [ Floating AI Assistant ]
                   - 13 Neo-Brutalist Screens                  - Long-press drag & edge snap
                   - Responsive 390px Mobile Frame             - 3-second idle sink (10% peek)
                   - Full EN / ಕನ್ನಡ (kn-IN) i18n              - Native Web Speech Voice
                             |                                           |
                             +---------------------+---------------------+
                                                   | (Proxied /api)
                                                   v
                                     [ Express API Server (Port 3001) ]
                                                   |
           +-----------------------+---------------+-----------------------+
           |                       |                                       |
    [ Gemini Vision / Chat ]   [ Deterministic Engine ]           [ Firebase Admin SDK ]
    - 3-Angle Foliar Lesion    - Yield at Risk Formula            - User Profile / Activities
    - ResponseSchema / Zod     - Net Protected Calculation        - Diagnoses / Cash Plans
    - Input Hash Quota Cache   - 12-Mo Cash Flow Pulse            - Firestore Zero-Trust Rules
           |                       |                                       |
           +-----------------------+---------------+-----------------------+
                                                   |
                                     [ Karnataka APMC Mandi Scraper ]
                                     - Primary: Krishi Marata Vahini (KSAMB)
                                     - Fallback: Agmarknet (data.gov.in)
                                     - Replay: /scraper/fixtures/*.json
                                     - CLI: npm run scrape -- --drip 2s
```

---

## Quick Start (Running the Evaluation Demo)

### 1. Install Dependencies
```bash
npm install
```

### 2. Pre-Seed Demo Data (Instant Readiness)
Populates 30 days of historical APMC prices, latest rates, regional alerts, and the demo farmer profile (**Ramesh Gowda**, Haveri, 3 acres):
```bash
npm run seed:demo
```

### 3. Run the Live Ingest Scraper with Realtime Drip
Executes the APMC mandi scraper. Supplying `--drip 2s` writes records one market at a time with a 2-second delay, visibly triggering the 1-second `hot-coral` highlight flash and updating top rates live in the app:
```bash
npm run scrape -- --drip 2s --markets haveri,byadgi,ranebennur,davanagere,hubballi --commodities paddy,maize,cotton,chilli
```

### 4. Start the Application
Launches both the Express API Server (port `3001`) and the Vite React PWA (port `3000`):
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser (or use the AI Studio streaming preview).

---

## Mandi Scraper CLI Options

The `/scraper` CLI supports both live scraping and deterministic replay fixtures:

```bash
# Standard scrape run across primary markets:
npm run scrape -- --markets haveri,byadgi,ranebennur,davanagere,hubballi --commodities paddy,maize,cotton,chilli

# Replay mode from a saved capture fixture:
npm run scrape -- --replay scraper/fixtures/sample-karnataka-mandi.json

# Live capture: save current live portal state to a fixture:
npm run capture-fixture
```

### Truthful Telemetry & Status Badges
- **`LIVE` Badge:** Displayed only when data is freshly obtained from live feeds within 26 hours.
- **`REPLAY` Badge:** Clearly indicated with the capture timestamp whenever replaying fixtures or offline captures.
- **`PIPELINE_STATUS.SYS`:** Live window displaying source, rows ingested, markets reporting, and execution latency.
- **`INGEST_LOG.DAT`:** Displays the last 8 scraper pipeline runs.

---

## Gemini AI Model Architecture & Cost Controls

Tree of Life leverages three specialized Gemini models tailored to specific rural agricultural workloads:

| Capability | Model | Role in Tree of Life |
|---|---|---|
| **Interaction through Farmer** | `gemini-3.8-live` | Real-time interactive voice & chat assistant in Kannada and English, screen-aware navigation, and verbal advisory guidance. |
| **12-Month Farm Planning & Preferences** | `gemini-3.5-flash-lite` | Synthesis of 12-month cash schedules, farmer input preferences, liquidity deficit timing, and crop sale advisory. |
| **Crop Disease Detection** | `gemini-3.6-flash` | Multimodal plant pathogen classification from 3 leaf camera angles (upper leaf, canopy, underside) and seed certification tag OCR. |

Configure your environment variables in `.env` (copied from `.env.example`):
```env
GEMINI_API_KEY=your_gemini_api_key_here

# Specialized Models
GEMINI_MODEL_VISION=gemini-3.6-flash          # Disease detection & leaf inspection
GEMINI_MODEL_LIVE=gemini-3.8-live              # Real-time farmer voice & chat interaction
GEMINI_MODEL_CHAT=gemini-3.8-live              # Backwards-compatible alias
GEMINI_MODEL_PLANNING=gemini-3.5-flash-lite    # 12-month farm cash planning & preferences
GEMINI_MODEL_FALLBACK=gemini-3.5-flash-lite    # Graceful fallback chain model
```

### Zero Quota Waste Safeguards
1. **Input Hash Caching:** Identical leaf specimens and crop varieties are cached in memory/Firestore using SHA-256 hashes. Repeated inquiries return instant diagnostics with 0 API tokens consumed.
2. **Client-side Compression:** Maximum 1024px long edge, JPEG 0.7 quality; requests exceeding 1.5MB are rejected by the server.
3. **Deterministic Economics:** The LLM does **not** invent dosages or calculate financials. It classifies the pathogen and maps it to verified IDs in `reference/treatments`. Net economic savings (+₹11,600 protected) are computed strictly in TypeScript.
4. **Resilient Degradation:** If the Gemini API key is missing or quota is exhausted, the app gracefully falls back to `gemini-3.5-flash-lite` or returns a typed `AI_BUSY` notification while Market, Farm Plan, Activities, and Alerts remain 100% operational.

---

## 13 Screen Route Mapping

| # | Screen Name | Route | Source HTML Template |
|---|---|---|---|
| **01** | Home Dashboard | `/` | `stitch_screens/01_home_screen.html` |
| **02** | Leaf Camera Viewfinder | `/scan` | `stitch_screens/02_leaf_camera_screen.html` |
| **03** | Variety Selection Wizard | `/variety` | `stitch_screens/03_variety_selection_screen.html` |
| **04** | Neural Analysis Pipeline | `/analysing` | `stitch_screens/04_analysing_screen.html` |
| **05** | Diagnosis & Rx Report | `/diagnosis/:id` | `stitch_screens/05_diagnosis_result_screen.html` |
| **06** | 12-Month Farm Plan | `/plan` | `stitch_screens/06_farm_plan_screen.html` |
| **07** | Scenario Simulator | `/scenarios` | `stitch_screens/07_scenario_compare_screen.html` |
| **08** | APMC Market Intelligence | `/market` | `stitch_screens/08_market_screen.html` |
| **09** | Regional Alerts & Telemetry | `/alerts` | `stitch_screens/09_alerts_screen.html` |
| **10** | Expert Agronomist Portal | `/expert` | `stitch_screens/10_expert_portal_screen.html` |
| **11** | Add Farm Activity | `/plan/add` | `stitch_screens/11_add_activity_screen.html` |
| **12** | Expert Consent Dialog | `/expert/consent` | `stitch_screens/12_expert_consent_dialog.html` |
| **13** | App Settings & Krishi OS | `/settings` | `stitch_screens/13_settings_screen.html` |
| **14** | Operations Telemetry | `/ops` | *(Hidden admin dashboard)* |
| **15** | Onboarding Flow | `/onboarding` | *(Profile & Language setup)* |

---

## API Endpoints (For Web & Native Clients)

- `POST /api/diagnose` — 3-angle foliar lesion analysis & economic loss forecasting
- `POST /api/ocr-seed-tag` — Seed packet / invoice tag OCR
- `POST /api/assistant` — Server-contextualized farming chatbot (EN / KN)
- `POST /api/plan/generate` — Deterministic 12-month cash flow & advisory generation
- `POST /api/report/generate` — Printable one-page bilingual agronomy report
- `GET /api/mandi/latest` — Realtime APMC prices, top rates, and scraper status
- `GET /api/alerts/:district` — Weather, pest, and MSP notifications
- `GET /api/ops/stats` — Server health, latency, and token consumption
- `GET /api/user/export` — JSON dump of farmer data
- `DELETE /api/user/delete` — Local cache & data purge
