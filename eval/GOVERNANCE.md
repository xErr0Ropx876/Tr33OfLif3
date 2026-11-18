# Tree of Life — Agricultural Evaluation & Farmer Image Governance Policy

**Status**: Mandatory pre-curation governance gate (Effective `2026-11-v2`)  
**Applies To**: All crop, seed-packet, and follow-up photographs considered for offline validation sets, calibration audits, or model evaluation (`eval/`).

---

## 1. Explicit Opt-In Consent Separation
- Clinical **Expert Escalation Consent** (`consentGiven`) authorizes only sharing specimen photos and telemetry with an assigned UAS Dharwad / KVK agricultural reviewer for diagnosis triage.
- **Evaluation / Research Dataset Consent** (`evaluationConsent`) is a **strictly separate, optional opt-in checkbox** defaulting to `false`.
- No farmer image may be copied into evaluation cohorts unless `evaluationConsent === true` is recorded with a timestamped audit entry.
- Refusing evaluation consent **never** degrades diagnostic quality, treatment lookup, offline caching, or expert escalation priority.

## 2. Farmer Data Ownership, Storage Isolation & Deletion
- Farmers retain ownership of all submitted specimen images.
- Images are never stored inline in Firestore documents (`/users/{uid}/diagnoses/*` stores SHA-256 digests, angle labels, dimensions, and private storage paths only).
- Raw temporary photos queued offline are deleted immediately after successful cloud upload (`SYNCED`) or user cancellation, and raw server-side temporary artifacts expire according to configured retention TTL (`RAW_PHOTO_RETENTION_DAYS`, default `30` days).
- Farmers may trigger complete account/history/image deletion at any time via `/api/user/delete` (or Settings → Data Deletion). Deletion removes owned diagnoses, follow-ups, storage objects, and revokes unprocessed evaluation exports.

## 3. Automated De-Identification & PII Stripping
Before any consented specimen enters an evaluation dataset (`eval/`):
- Strip farmer name, Firebase UID (replace with irreversible salted cohort hash), phone number, village/taluk text, land survey/RTC numbers, GPS coordinates, and raw EXIF camera serial tags (`exif_stripped: true`).
- Keep only agronomic metadata needed for stratified pathology error analysis: crop species, verified cultivar (if known), agro-climatic cluster region (district-level only), capture angle (`upper | canopy | underside`), growth stage, technical image quality grade, and independent UAS/ICAR expert adjudication label.

## 4. Licensing & Permitted Use Restrictions
- Curated de-identified specimens are licensed strictly for internal scientific accuracy evaluation, failure analysis, and calibration measurement of **Tree of Life / SmartAgriChain**.
- Redistribution, sale, commercial advertising use, third-party model resale, or non-agricultural reuse is **strictly prohibited**.

## 5. Leakage-Resistant Dataset Splits & Calibration Integrity
- Dataset splits (`train_calibration_holdout`, `validation`, `locked_test`) **MUST** be grouped by `plotGroupId` / field session / source collection so photographs from the same field visit or plant never appear across both calibration and test splits.
- `calibratedProbability` remains strictly `null` (`calibrationStatus = 'UNCALIBRATED'`) in production API responses until independent, per-crop and per-disease evaluation demonstrates bounded calibration error (ECE & Brier Score) on the locked test cohort.
