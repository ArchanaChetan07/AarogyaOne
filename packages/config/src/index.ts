export const APP_NAME = 'AarogyaOne';

export const DEFAULT_CITY = 'Bengaluru';

/** Primary launch geography — statewide Karnataka care OS */
export const SERVICE_STATE = {
  code: 'KA',
  name: 'Karnataka',
  country: 'IN',
} as const;

export const FEATURE_FLAGS = {
  AI_TRIAGE: process.env.FEATURE_AI_TRIAGE !== 'false',
  MULTI_CITY: process.env.FEATURE_MULTI_CITY !== 'false',
  OPD_WALLET_HOOKS: true,
} as const;

export const BACKUP_TARGETS = {
  rpoMinutes: Number(process.env.BACKUP_RPO_MINUTES ?? 60),
  rtoMinutes: Number(process.env.BACKUP_RTO_MINUTES ?? 240),
} as const;

export const INDIA_REGION = 'ap-south-1';

export const FAIR_USE = {
  teleconsultsPerMonthEssential: 4,
  teleconsultsPerMonthFamily: 8,
  teleconsultsPerMonthChronic: 6,
  /** Senior Care 60+ — higher included teleconsults for chronic load */
  teleconsultsPerMonthSenior: 6,
  teleconsultsPerMonthMaternity: 8,
  edgeServiceCopayInr: 199,
} as const;

/** Age gate for Senior Care plan */
export const SENIOR_MIN_AGE = 60;

/** Home nurse visit pricing (INR) */
export const HOME_NURSING = {
  /** Standard fee when not covered by plan allowance */
  visitFeeInr: 499,
  /** Included home visits / month on Senior Care */
  includedVisitsSenior: 2,
  /** Included home visits / month on Family Care */
  includedVisitsFamily: 1,
  /** Included home visits / month on Maternity & Newborn Care */
  includedVisitsMaternity: 4,
  /** Edge co-pay after included visits used */
  overageCopayInr: 299,
} as const;

export const PORTS = {
  api: Number(process.env.API_PORT ?? 3100),
  memberPwa: 5173,
  careConsole: 5174,
  clinicianWeb: 5175,
  partnerPortal: 5176,
  employerPortal: 5177,
  admin: 5178,
  clinicPortal: 5179,
  website: 5180,
} as const;
