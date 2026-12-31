# Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ)
### Multi-Crop Precision Agronomy, Plant Pathology & APMC Mandi Platform

Tree of Life is a dual-stack **Kotlin / Jetpack Compose Android app** and **React 18 / TypeScript PWA** backed by an **Express + Firebase Admin + Gemini Multimodal API** server for Karnataka smallholder farmers (Haveri, Davanagere, Shivamogga, Bagalkot).

---

## Architecture Overview

```
   [ Android App (Kotlin + Jetpack Compose) ]       [ Web PWA (React 18 + Vite + Tailwind) ]
     - CameraX + PickVisualMedia (zero-perm)          - getUserMedia + compressed JPEG upload
     - Room Offline Cache + WorkManager Sync          - IndexedDB Offline Cache + Queue
     - CredentialManager Google Sign-In               - Firebase Auth + App Check
                         \                                   /
                          +---- Retrofit / HTTPS REST API ---+
                                            |
                                            v
                         [ Express API Server (server/src/) ]
                         - Firebase ID Token + RBAC + App Check
                         - Stage 1 Technical Image Gate (image-validator.ts)
                         - Stage 2 Gemini Multimodal Pathology (diagnosis-provider.ts)
                         - Authoritative Treatment Registry (treatment-registry.ts)
                         - Deterministic Economics & APMC Freshness (economics-engine.ts)
                         - Longitudinal Follow-Up Comparison (/api/diagnose/follow-up)
                                            |
                         [ Cloud Firestore (treeoflife-e1838, asia-south1) ]
                         - Zero raw base64 images persisted; SHA-256 digests only
                         - Client writes blocked on authoritative collections; Admin SDK owns writes
```

---

## Key Scientific, Governance & Engineering Guarantees

1. **Two-Stage Honest Plant Pathology Pipeline:**
   - **Stage 1 (`image-validator.ts`)** validates decoded byte size (<= 5 MB), magic bytes (`JPEG`/`PNG`/`WebP`), resolution (minimum `224x224` for high/medium pathology), duplicate frame detection, and missing angles (`upper`, `canopy`, `underside`).
   - **Stage 2 (`diagnosis-provider.ts`)** uses Gemini multimodal vision to verify semantic plant presence (`NOT_A_PLANT` when a valid photo contains non-plant subjects), classify across `HEALTHY`, `DISEASED`, `PEST_INFESTATION`, `NUTRIENT_DEFICIENCY`, `ENVIRONMENTAL_STRESS`, `PHYSICAL_DAMAGE`, and `MULTIPLE_CONDITIONS`, return angle-linked visual evidence, and rank up to 3 competing differentials.
   - **No Silent Mock Fallback:** API/quota errors never fabricate `"Rice Blast 94%"`. They return `AI_DIAGNOSIS_UNAVAILABLE` or explicitly non-visual `RULE_BASED_GUIDANCE` when farmer-reported symptoms match a verified checklist item.
2. **Diagnostic Confidence Integrity (`UNCALIBRATED` Disclosure):**
   - Model output is explicitly labeled **AI-Estimated Confidence** with `calibratedProbability: null` and `calibrationStatus: "UNCALIBRATED"` until validated against expert-labeled field datasets.
3. **Strict Treatment Registry Governance (`EXPERT_REVIEW` vs `TREATMENT_APPROVER`):**
   - Gemini only suggests treatment IDs. The backend (`treatment-registry.ts`) filters out unverified, incompatible, or retired treatments and requires complete safety fields (`activeIngredient`, `formulation`, `dosage`, `applicationMethod`, `applicationInterval`, `phiDays`, `reiHours`, bilingual precautions, official citation, verification date).
   - New multi-crop candidates remain `UNVERIFIED_CANDIDATE` / `PENDING`. Approving global treatment records requires `TREATMENT_APPROVER` or `ADMIN` RBAC permission; ordinary `EXPERT_REVIEW` accounts receive `403 Forbidden`. All approvals and case verdicts write immutable entries to `auditLogs`.
4. **Deterministic Economics & APMC Freshness:**
   - Separates `totalTreatmentCost`, `cropValueAtRiskTotal`, `potentialValueProtectedTotal`, and `estimatedNetSavingsTotal`, never claiming guaranteed crop protection.
   - If APMC spot data is missing or stale (>48h daily APMC), or efficacy evidence is unavailable, affected fields return `null` (`UNAVAILABLE`) rather than synthetic savings.
5. **Privacy & Consent-Gated Offline Sync:**
   - Authoritative diagnosis, follow-up, and expert verdict writes are owned by the Express backend (`firebase-admin.ts`).
   - Android (`Room` + `WorkManager`) and Web (`IndexedDB`) offline queues require explicit user consent, pause uploads older than 24 hours for user re-confirmation, enforce 7-day TTL & storage caps, and delete local photo blobs immediately upon sync or cancellation.

---

## Verification & CLI Scripts

```bash
# 1. Install Node dependencies
npm install

# 2. Run backend + PWA unit & integration tests (20 tests / 6 suites)
npm test

# 3. Validate Firestore zero-trust rules syntax & invariants
npm run test:rules

# 4. Run plot-grouped evaluation benchmark & calibration metrics (ECE / Brier / Macro F1)
npm run eval

# 5. Typecheck & build Web PWA
npm run build

# 6. Run Android Robolectric & unit tests
gradle :app:testDebugUnitTest
```

---

## Local Development & Preview Notes

Because the AI Studio Android workspace runs in a remote cloud container (previewing only the Android APK via the Streaming Emulator and not persisting `node_modules` or background Node daemons across turns), run the **Express backend** and **Web PWA** on your local machine after exporting the project (ZIP or GitHub):

```bash
cp .env.example .env   # Add GEMINI_API_KEY and Firebase credentials if needed
npm install
npm run dev            # Starts Express API on :3001 and Vite Web PWA on :3000
```

- **Web PWA**: Open `http://localhost:3000` in your desktop browser.
- **Express Backend**: Verify `http://localhost:3001/api/health` or `http://localhost:3001/api/mandi/latest`.
- **Local Android Emulator**: Debug builds target `http://10.0.2.2:3001/`, which is the Android Emulator's internal loopback to `localhost:3001` on your host machine (never open `10.0.2.2` in a desktop browser). For remote/cloud devices or the AI Studio Streaming Emulator, point `API_BASE_URL` in `app/build.gradle.kts` to a deployed HTTPS backend endpoint.

---

## Additional Documentation

- [Android Release & Update Workflow (GitHub Releases + FCM)](docs/ANDROID_RELEASE_AND_UPDATES.md)
- [Nearby APMC Market Discovery & Crop/Arrival Trends](docs/MARKET_DISCOVERY_AND_TRENDS.md)
