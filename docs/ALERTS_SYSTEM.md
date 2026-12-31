# Source-Backed Alerts System

This document describes the live, source-backed alerts system in **Tree of Life** (replacing all previous seeded/demo fallback alerts such as `buildDefaultAlerts()`).

---

## 1. Data Sources & Provenance

Every alert returned by `/api/alerts` carries explicit `source`, `sourceType`, `sourceRecordRefs`, `freshness` (`live` | `cached` | `stale` | `unavailable`), `createdAt`, `updatedAt`, and `expiresAt`.

| Alert Type | Source | Status | Notes |
| :--- | :--- | :--- | :--- |
| `weather` | **Open-Meteo Forecast API** (`https://api.open-meteo.com/v1/forecast`, keyless) | **Live** | Evaluates 3-day daily rainfall, max/min temperature, and peak wind against configurable thresholds. Explicitly labeled as forecast-threshold alerts (**not** official IMD warnings). |
| `price` | **Agmarknet (`data.gov.in`) / Persisted APMC records** | **Live / Stale-aware** | Compares latest modal price against prior observation strictly within identical `(marketId, commodityId, variety, priceUnit)`. Refuses single records, mixed units, or mismatched markets. |
| `cash` | User's saved farm plan (`plan_meta` / `plan_versions`) | **Live (per-user)** | Emitted only when a real saved plan contains a negative closing balance month. |
| `disease` / `follow_up` | User's recorded diagnosis history (`diagnoses`) | **Live (per-user)** | Emitted only from real completed scans needing expert review or 7+ day follow-up. No unverified regional outbreak feed is fabricated. |
| `insurance` | PMFBY / Crop Insurance Portal | **Unavailable** | No live enrollment or deadline feed is configured yet; surfaced honestly as `unavailable`. |

---

## 2. Configurable Thresholds (Environment Variables)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `WEATHER_API_BASE_URL` | `https://api.open-meteo.com/v1/forecast` | Weather forecast API endpoint (HTTPS required in production) |
| `WEATHER_TIMEOUT_MS` | `6000` | Request timeout in ms |
| `ALERT_RAIN_WARN_MM` / `ALERT_RAIN_URGENT_MM` | `20` / `50` | Daily rainfall forecast thresholds (mm/day) |
| `ALERT_HEAT_WARN_C` / `ALERT_HEAT_URGENT_C` | `38` / `42` | Daily max temperature thresholds (°C) |
| `ALERT_FROST_WARN_C` / `ALERT_FROST_URGENT_C` | `4` / `1` | Daily min temperature / frost-risk thresholds (°C) |
| `ALERT_WIND_WARN_KMH` / `ALERT_WIND_URGENT_KMH` | `40` / `60` | Daily peak wind speed thresholds (km/h) |
| `ALERT_PRICE_PCT_THRESHOLD` | `5` | Minimum % modal price change to trigger alert |
| `ALERT_PRICE_ABS_THRESHOLD_INR` | `150` | Minimum ₹/unit absolute change to trigger alert |
| `ALERT_PRICE_RESET_PCT` | `2` | Documented hysteresis reset condition before re-arming |
| `ALERT_PRICE_LOOKBACK_DAYS` | `30` | Maximum lookback window for selecting prior comparison date |
| `ALERT_PRICE_MAX_AGE_DAYS` | `14` | Observations older than this are marked `stale` |
| `ALERTS_DISTRICTS` | `Haveri,Davanagere,Shivamogga,Bagalkot` | Districts refreshed by background job |
| `ALERTS_JOB_INTERVAL_MS` | `1800000` (30m) | Background idempotent refresh interval (disabled when `NODE_ENV=test`) |
| `SEND_ALERT_NOTIFICATIONS` | `"false"` | Safety guard — must be `"true"` (plus `dryRun: false`) to dispatch real FCM pushes |

---

## 3. Idempotency, Expiry & Deduplication

- **Deterministic Alert IDs:** Weather alerts key by `weather_<kind>_<district>_<date>`; price alerts key by `price_<dir>_<market>_<commodity>_<variety>_<unit>_<latestDate>_vs_<priorDate>`. Repeated job runs upsert cleanly without duplicates.
- **Expiry:** Weather alerts expire at `23:59:59+05:30` on their forecast date. Price alerts expire after 7 days. Expired alerts are filtered out by default (`?includeExpired=true` overrides).
- **Per-User Read State:** Stored independently per user in Firestore (`users/{uid}/alertState`) and MongoDB (`user_alert_states`), synced across devices via `POST /api/alerts/:alertId/read` and `POST /api/alerts/read-all`.

---

## 4. Push Notifications & Consent Separation

- **Distinct Consent:** Weather & APMC alert push consent (`pushEnabled`, `farm_alert_push_opt_in`, channel `farm_alerts`, endpoint `/api/alerts/notifications/register`) is **strictly separate** from app-release update notifications (`app_releases`, channel `app_updates`).
- **Quiet Hours Policy:** Default `22:00`–`07:00 IST`. Routine alerts are suppressed (`SKIPPED_QUIET_HOURS`). Critical severe-weather forecast alerts (`type === 'weather' && severity === 'critical'`) bypass quiet hours **only** when `severeWeatherBypassQuietHours` is enabled (configurable in Settings).
- **Delivery Deduplication:** Logged by `${uid}_${alertId}` in `alertDeliveryLogs` / `alert_delivery_logs` without storing raw FCM tokens in logs. Invalid/unregistered tokens are marked `invalidatedAt` automatically.
- **Deep Linking:** Tapping a `farm_alert` notification opens the Android app directly to **Market** (for `price` alerts) or **Alerts** (for `weather` alerts).
- **Fallback:** When push notifications are disabled, denied, or unavailable, the in-app Alerts inbox works normally on both Web and Android.

---

## 5. Known Limitations

1. **No Official IMD CAP Warning Feed:** Weather alerts are forecast-threshold notices from Open-Meteo, not official IMD bulletins.
2. **APMC Freshness:** Upstream Agmarknet (`data.gov.in`) records can lag in date and omit arrival counts; stale price differences are explicitly badged `STALE`.
3. **No Live Regional Disease or PMFBY Feed:** Regional disease outbreaks and insurance deadlines are never fabricated. Disease/follow-up alerts come only from the farmer's own scans; insurance remains explicitly `unavailable`.
4. **Live FCM Sending Disabled by Default:** `SEND_ALERT_NOTIFICATIONS` defaults to `"false"` until a trusted server/production deployment with `FIREBASE_SERVICE_ACCOUNT` is explicitly enabled.
