/** Common OPD doctor divisions people frequently visit in India */

export const DOCTOR_SPECIALTIES = [
  {
    code: 'GENERAL_PRACTICE',
    label: 'General Practice',
    short: 'GP',
    frequent: true,
  },
  {
    code: 'FAMILY_MEDICINE',
    label: 'Family Medicine',
    short: 'Family',
    frequent: true,
  },
  {
    code: 'GYNECOLOGY',
    label: 'Gynecology & Obstetrics',
    short: 'Gynae',
    frequent: true,
  },
  {
    code: 'PEDIATRICS',
    label: 'Pediatrics',
    short: 'Child',
    frequent: true,
  },
  {
    code: 'DENTAL',
    label: 'Dental',
    short: 'Dental',
    frequent: true,
  },
  {
    code: 'ORTHOPEDICS',
    label: 'Orthopedics',
    short: 'Ortho',
    frequent: true,
  },
  {
    code: 'DERMATOLOGY',
    label: 'Dermatology',
    short: 'Skin',
    frequent: true,
  },
  {
    code: 'ENT',
    label: 'ENT (Ear, Nose, Throat)',
    short: 'ENT',
    frequent: true,
  },
  {
    code: 'OPHTHALMOLOGY',
    label: 'Ophthalmology',
    short: 'Eye',
    frequent: true,
  },
  {
    code: 'CARDIOLOGY',
    label: 'Cardiology',
    short: 'Heart',
    frequent: true,
  },
  {
    code: 'INTERNAL_MEDICINE',
    label: 'Internal Medicine',
    short: 'Medicine',
    frequent: true,
  },
  {
    code: 'PSYCHIATRY',
    label: 'Psychiatry',
    short: 'Mind',
    frequent: false,
  },
  {
    code: 'PHYSIOTHERAPY',
    label: 'Physiotherapy',
    short: 'Physio',
    frequent: true,
  },
  {
    code: 'UROLOGY',
    label: 'Urology',
    short: 'Uro',
    frequent: false,
  },
  {
    code: 'GASTROENTEROLOGY',
    label: 'Gastroenterology',
    short: 'Gastro',
    frequent: false,
  },
  {
    code: 'PULMONOLOGY',
    label: 'Pulmonology',
    short: 'Lung',
    frequent: false,
  },
  {
    code: 'NEUROLOGY',
    label: 'Neurology',
    short: 'Neuro',
    frequent: false,
  },
  {
    code: 'ENDOCRINOLOGY',
    label: 'Endocrinology',
    short: 'Endo',
    frequent: false,
  },
] as const;

export type DoctorSpecialtyCode = (typeof DOCTOR_SPECIALTIES)[number]['code'];

export const DOCTOR_SPECIALTY_LABELS: Record<DoctorSpecialtyCode, string> =
  Object.fromEntries(
    DOCTOR_SPECIALTIES.map((s) => [s.code, s.label]),
  ) as Record<DoctorSpecialtyCode, string>;

/** Frequent OPD specialties for member booking chips */
export const FREQUENT_SPECIALTIES = DOCTOR_SPECIALTIES.filter((s) => s.frequent);

export function specialtyByCode(code: string) {
  return DOCTOR_SPECIALTIES.find((s) => s.code === code);
}

export function specialtyByLabel(label: string) {
  const n = label.trim().toLowerCase();
  return DOCTOR_SPECIALTIES.find(
    (s) =>
      s.label.toLowerCase() === n ||
      s.code.toLowerCase() === n ||
      s.short.toLowerCase() === n,
  );
}

/** Resolve query (code or label) to the stored ClinicianProfile.specialty label */
export function resolveSpecialtyLabel(query?: string | null): string | undefined {
  if (!query?.trim()) return undefined;
  const hit = specialtyByLabel(query) ?? specialtyByCode(query.trim().toUpperCase());
  return hit?.label;
}
