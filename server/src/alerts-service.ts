import axios from 'axios';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import type { Db } from 'mongodb';
import { z } from 'zod';
import {
  resolveAreaCoordinates,
  resolveMarketLocation,
  normalizeCommodityKey
} from './market-registry.js';
import type { NormalizedHistoricalRecord } from './market-analytics.js';
import { connectMongo, getMongoDb } from './mongo-client.js';
import {
  type AlertFreshness,
  type AlertRecord,
  type AlertSeverity,
  resolveDbConfig,
  sanitizeForPersistence
} from './persistence-utils.js';

export const DEFAULT_WEATHER_API_URL = 'https://api.open-meteo.com/v1/forecast';
export const DEFAULT_ALERT_FCM_CHANNEL = 'farm_alerts';

export interface AlertThresholds {
  rainWarningMm: number;
  rainUrgentMm: number;
  heatWarningC: number;
  heatUrgentC: number;
  frostWarningC: number;
  frostUrgentC: number;
  windWarningKmh: number;
  windUrgentKmh: number;
  pricePctThreshold: number;
  priceAbsThresholdInr: number;
  priceResetPct: number;
  priceLookbackDays: number;
  priceMaxAgeDays: number;
  weatherTimeoutMs: number;
  weatherApiBaseUrl: string;
}

export function resolveAlertThresholds(env: NodeJS.ProcessEnv = process.env): AlertThresholds {
  const num = (key: string, fallback: number) => {
    const v = Number(env[key]);
    return Number.isFinite(v) && v >= 0 ? v : fallback;
  };
  return {
    rainWarningMm: num('ALERT_RAIN_WARN_MM', 20),
    rainUrgentMm: num('ALERT_RAIN_URGENT_MM', 50),
    heatWarningC: num('ALERT_HEAT_WARN_C', 38),
    heatUrgentC: num('ALERT_HEAT_URGENT_C', 42),
    frostWarningC: env.ALERT_FROST_WARN_C !== undefined ? Number(env.ALERT_FROST_WARN_C) : 4,
    frostUrgentC: env.ALERT_FROST_URGENT_C !== undefined ? Number(env.ALERT_FROST_URGENT_C) : 1,
    windWarningKmh: num('ALERT_WIND_WARN_KMH', 40),
    windUrgentKmh: num('ALERT_WIND_URGENT_KMH', 60),
    pricePctThreshold: num('ALERT_PRICE_PCT_THRESHOLD', 5),
    priceAbsThresholdInr: num('ALERT_PRICE_ABS_THRESHOLD_INR', 150),
    priceResetPct: num('ALERT_PRICE_RESET_PCT', 2),
    priceLookbackDays: num('ALERT_PRICE_LOOKBACK_DAYS', 30),
    priceMaxAgeDays: num('ALERT_PRICE_MAX_AGE_DAYS', 14),
    weatherTimeoutMs: num('WEATHER_TIMEOUT_MS', 6000),
    weatherApiBaseUrl: String(env.WEATHER_API_BASE_URL || DEFAULT_WEATHER_API_URL).trim()
  };
}

export interface AlertSourceStatus {
  status: 'ok' | 'stale' | 'unavailable';
  source: string;
  updatedAt: string | null;
  freshness: AlertFreshness;
  message: string;
}

export interface AlertSourceStatusMap {
  weather: AlertSourceStatus;
  price: AlertSourceStatus;
  disease: AlertSourceStatus;
  cash: AlertSourceStatus;
  insurance: AlertSourceStatus;
  follow_up: AlertSourceStatus;
}

export const AlertPreferencesSchema = z.object({
  weather: z.boolean().default(true),
  price: z.boolean().default(true),
  disease: z.boolean().default(true),
  cash: z.boolean().default(true),
  insurance: z.boolean().default(false),
  follow_up: z.boolean().default(true),
  pushEnabled: z.boolean().default(false),
  quietHoursEnabled: z.boolean().default(true),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).default('22:00'),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).default('07:00'),
  severeWeatherBypassQuietHours: z.boolean().default(true),
  district: z.string().min(1).max(80).default('Haveri')
});

export type AlertPreferences = z.infer<typeof AlertPreferencesSchema> & {
  uid: string;
  updatedAt: string;
};

export interface AlertTokenRecord {
  id: string; // hashed/encoded token doc id (never exposes raw token in logs)
  token: string;
  uid: string;
  district: string;
  optedIn: boolean;
  platform: 'android' | 'web';
  updatedAt: string;
  invalidatedAt?: string | null;
}

export interface AlertDeliveryLog {
  id: string; // `${uid}_${alertId}`
  uid: string;
  alertId: string;
  type: string;
  status: 'SENT' | 'SKIPPED_OPT_OUT' | 'SKIPPED_QUIET_HOURS' | 'SKIPPED_EXPIRED' | 'DRY_RUN' | 'FAILED';
  attemptedAt: string;
  error?: string | null;
}

export interface WeatherDailyForecast {
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  source: string;
  days: Array<{
    date: string;
    precipitationMm: number | null;
    tempMaxC: number | null;
    tempMinC: number | null;
    windMaxKmh: number | null;
    weatherCode: number | null;
  }>;
}

export interface WeatherProvider {
  fetchDailyForecast(lat: number, lng: number, timeoutMs: number): Promise<WeatherDailyForecast>;
}

export function createOpenMeteoProvider(baseUrl = DEFAULT_WEATHER_API_URL): WeatherProvider {
  return {
    async fetchDailyForecast(lat: number, lng: number, timeoutMs: number): Promise<WeatherDailyForecast> {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
        throw new Error('WEATHER_API_URL_MUST_BE_HTTPS');
      }
      const resp = await axios.get(baseUrl, {
        timeout: timeoutMs,
        params: {
          latitude: lat,
          longitude: lng,
          daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,weather_code',
          forecast_days: 3,
          timezone: 'Asia/Kolkata'
        },
        headers: { 'User-Agent': 'TreeOfLife-KrishiOS/1.0' }
      });

      const d = resp.data?.daily;
      if (!d || !Array.isArray(d.time) || d.time.length === 0) {
        throw new Error('WEATHER_RESPONSE_EMPTY');
      }
      const numOrNull = (arr: any, i: number): number | null => {
        const v = Array.isArray(arr) ? arr[i] : null;
        return typeof v === 'number' && Number.isFinite(v) ? v : null;
      };
      return {
        latitude: Number(resp.data?.latitude ?? lat),
        longitude: Number(resp.data?.longitude ?? lng),
        timezone: String(resp.data?.timezone || 'Asia/Kolkata'),
        fetchedAt: new Date().toISOString(),
        source: 'Open-Meteo Forecast API',
        days: d.time.map((dateStr: string, i: number) => ({
          date: String(dateStr),
          precipitationMm: numOrNull(d.precipitation_sum, i),
          tempMaxC: numOrNull(d.temperature_2m_max, i),
          tempMinC: numOrNull(d.temperature_2m_min, i),
          windMaxKmh: numOrNull(d.wind_speed_10m_max, i),
          weatherCode: numOrNull(d.weather_code, i)
        }))
      };
    }
  };
}

/**
 * Evaluates sourced daily forecast observations against configurable thresholds.
 * Never fabricates official IMD warnings; explicitly labels alerts as forecast-threshold notices.
 */
export function evaluateWeatherAlerts(params: {
  district: string;
  forecast: WeatherDailyForecast;
  thresholds: AlertThresholds;
  now?: Date;
}): AlertRecord[] {
  const { district, forecast, thresholds } = params;
  const nowIso = (params.now || new Date()).toISOString();
  const normalizedDistrict = district.trim() || 'Haveri';
  const districtKey = normalizedDistrict.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const alerts: AlertRecord[] = [];

  for (const day of forecast.days) {
    const windowStart = `${day.date}T00:00:00+05:30`;
    const windowEnd = `${day.date}T23:59:59+05:30`;
    const expiresAt = new Date(`${day.date}T23:59:59+05:30`).toISOString();
    const sourceRef = `open-meteo:${forecast.latitude.toFixed(3)},${forecast.longitude.toFixed(3)}:${day.date}`;

    if (day.precipitationMm !== null && day.precipitationMm >= thresholds.rainWarningMm) {
      const isUrgent = day.precipitationMm >= thresholds.rainUrgentMm;
      const severity: AlertSeverity = isUrgent ? 'critical' : 'warning';
      const rainRounded = Math.round(day.precipitationMm * 10) / 10;
      const threshUsed = isUrgent ? thresholds.rainUrgentMm : thresholds.rainWarningMm;
      alerts.push({
        id: `weather_rain_${districtKey}_${day.date}`,
        eventKey: `weather_rain_${districtKey}_${day.date}`,
        district: normalizedDistrict,
        affectedArea: `${normalizedDistrict} district (${forecast.latitude.toFixed(2)}°N, ${forecast.longitude.toFixed(2)}°E)`,
        type: 'weather',
        severity,
        titleEn: isUrgent
          ? `Very heavy rainfall forecast (${rainRounded} mm) — ${normalizedDistrict} (${day.date})`
          : `Heavy rainfall forecast (${rainRounded} mm) — ${normalizedDistrict} (${day.date})`,
        titleKn: isUrgent
          ? `${normalizedDistrict}: ಅತಿ ಭಾರಿ ಮಳೆ ಮುನ್ಸೂಚನೆ (${rainRounded} ಮಿ.ಮೀ, ${day.date})`
          : `${normalizedDistrict}: ಭಾರಿ ಮಳೆ ಮುನ್ಸೂಚನೆ (${rainRounded} ಮಿ.ಮೀ, ${day.date})`,
        bodyEn: `Forecast daily rainfall of ${rainRounded} mm meets the ${threshUsed} mm/day alert threshold. Consider delaying foliar spraying and checking field drainage. Forecast data only (not an official IMD warning).`,
        bodyKn: `ದಿನದ ಮಳೆ ಮುನ್ಸೂಚನೆ ${rainRounded} ಮಿ.ಮೀ (${threshUsed} ಮಿ.ಮೀ ಮಿತಿಗಿಂತ ಹೆಚ್ಚು). ಔಷಧ ಸಿಂಪಡಣೆ ಮುಂದೂಡಿ ಮತ್ತು ನೀರು ಹರಿಯುವ ವ್ಯವಸ್ಥೆ ಪರಿಶೀಲಿಸಿ. ಇದು ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮಾತ್ರ (ಅಧಿಕೃತ IMD ಎಚ್ಚರಿಕೆ ಅಲ್ಲ).`,
        source: forecast.source,
        sourceType: 'weather_api',
        sourceRecordRefs: [sourceRef],
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
        expiresAt,
        freshness: 'live',
        actionType: 'weather',
        actionTarget: `${forecast.latitude.toFixed(4)},${forecast.longitude.toFixed(4)}`,
        metrics: { precipitationMm: rainRounded, thresholdMm: threshUsed, weatherCode: day.weatherCode },
        resetCondition: `Clears after ${day.date} or if forecast drops below ${thresholds.rainWarningMm} mm/day.`,
        scope: 'regional',
        createdAt: nowIso,
        updatedAt: forecast.fetchedAt
      });
    }

    if (day.tempMaxC !== null && day.tempMaxC >= thresholds.heatWarningC) {
      const isUrgent = day.tempMaxC >= thresholds.heatUrgentC;
      const severity: AlertSeverity = isUrgent ? 'critical' : 'warning';
      const tRounded = Math.round(day.tempMaxC * 10) / 10;
      const threshUsed = isUrgent ? thresholds.heatUrgentC : thresholds.heatWarningC;
      alerts.push({
        id: `weather_heat_${districtKey}_${day.date}`,
        eventKey: `weather_heat_${districtKey}_${day.date}`,
        district: normalizedDistrict,
        affectedArea: `${normalizedDistrict} district (${forecast.latitude.toFixed(2)}°N, ${forecast.longitude.toFixed(2)}°E)`,
        type: 'weather',
        severity,
        titleEn: `High heat forecast (${tRounded}°C max) — ${normalizedDistrict} (${day.date})`,
        titleKn: `${normalizedDistrict}: ಅಧಿಕ ತಾಪಮಾನ ಮುನ್ಸೂಚನೆ (${tRounded}°C, ${day.date})`,
        bodyEn: `Forecast maximum temperature ${tRounded}°C meets the ${threshUsed}°C alert threshold. Plan irrigation and field work for cooler hours. Forecast data only (not an official IMD heatwave warning).`,
        bodyKn: `ಗರಿಷ್ಠ ತಾಪಮಾನ ${tRounded}°C (${threshUsed}°C ಮಿತಿ). ತಂಪಾದ ಸಮಯದಲ್ಲಿ ನೀರಾವರಿ ಮತ್ತು ಕೃಷಿ ಕೆಲಸಗಳನ್ನು ಮಾಡಿ. ಇದು ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮಾತ್ರ.`,
        source: forecast.source,
        sourceType: 'weather_api',
        sourceRecordRefs: [sourceRef],
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
        expiresAt,
        freshness: 'live',
        actionType: 'weather',
        actionTarget: `${forecast.latitude.toFixed(4)},${forecast.longitude.toFixed(4)}`,
        metrics: { tempMaxC: tRounded, thresholdC: threshUsed },
        resetCondition: `Clears after ${day.date} or if forecast max drops below ${thresholds.heatWarningC}°C.`,
        scope: 'regional',
        createdAt: nowIso,
        updatedAt: forecast.fetchedAt
      });
    }

    if (day.tempMinC !== null && day.tempMinC <= thresholds.frostWarningC) {
      const isUrgent = day.tempMinC <= thresholds.frostUrgentC;
      const severity: AlertSeverity = isUrgent ? 'critical' : 'warning';
      const tRounded = Math.round(day.tempMinC * 10) / 10;
      const threshUsed = isUrgent ? thresholds.frostUrgentC : thresholds.frostWarningC;
      alerts.push({
        id: `weather_frost_${districtKey}_${day.date}`,
        eventKey: `weather_frost_${districtKey}_${day.date}`,
        district: normalizedDistrict,
        affectedArea: `${normalizedDistrict} district (${forecast.latitude.toFixed(2)}°N, ${forecast.longitude.toFixed(2)}°E)`,
        type: 'weather',
        severity,
        titleEn: `Low temperature / frost risk (${tRounded}°C min) — ${normalizedDistrict} (${day.date})`,
        titleKn: `${normalizedDistrict}: ಕಡಿಮೆ ತಾಪಮಾನ / ಮಂಜು ಅಪಾಯ (${tRounded}°C, ${day.date})`,
        bodyEn: `Forecast minimum temperature ${tRounded}°C is at or below the ${threshUsed}°C threshold. Protect sensitive nurseries and vegetables overnight. Forecast data only (not an official warning).`,
        bodyKn: `ಕನಿಷ್ಠ ತಾಪಮಾನ ${tRounded}°C (${threshUsed}°C ಮಿತಿ). ಸಸಿಮಡಿ ಮತ್ತು ತರಕಾರಿ ಬೆಳೆಗಳನ್ನು ರಕ್ಷಿಸಿ. ಇದು ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮಾತ್ರ.`,
        source: forecast.source,
        sourceType: 'weather_api',
        sourceRecordRefs: [sourceRef],
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
        expiresAt,
        freshness: 'live',
        actionType: 'weather',
        actionTarget: `${forecast.latitude.toFixed(4)},${forecast.longitude.toFixed(4)}`,
        metrics: { tempMinC: tRounded, thresholdC: threshUsed },
        resetCondition: `Clears after ${day.date} or if forecast min rises above ${thresholds.frostWarningC}°C.`,
        scope: 'regional',
        createdAt: nowIso,
        updatedAt: forecast.fetchedAt
      });
    }

    if (day.windMaxKmh !== null && day.windMaxKmh >= thresholds.windWarningKmh) {
      const isUrgent = day.windMaxKmh >= thresholds.windUrgentKmh;
      const severity: AlertSeverity = isUrgent ? 'critical' : 'warning';
      const wRounded = Math.round(day.windMaxKmh * 10) / 10;
      const threshUsed = isUrgent ? thresholds.windUrgentKmh : thresholds.windWarningKmh;
      alerts.push({
        id: `weather_wind_${districtKey}_${day.date}`,
        eventKey: `weather_wind_${districtKey}_${day.date}`,
        district: normalizedDistrict,
        affectedArea: `${normalizedDistrict} district (${forecast.latitude.toFixed(2)}°N, ${forecast.longitude.toFixed(2)}°E)`,
        type: 'weather',
        severity,
        titleEn: `High wind forecast (${wRounded} km/h) — ${normalizedDistrict} (${day.date})`,
        titleKn: `${normalizedDistrict}: ಬಿರುಗಾಳಿ ಮುನ್ಸೂಚನೆ (${wRounded} ಕಿ.ಮೀ/ಗಂ, ${day.date})`,
        bodyEn: `Forecast peak wind speed ${wRounded} km/h meets the ${threshUsed} km/h threshold. Avoid chemical spraying to prevent drift and secure tall crops/shade nets. Forecast data only.`,
        bodyKn: `ಗರಿಷ್ಠ ಗಾಳಿಯ ವೇಗ ${wRounded} ಕಿ.ಮೀ/ಗಂ (${threshUsed} ಕಿ.ಮೀ/ಗಂ ಮಿತಿ). ಔಷಧ ಸಿಂಪಡಣೆ ತಪ್ಪಿಸಿ. ಇದು ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಮಾತ್ರ.`,
        source: forecast.source,
        sourceType: 'weather_api',
        sourceRecordRefs: [sourceRef],
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
        expiresAt,
        freshness: 'live',
        actionType: 'weather',
        actionTarget: `${forecast.latitude.toFixed(4)},${forecast.longitude.toFixed(4)}`,
        metrics: { windMaxKmh: wRounded, thresholdKmh: threshUsed },
        resetCondition: `Clears after ${day.date} or if forecast wind drops below ${thresholds.windWarningKmh} km/h.`,
        scope: 'regional',
        createdAt: nowIso,
        updatedAt: forecast.fetchedAt
      });
    }
  }

  return alerts;
}

/**
 * Evaluates real APMC modal price changes strictly within identical
 * (marketId, commodityId, normalizedVariety, normalizedUnit) series.
 * Refuses single records, mixed units, mismatched markets, or invalid prices.
 */
export function evaluatePriceChangeAlerts(params: {
  district: string;
  records: NormalizedHistoricalRecord[];
  thresholds: AlertThresholds;
  lastUpdatedAt?: string | null;
  now?: Date;
}): { alerts: AlertRecord[]; status: AlertSourceStatus } {
  const { district, records, thresholds } = params;
  const now = params.now || new Date();
  const nowIso = now.toISOString();

  if (!records || records.length === 0) {
    return {
      alerts: [],
      status: {
        status: 'unavailable',
        source: 'Agmarknet / APMC Mandi Records',
        updatedAt: params.lastUpdatedAt || null,
        freshness: 'unavailable',
        message: 'No valid APMC market records available for price comparison.'
      }
    };
  }

  // Group strictly by marketId + commodityId + variety + unit
  const groups = new Map<string, NormalizedHistoricalRecord[]>();
  for (const r of records) {
    const unit = String(r.priceUnit || '').trim().toLowerCase();
    if (!unit || !r.marketId || !r.commodityId || !r.date) continue;
    if (!Number.isFinite(r.modalPrice) || r.modalPrice <= 0) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;

    // Optional district scoping (if market belongs to district or caller passed pre-filtered nearby)
    const varietyNorm = String(r.variety || 'default').trim().toLowerCase() || 'default';
    const key = `${r.marketId}|${normalizeCommodityKey(r.commodityId || r.commodity)}|${varietyNorm}|${unit}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const alerts: AlertRecord[] = [];
  let newestDateOverall: string | null = null;
  let comparableSeriesCount = 0;

  for (const [key, rawSeries] of groups.entries()) {
    // Collapse multiple observations on the same date (average modalPrice)
    const byDate = new Map<string, { sum: number; count: number; sample: NormalizedHistoricalRecord }>();
    for (const row of rawSeries) {
      if (!byDate.has(row.date)) {
        byDate.set(row.date, { sum: row.modalPrice, count: 1, sample: row });
      } else {
        const entry = byDate.get(row.date)!;
        entry.sum += row.modalPrice;
        entry.count += 1;
      }
    }
    const ordered = Array.from(byDate.entries())
      .map(([date, info]) => ({
        date,
        modalPrice: Math.round((info.sum / info.count) * 100) / 100,
        sample: info.sample
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (ordered.length < 2) continue; // Cannot compare from a single observation date
    comparableSeriesCount++;

    const latest = ordered[ordered.length - 1];
    if (!newestDateOverall || latest.date > newestDateOverall) newestDateOverall = latest.date;

    const latestMs = Date.parse(`${latest.date}T00:00:00Z`);
    const lookbackMs = thresholds.priceLookbackDays * 86_400_000;
    // Choose the most recent prior observation strictly before latest.date within lookback window
    const candidates = ordered.slice(0, -1).filter(p => latestMs - Date.parse(`${p.date}T00:00:00Z`) <= lookbackMs);
    const prior = candidates.length > 0 ? candidates[candidates.length - 1] : ordered[ordered.length - 2];
    if (!prior || prior.modalPrice <= 0) continue;

    const delta = Math.round((latest.modalPrice - prior.modalPrice) * 100) / 100;
    const pctChange = Math.round(((delta / prior.modalPrice) * 100) * 100) / 100;
    const absDelta = Math.abs(delta);
    const absPct = Math.abs(pctChange);

    // Threshold + documented reset condition check
    if (absPct < thresholds.pricePctThreshold && absDelta < thresholds.priceAbsThresholdInr) {
      continue;
    }

    const ageDays = Math.max(0, Math.floor((now.getTime() - latestMs) / 86_400_000));
    const isStale = ageDays > thresholds.priceMaxAgeDays;
    // Never present very old historical differences as live active alerts
    const freshness: AlertFreshness = isStale ? 'stale' : ageDays <= 2 ? 'live' : 'cached';
    const marketMeta = resolveMarketLocation(latest.sample.marketId || latest.sample.marketName);
    const alertDistrict = marketMeta?.district || latest.sample.district || district;
    const direction = delta >= 0 ? 'up' : 'down';
    const arrow = delta >= 0 ? '↑' : '↓';
    const sign = delta >= 0 ? '+' : '';
    const unit = latest.sample.priceUnit || '₹/quintal';
    const varietyLabel =
      latest.sample.variety && latest.sample.variety.toLowerCase() !== 'default'
        ? ` (${latest.sample.variety})`
        : '';
    const safeKey = key.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    const eventKey = `price_${direction}_${safeKey}_${latest.date}_vs_${prior.date}`;
    const severity: AlertSeverity = absPct >= thresholds.pricePctThreshold * 2 ? 'urgent' : 'warning';
    const expiresAt = new Date(now.getTime() + 7 * 86_400_000).toISOString();

    alerts.push({
      id: eventKey,
      eventKey,
      district: alertDistrict,
      marketId: latest.sample.marketId,
      marketName: latest.sample.marketName,
      commodityId: latest.sample.commodityId,
      commodity: latest.sample.commodity,
      affectedArea: `${latest.sample.marketName} APMC (${alertDistrict})`,
      type: 'price',
      severity,
      titleEn: `${latest.sample.commodity}${varietyLabel} ${sign}₹${Math.round(delta)} (${sign}${pctChange}%) at ${latest.sample.marketName}`,
      titleKn: `${latest.sample.marketName}: ${latest.sample.commodity}${varietyLabel} ${sign}₹${Math.round(delta)} (${sign}${pctChange}%)`,
      bodyEn: `Modal price changed from ₹${prior.modalPrice} (${prior.date}) to ₹${latest.modalPrice} (${latest.date}) ${unit}. Historical comparison only — not a forecast or guarantee.${isStale ? ` Note: latest reported date is ${ageDays} days old (stale).` : ''}`,
      bodyKn: `ಮಾದರಿ ಬೆಲೆ ₹${prior.modalPrice} (${prior.date}) ರಿಂದ ₹${latest.modalPrice} (${latest.date}) ${unit} ಗೆ ಬದಲಾಗಿದೆ. ಇದು ಹಿಂದಿನ ದಾಖಲೆಗಳ ಹೋಲಿಕೆ ಮಾತ್ರ — ಮುನ್ಸೂಚನೆ ಅಥವಾ ಖಾತರಿಯಲ್ಲ.${isStale ? ` ಗಮನಿಸಿ: ಈ ದಾಖಲೆ ${ageDays} ದಿನ ಹಳೆಯದು.` : ''}`,
      source: latest.sample.source || 'APMC Mandi Records',
      sourceType: 'apmc_mandi',
      sourceRecordRefs: [
        `${latest.sample.marketId}:${latest.sample.commodityId}:${prior.date}`,
        `${latest.sample.marketId}:${latest.sample.commodityId}:${latest.date}`
      ],
      timeWindowStart: `${prior.date}T00:00:00Z`,
      timeWindowEnd: `${latest.date}T23:59:59Z`,
      expiresAt,
      freshness,
      actionType: 'market',
      actionTarget: latest.sample.marketId,
      metrics: {
        oldPrice: prior.modalPrice,
        newPrice: latest.modalPrice,
        deltaInr: delta,
        pctChange,
        unit,
        priorDate: prior.date,
        latestDate: latest.date,
        ageDays,
        pctThreshold: thresholds.pricePctThreshold,
        absThresholdInr: thresholds.priceAbsThresholdInr,
        direction,
        arrow
      },
      resetCondition: `Re-arms when a newer observation date is published or change narrows below ${thresholds.priceResetPct}%.`,
      scope: 'regional',
      createdAt: nowIso,
      updatedAt: params.lastUpdatedAt || nowIso
    });
  }

  if (comparableSeriesCount === 0) {
    return {
      alerts: [],
      status: {
        status: 'unavailable',
        source: 'Agmarknet / APMC Mandi Records',
        updatedAt: params.lastUpdatedAt || null,
        freshness: 'unavailable',
        message: 'Insufficient comparable multi-date APMC records (at least 2 dates with matching market, crop, variety, and unit required).'
      }
    };
  }

  const newestAgeDays = newestDateOverall
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(`${newestDateOverall}T00:00:00Z`)) / 86_400_000))
    : 999;
  const staleOverall = newestAgeDays > thresholds.priceMaxAgeDays;

  return {
    alerts,
    status: {
      status: staleOverall ? 'stale' : 'ok',
      source: 'Agmarknet / APMC Mandi Records',
      updatedAt: params.lastUpdatedAt || (newestDateOverall ? `${newestDateOverall}T00:00:00Z` : null),
      freshness: staleOverall ? 'stale' : newestAgeDays <= 2 ? 'live' : 'cached',
      message: staleOverall
        ? `Comparable observations found (${comparableSeriesCount} series), but latest date (${newestDateOverall}) is ${newestAgeDays} days old.`
        : `Compared ${comparableSeriesCount} market/crop series (thresholds: ≥${thresholds.pricePctThreshold}% or ≥₹${thresholds.priceAbsThresholdInr}/unit).`
    }
  };
}

/**
 * Generates user-specific alerts strictly from real persisted farm plan & diagnosis records.
 */
export function evaluateUserRecordAlerts(params: {
  uid: string;
  district: string;
  activePlan?: any | null;
  diagnoses?: any[];
  now?: Date;
}): { alerts: AlertRecord[]; statuses: Pick<AlertSourceStatusMap, 'disease' | 'cash' | 'follow_up' | 'insurance'> } {
  const { uid, district, activePlan, diagnoses } = params;
  const now = params.now || new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + 14 * 86_400_000).toISOString();
  const alerts: AlertRecord[] = [];

  // 1. Cash-flow shortfall alert (only if real saved farm plan has negative month)
  const monthlyCash: any[] =
    activePlan?.cashFlow?.monthly ||
    activePlan?.monthlyCashFlow ||
    activePlan?.months ||
    [];
  const shortfallMonths = Array.isArray(monthlyCash)
    ? monthlyCash.filter(m => {
        const bal = Number(m?.closingBalance ?? m?.closingBalanceInr ?? m?.balance ?? m?.netCashInr);
        return Number.isFinite(bal) && bal < 0;
      })
    : [];

  if (activePlan && shortfallMonths.length > 0) {
    const first = shortfallMonths[0];
    const monthLabel = String(first.month || first.label || 'Upcoming month');
    const balNum = Number(first.closingBalance ?? first.closingBalanceInr ?? first.balance ?? first.netCashInr);
    const id = `cash_gap_${uid}_${monthLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    alerts.push({
      id,
      eventKey: id,
      district,
      type: 'cash',
      severity: 'warning',
      titleEn: `Projected cash shortfall in ${monthLabel} (₹${Math.abs(Math.round(balNum))})`,
      titleKn: `${monthLabel} ತಿಂಗಳಲ್ಲಿ ಹಣಕಾಸಿನ ಕೊರತೆ ಸಾಧ್ಯತೆ (₹${Math.abs(Math.round(balNum))})`,
      bodyEn: `Based on your saved farm plan (${activePlan.planId || 'active plan'}), ${monthLabel} projects a negative closing balance. Review scenarios or adjust timing.`,
      bodyKn: `ನಿಮ್ಮ ಉಳಿಸಿದ ಕೃಷಿ ಯೋಜನೆಯ ಪ್ರಕಾರ ${monthLabel} ತಿಂಗಳಲ್ಲಿ ನಕಾರಾತ್ಮಕ ಶಿಲ್ಕು ಕಂಡುಬಂದಿದೆ. ಪರ್ಯಾಯ ಯೋಜನೆ ಪರಿಶೀಲಿಸಿ.`,
      source: 'Your Saved Farm Plan',
      sourceType: 'user_record',
      sourceRecordRefs: [String(activePlan.planId || 'active_plan')],
      freshness: 'live',
      expiresAt,
      actionType: 'plan',
      actionTarget: 'plan',
      scope: 'user',
      ownerUid: uid,
      createdAt: nowIso,
      updatedAt: activePlan.updatedAt || nowIso
    });
  }

  // 2. Disease / follow-up alerts (only from real persisted user diagnoses)
  const diagList = Array.isArray(diagnoses) ? diagnoses : [];
  let diseaseCount = 0;
  let followUpCount = 0;
  for (const d of diagList.slice(0, 5)) {
    if (d?.diagnosticStatus !== 'AI_DIAGNOSIS_COMPLETED') continue;
    const isUnhealthy = d?.healthClassification && d.healthClassification !== 'HEALTHY' && d.healthClassification !== 'UNKNOWN';
    if (isUnhealthy && d?.needsExpert && diseaseCount < 2) {
      diseaseCount++;
      const dId = String(d.diagnosisId || d.id || '');
      const name = String(d.diagnosis?.nameEn || d.healthClassification);
      const id = `disease_diag_${uid}_${dId}`;
      alerts.push({
        id,
        eventKey: id,
        district,
        type: 'disease',
        severity: 'warning',
        titleEn: `Expert review suggested for ${d.crop || 'crop'}: ${name}`,
        titleKn: `${d.crop || 'ಬೆಳೆ'} (${name}) ತಜ್ಞರ ಪರಿಶೀಲನೆ ಶಿಫಾರಸು`,
        bodyEn: `Your recorded scan (${dId}) flagged ${name} with uncalibrated AI-estimated confidence. Escalate to an agronomist or monitor symptoms.`,
        bodyKn: `ನಿಮ್ಮ ಸ್ಕ್ಯಾನ್ (${dId}) ನಲ್ಲಿ ${name} ಪತ್ತೆಯಾಗಿದೆ (AI ಅಂದಾಜು). ತಜ್ಞರ ಸಲಹೆ ಪಡೆಯಿರಿ.`,
        source: 'Your Crop Diagnosis Record',
        sourceType: 'user_record',
        sourceRecordRefs: [dId],
        freshness: 'live',
        expiresAt,
        actionType: 'scan',
        actionTarget: dId,
        scope: 'user',
        ownerUid: uid,
        createdAt: d.createdAt || nowIso,
        updatedAt: d.createdAt || nowIso
      });
    } else if (isUnhealthy && followUpCount < 2) {
      const createdMs = Date.parse(String(d.createdAt || ''));
      const ageDays = Number.isFinite(createdMs) ? Math.floor((now.getTime() - createdMs) / 86_400_000) : 0;
      if (ageDays >= 7 && (!Array.isArray(d.followUps) || d.followUps.length === 0)) {
        followUpCount++;
        const dId = String(d.diagnosisId || d.id || '');
        const id = `followup_diag_${uid}_${dId}`;
        alerts.push({
          id,
          eventKey: id,
          district,
          type: 'follow_up',
          severity: 'info',
          titleEn: `Follow-up scan due for ${d.crop || 'crop'} (${ageDays} days since last scan)`,
          titleKn: `${d.crop || 'ಬೆಳೆ'} ಮರು-ಸ್ಕ್ಯಾನ್ ಸಮಯ (ಕಳೆದ ಸ್ಕ್ಯಾನ್‌ನಿಂದ ${ageDays} ದಿನಗಳು)`,
          bodyEn: `Check whether symptoms improved since your scan on ${String(d.createdAt || '').slice(0, 10)}.`,
          bodyKn: `${String(d.createdAt || '').slice(0, 10)} ರ ಸ್ಕ್ಯಾನ್ ನಂತರ ರೋಗಲಕ್ಷಣಗಳು ಸುಧಾರಿಸಿವೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.`,
          source: 'Your Crop Diagnosis Record',
          sourceType: 'user_record',
          sourceRecordRefs: [dId],
          freshness: 'live',
          expiresAt,
          actionType: 'scan',
          actionTarget: dId,
          scope: 'user',
          ownerUid: uid,
          createdAt: nowIso,
          updatedAt: nowIso
        });
      }
    }
  }

  return {
    alerts,
    statuses: {
      cash: activePlan
        ? {
            status: 'ok',
            source: 'Your Saved Farm Plan',
            updatedAt: activePlan.updatedAt || null,
            freshness: 'live',
            message: shortfallMonths.length > 0 ? `${shortfallMonths.length} shortfall month(s) detected.` : 'No projected shortfalls in saved plan.'
          }
        : {
            status: 'unavailable',
            source: 'Your Saved Farm Plan',
            updatedAt: null,
            freshness: 'unavailable',
            message: 'No saved farm plan found for your account.'
          },
      disease: diagList.length > 0
        ? {
            status: 'ok',
            source: 'Your Crop Diagnosis History',
            updatedAt: diagList[0]?.createdAt || null,
            freshness: 'live',
            message: 'Evaluated from your personal recorded scans (no unverified regional outbreak feed configured).'
          }
        : {
            status: 'unavailable',
            source: 'Your Crop Diagnosis History',
            updatedAt: null,
            freshness: 'unavailable',
            message: 'No personal crop scans recorded yet. No live regional disease outbreak feed is configured.'
          },
      follow_up: diagList.length > 0
        ? {
            status: 'ok',
            source: 'Your Crop Diagnosis History',
            updatedAt: diagList[0]?.createdAt || null,
            freshness: 'live',
            message: followUpCount > 0 ? `${followUpCount} follow-up scan(s) due.` : 'No overdue follow-up scans.'
          }
        : {
            status: 'unavailable',
            source: 'Your Crop Diagnosis History',
            updatedAt: null,
            freshness: 'unavailable',
            message: 'No prior scans available to schedule follow-ups.'
          },
      insurance: {
        status: 'unavailable',
        source: 'PMFBY / Crop Insurance Portal',
        updatedAt: null,
        freshness: 'unavailable',
        message: 'No live crop insurance enrollment or deadline feed is configured.'
      }
    }
  };
}

/**
 * Checks whether a timestamp falls within user quiet hours (HH:MM in Asia/Kolkata).
 * Severe weather (`severity === 'critical'`) can bypass quiet hours when enabled.
 */
export function shouldSuppressForQuietHours(params: {
  alert: AlertRecord;
  prefs: Pick<AlertPreferences, 'quietHoursEnabled' | 'quietHoursStart' | 'quietHoursEnd' | 'severeWeatherBypassQuietHours'>;
  now?: Date;
}): boolean {
  const { alert, prefs } = params;
  if (!prefs.quietHoursEnabled) return false;
  if (
    alert.type === 'weather' &&
    alert.severity === 'critical' &&
    prefs.severeWeatherBypassQuietHours
  ) {
    return false;
  }

  const now = params.now || new Date();
  // Convert to Asia/Kolkata HH:MM
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now);
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const current = toMinutes(parts);
  const start = toMinutes(prefs.quietHoursStart);
  const end = toMinutes(prefs.quietHoursEnd);

  if (start === end) return false;
  if (start > end) {
    // Overnight window e.g. 22:00 -> 07:00
    return current >= start || current < end;
  }
  return current >= start && current < end;
}

export function isAlertExpired(alert: AlertRecord, now: Date = new Date()): boolean {
  if (!alert.expiresAt) return false;
  const expMs = Date.parse(alert.expiresAt);
  return Number.isFinite(expMs) && expMs < now.getTime();
}

export interface AlertsMetaAdapter {
  saveAlert(alert: AlertRecord): Promise<void>;
  listRegionalAlerts(district: string): Promise<AlertRecord[]>;
  getReadAlertIds(uid: string): Promise<string[]>;
  markRead(uid: string, alertIds: string[]): Promise<void>;
  getPreferences(uid: string): Promise<AlertPreferences | null>;
  savePreferences(prefs: AlertPreferences): Promise<void>;
  upsertToken(record: AlertTokenRecord): Promise<void>;
  listTokensForDistrict(district: string): Promise<AlertTokenRecord[]>;
  deleteTokens(uid: string, token?: string): Promise<number>;
  markTokenInvalid(tokenId: string): Promise<void>;
  getDeliveryLog(uid: string, alertId: string): Promise<AlertDeliveryLog | null>;
  saveDeliveryLog(log: AlertDeliveryLog): Promise<void>;
}

function hashTokenId(token: string): string {
  // Deterministic non-secret key for storage docs (do not expose raw tokens in logs)
  let h1 = 0xdeadbeef ^ token.length;
  let h2 = 0x41c6ce57 ^ token.length;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `atok_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export class InMemoryAlertsMetaStore implements AlertsMetaAdapter {
  public alerts = new Map<string, AlertRecord>();
  public readStates = new Map<string, Set<string>>();
  public prefs = new Map<string, AlertPreferences>();
  public tokens = new Map<string, AlertTokenRecord>();
  public deliveries = new Map<string, AlertDeliveryLog>();

  async saveAlert(alert: AlertRecord): Promise<void> {
    this.alerts.set(alert.id, structuredClone(alert));
  }

  async listRegionalAlerts(district: string): Promise<AlertRecord[]> {
    const key = district.trim().toLowerCase();
    return Array.from(this.alerts.values())
      .filter(a => (a.district || '').trim().toLowerCase() === key && a.scope !== 'user')
      .map(a => structuredClone(a));
  }

  async getReadAlertIds(uid: string): Promise<string[]> {
    return Array.from(this.readStates.get(uid) || []);
  }

  async markRead(uid: string, alertIds: string[]): Promise<void> {
    if (!this.readStates.has(uid)) this.readStates.set(uid, new Set());
    const set = this.readStates.get(uid)!;
    for (const id of alertIds) {
      if (id.trim()) set.add(id.trim());
    }
  }

  async getPreferences(uid: string): Promise<AlertPreferences | null> {
    const p = this.prefs.get(uid);
    return p ? structuredClone(p) : null;
  }

  async savePreferences(prefs: AlertPreferences): Promise<void> {
    this.prefs.set(prefs.uid, structuredClone(prefs));
  }

  async upsertToken(record: AlertTokenRecord): Promise<void> {
    this.tokens.set(record.id, structuredClone(record));
  }

  async listTokensForDistrict(district: string): Promise<AlertTokenRecord[]> {
    const d = district.trim().toLowerCase();
    return Array.from(this.tokens.values())
      .filter(t => t.optedIn && !t.invalidatedAt && t.district.trim().toLowerCase() === d)
      .map(t => structuredClone(t));
  }

  async deleteTokens(uid: string, token?: string): Promise<number> {
    let count = 0;
    const tid = token ? hashTokenId(token) : null;
    for (const [k, rec] of Array.from(this.tokens.entries())) {
      if (rec.uid === uid && (!tid || k === tid)) {
        this.tokens.delete(k);
        count++;
      }
    }
    return count;
  }

  async markTokenInvalid(tokenId: string): Promise<void> {
    const rec = this.tokens.get(tokenId);
    if (rec) {
      rec.optedIn = false;
      rec.invalidatedAt = new Date().toISOString();
    }
  }

  async getDeliveryLog(uid: string, alertId: string): Promise<AlertDeliveryLog | null> {
    const l = this.deliveries.get(`${uid}_${alertId}`);
    return l ? structuredClone(l) : null;
  }

  async saveDeliveryLog(log: AlertDeliveryLog): Promise<void> {
    this.deliveries.set(log.id, structuredClone(log));
  }
}

export class DualAlertsMetaStore implements AlertsMetaAdapter {
  private readonly fbDb: FirebaseFirestore.Firestore | null;
  private readonly useMongo: boolean;
  private readonly mem = new InMemoryAlertsMetaStore();

  constructor(fbApp?: admin.app.App | null) {
    const cfg = resolveDbConfig();
    const dbId = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-android-treeofli-dfdc9d31-0937-4fc9-944d-fbc845c9cdb5';
    this.fbDb =
      fbApp && (cfg.mode === 'firebase' || cfg.mode === 'dual')
        ? dbId
          ? getFirestore(fbApp, dbId)
          : getFirestore(fbApp)
        : null;
    this.useMongo = Boolean(cfg.mongoUri && (cfg.mode === 'mongo' || cfg.mode === 'dual'));
  }

  private async mongo(): Promise<Db | null> {
    if (!this.useMongo) return null;
    const db = getMongoDb();
    if (db) return db;
    return connectMongo().catch(() => null);
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    const clean = sanitizeForPersistence(alert);
    await this.mem.saveAlert(alert);
    const districtDoc = (alert.district || 'haveri').trim().toLowerCase();

    if (this.fbDb) {
      await this.fbDb
        .collection('alerts')
        .doc(districtDoc)
        .collection('items')
        .doc(alert.id)
        .set(clean, { merge: true })
        .catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('alerts')
        .updateOne({ _id: alert.id as any }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }

  async listRegionalAlerts(district: string): Promise<AlertRecord[]> {
    const districtDoc = (district || 'haveri').trim().toLowerCase();
    if (this.fbDb) {
      try {
        const snap = await this.fbDb
          .collection('alerts')
          .doc(districtDoc)
          .collection('items')
          .orderBy('createdAt', 'desc')
          .limit(100)
          .get();
        if (!snap.empty) {
          return snap.docs.map(d => d.data() as AlertRecord);
        }
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      try {
        const rows = await mdb
          .collection('alerts')
          .find({ district: { $regex: `^${districtDoc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray();
        if (rows.length > 0) {
          return rows.map(({ _id, ...rest }: any) => rest as AlertRecord);
        }
      } catch {}
    }
    return this.mem.listRegionalAlerts(district);
  }

  async getReadAlertIds(uid: string): Promise<string[]> {
    const out = new Set<string>(await this.mem.getReadAlertIds(uid));
    if (this.fbDb) {
      try {
        const snap = await this.fbDb.collection('users').doc(uid).collection('alertState').get();
        snap.docs.forEach(d => {
          const data = d.data();
          if (data?.read === true) out.add(String(data.alertId || d.id));
        });
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      try {
        const docs = await mdb.collection('user_alert_states').find({ uid, read: true }).toArray();
        docs.forEach((d: any) => out.add(String(d.alertId || d.stateId)));
      } catch {}
    }
    return Array.from(out);
  }

  async markRead(uid: string, alertIds: string[]): Promise<void> {
    await this.mem.markRead(uid, alertIds);
    const now = new Date().toISOString();
    const cleanedIds = alertIds.map(i => String(i || '').trim()).filter(Boolean).slice(0, 200);
    if (cleanedIds.length === 0) return;

    if (this.fbDb) {
      try {
        const b = this.fbDb.batch();
        for (const id of cleanedIds) {
          b.set(
            this.fbDb.collection('users').doc(uid).collection('alertState').doc(id),
            { uid, alertId: id, stateId: id, read: true, readAt: now },
            { merge: true }
          );
        }
        await b.commit();
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('user_alert_states')
        .bulkWrite(
          cleanedIds.map(id => ({
            updateOne: {
              filter: { uid, stateId: id },
              update: { $set: { uid, alertId: id, stateId: id, read: true, readAt: now } },
              upsert: true
            }
          }))
        )
        .catch(() => {});
    }
  }

  async getPreferences(uid: string): Promise<AlertPreferences | null> {
    if (this.fbDb) {
      try {
        const snap = await this.fbDb.collection('users').doc(uid).collection('alertPreferences').doc('default').get();
        if (snap.exists) return snap.data() as AlertPreferences;
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      try {
        const doc: any = await mdb.collection('user_alert_preferences').findOne({ _id: uid as any });
        if (doc) {
          const { _id, ...rest } = doc;
          return rest as AlertPreferences;
        }
      } catch {}
    }
    return this.mem.getPreferences(uid);
  }

  async savePreferences(prefs: AlertPreferences): Promise<void> {
    const clean = sanitizeForPersistence(prefs);
    await this.mem.savePreferences(prefs);
    if (this.fbDb) {
      await this.fbDb
        .collection('users')
        .doc(prefs.uid)
        .collection('alertPreferences')
        .doc('default')
        .set(clean, { merge: true })
        .catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('user_alert_preferences')
        .updateOne({ _id: prefs.uid as any }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }

  async upsertToken(record: AlertTokenRecord): Promise<void> {
    const clean = sanitizeForPersistence(record);
    await this.mem.upsertToken(record);
    if (this.fbDb) {
      await this.fbDb.collection('alertNotificationTokens').doc(record.id).set(clean, { merge: true }).catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('alert_notification_tokens')
        .updateOne({ _id: record.id as any }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }

  async listTokensForDistrict(district: string): Promise<AlertTokenRecord[]> {
    const d = district.trim().toLowerCase();
    const byId = new Map<string, AlertTokenRecord>();
    for (const t of await this.mem.listTokensForDistrict(district)) byId.set(t.id, t);

    const mdb = await this.mongo();
    if (mdb) {
      try {
        const rows = await mdb
          .collection('alert_notification_tokens')
          .find({
            optedIn: true,
            district: { $regex: `^${d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }
          })
          .toArray();
        for (const r of rows as any[]) {
          if (!r.invalidatedAt) {
            const { _id, ...rest } = r;
            byId.set(rest.id, rest as AlertTokenRecord);
          }
        }
      } catch {}
    } else if (this.fbDb) {
      try {
        const snap = await this.fbDb
          .collection('alertNotificationTokens')
          .where('optedIn', '==', true)
          .get();
        for (const doc of snap.docs) {
          const data = doc.data() as AlertTokenRecord;
          if (!data.invalidatedAt && data.district.trim().toLowerCase() === d) {
            byId.set(data.id, data);
          }
        }
      } catch {}
    }
    return Array.from(byId.values());
  }

  async deleteTokens(uid: string, token?: string): Promise<number> {
    let deleted = await this.mem.deleteTokens(uid, token);
    const tid = token ? hashTokenId(token) : null;
    if (this.fbDb) {
      try {
        if (tid) {
          const ref = this.fbDb.collection('alertNotificationTokens').doc(tid);
          const snap = await ref.get();
          if (snap.exists && snap.data()?.uid === uid) {
            await ref.delete();
            deleted = Math.max(deleted, 1);
          }
        } else {
          const snap = await this.fbDb.collection('alertNotificationTokens').where('uid', '==', uid).get();
          if (!snap.empty) {
            const b = this.fbDb.batch();
            snap.docs.forEach(d => b.delete(d.ref));
            await b.commit();
            deleted = Math.max(deleted, snap.size);
          }
        }
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      try {
        const res = await mdb
          .collection('alert_notification_tokens')
          .deleteMany(tid ? { _id: tid as any, uid } : { uid });
        deleted = Math.max(deleted, res.deletedCount || 0);
      } catch {}
    }
    return deleted;
  }

  async markTokenInvalid(tokenId: string): Promise<void> {
    await this.mem.markTokenInvalid(tokenId);
    const now = new Date().toISOString();
    if (this.fbDb) {
      await this.fbDb
        .collection('alertNotificationTokens')
        .doc(tokenId)
        .set({ optedIn: false, invalidatedAt: now }, { merge: true })
        .catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('alert_notification_tokens')
        .updateOne({ _id: tokenId as any }, { $set: { optedIn: false, invalidatedAt: now } })
        .catch(() => {});
    }
  }

  async getDeliveryLog(uid: string, alertId: string): Promise<AlertDeliveryLog | null> {
    const id = `${uid}_${alertId}`;
    const memHit = await this.mem.getDeliveryLog(uid, alertId);
    if (memHit) return memHit;
    if (this.fbDb) {
      try {
        const snap = await this.fbDb.collection('alertDeliveryLogs').doc(id).get();
        if (snap.exists) return snap.data() as AlertDeliveryLog;
      } catch {}
    }
    const mdb = await this.mongo();
    if (mdb) {
      try {
        const doc: any = await mdb.collection('alert_delivery_logs').findOne({ _id: id as any });
        if (doc) {
          const { _id, ...rest } = doc;
          return rest as AlertDeliveryLog;
        }
      } catch {}
    }
    return null;
  }

  async saveDeliveryLog(log: AlertDeliveryLog): Promise<void> {
    const clean = sanitizeForPersistence(log);
    await this.mem.saveDeliveryLog(log);
    if (this.fbDb) {
      await this.fbDb.collection('alertDeliveryLogs').doc(log.id).set(clean, { merge: true }).catch(() => {});
    }
    const mdb = await this.mongo();
    if (mdb) {
      await mdb
        .collection('alert_delivery_logs')
        .updateOne({ _id: log.id as any }, { $set: clean }, { upsert: true })
        .catch(() => {});
    }
  }
}

export interface AlertFcmSender {
  sendToToken(params: {
    token: string;
    title: string;
    body: string;
    data: Record<string, string>;
  }): Promise<{ messageId: string }>;
}

export function createFirebaseAlertFcmSender(app: admin.app.App | null): AlertFcmSender | null {
  if (!app) return null;
  return {
    async sendToToken({ token, title, body, data }) {
      const messageId = await admin.messaging(app).send({
        token,
        notification: { title, body },
        data,
        android: {
          priority: data.severity === 'critical' ? 'high' : 'normal',
          notification: { channelId: DEFAULT_ALERT_FCM_CHANNEL }
        }
      });
      return { messageId };
    }
  };
}

export function defaultAlertPreferences(uid: string, district = 'Haveri'): AlertPreferences {
  return {
    uid,
    district,
    weather: true,
    price: true,
    disease: true,
    cash: true,
    insurance: false,
    follow_up: true,
    pushEnabled: false,
    quietHoursEnabled: true,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    severeWeatherBypassQuietHours: true,
    updatedAt: new Date().toISOString()
  };
}

export class AlertsService {
  private readonly store: AlertsMetaAdapter;
  private readonly weatherProvider: WeatherProvider;
  private readonly fcmSender: AlertFcmSender | null;
  private readonly thresholds: AlertThresholds;
  private readonly weatherCache = new Map<string, { expiresAt: number; forecast: WeatherDailyForecast }>();
  private readonly WEATHER_CACHE_TTL_MS = 15 * 60_000;

  constructor(options: {
    store: AlertsMetaAdapter;
    weatherProvider?: WeatherProvider;
    fcmSender?: AlertFcmSender | null;
    thresholds?: AlertThresholds;
  }) {
    this.store = options.store;
    this.thresholds = options.thresholds || resolveAlertThresholds();
    this.weatherProvider = options.weatherProvider || createOpenMeteoProvider(this.thresholds.weatherApiBaseUrl);
    this.fcmSender = options.fcmSender || null;
  }

  getThresholds(): AlertThresholds {
    return { ...this.thresholds };
  }

  async refreshRegionalAlerts(params: {
    district: string;
    lat?: number;
    lng?: number;
    mandiRecords: NormalizedHistoricalRecord[];
    mandiLastUpdatedAt?: string | null;
    force?: boolean;
    now?: Date;
  }): Promise<{
    alerts: AlertRecord[];
    sourceStatus: Pick<AlertSourceStatusMap, 'weather' | 'price'>;
    generatedAt: string;
  }> {
    const now = params.now || new Date();
    const district = params.district.trim() || 'Haveri';
    const generated: AlertRecord[] = [];

    // 1. Weather forecast alerts
    let weatherStatus: AlertSourceStatus;
    let coords: { lat: number; lng: number } | null =
      params.lat !== undefined && params.lng !== undefined && Number.isFinite(params.lat) && Number.isFinite(params.lng)
        ? { lat: params.lat, lng: params.lng }
        : null;
    if (!coords) {
      const resolved = resolveAreaCoordinates({ district });
      if (resolved) coords = { lat: resolved.lat, lng: resolved.lng };
    }

    if (!coords) {
      weatherStatus = {
        status: 'unavailable',
        source: 'Open-Meteo Forecast API',
        updatedAt: null,
        freshness: 'unavailable',
        message: `No reference coordinates configured for district '${district}'.`
      };
    } else {
      const cacheKey = `${coords.lat.toFixed(2)}:${coords.lng.toFixed(2)}`;
      const cached = this.weatherCache.get(cacheKey);
      try {
        let forecast: WeatherDailyForecast;
        let freshness: AlertFreshness = 'live';
        if (!params.force && cached && cached.expiresAt > now.getTime()) {
          forecast = cached.forecast;
          freshness = 'cached';
        } else {
          forecast = await this.weatherProvider.fetchDailyForecast(
            coords.lat,
            coords.lng,
            this.thresholds.weatherTimeoutMs
          );
          this.weatherCache.set(cacheKey, {
            expiresAt: now.getTime() + this.WEATHER_CACHE_TTL_MS,
            forecast
          });
        }
        const weatherAlerts = evaluateWeatherAlerts({
          district,
          forecast,
          thresholds: this.thresholds,
          now
        }).map(a => ({ ...a, freshness }));
        generated.push(...weatherAlerts);
        weatherStatus = {
          status: 'ok',
          source: forecast.source,
          updatedAt: forecast.fetchedAt,
          freshness,
          message:
            weatherAlerts.length > 0
              ? `${weatherAlerts.length} forecast threshold alert(s) active for ${district}.`
              : `No forecast thresholds exceeded for ${district} (next 3 days).`
        };
      } catch (err: any) {
        weatherStatus = {
          status: 'unavailable',
          source: 'Open-Meteo Forecast API',
          updatedAt: cached?.forecast?.fetchedAt || null,
          freshness: cached ? 'stale' : 'unavailable',
          message: `Weather forecast source unreachable (${String(err?.message || 'timeout')}).`
        };
      }
    }

    // 2. APMC price change alerts (only valid multi-date matching series)
    const priceResult = evaluatePriceChangeAlerts({
      district,
      records: params.mandiRecords,
      thresholds: this.thresholds,
      lastUpdatedAt: params.mandiLastUpdatedAt || null,
      now
    });
    generated.push(...priceResult.alerts);

    // Persist idempotently (upsert by deterministic ID)
    for (const alert of generated) {
      await this.store.saveAlert(alert);
    }

    return {
      alerts: generated,
      sourceStatus: {
        weather: weatherStatus,
        price: priceResult.status
      },
      generatedAt: now.toISOString()
    };
  }

  async listAlertsForUser(params: {
    uid: string;
    district: string;
    typeFilter?: string;
    unreadOnly?: boolean;
    includeExpired?: boolean;
    limit?: number;
    offset?: number;
    activePlan?: any | null;
    diagnoses?: any[];
    liveSourceStatus?: Partial<AlertSourceStatusMap>;
    now?: Date;
  }): Promise<{
    alerts: AlertRecord[];
    total: number;
    unreadCount: number;
    sourceStatus: AlertSourceStatusMap;
    thresholds: AlertThresholds;
    pagination: { limit: number; offset: number; hasMore: boolean };
  }> {
    const now = params.now || new Date();
    const district = params.district.trim() || 'Haveri';
    const limit = Math.max(1, Math.min(100, params.limit || 25));
    const offset = Math.max(0, params.offset || 0);

    const [regionalRaw, readIds] = await Promise.all([
      this.store.listRegionalAlerts(district),
      this.store.getReadAlertIds(params.uid)
    ]);
    const readSet = new Set(readIds);

    const userEval = evaluateUserRecordAlerts({
      uid: params.uid,
      district,
      activePlan: params.activePlan,
      diagnoses: params.diagnoses,
      now
    });

    const combinedMap = new Map<string, AlertRecord>();
    for (const a of [...regionalRaw, ...userEval.alerts]) {
      if (!params.includeExpired && isAlertExpired(a, now)) continue;
      combinedMap.set(a.id, { ...a, isRead: readSet.has(a.id) });
    }

    const severityRank: Record<string, number> = { critical: 0, urgent: 1, warning: 2, info: 3 };
    const allAlerts = Array.from(combinedMap.values()).sort((a, b) => {
      const sDiff = (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9);
      if (sDiff !== 0) return sDiff;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    const unreadCount = allAlerts.filter(a => !a.isRead).length;
    const filtered = allAlerts.filter(a => {
      if (params.typeFilter && params.typeFilter !== 'all' && a.type !== params.typeFilter) return false;
      if (params.unreadOnly && a.isRead) return false;
      return true;
    });

    const page = filtered.slice(offset, offset + limit);

    const sourceStatus: AlertSourceStatusMap = {
      weather: params.liveSourceStatus?.weather || {
        status: regionalRaw.some(a => a.type === 'weather') ? 'ok' : 'unavailable',
        source: 'Open-Meteo Forecast API',
        updatedAt: regionalRaw.find(a => a.type === 'weather')?.updatedAt || null,
        freshness: regionalRaw.find(a => a.type === 'weather')?.freshness || 'unavailable',
        message: regionalRaw.some(a => a.type === 'weather')
          ? 'Showing persisted weather forecast alerts.'
          : 'No active weather alerts cached. Tap refresh to check live forecast.'
      },
      price: params.liveSourceStatus?.price || {
        status: regionalRaw.some(a => a.type === 'price') ? 'ok' : 'unavailable',
        source: 'Agmarknet / APMC Mandi Records',
        updatedAt: regionalRaw.find(a => a.type === 'price')?.updatedAt || null,
        freshness: regionalRaw.find(a => a.type === 'price')?.freshness || 'unavailable',
        message: regionalRaw.some(a => a.type === 'price')
          ? 'Showing persisted APMC price change alerts.'
          : 'No qualifying APMC price change alerts yet.'
      },
      ...userEval.statuses
    };

    return {
      alerts: page,
      total: filtered.length,
      unreadCount,
      sourceStatus,
      thresholds: this.getThresholds(),
      pagination: { limit, offset, hasMore: offset + limit < filtered.length }
    };
  }

  async markAlertRead(uid: string, alertId: string): Promise<void> {
    if (!alertId || !alertId.trim()) throw new Error('ALERT_ID_REQUIRED');
    await this.store.markRead(uid, [alertId.trim()]);
  }

  async markAllRead(uid: string, district: string, explicitIds?: string[]): Promise<number> {
    let ids = explicitIds && explicitIds.length > 0 ? explicitIds : [];
    if (ids.length === 0) {
      const reg = await this.store.listRegionalAlerts(district);
      ids = reg.map(a => a.id);
    }
    if (ids.length > 0) await this.store.markRead(uid, ids);
    return ids.length;
  }

  async getPreferences(uid: string, fallbackDistrict = 'Haveri'): Promise<AlertPreferences> {
    const existing = await this.store.getPreferences(uid);
    return existing || defaultAlertPreferences(uid, fallbackDistrict);
  }

  async updatePreferences(uid: string, raw: unknown): Promise<AlertPreferences> {
    const parsed = AlertPreferencesSchema.parse(raw);
    const record: AlertPreferences = {
      ...parsed,
      uid,
      updatedAt: new Date().toISOString()
    };
    await this.store.savePreferences(record);
    return record;
  }

  async registerAlertToken(params: {
    uid: string;
    token: string;
    district: string;
    optedIn: boolean;
    platform?: 'android' | 'web';
  }): Promise<Omit<AlertTokenRecord, 'token'>> {
    const cleanToken = String(params.token || '').trim();
    if (cleanToken.length < 10) throw new Error('INVALID_FCM_TOKEN');
    const id = hashTokenId(cleanToken);
    const rec: AlertTokenRecord = {
      id,
      token: cleanToken,
      uid: params.uid,
      district: params.district.trim() || 'Haveri',
      optedIn: params.optedIn,
      platform: params.platform || 'android',
      updatedAt: new Date().toISOString(),
      invalidatedAt: null
    };
    await this.store.upsertToken(rec);
    const { token: _omitted, ...safe } = rec;
    return safe;
  }

  async deleteAlertToken(uid: string, token?: string): Promise<number> {
    return this.store.deleteTokens(uid, token);
  }

  /**
   * Dispatches opted-in weather & price push notifications with per-user+alert dedup,
   * quiet-hours enforcement, severe-weather bypass, and token invalidation handling.
   * Defaults to dry-run unless SEND_ALERT_NOTIFICATIONS === 'true' AND dryRun === false.
   */
  async dispatchPushAlerts(params: {
    alerts: AlertRecord[];
    dryRun?: boolean;
    now?: Date;
  }): Promise<{ sent: number; skipped: number; dryRun: number; failed: number }> {
    const now = params.now || new Date();
    const allowLiveSend = params.dryRun === false && process.env.SEND_ALERT_NOTIFICATIONS === 'true';
    const summary = { sent: 0, skipped: 0, dryRun: 0, failed: 0 };

    for (const alert of params.alerts) {
      if (isAlertExpired(alert, now)) continue;
      if (alert.type !== 'weather' && alert.type !== 'price') continue;

      const tokens = await this.store.listTokensForDistrict(alert.district);
      for (const tok of tokens) {
        const existing = await this.store.getDeliveryLog(tok.uid, alert.id);
        if (existing && (existing.status === 'SENT' || existing.status === 'DRY_RUN')) {
          summary.skipped++;
          continue;
        }
        const prefs = await this.getPreferences(tok.uid, alert.district);
        const categoryAllowed = alert.type === 'weather' ? prefs.weather : prefs.price;
        if (!prefs.pushEnabled || !categoryAllowed) {
          await this.store.saveDeliveryLog({
            id: `${tok.uid}_${alert.id}`,
            uid: tok.uid,
            alertId: alert.id,
            type: alert.type,
            status: 'SKIPPED_OPT_OUT',
            attemptedAt: now.toISOString()
          });
          summary.skipped++;
          continue;
        }

        if (shouldSuppressForQuietHours({ alert, prefs, now })) {
          await this.store.saveDeliveryLog({
            id: `${tok.uid}_${alert.id}`,
            uid: tok.uid,
            alertId: alert.id,
            type: alert.type,
            status: 'SKIPPED_QUIET_HOURS',
            attemptedAt: now.toISOString()
          });
          summary.skipped++;
          continue;
        }

        if (!allowLiveSend || !this.fcmSender) {
          await this.store.saveDeliveryLog({
            id: `${tok.uid}_${alert.id}`,
            uid: tok.uid,
            alertId: alert.id,
            type: alert.type,
            status: 'DRY_RUN',
            attemptedAt: now.toISOString()
          });
          summary.dryRun++;
          continue;
        }

        try {
          await this.fcmSender.sendToToken({
            token: tok.token,
            title: alert.titleEn,
            body: alert.bodyEn.slice(0, 180),
            data: {
              type: 'farm_alert',
              alertId: alert.id,
              alertType: alert.type,
              severity: alert.severity,
              alertRoute: alert.type === 'price' ? 'market' : 'alerts',
              marketId: alert.marketId || ''
            }
          });
          await this.store.saveDeliveryLog({
            id: `${tok.uid}_${alert.id}`,
            uid: tok.uid,
            alertId: alert.id,
            type: alert.type,
            status: 'SENT',
            attemptedAt: now.toISOString()
          });
          summary.sent++;
        } catch (err: any) {
          const code = String(err?.code || err?.message || '');
          if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token')) {
            await this.store.markTokenInvalid(tok.id);
          }
          await this.store.saveDeliveryLog({
            id: `${tok.uid}_${alert.id}`,
            uid: tok.uid,
            alertId: alert.id,
            type: alert.type,
            status: 'FAILED',
            attemptedAt: now.toISOString(),
            error: code.slice(0, 120)
          });
          summary.failed++;
        }
      }
    }
    return summary;
  }
}
