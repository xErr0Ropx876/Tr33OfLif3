import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { mandiApi } from '../lib/apiClient';

interface DistrictOption {
  district: string;
  districtKn: string;
  taluks: Array<{
    taluk: string;
    talukKn: string;
    villages: Array<{ village: string; villageKn?: string; lat: number; lng: number }>;
  }>;
}

const RADIUS_OPTIONS = [25, 50, 100, 150, 250];
const RANGE_OPTIONS = [
  { id: '7', labelKey: 'market_range_7d' },
  { id: '30', labelKey: 'market_range_30d' },
  { id: '90', labelKey: 'market_range_90d' },
  { id: '365', labelKey: 'market_range_1y' },
  { id: 'all', labelKey: 'market_range_all' }
];

function freshnessBadgeClass(status?: string): string {
  switch (status) {
    case 'live':
      return 'bg-pastel-mint text-ink';
    case 'cached':
      return 'bg-pastel-butter text-ink';
    case 'stale':
      return 'bg-pastel-peach text-ink';
    default:
      return 'bg-pastel-pink text-ink';
  }
}

function MiniPriceSparkline({ points, label }: { points: Array<{ date: string; modalPrice: number }>; label: string }) {
  if (points.length < 2) return null;
  const prices = points.map(p => p.modalPrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = Math.max(1, max - min);
  const width = 120;
  const height = 28;
  const coords = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * width;
      const y = height - ((p.modalPrice - min) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = prices[prices.length - 1] >= prices[0];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-28 h-7 overflow-visible"
      role="img"
      aria-label={label}
    >
      <polyline
        fill="none"
        stroke={rising ? '#1B5E20' : '#C62828'}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={coords}
      />
    </svg>
  );
}

export const MarketScreen: React.FC = () => {
  const { lang, t, profile, mandiData, mandiFlash } = useApp();
  const isKn = lang === 'kn';

  const [locations, setLocations] = useState<DistrictOption[]>([]);
  const [locationMode, setLocationMode] = useState<'manual' | 'gps'>('manual');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [district, setDistrict] = useState(profile.district || 'Haveri');
  const [taluk, setTaluk] = useState(profile.taluk || '');
  const [village, setVillage] = useState(profile.village || '');
  const [radiusKm, setRadiusKm] = useState<number>(75);

  const [nearbyData, setNearbyData] = useState<any | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);

  const [selectedMarketId, setSelectedMarketId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<string>('all');
  const [trendsData, setTrendsData] = useState<any | null>(null);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendsError, setTrendsError] = useState<string | null>(null);

  // Load supported districts/taluks/villages from backend registry
  useEffect(() => {
    let active = true;
    mandiApi
      .getLocations()
      .then((res: any) => {
        if (!active) return;
        if (Array.isArray(res?.districts)) {
          setLocations(res.districts);
        }
      })
      .catch(() => {
        // Keep manual inputs resilient with fallback defaults
      });
    return () => {
      active = false;
    };
  }, []);

  const activeDistrictObj = useMemo(
    () => locations.find(d => d.district.toLowerCase() === district.toLowerCase()) || null,
    [locations, district]
  );

  const activeTalukObj = useMemo(
    () => activeDistrictObj?.taluks.find(tl => tl.taluk.toLowerCase() === taluk.toLowerCase()) || null,
    [activeDistrictObj, taluk]
  );

  const fetchNearby = useCallback(
    async (refresh = false, overrideGps?: { lat: number; lng: number } | null) => {
      setNearbyLoading(true);
      setNearbyError(null);
      try {
        const coords = overrideGps !== undefined ? overrideGps : locationMode === 'gps' ? gpsCoords : null;
        const res = await mandiApi.getNearbyMarkets(
          coords
            ? { lat: coords.lat, lng: coords.lng, radiusKm, refresh }
            : { district, taluk: taluk || undefined, village: village || undefined, radiusKm, refresh }
        );
        setNearbyData(res);
        if (Array.isArray(res?.markets) && res.markets.length > 0) {
          setSelectedMarketId(prev =>
            prev && res.markets.some((m: any) => m.marketId === prev) ? prev : res.markets[0].marketId
          );
        } else {
          setSelectedMarketId(null);
          setTrendsData(null);
        }
      } catch (err: any) {
        setNearbyError(err?.message || t('market_error_nearby'));
      } finally {
        setNearbyLoading(false);
      }
    },
    [district, gpsCoords, locationMode, radiusKm, t, taluk, village]
  );

  useEffect(() => {
    fetchNearby(false);
  }, [fetchNearby]);

  const fetchTrends = useCallback(async (marketId: string, range: string) => {
    setTrendsLoading(true);
    setTrendsError(null);
    try {
      const res = await mandiApi.getMarketTrends(marketId, { days: range });
      setTrendsData(res);
    } catch (err: any) {
      setTrendsError(err?.message || t('market_error_trends'));
    } finally {
      setTrendsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (selectedMarketId) {
      fetchTrends(selectedMarketId, dateRange);
    }
  }, [selectedMarketId, dateRange, fetchTrends]);

  const handleUseGps = () => {
    setGpsStatusMsg(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMode('manual');
      setGpsStatusMsg(t('market_gps_unavailable'));
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setGpsCoords(coords);
        setLocationMode('gps');
        setGpsLoading(false);
        setGpsStatusMsg(null);
        fetchNearby(true, coords);
      },
      err => {
        setGpsLoading(false);
        setLocationMode('manual');
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatusMsg(t('market_gps_denied'));
        } else {
          setGpsStatusMsg(t('market_gps_unavailable'));
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const renderFreshnessLabel = (status?: string) => {
    switch (status) {
      case 'live':
        return t('market_freshness_live');
      case 'cached':
        return t('market_freshness_cached');
      case 'stale':
        return t('market_freshness_stale');
      default:
        return t('market_freshness_unavailable');
    }
  };

  const renderFrequencyLabel = (trend?: string) => {
    switch (trend) {
      case 'MORE_FREQUENT':
        return t('market_freq_more');
      case 'LESS_FREQUENT':
        return t('market_freq_less');
      case 'STABLE':
        return t('market_freq_stable');
      default:
        return t('market_insufficient_history');
    }
  };

  const meta = mandiData?.meta || nearbyData?.freshness;
  const markets: any[] = nearbyData?.markets || [];
  const overallFreshness = nearbyData?.freshness?.status || 'unavailable';

  return (
    <div className="p-4 space-y-4 font-mono text-xs">
      {/* Header */}
      <header className="border-2 border-ink rounded-xl bg-pastel-mint shadow-sticker p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-white border-2 border-ink flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px] text-ink" aria-hidden="true">
              storefront
            </span>
          </div>
          <div>
            <h1 className="font-headline font-extrabold text-sm text-ink leading-tight">
              {t('market_title')}
            </h1>
            <p className="text-[11px] text-ink/80 leading-snug">{t('market_subtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchNearby(true)}
          aria-label={t('market_refresh')}
          className="px-2.5 py-1.5 bg-pastel-butter border-2 border-ink rounded-lg font-bold text-[10px] text-ink shadow-sticker-sm active:translate-y-0.5 shrink-0"
        >
          {t('market_refresh')}
        </button>
      </header>

      {/* 1. LOCATION & RADIUS SELECTOR */}
      <section
        className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden"
        aria-label={t('market_location_header')}
      >
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
          <span className="font-bold text-ink flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              my_location
            </span>
            {t('market_location_header')}
          </span>
          <span className="text-[10px] font-bold text-ink uppercase">
            {locationMode === 'gps' ? 'GPS' : t('market_manual_mode')}
          </span>
        </div>

        <div className="p-3 space-y-3">
          <p className="text-[11px] text-[#444] leading-snug">{t('market_location_explain')}</p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              aria-label={t('market_use_gps')}
              className="flex-1 min-w-[160px] px-3 py-2 bg-pastel-mint border-2 border-ink rounded-lg font-bold text-xs text-ink flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                gps_fixed
              </span>
              {gpsLoading ? t('market_locating') : t('market_use_gps')}
            </button>

            <button
              type="button"
              onClick={() => setLocationMode('manual')}
              className={`px-3 py-2 border-2 border-ink rounded-lg font-bold text-[11px] text-ink ${
                locationMode === 'manual' ? 'bg-pastel-butter' : 'bg-white'
              }`}
            >
              {t('market_manual_mode')}
            </button>
          </div>

          {gpsStatusMsg && (
            <div
              role="status"
              aria-live="polite"
              className="p-2 bg-pastel-peach/50 border border-ink rounded-lg text-[11px] text-ink"
            >
              {gpsStatusMsg}
            </div>
          )}

          {/* Manual District / Taluk / Village Selector */}
          {locationMode === 'manual' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-[10px] font-bold text-ink uppercase">{t('market_district')}</span>
                <select
                  value={district}
                  onChange={e => {
                    setDistrict(e.target.value);
                    setTaluk('');
                    setVillage('');
                  }}
                  className="w-full p-2 bg-cream border-2 border-ink rounded-lg text-xs text-ink"
                >
                  {(locations.length > 0
                    ? locations
                    : [{ district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluks: [] }]
                  ).map(d => (
                    <option key={d.district} value={d.district}>
                      {isKn ? d.districtKn : d.district}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] font-bold text-ink uppercase">{t('market_taluk')}</span>
                <select
                  value={taluk}
                  onChange={e => {
                    setTaluk(e.target.value);
                    setVillage('');
                  }}
                  className="w-full p-2 bg-cream border-2 border-ink rounded-lg text-xs text-ink"
                >
                  <option value="">{t('market_all_taluks')}</option>
                  {(activeDistrictObj?.taluks || []).map(tl => (
                    <option key={tl.taluk} value={tl.taluk}>
                      {isKn ? tl.talukKn : tl.taluk}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] font-bold text-ink uppercase">{t('market_village')}</span>
                <select
                  value={village}
                  onChange={e => setVillage(e.target.value)}
                  disabled={!activeTalukObj || activeTalukObj.villages.length === 0}
                  className="w-full p-2 bg-cream border-2 border-ink rounded-lg text-xs text-ink disabled:opacity-50"
                >
                  <option value="">—</option>
                  {(activeTalukObj?.villages || []).map(v => (
                    <option key={v.village} value={v.village}>
                      {isKn && v.villageKn ? v.villageKn : v.village}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {/* Search Radius Chips */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold text-ink uppercase">
              <span>{t('market_radius_label')}</span>
              <span>{radiusKm} km</span>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('market_radius_label')}>
              {RADIUS_OPTIONS.map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadiusKm(r)}
                  aria-pressed={radiusKm === r}
                  className={`px-2.5 py-1 border-2 border-ink rounded-lg font-bold text-[11px] text-ink ${
                    radiusKm === r ? 'bg-pastel-coral shadow-sticker-sm' : 'bg-cream'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>

          {nearbyData?.searchCenter?.label && (
            <div className="text-[10px] text-[#555] flex flex-wrap justify-between gap-1 pt-1 border-t border-ink/15">
              <span>
                {nearbyData.searchCenter.label} ({nearbyData.searchCenter.radiusKm} km)
              </span>
              <span>{t('market_straight_line_note')}</span>
            </div>
          )}
        </div>
      </section>

      {/* 2. NEARBY APMC MARKETS LIST */}
      <section
        className={`border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden transition-all duration-500 ${
          mandiFlash ? 'ring-4 ring-hot-coral' : ''
        }`}
        aria-label={t('market_nearby_header')}
      >
        <div className="p-2.5 bg-pastel-mint border-b-2 border-ink flex items-center justify-between gap-2">
          <span className="font-bold text-ink">
            {t('market_nearby_header')} ({markets.length})
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] text-ink">{t('market_sorted_distance')}</span>
            <span
              className={`px-1.5 py-0.5 border border-ink text-[9px] font-bold rounded ${freshnessBadgeClass(
                overallFreshness
              )}`}
            >
              {renderFreshnessLabel(overallFreshness)}
            </span>
          </div>
        </div>

        {overallFreshness === 'stale' && nearbyData?.freshness?.reason && (
          <div className="px-3 py-2 bg-pastel-peach/60 border-b border-ink text-[11px] text-ink" role="status">
            <strong>{t('market_freshness_stale')}:</strong> {t('market_stale_warning')}
          </div>
        )}

        {nearbyLoading ? (
          <div className="p-4 text-center text-[#555]" role="status" aria-live="polite">
            {t('market_loading_nearby')}
          </div>
        ) : nearbyError ? (
          <div className="p-4 space-y-2 text-center" role="alert">
            <div className="text-[#C62828] font-bold">{nearbyError}</div>
            <button
              type="button"
              onClick={() => fetchNearby(true)}
              className="px-3 py-1.5 bg-pastel-butter border-2 border-ink rounded-lg font-bold text-ink"
            >
              {t('market_refresh')}
            </button>
          </div>
        ) : markets.length === 0 ? (
          <div className="p-4 text-center text-[#555]" role="status">
            {t('market_empty_nearby')}
          </div>
        ) : (
          <div className="divide-y divide-ink/20">
            {markets.map(m => {
              const isSelected = m.marketId === selectedMarketId;
              const top = m.topCommodity;
              return (
                <button
                  key={m.marketId}
                  type="button"
                  onClick={() => setSelectedMarketId(m.marketId)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-3 flex items-start justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-pastel-butter/40' : 'bg-white hover:bg-cream'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-headline font-bold text-xs text-ink flex flex-wrap items-center gap-1.5">
                      <span>{isKn ? m.marketNameKn : m.marketName}</span>
                      <span
                        className={`px-1.5 py-0.2 border border-ink text-[9px] font-bold rounded ${freshnessBadgeClass(
                          m.freshness
                        )}`}
                      >
                        {renderFreshnessLabel(m.freshness)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#555]">
                      {isKn ? m.districtKn : m.district} • ~{m.distanceKm} km ({radiusKm} km)
                    </div>
                    {m.hasData ? (
                      <div className="text-[10px] text-[#666]">
                        {t('market_latest_date_label')}: {m.latestDate} • {m.source}
                      </div>
                    ) : (
                      <div className="text-[10px] text-[#777] italic">{t('market_no_data')}</div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    {top ? (
                      <>
                        <div className="font-bold text-sm text-ink">
                          ₹{top.modalPrice}
                          <span className="text-[10px] font-normal text-[#666]"> / qtl</span>
                        </div>
                        <div className="text-[10px] text-[#444]">
                          {isKn ? top.commodityKn : top.commodity}
                        </div>
                        <div className="text-[9px] text-[#666] mt-0.5">
                          {top.arrivalsAvailable && top.arrivals !== null
                            ? top.arrivals === 0
                              ? t('market_true_zero_arrivals')
                              : `${top.arrivals} ${top.arrivalsUnit || 'qtl'}`
                            : t('market_no_arrivals')}
                        </div>
                      </>
                    ) : (
                      <div className="text-[10px] text-[#777]">—</div>
                    )}
                    <div className="text-[9px] font-bold text-ink underline mt-1">
                      {t('market_tap_trends')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. SELECTED MARKET CROP & ARRIVAL TRENDS */}
      {selectedMarketId && (
        <section
          className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden"
          aria-label={t('market_trends_header')}
        >
          <div className="p-2.5 bg-pastel-lavender border-b-2 border-ink flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-ink">{t('market_trends_header')}</div>
              {trendsData?.market && (
                <div className="text-[10px] text-ink/80">
                  {isKn ? trendsData.market.marketNameKn : trendsData.market.marketName} •{' '}
                  {isKn ? trendsData.market.districtKn : trendsData.market.district}
                </div>
              )}
            </div>
            <div className="flex gap-1" role="group" aria-label="Date range">
              {RANGE_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateRange(opt.id)}
                  aria-pressed={dateRange === opt.id}
                  className={`px-2 py-0.5 border border-ink rounded text-[10px] font-bold text-ink ${
                    dateRange === opt.id ? 'bg-pastel-butter' : 'bg-white'
                  }`}
                >
                  {t(opt.labelKey)}
                </button>
              ))}
            </div>
          </div>

          {trendsLoading ? (
            <div className="p-4 text-center text-[#555]" role="status" aria-live="polite">
              {t('market_loading_trends')}
            </div>
          ) : trendsError ? (
            <div className="p-4 space-y-2 text-center" role="alert">
              <div className="text-[#C62828] font-bold">{trendsError}</div>
              <button
                type="button"
                onClick={() => fetchTrends(selectedMarketId, dateRange)}
                className="px-3 py-1 bg-pastel-butter border border-ink rounded font-bold text-ink"
              >
                {t('market_refresh')}
              </button>
            </div>
          ) : !trendsData || !Array.isArray(trendsData.crops) || trendsData.crops.length === 0 ? (
            <div className="p-4 text-center text-[#555]" role="status">
              {t('market_empty_trends')}
            </div>
          ) : (
            <div className="p-3 space-y-3">
              {/* Period & Freshness metadata */}
              <div className="p-2 bg-cream border border-ink rounded-lg text-[10px] text-[#444] space-y-1">
                <div className="flex flex-wrap justify-between gap-1">
                  <span>
                    {trendsData.period.startDate || '—'} → {trendsData.period.endDate || '—'} (
                    {trendsData.period.totalObservations} obs.)
                  </span>
                  <span
                    className={`px-1.5 py-0.2 border border-ink rounded font-bold ${freshnessBadgeClass(
                      trendsData.freshness?.status
                    )}`}
                  >
                    {renderFreshnessLabel(trendsData.freshness?.status)}
                  </span>
                </div>
                {trendsData.freshness?.lastUpdatedAt && (
                  <div>
                    {t('market_updated_label')}:{' '}
                    {new Date(trendsData.freshness.lastUpdatedAt).toLocaleString()}
                  </div>
                )}
              </div>

              {/* Crop cards */}
              <div className="space-y-2.5">
                {trendsData.crops.map((crop: any) => (
                  <article
                    key={crop.commodityId}
                    className="p-3 border-2 border-ink rounded-lg bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-headline font-bold text-xs text-ink">
                          {isKn ? crop.commodityKn : crop.commodity}
                        </h3>
                        <div className="text-[10px] text-[#666]">
                          {t('market_latest_date_label')}: {crop.latestDate} • {crop.observationCount} obs.
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-sm text-ink">
                          ₹{crop.latestModalPrice}
                          <span className="text-[10px] font-normal text-[#666]"> / qtl</span>
                        </div>
                        {crop.priceChangeAmount !== null ? (
                          <div
                            className={`text-[10px] font-bold ${
                              crop.priceChangeAmount > 0
                                ? 'text-[#1B5E20]'
                                : crop.priceChangeAmount < 0
                                  ? 'text-[#C62828]'
                                  : 'text-[#555]'
                            }`}
                          >
                            {crop.priceChangeAmount > 0 ? '+' : ''}₹{crop.priceChangeAmount} (
                            {crop.priceChangePct > 0 ? '+' : ''}
                            {crop.priceChangePct}%)
                          </div>
                        ) : (
                          <div className="text-[10px] text-[#666]">{t('market_insufficient_history')}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2 py-0.5 bg-pastel-butter border border-ink rounded text-[10px] font-bold text-ink">
                        {renderFrequencyLabel(crop.frequencyTrend)}
                      </span>
                      <MiniPriceSparkline
                        points={crop.history || []}
                        label={`${crop.commodity} historical modal prices`}
                      />
                    </div>

                    <div className="p-2 bg-cream border border-ink/40 rounded text-[10px] text-[#444] space-y-0.5">
                      <div>
                        <strong>Arrivals:</strong>{' '}
                        {crop.arrivalsAvailable && crop.latestArrivals !== null
                          ? crop.latestArrivals === 0
                            ? t('market_true_zero_arrivals')
                            : `${crop.latestArrivals} ${crop.arrivalsUnit || 'qtl'} (total reported: ${
                                crop.totalReportedArrivals
                              })`
                          : t('market_no_arrivals')}
                      </div>
                      <div>
                        <strong>{t('market_source_label')}:</strong> {(crop.sources || []).join(', ')}
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Methodology & non-forecast disclaimer */}
              <div className="p-2.5 bg-pastel-butter/40 border border-ink rounded-lg text-[10px] text-ink space-y-1">
                <div className="font-bold">{trendsData.methodology?.forecastNotice}</div>
                <div className="text-[#444]">{trendsData.methodology?.priceChangeMethod}</div>
                <div className="text-[#444]">{trendsData.methodology?.arrivalsPolicy}</div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. MSP BENCHMARK */}
      <section className="border-2 border-ink rounded-xl bg-white shadow-sticker overflow-hidden">
        <div className="p-2.5 bg-pastel-butter border-b-2 border-ink flex items-center justify-between">
          <span className="font-bold text-ink">{t('market_msp_header')}</span>
          <span className="text-[10px] text-ink">GOI REFERENCE</span>
        </div>
        <div className="p-3 space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span className="text-[#555]">Paddy (Common) MSP:</span>
            <span className="font-bold text-ink">₹2,300 / qtl</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#555]">Paddy (Grade A) MSP:</span>
            <span className="font-bold text-ink">₹2,320 / qtl</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#555]">Maize MSP:</span>
            <span className="font-bold text-ink">₹2,225 / qtl</span>
          </div>
        </div>
      </section>

      {/* 5. SUGAR MILL PAYMENT DELAYS */}
      <section className="border-2 border-ink rounded-xl bg-pastel-peach/40 shadow-sticker p-3.5 space-y-2">
        <div className="font-bold text-ink flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              factory
            </span>
            {t('market_mill_header')}
          </span>
          <span className="text-[10px] px-2 py-0.5 bg-hot-coral text-cream font-bold rounded">HIGH RISK</span>
        </div>

        <div className="p-2.5 bg-white border border-ink rounded-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink">Mudhol / Haveri Circle Mills</span>
            <span className="text-hot-coral font-bold">240 Days Avg Delay</span>
          </div>
          <div className="text-[11px] text-[#666] leading-tight">
            Fair &amp; Remunerative Price (FRP): Only 60% settled for 2025-26 cycle. Maintain liquid buffer until Diwali crushing.
          </div>
          <div className="text-[9px] text-[#888] pt-1">
            As of: Oct 2025 • Source: Karnataka Cane Development &amp; Sugar Directorate
          </div>
        </div>
      </section>

      {/* 6. PIPELINE STATUS */}
      {meta && (
        <section className="border-2 border-ink rounded-xl bg-pastel-lavender/30 shadow-sticker p-2.5 text-[10px] text-[#444] flex flex-wrap justify-between gap-1">
          <span>
            {t('market_source_label')}: <strong>{mandiData?.meta?.source || nearbyData?.source || 'Unavailable'}</strong>
          </span>
          {mandiData?.meta?.lastRunAt && (
            <span>
              {t('market_updated_label')}: {new Date(mandiData.meta.lastRunAt).toLocaleString()}
            </span>
          )}
        </section>
      )}
    </div>
  );
};
