/** Pregnancy and newborn care protocols */

export const MATERNITY_PROTOCOLS = [
  'PREGNANCY_ANTENATAL',
  'PREGNANCY_POSTNATAL',
  'NEWBORN_CARE',
] as const;

export type MaternityProtocolCode = (typeof MATERNITY_PROTOCOLS)[number];

export const MATERNITY_PROTOCOL_LABELS: Record<MaternityProtocolCode, string> = {
  PREGNANCY_ANTENATAL: 'Pregnancy antenatal care',
  PREGNANCY_POSTNATAL: 'Pregnancy postnatal care',
  NEWBORN_CARE: 'Newborn care at home',
};

export const MATERNITY_HOME_SERVICES = [
  'ANTENATAL_CHECK',
  'POSTNATAL_CARE',
  'LACTATION_SUPPORT',
  'NEWBORN_CARE_VISIT',
  'NEWBORN_WEIGHT_CHECK',
  'CORD_CARE',
] as const;

export type MaternityHomeServiceCode = (typeof MATERNITY_HOME_SERVICES)[number];

export const MATERNITY_HOME_SERVICE_LABELS: Record<
  MaternityHomeServiceCode,
  string
> = {
  ANTENATAL_CHECK: 'Antenatal nurse check at home',
  POSTNATAL_CARE: 'Postnatal mother care at home',
  LACTATION_SUPPORT: 'Lactation / breastfeeding support',
  NEWBORN_CARE_VISIT: 'Newborn care at home',
  NEWBORN_WEIGHT_CHECK: 'Newborn weight & feeding check',
  CORD_CARE: 'Umbilical cord care',
};
