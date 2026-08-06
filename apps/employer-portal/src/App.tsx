import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

type Tab = 'overview' | 'roster' | 'invoices' | 'utilization' | 'eligibility';

type Employer = {
  id: string;
  name: string;
  city: string;
  pePmInr: number;
  gstin?: string | null;
  contractStart?: string | null;
  ssoEnabled?: boolean;
  _count?: { rosterRows: number; invoices: number; members: number };
};

type RosterRow = {
  id: string;
  employeeId: string;
  name: string;
  phone: string;
  email?: string | null;
  eligible: boolean;
};

type Invoice = {
  id: string;
  periodStart: string;
  periodEnd: string;
  seatCount: number;
  amountInr: number;
  status: string;
  createdAt: string;
};

type Utilization = {
  memberCount: number;
  eventCount: number;
  totalCostInr: number;
  byKind: Record<string, number>;
  events: { kind: string; costInr: number; createdAt: string }[];
};

export default function App() {
  const [email, setEmail] = useState('hr@acme.in');
  const [password, setPassword] = useState('password123');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('overview');
  const [employers, setEmployers] = useState<Employer[]>([]);
  const [employerId, setEmployerId] = useState('seed-employer-acme');
  const [detail, setDetail] = useState<Employer | null>(null);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [util, setUtil] = useState<Utilization | null>(null);
  const [csv, setCsv] = useState(
    'E002,Meera Shah,+919900000002,meera@acme.in\nE003,Asha Patel,+919900000003,asha@acme.in',
  );
  const [eligPhone, setEligPhone] = useState('+919900000001');
  const [eligibility, setEligibility] = useState<{
    eligible: boolean;
    employer?: { name: string } | null;
    roster?: RosterRow | null;
  } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async (id: string) => {
    setError('');
    const [d, r, inv, u] = await Promise.all([
      api<Employer>(`/employer/${id}`),
      api<RosterRow[]>(`/employer/${id}/roster`),
      api<Invoice[]>(`/employer/${id}/invoices`),
      api<Utilization>(`/employer/${id}/utilization`),
    ]);
    setDetail(d);
    setRoster(r);
    setInvoices(inv);
    setUtil(u);
  }, []);

  useEffect(() => {
    if (!authed) return;
    (async () => {
      try {
        const list = await api<Employer[]>('/employer');
        setEmployers(list);
        const id = list[0]?.id ?? employerId;
        setEmployerId(id);
        if (id) await loadAll(id);
      } catch (e) {
        setError(String((e as Error).message));
      }
    })();
  }, [authed, loadAll]);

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

  async function importCsv() {
    setError('');
    setMessage('');
    try {
      const rows = csv
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [employeeId, name, phone, emailAddr] = line
            .split(',')
            .map((s) => s.trim());
          return { employeeId, name, phone, email: emailAddr };
        });
      const res = await api<{ imported: number }>(`/employer/${employerId}/roster`, {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setMessage(`Imported ${res.imported} roster row(s)`);
      await loadAll(employerId);
      setTab('roster');
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  async function toggleEligible(row: RosterRow) {
    await api(`/employer/${employerId}/roster/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ eligible: !row.eligible }),
    });
    await loadAll(employerId);
  }

  async function issueInvoice() {
    setError('');
    setMessage('');
    const start = new Date();
    start.setDate(1);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);
    try {
      const inv = await api<Invoice>(`/employer/${employerId}/invoices`, {
        method: 'POST',
        body: JSON.stringify({
          periodStart: start.toISOString(),
          periodEnd: end.toISOString(),
        }),
      });
      setMessage(`Invoice issued · ₹${inv.amountInr} for ${inv.seatCount} seats`);
      await loadAll(employerId);
      setTab('invoices');
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  if (!authed) {
    return (
      <Shell appId="employer" title="Employer Portal" subtitle="PEPM · roster · utilization">
        <form className="ao-card" onSubmit={login}>
          <p className="ao-muted">HR / benefits admin for employer pilots</p>
          <label className="ao-label">Email</label>
          <input className="ao-input" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="ao-label">Password</label>
          <input
            className="ao-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="ao-muted">Demo: hr@acme.in / password123</p>
          <button className="ao-btn" type="submit">
            Sign in
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  const eligibleCount = roster.filter((r) => r.eligible).length;

  return (
    <Shell appId="employer"
      wide
      title="Benefits admin"
      subtitle={detail ? `${detail.name} · ${detail.city}` : 'B2B2C employer tooling'}
      actions={
        <>
          <select
            className="ao-select"
            style={{ margin: 0, width: 'auto', minWidth: 180 }}
            value={employerId}
            onChange={(e) => {
              setEmployerId(e.target.value);
              void loadAll(e.target.value);
            }}
          >
            {employers.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>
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

      <div className="ao-tabs" role="tablist">
        {(
          [
            ['overview', 'Overview'],
            ['roster', 'Roster'],
            ['invoices', 'Invoices'],
            ['utilization', 'Utilization'],
            ['eligibility', 'Eligibility'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={`ao-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="ao-stats">
            <div className="ao-stat">
              <strong>₹{detail?.pePmInr ?? '—'}</strong>
              <span>PEPM rate</span>
            </div>
            <div className="ao-stat">
              <strong>{eligibleCount}</strong>
              <span>Eligible seats</span>
            </div>
            <div className="ao-stat">
              <strong>{detail?._count?.members ?? 0}</strong>
              <span>Linked members</span>
            </div>
            <div className="ao-stat">
              <strong>{invoices.length}</strong>
              <span>Invoices</span>
            </div>
            <div className="ao-stat">
              <strong>₹{util?.totalCostInr ?? 0}</strong>
              <span>Util. cost (demo)</span>
            </div>
          </div>
          <section className="ao-card">
            <h3>Contract</h3>
            <div className="ao-stack ao-muted">
              <div>GSTIN: {detail?.gstin ?? '—'}</div>
              <div>
                Contract start:{' '}
                {detail?.contractStart
                  ? new Date(detail.contractStart).toLocaleDateString()
                  : '—'}
              </div>
              <div>SSO: {detail?.ssoEnabled ? 'Enabled' : 'Off (CSV roster)'}</div>
            </div>
            <div className="ao-row" style={{ marginTop: '1rem' }}>
              <button className="ao-btn" onClick={issueInvoice}>
                Issue this month’s PEPM invoice
              </button>
              <button className="ao-btn secondary" onClick={() => setTab('roster')}>
                Manage roster
              </button>
            </div>
          </section>
        </>
      )}

      {tab === 'roster' && (
        <>
          <section className="ao-card">
            <h3>Employee roster</h3>
            {roster.length === 0 ? (
              <p className="ao-empty">No roster rows yet — import CSV below.</p>
            ) : (
              <table className="ao-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Eligible</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {roster.map((row) => (
                    <tr key={row.id}>
                      <td>{row.employeeId}</td>
                      <td>{row.name}</td>
                      <td>{row.phone}</td>
                      <td>{row.email ?? '—'}</td>
                      <td>
                        <span className="ao-pill">
                          {row.eligible ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td>
                        <button
                          className="ao-btn secondary sm"
                          onClick={() => void toggleEligible(row)}
                        >
                          {row.eligible ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className="ao-card">
            <h3>CSV import</h3>
            <p className="ao-muted">employeeId,name,phone,email — one row per line</p>
            <textarea
              className="ao-textarea"
              rows={4}
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
            />
            <button className="ao-btn" onClick={() => void importCsv()}>
              Import rows
            </button>
          </section>
        </>
      )}

      {tab === 'invoices' && (
        <section className="ao-card">
          <div className="ao-row" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0 }}>PEPM invoices</h3>
            <button className="ao-btn" onClick={issueInvoice}>
              Issue invoice
            </button>
          </div>
          {invoices.length === 0 ? (
            <p className="ao-empty">No invoices yet.</p>
          ) : (
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Seats</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Issued</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      {new Date(inv.periodStart).toLocaleDateString()} –{' '}
                      {new Date(inv.periodEnd).toLocaleDateString()}
                    </td>
                    <td>{inv.seatCount}</td>
                    <td>₹{inv.amountInr.toLocaleString('en-IN')}</td>
                    <td>
                      <span className="ao-pill">{inv.status}</span>
                    </td>
                    <td>{new Date(inv.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {tab === 'utilization' && (
        <section className="ao-card">
          <h3>Utilization report</h3>
          <div className="ao-stats">
            <div className="ao-stat">
              <strong>{util?.memberCount ?? 0}</strong>
              <span>Members</span>
            </div>
            <div className="ao-stat">
              <strong>{util?.eventCount ?? 0}</strong>
              <span>Events</span>
            </div>
            <div className="ao-stat">
              <strong>₹{util?.totalCostInr ?? 0}</strong>
              <span>Total cost</span>
            </div>
          </div>
          <h4>By kind</h4>
          {util && Object.keys(util.byKind).length > 0 ? (
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Kind</th>
                  <th>Count</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(util.byKind).map(([kind, count]) => (
                  <tr key={kind}>
                    <td>{kind}</td>
                    <td>{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="ao-empty">No utilization events yet.</p>
          )}
          <button
            className="ao-btn secondary"
            style={{ marginTop: '1rem' }}
            onClick={() => void loadAll(employerId)}
          >
            Refresh
          </button>
        </section>
      )}

      {tab === 'eligibility' && (
        <section className="ao-card">
          <h3>Eligibility check</h3>
          <p className="ao-muted">
            Used at member intake to confirm employer roster coverage.
          </p>
          <label className="ao-label">Phone</label>
          <input
            className="ao-input"
            value={eligPhone}
            onChange={(e) => setEligPhone(e.target.value)}
          />
          <button
            className="ao-btn"
            onClick={async () => {
              setEligibility(
                await api(
                  `/employer/eligibility?phone=${encodeURIComponent(eligPhone)}`,
                ),
              );
            }}
          >
            Check eligibility
          </button>
          {eligibility && (
            <div style={{ marginTop: '1rem' }}>
              <span className="ao-pill">
                {eligibility.eligible ? 'Eligible' : 'Not eligible'}
              </span>
              {eligibility.employer && (
                <p className="ao-muted">Employer: {eligibility.employer.name}</p>
              )}
              {eligibility.roster && (
                <p className="ao-muted">
                  Roster: {eligibility.roster.name} ({eligibility.roster.employeeId})
                </p>
              )}
            </div>
          )}
        </section>
      )}
    </Shell>
  );
}
