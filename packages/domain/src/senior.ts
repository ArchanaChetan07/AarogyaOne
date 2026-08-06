/** Senior Care helpers shared across API + apps */

export const SENIOR_MIN_AGE = 60;

export function ageFromDob(dob: Date | string, asOf: Date = new Date()): number {
  const d = typeof dob === 'string' ? new Date(dob) : dob;
  let age = asOf.getFullYear() - d.getFullYear();
  const m = asOf.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && asOf.getDate() < d.getDate())) age -= 1;
  return age;
}

export function isSeniorEligible(
  dob: Date | string | null | undefined,
  minAge = SENIOR_MIN_AGE,
): boolean {
  if (!dob) return false;
  return ageFromDob(dob) >= minAge;
}
