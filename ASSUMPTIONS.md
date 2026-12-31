# Assumptions, Methodology & Engineering Decisions

## 1. Runtime & Unified Client-Server Pipeline
- Both the **Android app (`app/`)** (via Retrofit + OkHttp + Moshi) and the **Web PWA (`src/`)** communicate with the same **Express API backend (`server/src/`)**.
- Release builds enforce HTTPS-only endpoints (`RetrofitClient.validateEndpointUrl` on Android and `resolveApiBaseUrl` on Web) alongside Android's `network_security_config.xml` (`cleartextTrafficPermitted="false"` in main, local `10.0.2.2` / `localhost` permitted only in `src/debug`).
- Google Sign-In via Credential Manager (`GetSignInWithGoogleOption`) on Android and Firebase Auth on Web provides the Bearer ID token + Firebase App Check header. Anonymous authentication is disabled and unused in production.

## 2. Diagnostic Confidence & Calibration Methodology
- Gemini confidence values represent uncalibrated model estimates (`modelConfidence` in `[0, 1]`), surfaced in UI as **AI-Estimated Confidence**.
- `calibratedProbability` remains strictly `null` and `calibrationStatus` remains `"UNCALIBRATED"` until prospective expert-verified field labels support per-crop/per-disease Platt/temperature calibration.
- `eval/run-evaluation.ts` measures accuracy (Top-1, Top-3), Macro F1, Expected Calibration Error (ECE), Brier score, and abstention precision on leakage-resistant `plotGroupId`-grouped samples in `eval/dataset.manifest.json`.

## 3. Treatment Registry Safety & RBAC Separation
- Production prescriptions require complete agronomic safety metadata (exact active ingredient & formulation, crop/disease compatibility, dosage, application method & interval, PHI days & REI hours for chemicals, English & Kannada precautions, official source citation, verification date).
- Four bootstrap treatments (`tricyclazole_75_wp`, `pseudomonas_fluorescens`, `azoxystrobin_23_sc`, `neem_oil_1500_ppm`) preserve existing IDs and complete safety metadata; additional multi-crop candidates remain `UNVERIFIED_CANDIDATE` until approved by an authorized `TREATMENT_APPROVER` or `ADMIN` via `/api/admin/treatments/:id/verify`.
- `EXPERT_REVIEW` permits clinical case review (`/api/expert/verdict`) but cannot promote global treatment records (`403 Forbidden`).

## 4. APMC Freshness, Nearby Discovery & Economic Disclaimers
- Treatment expenditure scales deterministically by user acreage using registry prices (`pricePerAcre`).
- `cropValueAtRiskTotal`, `potentialValueProtectedTotal`, and `estimatedNetSavingsTotal` require fresh APMC price data (`<= 48h` for daily APMC) and documented local trial protection evidence; missing or stale inputs yield `UNAVAILABLE` (`null`). No outcomes are guaranteed.
- Nearby APMC discovery uses verified WGS84 coordinates in `server/src/market-registry.ts` (OpenStreetMap / GeoNames reference centroids) and Haversine straight-line distance estimates. Unmatched upstream market names are excluded from distance ranking rather than assigned synthetic coordinates.
- Missing arrival quantities (notably from Agmarknet resource `35985678-0d79-46b4-9ed6-6f13308a1d24`) are stored and surfaced as `null` (`No arrival data available`), distinct from a true reported `0`. Historical crop trends are strictly descriptive observations and never forecasts. See `docs/MARKET_DISCOVERY_AND_TRENDS.md`.

## 5. Offline Storage, Privacy & Retention Governance
- Firestore never stores raw base64 crop photographs; only SHA-256 image digests and metadata are persisted.
- Local offline upload queues (`Room` on Android, `IndexedDB` on Web) enforce explicit opt-in consent, 25 MB / 10-item caps, 7-day TTL auto-cleanup, >24h stale upload confirmation pause, and immediate local temp-blob deletion upon sync or user cancellation.
- Evaluation data consent (`evaluationConsent`) is strictly opt-in and decoupled from required clinical escalation consent. See `eval/GOVERNANCE.md` for full PII/EXIF stripping and deletion rules (`/api/user/delete`).
