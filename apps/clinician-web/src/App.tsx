import { FormEvent, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

type Appt = {
  id: string;
  startsAt: string;
  status: string;
  member: { user: { name: string; id: string }; id: string };
};

export default function App() {
  const [email, setEmail] = useState('doctor@aarogyaone.in');
  const [password, setPassword] = useState('password123');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [schedule, setSchedule] = useState<Appt[]>([]);
  const [selected, setSelected] = useState<Appt | null>(null);
  const [subjective, setSubjective] = useState('Fever and cough × 2 days');
  const [assessment, setAssessment] = useState(
    'Viral upper respiratory infection likely.',
  );
  const [plan, setPlan] = useState('Supportive care, follow up in 48h');
  const [drug, setDrug] = useState('Paracetamol');
  const [video, setVideo] = useState<unknown>(null);
  const [timeline, setTimeline] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadSchedule() {
    setSchedule(await api('/scheduling/clinician'));
  }

  useEffect(() => {
    if (authed) void loadSchedule().catch((e) => setError(String(e.message)));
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

  async function addSlots() {
    const slots = [];
    const base = new Date(Date.now() + 3600_000);
    for (let i = 0; i < 3; i++) {
      const startsAt = new Date(base.getTime() + i * 30 * 60_000);
      const endsAt = new Date(startsAt.getTime() + 20 * 60_000);
      slots.push({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() });
    }
    await api('/scheduling/slots', {
      method: 'POST',
      body: JSON.stringify({ slots }),
    });
    setMessage('Added 3 slots starting in ~1 hour');
  }

  async function joinVideo(id: string) {
    setVideo(await api(`/scheduling/appointments/${id}/video-token`));
  }

  async function markNoShow(id: string) {
    await api(`/scheduling/appointments/${id}/no-show`, { method: 'POST' });
    setMessage('Marked no-show');
    await loadSchedule();
  }

  async function loadMemberTimeline(userId: string) {
    setTimeline(await api(`/clinical/timeline?userId=${userId}`));
  }

  async function completeEncounter() {
    if (!selected) return;
    try {
      const encounter = await api<{ id: string }>('/clinical/encounters', {
        method: 'POST',
        body: JSON.stringify({
          appointmentId: selected.id,
          soapSubjective: subjective,
          soapAssessment: assessment,
          soapPlan: plan,
          protocolChecklist: { vitalsReviewed: true, redFlagsChecked: true },
          medications: [
            { drugName: drug, dose: '500mg', frequency: 'TID', durationDays: 3 },
          ],
        }),
      });
      try {
        await api('/diagnostics/orders', {
          method: 'POST',
          body: JSON.stringify({
            tests: ['CBC'],
            encounterId: encounter.id,
            city: 'Bengaluru',
          }),
        });
        setMessage('Encounter saved · eRx + opportunistic lab order created');
      } catch {
        setMessage('Encounter saved · eRx created (lab order failed)');
      }
      await loadSchedule();
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  if (!authed) {
    return (
      <Shell appId="clinician" title="Clinician" subtitle="Panel doctors · teleconsult workspace">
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
          <p className="ao-muted">Demo: doctor@aarogyaone.in / password123</p>
          <button className="ao-btn" type="submit">
            Sign in
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  return (
    <Shell appId="clinician"
      wide
      title="Consult workspace"
      subtitle="Slots · teleconsult · SOAP + eRx"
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
      <div className="ao-banner">
        Video uses an Agora-compatible token stub — wire real SDK before production.
      </div>

      <div className="ao-grid">
        <section className="ao-card">
          <h3>Availability & schedule</h3>
          <div className="ao-row">
            <button className="ao-btn" onClick={() => void addSlots()}>
              Add 3 slots
            </button>
            <button className="ao-btn secondary" onClick={() => void loadSchedule()}>
              Refresh
            </button>
          </div>
          {schedule.length === 0 && (
            <p className="ao-empty">No appointments — publish slots for members to book.</p>
          )}
          {schedule.map((a) => (
            <div
              key={a.id}
              className="ao-card"
              style={{
                marginTop: 8,
                borderColor: selected?.id === a.id ? 'var(--ao-teal)' : undefined,
              }}
            >
              <div className="ao-row">
                <strong>{a.member.user.name}</strong>
                <span className="ao-pill">{a.status}</span>
              </div>
              <div className="ao-muted">{new Date(a.startsAt).toLocaleString()}</div>
              <div className="ao-row" style={{ marginTop: 8 }}>
                <button className="ao-btn sm" onClick={() => setSelected(a)}>
                  Open chart
                </button>
                <button className="ao-btn secondary sm" onClick={() => void joinVideo(a.id)}>
                  Video token
                </button>
                {a.status === 'SCHEDULED' && (
                  <button
                    className="ao-btn secondary sm"
                    onClick={() => void markNoShow(a.id)}
                  >
                    No-show
                  </button>
                )}
              </div>
            </div>
          ))}
          {video != null && (
            <pre className="ao-muted">{JSON.stringify(video, null, 2)}</pre>
          )}
        </section>

        <section className="ao-card">
          <h3>Encounter {selected ? `· ${selected.member.user.name}` : ''}</h3>
          {!selected && <p className="ao-muted">Select an appointment from the schedule.</p>}
          {selected && (
            <button
              className="ao-btn secondary sm"
              style={{ marginBottom: 12 }}
              onClick={() => void loadMemberTimeline(selected.member.user.id)}
            >
              Load member timeline
            </button>
          )}
          <label className="ao-label">Subjective</label>
          <textarea
            className="ao-textarea"
            rows={2}
            value={subjective}
            onChange={(e) => setSubjective(e.target.value)}
          />
          <label className="ao-label">Assessment</label>
          <textarea
            className="ao-textarea"
            rows={3}
            value={assessment}
            onChange={(e) => setAssessment(e.target.value)}
          />
          <label className="ao-label">Plan</label>
          <textarea
            className="ao-textarea"
            rows={2}
            value={plan}
            onChange={(e) => setPlan(e.target.value)}
          />
          <label className="ao-label">eRx drug</label>
          <input className="ao-input" value={drug} onChange={(e) => setDrug(e.target.value)} />
          <button className="ao-btn" disabled={!selected} onClick={() => void completeEncounter()}>
            Save note + eRx + lab order
          </button>
          {timeline != null && (
            <pre className="ao-muted" style={{ maxHeight: 200, overflow: 'auto' }}>
              {JSON.stringify(timeline, null, 2)}
            </pre>
          )}
        </section>
      </div>
    </Shell>
  );
}
