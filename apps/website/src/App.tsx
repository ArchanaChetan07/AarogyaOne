import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  LANGS,
  getStoredLang,
  setStoredLang,
  t,
  type Lang,
} from './i18n';

const MEMBER_APP = import.meta.env.VITE_MEMBER_URL ?? 'http://localhost:5173';
const EMPLOYER_APP = import.meta.env.VITE_EMPLOYER_URL ?? 'http://localhost:5177';
const CARE_APP = import.meta.env.VITE_CARE_URL ?? 'http://localhost:5174';
const CLINICIAN_APP = import.meta.env.VITE_CLINICIAN_URL ?? 'http://localhost:5175';
const PARTNER_APP = import.meta.env.VITE_PARTNER_URL ?? 'http://localhost:5176';
const ADMIN_APP = import.meta.env.VITE_ADMIN_URL ?? 'http://localhost:5178';
const CLINIC_APP = import.meta.env.VITE_CLINIC_URL ?? 'http://localhost:5179';
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3100/api';

const APP_HUB = [
  {
    href: MEMBER_APP,
    titleKey: 'app.customer',
    detailKey: 'app.customer.d',
    cred: '+919900000001',
  },
  {
    href: EMPLOYER_APP,
    titleKey: 'app.employer',
    detailKey: 'app.employer.d',
    cred: 'hr@acme.in',
  },
  {
    href: CLINIC_APP,
    titleKey: 'app.clinic',
    detailKey: 'app.clinic.d',
    cred: 'clinic@east.in',
  },
  {
    href: CARE_APP,
    titleKey: 'app.care',
    detailKey: 'app.care.d',
    cred: 'care@aarogyaone.in',
  },
  {
    href: CLINICIAN_APP,
    titleKey: 'app.clinician',
    detailKey: 'app.clinician.d',
    cred: 'doctor@aarogyaone.in',
  },
  {
    href: PARTNER_APP,
    titleKey: 'app.partner',
    detailKey: 'app.partner.d',
    cred: 'lab@metro.in',
  },
  {
    href: ADMIN_APP,
    titleKey: 'app.admin',
    detailKey: 'app.admin.d',
    cred: 'admin@aarogyaone.in',
  },
] as const;

type PlanRow = {
  code: string;
  name: string;
  priceInrMonthly: number;
  isPePm: boolean;
  detail: string;
  teleconsultQuota?: number;
};

type Catalog = {
  health: { status: string; db: string };
  state?: { code: string; name: string };
  geography?: {
    state: string;
    plannedCities: string[];
    cities: string[];
    regions: Record<string, number>;
    coverageNote: string;
    stats?: {
      cities: number;
      talukas: number;
      villages: number;
      clusters: number;
    };
  };
  plans: PlanRow[];
  network: {
    cities: string[];
    partners: { id: string }[];
    partnerCountsByType: Record<string, number>;
  };
  counts: Record<string, number>;
  protocols: { code: string }[];
  specialties?: {
    frequent: { code: string; label: string; short: string }[];
  };
};

const FALLBACK_PLANS: PlanRow[] = [
  {
    code: 'INDIVIDUAL_ESSENTIAL',
    name: 'Individual Essential',
    priceInrMonthly: 399,
    isPePm: false,
    detail: 'GP teleconsults, health record, basic network discounts',
  },
  {
    code: 'FAMILY_CARE',
    name: 'Family Care',
    priceInrMonthly: 849,
    isPePm: false,
    detail: 'Up to 4 members, priority access, screening credit',
  },
  {
    code: 'CHRONIC_PLUS',
    name: 'Chronic Plus add-on',
    priceInrMonthly: 299,
    isPePm: false,
    detail: 'Care manager, structured follow-ups, vitals programs',
  },
  {
    code: 'SENIOR_CARE',
    name: 'Senior Care (60+)',
    priceInrMonthly: 299,
    isPePm: false,
    detail:
      '₹399→₹299 senior discount · falls, polypharmacy & cognition · caregiver mode',
  },
  {
    code: 'MATERNITY_CARE',
    name: 'Maternity & Newborn Care',
    priceInrMonthly: 599,
    isPePm: false,
    detail:
      'Antenatal + postnatal + newborn home nursing · 4 nurse visits/month',
  },
  {
    code: 'EMPLOYER_STANDARD',
    name: 'Employer Standard',
    priceInrMonthly: 400,
    isPePm: true,
    detail: 'Employee cover with optional family add-on',
  },
];

function formatPrice(p: PlanRow) {
  if (p.isPePm) return `₹${p.priceInrMonthly} PEPM`;
  if (p.code === 'CHRONIC_PLUS') return `+₹${p.priceInrMonthly}`;
  if (p.code === 'SENIOR_CARE') return `₹${p.priceInrMonthly}`;
  return `₹${p.priceInrMonthly}`;
}

function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add('in');
          io.disconnect();
        }
      },
      { threshold: 0.14 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

function Section({
  className,
  children,
  id,
}: {
  className: string;
  children: ReactNode;
  id?: string;
}) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <section id={id} className={`section ${className}`}>
      <div className="section-inner reveal" ref={ref}>
        {children}
      </div>
    </section>
  );
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => getStoredLang());
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [plan, setPlan] = useState('FAMILY_CARE');

  const plans = catalog?.plans?.length ? catalog.plans : FALLBACK_PLANS;
  const apiOk = catalog?.health?.status === 'ok';

  useEffect(() => {
    setStoredLang(lang);
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/public/catalog`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Catalog;
        if (!cancelled) {
          setCatalog(data);
          setApiError(null);
          if (data.plans?.[0] && !data.plans.some((p) => p.code === plan)) {
            setPlan(data.plans[0].code);
          }
        }
      } catch (e) {
        if (!cancelled) {
          setApiError(e instanceof Error ? e.message : 'API unreachable');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="site">
      <nav className="site-nav" aria-label="Primary">
        <a className="nav-brand" href="#top">
          AarogyaOne
        </a>
        <div className="nav-links">
          <label className="lang-switch" title={t(lang, 'nav.lang')}>
            <span className="sr-only">{t(lang, 'nav.lang')}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              aria-label={t(lang, 'nav.lang')}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </label>
          <a className="nav-cta" href={MEMBER_APP}>
            {t(lang, 'nav.member')}
          </a>
        </div>
      </nav>

      <header className="hero" id="top">
        <div className="hero-media" aria-hidden="true" />
        <div className="hero-veil" aria-hidden="true" />
        <div className="hero-grain" aria-hidden="true" />
        <div className="hero-content">
          <h1 className="brand-mark">
            Aarogya<span>One</span>
          </h1>
          <p className="hero-line">{t(lang, 'hero.line')}</p>
          <p className="hero-support">{t(lang, 'hero.support')}</p>
          <div className="cta-row">
            <a className="btn btn-primary" href={MEMBER_APP}>
              {t(lang, 'hero.ctaMember')}
            </a>
            <a className="btn btn-ghost" href={EMPLOYER_APP}>
              {t(lang, 'hero.ctaEmployer')}
            </a>
          </div>
        </div>
        <div className="hero-scroll" aria-hidden="true">
          <span>{t(lang, 'hero.scroll')}</span>
          <div className="hero-scroll-line" />
        </div>
      </header>

      <Section className="problem" id="problem">
        <h2>{t(lang, 'problem.h2')}</h2>
        <p className="lede">{t(lang, 'problem.lede')}</p>
        <ul className="problem-list">
          <li>{t(lang, 'problem.li1')}</li>
          <li>{t(lang, 'problem.li2')}</li>
          <li>{t(lang, 'problem.li3')}</li>
          <li>{t(lang, 'problem.li4')}</li>
        </ul>
      </Section>

      <Section className="loop" id="care">
        <h2>{t(lang, 'care.h2')}</h2>
        <p className="lede">{t(lang, 'care.lede')}</p>
        <figure className="loop-figure">
          <img
            src="/charts/member_journey.png"
            alt="Closed-loop member journey from enrollment to continuous engagement"
          />
        </figure>
        <div className="steps">
          <div className="step">
            <h3>{t(lang, 'care.enroll.h')}</h3>
            <p>{t(lang, 'care.enroll.p')}</p>
          </div>
          <div className="step">
            <h3>{t(lang, 'care.navigate.h')}</h3>
            <p>{t(lang, 'care.navigate.p')}</p>
          </div>
          <div className="step">
            <h3>{t(lang, 'care.deliver.h')}</h3>
            <p>{t(lang, 'care.deliver.p')}</p>
          </div>
          <div className="step">
            <h3>{t(lang, 'care.stay.h')}</h3>
            <p>{t(lang, 'care.stay.p')}</p>
          </div>
        </div>
      </Section>

      <Section className="vault" id="vault">
        <h2>{t(lang, 'vault.h2')}</h2>
        <p className="lede">{t(lang, 'vault.lede')}</p>
        <ul className="problem-list">
          <li>{t(lang, 'vault.li1')}</li>
          <li>{t(lang, 'vault.li2')}</li>
          <li>{t(lang, 'vault.li3')}</li>
        </ul>
        <div className="cta-row plans-cta">
          <a className="btn btn-primary" href={MEMBER_APP}>
            {t(lang, 'vault.cta')}
          </a>
        </div>
      </Section>

      <Section className="plans" id="plans">
        <h2>{t(lang, 'plans.h2')}</h2>
        <p className="lede">
          {apiOk ? t(lang, 'plans.ledeLive') : t(lang, 'plans.ledeOffline')}
        </p>
        <div className="plan-picker" role="listbox" aria-label="Membership plans">
          {plans.map((p) => (
            <button
              key={p.code}
              type="button"
              role="option"
              aria-selected={plan === p.code}
              className={`plan-option ${plan === p.code ? 'active' : ''}`}
              onClick={() => setPlan(p.code)}
            >
              <div className="plan-copy">
                <strong>{p.name}</strong>
                <span>{p.detail}</span>
              </div>
              <div className="plan-price">{formatPrice(p)}</div>
              <span className="plan-action">
                {plan === p.code
                  ? t(lang, 'plans.selected')
                  : t(lang, 'plans.select')}
              </span>
            </button>
          ))}
        </div>
        <div className="cta-row plans-cta">
          <a className="btn btn-primary" href={MEMBER_APP}>
            {t(lang, 'plans.cta')}
          </a>
        </div>
      </Section>

      <Section className="network" id="network">
        <h2>{t(lang, 'network.h2')}</h2>
        <p className="lede">
          {catalog?.geography
            ? `${catalog.geography.state} · ${catalog.geography.stats?.cities ?? catalog.geography.plannedCities.length} ${t(lang, 'network.cities')} · ${catalog.counts.partners} ${t(lang, 'network.partners')}`
            : t(lang, 'network.ledeOffline')}
        </p>
        {catalog?.geography?.stats && (
          <div className="count-strip" aria-label="Geography depth">
            <div className="count-chip">
              <strong>{catalog.geography.stats.cities}</strong>
              <span>{t(lang, 'network.cities')}</span>
            </div>
            <div className="count-chip">
              <strong>{catalog.geography.stats.talukas}</strong>
              <span>{t(lang, 'network.taluks')}</span>
            </div>
            <div className="count-chip">
              <strong>{catalog.geography.stats.villages}</strong>
              <span>{t(lang, 'network.villages')}</span>
            </div>
            <div className="count-chip">
              <strong>{catalog.counts.partners}</strong>
              <span>{t(lang, 'network.partners')}</span>
            </div>
          </div>
        )}
        {catalog?.geography?.plannedCities && (
          <p className="ka-cities">
            {catalog.geography.plannedCities.join(' · ')}
          </p>
        )}
        <p className="specialty-ribbon">
          {t(lang, 'network.doctors')}{' '}
          {(
            catalog?.specialties?.frequent ?? [
              { short: 'GP' },
              { short: 'Gynae' },
              { short: 'Child' },
              { short: 'Dental' },
              { short: 'Ortho' },
            ]
          )
            .map((s) => s.short)
            .join(' · ')}
        </p>
      </Section>

      <Section className="employer" id="employers">
        <div className="employer-grid">
          <div>
            <h2>{t(lang, 'employers.h2')}</h2>
            <p className="lede">{t(lang, 'employers.lede')}</p>
            <ul className="employer-points">
              <li>{t(lang, 'employers.li1')}</li>
              <li>{t(lang, 'employers.li2')}</li>
              <li>{t(lang, 'employers.li3')}</li>
            </ul>
            <div className="cta-row">
              <a className="btn btn-primary" href={EMPLOYER_APP}>
                {t(lang, 'employers.cta')}
              </a>
            </div>
          </div>
          <figure className="figure-frame">
            <img
              src="/charts/gtm.png"
              alt="Go-to-market channel priority for employer growth"
            />
          </figure>
        </div>
      </Section>

      <Section className="roadmap" id="roadmap">
        <h2>{t(lang, 'roadmap.h2')}</h2>
        <p className="lede">{t(lang, 'roadmap.lede')}</p>
        <div className="roadmap-milestones">
          <div className="milestone">
            <h3>{t(lang, 'roadmap.m1.h')}</h3>
            <p>{t(lang, 'roadmap.m1.p')}</p>
          </div>
          <div className="milestone">
            <h3>{t(lang, 'roadmap.m2.h')}</h3>
            <p>{t(lang, 'roadmap.m2.p')}</p>
          </div>
          <div className="milestone">
            <h3>{t(lang, 'roadmap.m3.h')}</h3>
            <p>{t(lang, 'roadmap.m3.p')}</p>
          </div>
        </div>
        <figure className="roadmap-figure">
          <img
            src="/charts/roadmap.png"
            alt="Twelve-month milestone roadmap for AarogyaOne"
          />
        </figure>
      </Section>

      <Section className="apps-hub" id="apps">
        <h2>{t(lang, 'apps.h2')}</h2>
        <p className="lede">
          {t(lang, 'apps.lede')} <strong>password123</strong>.
        </p>
        <div className="apps-hub-grid">
          {APP_HUB.map((app) => (
            <a key={app.href} className="app-hub-card" href={app.href}>
              <strong>{t(lang, app.titleKey)}</strong>
              <span>{t(lang, app.detailKey)}</span>
              <em>{app.cred}</em>
            </a>
          ))}
          <a
            className="app-hub-card api"
            href={`${API_BASE}/health`}
            target="_blank"
            rel="noreferrer"
          >
            <strong>{t(lang, 'apps.api')}</strong>
            <span>{API_BASE}</span>
            <em>
              {apiOk
                ? t(lang, 'apps.connected')
                : (apiError ?? t(lang, 'apps.checking'))}
            </em>
          </a>
        </div>
      </Section>

      <Section className="builders" id="builders">
        <h2>{t(lang, 'nearby.h2')}</h2>
        <p className="lede">{t(lang, 'nearby.lede')}</p>
        <a className="btn btn-outline" href={MEMBER_APP}>
          {t(lang, 'nearby.cta')}
        </a>
      </Section>

      <Section className="closing" id="join">
        <div className="closing-panel">
          <h2>{t(lang, 'closing.h2')}</h2>
          <p className="lede">{t(lang, 'closing.lede')}</p>
          <div className="cta-row">
            <a className="btn btn-primary" href={MEMBER_APP}>
              {t(lang, 'closing.ctaMember')}
            </a>
            <a className="btn btn-outline" href={EMPLOYER_APP}>
              {t(lang, 'closing.ctaEmployer')}
            </a>
          </div>
        </div>
      </Section>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand-block">
            <div className="footer-brand">AarogyaOne</div>
          </div>
          <div className="footer-apps">
            <a href="#care">{t(lang, 'nav.care')}</a>
            <a href="#vault">{t(lang, 'vault.nav')}</a>
            <a href="#plans">{t(lang, 'nav.plans')}</a>
            <a href="#network">{t(lang, 'nav.network')}</a>
            <a href="#employers">{t(lang, 'nav.employers')}</a>
            <a href="#apps">{t(lang, 'footer.apps')}</a>
            <a href={MEMBER_APP}>{t(lang, 'footer.customer')}</a>
            <a href={EMPLOYER_APP}>{t(lang, 'footer.employer')}</a>
            <a href={CLINIC_APP}>{t(lang, 'footer.clinic')}</a>
            <a href={CARE_APP}>{t(lang, 'footer.care')}</a>
            <a href={CLINICIAN_APP}>{t(lang, 'footer.clinician')}</a>
            <a href={PARTNER_APP}>{t(lang, 'footer.partner')}</a>
            <a href={ADMIN_APP}>{t(lang, 'footer.admin')}</a>
            <a href={`${API_BASE}/health`} target="_blank" rel="noreferrer">
              {t(lang, 'footer.api')}
            </a>
          </div>
          <div className="footer-meta">
            {apiOk
              ? `Backend ${API_BASE} · db ${catalog?.health.db}`
              : t(lang, 'footer.offline')}
          </div>
        </div>
      </footer>
    </div>
  );
}
