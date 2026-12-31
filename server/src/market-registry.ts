/**
 * Verified Karnataka APMC Market & Area Coordinate Registry.
 *
 * Coordinate Sources:
 * - APMC Yard / Town centroid WGS84 coordinates sourced from OpenStreetMap / GeoNames /
 *   public reference lookups (documented in docs/MARKET_DISCOVERY_AND_TRENDS.md).
 * - Distances computed via Haversine great-circle formula represent straight-line
 *   estimates (actual road travel distance may differ).
 */

export interface MarketLocationEntry {
  marketId: string;
  marketName: string;
  marketNameKn: string;
  district: string;
  districtKn: string;
  taluk: string;
  state: 'Karnataka';
  lat: number;
  lng: number;
  aliases: string[];
  coordinatePrecision: 'APMC_YARD' | 'TOWN_CENTROID';
  coordinateSource: string;
}

export interface AreaLocationEntry {
  id: string;
  district: string;
  districtKn: string;
  taluk: string;
  talukKn: string;
  village?: string;
  villageKn?: string;
  lat: number;
  lng: number;
  coordinateSource: string;
}

const OSM_GEONAMES_SOURCE = 'OpenStreetMap / GeoNames WGS84 reference coordinates';

export const MARKET_LOCATION_REGISTRY: MarketLocationEntry[] = [
  // Haveri District
  {
    marketId: 'haveri',
    marketName: 'Haveri APMC',
    marketNameKn: 'ಹಾವೇರಿ APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Haveri',
    state: 'Karnataka',
    lat: 14.8,
    lng: 75.4,
    aliases: ['haveri', 'haveri apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'byadgi',
    marketName: 'Byadgi APMC',
    marketNameKn: 'ಬ್ಯಾಡಗಿ APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Byadgi',
    state: 'Karnataka',
    lat: 14.6744,
    lng: 75.483,
    aliases: ['byadgi', 'byadagi', 'byadgi apmc', 'byadagi apmc'],
    coordinatePrecision: 'APMC_YARD',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'ranebennur',
    marketName: 'Ranebennur APMC',
    marketNameKn: 'ರಾಣೇಬೆನ್ನೂರು APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Ranebennur',
    state: 'Karnataka',
    lat: 14.6113,
    lng: 75.6383,
    aliases: ['ranebennur', 'ranebennur apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'hirekerur',
    marketName: 'Hirekerur APMC',
    marketNameKn: 'ಹಿರೇಕೆರೂರು APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Hirekerur',
    state: 'Karnataka',
    lat: 14.4555,
    lng: 75.3951,
    aliases: ['hirekerur', 'hirekerur apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'hangal',
    marketName: 'Hangal APMC',
    marketNameKn: 'ಹಾನಗಲ್ APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Hangal',
    state: 'Karnataka',
    lat: 14.7718,
    lng: 75.1253,
    aliases: ['hangal', 'hanagal', 'hangal apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'savanur',
    marketName: 'Savanur APMC',
    marketNameKn: 'ಸವಣೂರು APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Savanur',
    state: 'Karnataka',
    lat: 14.9725,
    lng: 75.3356,
    aliases: ['savanur', 'savanur apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'shiggaon',
    marketName: 'Shiggaon APMC',
    marketNameKn: 'ಶಿಗ್ಗಾವಿ APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Shiggaon',
    state: 'Karnataka',
    lat: 14.9914,
    lng: 75.2217,
    aliases: ['shiggaon', 'shiggaon apmc', 'shiggavi'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'rattihalli',
    marketName: 'Rattihalli APMC',
    marketNameKn: 'ರಟ್ಟೀಹಳ್ಳಿ APMC',
    district: 'Haveri',
    districtKn: 'ಹಾವೇರಿ',
    taluk: 'Rattihalli',
    state: 'Karnataka',
    lat: 14.4231,
    lng: 75.5117,
    aliases: ['rattihalli', 'rattihalli apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },

  // Davanagere District
  {
    marketId: 'davanagere',
    marketName: 'Davanagere APMC',
    marketNameKn: 'ದಾವಣಗೆರೆ APMC',
    district: 'Davanagere',
    districtKn: 'ದಾವಣಗೆರೆ',
    taluk: 'Davanagere',
    state: 'Karnataka',
    lat: 14.4619,
    lng: 75.9314,
    aliases: ['davanagere', 'davangere', 'davanagere apmc', 'davangere apmc'],
    coordinatePrecision: 'APMC_YARD',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'harihar',
    marketName: 'Harihar APMC',
    marketNameKn: 'ಹರಿಹರ APMC',
    district: 'Davanagere',
    districtKn: 'ದಾವಣಗೆರೆ',
    taluk: 'Harihar',
    state: 'Karnataka',
    lat: 14.5134,
    lng: 75.8039,
    aliases: ['harihar', 'harihara', 'harihar apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },

  // Dharwad District
  {
    marketId: 'hubballi',
    marketName: 'Hubballi (Amaragol) APMC',
    marketNameKn: 'ಹುಬ್ಬಳ್ಳಿ (ಅಮರಗೋಳ) APMC',
    district: 'Dharwad',
    districtKn: 'ಧಾರವಾಡ',
    taluk: 'Hubballi',
    state: 'Karnataka',
    lat: 15.3977,
    lng: 75.0964,
    aliases: ['hubballi', 'hubli', 'hubli (amaragol)', 'hubballi (amaragol)', 'hubballi (amaragol) apmc'],
    coordinatePrecision: 'APMC_YARD',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'dharwad',
    marketName: 'Dharwad APMC',
    marketNameKn: 'ಧಾರವಾಡ APMC',
    district: 'Dharwad',
    districtKn: 'ಧಾರವಾಡ',
    taluk: 'Dharwad',
    state: 'Karnataka',
    lat: 15.4725,
    lng: 75.0153,
    aliases: ['dharwad', 'dharwar', 'dharwad apmc'],
    coordinatePrecision: 'APMC_YARD',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'annigeri',
    marketName: 'Annigeri APMC',
    marketNameKn: 'ಅಣ್ಣಿಗೇರಿ APMC',
    district: 'Dharwad',
    districtKn: 'ಧಾರವಾಡ',
    taluk: 'Annigeri',
    state: 'Karnataka',
    lat: 15.4251,
    lng: 75.4335,
    aliases: ['annigeri', 'annigeri apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'kundagol',
    marketName: 'Kundagol APMC',
    marketNameKn: 'ಕುಂದಗೋಳ APMC',
    district: 'Dharwad',
    districtKn: 'ಧಾರವಾಡ',
    taluk: 'Kundagol',
    state: 'Karnataka',
    lat: 15.2561,
    lng: 75.2474,
    aliases: ['kundagol', 'kundagol apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'kalaghatgi',
    marketName: 'Kalaghatgi APMC',
    marketNameKn: 'ಕಲಘಟಗಿ APMC',
    district: 'Dharwad',
    districtKn: 'ಧಾರವಾಡ',
    taluk: 'Kalaghatgi',
    state: 'Karnataka',
    lat: 15.1832,
    lng: 74.971,
    aliases: ['kalaghatgi', 'kalagategi', 'kalghatgi', 'kalaghatgi apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },

  // Shivamogga District
  {
    marketId: 'shivamogga',
    marketName: 'Shivamogga APMC',
    marketNameKn: 'ಶಿವಮೊಗ್ಗ APMC',
    district: 'Shivamogga',
    districtKn: 'ಶಿವಮೊಗ್ಗ',
    taluk: 'Shivamogga',
    state: 'Karnataka',
    lat: 13.9421,
    lng: 75.5512,
    aliases: ['shivamogga', 'shimoga', 'shivamogga apmc', 'shimoga apmc'],
    coordinatePrecision: 'APMC_YARD',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'shikaripura',
    marketName: 'Shikaripura APMC',
    marketNameKn: 'ಶಿಕಾರಿಪುರ APMC',
    district: 'Shivamogga',
    districtKn: 'ಶಿವಮೊಗ್ಗ',
    taluk: 'Shikaripura',
    state: 'Karnataka',
    lat: 14.27,
    lng: 75.35,
    aliases: ['shikaripura', 'shikaripur', 'shikaripura apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'bhadravathi',
    marketName: 'Bhadravathi APMC',
    marketNameKn: 'ಭದ್ರಾವತಿ APMC',
    district: 'Shivamogga',
    districtKn: 'ಶಿವಮೊಗ್ಗ',
    taluk: 'Bhadravathi',
    state: 'Karnataka',
    lat: 13.84,
    lng: 75.702,
    aliases: ['bhadravathi', 'bhadravati', 'bhadravathi apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },

  // Belagavi District
  {
    marketId: 'belagavi',
    marketName: 'Belagavi APMC',
    marketNameKn: 'ಬೆಳಗಾವಿ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Belagavi',
    state: 'Karnataka',
    lat: 15.8521,
    lng: 74.5045,
    aliases: ['belagavi', 'belgaum', 'belagavi apmc', 'belgaum apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'gokak',
    marketName: 'Gokak APMC',
    marketNameKn: 'ಗೋಕಾಕ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Gokak',
    state: 'Karnataka',
    lat: 16.1592,
    lng: 74.8156,
    aliases: ['gokak', 'gokak apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'bailhongal',
    marketName: 'Bailhongal APMC',
    marketNameKn: 'ಬೈಲಹೊಂಗಲ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Bailhongal',
    state: 'Karnataka',
    lat: 15.8133,
    lng: 74.8566,
    aliases: ['bailhongal', 'bailahongal', 'bailhongal apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'athani',
    marketName: 'Athani APMC',
    marketNameKn: 'ಅಥಣಿ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Athani',
    state: 'Karnataka',
    lat: 16.73,
    lng: 75.07,
    aliases: ['athani', 'athani apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'ramdurg',
    marketName: 'Ramdurg APMC',
    marketNameKn: 'ರಾಮದುರ್ಗ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Ramdurg',
    state: 'Karnataka',
    lat: 15.95,
    lng: 75.2975,
    aliases: ['ramdurg', 'ramdurga', 'ramdurg apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'kudchi',
    marketName: 'Kudchi APMC',
    marketNameKn: 'ಕುಡಚಿ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Raibag',
    state: 'Karnataka',
    lat: 16.6278,
    lng: 74.8541,
    aliases: ['kudchi', 'kudachi', 'kudchi apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  },
  {
    marketId: 'nippani',
    marketName: 'Nippani APMC',
    marketNameKn: 'ನಿಪ್ಪಾಣಿ APMC',
    district: 'Belagavi',
    districtKn: 'ಬೆಳಗಾವಿ',
    taluk: 'Nippani',
    state: 'Karnataka',
    lat: 16.398,
    lng: 74.3795,
    aliases: ['nippani', 'nipani', 'nippani apmc'],
    coordinatePrecision: 'TOWN_CENTROID',
    coordinateSource: OSM_GEONAMES_SOURCE
  }
];

export const AREA_LOCATION_REGISTRY: AreaLocationEntry[] = [
  // Villages / Taluks / Districts for manual location fallback when GPS is denied or unavailable
  { id: 'haveri_devihosur', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Haveri', talukKn: 'ಹಾವೇರಿ', village: 'Devihosur', villageKn: 'ದೇವಿಹೊಸೂರು', lat: 14.7951, lng: 75.331, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_haveri', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Haveri', talukKn: 'ಹಾವೇರಿ', lat: 14.8, lng: 75.4, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_byadgi', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Byadgi', talukKn: 'ಬ್ಯಾಡಗಿ', lat: 14.6814, lng: 75.4869, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_ranebennur', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Ranebennur', talukKn: 'ರಾಣೇಬೆನ್ನೂರು', lat: 14.6113, lng: 75.6383, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_hirekerur', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Hirekerur', talukKn: 'ಹಿರೇಕೆರೂರು', lat: 14.4555, lng: 75.3951, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_hangal', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Hangal', talukKn: 'ಹಾನಗಲ್', lat: 14.7718, lng: 75.1253, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_savanur', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Savanur', talukKn: 'ಸವಣೂರು', lat: 14.9725, lng: 75.3356, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_shiggaon', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Shiggaon', talukKn: 'ಶಿಗ್ಗಾವಿ', lat: 14.9914, lng: 75.2217, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'haveri_rattihalli', district: 'Haveri', districtKn: 'ಹಾವೇರಿ', taluk: 'Rattihalli', talukKn: 'ರಟ್ಟೀಹಳ್ಳಿ', lat: 14.4231, lng: 75.5117, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'dharwad_hubballi', district: 'Dharwad', districtKn: 'ಧಾರವಾಡ', taluk: 'Hubballi', talukKn: 'ಹುಬ್ಬಳ್ಳಿ', lat: 15.3478, lng: 75.1338, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'dharwad_dharwad', district: 'Dharwad', districtKn: 'ಧಾರವಾಡ', taluk: 'Dharwad', talukKn: 'ಧಾರವಾಡ', lat: 15.4589, lng: 75.0078, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'dharwad_annigeri', district: 'Dharwad', districtKn: 'ಧಾರವಾಡ', taluk: 'Annigeri', talukKn: 'ಅಣ್ಣಿಗೇರಿ', lat: 15.4251, lng: 75.4335, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'dharwad_kundagol', district: 'Dharwad', districtKn: 'ಧಾರವಾಡ', taluk: 'Kundagol', talukKn: 'ಕುಂದಗೋಳ', lat: 15.2561, lng: 75.2474, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'dharwad_kalaghatgi', district: 'Dharwad', districtKn: 'ಧಾರವಾಡ', taluk: 'Kalaghatgi', talukKn: 'ಕಲಘಟಗಿ', lat: 15.1832, lng: 74.971, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'davanagere_davanagere', district: 'Davanagere', districtKn: 'ದಾವಣಗೆರೆ', taluk: 'Davanagere', talukKn: 'ದಾವಣಗೆರೆ', lat: 14.4666, lng: 75.9242, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'davanagere_harihar', district: 'Davanagere', districtKn: 'ದಾವಣಗೆರೆ', taluk: 'Harihar', talukKn: 'ಹರಿಹರ', lat: 14.5134, lng: 75.8039, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'shivamogga_shivamogga', district: 'Shivamogga', districtKn: 'ಶಿವಮೊಗ್ಗ', taluk: 'Shivamogga', talukKn: 'ಶಿವಮೊಗ್ಗ', lat: 13.9299, lng: 75.5681, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'shivamogga_shikaripura', district: 'Shivamogga', districtKn: 'ಶಿವಮೊಗ್ಗ', taluk: 'Shikaripura', talukKn: 'ಶಿಕಾರಿಪುರ', lat: 14.27, lng: 75.35, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'shivamogga_bhadravathi', district: 'Shivamogga', districtKn: 'ಶಿವಮೊಗ್ಗ', taluk: 'Bhadravathi', talukKn: 'ಭದ್ರಾವತಿ', lat: 13.84, lng: 75.702, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_belagavi', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Belagavi', talukKn: 'ಬೆಳಗಾವಿ', lat: 15.8521, lng: 74.5045, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_gokak', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Gokak', talukKn: 'ಗೋಕಾಕ', lat: 16.1592, lng: 74.8156, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_bailhongal', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Bailhongal', talukKn: 'ಬೈಲಹೊಂಗಲ', lat: 15.8133, lng: 74.8566, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_athani', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Athani', talukKn: 'ಅಥಣಿ', lat: 16.73, lng: 75.07, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_ramdurg', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Ramdurg', talukKn: 'ರಾಮದುರ್ಗ', lat: 15.95, lng: 75.2975, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_kudchi', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Raibag', talukKn: 'ರಾಯಬಾಗ', village: 'Kudchi', villageKn: 'ಕುಡಚಿ', lat: 16.6278, lng: 74.8541, coordinateSource: OSM_GEONAMES_SOURCE },
  { id: 'belagavi_nippani', district: 'Belagavi', districtKn: 'ಬೆಳಗಾವಿ', taluk: 'Nippani', talukKn: 'ನಿಪ್ಪಾಣಿ', lat: 16.398, lng: 74.3795, coordinateSource: OSM_GEONAMES_SOURCE }
];

export const COMMODITY_LABELS_KN: Record<string, string> = {
  paddy: 'ಭತ್ತ',
  maize: 'ಮೆಕ್ಕೆಜೋಳ',
  cotton: 'ಹತ್ತಿ',
  ragi: 'ರಾಗಿ',
  jowar: 'ಜೋಳ',
  tur: 'ತೊಗರಿ',
  chilli: 'ಮೆಣಸಿನಕಾಯಿ',
  arecanut: 'ಅಡಿಕೆ',
  coconut: 'ತೆಂಗಿನಕಾಯಿ',
  tomato: 'ಟೊಮೇಟೊ',
  onion: 'ಈರುಳ್ಳಿ',
  potato: 'ಆಲೂಗಡ್ಡೆ',
  groundnut: 'ಶೇಂಗಾ',
  soybean: 'ಸೋಯಾಬೀನ್',
  sugarcane: 'ಕಬ್ಬು'
};

export function normalizeMarketToken(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\bapmc\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCommodityKey(commodityId?: string, commodityName?: string): {
  id: string;
  labelEn: string;
  labelKn: string;
} {
  const raw = String(commodityId || commodityName || '').trim().toLowerCase();
  const base =
    raw.includes('paddy') || raw.includes('rice')
      ? 'paddy'
      : raw.includes('maize')
        ? 'maize'
        : raw.includes('cotton')
          ? 'cotton'
          : raw.includes('chilli')
            ? 'chilli'
            : raw.includes('ragi')
              ? 'ragi'
              : raw.includes('jowar')
                ? 'jowar'
                : raw.includes('tur') || raw.includes('arhar')
                  ? 'tur'
                  : raw.includes('arecanut')
                    ? 'arecanut'
                    : raw.includes('coconut') || raw.includes('copra')
                      ? 'coconut'
                      : raw.includes('tomato')
                        ? 'tomato'
                        : raw.includes('onion')
                          ? 'onion'
                          : raw.includes('potato')
                            ? 'potato'
                            : raw.includes('groundnut')
                              ? 'groundnut'
                              : raw.includes('soya') || raw.includes('soybean')
                                ? 'soybean'
                                : raw.includes('sugarcane')
                                  ? 'sugarcane'
                                  : raw.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'unknown';

  const canonicalEn: Record<string, string> = {
    paddy: 'Paddy',
    maize: 'Maize',
    cotton: 'Cotton',
    chilli: 'Chilli (Byadgi)',
    ragi: 'Ragi (Finger Millet)',
    jowar: 'Jowar (Sorghum)',
    tur: 'Tur (Red Gram)',
    arecanut: 'Arecanut',
    coconut: 'Coconut',
    tomato: 'Tomato',
    onion: 'Onion',
    potato: 'Potato',
    groundnut: 'Groundnut',
    soybean: 'Soybean',
    sugarcane: 'Sugarcane'
  };

  return {
    id: base,
    labelEn: canonicalEn[base] || commodityName || base,
    labelKn: COMMODITY_LABELS_KN[base] || commodityName || base
  };
}

/**
 * Matches a market identifier or upstream name to verified APMC coordinates.
 * Returns null if missing or ambiguous (never fabricates coordinates).
 */
export function resolveMarketLocation(rawMarketIdOrName: string, districtHint?: string): MarketLocationEntry | null {
  const norm = normalizeMarketToken(rawMarketIdOrName);
  if (!norm) return null;

  // 1. Exact ID or alias match
  const exact = MARKET_LOCATION_REGISTRY.find(
    m => m.marketId === norm || m.aliases.some(a => normalizeMarketToken(a) === norm)
  );
  if (exact) return exact;

  // 2. Partial alias match (require unambiguous match or matching district hint)
  const candidates = MARKET_LOCATION_REGISTRY.filter(m =>
    m.aliases.some(a => {
      const na = normalizeMarketToken(a);
      return na.length >= 4 && (norm.includes(na) || na.includes(norm));
    })
  );

  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1 && districtHint) {
    const normDist = districtHint.trim().toLowerCase();
    const byDist = candidates.filter(c => c.district.toLowerCase() === normDist);
    if (byDist.length === 1) return byDist[0];
  }
  return null;
}

/**
 * Resolves a manually chosen district / taluk / village to verified coordinates.
 */
export function resolveAreaCoordinates(params: {
  district?: string;
  taluk?: string;
  village?: string;
}): AreaLocationEntry | null {
  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const d = norm(params.district);
  const t = norm(params.taluk);
  const v = norm(params.village);

  if (v) {
    const byVillage = AREA_LOCATION_REGISTRY.find(
      a =>
        norm(a.village) === v &&
        (!d || norm(a.district) === d) &&
        (!t || norm(a.taluk) === t)
    );
    if (byVillage) return byVillage;
  }

  if (t) {
    const byTaluk = AREA_LOCATION_REGISTRY.find(
      a => !a.village && norm(a.taluk) === t && (!d || norm(a.district) === d)
    );
    if (byTaluk) return byTaluk;
    // Allow matching taluk even when alias spelling differs (e.g. Byadagi/Byadgi, Davangere/Davanagere)
    const marketMatch = resolveMarketLocation(t, d || undefined);
    if (marketMatch) {
      return {
        id: `${marketMatch.district.toLowerCase()}_${marketMatch.taluk.toLowerCase()}`,
        district: marketMatch.district,
        districtKn: marketMatch.districtKn,
        taluk: marketMatch.taluk,
        talukKn: marketMatch.marketNameKn.replace(' APMC', ''),
        lat: marketMatch.lat,
        lng: marketMatch.lng,
        coordinateSource: marketMatch.coordinateSource
      };
    }
  }

  if (d) {
    const canonicalDistrict =
      d === 'belgaum' ? 'belagavi' : d === 'shimoga' ? 'shivamogga' : d === 'davangere' ? 'davanagere' : d;
    const byDistrict =
      AREA_LOCATION_REGISTRY.find(
        a => !a.village && norm(a.district) === canonicalDistrict && norm(a.taluk) === canonicalDistrict
      ) || AREA_LOCATION_REGISTRY.find(a => norm(a.district) === canonicalDistrict);
    if (byDistrict) return byDistrict;
  }

  return null;
}

/**
 * Great-circle Haversine distance in kilometers (rounded to 1 decimal place).
 */
export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
