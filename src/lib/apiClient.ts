import { getAuthToken, getAppCheckToken, IS_DEV_ENV } from './firebase';

export class ApiHttpError extends Error {
  status: number;
  payload: any;

  constructor(status: number, message: string, payload?: any) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.payload = payload;
  }
}

export function resolveApiBaseUrl(configured?: string, isDev = IS_DEV_ENV): string {
  const raw = (configured || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/')) return raw.replace(/\/+$/, '');
  const parsed = new URL(raw);
  if (!isDev && parsed.protocol !== 'https:') {
    throw new Error('Insecure API endpoint rejected in production build; HTTPS is required.');
  }
  return raw.replace(/\/+$/, '');
}

export function createIdempotencyKey(prefix = 'tol'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
  onUploadProgress?: (pct: number) => void;
  maxRetries?: number;
  roleHeaderOverride?: string;
}

async function sendOnce(
  url: string,
  options: ApiRequestOptions,
  headers: Record<string, string>
): Promise<any> {
  if (options.onUploadProgress && options.body && typeof XMLHttpRequest !== 'undefined') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(options.method || 'POST', url, true);
      for (const [k, v] of Object.entries(headers)) {
        xhr.setRequestHeader(k, v);
      }

      const onAbort = () => {
        xhr.abort();
        reject(new DOMException('Request aborted', 'AbortError'));
      };
      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      xhr.upload.onprogress = evt => {
        if (evt.lengthComputable && evt.total > 0) {
          options.onUploadProgress!(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      xhr.onload = () => {
        options.signal?.removeEventListener('abort', onAbort);
        let parsed: any = null;
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {
          parsed = { raw: xhr.responseText };
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          options.onUploadProgress?.(100);
          resolve(parsed);
        } else {
          reject(new ApiHttpError(xhr.status, parsed?.message || parsed?.error || `HTTP ${xhr.status}`, parsed));
        }
      };

      xhr.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(new Error('Network transport error'));
      };

      xhr.send(JSON.stringify(options.body));
    });
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal
  });
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    throw new ApiHttpError(res.status, data?.message || data?.error || `HTTP ${res.status}`, data);
  }
  return data;
}

export async function apiRequest<T = any>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = resolveApiBaseUrl((import.meta as any).env?.VITE_API_BASE_URL, IS_DEV_ENV);
  const fullUrl = `${baseUrl}${path}`;
  const maxRetries = options.maxRetries ?? 2;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  const token = await getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const appCheckToken = await getAppCheckToken();
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }
  if (IS_DEV_ENV && options.roleHeaderOverride) {
    headers['x-demo-role'] = options.roleHeaderOverride;
  }

  let attempt = 0;
  while (true) {
    try {
      return await sendOnce(fullUrl, options, headers);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw err;
      }
      const retryable =
        err instanceof ApiHttpError ? isRetryableStatus(err.status) : true; // Network errors only
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      attempt++;
      const delayMs = Math.min(2000, 350 * Math.pow(2, attempt - 1));
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}

export const planApi = {
  getCurrentPlan: () => apiRequest('/api/plan/current'),
  getSampleTemplate: () => apiRequest('/api/plan/template'),
  listPlanHistory: () => apiRequest('/api/plan/history'),
  getHaveriTaluks: () => apiRequest('/api/reference/haveri-taluks'),
  generatePlan: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/generate', { method: 'POST', body, idempotencyKey }),
  mergeLocalDraft: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/merge', { method: 'POST', body, idempotencyKey }),
  previewScenarios: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/scenarios/preview', { method: 'POST', body, idempotencyKey }),
  applyScenario: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/scenarios/apply', { method: 'POST', body, idempotencyKey }),
  upsertExpense: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/expenses/upsert', { method: 'POST', body, idempotencyKey }),
  recordSale: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/sales', { method: 'POST', body, idempotencyKey }),
  settleReceivable: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/receivables/settle', { method: 'POST', body, idempotencyKey }),
  settlePayable: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/payables/settle', { method: 'POST', body, idempotencyKey }),
  purchaseInventory: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/inventory/purchase', { method: 'POST', body, idempotencyKey }),
  consumeInventory: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/inventory/consume', { method: 'POST', body, idempotencyKey }),
  writeOffInventory: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/inventory/write-off', { method: 'POST', body, idempotencyKey }),
  recordActual: (body: unknown, idempotencyKey: string) =>
    apiRequest('/api/plan/actuals', { method: 'POST', body, idempotencyKey })
};

export const alertsApi = {
  listAlerts: (params: {
    district?: string;
    type?: string;
    unreadOnly?: boolean;
    limit?: number;
    offset?: number;
    refresh?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params.district) qs.set('district', params.district);
    if (params.type && params.type !== 'all') qs.set('type', params.type);
    if (params.unreadOnly) qs.set('unreadOnly', 'true');
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    if (params.refresh) qs.set('refresh', 'true');
    const q = qs.toString();
    return apiRequest(`/api/alerts${q ? `?${q}` : ''}`);
  },
  refreshAlerts: (body: { district: string; lat?: number; lng?: number }) =>
    apiRequest('/api/alerts/refresh', { method: 'POST', body }),
  markRead: (alertId: string) =>
    apiRequest(`/api/alerts/${encodeURIComponent(alertId)}/read`, { method: 'POST' }),
  markAllRead: (district: string, alertIds?: string[]) =>
    apiRequest('/api/alerts/read-all', { method: 'POST', body: { district, alertIds } }),
  getPreferences: (district?: string) =>
    apiRequest(`/api/alerts/preferences${district ? `?district=${encodeURIComponent(district)}` : ''}`),
  updatePreferences: (prefs: Record<string, any>) =>
    apiRequest('/api/alerts/preferences', { method: 'PUT', body: prefs }),
  registerToken: (body: { token: string; district: string; optedIn: boolean; platform: 'web' | 'android' }) =>
    apiRequest('/api/alerts/notifications/register', { method: 'POST', body }),
  deleteToken: (token?: string) =>
    apiRequest(`/api/alerts/notifications/token${token ? `?token=${encodeURIComponent(token)}` : ''}`, {
      method: 'DELETE'
    })
};

export const mandiApi = {
  getLocations: () => apiRequest('/api/mandi/locations'),
  getNearbyMarkets: (params: {
    lat?: number;
    lng?: number;
    district?: string;
    taluk?: string;
    village?: string;
    radiusKm: number;
    refresh?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params.lat !== undefined && params.lng !== undefined) {
      qs.set('lat', String(params.lat));
      qs.set('lng', String(params.lng));
    } else {
      if (params.district) qs.set('district', params.district);
      if (params.taluk) qs.set('taluk', params.taluk);
      if (params.village) qs.set('village', params.village);
    }
    qs.set('radiusKm', String(params.radiusKm));
    if (params.refresh) qs.set('refresh', 'true');
    return apiRequest(`/api/mandi/nearby?${qs.toString()}`);
  },
  getMarketTrends: (marketId: string, params: { days?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.days && !params.startDate && !params.endDate) qs.set('days', params.days);
    const q = qs.toString();
    return apiRequest(`/api/mandi/markets/${encodeURIComponent(marketId)}/trends${q ? `?${q}` : ''}`);
  }
};
