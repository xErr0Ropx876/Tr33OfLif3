import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

const FILTER_KEYS: Array<{ id: string; labelKey: string }> = [
  { id: 'all', labelKey: 'alerts_filter_all' },
  { id: 'weather', labelKey: 'alerts_filter_weather' },
  { id: 'price', labelKey: 'alerts_filter_price' },
  { id: 'disease', labelKey: 'alerts_filter_disease' },
  { id: 'cash', labelKey: 'alerts_filter_cash' },
  { id: 'follow_up', labelKey: 'alerts_filter_follow_up' }
];

function badgeStyle(type: string): string {
  switch (type) {
    case 'weather':
      return 'bg-hot-coral text-cream';
    case 'price':
      return 'bg-pastel-mint text-ink border border-ink';
    case 'disease':
      return 'bg-pastel-pink text-ink border border-ink';
    case 'cash':
      return 'bg-pastel-lavender text-ink border border-ink';
    case 'follow_up':
      return 'bg-pastel-butter text-ink border border-ink';
    default:
      return 'bg-white text-ink border border-ink';
  }
}

function freshnessStyle(freshness?: string): string {
  switch (freshness) {
    case 'live':
      return 'bg-pastel-mint text-ink';
    case 'cached':
      return 'bg-pastel-butter text-ink';
    case 'stale':
      return 'bg-pastel-peach text-ink';
    default:
      return 'bg-white text-[#666]';
  }
}

export const AlertsScreen: React.FC = () => {
  const {
    lang,
    t,
    profile,
    alerts,
    alertsSourceStatus,
    alertsLoading,
    alertsError,
    refreshAlerts,
    markAlertRead,
    markAllAlertsRead,
    readAlertIds,
    unreadAlertCount
  } = useApp();
  const navigate = useNavigate();

  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    refreshAlerts(false);
  }, [profile.district, refreshAlerts]);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const filtered = alerts.filter(a => activeFilter === 'all' || a.type === activeFilter);

  const playVoiceAlert = (alertItem: any) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const textToRead = lang === 'kn' ? alertItem.bodyKn : alertItem.bodyEn;
    const ut = new SpeechSynthesisUtterance(textToRead);
    ut.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
    ut.rate = 0.95;
    ut.onstart = () => setPlayingAudioId(alertItem.id);
    ut.onend = () => setPlayingAudioId(null);
    window.speechSynthesis.speak(ut);
    markAlertRead(alertItem.id);
  };

  const requestContextualPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
    } catch {
      setNotifPerm('denied');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden select-none">
      {/* HEADER */}
      <div className="p-3 bg-white border-b-2 border-ink flex items-center justify-between shadow-sticker-sm gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-pastel-pink border border-ink flex items-center justify-center text-ink shadow-sticker-sm shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">notifications_active</span>
          </div>
          <div className="min-w-0">
            <h1 className="font-headline font-bold text-xs text-ink truncate">
              {t('alerts_title')} {unreadAlertCount > 0 ? `(${unreadAlertCount})` : ''}
            </h1>
            <p className="font-mono text-[10px] text-[#555] truncate">{profile.district || 'Haveri'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => refreshAlerts(true)}
            disabled={alertsLoading}
            aria-label={t('alerts_refresh')}
            className="px-2 py-1 bg-pastel-butter hover:bg-pastel-mint border border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm disabled:opacity-60"
          >
            {alertsLoading ? '...' : t('alerts_refresh')}
          </button>
          <button
            onClick={markAllAlertsRead}
            disabled={alerts.length === 0 || unreadAlertCount === 0}
            className="px-2 py-1 bg-white hover:bg-pastel-butter border border-ink text-ink font-mono text-[10px] font-bold rounded shadow-sticker-sm disabled:opacity-50"
          >
            {t('alerts_mark_all_read')}
          </button>
        </div>
      </div>

      {/* SCROLL VIEW */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
        {/* OFFLINE BANNER */}
        {!isOnline && (
          <div
            role="status"
            className="p-2.5 bg-pastel-peach border-2 border-ink rounded-lg text-[10px] font-bold text-ink"
          >
            {t('alerts_offline')}
          </div>
        )}

        {/* CONTEXTUAL NOTIFICATION OPT-IN */}
        {notifPerm === 'default' && (
          <div className="p-2.5 bg-white border border-ink rounded-lg flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#444] leading-snug">{t('alerts_notif_hint')}</span>
            <button
              onClick={requestContextualPermission}
              className="px-2 py-1 bg-pastel-mint border border-ink rounded font-bold text-[10px] text-ink whitespace-nowrap"
            >
              {t('alerts_notif_enable_btn')}
            </button>
          </div>
        )}
        {notifPerm === 'denied' && (
          <div role="status" className="p-2 bg-pastel-butter/60 border border-ink rounded-lg text-[10px] text-ink">
            {t('alerts_notif_denied')}
          </div>
        )}

        {/* SOURCE STATUS PANEL */}
        {alertsSourceStatus && (
          <section
            aria-label={t('alerts_source_status')}
            className="p-2.5 bg-white border border-ink rounded-lg space-y-1.5"
          >
            <div className="text-[10px] font-bold text-ink uppercase">{t('alerts_source_status')}</div>
            <div className="grid grid-cols-2 gap-1.5 text-[9px]">
              {(['weather', 'price', 'disease', 'cash', 'insurance', 'follow_up'] as const).map(k => {
                const st = alertsSourceStatus[k];
                if (!st) return null;
                return (
                  <div
                    key={k}
                    title={st.message}
                    className="px-2 py-1 border border-ink/40 rounded flex items-center justify-between gap-1 bg-cream/60"
                  >
                    <span className="uppercase font-bold text-ink truncate">{k.replace('_', ' ')}</span>
                    <span className={`px-1 rounded font-bold uppercase border border-ink/40 ${freshnessStyle(st.freshness)}`}>
                      {st.status === 'ok' ? st.freshness : st.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* FILTER PILLS */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-[10px]" role="tablist" aria-label="Alert categories">
          {FILTER_KEYS.map(f => {
            const count = f.id === 'all' ? alerts.length : alerts.filter(a => a.type === f.id).length;
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={activeFilter === f.id}
                onClick={() => setActiveFilter(f.id)}
                className={`px-2.5 py-1 rounded border border-ink uppercase font-bold whitespace-nowrap ${
                  activeFilter === f.id ? 'bg-ink text-cream' : 'bg-white text-ink'
                }`}
              >
                {t(f.labelKey)} ({count})
              </button>
            );
          })}
        </div>

        {/* LOADING */}
        {alertsLoading && alerts.length === 0 && (
          <div role="status" className="p-6 text-center bg-white border-2 border-ink rounded-xl text-[11px] text-[#555]">
            {t('alerts_loading')}
          </div>
        )}

        {/* ERROR */}
        {alertsError && (
          <div role="alert" className="p-3 bg-pastel-pink/70 border-2 border-ink rounded-xl space-y-2 text-[11px] text-ink">
            <div className="font-bold">{t('alerts_error')}</div>
            <div className="text-[10px] opacity-80">{alertsError}</div>
            <button
              onClick={() => refreshAlerts(true)}
              className="px-3 py-1 bg-white border border-ink rounded font-bold text-[10px]"
            >
              {t('alerts_refresh')}
            </button>
          </div>
        )}

        {/* EMPTY */}
        {!alertsLoading && !alertsError && filtered.length === 0 && (
          <div className="p-5 text-center bg-white border-2 border-ink rounded-xl space-y-2">
            <span className="material-symbols-outlined text-[28px] text-[#777]" aria-hidden="true">check_circle</span>
            <p className="text-[11px] text-[#444] leading-relaxed">{t('alerts_empty')}</p>
          </div>
        )}

        {/* ALERTS CARDS */}
        {filtered.map(alert => {
          const isRead = readAlertIds.has(alert.id) || Boolean(alert.isRead);
          return (
            <article
              key={alert.id}
              onClick={() => markAlertRead(alert.id)}
              className={`p-3.5 border-2 border-ink rounded-xl shadow-sticker space-y-2 transition-all cursor-pointer ${
                isRead ? 'bg-white opacity-85' : 'bg-pastel-butter/40 ring-1 ring-hot-coral'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded font-bold uppercase ${badgeStyle(alert.type)}`}>
                    {alert.type}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded font-bold uppercase border border-ink/50 ${freshnessStyle(alert.freshness)}`}>
                    {alert.freshness === 'stale' ? t('alerts_stale_badge') : (alert.freshness || 'unknown')}
                  </span>
                  {alert.severity === 'critical' && (
                    <span className="px-1.5 py-0.5 rounded bg-ink text-cream font-bold uppercase">
                      CRITICAL
                    </span>
                  )}
                </div>
                <span className="text-[#555]">
                  {isRead ? t('alerts_read_badge') : (alert.updatedAt || alert.createdAt || '').slice(0, 16).replace('T', ' ')}
                </span>
              </div>

              <h2 className="font-headline font-bold text-xs text-ink leading-snug">
                {lang === 'kn' ? alert.titleKn : alert.titleEn}
              </h2>

              <p className="text-[11px] text-[#444] font-body leading-relaxed">
                {lang === 'kn' ? alert.bodyKn : alert.bodyEn}
              </p>

              {/* Provenance metadata */}
              <div className="p-2 bg-cream border border-ink/30 rounded text-[9px] text-[#444] space-y-0.5">
                <div><strong>{t('alerts_source_label')}:</strong> {alert.source || 'Unknown'}</div>
                {alert.affectedArea && (
                  <div><strong>{t('alerts_area_label')}:</strong> {alert.affectedArea}</div>
                )}
                {(alert.timeWindowStart || alert.timeWindowEnd) && (
                  <div>
                    <strong>{t('alerts_window_label')}:</strong>{' '}
                    {String(alert.timeWindowStart || '').slice(0, 10)} → {String(alert.timeWindowEnd || '').slice(0, 10)}
                  </div>
                )}
                {alert.updatedAt && (
                  <div><strong>{t('alerts_updated_label')}:</strong> {alert.updatedAt.slice(0, 19).replace('T', ' ')} UTC</div>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex gap-2 flex-wrap">
                {(alert.type === 'weather' || alert.actionType === 'weather') && (
                  <a
                    href="https://mausam.imd.gov.in/responsive/radar.php"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => {
                      e.stopPropagation();
                      markAlertRead(alert.id);
                    }}
                    className="flex-1 py-2 px-2 bg-pastel-butter border border-ink rounded-lg font-mono text-[10px] font-bold text-ink text-center shadow-sticker-sm"
                  >
                    {lang === 'kn' ? 'IMD ರೇಡಾರ್ ↗' : 'IMD Radar ↗'}
                  </a>
                )}
                {alert.actionType === 'market' && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      markAlertRead(alert.id);
                      navigate('/market');
                    }}
                    className="flex-1 py-2 bg-pastel-mint border border-ink rounded-lg font-mono text-[10px] font-bold text-ink shadow-sticker-sm"
                  >
                    {t('alerts_open_market')}
                  </button>
                )}
                {(alert.actionType === 'scan' || alert.type === 'disease' || alert.type === 'follow_up') && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      markAlertRead(alert.id);
                      navigate('/scan');
                    }}
                    className="flex-1 py-2 bg-pastel-mint border border-ink rounded-lg font-mono text-[10px] font-bold text-ink shadow-sticker-sm"
                  >
                    {t('alerts_open_scan')}
                  </button>
                )}
                {(alert.actionType === 'plan' || alert.type === 'cash') && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      markAlertRead(alert.id);
                      navigate('/plan');
                    }}
                    className="flex-1 py-2 bg-pastel-mint border border-ink rounded-lg font-mono text-[10px] font-bold text-ink shadow-sticker-sm"
                  >
                    {t('alerts_open_plan')}
                  </button>
                )}
                <button
                  onClick={e => {
                    e.stopPropagation();
                    playVoiceAlert(alert);
                  }}
                  aria-label={t('alerts_listen')}
                  className="px-3 py-2 bg-white border border-ink rounded-lg font-mono text-[10px] font-bold text-ink flex items-center gap-1 hover:bg-cream shadow-sticker-sm"
                >
                  <span className="material-symbols-outlined text-[15px] text-hot-coral" aria-hidden="true">
                    {playingAudioId === alert.id ? 'volume_up' : 'volume_mute'}
                  </span>
                  <span>{t('alerts_listen')}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
