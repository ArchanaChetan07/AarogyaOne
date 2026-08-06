/** At-home nurse visit service catalog */

import {
  MATERNITY_HOME_SERVICES,
  MATERNITY_HOME_SERVICE_LABELS,
} from './maternity';

export const HOME_NURSE_SERVICES = [
  'VITALS_CHECK',
  'INJECTION',
  'WOUND_CARE',
  'CATHETER_CARE',
  'INFUSION',
  'POST_OP_DRESSING',
  'ELDER_ASSESSMENT',
  'GENERAL_NURSING',
  ...MATERNITY_HOME_SERVICES,
] as const;

export type HomeNurseServiceCode = (typeof HOME_NURSE_SERVICES)[number];

export const HOME_NURSE_SERVICE_LABELS: Record<HomeNurseServiceCode, string> = {
  VITALS_CHECK: 'Vitals & wellness check',
  INJECTION: 'Injection / vaccine at home',
  WOUND_CARE: 'Wound dressing',
  CATHETER_CARE: 'Catheter care',
  INFUSION: 'IV / infusion support',
  POST_OP_DRESSING: 'Post-op dressing',
  ELDER_ASSESSMENT: 'Elder home assessment',
  GENERAL_NURSING: 'General nursing care',
  ...MATERNITY_HOME_SERVICE_LABELS,
};

export const HOME_VISIT_STATUSES = [
  'REQUESTED',
  'ASSIGNED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_TREATMENT',
  'COMPLETED',
  'CANCELLED',
] as const;

export type HomeVisitStatus = (typeof HOME_VISIT_STATUSES)[number];

export const HOME_VISIT_STATUS_LABELS: Record<HomeVisitStatus, string> = {
  REQUESTED: 'Requested',
  ASSIGNED: 'Nurse assigned',
  EN_ROUTE: 'Nurse on the way',
  ARRIVED: 'Nurse arrived',
  IN_TREATMENT: 'Treatment in progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
