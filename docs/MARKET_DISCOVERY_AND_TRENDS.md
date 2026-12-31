# Nearby APMC Market Discovery & Historical Crop Trends

This document explains the data sources, coordinate provenance, API contracts, freshness rules, and known upstream limitations for the Tree of Life Market section (implemented across both the React Web PWA in `src/` and the Android app in `app/`).

---

## 1. Data Sources & Honesty Policy

| Data Domain | Source | What It Provides | Known Limitations |
| :--- | :--- | :--- | :--- |
| **APMC Prices (Primary)** | Krishi Marata Vahini (`krishimaratavahini.kar.nic.in`) | Daily market prices (`min`/`modal`/`max` ₹/quintal) and arrival quantities (when listed on portal) | Portal HTML endpoint may be unreachable from some networks or return empty rows during off-hours. |
| **APMC Prices (Fallback)** | Agmarknet (`api.data.gov.in`, resource `35985678-0d79-46b4-9ed6-6f13308a1d24`) | Historical & regional Karnataka market modal/min/max prices (₹/quintal), market names, varieties, arrival dates | **Does not return arrival quantity.** Older historical dates (`2006`–`2009`) can be returned by this resource for some districts; `Davanagere` currently returns 0 rows on that endpoint. |
| **Market & Area Coordinates** | `server/src/market-registry.ts` (WGS84 reference coordinates from OpenStreetMap / GeoNames) | Verified latitude/longitude for 25 Karnataka APMC markets (`Haveri`, `Dharwad`, `Davanagere`, `Shivamogga`, `Belagavi`) and 26 district/taluk/village lookup centers | Distances use the Haversine great-circle formula (**straight-line km**); actual road travel distances may differ. Towns without confirmed APMC yard polygons use `TOWN_CENTROID` precision. |
| **Offline / Fallback Cache** | `public/mandi_data_cache.json` + MongoDB (`mandi_*`) + Firestore (`mandi_*`) | Persisted historical price observations, latest snapshot, run metadata, and ingest logs | Served as `cached` or `stale` whenever live upstream sources are unreachable or older than 48 hours. |

---

## 2. Arrival Quantity Honesty

- **Missing vs. Zero:** Earlier versions of `scraper/src/adapters/agmarknet.ts` set `arrivals: 0` when the Agmarknet endpoint omitted arrival volume. That has been corrected to `arrivals: null`, `arrivalsUnit: null`, `arrivalsAvailable: false`.
- **Legacy Records:** Historical records stored with `source = "Agmarknet (data.gov.in)"` and `arrivals = 0` (without `arrivalsAvailable: true`) are normalized at read time to unavailable (`No arrival data available`).
- **True Zero:** Only when an arrival-reporting source (e.g., KSAMB) explicitly provides `0` is `"0 arrivals reported"` shown.
- **No Forecasts:** Historical price changes and reporting frequency badges (`Appearing more often`, `Appearing less often`, `Stable frequency`, or `Not enough history`) are strictly descriptive observations over the selected date range — never predictions or demand ratings.

---

## 3. Market & Commodity Normalization

- `scraper/src/normalizer.ts` and `server/src/market-registry.ts` map spelling variants to canonical IDs:
  - Markets: e.g., `Hubli (Amaragol)` → `hubballi`, `Hanagal` → `hangal`, `Dharwar` → `dharwad`, `Shimoga` → `shivamogga`, `Bailahongal` → `bailhongal`, `Kalagategi` → `kalaghatgi`, `Ramdurga` → `ramdurg`, `Byadagi` → `byadgi`, `Davangere` → `davanagere`.
  - Commodities: e.g., `Paddy`, `Paddy (IR-64 / Sona Masoori)`, `Paddy(Dhan)(Common)` → `paddy`.
- **Unmatched Markets:** If an upstream market name does not unambiguously match a registry entry, `resolveMarketLocation(...)` returns `null` (coordinates are never invented) and the name is listed under `unmatchedMarkets` in `/api/mandi/nearby`.

---

## 4. API Endpoints

1. **`GET /api/mandi/locations`**
   - Returns supported districts, taluks, villages, and APMC registry entries with `coordinateSource` and `distanceMethod`.
2. **`GET /api/mandi/nearby`**
   - Query params:
     - Device GPS: `lat`, `lng`, `radiusKm` (`5..500`, default `75`), optional `refresh=true`
     - Manual fallback: `district`, optional `taluk`, optional `village`, `radiusKm`, optional `refresh=true`
   - Response: distance-sorted `markets[]`, `searchCenter`, `freshness` (`live` | `cached` | `stale` | `unavailable`), `distanceNote`, `source`, `unmatchedMarkets[]`.
   - Protected by in-memory caching (`MANDI_QUERY_CACHE_TTL_MS`, default `60000`) and rate limiting (`MANDI_RATE_LIMIT_PER_MIN`, default `120`).
3. **`GET /api/mandi/markets/:marketId/trends`**
   - Query params: `startDate=YYYY-MM-DD`, `endDate=YYYY-MM-DD`, or `days=7|30|90|365|all`.
   - Response: `market`, `period`, `freshness`, `hasEnoughHistory`, `methodology` (explicit formulas & non-forecast notice), and `crops[]` (sorted by observation count/date) with `history[]` points.
4. **`GET /api/mandi/latest`** *(backward compatible)*
   - Existing endpoint preserved and enriched with `freshness`.

---

## 5. Setup & Configuration

All provider keys remain strictly server-side in `.env` (never prefixed with `VITE_`):

```env
DATA_GOV_API_KEY="your_data_gov_in_key"
MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority"
MONGODB_DB_NAME="tree_of_life_krishi"
DB_MODE="dual"
DB_PRIMARY_READ="firebase"
MANDI_QUERY_CACHE_TTL_MS="60000"
MANDI_RATE_LIMIT_PER_MIN="120"
```

Run the scraper to keep MongoDB, Firestore, and `public/mandi_data_cache.json` populated with historical daily records:

```powershell
npm run dev:scraper
```
