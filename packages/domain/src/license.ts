/** Doctor medical license verification helpers (India NMC / state councils). */

export const LICENSE_STATUSES = [
  'UNVERIFIED',
  'PENDING_REVIEW',
  'VERIFIED',
  'REJECTED',
  'SUSPENDED',
] as const;

export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export const LICENSE_STATUS_LABELS: Record<LicenseStatus, string> = {
  UNVERIFIED: 'Unverified — submit registration & certificate',
  PENDING_REVIEW: 'Pending ops review (NMR / council check)',
  VERIFIED: 'Verified — can accept member bookings',
  REJECTED: 'Rejected — fix documents and resubmit',
  SUSPENDED: 'Suspended — cannot practice on panel',
};

/** Heuristic format check — not a substitute for NMR/HPR lookup. */
export function looksLikeRegistrationNo(value: string): boolean {
  const v = value.trim();
  if (v.length < 4 || v.length > 40) return false;
  // Common patterns: KMC-12345, KA 12345, 12345, NMR-XXXX
  return /^[A-Za-z0-9][A-Za-z0-9\-\/\s.]{2,38}[A-Za-z0-9]$/.test(v);
}

export function canPublishSlots(status: string): boolean {
  return status === 'VERIFIED';
}

export function canAcceptBookings(status: string, isPanelActive: boolean): boolean {
  return status === 'VERIFIED' && isPanelActive;
}

export const LICENSE_VERIFICATION_STEPS = [
  {
    id: 'collect',
    title: 'Collect credentials',
    detail:
      'Registration number, qualification, council name, optional NMR/HPR ID, certificate scan',
  },
  {
    id: 'format',
    title: 'Format & fraud signals',
    detail:
      'Reject empty/invalid registration formats; flag recycled numbers and name mismatches',
  },
  {
    id: 'submit',
    title: 'Submit for review',
    detail: 'Clinic uploads certificate → status PENDING_REVIEW; panel stays inactive',
  },
  {
    id: 'registry',
    title: 'Registry verify (ops)',
    detail:
      'Ops checks NMC National Medical Register / state council / ABDM HPR against submitted name & number',
  },
  {
    id: 'decide',
    title: 'Verify or reject',
    detail: 'VERIFIED unlocks panel + bookings; REJECTED/SUSPENDED blocks practice',
  },
  {
    id: 'audit',
    title: 'Audit trail',
    detail: 'Every status change logged with actor, timestamp, and notes',
  },
  {
    id: 'ongoing',
    title: 'Ongoing monitoring',
    detail: 'Re-check on complaints; suspend immediately if registry status fails',
  },
] as const;
