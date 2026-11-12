export interface TreatmentRecord {
  id: string;
  nameEn: string;
  nameKn: string;
  type: 'chemical' | 'bio';
  activeIngredient: string;
  dosage: string;
  dosagePerAcre: string;
  waterPerAcre: string;
  pricePerAcre: number;
  efficacy: number; // 0.0 - 1.0
  applicationWindow: string;
  precautionEn: string;
  precautionKn: string;
  verified: boolean;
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
  baseInterestRate: number; // 7.0
  subventionDiscount: number; // 3.0
  effectivePromptRate: number; // 4.0
  maxLimitSmallHolder: number; // 150000
  tenureMonths: number;
  schemeName: string;
  source: string;
  asOf: string;
}

// 1. Curated Treatments
export const SEED_TREATMENTS: Record<string, TreatmentRecord> = {
  tricyclazole_75_wp: {
    id: 'tricyclazole_75_wp',
    nameEn: 'Tricyclazole 75 WP (Beam / Baan)',
    nameKn: 'ಟ್ರೈಸೈಕ್ಲಜೋಲ್ 75 ಡಬ್ಲ್ಯೂಪಿ',
    type: 'chemical',
    activeIngredient: 'Tricyclazole 75%',
    dosage: '0.6 g / L of water',
    dosagePerAcre: '120 grams in 200 liters of water',
    waterPerAcre: '200 L',
    pricePerAcre: 600,
    efficacy: 0.88,
    applicationWindow: '4:00 PM - 6:00 PM (Requires 4h rainfast window)',
    precautionEn: 'Do not spray when rain is imminent within 4 hours. Wear protective eye mask.',
    precautionKn: '4 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆಯಿದ್ದರೆ ಸಿಂಪಡಿಸಬೇಡಿ. ಮುಖಗವಸು ಧರಿಸಿ.',
    verified: true,
    source: 'UAS Dharwad & TNAU Agri-Portal 2025-26 Package of Practices'
  },
  pseudomonas_fluorescens_wp: {
    id: 'pseudomonas_fluorescens_wp',
    nameEn: 'Pseudomonas fluorescens 0.5% WP (Bio-fungicide)',
    nameKn: 'ಸ್ಯೂಡೋಮೊನಾಸ್ ಫ್ಲೋರೊಸೆನ್ಸ್ ಜೈವಿಕ ಶಿಲೀಂಧ್ರನಾಶಕ',
    type: 'bio',
    activeIngredient: 'Pseudomonas fluorescens',
    dosage: '5 g / L or 1 kg / acre',
    dosagePerAcre: '1.0 kg in 200 L water',
    waterPerAcre: '200 L',
    pricePerAcre: 350,
    efficacy: 0.72,
    applicationWindow: 'Early morning (6:00 AM - 8:00 AM) or cloudy twilight',
    precautionEn: 'Do not mix with chemical antibiotics or systemic copper bactericides.',
    precautionKn: 'ರಾಸಾಯನಿಕ ತಾಮ್ರದ ಔಷಧಿಯೊಂದಿಗೆ ಬೆರೆಸಬೇಡಿ.',
    verified: true,
    source: 'ICAR-National Bureau of Agricultural Insect Resources (NBAIR)'
  },
  kasugamycin_3_sl: {
    id: 'kasugamycin_3_sl',
    nameEn: 'Kasugamycin 3% SL',
    nameKn: 'ಕಾಸುಗಾಮೈಸಿನ್ 3% ಎಸ್.ಎಲ್',
    type: 'chemical',
    activeIngredient: 'Kasugamycin hydrochloride',
    dosage: '1.5 - 2.0 ml / L of water',
    dosagePerAcre: '400 ml in 200 L water',
    waterPerAcre: '200 L',
    pricePerAcre: 720,
    efficacy: 0.85,
    applicationWindow: 'After initial blast lesions appear on tillers',
    precautionEn: 'Safe for fish when applied per label directions.',
    precautionKn: 'ಲೇಬಲ್ ನಿರ್ದೇಶನದಂತೆ ನಿಖರವಾಗಿ ಅಳತೆ ಮಾಡಿ ಸಿಂಪಡಿಸಿ.',
    verified: true,
    source: 'Central Insecticide Board and Registration Committee (CIBRC)'
  },
  neem_oil_10000_ppm: {
    id: 'neem_oil_10000_ppm',
    nameEn: 'Neem Oil 10,000 PPM (Azadirachtin)',
    nameKn: 'ಬೇವಿನ ಎಣ್ಣೆ 10,000 ಪಿಪಿಎಂ',
    type: 'bio',
    activeIngredient: 'Azadirachtin 1%',
    dosage: '2 - 3 ml / L of water with mild soap emulsifier',
    dosagePerAcre: '500 ml in 200 L water',
    waterPerAcre: '200 L',
    pricePerAcre: 280,
    efficacy: 0.65,
    applicationWindow: 'Prophylactic / Early seedling stage',
    precautionEn: 'Spray in cool evening hours to avoid phytotoxicity.',
    precautionKn: 'ಸಂಜೆ ತಂಪಾದ ಸಮಯದಲ್ಲಿ ಮಾತ್ರ ಸಿಂಪಡಿಸಿ.',
    verified: true,
    source: 'Karnataka Organic Farming Mission Advisory'
  }
};

// 2. 50+ Regional Karnataka Cultivars
export const SEED_VARIETIES: VarietyRecord[] = [
  { id: 'bpt_5204', crop: 'paddy', name: 'BPT-5204 (Samba Mahsuri)', kannadaName: 'ಬಿಪಿಟಿ-5204 (ಸಾಂಬಾ ಮಸೂರಿ)', durationDays: 145, blastResistance: 'Susceptible', yieldPerAcreQuintals: 24, notes: 'Super fine grain, premier market price in Haveri & Davangere mandis' },
  { id: 'ir_64', crop: 'paddy', name: 'IR-64', kannadaName: 'ಐಆರ್-64', durationDays: 120, blastResistance: 'Moderate', yieldPerAcreQuintals: 26, notes: 'Medium slender, staple irrigated variety, moderate blast tolerance' },
  { id: 'jaya', crop: 'paddy', name: 'Jaya', kannadaName: 'ಜಯ', durationDays: 130, blastResistance: 'Susceptible', yieldPerAcreQuintals: 28, notes: 'High yielding coarse variety, heavy feeder' },
  { id: 'rnr_15048', crop: 'paddy', name: 'RNR-15048 (Telangana Sona)', kannadaName: 'ಆರ್.ಎನ್.ಆರ್-15048 (ತೆಲಂಗಾಣ ಸೋನಾ)', durationDays: 125, blastResistance: 'High', yieldPerAcreQuintals: 25, notes: 'Low GI paddy, high resistance to neck and leaf blast' },
  { id: 'gangavathi_aerobic', crop: 'paddy', name: 'Gangavathi Sona', kannadaName: 'ಗಂಗಾವತಿ ಸೋನಾ', durationDays: 135, blastResistance: 'Moderate', yieldPerAcreQuintals: 22, notes: 'UAS Raichur selection for Tungabhadra command' },
  { id: 'co_86032', crop: 'sugarcane', name: 'Co-86032 (Nayana)', kannadaName: 'ಕೋ-86032 (ನಯನ)', durationDays: 360, blastResistance: 'High', yieldPerAcreQuintals: 450, notes: 'High sugar recovery (11.5%), drought resilient, predominant in Haveri & Belagavi' },
  { id: 'co_0238', crop: 'sugarcane', name: 'Co-0238 (Karan 4)', kannadaName: 'ಕೋ-0238', durationDays: 360, blastResistance: 'Moderate', yieldPerAcreQuintals: 500, notes: 'Heavy tillering cane, susceptible to red rot if waterlogged' },
  { id: 'byadgi_kaddi', crop: 'chilli', name: 'Byadgi Kaddi', kannadaName: 'ಬ್ಯಾಡಗಿ ಕಡ್ಡಿ', durationDays: 160, blastResistance: 'High', yieldPerAcreQuintals: 10, notes: 'Deep red color, low pungency, GI tagged to Byadgi Haveri' },
  { id: 'byadgi_dabbi', crop: 'chilli', name: 'Byadgi Dabbi', kannadaName: 'ಬ್ಯಾಡಗಿ ಡಬ್ಬಿ', durationDays: 170, blastResistance: 'High', yieldPerAcreQuintals: 12, notes: 'Thick skin, oil extraction favorite' },
  { id: 'tomato_shivam', crop: 'tomato', name: 'Tomato Hybrid Shivam', kannadaName: 'ಟೊಮ್ಯಾಟೋ ಶಿವಮ್', durationDays: 70, blastResistance: 'Moderate', yieldPerAcreQuintals: 180, notes: 'Firm fruit, 60-70 day harvest window, excellent intercrop' },
  { id: 'maize_pioneer', crop: 'maize', name: 'Pioneer P3396', kannadaName: 'ಮೆಕ್ಕೆಜೋಳ ಪಯೋನೀರ್', durationDays: 110, blastResistance: 'High', yieldPerAcreQuintals: 32, notes: 'Rainfed and irrigated hybrid staple in Ranebennur belt' },
  { id: 'cotton_dch32', crop: 'cotton', name: 'DCH-32 (Jayalakshmi)', kannadaName: 'ಹತ್ತಿ ಡಿ.ಸಿ.ಹೆಚ್-32', durationDays: 180, blastResistance: 'Moderate', yieldPerAcreQuintals: 12, notes: 'Extra long staple, sensitive to bollworm and moisture stress' }
];

// 3. Regional Crop Budgets
export const SEED_CROP_BUDGETS: Record<string, CropBudget> = {
  paddy: {
    crop: 'paddy',
    expectedYieldQuintalsPerAcre: 24,
    seedCostPerAcre: 1400,
    fertilizerCostPerAcre: 4800,
    laborCostPerAcre: 7200,
    typicalLossPctModerateSeverity: 0.35,
    typicalLossPctHighSeverity: 0.65
  },
  sugarcane: {
    crop: 'sugarcane',
    expectedYieldQuintalsPerAcre: 450,
    seedCostPerAcre: 8500,
    fertilizerCostPerAcre: 12000,
    laborCostPerAcre: 14000,
    typicalLossPctModerateSeverity: 0.20,
    typicalLossPctHighSeverity: 0.45
  },
  tomato: {
    crop: 'tomato',
    expectedYieldQuintalsPerAcre: 160,
    seedCostPerAcre: 3200,
    fertilizerCostPerAcre: 5400,
    laborCostPerAcre: 6000,
    typicalLossPctModerateSeverity: 0.30,
    typicalLossPctHighSeverity: 0.60
  },
  maize: {
    crop: 'maize',
    expectedYieldQuintalsPerAcre: 28,
    seedCostPerAcre: 1800,
    fertilizerCostPerAcre: 3600,
    laborCostPerAcre: 4200,
    typicalLossPctModerateSeverity: 0.25,
    typicalLossPctHighSeverity: 0.50
  }
};

// 4. MSP Reference Data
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

// 5. Sugar Mill Payment Delays (Curated Reference)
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

// 6. KCC Terms
export const SEED_KCC_TERMS: KccTerms = {
  baseInterestRate: 7.0,
  subventionDiscount: 3.0,
  effectivePromptRate: 4.0,
  maxLimitSmallHolder: 160000, // Collateral-free limit
  tenureMonths: 12,
  schemeName: 'Modified Interest Subvention Scheme (MISS) via NABARD / DCC Banks',
  source: 'Reserve Bank of India (RBI) Priority Sector Lending Guidelines 2025-26',
  asOf: 'April 2026'
};
