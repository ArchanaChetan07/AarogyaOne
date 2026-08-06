import { FormEvent, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

type Tab = 'metrics' | 'network' | 'licenses' | 'compliance' | 'billing';

type LicenseRow = {
  id: string;
  registrationNo: string;
  specialty: string;
  qualification?: string | null;
  councilName?: string | null;
  nmrId?: string | null;
  licenseStatus: string;
  certificateFileName?: string | null;
  licenseSubmittedAt?: string | null;
  user: { name: string; email?: string | null };
  partner?: { name: string; city: string; status?: string } | null;
  licenseEvents?: {
    action: string;
    toStatus: string;
    notes?: string | null;
    createdAt: string;
    actor?: { name: string } | null;
  }[];
};

export default function App() {
  const [email, setEmail] = useState('admin@aarogyaone.in');
  const [password, setPassword] = useState('password123');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('metrics');
  const [seriesA, setSeriesA] = useState<Record<string, unknown> | null>(null);
  const [cities, setCities] = useState<unknown[]>([]);
  const [partners, setPartners] = useState<
    {
      id: string;
      name: string;
      type: string;
      city: string;
      qualityScore: number;
      status?: string;
      isActive?: boolean;
    }[]
  >([]);
  const [licenseQueue, setLicenseQueue] = useState<LicenseRow[]>([]);
  const [licenseMeta, setLicenseMeta] = useState<{
    steps?: { id: string; title: string; detail: string }[];
    registries?: { name: string; url: string }[];
    note?: string;
  } | null>(null);
  const [audit, setAudit] = useState<{ action: string; resource: string; createdAt: string }[]>(
    [],
  );
  const [backup, setBackup] = useState<unknown>(null);
  const [margin, setMargin] = useState<unknown>(null);
  const [cohorts, setCohorts] = useState<unknown>(null);
  const [settlements, setSettlements] = useState<unknown[]>([]);
  const [plans, setPlans] = useState<{ code: string; name: string; priceInrMonthly: number }[]>(
    [],
  );
  const [catalog, setCatalog] = useState<{ counts?: Record<string, number> } | null>(null);
  const [staffEmail, setStaffEmail] = useState('nurse2@aarogyaone.in');
  const [staffName, setStaffName] = useState('New Nurse');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function refresh() {
    setError('');
    await api('/membership/plans/sync', { method: 'POST' }).catch(() => undefined);
    const [
      sa,
      cityList,
      partnerList,
      auditList,
      backupDr,
      marginRes,
      cohortRes,
      settle,
      planList,
      pub,
      queue,
      meta,
    ] = await Promise.all([
        api<Record<string, unknown>>('/analytics/series-a'),
        api('/network/cities'),
        api('/network/partners'),
        api('/compliance/audit?limit=20'),
        api('/compliance/backup-dr'),
        api('/billing/margin'),
        api('/analytics/cohorts/margin'),
        api('/billing/settlements'),
        api('/membership/plans'),
        api('/public/catalog').catch(() => null),
        api<LicenseRow[]>('/network/licenses/queue').catch(() => []),
        api<typeof licenseMeta>('/network/licenses/meta').catch(() => null),
      ]);
    setSeriesA(sa);
    setCities(cityList as unknown[]);
    setPartners(partnerList as typeof partners);
    setLicenseQueue(queue);
    setLicenseMeta(meta);
    setAudit(auditList as typeof audit);
    setBackup(backupDr);
    setMargin(marginRes);
    setCohorts(cohortRes);
    setSettlements(settle as unknown[]);
    setPlans(planList as typeof plans);
    setCatalog(pub as typeof catalog);
  }

  useEffect(() => {
    if (authed) void refresh().catch((e) => setError(String((e as Error).message)));
  }, [authed]);

  async function login(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api<{ accessToken: string }>('/auth/staff/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(res.accessToken);
      setAuthed(true);
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function addCityCluster() {
    await api('/network/clusters', {
      method: 'POST',
      body: JSON.stringify({
        city: 'Mysuru',
        name: `Mysuru Expansion ${Date.now() % 1000}`,
      }),
    });
    setMessage('Karnataka cluster added');
    await refresh();
  }

  async function runSettlements() {
    await api('/billing/settlements/run', {
      method: 'POST',
      body: JSON.stringify({
        periodStart: '2026-08-01',
        periodEnd: '2026-08-31',
      }),
    });
    setMessage('Settlement run completed');
    await refresh();
  }

  async function drDrill() {
    await api('/compliance/dr-drill', {
      method: 'POST',
      body: JSON.stringify({ notes: 'Quarterly restore drill completed in staging' }),
    });
    setMessage('DR drill recorded');
  }

  async function registerStaff() {
    await api('/auth/staff/register', {
      method: 'POST',
      body: JSON.stringify({
        email: staffEmail,
        password: 'password123',
        name: staffName,
        role: 'NURSE',
      }),
    });
    setMessage(`Registered ${staffEmail} (password123)`);
  }

  async function setPartnerStatus(id: string, status: string) {
    await api(`/network/partners/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setMessage(`Partner marked ${status}`);
    await refresh();
  }

  async function reviewLicense(
    id: string,
    status: string,
    reason?: string,
  ) {
    setError('');
    try {
      await api(`/network/licenses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reason,
          notes:
            status === 'VERIFIED'
              ? 'Checked against NMC NMR / council checklist (demo)'
              : reason,
        }),
      });
      setMessage(`Doctor license marked ${status}`);
      await refresh();
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  if (!authed) {
    return (
      <Shell appId="admin" title="Admin" subtitle="Plans · network · Series A metrics">
        <form className="ao-card" onSubmit={login}>
          <label className="ao-label">Email</label>
          <input className="ao-input" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="ao-label">Password</label>
          <input
            className="ao-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="ao-muted">Demo: admin@aarogyaone.in / password123</p>
          <button className="ao-btn" type="submit">
            Sign in
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  return (
    <Shell appId="admin"
      wide
      title="Operating system control"
      subtitle="Multi-city · compliance · Series A pack"
      actions={
        <>
          <button className="ao-btn secondary" onClick={() => void refresh()}>
            Refresh
          </button>
          <button
            className="ao-btn secondary"
            onClick={() => {
              logout();
              setAuthed(false);
            }}
          >
            Sign out
          </button>
        </>
      }
    >
      {error && <p className="ao-error">{error}</p>}
      {message && <p className="ao-ok">{message}</p>}

      {catalog?.counts && (
        <div className="ao-stats">
          {Object.entries(catalog.counts)
            .slice(0, 6)
            .map(([k, v]) => (
              <div key={k} className="ao-stat">
                <strong>{v}</strong>
                <span>{k}</span>
              </div>
            ))}
        </div>
      )}

      <div className="ao-tabs">
        {(
          [
            ['metrics', 'Series A'],
            ['network', 'Network'],
            ['licenses', 'Doctor licenses'],
            ['billing', 'Billing'],
            ['compliance', 'Compliance'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`ao-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'metrics' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Series A metrics</h3>
            {seriesA ? (
              <table className="ao-table">
                <tbody>
                  {Object.entries(seriesA).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>
                        <strong>{String(v ?? '—')}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="ao-empty">Loading…</p>
            )}
          </section>
          <section className="ao-card">
            <h3>Margin / cohorts</h3>
            <pre className="ao-muted">{JSON.stringify({ margin, cohorts }, null, 2)}</pre>
          </section>
          <section className="ao-card">
            <h3>Plan catalog</h3>
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>₹/mo</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.code}>
                    <td>{p.code}</td>
                    <td>{p.name}</td>
                    <td>{p.priceInrMonthly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {tab === 'network' && (
        <>
          <div className="ao-row" style={{ marginBottom: 12 }}>
            <button className="ao-btn" onClick={() => void addCityCluster()}>
              Add Mysuru expansion cluster
            </button>
          </div>
          <section className="ao-card">
            <h3>Cities / clusters</h3>
            <pre className="ao-muted">{JSON.stringify(cities, null, 2)}</pre>
          </section>
          <section className="ao-card">
            <h3>Partners / clinic approvals</h3>
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>City</th>
                  <th>Status</th>
                  <th>Quality</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.type}</td>
                    <td>{p.city}</td>
                    <td>
                      <span className="ao-pill">{p.status ?? (p.isActive ? 'ACTIVE' : '—')}</span>
                    </td>
                    <td>{p.qualityScore}</td>
                    <td>
                      {p.type === 'CLINIC' && p.status !== 'ACTIVE' && (
                        <button
                          className="ao-btn sm"
                          onClick={() => void setPartnerStatus(p.id, 'ACTIVE')}
                        >
                          Approve
                        </button>
                      )}
                      {p.type === 'CLINIC' && p.status === 'ACTIVE' && (
                        <button
                          className="ao-btn secondary sm"
                          onClick={() => void setPartnerStatus(p.id, 'SUSPENDED')}
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="ao-card">
            <h3>Register staff</h3>
            <input
              className="ao-input"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Name"
            />
            <input
              className="ao-input"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="Email"
            />
            <button className="ao-btn" onClick={() => void registerStaff()}>
              Create nurse account
            </button>
          </section>
        </>
      )}

      {tab === 'licenses' && (
        <>
          <section className="ao-card">
            <h3>Verification steps</h3>
            <p className="ao-muted">{licenseMeta?.note}</p>
            <ol className="ao-muted">
              {(licenseMeta?.steps ?? []).map((s) => (
                <li key={s.id} style={{ marginBottom: 6 }}>
                  <strong>{s.title}</strong> — {s.detail}
                </li>
              ))}
            </ol>
            <p className="ao-muted">
              Registries:{' '}
              {(licenseMeta?.registries ?? []).map((r) => (
                <a
                  key={r.url}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginRight: 12 }}
                >
                  {r.name}
                </a>
              ))}
            </p>
          </section>
          <section className="ao-card">
            <h3>License review queue</h3>
            {licenseQueue.length === 0 && (
              <p className="ao-empty">No doctors awaiting review.</p>
            )}
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Clinic</th>
                  <th>Reg / council</th>
                  <th>Status</th>
                  <th>Certificate</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {licenseQueue.map((d) => (
                  <tr key={d.id}>
                    <td>
                      {d.user.name}
                      <div className="ao-muted">{d.specialty}</div>
                    </td>
                    <td>
                      {d.partner?.name ?? '—'}
                      <div className="ao-muted">{d.partner?.city}</div>
                    </td>
                    <td>
                      {d.registrationNo}
                      <div className="ao-muted">
                        {d.councilName ?? '—'}
                        {d.nmrId ? ` · NMR ${d.nmrId}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="ao-pill">{d.licenseStatus}</span>
                    </td>
                    <td>{d.certificateFileName ?? '—'}</td>
                    <td>
                      <div className="ao-row">
                        {d.licenseStatus === 'PENDING_REVIEW' && (
                          <>
                            <button
                              className="ao-btn sm"
                              onClick={() => void reviewLicense(d.id, 'VERIFIED')}
                            >
                              Verify (NMR check)
                            </button>
                            <button
                              className="ao-btn secondary sm"
                              onClick={() =>
                                void reviewLicense(
                                  d.id,
                                  'REJECTED',
                                  'Name/registration mismatch on council lookup',
                                )
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {d.licenseStatus === 'VERIFIED' && (
                          <button
                            className="ao-btn secondary sm"
                            onClick={() =>
                              void reviewLicense(
                                d.id,
                                'SUSPENDED',
                                'Suspended pending investigation',
                              )
                            }
                          >
                            Suspend
                          </button>
                        )}
                        {(d.licenseStatus === 'REJECTED' ||
                          d.licenseStatus === 'UNVERIFIED') && (
                          <span className="ao-muted">Awaiting clinic resubmit</span>
                        )}
                      </div>
                      {(d.licenseEvents ?? []).slice(0, 2).map((ev, i) => (
                        <div key={i} className="ao-muted">
                          {ev.action} → {ev.toStatus}
                          {ev.notes ? `: ${ev.notes}` : ''}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {tab === 'billing' && (
        <>
          <div className="ao-row" style={{ marginBottom: 12 }}>
            <button className="ao-btn" onClick={() => void runSettlements()}>
              Run partner settlements
            </button>
          </div>
          <section className="ao-card">
            <h3>Settlements</h3>
            <pre className="ao-muted">{JSON.stringify(settlements, null, 2)}</pre>
          </section>
        </>
      )}

      {tab === 'compliance' && (
        <>
          <div className="ao-row" style={{ marginBottom: 12 }}>
            <button className="ao-btn secondary" onClick={() => void drDrill()}>
              Record DR drill
            </button>
          </div>
          <div className="ao-grid">
            <section className="ao-card">
              <h3>Backup / DR</h3>
              <pre className="ao-muted">{JSON.stringify(backup, null, 2)}</pre>
            </section>
            <section className="ao-card">
              <h3>PHI audit (latest)</h3>
              <table className="ao-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Action</th>
                    <th>Resource</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((a, i) => (
                    <tr key={`${a.createdAt}-${i}`}>
                      <td>{new Date(a.createdAt).toLocaleString()}</td>
                      <td>{a.action}</td>
                      <td>{a.resource}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </Shell>
  );
}
