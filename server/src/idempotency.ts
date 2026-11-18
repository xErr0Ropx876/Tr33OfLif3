import crypto from 'crypto';
import type { Request } from 'express';

/**
 * Produces a deterministic canonical JSON string with deeply sorted object keys
 * so equivalent JSON payloads with different key orderings yield identical SHA-256 digests.
 */
export function canonicalizeForHash(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString(10);
  if (Array.isArray(value)) return value.map(canonicalizeForHash);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        out[key] = canonicalizeForHash(v);
      }
    }
    return out;
  }
  return value;
}

export function computeCanonicalPayloadHash(payload: unknown): string {
  const normalized = JSON.stringify(canonicalizeForHash(payload));
  return crypto.createHash('sha256').update(normalized || 'null', 'utf8').digest('hex');
}

export function buildScopedIdempotencyDocId(uid: string, endpoint: string, idempotencyKey: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${uid}|${endpoint}|${idempotencyKey}`, 'utf8')
    .digest('hex')
    .slice(0, 40);
  return `${endpoint.replace(/[^a-zA-Z0-9]/g, '_').replace(/^_+|_+$/g, '')}_${digest}`;
}

export function extractRequiredIdempotencyKey(req: Request): string {
  const headerVal =
    (req.get('Idempotency-Key') || req.get('X-Idempotency-Key') || req.get('x-idempotency-key') || '').trim();
  if (!headerVal || headerVal.length < 4 || headerVal.length > 160) {
    throw new Error('IDEMPOTENCY_KEY_REQUIRED: Send a valid Idempotency-Key header (4-160 chars).');
  }
  return headerVal;
}
