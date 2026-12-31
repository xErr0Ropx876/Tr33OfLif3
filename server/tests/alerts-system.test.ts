import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import {
  AlertsService,
  evaluatePriceChangeAlerts,
  evaluateUserRecordAlerts,
  evaluateWeatherAlerts,
  InMemoryAlertsMetaStore,
  isAlertExpired,
  resolveAlertThresholds,
  shouldSuppressForQuietHours,
  type WeatherDailyForecast
} from '../src/alerts-service.js';
import type { NormalizedHistoricalRecord } from '../src/market-analytics.js';
import { FirebaseAdminGateway, InMemoryAuthoritativeStore } from '../src/firebase-admin.js';
import { createApp } from '../src/server.js';

async function startTestServer(app: any): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>(r => server.close(() => r()))
      });
    });
  });
}

function makeMandiRecord(overrides: Partial<NormalizedHistoricalRecord> = {}): NormalizedHistoricalRecord {
  return {
    docId: 'haveri_paddy_2026-12-30',
    marketId: 'haveri',
    marketName: 'Haveri',
    district: 'Haveri',
    commodityId: 'paddy',
    commodity: 'Paddy',
    commodityKn: 'ಭತ್ತ',
    variety: 'IR-64',
    grade: 'FAQ',
    date: '2026-12-30',
    modalPrice: 2200,
    minPrice: 2100,
    maxPrice: 2300,
    priceUnit: '₹/quintal',
    arrivals: null,
    arrivalsUnit: null,
    arrivalsAvailable: false,
    source: 'Agmarknet (data.gov.in)',
    scrapedAt: '2026-12-30T10:00:00Z',
    ...overrides
  };
}

describe('Source-Backed Alerts System (Weather, APMC, User Records, Push Governance)', () => {
  const thresholds = resolveAlertThresholds({});

  it('evaluates weather thresholds accurately and never creates alerts for calm days', () => {
    const forecast: WeatherDailyForecast = {
      latitude: 14.795,
      longitude: 75.405,
      timezone: 'Asia/Kolkata',
      fetchedAt: '2026-12-31T05:00:00Z',
      source: 'Open-Meteo Forecast API',
      days: [
        // Calm day — no alerts
        { date: '2026-12-31', precipitationMm: 2.5, tempMaxC: 31, tempMinC: 18, windMaxKmh: 15, weatherCode: 1 },
        // Heavy rain + high wind (warning + critical)
        { date: '2027-01-01', precipitationMm: 55, tempMaxC: 43, tempMinC: 0.5, windMaxKmh: 45, weatherCode: 65 }
      ]
    };

    const alerts = evaluateWeatherAlerts({
      district: 'Haveri',
      forecast,
      thresholds,
      now: new Date('2026-12-31T05:00:00Z')
    });
    assert.equal(alerts.length, 4);
    const rain = alerts.find(a => a.id.startsWith('weather_rain_'))!;
    assert.equal(rain.severity, 'critical');
    assert.equal(rain.source, 'Open-Meteo Forecast API');
    assert.ok(rain.bodyEn.includes('not an official IMD warning'));
    assert.equal(alerts.find(a => a.id.startsWith('weather_heat_'))?.severity, 'critical');
    assert.equal(alerts.find(a => a.id.startsWith('weather_frost_'))?.severity, 'critical');
    assert.equal(alerts.find(a => a.id.startsWith('weather_wind_'))?.severity, 'warning');
  });

  it('rejects single APMC records, mixed units, mismatched markets, and invalid prices', () => {
    const now = new Date('2026-12-31T05:00:00Z');

    // Single record -> no alert
    const single = evaluatePriceChangeAlerts({
      district: 'Haveri',
      records: [makeMandiRecord()],
      thresholds,
      now
    });
    assert.equal(single.alerts.length, 0);
    assert.equal(single.status.status, 'unavailable');

    // Mixed units -> cannot compare
    const mixedUnits = evaluatePriceChangeAlerts({
      district: 'Haveri',
      records: [
        makeMandiRecord({ date: '2026-12-25', modalPrice: 2000, priceUnit: '₹/quintal' }),
        makeMandiRecord({ date: '2026-12-30', modalPrice: 3000, priceUnit: '₹/ton' })
      ],
      thresholds,
      now
    });
    assert.equal(mixedUnits.alerts.length, 0);

    // Mismatched markets -> cannot compare
    const diffMarkets = evaluatePriceChangeAlerts({
      district: 'Haveri',
      records: [
        makeMandiRecord({ marketId: 'haveri', date: '2026-12-25', modalPrice: 2000 }),
        makeMandiRecord({ marketId: 'byadgi', date: '2026-12-30', modalPrice: 2600 })
      ],
      thresholds,
      now
    });
    assert.equal(diffMarkets.alerts.length, 0);

    // Valid comparison -> generates alert with full provenance & non-forecast notice
    const valid = evaluatePriceChangeAlerts({
      district: 'Haveri',
      records: [
        makeMandiRecord({ date: '2026-12-25', modalPrice: 2000 }),
        makeMandiRecord({ date: '2026-12-30', modalPrice: 2250 })
      ],
      thresholds,
      now
    });
    assert.equal(valid.alerts.length, 1);
    assert.equal(valid.alerts[0].metrics?.deltaInr, 250);
    assert.equal(valid.alerts[0].metrics?.pctChange, 12.5);
    assert.equal(valid.alerts[0].freshness, 'live');
    assert.ok(valid.alerts[0].bodyEn.includes('not a forecast'));
  });

  it('flags old historical price observations as stale instead of live', () => {
    const res = evaluatePriceChangeAlerts({
      district: 'Haveri',
      records: [
        makeMandiRecord({ date: '2020-01-01', modalPrice: 1800 }),
        makeMandiRecord({ date: '2020-01-10', modalPrice: 2200 })
      ],
      thresholds,
      now: new Date('2026-12-31T05:00:00Z')
    });
    assert.equal(res.alerts.length, 1);
    assert.equal(res.alerts[0].freshness, 'stale');
    assert.equal(res.status.status, 'stale');
  });

  it('handles quiet hours with severe-weather bypass exception', () => {
    const nightUtc = new Date('2026-12-31T18:00:00Z'); // 23:30 IST
    const prefs = {
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      severeWeatherBypassQuietHours: true
    };
    assert.equal(
      shouldSuppressForQuietHours({
        alert: { id: 'a1', district: 'Haveri', type: 'price', severity: 'urgent', titleEn: '', titleKn: '', bodyEn: '', bodyKn: '', createdAt: '' },
        prefs,
        now: nightUtc
      }),
      true
    );
    assert.equal(
      shouldSuppressForQuietHours({
        alert: { id: 'a2', district: 'Haveri', type: 'weather', severity: 'critical', titleEn: '', titleKn: '', bodyEn: '', bodyKn: '', createdAt: '' },
        prefs,
        now: nightUtc
      }),
      false
    );
  });

  it('deduplicates push delivery, honors opt-out, never exposes raw tokens, and filters expired alerts', async () => {
    const store = new InMemoryAlertsMetaStore();
    let sends = 0;
    const service = new AlertsService({
      store,
      thresholds,
      weatherProvider: {
        async fetchDailyForecast() {
          throw new Error('WEATHER_OFFLINE');
        }
      },
      fcmSender: {
        async sendToToken() {
          sends++;
          return { messageId: `m_${sends}` };
        }
      }
    });

    const safeTok = await service.registerAlertToken({
      uid: 'u1',
      token: 'secret_fcm_token_xyz_123456',
      district: 'Haveri',
      optedIn: true,
      platform: 'android'
    });
    assert.equal((safeTok as any).token, undefined);

    // User has not enabled push yet -> SKIPPED_OPT_OUT
    const alert = {
      id: 'weather_rain_haveri_2027-01-01',
      district: 'Haveri',
      type: 'weather',
      severity: 'critical',
      titleEn: 'Heavy rain',
      titleKn: 'ಮಳೆ',
      bodyEn: 'Test',
      bodyKn: 'Test',
      expiresAt: '2027-01-02T00:00:00Z',
      createdAt: '2026-12-31T05:00:00Z'
    };
    await store.saveAlert(alert);

    const optOutSummary = await service.dispatchPushAlerts({
      alerts: [alert],
      dryRun: false,
      now: new Date('2026-12-31T10:00:00Z')
    });
    assert.equal(optOutSummary.sent, 0);
    assert.equal(optOutSummary.skipped, 1);

    // Expired alert is flagged cleanly
    assert.equal(isAlertExpired(alert, new Date('2027-01-05T00:00:00Z')), true);

    // Enable push for u1 and test dry-run + live dedup
    await service.updatePreferences('u1', { district: 'Haveri', pushEnabled: true, weather: true });
    // Clear prior skip log to simulate a new alert
    const alert2 = { ...alert, id: 'weather_rain_haveri_2027-01-03', expiresAt: '2027-01-04T00:00:00Z' };
    const prevEnv = process.env.SEND_ALERT_NOTIFICATIONS;
    try {
      process.env.SEND_ALERT_NOTIFICATIONS = 'true';
      const first = await service.dispatchPushAlerts({
        alerts: [alert2],
        dryRun: false,
        now: new Date('2026-12-31T10:00:00Z')
      });
      assert.equal(first.sent, 1);
      const dup = await service.dispatchPushAlerts({
        alerts: [alert2],
        dryRun: false,
        now: new Date('2026-12-31T10:05:00Z')
      });
      assert.equal(dup.sent, 0);
      assert.equal(dup.skipped, 1);
    } finally {
      if (prevEnv === undefined) delete process.env.SEND_ALERT_NOTIFICATIONS;
      else process.env.SEND_ALERT_NOTIFICATIONS = prevEnv;
    }
  });

  it('derives user alerts only from real records and isolates per-user read state over HTTP', async () => {
    const store = new InMemoryAlertsMetaStore();
    const service = new AlertsService({
      store,
      thresholds,
      weatherProvider: {
        async fetchDailyForecast() {
          throw new Error('SIMULATED_DOWN');
        }
      }
    });

    const userEval = evaluateUserRecordAlerts({
      uid: 'u1',
      district: 'Haveri',
      activePlan: { planId: 'plan_1', monthlyCashFlow: [{ month: 'July', closingBalance: -5000 }] },
      diagnoses: []
    });
    assert.equal(userEval.alerts.length, 1);
    assert.equal(userEval.alerts[0].type, 'cash');
    assert.equal(userEval.statuses.insurance.status, 'unavailable');

    await store.saveAlert({
      id: 'reg_alert_1',
      district: 'Haveri',
      type: 'weather',
      severity: 'warning',
      titleEn: 'Rain threshold met',
      titleKn: 'ಮಳೆ ಮಿತಿ',
      bodyEn: 'Forecast 25mm',
      bodyKn: '25 ಮಿ.ಮೀ',
      source: 'Open-Meteo Forecast API',
      createdAt: new Date().toISOString()
    });

    const gw = new FirebaseAdminGateway(new InMemoryAuthoritativeStore());
    gw.setTokenVerifier(async tok => {
      if (tok === 'u1_tok') return { uid: 'u1', role: 'farmer', permissions: ['FARMER_READ_WRITE'] } as any;
      if (tok === 'u2_tok') return { uid: 'u2', role: 'farmer', permissions: ['FARMER_READ_WRITE'] } as any;
      throw new Error('BAD');
    });
    const app = createApp({ firebase: gw, alertsService: service });
    const srv = await startTestServer(app);
    try {
      // Legacy endpoint returns [] (no fake seeded fallback!)
      const legacyEmpty = await fetch(`${srv.baseUrl}/api/alerts/Bagalkot`).then(r => r.json());
      assert.deepEqual(legacyEmpty, []);

      // u1 marks reg_alert_1 read
      const mark = await fetch(`${srv.baseUrl}/api/alerts/reg_alert_1/read`, {
        method: 'POST',
        headers: { Authorization: 'Bearer u1_tok' }
      });
      assert.equal(mark.status, 200);

      // u1 sees it as read; u2 still sees it as unread
      const u1List = await fetch(`${srv.baseUrl}/api/alerts?district=Haveri`, {
        headers: { Authorization: 'Bearer u1_tok' }
      }).then(r => r.json()) as any;
      const u2List = await fetch(`${srv.baseUrl}/api/alerts?district=Haveri`, {
        headers: { Authorization: 'Bearer u2_tok' }
      }).then(r => r.json()) as any;

      assert.equal(u1List.alerts.find((a: any) => a.id === 'reg_alert_1').isRead, true);
      assert.equal(u2List.alerts.find((a: any) => a.id === 'reg_alert_1').isRead, false);
      assert.equal(u1List.sourceStatus.insurance.status, 'unavailable');
    } finally {
      await srv.close();
    }
  });
});
