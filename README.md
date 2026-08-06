# AarogyaOne

India care OS — membership, WhatsApp-first triage, care coordination, partner network, employer PEPM, and compliance foundations.

## Monorepo layout

```
apps/
  api/               NestJS modular monolith + Prisma
  worker/            Redis queue consumer (WhatsApp, nudges, settlements)
  member-pwa/        Member web/PWA
  care-console/      Nurse / care manager console
  clinician-web/     Panel doctor workspace
  partner-portal/    Clinic / lab / pharmacy ops
  employer-portal/   HR benefits admin
  admin/             Network, metrics, audit
packages/
  domain/            Shared types + triage rules
  config/            Feature flags, fair-use, ports
  ui/                Shared React shell + API client
infra/terraform/     AWS ap-south-1 skeleton (RDS, Redis, S3)
```

## Quick start

1. Copy env: `copy .env.example .env` (already present for local)
2. Start dependencies: `npm run docker:up`  
   - Postgres → host **5434** (avoids local 5432 conflicts)  
   - Redis → **6379** · MinIO → **9000/9001**
3. Install: `npm install`
4. Build shared packages: `npm run build -w @aarogyaone/domain` and `npm run build -w @aarogyaone/config`
5. DB: `npm run db:generate` then `npx prisma db push --schema apps/api/prisma/schema.prisma`
6. Seed: `npm run db:seed`
7. API (port **3100**): `npm run dev:api`
8. Worker (optional): `npm run dev:worker`
9. Marketing website: http://localhost:5180 — `npm run dev:website`
10. Product apps (API default `http://localhost:3100/api`):
   - Member http://localhost:5173 — `npm run dev:member`
   - Care http://localhost:5174 — `npm run dev:care`
   - Clinician http://localhost:5175 — `npm run dev:clinician`
   - Partner http://localhost:5176 — `npm run dev:partner`
   - Employer http://localhost:5177 — `npm run dev:employer`
   - Admin http://localhost:5178 — `npm run dev:admin`

## Seed credentials

| Role | Email | Password |
|------|-------|----------|
| Ops admin | admin@aarogyaone.in | password123 |
| Care manager | care@aarogyaone.in | password123 |
| Nurse | nurse@aarogyaone.in | password123 |
| Clinician | doctor@aarogyaone.in | password123 |
| Employer HR | hr@acme.in | password123 |
| Partner lab | lab@metro.in | password123 |
| Partner pharmacy | rx@generics.in | password123 |

Member OTP: request via API (dev returns `devCode` in response). Staff registration requires OPS/SUPER admin JWT. Redis host port **6381**.

## Phase coverage

- **Phase 1 MVP:** auth/OTP, plans/subscriptions, WhatsApp inbound, triage queue, booking + video token stub, clinician notes/eRx, thin employer roster
- **Phase 2 Care control:** chronic protocols, caseloads, lab/pharmacy loops, settlements, AI triage assist (human override), fair-use/co-pay, cohort margins
- **Phase 3 Scale:** multi-city clusters, employer utilization/invoices, partner quality scoring in routing, OPD wallet insurance-adjacency hooks, Series A metrics pack
- **Compliance:** DPDP consents, PHI audit log, telemedicine rules, backup/DR policy endpoint + Terraform backup retention

## API health

`GET http://localhost:3100/api/health`
