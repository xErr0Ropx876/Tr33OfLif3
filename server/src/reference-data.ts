// Pure TypeScript agronomic reference schemas & bootstrap data (browser + Node safe, zero Node built-ins)

export const REFERENCE_BOOTSTRAP_VERSION = '2026.11.2';

export type TreatmentVerificationStatus = 'VERIFIED' | 'UNVERIFIED_CANDIDATE' | 'RETIRED';
export type ExpertApprovalStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

export interface TreatmentRecord {
  id: string;
  nameEn: string;
  nameKn: string;
  type: 'chemical' | 'bio' | 'cultural';
  compatibleCrops: string[];
  compatibleDiseases: string[];
  activeIngredient: string;
  formulation: string;
  dosage: string;
  dosagePerAcre: string;
  waterPerAcre: string;
  applicationMethod: string;
  applicationInterval: string;
  phiDays: number | null; // Pre-Harvest Interval in days (mandatory for chemicals)
  reiHours: number | null; // Re-Entry Interval in hours (mandatory for chemicals)
  pricePerAcre: number;
  efficacy: number | null; // Null unless locally validated trial range is documented
  locallyValidatedProtectionRange: {
    minPct: number;
    maxPct: number;
    citation: string;
  } | null;
  applicationWindow: string;
  precautionEn: string;
  precautionKn: string;
  verified: boolean;
  verificationStatus: TreatmentVerificationStatus;
  expertApprovalStatus: ExpertApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  lastVerifiedDate: string | null;
  source: string;
}

export interface VarietyRecord {
  id: string;
  crop: string;
  name: string;
  kannadaName: string;
  durationDays: number;
  blastResistance: 'High' | 'Moderate' | 'Susceptible';
  yieldPerAcreQuintals: number;
  notes: string;
}

export interface CropBudget {
  crop: string;
  expectedYieldQuintalsPerAcre: number;
  seedCostPerAcre: number;
  fertilizerCostPerAcre: number;
  laborCostPerAcre: number;
  typicalLossPctModerateSeverity: number;
  typicalLossPctHighSeverity: number;
  assumptionSource: string;
}

export interface MspRecord {
  commodity: string;
  cropYear: string;
  season: string;
  mspPerQuintal: number;
  bonusPerQuintal: number;
  effectiveMsp: number;
  notifiedBy: string;
  source: string;
  asOf: string;
}

export interface MillPaymentRecord {
  millName: string;
  district: string;
  avgDelayDays: number;
  frpDisbursedPct: number;
  circle: string;
  asOf: string;
  advisoryNoteEn: string;
  advisoryNoteKn: string;
  source: string;
}

export interface KccTerms {
  baseInterestRate: number;
  subventionDiscount: number;
  effectivePromptRate: number;
  maxLimitSmallHolder: number;
  tenureMonths: number;
  schemeName: string;
  source: string;
  asOf: string;
}

// 1. Original 4 Audited Treatments (Preserving IDs; complete safety metadata)
export const SEED_TREATMENTS: Record<string, TreatmentRecord> = {
  tricyclazole_75_wp: {
    id: 'tricyclazole_75_wp',
    nameEn: 'Tricyclazole 75% WP',
    nameKn: 'ಟ್ರೈಸೈಕ್ಲಜೋಲ್ 75% ಡಬ್ಲ್ಯೂಪಿ',
    type: 'chemical',
    compatibleCrops: ['paddy', 'rice'],
    compatibleDiseases: ['rice blast', 'leaf blast', 'neck blast', 'magnaporthe oryzae'],
    activeIngredient: 'Tricyclazole 75% w/w',
    formulation: 'Wettable Powder (WP)',
    dosage: '0.6 g / L of water',
    dosagePerAcre: '120 g in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'High-volume foliar spray covering upper and lower leaf blades',
    applicationInterval: 'Repeat after 10–14 days only if lesions progress (max 2 sprays/season)',
    phiDays: 30,
    reiHours: 12,
    pricePerAcre: 600,
    efficacy: null, // Economic yield protection remains UNAVAILABLE unless trial recovery range cited
    locallyValidatedProtectionRange: null,
    applicationWindow: '4:00 PM - 6:00 PM (Ensure 4h rainfast window)',
    precautionEn: 'Observed 30-day Pre-Harvest Interval (PHI) and 12h Re-Entry Interval (REI). Wear mask & gloves; avoid drift to fish ponds.',
    precautionKn: 'ಕೊಯ್ಲಿಗೆ 30 ದಿನ ಮುನ್ನ ಸಿಂಪಡಣೆ ನಿಲ್ಲಿಸಿ (PHI 30 ದಿನ, REI 12 ಗಂಟೆ). ಮುಖಗವಸು ಮತ್ತು ಕೈಗವಸು ಧರಿಸಿ.',
    verified: true,
    verificationStatus: 'VERIFIED',
    expertApprovalStatus: 'APPROVED',
    approvedBy: 'uas_dharwad_seed_audit',
    approvedAt: '2026-11-01T00:00:00Z',
    lastVerifiedDate: '2026-11-01',
    source: 'CIBRC Approved Label & UAS Dharwad Paddy Package of Practices'
  },
  pseudomonas_fluorescens_wp: {
    id: 'pseudomonas_fluorescens_wp',
    nameEn: 'Pseudomonas fluorescens 0.5% WP (Bio-fungicide)',
    nameKn: 'ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೊಸೆನ್ಸ್ 0.5% ಡಬ್ಲ್ಯೂಪಿ',
    type: 'bio',
    compatibleCrops: ['paddy', 'rice', 'tomato', 'chilli', 'groundnut'],
    compatibleDiseases: ['rice blast', 'magnaporthe oryzae', 'sheath blight', 'bacterial leaf blight', 'wilt', 'tikka leaf spot'],
    activeIngredient: 'Pseudomonas fluorescens (1x10^8 CFU/g min)',
    formulation: 'Wettable Powder (WP)',
    dosage: '5 g / L of water',
    dosagePerAcre: '1.0 kg in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray or nursery root dip',
    applicationInterval: '10–15 day interval during humid vegetative phase',
    phiDays: 0,
    reiHours: 4,
    pricePerAcre: 350,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Early morning (6:00 AM - 8:00 AM) or cool evening',
    precautionEn: 'Do not tank-mix with synthetic chemical fungicides or copper bactericides. Store in cool dry shade.',
    precautionKn: 'ರಾಸಾಯನಿಕ ಶಿಲೀಂಧ್ರನಾಶಕಗಳು ಅಥವಾ ತಾಮ್ರದ ಔಷಧಿಗಳೊಂದಿಗೆ ಬೆರೆಸಬೇಡಿ.',
    verified: true,
    verificationStatus: 'VERIFIED',
    expertApprovalStatus: 'APPROVED',
    approvedBy: 'uas_dharwad_seed_audit',
    approvedAt: '2026-11-01T00:00:00Z',
    lastVerifiedDate: '2026-11-01',
    source: 'ICAR-NBAIR & UAS Dharwad Bio-Control Package of Practices'
  },
  kasugamycin_3_sl: {
    id: 'kasugamycin_3_sl',
    nameEn: 'Kasugamycin 3% SL',
    nameKn: 'ಕಾಸುಗಾಮೈಸಿನ್ 3% ಎಸ್.ಎಲ್',
    type: 'chemical',
    compatibleCrops: ['paddy', 'rice'],
    compatibleDiseases: ['rice blast', 'magnaporthe oryzae', 'bacterial leaf blight', 'xanthomonas oryzae'],
    activeIngredient: 'Kasugamycin 3% w/v',
    formulation: 'Soluble Liquid (SL)',
    dosage: '2.0 ml / L of water',
    dosagePerAcre: '400 ml in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Uniform foliar spray on active lesions',
    applicationInterval: 'Repeat after 10–12 days only under active disease pressure',
    phiDays: 21,
    reiHours: 12,
    pricePerAcre: 720,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Early morning or late afternoon',
    precautionEn: '21-day PHI & 12h REI required. Measure dosage strictly per CIBRC label; do not mix with strongly alkaline sprays.',
    precautionKn: 'ಕೊಯ್ಲಿಗೆ 21 ದಿನ ಮುನ್ನ ಬಳಸಬೇಡಿ (REI 12 ಗಂಟೆ). ಕ್ಷಾರೀಯ ದ್ರಾವಣಗಳೊಂದಿಗೆ ಬೆರೆಸಬೇಡಿ.',
    verified: true,
    verificationStatus: 'VERIFIED',
    expertApprovalStatus: 'APPROVED',
    approvedBy: 'uas_dharwad_seed_audit',
    approvedAt: '2026-11-01T00:00:00Z',
    lastVerifiedDate: '2026-11-01',
    source: 'Central Insecticides Board & Registration Committee (CIBRC) Registered Label'
  },
  neem_oil_10000_ppm: {
    id: 'neem_oil_10000_ppm',
    nameEn: 'Azadirachtin 1% EC (Neem Oil 10,000 PPM)',
    nameKn: 'ಬೇವಿನ ಎಣ್ಣೆ 10,000 ಪಿಪಿಎಂ (ಅಜಾಡಿರಾಕ್ಟಿನ್ 1%)',
    type: 'bio',
    compatibleCrops: ['paddy', 'rice', 'chilli', 'tomato', 'maize', 'cotton', 'mango', 'groundnut'],
    compatibleDiseases: ['thrips', 'aphids', 'whitefly', 'fall armyworm', 'leaf folder', 'sucking pest', 'pest infestation'],
    activeIngredient: 'Azadirachtin 1% (10,000 PPM)',
    formulation: 'Emulsifiable Concentrate (EC)',
    dosage: '2.5 ml / L of water',
    dosagePerAcre: '500 ml in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray targeting leaf undersides and growing shoots',
    applicationInterval: 'Every 7–10 days during early pest build-up',
    phiDays: 3,
    reiHours: 4,
    pricePerAcre: 280,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Cool evening hours (4:30 PM - 6:30 PM)',
    precautionEn: 'Do not spray under midday heat to avoid leaf scorch. 3-day PHI; keep away from honeybees during peak foraging.',
    precautionKn: 'ಬಿಸಿಲಿನ ವೇಳೆಯಲ್ಲಿ ಸಿಂಪಡಿಸಬೇಡಿ; ಸಂಜೆ ತಂಪಾದ ಸಮಯದಲ್ಲಿ ಬಳಸಿ (PHI 3 ದಿನ).',
    verified: true,
    verificationStatus: 'VERIFIED',
    expertApprovalStatus: 'APPROVED',
    approvedBy: 'uas_dharwad_seed_audit',
    approvedAt: '2026-11-01T00:00:00Z',
    lastVerifiedDate: '2026-11-01',
    source: 'CIBRC & Karnataka Organic Farming Mission Advisory'
  }
};

// 2. Multi-Crop Candidate Protocols — STRICTLY UNVERIFIED_CANDIDATE until formal TREATMENT_APPROVER review
export const UNVERIFIED_CANDIDATE_TREATMENTS: Record<string, TreatmentRecord> = {
  propiconazole_25_ec: {
    id: 'propiconazole_25_ec',
    nameEn: 'Propiconazole 25% EC (Candidate)',
    nameKn: 'ಪ್ರೊಪಿಕೊನಜೋಲ್ 25% ಇಸಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['paddy', 'rice', 'groundnut'],
    compatibleDiseases: ['sheath blight', 'rhizoctonia solani', 'brown spot', 'false smut', 'tikka leaf spot'],
    activeIngredient: 'Propiconazole 25% w/w',
    formulation: 'Emulsifiable Concentrate (EC)',
    dosage: '1.0 ml / L of water',
    dosagePerAcre: '200 ml in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray directed at basal leaf sheaths',
    applicationInterval: '15 days if sheath lesions advance',
    phiDays: null, // Pending independent CIBRC crop-specific PHI verification
    reiHours: null,
    pricePerAcre: 420,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Late afternoon',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending formal PHI/REI label sign-off by Treatment Approver.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ; ಕೃಷಿ ತಜ್ಞರ ಸಲಹೆ ಇಲ್ಲದೆ ಬಳಸಬೇಡಿ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC / UAS Dharwad Label Verification'
  },
  hexaconazole_5_ec: {
    id: 'hexaconazole_5_ec',
    nameEn: 'Hexaconazole 5% EC (Candidate)',
    nameKn: 'ಹೆಕ್ಸಾಕೊನಜೋಲ್ 5% ಇಸಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['paddy', 'mango', 'groundnut'],
    compatibleDiseases: ['sheath blight', 'powdery mildew', 'tikka leaf spot', 'rust'],
    activeIngredient: 'Hexaconazole 5% w/w',
    formulation: 'Emulsifiable Concentrate (EC)',
    dosage: '2.0 ml / L of water',
    dosagePerAcre: '400 ml in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray',
    applicationInterval: '14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 360,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Evening spray',
    precautionEn: 'UNVERIFIED CANDIDATE: Requires crop-specific CIBRC PHI/REI verification.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ; ತಜ್ಞರ ಅನುಮೋದನೆ ಅಗತ್ಯ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC / UAS Dharwad Label Verification'
  },
  mancozeb_75_wp: {
    id: 'mancozeb_75_wp',
    nameEn: 'Mancozeb 75% WP (Candidate)',
    nameKn: 'ಮ್ಯಾಂಕೋಜೆಬ್ 75% ಡಬ್ಲ್ಯೂಪಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['paddy', 'tomato', 'potato', 'chilli', 'groundnut'],
    compatibleDiseases: ['brown spot', 'bipolaris oryzae', 'early blight', 'alternaria solani', 'late blight', 'tikka leaf spot'],
    activeIngredient: 'Mancozeb 75% w/w',
    formulation: 'Wettable Powder (WP)',
    dosage: '2.5 g / L of water',
    dosagePerAcre: '500 g in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Protectant foliar spray',
    applicationInterval: '10–14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 320,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Clear windless morning or evening',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending formal crop-specific PHI/REI sign-off.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ; ತಜ್ಞರ ಸಲಹೆ ಪಡೆಯಿರಿ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC Label Verification'
  },
  copper_oxychloride_50_wp: {
    id: 'copper_oxychloride_50_wp',
    nameEn: 'Copper Oxychloride 50% WP (Candidate)',
    nameKn: 'ಕಾಪರ್ ಆಕ್ಸಿಕ್ಲೋರೈಡ್ 50% ಡಬ್ಲ್ಯೂಪಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['paddy', 'mango', 'chilli', 'tomato'],
    compatibleDiseases: ['bacterial leaf blight', 'bacterial spot', 'canker', 'anthracnose'],
    activeIngredient: 'Copper Oxychloride 50% WP',
    formulation: 'Wettable Powder (WP)',
    dosage: '2.5 - 3.0 g / L',
    dosagePerAcre: '500 g in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray',
    applicationInterval: '10–14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 450,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Cool morning/evening',
    precautionEn: 'UNVERIFIED CANDIDATE: Do not mix with bio-agents. Pending formal PHI/REI review.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC Label Verification'
  },
  azoxystrobin_23_sc: {
    id: 'azoxystrobin_23_sc',
    nameEn: 'Azoxystrobin 23% SC (Candidate)',
    nameKn: 'ಅಜೋಕ್ಸಿಸ್ಟ್ರೋಬಿನ್ 23% ಎಸ್.ಸಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['chilli', 'tomato', 'mango', 'paddy'],
    compatibleDiseases: ['anthracnose', 'colletotrichum capsici', 'fruit rot', 'early blight', 'powdery mildew'],
    activeIngredient: 'Azoxystrobin 23% w/v',
    formulation: 'Suspension Concentrate (SC)',
    dosage: '1.0 ml / L of water',
    dosagePerAcre: '200 ml in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray',
    applicationInterval: '10–14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 890,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Evening spray',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending independent CIBRC PHI/REI approval.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC / IIHR Verification'
  },
  chlorothalonil_75_wp: {
    id: 'chlorothalonil_75_wp',
    nameEn: 'Chlorothalonil 75% WP (Candidate)',
    nameKn: 'ಕ್ಲೋರೋಥಲೋನಿಲ್ 75% ಡಬ್ಲ್ಯೂಪಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['tomato', 'groundnut'],
    compatibleDiseases: ['early blight', 'late blight', 'tikka leaf spot'],
    activeIngredient: 'Chlorothalonil 75% WP',
    formulation: 'Wettable Powder (WP)',
    dosage: '2.0 g / L of water',
    dosagePerAcre: '400 g in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar protectant spray',
    applicationInterval: '10–14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 510,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Evening spray',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending formal PHI/REI & crop-label sign-off.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC Label Verification'
  },
  carbendazim_50_wp: {
    id: 'carbendazim_50_wp',
    nameEn: 'Carbendazim 50% WP (Candidate)',
    nameKn: 'ಕಾರ್ಬೆಂಡಾಜಿಮ್ 50% ಡಬ್ಲ್ಯೂಪಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['sugarcane', 'mango', 'groundnut'],
    compatibleDiseases: ['red rot', 'sett rot', 'anthracnose'],
    activeIngredient: 'Carbendazim 50% WP',
    formulation: 'Wettable Powder (WP)',
    dosage: '1.0 g / L',
    dosagePerAcre: 'Sett dip / spot spray per pending expert review',
    waterPerAcre: '200 L',
    applicationMethod: 'Sett dip / targeted drench',
    applicationInterval: 'Single pre-planting sett treatment',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 290,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Pre-planting sett treatment only',
    precautionEn: 'UNVERIFIED CANDIDATE: Regulatory restriction review & PHI/REI verification required.',
    precautionKn: 'ಅಧಿಕೃತ ನಿಯಂತ್ರಣ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending Regulatory & CIBRC Verification'
  },
  metalaxyl_mancozeb: {
    id: 'metalaxyl_mancozeb',
    nameEn: 'Metalaxyl-M 4% + Mancozeb 64% WP (Candidate)',
    nameKn: 'ಮೆಟಾಲಾಕ್ಸಿಲ್ + ಮ್ಯಾಂಕೋಜೆಬ್ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'chemical',
    compatibleCrops: ['tomato', 'chilli'],
    compatibleDiseases: ['late blight', 'phytophthora infestans', 'damping off'],
    activeIngredient: 'Metalaxyl-M 4% + Mancozeb 64%',
    formulation: 'Wettable Powder (WP)',
    dosage: '2.5 g / L of water',
    dosagePerAcre: '500 g in 200 L water',
    waterPerAcre: '200 L',
    applicationMethod: 'Foliar spray',
    applicationInterval: '10–14 days',
    phiDays: null,
    reiHours: null,
    pricePerAcre: 680,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Dry evening window',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending PHI/REI label audit.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending CIBRC / IIHR Verification'
  },
  trichoderma_viride_wp: {
    id: 'trichoderma_viride_wp',
    nameEn: 'Trichoderma viride 1% WP (Candidate Bio-agent)',
    nameKn: 'ಟ್ರೈಕೋಡರ್ಮಾ ವಿರಿಡೆ 1% ಡಬ್ಲ್ಯೂಪಿ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
    type: 'bio',
    compatibleCrops: ['sugarcane', 'chilli', 'groundnut', 'tomato'],
    compatibleDiseases: ['red rot', 'root rot', 'stem rot', 'fusarium wilt'],
    activeIngredient: 'Trichoderma viride (2x10^6 CFU/g)',
    formulation: 'Wettable Powder (WP)',
    dosage: '10 g / L or 2.5 kg/acre soil enrichment',
    dosagePerAcre: '2.5 kg mixed with FYM/compost',
    waterPerAcre: 'Soil/FYM application',
    applicationMethod: 'Soil enrichment or sett treatment',
    applicationInterval: 'At planting & 45 DAS',
    phiDays: 0,
    reiHours: 4,
    pricePerAcre: 300,
    efficacy: null,
    locallyValidatedProtectionRange: null,
    applicationWindow: 'Moist soil application in cool hours',
    precautionEn: 'UNVERIFIED CANDIDATE: Pending UAS Dharwad regional strain approval.',
    precautionKn: 'ಅಧಿಕೃತ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.',
    verified: false,
    verificationStatus: 'UNVERIFIED_CANDIDATE',
    expertApprovalStatus: 'PENDING',
    approvedBy: null,
    approvedAt: null,
    lastVerifiedDate: null,
    source: 'Draft Candidate — Pending ICAR-NBAIR Verification'
  }
};

// 3. 52 Regional Karnataka Cultivars across 12 Crops
export const SEED_VARIETIES: VarietyRecord[] = [
  // Paddy (14 varieties)
  { id: 'bpt_5204', crop: 'paddy', name: 'BPT-5204 (Samba Mahsuri)', kannadaName: 'ಬಿಪಿಟಿ-5204 (ಸಾಂಬಾ ಮಸೂರಿ)', durationDays: 145, blastResistance: 'Susceptible', yieldPerAcreQuintals: 24, notes: 'Super fine grain, premier mandi demand in Haveri & Davangere; requires blast vigilance' },
  { id: 'ir_64', crop: 'paddy', name: 'IR-64', kannadaName: 'ಐಆರ್-64', durationDays: 120, blastResistance: 'Moderate', yieldPerAcreQuintals: 26, notes: 'Medium slender irrigated staple across Tungabhadra belt' },
  { id: 'jaya', crop: 'paddy', name: 'Jaya', kannadaName: 'ಜಯ', durationDays: 130, blastResistance: 'Susceptible', yieldPerAcreQuintals: 28, notes: 'High-yielding bold grain coastal & canal variety' },
  { id: 'rnr_15048', crop: 'paddy', name: 'RNR-15048 (Telangana Sona)', kannadaName: 'ಆರ್.ಎನ್.ಆರ್-15048 (ತೆಲಂಗಾಣ ಸೋನಾ)', durationDays: 125, blastResistance: 'High', yieldPerAcreQuintals: 25, notes: 'Low GI slender rice, strong genetic resistance to leaf and neck blast' },
  { id: 'gangavathi_sona', crop: 'paddy', name: 'Gangavathi Sona (GGV-05-01)', kannadaName: 'ಗಂಗಾವತಿ ಸೋನಾ', durationDays: 135, blastResistance: 'Moderate', yieldPerAcreQuintals: 24, notes: 'UAS Raichur selection suited for salinity & Tungabhadra command' },
  { id: 'jyothi', crop: 'paddy', name: 'Jyothi (PTB-39)', kannadaName: 'ಜ್ಯೋತಿ', durationDays: 115, blastResistance: 'Moderate', yieldPerAcreQuintals: 23, notes: 'Red rice preferred in Malnad & Dakshina Kannada' },
  { id: 'uma_mo16', crop: 'paddy', name: 'Uma (MO-16)', kannadaName: 'ಉಮಾ (ಎಂಒ-16)', durationDays: 120, blastResistance: 'High', yieldPerAcreQuintals: 26, notes: 'Lodging-resistant coastal red paddy' },
  { id: 'mtu_1001', crop: 'paddy', name: 'MTU-1001 (Vijetha)', kannadaName: 'ಎಂ.ಟಿ.ಯು-1001', durationDays: 135, blastResistance: 'Moderate', yieldPerAcreQuintals: 27, notes: 'Widely cultivated Kharif variety in Koppal & Haveri' },
  { id: 'mtu_1010', crop: 'paddy', name: 'MTU-1010 (Cottondora Sannalu)', kannadaName: 'ಎಂ.ಟಿ.ಯು-1010', durationDays: 120, blastResistance: 'Moderate', yieldPerAcreQuintals: 26, notes: 'Short duration irrigated Rabi/Kharif cultivar' },
  { id: 'tunga', crop: 'paddy', name: 'Tunga (IET-13901)', kannadaName: 'ತುಂಗಾ', durationDays: 135, blastResistance: 'High', yieldPerAcreQuintals: 25, notes: 'UAS Bengaluru Malnad blast-tolerant selection' },
  { id: 'dodda_byra', crop: 'paddy', name: 'Dodda Byra (Sirsi Drill Paddy)', kannadaName: 'ದೊಡ್ಡ ಬೈರ', durationDays: 140, blastResistance: 'Moderate', yieldPerAcreQuintals: 20, notes: 'Traditional rainfed drill-sown paddy in Haveri/Uttara Kannada transition belt' },
  { id: 'intan', crop: 'paddy', name: 'Intan', kannadaName: 'ಇಂಟಾನ್', durationDays: 155, blastResistance: 'Moderate', yieldPerAcreQuintals: 22, notes: 'Upland & heavy rainfall Malnad cultivar' },
  { id: 'kmp_175', crop: 'paddy', name: 'KMP-175 (Sahyadri Megha)', kannadaName: 'ಸಹ್ಯಾದ್ರಿ ಮೇಘಾ', durationDays: 125, blastResistance: 'High', yieldPerAcreQuintals: 24, notes: 'UAHS Shivamogga aerobic & blast-resistant red paddy' },
  { id: 'sona_masoori_improved', crop: 'paddy', name: 'Improved Samba Mahsuri (RP Bio-226)', kannadaName: 'ಸುಧಾರಿತ ಸಾಂಬಾ ಮಸೂರಿ', durationDays: 140, blastResistance: 'Moderate', yieldPerAcreQuintals: 24, notes: 'Carries Xa21+xa13+xa5 genes for Bacterial Leaf Blight resistance' },

  // Sugarcane (6 varieties)
  { id: 'co_86032', crop: 'sugarcane', name: 'Co-86032 (Nayana)', kannadaName: 'ಕೋ-86032 (ನಯನ)', durationDays: 360, blastResistance: 'High', yieldPerAcreQuintals: 450, notes: 'Benchmark 11.5% sugar recovery, ratoon resilience across Haveri & Belagavi' },
  { id: 'co_0238', crop: 'sugarcane', name: 'Co-0238 (Karan 4)', kannadaName: 'ಕೋ-0238', durationDays: 360, blastResistance: 'Moderate', yieldPerAcreQuintals: 500, notes: 'High tonnage cane; monitor closely for red rot in waterlogged pockets' },
  { id: 'co_vc_99463', crop: 'sugarcane', name: 'CoVC-99463 (VC-Fibre)', kannadaName: 'ಕೋವಿಸಿ-99463', durationDays: 350, blastResistance: 'High', yieldPerAcreQuintals: 440, notes: 'UAS Mandya early-maturing cane cultivar' },
  { id: 'snk_09293', crop: 'sugarcane', name: 'SNK-09293 (Sankeshwar Cane)', kannadaName: 'ಎಸ್.ಎನ್.ಕೆ-09293', durationDays: 360, blastResistance: 'High', yieldPerAcreQuintals: 460, notes: 'UAS Dharwad Sankeshwar station red-rot tolerant release' },
  { id: 'co_62175', crop: 'sugarcane', name: 'Co-62175', kannadaName: 'ಕೋ-62175', durationDays: 375, blastResistance: 'Moderate', yieldPerAcreQuintals: 430, notes: 'Thick stalk variety for deep black cotton soils' },
  { id: 'co_m_0265', crop: 'sugarcane', name: 'CoM-0265 (Phule 265)', kannadaName: 'ಫುಲೆ 265', durationDays: 360, blastResistance: 'High', yieldPerAcreQuintals: 480, notes: 'Tolerant to saline soils along Krishna/Tungabhadra rivers' },

  // Byadgi Chilli (5 varieties)
  { id: 'byadgi_kaddi', crop: 'chilli', name: 'Byadgi Kaddi', kannadaName: 'ಬ್ಯಾಡಗಿ ಕಡ್ಡಿ', durationDays: 160, blastResistance: 'Moderate', yieldPerAcreQuintals: 10, notes: 'GI-tagged Haveri wrinkled pod, low pungency, deep capsanthin color' },
  { id: 'byadgi_dabbi', crop: 'chilli', name: 'Byadgi Dabbi', kannadaName: 'ಬ್ಯಾಡಗಿ ಡಬ್ಬಿ', durationDays: 170, blastResistance: 'Moderate', yieldPerAcreQuintals: 12, notes: 'Plump pod favored for oleoresin oil extraction; susceptible to thrips/anthracnose' },
  { id: 'dyavanur_dabbi', crop: 'chilli', name: 'Dyavanur Dabbi (Dabbi Local)', kannadaName: 'ದ್ಯಾವನೂರು ಡಬ್ಬಿ', durationDays: 165, blastResistance: 'Moderate', yieldPerAcreQuintals: 11, notes: 'High aroma heirloom chilli selection in Kundgol & Haveri' },
  { id: 'arka_khyati', crop: 'chilli', name: 'Arka Khyati', kannadaName: 'ಅರ್ಕಾ ಖ್ಯಾತಿ', durationDays: 150, blastResistance: 'High', yieldPerAcreQuintals: 15, notes: 'IIHR Bengaluru hybrid tolerant to high temperature and powdery mildew' },
  { id: 'guntur_sannam', crop: 'chilli', name: 'Guntur Sannam (S4)', kannadaName: 'ಗುಂಟೂರು ಸಣ್ಣಂ', durationDays: 155, blastResistance: 'Moderate', yieldPerAcreQuintals: 16, notes: 'High pungency spicy red chilli cultivar' },

  // Tomato (5 varieties)
  { id: 'tomato_arka_rakshak', crop: 'tomato', name: 'Arka Rakshak (IIHR F1)', kannadaName: 'ಅರ್ಕಾ ರಕ್ಷಕ್', durationDays: 75, blastResistance: 'High', yieldPerAcreQuintals: 220, notes: 'IIHR triple-disease resistant (ToLCV, bacterial wilt, early blight)' },
  { id: 'tomato_arka_samrat', crop: 'tomato', name: 'Arka Samrat', kannadaName: 'ಅರ್ಕಾ ಸಾಮ್ರಾಟ್', durationDays: 75, blastResistance: 'High', yieldPerAcreQuintals: 210, notes: 'Obovate firm fruit resistant to bacterial wilt & leaf curl' },
  { id: 'tomato_shivam', crop: 'tomato', name: 'Tomato Hybrid Shivam', kannadaName: 'ಟೊಮ್ಯಾಟೋ ಶಿವಮ್', durationDays: 70, blastResistance: 'Moderate', yieldPerAcreQuintals: 180, notes: 'Popular Haveri intercrop with sugarcane furrows' },
  { id: 'tomato_sankranthi', crop: 'tomato', name: 'Sankranthi (UAS-B)', kannadaName: 'ಸಂಕ್ರಾಂತಿ ಟೊಮ್ಯಾಟೋ', durationDays: 70, blastResistance: 'Moderate', yieldPerAcreQuintals: 165, notes: 'Tomato leaf curl virus tolerant open-pollinated line' },
  { id: 'tomato_abhinav', crop: 'tomato', name: 'Abhinav F1', kannadaName: 'ಅಭಿನವ್ ಎಫ್1', durationDays: 68, blastResistance: 'Moderate', yieldPerAcreQuintals: 195, notes: 'Long shelf-life determinate summer hybrid' },

  // Maize (5 varieties)
  { id: 'maize_pioneer_p3396', crop: 'maize', name: 'Pioneer P3396', kannadaName: 'ಪಯೋನೀರ್ ಪಿ3396', durationDays: 110, blastResistance: 'High', yieldPerAcreQuintals: 32, notes: 'Flagship Ranebennur/Byadgi rainfed & irrigated yellow hybrid' },
  { id: 'maize_nah_1137', crop: 'maize', name: 'Hema (NAH-1137)', kannadaName: 'ಹೇಮಾ (ಎನ್.ಎ.ಹೆಚ್-1137)', durationDays: 115, blastResistance: 'High', yieldPerAcreQuintals: 30, notes: 'UAS Mandya/Bengaluru Turcicum leaf blight tolerant single-cross hybrid' },
  { id: 'maize_nk_6240', crop: 'maize', name: 'Syngenta NK-6240', kannadaName: 'ಎನ್.ಕೆ-6240', durationDays: 112, blastResistance: 'Moderate', yieldPerAcreQuintals: 34, notes: 'Deep orange grain, high shelling percentage' },
  { id: 'maize_cp_818', crop: 'maize', name: 'CP-818', kannadaName: 'ಸಿ.ಪಿ-818', durationDays: 110, blastResistance: 'Moderate', yieldPerAcreQuintals: 31, notes: 'Stalk-rot tolerant Kharif hybrid in Haveri taluk' },
  { id: 'maize_ganga_11', crop: 'maize', name: 'Ganga-11 / Arjun (EH-434042)', kannadaName: 'ಅರ್ಜುನ್ ಮೆಕ್ಕೆಜೋಳ', durationDays: 105, blastResistance: 'High', yieldPerAcreQuintals: 27, notes: 'UAS Dharwad transition-zone drought tolerant cultivar' },

  // Mango (4 varieties)
  { id: 'mango_alphonso', crop: 'mango', name: 'Alphonso (Badami / Hapuz)', kannadaName: 'ಆಲ್ಫೋನ್ಸೊ (ಬಾದಾಮಿ)', durationDays: 180, blastResistance: 'Moderate', yieldPerAcreQuintals: 40, notes: 'Premier Haveri/Dharwad table variety; prone to spongy tissue & powdery mildew' },
  { id: 'mango_kesar', crop: 'mango', name: 'Gir Kesar', kannadaName: 'ಕೇಸರ್ ಮಾವು', durationDays: 175, blastResistance: 'High', yieldPerAcreQuintals: 45, notes: 'Regular bearer with strong pulp color & export demand' },
  { id: 'mango_totapuri', crop: 'mango', name: 'Totapuri (Ginimoothi)', kannadaName: 'ತೋತಾಪುರಿ (ಗಿಣಿಮೂತಿ)', durationDays: 170, blastResistance: 'High', yieldPerAcreQuintals: 55, notes: 'Heavy yielder for juice processing; moderate anthracnose tolerance' },
  { id: 'mango_mallika', crop: 'mango', name: 'Mallika (Neelum x Dashehari)', kannadaName: 'ಮಲ್ಲಿಕಾ ಮಾವು', durationDays: 185, blastResistance: 'Moderate', yieldPerAcreQuintals: 48, notes: 'High TSS sweet cultivar, watch for hopper & anthracnose in humid spells' },

  // Groundnut (4 varieties)
  { id: 'groundnut_gpbd_4', crop: 'groundnut', name: 'GPBD-4 (UAS Dharwad)', kannadaName: 'ಜಿ.ಪಿ.ಬಿ.ಡಿ-4', durationDays: 105, blastResistance: 'High', yieldPerAcreQuintals: 12, notes: 'Benchmark late leaf spot (Tikka) and rust resistant Karnataka bunch cultivar' },
  { id: 'groundnut_tmv_2', crop: 'groundnut', name: 'TMV-2', kannadaName: 'ಟಿ.ಎಂ.ವಿ-2', durationDays: 105, blastResistance: 'Susceptible', yieldPerAcreQuintals: 9, notes: 'Traditional confectionery pod; susceptible to Tikka leaf spot' },
  { id: 'groundnut_dh_86', crop: 'groundnut', name: 'Dh-86', kannadaName: 'ಡಿ.ಹೆಚ್-86', durationDays: 110, blastResistance: 'High', yieldPerAcreQuintals: 13, notes: 'UAS Dharwad summer irrigated high-oil line' },
  { id: 'groundnut_g2_52', crop: 'groundnut', name: 'G2-52 (Dh-256)', kannadaName: 'ಜಿ2-52', durationDays: 108, blastResistance: 'High', yieldPerAcreQuintals: 12, notes: 'Foliar-disease tolerant bunch type for Northern Transitional Zone' },

  // Cotton (3 varieties)
  { id: 'cotton_dch32', crop: 'cotton', name: 'DCH-32 (Jayalakshmi)', kannadaName: 'ಹತ್ತಿ ಡಿ.ಸಿ.ಹೆಚ್-32', durationDays: 180, blastResistance: 'Moderate', yieldPerAcreQuintals: 12, notes: 'Extra-long staple hybrid originated at UAS Dharwad' },
  { id: 'cotton_sahana', crop: 'cotton', name: 'Sahana (NDLH-1938)', kannadaName: 'ಸಹನಾ ಹತ್ತಿ', durationDays: 165, blastResistance: 'High', yieldPerAcreQuintals: 11, notes: 'Jassid-tolerant straight variety suited to Ranebennur/Savanur black soils' },
  { id: 'cotton_jayadhar', crop: 'cotton', name: 'Jayadhar (Herbaceum)', kannadaName: 'ಜಯಧರ ಹತ್ತಿ', durationDays: 175, blastResistance: 'High', yieldPerAcreQuintals: 8, notes: 'Rainfed drought-hardy desi cotton of North Karnataka' },

  // Ragi / Finger Millet (2 varieties)
  { id: 'ragi_gpu_28', crop: 'ragi', name: 'GPU-28 (UAS Bengaluru)', kannadaName: 'ಜಿ.ಪಿ.ಯು-28 ರಾಗಿ', durationDays: 115, blastResistance: 'High', yieldPerAcreQuintals: 16, notes: 'Highly resistant to finger and neck blast across Karnataka' },
  { id: 'ragi_mr_6', crop: 'ragi', name: 'MR-6 (Divya)', kannadaName: 'ಎಂ.ಆರ್-6 ದಿವ್ಯ ರಾಗಿ', durationDays: 120, blastResistance: 'High', yieldPerAcreQuintals: 17, notes: 'Long duration high-straw dual purpose cultivar' },

  // Jowar / Sorghum (2 varieties)
  { id: 'jowar_m35_1', crop: 'jowar', name: 'M-35-1 (Maldandi)', kannadaName: 'ಮಾಲ್ದಂಡಿ ಬಿಳಿ ಜೋಳ', durationDays: 120, blastResistance: 'High', yieldPerAcreQuintals: 11, notes: 'Premier North Karnataka Rabi rotti sorghum' },
  { id: 'jowar_csv_29r', crop: 'jowar', name: 'CSV-29R (Phule Vasudha)', kannadaName: 'ಸಿ.ಎಸ್.ವಿ-29ಆರ್ ಜೋಳ', durationDays: 122, blastResistance: 'High', yieldPerAcreQuintals: 14, notes: 'Deep soil charcoal-rot tolerant Rabi variety' },

  // Tur / Pigeonpea & Onion (2 varieties -> 52 total!)
  { id: 'tur_ts3r', crop: 'pigeonpea', name: 'TS-3R (UAS Raichur Tur)', kannadaName: 'ಟಿ.ಎಸ್-3ಆರ್ ತೊಗರಿ', durationDays: 155, blastResistance: 'High', yieldPerAcreQuintals: 9, notes: 'Fusarium wilt resistant bold red pigeonpea' },
  { id: 'onion_bhima_super', crop: 'onion', name: 'Bhima Super (Kharif Onion)', kannadaName: 'ಭೀಮಾ ಸೂಪರ್ ಈರುಳ್ಳಿ', durationDays: 105, blastResistance: 'Moderate', yieldPerAcreQuintals: 95, notes: 'DOGR red onion suited to Dharwad/Haveri/Gadag belt' }
];

// 4. Regional Crop Budgets with explicit assumption citations
export const SEED_CROP_BUDGETS: Record<string, CropBudget> = {
  paddy: {
    crop: 'paddy',
    expectedYieldQuintalsPerAcre: 24,
    seedCostPerAcre: 1400,
    fertilizerCostPerAcre: 4800,
    laborCostPerAcre: 7200,
    typicalLossPctModerateSeverity: 0.35,
    typicalLossPctHighSeverity: 0.65,
    assumptionSource: 'UAS Dharwad Farm Management Handbook (Haveri Zone-8 Irrigated Paddy)'
  },
  sugarcane: {
    crop: 'sugarcane',
    expectedYieldQuintalsPerAcre: 450,
    seedCostPerAcre: 8500,
    fertilizerCostPerAcre: 12000,
    laborCostPerAcre: 14000,
    typicalLossPctModerateSeverity: 0.20,
    typicalLossPctHighSeverity: 0.45,
    assumptionSource: 'Karnataka Cane Directorate & UAS Sankeshwar Crop Budget'
  },
  tomato: {
    crop: 'tomato',
    expectedYieldQuintalsPerAcre: 160,
    seedCostPerAcre: 3200,
    fertilizerCostPerAcre: 5400,
    laborCostPerAcre: 6000,
    typicalLossPctModerateSeverity: 0.30,
    typicalLossPctHighSeverity: 0.60,
    assumptionSource: 'IIHR & Dept of Horticulture Karnataka Vegetable Enterprise Budget'
  },
  maize: {
    crop: 'maize',
    expectedYieldQuintalsPerAcre: 28,
    seedCostPerAcre: 1800,
    fertilizerCostPerAcre: 3600,
    laborCostPerAcre: 4200,
    typicalLossPctModerateSeverity: 0.25,
    typicalLossPctHighSeverity: 0.50,
    assumptionSource: 'UAS Dharwad Ranebennur/Haveri Rainfed Maize Economics'
  },
  chilli: {
    crop: 'chilli',
    expectedYieldQuintalsPerAcre: 11,
    seedCostPerAcre: 2800,
    fertilizerCostPerAcre: 5200,
    laborCostPerAcre: 9500,
    typicalLossPctModerateSeverity: 0.30,
    typicalLossPctHighSeverity: 0.60,
    assumptionSource: 'Byadgi Chilli Growers Cost of Cultivation Survey (UHS Bagalkot)'
  },
  groundnut: {
    crop: 'groundnut',
    expectedYieldQuintalsPerAcre: 11,
    seedCostPerAcre: 3400,
    fertilizerCostPerAcre: 2600,
    laborCostPerAcre: 4500,
    typicalLossPctModerateSeverity: 0.25,
    typicalLossPctHighSeverity: 0.55,
    assumptionSource: 'UAS Dharwad Oilseed Economic Bulletin'
  },
  mango: {
    crop: 'mango',
    expectedYieldQuintalsPerAcre: 42,
    seedCostPerAcre: 0,
    fertilizerCostPerAcre: 4500,
    laborCostPerAcre: 6500,
    typicalLossPctModerateSeverity: 0.25,
    typicalLossPctHighSeverity: 0.55,
    assumptionSource: 'UHS Bagalkot Mango Orchard Management Norms'
  }
};

// 5. MSP Reference Data
export const SEED_MSP: MspRecord[] = [
  {
    commodity: 'Paddy (Common)',
    cropYear: '2026-27',
    season: 'Kharif',
    mspPerQuintal: 2183,
    bonusPerQuintal: 0,
    effectiveMsp: 2183,
    notifiedBy: 'Commission for Agricultural Costs & Prices (CACP), Govt of India',
    source: 'Press Information Bureau (PIB) / Ministry of Agriculture',
    asOf: 'June 2026'
  },
  {
    commodity: 'Paddy (Grade A)',
    cropYear: '2026-27',
    season: 'Kharif',
    mspPerQuintal: 2203,
    bonusPerQuintal: 0,
    effectiveMsp: 2203,
    notifiedBy: 'CACP, Govt of India',
    source: 'PIB Agriculture Gazette',
    asOf: 'June 2026'
  },
  {
    commodity: 'Maize',
    cropYear: '2026-27',
    season: 'Kharif',
    mspPerQuintal: 2090,
    bonusPerQuintal: 0,
    effectiveMsp: 2090,
    notifiedBy: 'CACP, Govt of India',
    source: 'PIB Agriculture Gazette',
    asOf: 'June 2026'
  },
  {
    commodity: 'Cotton (Medium Staple)',
    cropYear: '2026-27',
    season: 'Kharif',
    mspPerQuintal: 6620,
    bonusPerQuintal: 0,
    effectiveMsp: 6620,
    notifiedBy: 'CACP, Govt of India',
    source: 'Cotton Corporation of India',
    asOf: 'June 2026'
  }
];

// 6. Sugar Mill Payment Delays (Curated Reference)
export const SEED_MILL_PAYMENTS: MillPaymentRecord[] = [
  {
    millName: 'Mudhol Cooperative Sugars Ltd',
    district: 'Bagalkot / Haveri Circle',
    avgDelayDays: 240,
    frpDisbursedPct: 60,
    circle: 'North Karnataka Sugar Belt',
    asOf: 'October 2025 (Karnataka Sugar Directorate)',
    advisoryNoteEn: 'Sugarcane mills typically pay 8 months late in Mudhol/Haveri circle. Maintain liquid cash buffer.',
    advisoryNoteKn: 'ಮುಧೋಳ/ಹಾವೇರಿ ವ್ಯಾಪ್ತಿಯ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆಗಳು ಸರಾಸರಿ 8 ತಿಂಗಳು ತಡವಾಗಿ ಪಾವತಿಸುತ್ತವೆ. ತುರ್ತು ನಗದು ಮೀಸಲಿಡಿ.',
    source: 'Karnataka State Cane Development & Sugar Directorate Public FRP Audit'
  },
  {
    millName: 'Haveri District Sugars & Allied',
    district: 'Haveri',
    avgDelayDays: 180,
    frpDisbursedPct: 82,
    circle: 'Central Tungabhadra Basin',
    asOf: 'November 2025',
    advisoryNoteEn: 'First crushing installment settled; balance 18% pending post-ethanol realization.',
    advisoryNoteKn: 'ಮೊದಲ ಕಂತು ಬಿಡುಗಡೆಯಾಗಿದೆ; ಶೇ 18 ರಷ್ಟು ಬಾಕಿ ಉಳಿದಿದೆ.',
    source: 'District Cane Commissioner Office Report'
  }
];

// 7. KCC Terms
export const SEED_KCC_TERMS: KccTerms = {
  baseInterestRate: 7.0,
  subventionDiscount: 3.0,
  effectivePromptRate: 4.0,
  maxLimitSmallHolder: 160000,
  tenureMonths: 12,
  schemeName: 'Modified Interest Subvention Scheme (MISS) via NABARD / DCC Banks',
  source: 'Reserve Bank of India (RBI) Priority Sector Lending Guidelines 2025-26',
  asOf: 'April 2026'
};

// ============================================================
// 8. 12-Field Versioned Taluk Provenance & Classification Systems
// ============================================================

import type {
  CanonicalFarmPlanRequest,
  RbiKccBankCategory,
  TalukZoneClassificationRecord
} from './planning-types.js';

const KVK_HANUMANAMATTI_META = {
  sourceOrganisation: 'ICAR-KVK Hanumanamatti (UAS Dharwad)',
  sourceDocument: 'District Agriculture Contingency Plan & KVK Haveri District Profile (2018–19)',
  sourceEdition: '2018–19 Historical Edition',
  publicationDate: '2019-03-31',
  verificationDate: '2026-11-17',
  verificationStatus: 'HISTORICAL_EVIDENCE_NEEDS_CURRENT_UASD_VALIDATION' as const,
  effectivePeriod: '2018-2019'
};

export const TALUK_ZONE_PROVENANCE_REGISTRY: TalukZoneClassificationRecord[] = [
  // KA Agro-Climatic Zones — All 8 Haveri Taluks
  ...(['Haveri', 'Byadagi', 'Hirekerur', 'Ranebennur', 'Savanur', 'Shiggaon', 'Rattihalli'] as const).map(
    (taluk): TalukZoneClassificationRecord => ({
      district: 'Haveri',
      taluk,
      classificationSystem: 'KARNATAKA_AGRO_CLIMATIC_ZONE',
      zoneCode: 'KA-ACZ-08',
      zoneName: 'Northern Transition Zone (Zone-8)',
      ...KVK_HANUMANAMATTI_META
    })
  ),
  {
    district: 'Haveri',
    taluk: 'Hangal',
    classificationSystem: 'KARNATAKA_AGRO_CLIMATIC_ZONE',
    zoneCode: 'KA-ACZ-09',
    zoneName: 'Hilly Zone (Zone-9)',
    ...KVK_HANUMANAMATTI_META
  },

  // UAS / NARP Research Zones (distinct taxonomy from KA Agro-Climatic Zones)
  ...(['Haveri', 'Byadagi', 'Hirekerur', 'Ranebennur', 'Savanur', 'Shiggaon', 'Rattihalli'] as const).map(
    (taluk): TalukZoneClassificationRecord => ({
      district: 'Haveri',
      taluk,
      classificationSystem: 'UAS_NARP_RESEARCH_ZONE',
      zoneCode: 'KA-NARP-NTZ',
      zoneName: 'UAS Dharwad Northern Transitional Research Zone (NARP)',
      ...KVK_HANUMANAMATTI_META
    })
  ),
  {
    district: 'Haveri',
    taluk: 'Hangal',
    classificationSystem: 'UAS_NARP_RESEARCH_ZONE',
    zoneCode: 'KA-NARP-HZ',
    zoneName: 'UAS Dharwad / UAHS Hilly Transition Research Zone (NARP)',
    ...KVK_HANUMANAMATTI_META
  },

  // ICAR NBSS&LUP Agro-Ecological Subregion (separate national classification)
  ...(
    ['Haveri', 'Byadagi', 'Hirekerur', 'Ranebennur', 'Savanur', 'Shiggaon', 'Rattihalli', 'Hangal'] as const
  ).map(
    (taluk): TalukZoneClassificationRecord => ({
      district: 'Haveri',
      taluk,
      classificationSystem: 'ICAR_AGRO_ECOLOGICAL_SUBREGION',
      zoneCode: taluk === 'Hangal' ? 'AESR-19.2' : 'AESR-6.4',
      zoneName:
        taluk === 'Hangal'
          ? 'Western Ghats & Sahyadri Transitional Belt (AESR 19.2 / 6.4 interface)'
          : 'North Karnataka Plateau, Hot Moist Semi-Arid Subregion (AESR 6.4)',
      sourceOrganisation: 'ICAR-NBSS&LUP Nagpur & KVK Hanumanamatti',
      sourceDocument: 'Agro-Ecological Subregions of India & Haveri KVK District Profile',
      sourceEdition: 'NBSS Pub. 35 / KVK 2018–19',
      publicationDate: '2019-03-31',
      verificationDate: '2026-11-17',
      verificationStatus: 'HISTORICAL_EVIDENCE_NEEDS_CURRENT_UASD_VALIDATION',
      effectivePeriod: '2018-2019'
    })
  )
];

export function resolveLocationProvenance(districtInput: string, talukInput?: string | null) {
  const district = (districtInput || '').trim() || 'Unknown District';
  const talukClean = (talukInput || '').trim();

  if (!talukClean) {
    return {
      district,
      taluk: null,
      zoneResolutionStatus: 'UNCERTAIN_NEEDS_TALUK' as const,
      zoneCalendarAutoAttached: false,
      verificationWarning:
        `Taluk in '${district}' is not specified. Zone classification cannot be determined (e.g. Hangal falls in Zone-9 whereas other Haveri taluks fall in Zone-8). Specify your taluk before relying on zone advice.`,
      records: [] as TalukZoneClassificationRecord[]
    };
  }

  const matched = TALUK_ZONE_PROVENANCE_REGISTRY.filter(
    r =>
      r.district.toLowerCase() === district.toLowerCase() &&
      r.taluk.toLowerCase() === talukClean.toLowerCase()
  );

  if (matched.length === 0) {
    return {
      district,
      taluk: talukClean,
      zoneResolutionStatus: 'UNRESOLVED' as const,
      zoneCalendarAutoAttached: false,
      verificationWarning: `No verified or historical zone mapping is registered for ${talukClean}, ${district}. Zone crop calendars will not be auto-attached.`,
      records: [] as TalukZoneClassificationRecord[]
    };
  }

  const hasVerified = matched.some(r => r.verificationStatus === 'CURRENT_VERIFIED');
  // Critical safety rule: NEVER auto-attach crop calendars from historical KVK 2018-19 evidence!
  return {
    district: matched[0].district,
    taluk: matched[0].taluk,
    zoneResolutionStatus: hasVerified ? ('RESOLVED_VERIFIED' as const) : ('RESOLVED_HISTORICAL_ONLY' as const),
    zoneCalendarAutoAttached: false,
    verificationWarning: hasVerified
      ? null
      : `Historical mapping (${matched[0].effectivePeriod || '2018-2019'}) from ${matched[0].sourceOrganisation}; current UAS Dharwad Package of Practices validation is required. Crop calendars are NOT auto-attached.`,
    records: matched
  };
}

// 9. RBI KCC Master Directions 2026-27 Versioning (Effective 2027-01-01 boundary)
export interface RbiKccRegulatoryRule {
  bankCategory: RbiKccBankCategory;
  ruleVersionEffectiveBefore2027: {
    versionLabel: string;
    baseInterestRatePct: number;
    promptRepaymentSubventionPct: number;
    effectivePromptRatePct: number;
    collateralFreeLimitPaise: string;
  };
  ruleVersionEffectiveOnOrAfter2027: {
    versionLabel: string;
    baseInterestRatePct: number;
    promptRepaymentSubventionPct: number;
    effectivePromptRatePct: number;
    collateralFreeLimitPaise: string;
  };
  sourceCitation: string;
}

export const RBI_KCC_2026_27_RULES: Record<RbiKccBankCategory, RbiKccRegulatoryRule> = {
  COMMERCIAL_BANK: {
    bankCategory: 'COMMERCIAL_BANK',
    ruleVersionEffectiveBefore2027: {
      versionLabel: 'RBI KCC Master Direction (Pre-2027 Transition)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '20000000'
    },
    ruleVersionEffectiveOnOrAfter2027: {
      versionLabel: 'RBI KCC Revised Directions FY 2026-27 (Effective 2027-01-01)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '20000000'
    },
    sourceCitation: 'RBI Master Directions on Kisan Credit Card Scheme (2026-27 Revision)'
  },
  SMALL_FINANCE_BANK: {
    bankCategory: 'SMALL_FINANCE_BANK',
    ruleVersionEffectiveBefore2027: {
      versionLabel: 'RBI KCC SFB Guidelines (Pre-2027)',
      baseInterestRatePct: 8.5,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 5.5,
      collateralFreeLimitPaise: '16000000'
    },
    ruleVersionEffectiveOnOrAfter2027: {
      versionLabel: 'RBI KCC Revised Directions — SFB Aligned (Effective 2027-01-01)',
      baseInterestRatePct: 7.5,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.5,
      collateralFreeLimitPaise: '20000000'
    },
    sourceCitation: 'RBI Small Finance Bank Priority Sector / KCC Guidelines (2026-27)'
  },
  REGIONAL_RURAL_BANK: {
    bankCategory: 'REGIONAL_RURAL_BANK',
    ruleVersionEffectiveBefore2027: {
      versionLabel: 'RBI / NABARD RRB KCC Directions (Pre-2027)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '20000000'
    },
    ruleVersionEffectiveOnOrAfter2027: {
      versionLabel: 'RBI / NABARD RRB KCC Revised Directions (Effective 2027-01-01)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '20000000'
    },
    sourceCitation: 'NABARD & RBI RRB KCC Operational Circular (2026-27)'
  },
  RURAL_COOPERATIVE_BANK: {
    bankCategory: 'RURAL_COOPERATIVE_BANK',
    ruleVersionEffectiveBefore2027: {
      versionLabel: 'NABARD / DCCB KCC Directions (Pre-2027)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '16000000'
    },
    ruleVersionEffectiveOnOrAfter2027: {
      versionLabel: 'RBI / NABARD Rural Co-operative KCC Directions (Effective 2027-01-01)',
      baseInterestRatePct: 7.0,
      promptRepaymentSubventionPct: 3.0,
      effectivePromptRatePct: 4.0,
      collateralFreeLimitPaise: '20000000'
    },
    sourceCitation: 'RBI Rural Co-operative Bank KCC Circular (2026-27)'
  }
};

export function resolveRbiKccRuleVersion(
  bankCategory: RbiKccBankCategory = 'COMMERCIAL_BANK',
  sanctionOrRenewalDate?: string | null
) {
  const entry = RBI_KCC_2026_27_RULES[bankCategory] || RBI_KCC_2026_27_RULES.COMMERCIAL_BANK;
  const effectiveDate = sanctionOrRenewalDate || '2026-11-17';
  const isPost2027 = effectiveDate >= '2027-01-01';
  const active = isPost2027
    ? entry.ruleVersionEffectiveOnOrAfter2027
    : entry.ruleVersionEffectiveBefore2027;
  return {
    bankCategory: entry.bankCategory,
    isPost2027Rule: isPost2027,
    sourceCitation: entry.sourceCitation,
    ...active
  };
}

// 10. Optional Editable Sample Haveri Template (Explicitly User-Requested On Empty Zero State)
export function getSampleHaveriFarmTemplate(asOfDate = '2026-11-17'): CanonicalFarmPlanRequest {
  const [yr, mo, dy] = asOfDate.split('-').map(Number);
  const addDaysIso = (days: number) => {
    const dt = new Date(Date.UTC(yr, mo - 1, dy + days));
    return dt.toISOString().slice(0, 10);
  };
  return {
    asOfDate,
    horizonMode: 'ROLLING_12M',
    forecastMode: 'BASE',
    farmProfile: {
      farmerName: 'Sample Haveri Smallholder',
      district: 'Haveri',
      taluk: 'Byadagi',
      village: 'Motebennur',
      openingCashBalancePaise: '2500000', // ₹25,000
      minimumReservePaise: '500000', // ₹5,000
      waterCapacityLitresPerDay: 45000,
      familyLabourPersonDaysPerMonth: 28,
      bankCategory: 'RURAL_COOPERATIVE_BANK',
      sanctionOrRenewalDate: asOfDate
    },
    landParcels: [
      { parcelId: 'parcel_1', name: 'Canal Paddy Block', acres: 2.0, soilType: 'Medium Black', irrigationType: 'CANAL' },
      { parcelId: 'parcel_2', name: 'Borewell Cane Block', acres: 1.0, soilType: 'Deep Black', irrigationType: 'BOREWELL' }
    ],
    cropCycles: [
      {
        cropCycleId: 'cycle_paddy_2026',
        cropName: 'paddy',
        variety: 'BPT-5204 (Samba Mahsuri)',
        parcelIds: ['parcel_1'],
        acres: 2.0,
        sowingDate: addDaysIso(15),
        expectedHarvestStartDate: addDaysIso(155),
        expectedHarvestEndDate: addDaysIso(165),
        disposition: {
          cropCycleId: 'cycle_paddy_2026',
          cropName: 'paddy',
          unit: 'quintal',
          grossExpectedYield: 48,
          postHarvestLoss: 2,
          homeConsumption: 4,
          retainedSeed: 1,
          expectedSaleQty: 41,
          expectedUnitPricePaise: '220000' // ₹2,200/qtl
        }
      },
      {
        cropCycleId: 'cycle_cane_2026',
        cropName: 'sugarcane',
        variety: 'Co-86032 (Nayana)',
        parcelIds: ['parcel_2'],
        acres: 1.0,
        sowingDate: addDaysIso(40),
        expectedHarvestStartDate: addDaysIso(400), // Extends beyond 12m rolling horizon cleanly!
        expectedHarvestEndDate: addDaysIso(415)
      }
    ],
    activities: [
      {
        id: 'act_dairy_1',
        type: 'DAIRY',
        name: '2 Murrah Buffaloes (Haveri Milk Union)',
        nameKn: '2 ಎಮ್ಮೆಗಳು (ಹಾವೇರಿ ಹಾಲು ಒಕ್ಕೂಟ)',
        startDate: asOfDate,
        recurrence: 'MONTHLY',
        expectedInflowPaise: '1100000', // ₹11,000/mo
        expectedOutflowPaise: '420000', // ₹4,200/mo fodder/vet
        waterDemandLitresPerDay: 240,
        labourPersonDays: 8
      }
    ],
    directExpenses: [
      {
        expenseId: 'exp_paddy_transplant',
        cropCycleId: 'cycle_paddy_2026',
        category: 'DIRECT_LABOUR',
        description: 'Paddy transplanting labour (2 acres)',
        expenseDate: addDaysIso(35),
        paymentDate: addDaysIso(35),
        amountPaise: '950000'
      },
      {
        expenseId: 'exp_cane_planting_labour',
        cropCycleId: 'cycle_cane_2026',
        category: 'DIRECT_LABOUR',
        description: 'Sugarcane furrow & sett planting labour (1 acre)',
        expenseDate: addDaysIso(45),
        paymentDate: addDaysIso(45),
        amountPaise: '1250000'
      }
    ],
    openingInventoryLots: [
      {
        purchaseId: 'open_urea_1',
        itemId: 'urea_fertilizer',
        itemName: 'Neem-Coated Urea (50kg bags)',
        itemCategory: 'FERTILIZER',
        batchLotId: 'LOT-UREA-2026A',
        purchaseDate: addDaysIso(-20),
        expiryDate: null,
        unit: 'kg',
        quantity: 150,
        totalCostPaise: '90000',
        supplier: 'Byadagi PACS',
        paymentType: 'CASH',
        verificationStatus: 'VERIFIED',
        recallWithdrawalStatus: 'ACTIVE',
        physicalCondition: 'USABLE'
      }
    ],
    inputConsumptions: [
      {
        consumptionId: 'cons_paddy_urea_1',
        itemId: 'urea_fertilizer',
        cropCycleId: 'cycle_paddy_2026',
        consumptionDate: addDaysIso(25),
        unit: 'kg',
        quantity: 100
      }
    ],
    notes: 'Sample editable template for Haveri smallholder (start-from-template mode).'
  };
}

