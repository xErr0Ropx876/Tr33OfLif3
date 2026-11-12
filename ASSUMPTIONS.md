# Assumptions & Architectural Decisions

This document outlines the design decisions and architectural assumptions made while building the full-stack prototype for **Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ)**.

---

### 1. Runtime Environment & Dual Stacks
- **Dual Runtime Support:** The workspace houses both the mobile Android Gradle project and the newly added React + TypeScript + Express PWA stack.
- **Port Allocation:** 
  - The client Vite dev server binds to `0.0.0.0:3000` to be proxied seamlessly by the container's Nginx ingress (listening on `8080`).
  - The Node/Express API server runs on port `3001` (with `/api` requests proxied by Vite or direct CORS handling).
  - Both servers can run concurrently via `npm run dev`.

---

### 2. Authentication & Local Development Bypass
- **Firebase Auth with Local Mocking:** In full production with Firebase credentials configured in `.env`, the client authenticates via Google Sign-In or Anonymous upgrade, sending the Firebase ID Token in `Authorization: Bearer <token>`.
- **Zero-Friction Demo Mode:** If `FIREBASE_PROJECT_ID` is unset or matches placeholder values, the client and server gracefully run in **Demo Auth Mode**:
  - Automatically loads the seeded demo farmer profile: **Ramesh Gowda**, Haveri District, 3 Acres (Paddy BPT-5204 & Sugarcane).
  - Emulates an expert claim (`role=expert`) toggleable directly in the UI or via `npm run set-expert`.
  - Ensures evaluators can immediately test the entire application without encountering blocking auth errors or needing pre-configured GCP credentials.

---

### 3. Mandi Scraper & Replay Architecture
- **Karnataka APMC Sources:**
  - **Primary Adapter:** Krishi Marata Vahini (Karnataka State Agricultural Marketing Board daily price/arrival portal).
  - **Fallback Adapter:** Agmarknet (Data.gov.in API) filtering on `state=Karnataka`.
  - **Replay Fixture:** `/scraper/fixtures/sample-karnataka-mandi.json` pre-populates real APMC market data from Haveri, Byadgi, Ranebennur, Davanagere, and Hubballi.
- **Demo Visibility (`--drip 2s`):**
  - When `--drip 2s` is supplied to `npm run scrape`, records for each market are written with a 2-second interval.
  - The client's Firestore `onSnapshot` listeners detect the incoming documents and trigger the 1-second `hot-coral` highlight animation, recalculate top rates, and update the live marquee.
- **Status Truthfulness:**
  - The status card clearly displays `LIVE` only when records are freshly scraped within 26 hours. Otherwise, it badges `REPLAY` with the exact capture timestamp.

---

### 4. Gemini AI Architecture & Fallback Chains
- **Multi-Model Specialization:**
  - `gemini-3.8-live` powers the real-time farmer voice and chat interaction assistant.
  - `gemini-3.5-flash-lite` powers 12-month farm cash planning, farmer preference synthesis, and liquidity scenario simulation.
  - `gemini-3.6-flash` powers multimodal plant disease detection, pathogen classification, and seed certification tag OCR.
  - Model configurations are driven by environment variables (`GEMINI_MODEL_VISION`, `GEMINI_MODEL_LIVE`, `GEMINI_MODEL_PLANNING`, `GEMINI_MODEL_FALLBACK`).
  - The fallback chain cascades to `gemini-3.5-flash-lite` on 404/429.
  - If the Gemini API key is completely absent or exhausted, the system returns a typed error (`AI_SERVICE_UNAVAILABLE`) with structured fallback diagnostics rather than crashing. The rest of the app (Market, Plan, Activities, Alerts) remains 100% operational.
- **Deterministic Economics & Prescriptions:**
  - The LLM **never** generates chemical dosages, pesticide application volumes, or economic loss formulas.
  - The LLM only classifies the pathogen and maps it to verified `treatmentIds` from `reference/treatments`.
  - Financial calculations (Yield at Risk, Treatment Cost, Net Value Protected) are strictly executed in TypeScript using actual farm acreage and live APMC spot rates.

---

### 5. Floating AI Assistant & Voice Telemetry
- **Edge-Snap & Idle Sink:**
  - The AI Assistant FAB can be dragged anywhere along the screen.
  - On release, it snaps to the nearest horizontal edge (left or right).
  - After 3 seconds of inactivity, it transitions into a 10% sunken peek tab to prevent obscuring farming data.
  - Touching or clicking the 10% peek tab immediately restores the full assistant dialog.
- **Free Voice Synthesizer:**
  - Voice synthesis and speech recognition rely on the browser's native Web Speech API (`SpeechSynthesis` targeting `kn-IN` or Indian English `en-IN`, and `webkitSpeechRecognition`).
  - No external paid TTS API is required.

---

### 6. PWA Compatibility & Privacy Copy
- The retro-OS copy across all screens has been updated:
  - References to "NPU 2.4 TOPs" and "Zero cloud telemetry" were replaced with honest demo disclosures:
  - *"Photo analysed by AI in the cloud (prototype). Not stored by Tree of Life."*
  - *"Shared only with matched UAS expert."*
- Full support for JSON backup exports and local cache flushing.
