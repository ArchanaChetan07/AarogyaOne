#!/usr/bin/env node
/**
 * Verifies public/open API endpoints and dummy DB catalog counts.
 * Usage: node scripts/verify-open-data.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://localhost:3100/api';

const checks = [
  { path: '/health', expect: (j) => j.status === 'ok' && j.db === 'ok' },
  {
    path: '/membership/plans',
    expect: (j) => Array.isArray(j) && j.length >= 4,
  },
  {
    path: '/public/catalog',
    expect: (j) =>
      j.health?.db === 'ok' &&
      j.plans?.length >= 4 &&
      j.network?.partners?.length >= 1 &&
      j.openSource?.length >= 5 &&
      j.counts?.plans >= 4,
  },
  {
    path: '/public/counts',
    expect: (j) => j.users >= 1 && j.partners >= 1,
  },
  {
    path: '/compliance/telemedicine-rules',
    expect: (j) => j != null,
  },
  {
    path: '/compliance/backup-dr',
    expect: (j) => j != null,
  },
];

let failed = 0;

for (const c of checks) {
  const url = `${BASE}${c.path}`;
  try {
    const res = await fetch(url);
    const body = await res.json();
    const ok = res.ok && c.expect(body);
    if (ok) {
      console.log(`OK  ${c.path}`);
    } else {
      failed += 1;
      console.error(`FAIL ${c.path} status=${res.status}`, JSON.stringify(body).slice(0, 200));
    }
  } catch (e) {
    failed += 1;
    console.error(`FAIL ${c.path}`, e.message);
  }
}

if (failed) {
  console.error(`\n${failed} check(s) failed against ${BASE}`);
  process.exit(1);
}
console.log(`\nAll open-data checks passed against ${BASE}`);
