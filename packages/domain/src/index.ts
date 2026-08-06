/** Shared domain types — FHIR-aligned naming where practical */

export {
  SERVICE_STATE,
  KARNATAKA_CITIES,
  KARNATAKA_CITY_NAMES,
  karnatakaClustersFlat,
  karnatakaLocalitiesFlat,
  geographyStats,
  type KarnatakaCityDef,
  type KarnatakaRegion,
  type TalukaDef,
} from './karnataka';

export {
  OPEN_PLACE_KINDS,
  KARNATAKA_CITY_CENTROIDS,
  cityCentroid,
  OSM_ATTRIBUTION,
  OSM_LICENSE_URL,
  type OpenPlaceKind,
} from './open-places';

export {
  LICENSE_STATUSES,
  LICENSE_STATUS_LABELS,
  LICENSE_VERIFICATION_STEPS,
  looksLikeRegistrationNo,
  canPublishSlots,
  canAcceptBookings,
  type LicenseStatus,
} from './license';

export {
  SENIOR_MIN_AGE,
  ageFromDob,
  isSeniorEligible,
} from './senior';

export {
  HOME_NURSE_SERVICES,
  HOME_NURSE_SERVICE_LABELS,
  HOME_VISIT_STATUSES,
  HOME_VISIT_STATUS_LABELS,
  type HomeNurseServiceCode,
  type HomeVisitStatus,
} from './home-nursing';

export {
  MATERNITY_PROTOCOLS,
  MATERNITY_PROTOCOL_LABELS,
  MATERNITY_HOME_SERVICES,
  MATERNITY_HOME_SERVICE_LABELS,
  type MaternityProtocolCode,
  type MaternityHomeServiceCode,
} from './maternity';

export {
  DOCTOR_SPECIALTIES,
  DOCTOR_SPECIALTY_LABELS,
  FREQUENT_SPECIALTIES,
  specialtyByCode,
  specialtyByLabel,
  resolveSpecialtyLabel,
  type DoctorSpecialtyCode,
} from './specialties';


export type Role =
  | 'MEMBER'
  | 'CARE_MANAGER'
  | 'NURSE'
  | 'CLINICIAN'
  | 'PARTNER_CLINIC'
  | 'PARTNER_LAB'
  | 'PARTNER_PHARMACY'
  | 'EMPLOYER_ADMIN'
  | 'OPS_ADMIN'
  | 'SUPER_ADMIN';

export type PlanCode =
  | 'INDIVIDUAL_ESSENTIAL'
  | 'FAMILY_CARE'
  | 'CHRONIC_PLUS'
  | 'SENIOR_CARE'
  | 'MATERNITY_CARE'
  | 'EMPLOYER_STANDARD';

export type MembershipStatus = 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'TRIAL';

export type TriageTier =
  | 'SELF_CARE'
  | 'NURSE'
  | 'GP_TELE'
  | 'IN_PERSON'
  | 'EMERGENCY';

export type AppointmentStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type OrderStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'FULFILLED'
  | 'FAILED'
  | 'CANCELLED';

export type ConsentType =
  | 'TELEMEDICINE'
  | 'DATA_PROCESSING'
  | 'PARTNER_SHARE'
  | 'MARKETING'
  | 'RESEARCH';

export type PartnerType = 'CLINIC' | 'LAB' | 'PHARMACY';

export type ExclusivityTier = 'PREFERRED' | 'STANDARD' | 'RESTRICTED';

export interface PlanDefinition {
  code: PlanCode;
  name: string;
  priceInrMonthly: number;
  maxSeats: number;
  includesChronic: boolean;
  pePm: boolean;
  /** Shown when plan is a discounted list vs reference price */
  listPriceInrMonthly?: number;
  /** Minimum member age required to subscribe */
  minAge?: number;
  includesGeriatric?: boolean;
}

export const PLAN_CATALOG: PlanDefinition[] = [
  {
    code: 'INDIVIDUAL_ESSENTIAL',
    name: 'Individual Essential',
    priceInrMonthly: 399,
    maxSeats: 1,
    includesChronic: false,
    pePm: false,
  },
  {
    code: 'FAMILY_CARE',
    name: 'Family Care',
    priceInrMonthly: 849,
    maxSeats: 4,
    includesChronic: false,
    pePm: false,
  },
  {
    code: 'CHRONIC_PLUS',
    name: 'Chronic Plus',
    priceInrMonthly: 299,
    maxSeats: 1,
    includesChronic: true,
    pePm: false,
  },
  {
    code: 'SENIOR_CARE',
    name: 'Senior Care (60+)',
    /** ~25% off Essential list price */
    priceInrMonthly: 299,
    listPriceInrMonthly: 399,
    maxSeats: 1,
    includesChronic: true,
    includesGeriatric: true,
    minAge: 60,
    pePm: false,
  },
  {
    code: 'MATERNITY_CARE',
    name: 'Maternity & Newborn Care',
    priceInrMonthly: 599,
    maxSeats: 2,
    includesChronic: true,
    pePm: false,
  },
  {
    code: 'EMPLOYER_STANDARD',
    name: 'Employer Standard',
    priceInrMonthly: 400,
    maxSeats: 1,
    includesChronic: false,
    pePm: true,
  },
];

export const CHRONIC_PROTOCOLS = ['DIABETES_T2', 'HYPERTENSION'] as const;
export type ChronicProtocolCode = (typeof CHRONIC_PROTOCOLS)[number];

/** Geriatric care protocols for Senior Care / caregiver programs */
export const GERIATRIC_PROTOCOLS = [
  'FALLS_PREVENTION',
  'POLYPHARMACY',
  'COGNITION_SCREEN',
] as const;
export type GeriatricProtocolCode = (typeof GERIATRIC_PROTOCOLS)[number];

export const CARE_PROTOCOLS = [
  ...CHRONIC_PROTOCOLS,
  ...GERIATRIC_PROTOCOLS,
  'PREGNANCY_ANTENATAL',
  'PREGNANCY_POSTNATAL',
  'NEWBORN_CARE',
] as const;
export type CareProtocolCode = (typeof CARE_PROTOCOLS)[number];

export const GERIATRIC_PROTOCOL_LABELS: Record<GeriatricProtocolCode, string> = {
  FALLS_PREVENTION: 'Falls prevention',
  POLYPHARMACY: 'Polypharmacy review',
  COGNITION_SCREEN: 'Cognition screen',
};

/** Common adult screening / home-monitor metrics (India OPD-oriented). */
export type AdultMetricCategory =
  | 'vitals'
  | 'glucose'
  | 'lipids'
  | 'body'
  | 'renal_thyroid';

export interface AdultHealthMetricDef {
  code: string;
  label: string;
  unit: string;
  category: AdultMetricCategory;
  /** Soft adult reference hint for UI only — not a diagnosis */
  adultHint?: string;
}

export const ADULT_HEALTH_METRICS: AdultHealthMetricDef[] = [
  {
    code: 'bp_systolic',
    label: 'Blood pressure (systolic)',
    unit: 'mmHg',
    category: 'vitals',
    adultHint: 'Ideal <120; elevated ≥130',
  },
  {
    code: 'bp_diastolic',
    label: 'Blood pressure (diastolic)',
    unit: 'mmHg',
    category: 'vitals',
    adultHint: 'Ideal <80; elevated ≥80',
  },
  {
    code: 'heart_rate',
    label: 'Heart rate / pulse',
    unit: 'bpm',
    category: 'vitals',
    adultHint: 'Resting ~60–100',
  },
  {
    code: 'spo2',
    label: 'Oxygen saturation (SpO₂)',
    unit: '%',
    category: 'vitals',
    adultHint: 'Usually ≥95% on room air',
  },
  {
    code: 'temperature',
    label: 'Body temperature',
    unit: '°C',
    category: 'vitals',
    adultHint: 'Normal ~36.1–37.2',
  },
  {
    code: 'respiratory_rate',
    label: 'Respiratory rate',
    unit: '/min',
    category: 'vitals',
    adultHint: 'Resting ~12–20',
  },
  {
    code: 'glucose_fasting',
    label: 'Blood glucose (fasting)',
    unit: 'mg/dL',
    category: 'glucose',
    adultHint: 'Normal <100; diabetes ≥126',
  },
  {
    code: 'glucose_pp',
    label: 'Blood glucose (post-prandial)',
    unit: 'mg/dL',
    category: 'glucose',
    adultHint: '2-hour PP normal <140',
  },
  {
    code: 'glucose_random',
    label: 'Blood glucose (random)',
    unit: 'mg/dL',
    category: 'glucose',
    adultHint: 'Screening; interpret with symptoms',
  },
  {
    code: 'hba1c',
    label: 'HbA1c',
    unit: '%',
    category: 'glucose',
    adultHint: 'Normal <5.7; diabetes ≥6.5',
  },
  {
    code: 'total_cholesterol',
    label: 'Total cholesterol',
    unit: 'mg/dL',
    category: 'lipids',
    adultHint: 'Desirable <200',
  },
  {
    code: 'ldl',
    label: 'LDL cholesterol',
    unit: 'mg/dL',
    category: 'lipids',
    adultHint: 'Optimal <100 (risk-dependent)',
  },
  {
    code: 'hdl',
    label: 'HDL cholesterol',
    unit: 'mg/dL',
    category: 'lipids',
    adultHint: 'Higher is better; men ≥40, women ≥50',
  },
  {
    code: 'triglycerides',
    label: 'Triglycerides',
    unit: 'mg/dL',
    category: 'lipids',
    adultHint: 'Normal <150',
  },
  {
    code: 'weight',
    label: 'Weight',
    unit: 'kg',
    category: 'body',
  },
  {
    code: 'height',
    label: 'Height',
    unit: 'cm',
    category: 'body',
  },
  {
    code: 'bmi',
    label: 'BMI',
    unit: 'kg/m²',
    category: 'body',
    adultHint: 'Asia-Pacific healthy ~18.5–22.9',
  },
  {
    code: 'waist_circumference',
    label: 'Waist circumference',
    unit: 'cm',
    category: 'body',
    adultHint: 'South Asian risk: men ≥90, women ≥80',
  },
  {
    code: 'serum_creatinine',
    label: 'Serum creatinine',
    unit: 'mg/dL',
    category: 'renal_thyroid',
    adultHint: 'Lab-specific; often ~0.6–1.3',
  },
  {
    code: 'egfr',
    label: 'eGFR',
    unit: 'mL/min/1.73m²',
    category: 'renal_thyroid',
    adultHint: 'Normal ≥90; CKD staging if lower',
  },
  {
    code: 'tsh',
    label: 'TSH',
    unit: 'mIU/L',
    category: 'renal_thyroid',
    adultHint: 'Typical lab range ~0.4–4.0',
  },
  {
    code: 'hemoglobin',
    label: 'Hemoglobin',
    unit: 'g/dL',
    category: 'renal_thyroid',
    adultHint: 'Men ~13–17; women ~12–15',
  },
  {
    code: 'uric_acid',
    label: 'Uric acid',
    unit: 'mg/dL',
    category: 'renal_thyroid',
    adultHint: 'Often ~3.5–7.2',
  },
  {
    code: 'vitamin_d',
    label: 'Vitamin D (25-OH)',
    unit: 'ng/mL',
    category: 'renal_thyroid',
    adultHint: 'Sufficiency often ≥30',
  },
];

export const ADULT_METRIC_CATEGORIES: {
  id: AdultMetricCategory;
  label: string;
}[] = [
  { id: 'vitals', label: 'Vitals' },
  { id: 'glucose', label: 'Blood glucose & diabetes' },
  { id: 'lipids', label: 'Cholesterol / lipids' },
  { id: 'body', label: 'Body measures' },
  { id: 'renal_thyroid', label: 'Kidney, thyroid & blood' },
];

/** Lifelong member document vault categories */
export const DOCUMENT_KINDS = [
  { code: 'lab_report', label: 'Lab report' },
  { code: 'prescription', label: 'Prescription' },
  { code: 'imaging', label: 'Imaging / scan' },
  { code: 'discharge_summary', label: 'Discharge summary' },
  { code: 'vaccination', label: 'Vaccination record' },
  { code: 'insurance', label: 'Insurance / claim' },
  { code: 'consultation_note', label: 'Consultation note' },
  { code: 'other', label: 'Other document' },
] as const;

export type DocumentKindCode = (typeof DOCUMENT_KINDS)[number]['code'];


export interface TriageInput {
  chiefComplaint: string;
  redFlags: string[];
  chronicConditions: string[];
  vitalsHint?: { systolic?: number; diastolic?: number; glucoseMgDl?: number };
}

export interface TriageResult {
  tier: TriageTier;
  rationale: string[];
  aiSuggested?: boolean;
  requiresHumanOverride: boolean;
}

export const RED_FLAG_KEYWORDS = [
  'chest pain',
  'stroke',
  'unconscious',
  'severe bleeding',
  'difficulty breathing',
  'suicidal',
  'seizure',
  'anaphylaxis',
];

export function ruleBasedTriage(input: TriageInput): TriageResult {
  const text = `${input.chiefComplaint} ${input.redFlags.join(' ')}`.toLowerCase();
  const rationale: string[] = [];

  for (const flag of RED_FLAG_KEYWORDS) {
    if (text.includes(flag)) {
      rationale.push(`Red flag detected: ${flag}`);
      return {
        tier: 'EMERGENCY',
        rationale,
        requiresHumanOverride: true,
      };
    }
  }

  if (
    input.vitalsHint?.systolic &&
    input.vitalsHint.systolic >= 180
  ) {
    rationale.push('Hypertensive urgency range');
    return { tier: 'IN_PERSON', rationale, requiresHumanOverride: true };
  }

  if (input.chronicConditions.length > 0) {
    rationale.push('Known chronic condition — nurse/care manager review');
    return { tier: 'NURSE', rationale, requiresHumanOverride: false };
  }

  if (
    text.includes('fever') ||
    text.includes('cough') ||
    text.includes('rash') ||
    text.includes('pain')
  ) {
    rationale.push('Acute symptom suitable for GP teleconsult');
    return { tier: 'GP_TELE', rationale, requiresHumanOverride: false };
  }

  rationale.push('Low acuity — self-care guidance with optional nurse');
  return { tier: 'SELF_CARE', rationale, requiresHumanOverride: false };
}

export interface SeriesAMetricSnapshot {
  payingMembers: number;
  cities: number;
  activationRate: number;
  utilizationPerMemberMonth: number;
  nps: number | null;
  grossMarginPct: number | null;
  churnMonthlyPct: number | null;
  ltvCac: number | null;
  contributionMarginPerMemberMonthInr: number | null;
}
