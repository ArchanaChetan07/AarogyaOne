import { Injectable, Logger } from '@nestjs/common';
import {
  OPEN_PLACE_KINDS,
  OSM_ATTRIBUTION,
  OSM_LICENSE_URL,
  cityCentroid,
  type OpenPlaceKind,
} from '@aarogyaone/domain';
import { PartnerType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type NearbyPlace = {
  id: string;
  name: string;
  kind: OpenPlaceKind;
  source: 'aarogyaone' | 'openstreetmap' | 'directory';
  city: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
  phone?: string | null;
  specialties?: string[];
  exclusivity?: string | null;
  osmUrl?: string | null;
};

type CacheEntry = { at: number; payload: unknown };

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/** Public / well-known facility names used only when Overpass is unreachable. */
const DIRECTORY_FALLBACK: Record<
  string,
  { name: string; kind: OpenPlaceKind; address?: string }[]
> = {
  Bengaluru: [
    { name: 'Victoria Hospital', kind: 'hospital', address: 'Fort, Bengaluru' },
    { name: 'Bowring & Lady Curzon Hospital', kind: 'hospital', address: 'Shivajinagar' },
    { name: 'Indira Gandhi Institute of Child Health', kind: 'hospital', address: 'Jayanagar' },
    { name: 'Jayadeva Institute of Cardiovascular Sciences', kind: 'hospital', address: 'Bannerghatta Road' },
    { name: 'KIMS Hospital', kind: 'hospital', address: 'VV Puram' },
    { name: 'Aster CMI Hospital', kind: 'hospital', address: 'Hebbal' },
    { name: 'Manipal Hospital Old Airport Road', kind: 'hospital', address: 'Old Airport Road' },
    { name: 'HCG Cancer Centre', kind: 'hospital', address: 'Double Road' },
    { name: 'Cloudnine Hospital Jayanagar', kind: 'clinic', address: 'Jayanagar' },
    { name: 'Apollo Clinic Indiranagar', kind: 'clinic', address: 'Indiranagar' },
    { name: 'Sakra World Hospital', kind: 'hospital', address: 'Marathahalli' },
    { name: 'Narayana Health City', kind: 'hospital', address: 'Bommasandra' },
    { name: 'Medall Diagnostics', kind: 'lab', address: 'Koramangala' },
    { name: 'Neuberg Anand Reference Laboratory', kind: 'lab', address: 'Bengaluru' },
    { name: 'Thyrocare Collection Centre Whitefield', kind: 'lab', address: 'Whitefield' },
    { name: 'MedPlus Pharmacy MG Road', kind: 'pharmacy', address: 'MG Road' },
    { name: 'Apollo Pharmacy Koramangala', kind: 'pharmacy', address: 'Koramangala' },
    { name: 'Family Physician Clinic Malleshwaram', kind: 'doctor', address: 'Malleshwaram' },
  ],
  Mysuru: [
    { name: 'K.R. Hospital (MMC&RI)', kind: 'hospital', address: 'Irwin Road' },
    { name: 'JSS Hospital', kind: 'hospital', address: 'MG Road' },
    { name: 'Apollo BGS Hospitals', kind: 'hospital', address: 'Kuvempunagar' },
    { name: 'Columbia Asia Hospital Mysuru', kind: 'hospital', address: 'Mysuru' },
    { name: 'Holdsworth Memorial Hospital', kind: 'hospital', address: 'Mandi Mohalla' },
    { name: 'Gopala Gowda Shanthaveri Memorial Hospital', kind: 'clinic', address: 'T Narasipur Road' },
    { name: 'Aarthi Scans & Labs Mysuru', kind: 'lab', address: 'Mysuru' },
    { name: 'MedPlus Pharmacy Devaraja Mohalla', kind: 'pharmacy', address: 'Mysuru' },
  ],
  Mangaluru: [
    { name: 'KMC Hospital Attavar', kind: 'hospital', address: 'Attavar' },
    { name: 'Father Muller Medical College Hospital', kind: 'hospital', address: 'Kankanady' },
    { name: 'AJ Hospital & Research Centre', kind: 'hospital', address: 'Kuntikana' },
    { name: 'Yenepoya Medical College Hospital', kind: 'hospital', address: 'Deralakatte' },
    { name: 'Unity Hospital', kind: 'hospital', address: 'Falnir' },
    { name: 'Kanachur Hospital', kind: 'clinic', address: 'Mangaluru' },
    { name: 'Metro Labs Mangaluru', kind: 'lab', address: 'Hampankatta' },
  ],
  Hubballi: [
    { name: 'KIMS Hubballi', kind: 'hospital', address: 'Vidyanagar' },
    { name: 'Suchirayu Hospital', kind: 'hospital', address: 'Gokul Road' },
    { name: 'Vivekanand General Hospital', kind: 'hospital', address: 'Deshpande Nagar' },
    { name: 'SDM Medical College Hospital Dharwad', kind: 'hospital', address: 'Sattur' },
  ],
  Belagavi: [
    { name: 'KLE Hospital Belagavi', kind: 'hospital', address: 'Nehru Nagar' },
    { name: 'District Hospital Belagavi', kind: 'hospital', address: 'Belagavi' },
    { name: 'Lakeview Hospital', kind: 'clinic', address: 'Belagavi' },
  ],
  Kalaburagi: [
    { name: 'Gulbarga Institute of Medical Sciences Hospital', kind: 'hospital', address: 'Kalaburagi' },
    { name: 'Basaveshwar Teaching & General Hospital', kind: 'hospital', address: 'Kalaburagi' },
  ],
  Shivamogga: [
    { name: 'McGann Hospital', kind: 'hospital', address: 'Shivamogga' },
    { name: 'Subbaiah Medical College Hospital', kind: 'hospital', address: 'Shivamogga' },
  ],
  Udupi: [
    { name: 'Kasturba Hospital Manipal', kind: 'hospital', address: 'Manipal' },
    { name: 'District Hospital Udupi', kind: 'hospital', address: 'Udupi' },
  ],
};

@Injectable()
export class NearbyService {
  private readonly log = new Logger(NearbyService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs = 30 * 60 * 1000;

  constructor(private readonly prisma: PrismaService) {}

  kinds() {
    return {
      kinds: OPEN_PLACE_KINDS.map((k) => ({ id: k.id, label: k.label })),
      attribution: OSM_ATTRIBUTION,
      licenseUrl: OSM_LICENSE_URL,
      sourceNote:
        'Nearby open directory uses OpenStreetMap (ODbL). AarogyaOne contracted partners are listed first when available.',
    };
  }

  async nearby(input: {
    city?: string;
    lat?: number;
    lng?: number;
    kind?: OpenPlaceKind | 'all';
    radiusKm?: number;
    limit?: number;
  }) {
    const city = input.city?.trim() || 'Bengaluru';
    const centroid = cityCentroid(city);
    const lat = input.lat ?? centroid?.lat;
    const lng = input.lng ?? centroid?.lng;
    if (lat == null || lng == null) {
      return {
        city,
        center: null,
        places: [],
        attribution: OSM_ATTRIBUTION,
        licenseUrl: OSM_LICENSE_URL,
        warning: 'Unknown city — no centroid available',
      };
    }

    const radiusKm = Math.min(Math.max(input.radiusKm ?? 8, 1), 25);
    const limit = Math.min(Math.max(input.limit ?? 40, 5), 80);
    const kind = input.kind && input.kind !== 'all' ? input.kind : undefined;
    const cacheKey = `${city}|${lat.toFixed(3)}|${lng.toFixed(3)}|${radiusKm}|${kind ?? 'all'}`;

    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.at < this.ttlMs) {
      return cached.payload;
    }

    const [partners, osm] = await Promise.all([
      this.networkPartners(city, kind),
      this.fetchOsm(lat, lng, radiusKm, kind),
    ]);

    let osmPlaces = osm.places;
    let osmSource: 'openstreetmap' | 'directory' = 'openstreetmap';
    let warning: string | undefined;

    if (!osm.ok) {
      osmPlaces = this.directoryFallback(city, kind, lat, lng);
      osmSource = 'directory';
      warning =
        osm.error ??
        'OpenStreetMap Overpass unavailable — showing public directory fallback';
    }

    const merged = this.mergeAndRank(partners, osmPlaces, lat, lng, limit);
    const payload = {
      city,
      center: { lat, lng },
      radiusKm,
      kind: kind ?? 'all',
      places: merged,
      counts: {
        aarogyaone: merged.filter((p) => p.source === 'aarogyaone').length,
        openstreetmap: merged.filter((p) => p.source === 'openstreetmap').length,
        directory: merged.filter((p) => p.source === 'directory').length,
        total: merged.length,
      },
      osmLive: osmSource === 'openstreetmap',
      attribution: OSM_ATTRIBUTION,
      licenseUrl: OSM_LICENSE_URL,
      sourceNote:
        osmSource === 'openstreetmap'
          ? 'Live OpenStreetMap POIs via Overpass + AarogyaOne network partners.'
          : 'Directory fallback + AarogyaOne network partners (retry later for live OSM).',
      warning,
      time: new Date().toISOString(),
    };

    this.cache.set(cacheKey, { at: Date.now(), payload });
    return payload;
  }

  private async networkPartners(
    city: string,
    kind?: OpenPlaceKind,
  ): Promise<NearbyPlace[]> {
    const types = this.partnerTypesForKind(kind);
    const rows = await this.prisma.partner.findMany({
      where: {
        city,
        isActive: true,
        status: 'ACTIVE',
        ...(types ? { type: { in: types } } : {}),
      },
      orderBy: [{ exclusivityRank: 'asc' }, { qualityScore: 'desc' }],
      take: 40,
      select: {
        id: true,
        name: true,
        type: true,
        city: true,
        taluka: true,
        locality: true,
        address: true,
        contactPhone: true,
        specialties: true,
        exclusivity: true,
      },
    });

    return rows.map((p) => ({
      id: `ao_${p.id}`,
      name: p.name,
      kind: this.kindFromPartnerType(p.type),
      source: 'aarogyaone' as const,
      city: p.city,
      address:
        p.address ??
        [p.locality, p.taluka ? `${p.taluka} Taluk` : null, p.city]
          .filter(Boolean)
          .join(', '),
      phone: p.contactPhone,
      specialties: p.specialties,
      exclusivity: p.exclusivity,
      lat: null,
      lng: null,
      distanceKm: null,
    }));
  }

  private partnerTypesForKind(kind?: OpenPlaceKind): PartnerType[] | null {
    if (!kind) return null;
    if (kind === 'clinic' || kind === 'hospital' || kind === 'doctor') {
      return [PartnerType.CLINIC];
    }
    if (kind === 'lab') return [PartnerType.LAB];
    if (kind === 'pharmacy') return [PartnerType.PHARMACY];
    return null;
  }

  private kindFromPartnerType(type: PartnerType): OpenPlaceKind {
    if (type === PartnerType.LAB) return 'lab';
    if (type === PartnerType.PHARMACY) return 'pharmacy';
    return 'clinic';
  }

  private async fetchOsm(
    lat: number,
    lng: number,
    radiusKm: number,
    kind?: OpenPlaceKind,
  ): Promise<{ ok: boolean; places: NearbyPlace[]; error?: string }> {
    const radiusM = Math.round(radiusKm * 1000);
    const kinds = kind
      ? OPEN_PLACE_KINDS.filter((k) => k.id === kind)
      : OPEN_PLACE_KINDS;

    const filters: string[] = [];
    for (const k of kinds) {
      for (const a of k.osmAmenities) {
        filters.push(`node["amenity"="${a}"](around:${radiusM},${lat},${lng});`);
        filters.push(`way["amenity"="${a}"](around:${radiusM},${lat},${lng});`);
      }
      for (const h of k.osmHealthcare ?? []) {
        filters.push(
          `node["healthcare"="${h}"](around:${radiusM},${lat},${lng});`,
        );
        filters.push(
          `way["healthcare"="${h}"](around:${radiusM},${lat},${lng});`,
        );
      }
    }

    const query = `
[out:json][timeout:20];
(
  ${filters.join('\n  ')}
);
out center tags ${Math.min(60, 20 * kinds.length)};
`.trim();

    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 14000);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'AarogyaOne/0.1 (healthcare OS; local demo)',
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) {
          this.log.warn(`Overpass ${endpoint} HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as {
          elements?: {
            type: string;
            id: number;
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags?: Record<string, string>;
          }[];
        };
        const places = (json.elements ?? [])
          .map((el) => this.mapOsmElement(el, lat, lng))
          .filter((p): p is NearbyPlace => Boolean(p));
        return { ok: true, places };
      } catch (e) {
        this.log.warn(
          `Overpass ${endpoint} failed: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
    return { ok: false, places: [], error: 'Overpass endpoints unreachable' };
  }

  private mapOsmElement(
    el: {
      type: string;
      id: number;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    },
    originLat: number,
    originLng: number,
  ): NearbyPlace | null {
    const tags = el.tags ?? {};
    const name = tags.name || tags['name:en'] || tags.operator;
    if (!name) return null;
    const kind = this.kindFromOsmTags(tags);
    if (!kind) return null;
    const plat = el.lat ?? el.center?.lat;
    const plng = el.lon ?? el.center?.lon;
    const address = [
      tags['addr:housenumber'],
      tags['addr:street'],
      tags['addr:suburb'] || tags['addr:neighbourhood'],
      tags['addr:city'],
    ]
      .filter(Boolean)
      .join(', ');

    return {
      id: `osm_${el.type}_${el.id}`,
      name,
      kind,
      source: 'openstreetmap',
      city: tags['addr:city'] || '',
      address: address || tags['addr:full'] || null,
      lat: plat ?? null,
      lng: plng ?? null,
      distanceKm:
        plat != null && plng != null
          ? this.haversineKm(originLat, originLng, plat, plng)
          : null,
      phone: tags.phone || tags['contact:phone'] || null,
      specialties: tags.healthcare
        ? [tags.healthcare]
        : tags.amenity
          ? [tags.amenity]
          : [],
      osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    };
  }

  private kindFromOsmTags(tags: Record<string, string>): OpenPlaceKind | null {
    const amenity = tags.amenity;
    const healthcare = tags.healthcare;
    for (const def of OPEN_PLACE_KINDS) {
      if (amenity && def.osmAmenities.includes(amenity)) return def.id;
      if (healthcare && def.osmHealthcare?.includes(healthcare)) return def.id;
    }
    return null;
  }

  private directoryFallback(
    city: string,
    kind: OpenPlaceKind | undefined,
    lat: number,
    lng: number,
  ): NearbyPlace[] {
    const rows =
      DIRECTORY_FALLBACK[city] ??
      DIRECTORY_FALLBACK.Bengaluru.map((r) => ({
        ...r,
        address: `${r.address ?? ''}, ${city}`.replace(/^, /, ''),
      })).slice(0, 8);

    return rows
      .filter((r) => !kind || r.kind === kind)
      .map((r, i) => ({
        id: `dir_${city}_${i}`,
        name: r.name,
        kind: r.kind,
        source: 'directory' as const,
        city,
        address: r.address,
        lat,
        lng,
        distanceKm: null,
        osmUrl: null,
      }));
  }

  private mergeAndRank(
    partners: NearbyPlace[],
    osm: NearbyPlace[],
    lat: number,
    lng: number,
    limit: number,
  ): NearbyPlace[] {
    const seen = new Set<string>();
    const out: NearbyPlace[] = [];
    // Reserve ~40% of slots for open-data so OSM/directory stay visible.
    const partnerCap = Math.max(4, Math.floor(limit * 0.6));

    for (const p of partners) {
      if (out.length >= partnerCap) break;
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }

    const osmSorted = [...osm].sort(
      (a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99),
    );
    for (const p of osmSorted) {
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      if (p.lat == null || p.lng == null) {
        p.lat = lat;
        p.lng = lng;
      }
      out.push(p);
      if (out.length >= limit) break;
    }

    // Fill remaining with more network partners if open data was sparse.
    if (out.length < limit) {
      for (const p of partners) {
        const key = p.name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(p);
        if (out.length >= limit) break;
      }
    }
    return out.slice(0, limit);
  }

  private haversineKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }
}
