import { FormEvent, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

type Partner = {
  id: string;
  name: string;
  type: string;
  qualityScore: number;
  exclusivity?: string;
  city?: string;
};

type Order = {
  id: string;
  status: string;
  tests?: string[];
  member?: { user: { name: string } };
  medicationRequest?: { drugName: string; dose?: string | null };
  createdAt?: string;
};

type Settlement = {
  id: string;
  partnerId: string;
  amountInr: number;
  status: string;
  periodStart: string;
  periodEnd: string;
};

export default function App() {
  const [email, setEmail] = useState('lab@metro.in');
  const [password, setPassword] = useState('password123');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [partners, setPartners] = useState<Partner[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadOrders(id: string, list: Partner[]) {
    const partner = list.find((p) => p.id === id) ?? list[0];
    if (!partner) return;
    if (partner.type === 'LAB') {
      setOrders(await api(`/diagnostics/partner/${partner.id}`));
    } else if (partner.type === 'PHARMACY') {
      setOrders(await api(`/pharmacy/partner/${partner.id}`));
    } else {
      setOrders([]);
      setMessage('Clinic partners manage slots via clinician app');
    }
  }

  async function loadSettlements() {
    try {
      const all = await api<Settlement[]>('/billing/settlements');
      setSettlements(
        partnerId ? all.filter((s) => s.partnerId === partnerId) : all,
      );
    } catch {
      setSettlements([]);
    }
  }

  useEffect(() => {
    if (!authed) return;
    (async () => {
      try {
        const me = await api<{ partnerId?: string; role: string }>('/identity/me');
        const list = await api<Partner[]>('/network/partners');
        setPartners(list);
        const preferred =
          list.find((p) => p.id === me.partnerId)?.id ?? list[0]?.id ?? '';
        setPartnerId(preferred);
        if (preferred) await loadOrders(preferred, list);
        await loadSettlements();
      } catch (e) {
        setError(String((e as Error).message));
      }
    })();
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

  async function updateStatus(orderId: string, status: string) {
    const partner = partners.find((p) => p.id === partnerId);
    if (!partner) return;
    const path =
      partner.type === 'LAB'
        ? `/diagnostics/orders/${orderId}/status`
        : `/pharmacy/orders/${orderId}/status`;
    await api(path, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setMessage(`Order marked ${status}`);
    await loadOrders(partnerId, partners);
  }

  const partner = partners.find((p) => p.id === partnerId);

  if (!authed) {
    return (
      <Shell appId="partner" title="Partner Portal" subtitle="Clinics · labs · pharmacies">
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
          <p className="ao-muted">lab@metro.in or rx@generics.in · password123</p>
          <button className="ao-btn" type="submit">
            Sign in
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  return (
    <Shell appId="partner"
      wide
      title="Network operations"
      subtitle={
        partner
          ? `${partner.name} · ${partner.type} · Q${partner.qualityScore}`
          : 'Orders · status · settlements'
      }
      actions={
        <button
          className="ao-btn secondary"
          onClick={() => {
            logout();
            setAuthed(false);
          }}
        >
          Sign out
        </button>
      }
    >
      {error && <p className="ao-error">{error}</p>}
      {message && <p className="ao-ok">{message}</p>}

      <div className="ao-stats">
        <div className="ao-stat">
          <strong>{orders.length}</strong>
          <span>Orders</span>
        </div>
        <div className="ao-stat">
          <strong>{partner?.qualityScore ?? '—'}</strong>
          <span>Quality score</span>
        </div>
        <div className="ao-stat">
          <strong>{settlements.length}</strong>
          <span>Settlements</span>
        </div>
      </div>

      <section className="ao-card">
        <label className="ao-label">Partner site</label>
        <select
          className="ao-select"
          value={partnerId}
          onChange={(e) => {
            setPartnerId(e.target.value);
            void loadOrders(e.target.value, partners);
          }}
        >
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.type}) · {p.city} · Q{p.qualityScore}
            </option>
          ))}
        </select>

        <h3>Incoming orders</h3>
        {orders.length === 0 ? (
          <p className="ao-empty">No open orders for this partner.</p>
        ) : (
          <table className="ao-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Detail</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.member?.user?.name ?? '—'}</td>
                  <td>
                    {o.tests?.join(', ') ??
                      `${o.medicationRequest?.drugName ?? 'Rx'} ${
                        o.medicationRequest?.dose ?? ''
                      }`}
                  </td>
                  <td>
                    <span className="ao-pill">{o.status}</span>
                  </td>
                  <td>
                    <div className="ao-row">
                      {o.status !== 'ACCEPTED' && o.status !== 'FULFILLED' && (
                        <button
                          className="ao-btn secondary sm"
                          onClick={() => void updateStatus(o.id, 'ACCEPTED')}
                        >
                          Accept
                        </button>
                      )}
                      {o.status !== 'FULFILLED' && (
                        <button
                          className="ao-btn sm"
                          onClick={() => void updateStatus(o.id, 'FULFILLED')}
                        >
                          Fulfill
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="ao-card">
        <div className="ao-row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Settlements</h3>
          <button className="ao-btn secondary sm" onClick={() => void loadSettlements()}>
            Refresh
          </button>
        </div>
        {settlements.length === 0 ? (
          <p className="ao-empty">No settlement runs yet — ops can run from Admin.</p>
        ) : (
          <table className="ao-table">
            <thead>
              <tr>
                <th>Period</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {settlements.map((s) => (
                <tr key={s.id}>
                  <td>
                    {new Date(s.periodStart).toLocaleDateString()} –{' '}
                    {new Date(s.periodEnd).toLocaleDateString()}
                  </td>
                  <td>₹{s.amountInr.toLocaleString('en-IN')}</td>
                  <td>
                    <span className="ao-pill">{s.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Shell>
  );
}
