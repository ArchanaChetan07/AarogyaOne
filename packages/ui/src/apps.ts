/** Local monorepo app URLs — overridable via Vite env in each app. */

export type AppId =
  | 'website'
  | 'member'
  | 'care'
  | 'clinician'
  | 'partner'
  | 'employer'
  | 'admin'
  | 'clinic';

export type AppLink = {
  id: AppId;
  label: string;
  short: string;
  href: string;
  audience: string;
};

function envUrl(key: string, fallback: string) {
  try {
    const meta = import.meta as { env?: Record<string, string | undefined> };
    return meta.env?.[key] ?? fallback;
  } catch {
    return fallback;
  }
}

export function appLinks(): AppLink[] {
  return [
    {
      id: 'website',
      label: 'Website',
      short: 'Site',
      href: envUrl('VITE_WEBSITE_URL', 'http://localhost:5180'),
      audience: 'Marketing',
    },
    {
      id: 'member',
      label: 'Customer',
      short: 'Member',
      href: envUrl('VITE_MEMBER_URL', 'http://localhost:5173'),
      audience: 'Members',
    },
    {
      id: 'employer',
      label: 'Employer',
      short: 'HR',
      href: envUrl('VITE_EMPLOYER_URL', 'http://localhost:5177'),
      audience: 'HR / benefits',
    },
    {
      id: 'clinic',
      label: 'Clinic',
      short: 'Clinic',
      href: envUrl('VITE_CLINIC_URL', 'http://localhost:5179'),
      audience: 'Partner clinics',
    },
    {
      id: 'care',
      label: 'Care console',
      short: 'Care',
      href: envUrl('VITE_CARE_URL', 'http://localhost:5174'),
      audience: 'Nurses / CM',
    },
    {
      id: 'clinician',
      label: 'Clinician',
      short: 'Doctor',
      href: envUrl('VITE_CLINICIAN_URL', 'http://localhost:5175'),
      audience: 'Panel doctors',
    },
    {
      id: 'partner',
      label: 'Partner',
      short: 'Lab/Rx',
      href: envUrl('VITE_PARTNER_URL', 'http://localhost:5176'),
      audience: 'Labs / pharmacies',
    },
    {
      id: 'admin',
      label: 'Admin',
      short: 'Ops',
      href: envUrl('VITE_ADMIN_URL', 'http://localhost:5178'),
      audience: 'Internal ops',
    },
  ];
}

export function apiHealthUrl() {
  const base = envUrl('VITE_API_URL', 'http://localhost:3100/api');
  return `${base.replace(/\/$/, '')}/health`;
}
