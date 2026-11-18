import {
  SEED_TREATMENTS,
  UNVERIFIED_CANDIDATE_TREATMENTS,
  REFERENCE_BOOTSTRAP_VERSION,
  type TreatmentRecord
} from './reference-data.js';

export interface RegistryStoreAdapter {
  listTreatments(): Promise<TreatmentRecord[]>;
  getTreatment(id: string): Promise<TreatmentRecord | null>;
  upsertTreatment(record: TreatmentRecord): Promise<void>;
  getVersion(): Promise<string>;
  bumpVersion(newVersion: string): Promise<void>;
  writeAuditLog(entry: {
    actorUid: string;
    actorRole: string;
    action: string;
    targetCollection: string;
    targetId: string;
    before: unknown;
    after: unknown;
  }): Promise<void>;
}

export interface RejectedTreatmentInfo {
  id: string;
  reason:
    | 'UNKNOWN_ID'
    | 'UNVERIFIED_CANDIDATE'
    | 'RETIRED'
    | 'NOT_APPROVED'
    | 'MISSING_SAFETY_METADATA'
    | 'CROP_INCOMPATIBLE'
    | 'DISEASE_INCOMPATIBLE';
  detail: string;
}

export interface TreatmentValidationOutcome {
  verifiedTreatments: TreatmentRecord[];
  rejectedTreatments: RejectedTreatmentInfo[];
  referenceVersion: string;
}

class InMemoryBootstrapStore implements RegistryStoreAdapter {
  private map = new Map<string, TreatmentRecord>();
  private version = REFERENCE_BOOTSTRAP_VERSION;
  public audits: any[] = [];

  constructor(initial: Record<string, TreatmentRecord>) {
    for (const [k, v] of Object.entries(initial)) {
      this.map.set(k, structuredClone(v));
    }
  }

  async listTreatments(): Promise<TreatmentRecord[]> {
    return Array.from(this.map.values()).map(v => structuredClone(v));
  }

  async getTreatment(id: string): Promise<TreatmentRecord | null> {
    const item = this.map.get(id);
    return item ? structuredClone(item) : null;
  }

  async upsertTreatment(record: TreatmentRecord): Promise<void> {
    this.map.set(record.id, structuredClone(record));
  }

  async getVersion(): Promise<string> {
    return this.version;
  }

  async bumpVersion(newVersion: string): Promise<void> {
    this.version = newVersion;
  }

  async writeAuditLog(entry: any): Promise<void> {
    this.audits.push({ ...entry, timestamp: new Date().toISOString() });
  }
}

export function isTreatmentSafetyComplete(record: TreatmentRecord): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!record.activeIngredient?.trim()) missing.push('activeIngredient');
  if (!record.formulation?.trim()) missing.push('formulation');
  if (!record.compatibleCrops?.length) missing.push('compatibleCrops');
  if (!record.compatibleDiseases?.length) missing.push('compatibleDiseases');
  if (!record.dosage?.trim()) missing.push('dosage');
  if (!record.dosagePerAcre?.trim()) missing.push('dosagePerAcre');
  if (!record.applicationMethod?.trim()) missing.push('applicationMethod');
  if (!record.applicationInterval?.trim()) missing.push('applicationInterval');
  if (!record.precautionEn?.trim()) missing.push('precautionEn');
  if (!record.precautionKn?.trim()) missing.push('precautionKn');
  if (!record.source?.trim()) missing.push('source');
  if (!record.lastVerifiedDate?.trim()) missing.push('lastVerifiedDate');

  if (record.type === 'chemical') {
    if (record.phiDays === null || record.phiDays === undefined) missing.push('phiDays');
    if (record.reiHours === null || record.reiHours === undefined) missing.push('reiHours');
  }

  return { ok: missing.length === 0, missing };
}

function normalizeToken(val: string): string {
  return val.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function cropMatches(record: TreatmentRecord, crop: string): boolean {
  const normCrop = normalizeToken(crop);
  if (!normCrop) return false;
  return record.compatibleCrops.some(c => {
    const nc = normalizeToken(c);
    return normCrop.includes(nc) || nc.includes(normCrop);
  });
}

function diseaseMatches(record: TreatmentRecord, diseaseName: string, pathogen: string): boolean {
  const haystack = normalizeToken(`${diseaseName} ${pathogen}`);
  if (!haystack) return false;
  return record.compatibleDiseases.some(d => {
    const nd = normalizeToken(d);
    return haystack.includes(nd) || nd.includes(haystack);
  });
}

export class TreatmentRegistryService {
  private adapter: RegistryStoreAdapter;
  private cachedRecords: Map<string, TreatmentRecord> | null = null;
  private cachedVersion: string = REFERENCE_BOOTSTRAP_VERSION;
  private onVersionChangeHooks: Array<() => void> = [];

  constructor(adapter?: RegistryStoreAdapter) {
    this.adapter =
      adapter ||
      new InMemoryBootstrapStore({
        ...SEED_TREATMENTS,
        ...UNVERIFIED_CANDIDATE_TREATMENTS
      });
  }

  setAdapter(adapter: RegistryStoreAdapter): void {
    this.adapter = adapter;
    this.invalidateCache();
  }

  onCacheInvalidate(hook: () => void): void {
    this.onVersionChangeHooks.push(hook);
  }

  invalidateCache(): void {
    this.cachedRecords = null;
    for (const hook of this.onVersionChangeHooks) {
      try {
        hook();
      } catch {
        // Best-effort cache invalidation hook
      }
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (this.cachedRecords) return;
    const [records, version] = await Promise.all([
      this.adapter.listTreatments(),
      this.adapter.getVersion()
    ]);
    const map = new Map<string, TreatmentRecord>();
    for (const rec of records) {
      map.set(rec.id, rec);
    }
    this.cachedRecords = map;
    this.cachedVersion = version;
  }

  async getReferenceVersion(): Promise<string> {
    await this.ensureLoaded();
    return this.cachedVersion;
  }

  async listApprovedForCrop(crop: string): Promise<TreatmentRecord[]> {
    await this.ensureLoaded();
    const out: TreatmentRecord[] = [];
    for (const rec of this.cachedRecords!.values()) {
      if (
        rec.verificationStatus === 'VERIFIED' &&
        rec.expertApprovalStatus === 'APPROVED' &&
        isTreatmentSafetyComplete(rec).ok &&
        cropMatches(rec, crop)
      ) {
        out.push(structuredClone(rec));
      }
    }
    return out;
  }

  async listAllRegistryRecords(): Promise<{
    referenceVersion: string;
    approved: TreatmentRecord[];
    candidatesAndRetired: TreatmentRecord[];
  }> {
    await this.ensureLoaded();
    const approved: TreatmentRecord[] = [];
    const candidatesAndRetired: TreatmentRecord[] = [];
    for (const rec of this.cachedRecords!.values()) {
      if (
        rec.verificationStatus === 'VERIFIED' &&
        rec.expertApprovalStatus === 'APPROVED' &&
        isTreatmentSafetyComplete(rec).ok
      ) {
        approved.push(structuredClone(rec));
      } else {
        candidatesAndRetired.push(structuredClone(rec));
      }
    }
    return { referenceVersion: this.cachedVersion, approved, candidatesAndRetired };
  }

  async validateCandidateTreatmentIds(
    candidateIds: string[],
    crop: string,
    diseaseName: string,
    pathogen: string
  ): Promise<TreatmentValidationOutcome> {
    await this.ensureLoaded();
    const verifiedTreatments: TreatmentRecord[] = [];
    const rejectedTreatments: RejectedTreatmentInfo[] = [];
    const seen = new Set<string>();

    for (const rawId of candidateIds) {
      const id = String(rawId || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);

      const rec = this.cachedRecords!.get(id);
      if (!rec) {
        rejectedTreatments.push({
          id,
          reason: 'UNKNOWN_ID',
          detail: `Treatment ID '${id}' does not exist in authoritative registry.`
        });
        continue;
      }

      if (rec.verificationStatus === 'RETIRED') {
        rejectedTreatments.push({
          id,
          reason: 'RETIRED',
          detail: `Treatment '${id}' is retired from production recommendations.`
        });
        continue;
      }

      if (rec.verificationStatus === 'UNVERIFIED_CANDIDATE') {
        rejectedTreatments.push({
          id,
          reason: 'UNVERIFIED_CANDIDATE',
          detail: `Treatment '${id}' is an UNVERIFIED_CANDIDATE pending formal label & safety verification.`
        });
        continue;
      }

      if (rec.expertApprovalStatus !== 'APPROVED') {
        rejectedTreatments.push({
          id,
          reason: 'NOT_APPROVED',
          detail: `Treatment '${id}' approval status is '${rec.expertApprovalStatus}', not 'APPROVED'.`
        });
        continue;
      }

      const safety = isTreatmentSafetyComplete(rec);
      if (!safety.ok) {
        rejectedTreatments.push({
          id,
          reason: 'MISSING_SAFETY_METADATA',
          detail: `Treatment '${id}' missing mandatory safety fields: ${safety.missing.join(', ')}.`
        });
        continue;
      }

      if (!cropMatches(rec, crop)) {
        rejectedTreatments.push({
          id,
          reason: 'CROP_INCOMPATIBLE',
          detail: `Treatment '${id}' is not registered for crop '${crop}'.`
        });
        continue;
      }

      if (!diseaseMatches(rec, diseaseName, pathogen)) {
        rejectedTreatments.push({
          id,
          reason: 'DISEASE_INCOMPATIBLE',
          detail: `Treatment '${id}' does not cover disease '${diseaseName}'.`
        });
        continue;
      }

      verifiedTreatments.push(structuredClone(rec));
    }

    return {
      verifiedTreatments,
      rejectedTreatments,
      referenceVersion: this.cachedVersion
    };
  }

  /**
   * Governance mutation strictly guarded by caller verifying TREATMENT_APPROVER or ADMIN RBAC.
   */
  async updateApprovalStatus(params: {
    treatmentId: string;
    action: 'APPROVE' | 'RETIRE' | 'MARK_PENDING';
    actorUid: string;
    actorRole: string;
    phiDays?: number | null;
    reiHours?: number | null;
    verificationNote: string;
  }): Promise<TreatmentRecord> {
    await this.ensureLoaded();
    const existing = await this.adapter.getTreatment(params.treatmentId);
    if (!existing) {
      throw new Error(`TREATMENT_NOT_FOUND:${params.treatmentId}`);
    }

    const before = structuredClone(existing);
    const updated: TreatmentRecord = structuredClone(existing);
    if (params.phiDays !== undefined) updated.phiDays = params.phiDays;
    if (params.reiHours !== undefined) updated.reiHours = params.reiHours;

    const nowIso = new Date().toISOString();
    if (params.action === 'APPROVE') {
      updated.lastVerifiedDate = updated.lastVerifiedDate || nowIso.slice(0, 10);
      const safety = isTreatmentSafetyComplete({
        ...updated,
        verificationStatus: 'VERIFIED',
        expertApprovalStatus: 'APPROVED'
      });
      if (!safety.ok) {
        throw new Error(`INCOMPLETE_SAFETY_FIELDS:${safety.missing.join(',')}`);
      }
      if (!updated.dosage || updated.dosage.toLowerCase().includes('pending') || updated.dosagePerAcre.toLowerCase().includes('pending')) {
        throw new Error('INCOMPLETE_DOSAGE:Dosage still contains placeholder pending text.');
      }
      updated.verificationStatus = 'VERIFIED';
      updated.expertApprovalStatus = 'APPROVED';
      updated.verified = true;
      updated.approvedBy = params.actorUid;
      updated.approvedAt = nowIso;
      updated.lastVerifiedDate = nowIso.slice(0, 10);
    } else if (params.action === 'RETIRE') {
      updated.verificationStatus = 'RETIRED';
      updated.verified = false;
      updated.lastVerifiedDate = nowIso.slice(0, 10);
    } else {
      updated.verificationStatus = 'UNVERIFIED_CANDIDATE';
      updated.expertApprovalStatus = 'PENDING';
      updated.verified = false;
      updated.approvedBy = null;
      updated.approvedAt = null;
    }

    const newVersion = `${REFERENCE_BOOTSTRAP_VERSION}.${Date.now()}`;
    await this.adapter.upsertTreatment(updated);
    await this.adapter.bumpVersion(newVersion);
    await this.adapter.writeAuditLog({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `TREATMENT_${params.action}`,
      targetCollection: 'treatmentRegistry',
      targetId: params.treatmentId,
      before,
      after: { ...updated, verificationNote: params.verificationNote }
    });

    this.invalidateCache();
    return updated;
  }
}

export const treatmentRegistry = new TreatmentRegistryService();
