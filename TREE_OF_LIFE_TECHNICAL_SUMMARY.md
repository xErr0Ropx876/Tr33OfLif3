# Tree of Life — Technical Architecture & Diagnosis Engine Summary

## 1. Unified Platform Overview
- **Firebase Project:** `treeoflife-e1838` (Firestore in `asia-south1`).
- **Android (`app/`):** Kotlin 2.2.10, Jetpack Compose Material 3, CameraX 1.5.0, Android Zero-Permission `PickVisualMedia`, Room 2.7.0, WorkManager 2.10.0, Retrofit 2.12.0 + OkHttp + Moshi 1.15.2, Credential Manager 1.5.0 Google Sign-In, App Check.
- **Web PWA (`src/`):** React 18.3, TypeScript 5.7, Vite 6.0, Tailwind CSS, IndexedDB offline store, `getUserMedia` camera + JPEG compressor, Firebase JS SDK 11.1, bilingual EN/KN (`src/i18n/en.json`, `kn.json`).
- **Backend (`server/src/`):** Node.js Express TypeScript ESM, Zod 3.24, `@google/genai`, Firebase Admin 12.7.

## 2. Diagnosis Pipeline API Contracts (`server/src/server.ts`)
- `POST /api/diagnose`: Accepts 1–3 base64 leaf images (`upper`, `canopy`, `underside`), crop, variety, `varietySource`, `seedTagData`, symptoms, growth stage, district, and acreage with `X-Idempotency-Key`. Runs Stage 1 (`image-validator.ts`) -> Stage 2 (`diagnosis-provider.ts`) -> Treatment Whitelist (`treatment-registry.ts`) -> Economics Engine (`economics-engine.ts`), persists summary to Firestore via Admin SDK (stripping raw image payloads), and returns `DiagnosisResponse`.
- `POST /api/diagnose/follow-up`: Accepts `priorDiagnosisId`, new captures, days elapsed, and applied treatment note; runs independent Stage 1+2 analysis plus longitudinal visual comparison (`IMPROVED | UNCHANGED | WORSENED | INCONCLUSIVE`) with explicit non-causal treatment disclaimer, preserving the original diagnosis immutably.
- `POST /api/ocr-seed-tag`: Parses seed packet label via Gemini multimodal OCR (`ocrStatus: PARSED | UNREADABLE | UNAVAILABLE`) without falling back to synthetic cultivars.
- `GET /api/diagnoses/history` & `GET /api/diagnoses/:id`: Enforces UID ownership or `EXPERT_REVIEW` role before returning diagnosis history and follow-ups.
- `GET /api/reference/all`: Serves versioned authoritative `approved` treatments, `candidateTreatments`, `SEED_VARIETIES` (52 cultivars across 12 crops), budgets, and MSP benchmarks.
- `POST /api/expert/submit` & `POST /api/expert/verdict`: Enforces `consentGiven` + separate optional `evaluationConsent`; verdict requires `EXPERT_REVIEW` and writes immutable `auditLogs`.
- `POST /api/admin/treatments/:id/verify`: Requires `TREATMENT_APPROVER` or `ADMIN` RBAC claim (`EXPERT_REVIEW` receives `403`); validates mandatory safety fields (PHI/REI/method/citation) before promoting any candidate.

## 3. Known Limitations & Operational Notes
- **Android Instrumented Testing:** Execution container has no ADB or streaming emulator; Android UI/sync logic is verified via Gradle compilation (`compile_applet`) and Robolectric JVM tests (`DiagnosisPipelineRobolectricTest`).
- **Firestore Production Rules Deployment:** Requires running Firebase CLI deploy against project `treeoflife-e1838` when shipping rules/index updates (`firestore.rules`, `firestore.indexes.json`).
- **Calibration Status:** `calibratedProbability` intentionally remains `null` (`UNCALIBRATED`) until expert-labeled longitudinal datasets are collected under opt-in governance.
