import { FormEvent, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Shell, api, setToken, getToken, logout, apiBase } from '@aarogyaone/ui';

type Tab = 'queue' | 'home-nurse' | 'caseload' | 'protocols';

type HomeVisit = {
  id: string;
  serviceType: string;
  status: string;
  reason: string;
  addressLine: string;
  city: string;
  locality?: string | null;
  preferredAt?: string;
  coveredByPlan?: boolean;
  copayInr?: number;
  treatmentNotes?: string | null;
  member: { user: { name: string; phone?: string } };
  nurse?: { id: string; name: string } | null;
};

type QueueItem = {
  id: string;
  tier: string;
  chiefComplaint: string;
  aiSuggested: boolean;
  aiSuggestionTier?: string;
  status: string;
  member: { user: { name: string; phone?: string } };
};

type Task = {
  id: string;
  title: string;
  status: string;
  dueAt?: string;
  member?: { user: { name: string } };
  carePlan?: { protocolCode: string };
};

type Protocol = { code: string; goals?: Record<string, string>; tasks?: string[] };

export default function App() {
  const [email, setEmail] = useState('care@aarogyaone.in');
  const [password, setPassword] = useState('password123');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('queue');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [caseload, setCaseload] = useState<Task[]>([]);
  const [protocols, setProtocols] = useState<Protocol[]>([]);
  const [homeVisits, setHomeVisits] = useState<HomeVisit[]>([]);
  const [treatNotes, setTreatNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [live, setLive] = useState(false);

  async function refresh() {
    setError('');
    setQueue(await api('/triage/queue'));
    setCaseload(await api('/care-programs/caseload'));
    setProtocols(await api('/care-programs/protocols'));
    setHomeVisits(await api('/home-nursing/queue').catch(() => []));
  }

  useEffect(() => {
    if (!authed) return;
    void refresh().catch((e) => setError(String((e as Error).message)));
    const socket = io(`${apiBase()}/care`, {
      transports: ['websocket'],
      auth: { token: getToken() },
    });
    socket.on('connect', () => setLive(true));
    socket.on('disconnect', () => setLive(false));
    socket.on('queue:update', () => {
      void refresh();
    });
    return () => {
      socket.disconnect();
    };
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

  async function override(id: string, tier: string) {
    await api(`/triage/${id}/override`, {
      method: 'POST',
      body: JSON.stringify({ humanOverrideTier: tier }),
    });
    setMessage(`Override → ${tier}`);
    await refresh();
  }

  async function assignSelf(id: string) {
    const me = await api<{ id: string }>('/identity/me');
    await api(`/triage/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assigneeId: me.id }),
    });
    setMessage('Assigned to you');
    await refresh();
  }

  async function completeTask(id: string) {
    await api(`/care-programs/tasks/${id}/complete`, { method: 'POST' });
    setMessage('Task completed');
    await refresh();
  }

  async function nurseAction(
    id: string,
    action: 'claim' | 'en-route' | 'arrive' | 'start-treatment' | 'complete',
  ) {
    const body =
      action === 'start-treatment' || action === 'complete'
        ? {
            treatmentNotes: treatNotes[id] || 'Home nursing care delivered',
            vitalsJson:
              action === 'complete'
                ? { bp_systolic: '128', bp_diastolic: '78', heart_rate: '72' }
                : undefined,
          }
        : undefined;
    await api(`/home-nursing/${id}/${action}`, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
    setMessage(`Home visit → ${action}`);
    await refresh();
  }

  if (!authed) {
    return (
      <Shell appId="care" title="Care Console" subtitle="Nurses & care managers">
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
          <p className="ao-muted">Demo: care@aarogyaone.in / password123</p>
          <button className="ao-btn" type="submit">
            Sign in
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  return (
    <Shell appId="care"
      wide
      title="Care control"
      subtitle={`Triage · home nursing · caseloads · ${live ? 'live socket' : 'reconnecting'}`}
      actions={
        <>
          <span className="ao-pill">{live ? 'LIVE' : 'OFFLINE'}</span>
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

      <div className="ao-stats">
        <div className="ao-stat">
          <strong>{queue.length}</strong>
          <span>Open triage</span>
        </div>
        <div className="ao-stat">
          <strong>{homeVisits.filter((v) => v.status === 'REQUESTED').length}</strong>
          <span>Home nurse queue</span>
        </div>
        <div className="ao-stat">
          <strong>{caseload.filter((t) => t.status === 'OPEN').length}</strong>
          <span>Open tasks</span>
        </div>
        <div className="ao-stat">
          <strong>{protocols.length}</strong>
          <span>Protocols</span>
        </div>
      </div>

      <div className="ao-tabs">
        {(
          [
            ['queue', 'Triage queue'],
            ['home-nurse', 'Home nursing'],
            ['caseload', 'My caseload'],
            ['protocols', 'Protocols'],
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

      {tab === 'queue' && (
        <section className="ao-card">
          <h3>Open triage queue</h3>
          {queue.length === 0 && <p className="ao-empty">Queue clear — waiting for members.</p>}
          <table className="ao-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Complaint</th>
                <th>Tier</th>
                <th>AI</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((q) => (
                <tr key={q.id}>
                  <td>
                    {q.member.user.name}
                    <div className="ao-muted">{q.member.user.phone}</div>
                  </td>
                  <td>{q.chiefComplaint}</td>
                  <td>
                    <span className="ao-pill">{q.tier}</span>
                  </td>
                  <td>{q.aiSuggested ? q.aiSuggestionTier ?? 'suggested' : '—'}</td>
                  <td>
                    <div className="ao-row">
                      <button className="ao-btn sm" onClick={() => void override(q.id, 'GP_TELE')}>
                        GP tele
                      </button>
                      <button
                        className="ao-btn secondary sm"
                        onClick={() => void override(q.id, 'NURSE')}
                      >
                        Nurse
                      </button>
                      <button
                        className="ao-btn secondary sm"
                        onClick={() => void assignSelf(q.id)}
                      >
                        Assign me
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'home-nurse' && (
        <section className="ao-card">
          <h3>Home nurse visits</h3>
          <p className="ao-muted">
            Claim a visit, mark en route → arrived → treat → complete. Demo nurse:{' '}
            nurse@aarogyaone.in
          </p>
          {homeVisits.length === 0 && (
            <p className="ao-empty">No open home visits — waiting for member requests.</p>
          )}
          <table className="ao-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Service</th>
                <th>Address</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {homeVisits.map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.member.user.name}
                    <div className="ao-muted">{v.member.user.phone}</div>
                    <div className="ao-muted">{v.reason}</div>
                  </td>
                  <td>
                    {v.serviceType.replace(/_/g, ' ')}
                    <div className="ao-muted">
                      {v.coveredByPlan ? 'Plan covered' : `₹${v.copayInr ?? 0}`}
                    </div>
                  </td>
                  <td>
                    {v.addressLine}
                    <div className="ao-muted">
                      {v.locality ? `${v.locality}, ` : ''}
                      {v.city}
                      {v.preferredAt
                        ? ` · ${new Date(v.preferredAt).toLocaleString()}`
                        : ''}
                    </div>
                    {v.nurse && (
                      <div className="ao-muted">Nurse: {v.nurse.name}</div>
                    )}
                  </td>
                  <td>
                    <span className="ao-pill">{v.status}</span>
                  </td>
                  <td>
                    <div className="ao-stack">
                      {(v.status === 'IN_TREATMENT' || v.status === 'ARRIVED') && (
                        <input
                          className="ao-input"
                          placeholder="Treatment notes"
                          value={treatNotes[v.id] ?? ''}
                          onChange={(e) =>
                            setTreatNotes((m) => ({ ...m, [v.id]: e.target.value }))
                          }
                        />
                      )}
                      <div className="ao-row">
                        {v.status === 'REQUESTED' && (
                          <button
                            className="ao-btn sm"
                            onClick={() => void nurseAction(v.id, 'claim')}
                          >
                            Claim
                          </button>
                        )}
                        {v.status === 'ASSIGNED' && (
                          <button
                            className="ao-btn sm"
                            onClick={() => void nurseAction(v.id, 'en-route')}
                          >
                            En route
                          </button>
                        )}
                        {v.status === 'EN_ROUTE' && (
                          <button
                            className="ao-btn sm"
                            onClick={() => void nurseAction(v.id, 'arrive')}
                          >
                            Arrived
                          </button>
                        )}
                        {v.status === 'ARRIVED' && (
                          <button
                            className="ao-btn sm"
                            onClick={() => void nurseAction(v.id, 'start-treatment')}
                          >
                            Start treatment
                          </button>
                        )}
                        {v.status === 'IN_TREATMENT' && (
                          <button
                            className="ao-btn sm"
                            onClick={() => void nurseAction(v.id, 'complete')}
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'caseload' && (
        <section className="ao-card">
          <h3>Assigned care tasks</h3>
          {caseload.length === 0 && <p className="ao-empty">No tasks on your caseload.</p>}
          <table className="ao-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Protocol</th>
                <th>Task</th>
                <th>Due</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {caseload.map((t) => (
                <tr key={t.id}>
                  <td>{t.member?.user?.name ?? '—'}</td>
                  <td>{t.carePlan?.protocolCode ?? '—'}</td>
                  <td>{t.title}</td>
                  <td>{t.dueAt ? new Date(t.dueAt).toLocaleDateString() : '—'}</td>
                  <td>
                    <span className="ao-pill">{t.status}</span>
                  </td>
                  <td>
                    {t.status === 'OPEN' && (
                      <button className="ao-btn sm" onClick={() => void completeTask(t.id)}>
                        Complete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'protocols' && (
        <div className="ao-grid">
          {protocols.map((p) => (
            <section key={p.code} className="ao-card">
              <h3>{p.code}</h3>
              {p.goals && (
                <ul className="ao-muted">
                  {Object.entries(p.goals).map(([k, v]) => (
                    <li key={k}>
                      {k}: {v}
                    </li>
                  ))}
                </ul>
              )}
              {p.tasks && (
                <>
                  <h4>Default tasks</h4>
                  <ol>
                    {p.tasks.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ol>
                </>
              )}
            </section>
          ))}
        </div>
      )}
    </Shell>
  );
}
