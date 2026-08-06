/** OpenStreetMap-oriented place types + Karnataka city centroids for nearby search. */

export type OpenPlaceKind =
  | 'clinic'
  | 'hospital'
  | 'doctor'
  | 'lab'
  | 'pharmacy';

export const OPEN_PLACE_KINDS: {
  id: OpenPlaceKind;
  label: string;
  osmAmenities: string[];
  osmHealthcare?: string[];
}[] = [
  {
    id: 'clinic',
    label: 'Clinics',
    osmAmenities: ['clinic', 'health_centre'],
    osmHealthcare: ['clinic', 'centre'],
  },
  {
    id: 'hospital',
    label: 'Hospitals',
    osmAmenities: ['hospital'],
    osmHealthcare: ['hospital'],
  },
  {
    id: 'doctor',
    label: 'Doctors',
    osmAmenities: ['doctors'],
    osmHealthcare: ['doctor'],
  },
  {
    id: 'lab',
    label: 'Labs',
    osmAmenities: ['laboratory'],
    osmHealthcare: ['laboratory'],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacies',
    osmAmenities: ['pharmacy'],
    osmHealthcare: ['pharmacy'],
  },
];

/** Approximate city-centre coordinates (WGS84) for radius search. */
export const KARNATAKA_CITY_CENTROIDS: Record<
  string,
  { lat: number; lng: number }
> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mysuru: { lat: 12.2958, lng: 76.6394 },
  Mangaluru: { lat: 12.9141, lng: 74.856 },
  Udupi: { lat: 13.3409, lng: 74.7421 },
  Hubballi: { lat: 15.3647, lng: 75.124 },
  Dharwad: { lat: 15.4589, lng: 75.0078 },
  Belagavi: { lat: 15.8497, lng: 74.4977 },
  Kalaburagi: { lat: 17.3297, lng: 76.8343 },
  Ballari: { lat: 15.1394, lng: 76.9214 },
  Vijayapura: { lat: 16.8302, lng: 75.710 },
  Raichur: { lat: 16.2076, lng: 77.3463 },
  Bidar: { lat: 17.9104, lng: 77.5199 },
  Shivamogga: { lat: 13.9299, lng: 75.5681 },
  Davangere: { lat: 14.4644, lng: 75.9218 },
  Tumakuru: { lat: 13.3409, lng: 77.101 },
  Hassan: { lat: 13.0033, lng: 76.1004 },
  Mandya: { lat: 12.5218, lng: 76.8951 },
  Chikkamagaluru: { lat: 13.315, lng: 75.775 },
  Kodagu: { lat: 12.4244, lng: 75.7382 },
  Kolar: { lat: 13.1362, lng: 78.1291 },
  Chitradurga: { lat: 14.2251, lng: 76.398 },
  Bagalkot: { lat: 16.1867, lng: 75.701 },
  Gadag: { lat: 15.4296, lng: 75.6297 },
  Haveri: { lat: 14.7937, lng: 75.397 },
  Yadgir: { lat: 16.77, lng: 77.137 },
  Koppal: { lat: 15.35, lng: 76.15 },
  Chamarajanagar: { lat: 11.9261, lng: 76.9437 },
  Ramanagara: { lat: 12.72, lng: 77.28 },
  Chikkaballapur: { lat: 13.4355, lng: 77.7315 },
  'Bengaluru Rural': { lat: 13.2846, lng: 77.6821 },
};

export function cityCentroid(city: string) {
  return KARNATAKA_CITY_CENTROIDS[city] ?? null;
}

export const OSM_ATTRIBUTION =
  'Map data © OpenStreetMap contributors (ODbL)';

export const OSM_LICENSE_URL = 'https://www.openstreetmap.org/copyright';
