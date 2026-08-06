import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

type Mode = 'login' | 'register';
type Tab = 'overview' | 'profile' | 'doctors' | 'slots' | 'appointments' | 'quality';

type Cluster = { id: string; city: string; name: string };

type Partner = {
  id: string;
  name: string;
  city: string;
  status: string;
  address?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  registrationNo?: string | null;
  specialties: string[];
  description?: string | null;
  qualityScore: number;
  exclusivity: string;
  cluster?: { id: string; name: string; city: string } | null;
  operatingHours?: Record<string, string> | null;
  clinicians: {
    id: string;
    specialty: string;
    registrationNo: string;
    qualification?: string | null;
    councilName?: string | null;
    nmrId?: string | null;
    licenseStatus?: string;
    isPanelActive?: boolean;
    certificateFileName?: string | null;
    user: { id: string; name: string; email?: string | null };
  }[];
};

type Dashboard = {
  partner: Partner;
  stats: {
    doctors: number;
    openSlots: number;
    upcomingAppointments: number;
    completedThisMonth: number;
    qualityScore: number;
    settlementCount: number;
  };
  upcoming: {
    id: string;
    startsAt: string;
    status: string;
    member: { user: { name: string; phone?: string | null } };
    clinician?: { name: string } | null;
  }[];
  settlements: {
    id: string;
    amountInr: number;
    status: string;
    periodStart: string;
    periodEnd: string;
  }[];
  auditChecks: { id: string; kind: string; score: number; notes?: string | null; createdAt: string }[];
};

type Slot = {
  id: string;
  startsAt: string;
  endsAt: string;
  isBooked: boolean;
  clinician: { user: { name: string } };
};

type Appointment = {
  id: string;
  startsAt: string;
  status: string;
  member: { user: { name: string; phone?: string | null } };
  clinician?: { name: string } | null;
};

type TalukaOption = { name: string; villages: string[] };
type CityOption = {
  city: string;
  district: string;
  region: string;
  talukas?: TalukaOption[];
};

export default function App() {
  const [mode, setMode] = useState<Mode>('login');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('overview');
  const [email, setEmail] = useState('clinic@east.in');
  const [password, setPassword] = useState('password123');
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Registration form
  const [reg, setReg] = useState({
    clinicName: '',
    city: 'Bengaluru',
    taluka: 'Bengaluru East',
    locality: 'Whitefield',
    address: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    password: '',
    registrationNo: '',
    specialties: 'General Practice',
    description: '',
    clusterId: '',
  });

  // Profile edit
  const [profile, setProfile] = useState({
    name: '',
    address: '',
    contactPhone: '',
    contactEmail: '',
    registrationNo: '',
    specialties: '',
    description: '',
    monFri: '09:00–20:00',
    sat: '09:00–14:00',
    sun: 'Closed',
  });

  // Doctor form
  const [doctor, setDoctor] = useState({
    name: '',
    email: '',
    password: 'password123',
    registrationNo: '',
    specialty: 'General Practice',
  });

  const [licenseForm, setLicenseForm] = useState({
    clinicianId: '',
    registrationNo: '',
    qualification: 'MBBS',
    councilName: 'Karnataka Medical Council',
    nmrId: '',
    fileName: '',
    contentBase64: '',
    mimeType: '',
  });

  const [slotDoctorId, setSlotDoctorId] = useState('');
  const [slotCount, setSlotCount] = useState(4);

  const loadDashboard = useCallback(async () => {
    const d = await api<Dashboard>('/network/clinics/me');
    setDash(d);
    setProfile({
      name: d.partner.name,
      address: d.partner.address ?? '',
      contactPhone: d.partner.contactPhone ?? '',
      contactEmail: d.partner.contactEmail ?? '',
      registrationNo: d.partner.registrationNo ?? '',
      specialties: (d.partner.specialties ?? []).join(', '),
      description: d.partner.description ?? '',
      monFri: d.partner.operatingHours?.mon_fri ?? '09:00–20:00',
      sat: d.partner.operatingHours?.sat ?? '09:00–14:00',
      sun: d.partner.operatingHours?.sun ?? 'Closed',
    });
    const verified =
      d.partner.clinicians.find(
        (c) => c.licenseStatus === 'VERIFIED' && c.isPanelActive,
      ) ?? d.partner.clinicians.find((c) => c.licenseStatus === 'VERIFIED');
    if (verified && !slotDoctorId) {
      setSlotDoctorId(verified.id);
    }
  }, [slotDoctorId]);

  useEffect(() => {
    api<Cluster[]>('/network/clinics/clusters')
      .then(setClusters)
      .catch(() => undefined);
    api<{ cities: CityOption[] }>('/network/clinics/cities')
      .then((r) => setCities(r.cities))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!authed) return;
    void loadDashboard().catch((e) => setError(String((e as Error).message)));
  }, [authed, loadDashboard]);

  useEffect(() => {
    if (!authed || (tab !== 'slots' && tab !== 'appointments')) return;
    (async () => {
      try {
        if (tab === 'slots') setSlots(await api('/network/clinics/me/slots'));
        if (tab === 'appointments') {
          setAppointments(await api('/network/clinics/me/appointments'));
        }
      } catch (e) {
        setError(String((e as Error).message));
      }
    })();
  }, [authed, tab]);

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
      setMode('login');
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function register(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await api<{
        accessToken: string;
        message: string;
        partner: { status: string };
      }>('/network/clinics/register', {
        method: 'POST',
        body: JSON.stringify({
          clinicName: reg.clinicName,
          city: reg.city,
          taluka: reg.taluka || undefined,
          locality: reg.locality || undefined,
          address:
            reg.address ||
            (reg.locality && reg.taluka
              ? `${reg.locality}, ${reg.taluka} Taluk, ${reg.city}`
              : undefined),
          contactName: reg.contactName,
          contactEmail: reg.contactEmail,
          contactPhone: reg.contactPhone,
          password: reg.password,
          registrationNo: reg.registrationNo || undefined,
          specialties: reg.specialties
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          description: reg.description || undefined,
          clusterId: reg.clusterId || undefined,
        }),
      });
      setToken(res.accessToken);
      setMessage(res.message);
      setAuthed(true);
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function saveProfile() {
    setError('');
    setMessage('');
    await api('/network/clinics/me', {
      method: 'PATCH',
      body: JSON.stringify({
        name: profile.name,
        address: profile.address,
        contactPhone: profile.contactPhone,
        contactEmail: profile.contactEmail,
        registrationNo: profile.registrationNo,
        specialties: profile.specialties
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: profile.description,
        operatingHours: {
          mon_fri: profile.monFri,
          sat: profile.sat,
          sun: profile.sun,
        },
      }),
    });
    setMessage('Clinic profile saved');
    await loadDashboard();
  }

  async function addDoctor(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api('/network/clinics/me/doctors', {
        method: 'POST',
        body: JSON.stringify(doctor),
      });
      setMessage(
        `Doctor ${doctor.name} added as UNVERIFIED — submit license certificate for ops review`,
      );
      setDoctor({
        name: '',
        email: '',
        password: 'password123',
        registrationNo: '',
        specialty: 'General Practice',
      });
      await loadDashboard();
      setTab('doctors');
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function onCertFile(file: File | null) {
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
    setLicenseForm((f) => ({
      ...f,
      fileName: file.name,
      contentBase64: btoa(binary),
      mimeType: file.type || 'application/octet-stream',
    }));
  }

  async function submitLicense(e: FormEvent) {
    e.preventDefault();
    if (!licenseForm.clinicianId) {
      setError('Select a doctor to verify');
      return;
    }
    setError('');
    setMessage('');
    try {
      const res = await api<{ message: string }>(
        `/network/clinics/me/doctors/${licenseForm.clinicianId}/license`,
        {
          method: 'POST',
          body: JSON.stringify({
            registrationNo: licenseForm.registrationNo,
            qualification: licenseForm.qualification,
            councilName: licenseForm.councilName,
            nmrId: licenseForm.nmrId || undefined,
            fileName: licenseForm.fileName || undefined,
            contentBase64: licenseForm.contentBase64 || undefined,
            mimeType: licenseForm.mimeType || undefined,
          }),
        },
      );
      setMessage(res.message);
      await loadDashboard();
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function publishSlots() {
    if (!slotDoctorId) {
      setError('Select a panel doctor first');
      return;
    }
    setError('');
    setMessage('');
    const base = new Date();
    base.setHours(10, 0, 0, 0);
    if (base.getTime() < Date.now()) base.setDate(base.getDate() + 1);
    const slotsPayload = Array.from({ length: slotCount }, (_, i) => {
      const startsAt = new Date(base.getTime() + i * 30 * 60 * 1000);
      const endsAt = new Date(startsAt.getTime() + 25 * 60 * 1000);
      return { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
    });
    await api('/network/clinics/me/slots', {
      method: 'POST',
      body: JSON.stringify({
        clinicianProfileId: slotDoctorId,
        slots: slotsPayload,
      }),
    });
    setMessage(`Published ${slotCount} slots`);
    setSlots(await api('/network/clinics/me/slots'));
    await loadDashboard();
  }

  const cityClusters = clusters.filter((c) => c.city === reg.city);
  const selectedCity =
    cities.find((c) => c.city === reg.city) ??
    ({
      city: 'Bengaluru',
      district: 'Bengaluru Urban',
      region: 'Bengaluru',
      talukas: [
        {
          name: 'Bengaluru East',
          villages: ['Whitefield', 'KR Puram', 'Mahadevapura'],
        },
      ],
    } satisfies CityOption);
  const talukas = selectedCity.talukas ?? [];
  const selectedTaluk =
    talukas.find((t) => t.name === reg.taluka) ?? talukas[0];
  const villages = selectedTaluk?.villages ?? [];

  if (!authed) {
    return (
      <Shell appId="clinic"
        wide
        title={mode === 'login' ? 'Clinic portal' : 'Register your clinic'}
        subtitle="Karnataka partner network · panel doctors · in-person capacity"
        actions={
          <button
            className="ao-btn secondary"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
          >
            {mode === 'login' ? 'Register clinic' : 'Back to sign in'}
          </button>
        }
      >
        {mode === 'login' ? (
          <form className="ao-card" onSubmit={login} style={{ maxWidth: 480 }}>
            <p className="ao-muted">
              Sign in to manage your AarogyaOne clinic site, doctors, and slots.
            </p>
            <label className="ao-label">Work email</label>
            <input
              className="ao-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label className="ao-label">Password</label>
            <input
              className="ao-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="ao-muted">Demo: clinic@east.in / password123</p>
            <button className="ao-btn" type="submit">
              Sign in
            </button>
            {error && <p className="ao-error">{error}</p>}
          </form>
        ) : (
          <form className="ao-card" onSubmit={register}>
            <div className="ao-banner">
              New clinics start as <strong>PENDING</strong>. Ops activates your site
              after credential checks — you can still sign in and complete your profile.
            </div>
            <div className="ao-grid">
              <div>
                <label className="ao-label">Clinic name</label>
                <input
                  className="ao-input"
                  required
                  value={reg.clinicName}
                  onChange={(e) => setReg({ ...reg, clinicName: e.target.value })}
                />
                <label className="ao-label">City / district hub</label>
                <select
                  className="ao-select"
                  value={reg.city}
                  onChange={(e) => {
                    const next = cities.find((c) => c.city === e.target.value);
                    const t = next?.talukas?.[0];
                    setReg({
                      ...reg,
                      city: e.target.value,
                      taluka: t?.name ?? '',
                      locality: t?.villages[0] ?? '',
                      clusterId: '',
                    });
                  }}
                >
                  {(cities.length
                    ? cities
                    : [
                        {
                          city: 'Bengaluru',
                          district: 'Bengaluru Urban',
                          region: 'Bengaluru',
                        },
                      ]
                  ).map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} · {c.district}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Taluk</label>
                <select
                  className="ao-select"
                  value={reg.taluka}
                  onChange={(e) => {
                    const t = talukas.find((x) => x.name === e.target.value);
                    const prefer = cityClusters.find(
                      (c) => c.name === `${e.target.value} Taluk`,
                    );
                    setReg({
                      ...reg,
                      taluka: e.target.value,
                      locality: t?.villages[0] ?? '',
                      clusterId: prefer?.id ?? '',
                    });
                  }}
                >
                  {talukas.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Village / locality</label>
                <select
                  className="ao-select"
                  value={reg.locality}
                  onChange={(e) => setReg({ ...reg, locality: e.target.value })}
                >
                  {villages.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Network cluster (optional)</label>
                <select
                  className="ao-select"
                  value={reg.clusterId}
                  onChange={(e) => setReg({ ...reg, clusterId: e.target.value })}
                >
                  <option value="">Auto (prefer taluk)</option>
                  {cityClusters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Address</label>
                <input
                  className="ao-input"
                  value={reg.address}
                  onChange={(e) => setReg({ ...reg, address: e.target.value })}
                />
                <label className="ao-label">Clinical establishment no.</label>
                <input
                  className="ao-input"
                  value={reg.registrationNo}
                  onChange={(e) =>
                    setReg({ ...reg, registrationNo: e.target.value })
                  }
                />
                <label className="ao-label">Specialties (comma-separated)</label>
                <input
                  className="ao-input"
                  value={reg.specialties}
                  onChange={(e) => setReg({ ...reg, specialties: e.target.value })}
                />
              </div>
              <div>
                <label className="ao-label">Admin contact name</label>
                <input
                  className="ao-input"
                  required
                  value={reg.contactName}
                  onChange={(e) => setReg({ ...reg, contactName: e.target.value })}
                />
                <label className="ao-label">Admin email</label>
                <input
                  className="ao-input"
                  type="email"
                  required
                  value={reg.contactEmail}
                  onChange={(e) =>
                    setReg({ ...reg, contactEmail: e.target.value })
                  }
                />
                <label className="ao-label">Phone</label>
                <input
                  className="ao-input"
                  required
                  value={reg.contactPhone}
                  onChange={(e) =>
                    setReg({ ...reg, contactPhone: e.target.value })
                  }
                />
                <label className="ao-label">Password</label>
                <input
                  className="ao-input"
                  type="password"
                  required
                  minLength={6}
                  value={reg.password}
                  onChange={(e) => setReg({ ...reg, password: e.target.value })}
                />
                <label className="ao-label">About the clinic</label>
                <textarea
                  className="ao-textarea"
                  rows={4}
                  value={reg.description}
                  onChange={(e) =>
                    setReg({ ...reg, description: e.target.value })
                  }
                />
              </div>
            </div>
            <button className="ao-btn" type="submit">
              Submit clinic registration
            </button>
            {error && <p className="ao-error">{error}</p>}
          </form>
        )}
      </Shell>
    );
  }

  const p = dash?.partner;

  return (
    <Shell appId="clinic"
      wide
      title={p?.name ?? 'Clinic dashboard'}
      subtitle={
        p
          ? `${p.city}${p.cluster ? ` · ${p.cluster.name}` : ''} · ${p.exclusivity}`
          : 'Partner clinic operations'
      }
      actions={
        <>
          {p && <span className="ao-pill">{p.status}</span>}
          <button
            className="ao-btn secondary"
            onClick={() => {
              logout();
              setAuthed(false);
              setDash(null);
            }}
          >
            Sign out
          </button>
        </>
      }
    >
      {error && <p className="ao-error">{error}</p>}
      {message && <p className="ao-ok">{message}</p>}

      {p?.status === 'PENDING' && (
        <div className="ao-banner">
          Your clinic is awaiting ops approval. Complete your profile and prepare
          doctors — slot publishing unlocks after status becomes ACTIVE.
        </div>
      )}

      <div className="ao-tabs">
        {(
          [
            ['overview', 'Overview'],
            ['profile', 'Clinic profile'],
            ['doctors', 'Doctors'],
            ['slots', 'Slots'],
            ['appointments', 'Appointments'],
            ['quality', 'Quality & pay'],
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

      {tab === 'overview' && dash && (
        <>
          <div className="ao-stats">
            <div className="ao-stat">
              <strong>{dash.stats.doctors}</strong>
              <span>Panel doctors</span>
            </div>
            <div className="ao-stat">
              <strong>{dash.stats.openSlots}</strong>
              <span>Open slots</span>
            </div>
            <div className="ao-stat">
              <strong>{dash.stats.upcomingAppointments}</strong>
              <span>Upcoming visits</span>
            </div>
            <div className="ao-stat">
              <strong>{dash.stats.completedThisMonth}</strong>
              <span>Completed (month)</span>
            </div>
            <div className="ao-stat">
              <strong>{dash.stats.qualityScore}</strong>
              <span>Quality score</span>
            </div>
          </div>
          <div className="ao-grid">
            <section className="ao-card">
              <h3>Site summary</h3>
              <div className="ao-stack ao-muted">
                <div>{p?.address ?? 'Add address in profile'}</div>
                <div>
                  {p?.contactPhone} · {p?.contactEmail}
                </div>
                <div>Reg: {p?.registrationNo ?? '—'}</div>
                <div>
                  Specialties:{' '}
                  {(p?.specialties ?? []).join(', ') || '—'}
                </div>
              </div>
              <div className="ao-row" style={{ marginTop: '1rem' }}>
                <button className="ao-btn" onClick={() => setTab('profile')}>
                  Edit profile
                </button>
                <button className="ao-btn secondary" onClick={() => setTab('doctors')}>
                  Manage doctors
                </button>
              </div>
            </section>
            <section className="ao-card">
              <h3>Upcoming appointments</h3>
              {dash.upcoming.length === 0 && (
                <p className="ao-empty">No upcoming visits yet.</p>
              )}
              {dash.upcoming.slice(0, 6).map((a) => (
                <div key={a.id} className="ao-row" style={{ marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <strong>{a.member.user.name}</strong>
                    <div className="ao-muted">
                      {new Date(a.startsAt).toLocaleString()} ·{' '}
                      {a.clinician?.name ?? 'Doctor'}
                    </div>
                  </div>
                  <span className="ao-pill">{a.status}</span>
                </div>
              ))}
            </section>
          </div>
        </>
      )}

      {tab === 'profile' && (
        <section className="ao-card">
          <h3>Clinic profile</h3>
          <div className="ao-grid">
            <div>
              <label className="ao-label">Name</label>
              <input
                className="ao-input"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
              <label className="ao-label">Address</label>
              <input
                className="ao-input"
                value={profile.address}
                onChange={(e) =>
                  setProfile({ ...profile, address: e.target.value })
                }
              />
              <label className="ao-label">Registration no.</label>
              <input
                className="ao-input"
                value={profile.registrationNo}
                onChange={(e) =>
                  setProfile({ ...profile, registrationNo: e.target.value })
                }
              />
              <label className="ao-label">Specialties</label>
              <input
                className="ao-input"
                value={profile.specialties}
                onChange={(e) =>
                  setProfile({ ...profile, specialties: e.target.value })
                }
              />
            </div>
            <div>
              <label className="ao-label">Contact phone</label>
              <input
                className="ao-input"
                value={profile.contactPhone}
                onChange={(e) =>
                  setProfile({ ...profile, contactPhone: e.target.value })
                }
              />
              <label className="ao-label">Contact email</label>
              <input
                className="ao-input"
                value={profile.contactEmail}
                onChange={(e) =>
                  setProfile({ ...profile, contactEmail: e.target.value })
                }
              />
              <label className="ao-label">Hours Mon–Fri</label>
              <input
                className="ao-input"
                value={profile.monFri}
                onChange={(e) =>
                  setProfile({ ...profile, monFri: e.target.value })
                }
              />
              <label className="ao-label">Hours Sat / Sun</label>
              <div className="ao-row">
                <input
                  className="ao-input"
                  style={{ flex: 1 }}
                  value={profile.sat}
                  onChange={(e) => setProfile({ ...profile, sat: e.target.value })}
                />
                <input
                  className="ao-input"
                  style={{ flex: 1 }}
                  value={profile.sun}
                  onChange={(e) => setProfile({ ...profile, sun: e.target.value })}
                />
              </div>
              <label className="ao-label">Description</label>
              <textarea
                className="ao-textarea"
                rows={3}
                value={profile.description}
                onChange={(e) =>
                  setProfile({ ...profile, description: e.target.value })
                }
              />
            </div>
          </div>
          <button className="ao-btn" onClick={() => void saveProfile()}>
            Save profile
          </button>
        </section>
      )}

      {tab === 'doctors' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Panel doctors · license status</h3>
            <p className="ao-muted">
              Only VERIFIED doctors can publish slots or accept member bookings. Ops
              checks NMC NMR / state council before activation.
            </p>
            {(p?.clinicians?.length ?? 0) === 0 && (
              <p className="ao-empty">No doctors linked yet.</p>
            )}
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Specialty</th>
                  <th>Reg no.</th>
                  <th>License</th>
                  <th>Panel</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {p?.clinicians.map((c) => (
                  <tr key={c.id}>
                    <td>{c.user.name}</td>
                    <td>{c.specialty}</td>
                    <td>{c.registrationNo}</td>
                    <td>
                      <span className="ao-pill">{c.licenseStatus ?? 'UNVERIFIED'}</span>
                    </td>
                    <td>{c.isPanelActive ? 'Active' : 'Off'}</td>
                    <td>
                      {c.licenseStatus !== 'VERIFIED' && c.licenseStatus !== 'SUSPENDED' && (
                        <button
                          type="button"
                          className="ao-btn sm"
                          onClick={() =>
                            setLicenseForm({
                              clinicianId: c.id,
                              registrationNo: c.registrationNo,
                              qualification: c.qualification ?? 'MBBS',
                              councilName:
                                c.councilName ?? 'Karnataka Medical Council',
                              nmrId: c.nmrId ?? '',
                              fileName: '',
                              contentBase64: '',
                              mimeType: '',
                            })
                          }
                        >
                          Submit license
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="ao-card">
            <h3>Submit license for review</h3>
            <p className="ao-muted">
              Upload registration certificate / degree proof. Status becomes
              PENDING_REVIEW until ops verifies against NMR/HPR.
            </p>
            <form onSubmit={submitLicense}>
              <label className="ao-label">Doctor</label>
              <select
                className="ao-select"
                required
                value={licenseForm.clinicianId}
                onChange={(e) => {
                  const c = p?.clinicians.find((x) => x.id === e.target.value);
                  setLicenseForm({
                    ...licenseForm,
                    clinicianId: e.target.value,
                    registrationNo: c?.registrationNo ?? '',
                    qualification: c?.qualification ?? 'MBBS',
                    councilName: c?.councilName ?? 'Karnataka Medical Council',
                    nmrId: c?.nmrId ?? '',
                  });
                }}
              >
                <option value="">Select doctor</option>
                {(p?.clinicians ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.user.name} · {c.licenseStatus ?? 'UNVERIFIED'}
                  </option>
                ))}
              </select>
              <label className="ao-label">Registration no.</label>
              <input
                className="ao-input"
                required
                value={licenseForm.registrationNo}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, registrationNo: e.target.value })
                }
              />
              <label className="ao-label">Qualification</label>
              <input
                className="ao-input"
                value={licenseForm.qualification}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, qualification: e.target.value })
                }
              />
              <label className="ao-label">Council</label>
              <input
                className="ao-input"
                value={licenseForm.councilName}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, councilName: e.target.value })
                }
              />
              <label className="ao-label">NMR ID (optional)</label>
              <input
                className="ao-input"
                value={licenseForm.nmrId}
                onChange={(e) =>
                  setLicenseForm({ ...licenseForm, nmrId: e.target.value })
                }
              />
              <label className="ao-label">Certificate (PDF/JPG)</label>
              <input
                className="ao-input"
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => void onCertFile(e.target.files?.[0] ?? null)}
              />
              {licenseForm.fileName && (
                <p className="ao-muted">Selected: {licenseForm.fileName}</p>
              )}
              <button className="ao-btn" type="submit">
                Submit for ops verification
              </button>
            </form>
          </section>
          <section className="ao-card">
            <h3>Add panel doctor</h3>
            <p className="ao-muted">
              Creates a clinician login (UNVERIFIED). Submit license before slots.
            </p>
            <form onSubmit={addDoctor}>
              <label className="ao-label">Name</label>
              <input
                className="ao-input"
                required
                value={doctor.name}
                onChange={(e) => setDoctor({ ...doctor, name: e.target.value })}
              />
              <label className="ao-label">Email</label>
              <input
                className="ao-input"
                type="email"
                required
                value={doctor.email}
                onChange={(e) => setDoctor({ ...doctor, email: e.target.value })}
              />
              <label className="ao-label">Password</label>
              <input
                className="ao-input"
                type="password"
                required
                value={doctor.password}
                onChange={(e) =>
                  setDoctor({ ...doctor, password: e.target.value })
                }
              />
              <label className="ao-label">Medical registration no.</label>
              <input
                className="ao-input"
                required
                value={doctor.registrationNo}
                onChange={(e) =>
                  setDoctor({ ...doctor, registrationNo: e.target.value })
                }
              />
              <label className="ao-label">Specialty / division</label>
              <select
                className="ao-select"
                value={doctor.specialty}
                onChange={(e) =>
                  setDoctor({ ...doctor, specialty: e.target.value })
                }
              >
                {[
                  'General Practice',
                  'Family Medicine',
                  'Gynecology & Obstetrics',
                  'Pediatrics',
                  'Dental',
                  'Orthopedics',
                  'Dermatology',
                  'ENT (Ear, Nose, Throat)',
                  'Ophthalmology',
                  'Cardiology',
                  'Internal Medicine',
                  'Psychiatry',
                  'Physiotherapy',
                  'Urology',
                  'Gastroenterology',
                  'Pulmonology',
                  'Neurology',
                  'Endocrinology',
                ].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button className="ao-btn" type="submit">
                Add doctor
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === 'slots' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Publish availability</h3>
            <p className="ao-muted">
              Only license-VERIFIED doctors appear here. Unverified doctors cannot take
              member bookings.
            </p>
            <label className="ao-label">Doctor</label>
            <select
              className="ao-select"
              value={slotDoctorId}
              onChange={(e) => setSlotDoctorId(e.target.value)}
            >
              <option value="">Select verified doctor</option>
              {p?.clinicians
                .filter((c) => c.licenseStatus === 'VERIFIED' && c.isPanelActive)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.user.name} · {c.specialty} · {c.registrationNo}
                  </option>
                ))}
            </select>
            <label className="ao-label">Number of 30-min slots (from 10:00 tomorrow)</label>
            <input
              className="ao-input"
              type="number"
              min={1}
              max={16}
              value={slotCount}
              onChange={(e) => setSlotCount(Number(e.target.value) || 1)}
            />
            <button className="ao-btn" onClick={() => void publishSlots()}>
              Publish slots
            </button>
          </section>
          <section className="ao-card">
            <h3>Slot board</h3>
            {slots.length === 0 && <p className="ao-empty">No slots yet.</p>}
            <table className="ao-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Doctor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {slots.map((s) => (
                  <tr key={s.id}>
                    <td>{new Date(s.startsAt).toLocaleString()}</td>
                    <td>{s.clinician.user.name}</td>
                    <td>
                      <span className="ao-pill">
                        {s.isBooked ? 'Booked' : 'Open'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {tab === 'appointments' && (
        <section className="ao-card">
          <h3>Clinic appointments</h3>
          {appointments.length === 0 && (
            <p className="ao-empty">No appointments for panel doctors yet.</p>
          )}
          <table className="ao-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Member</th>
                <th>Doctor</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((a) => (
                <tr key={a.id}>
                  <td>{new Date(a.startsAt).toLocaleString()}</td>
                  <td>
                    {a.member.user.name}
                    <div className="ao-muted">{a.member.user.phone}</div>
                  </td>
                  <td>{a.clinician?.name ?? '—'}</td>
                  <td>
                    <span className="ao-pill">{a.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'quality' && dash && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Quality audits</h3>
            {dash.auditChecks.length === 0 && (
              <p className="ao-empty">No audit checks recorded yet.</p>
            )}
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Kind</th>
                  <th>Score</th>
                  <th>Notes</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {dash.auditChecks.map((a) => (
                  <tr key={a.id}>
                    <td>{a.kind}</td>
                    <td>{a.score}</td>
                    <td>{a.notes ?? '—'}</td>
                    <td>{new Date(a.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="ao-card">
            <h3>Settlements</h3>
            {dash.settlements.length === 0 && (
              <p className="ao-empty">No settlements yet.</p>
            )}
            <table className="ao-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dash.settlements.map((s) => (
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
          </section>
        </div>
      )}
    </Shell>
  );
}
