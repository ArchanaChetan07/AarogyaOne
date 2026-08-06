import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Shell, api, setToken, getToken, logout } from '@aarogyaone/ui';

const API_URL =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_URL ?? 'http://localhost:3100/api';

const DOCUMENT_KINDS = [
  { code: 'lab_report', label: 'Lab report' },
  { code: 'prescription', label: 'Prescription' },
  { code: 'imaging', label: 'Imaging / scan' },
  { code: 'discharge_summary', label: 'Discharge summary' },
  { code: 'vaccination', label: 'Vaccination record' },
  { code: 'insurance', label: 'Insurance / claim' },
  { code: 'consultation_note', label: 'Consultation note' },
  { code: 'other', label: 'Other document' },
] as const;

function kindLabel(code: string) {
  return DOCUMENT_KINDS.find((k) => k.code === code)?.label ?? code;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1]! : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

type Tab =
  | 'home'
  | 'care'
  | 'nurse'
  | 'nearby'
  | 'book'
  | 'family'
  | 'caregiver'
  | 'records'
  | 'profile';

type HomeNurseService = { code: string; label: string };
type HomeNurseVisit = {
  id: string;
  serviceType: string;
  status: string;
  reason: string;
  addressLine: string;
  city: string;
  preferredAt?: string;
  feeInr?: number;
  copayInr?: number;
  coveredByPlan?: boolean;
  treatmentNotes?: string | null;
  nurse?: { name: string; phone?: string | null } | null;
};

type CaregiverLinkRow = {
  id: string;
  relationship: string;
  status: string;
  canBook?: boolean;
  canManageCare?: boolean;
  senior?: {
    id: string;
    chronicFlags?: string[];
    membership?: Membership | null;
    user: { id: string; name: string; phone?: string | null };
  };
  caregiver?: { id: string; name: string; phone?: string | null };
};

type SeniorContext = {
  link: {
    id: string;
    relationship: string;
    canBook: boolean;
    canManageCare: boolean;
    canViewRecords: boolean;
  };
  senior: {
    memberId: string;
    name: string;
    phone?: string | null;
    dateOfBirth?: string | null;
    city?: string;
    chronicFlags?: string[];
    membership?: Membership | null;
  };
  carePlans: CarePlan[];
  appointments: Appointment[];
};

type NearbyPlace = {
  id: string;
  name: string;
  kind: string;
  source: 'aarogyaone' | 'openstreetmap' | 'directory';
  city: string;
  address?: string | null;
  distanceKm?: number | null;
  phone?: string | null;
  exclusivity?: string | null;
  osmUrl?: string | null;
};

type NearbyPack = {
  city: string;
  places: NearbyPlace[];
  counts?: Record<string, number>;
  attribution?: string;
  licenseUrl?: string;
  sourceNote?: string;
  warning?: string;
  osmLive?: boolean;
};

type Plan = {
  code: string;
  name: string;
  priceInrMonthly: number;
  teleconsultQuota?: number;
  isPePm?: boolean;
};
type Specialty = { code: string; label: string; short: string; frequent?: boolean };
type Slot = {
  id: string;
  startsAt: string;
  clinician: { specialty?: string; user: { name: string } };
};
type Membership = {
  id: string;
  status?: string;
  fairUseUsed?: number;
  plan: { code: string; name: string; teleconsultQuota?: number };
};
type Appointment = {
  id: string;
  startsAt: string;
  status: string;
  modality?: string;
  clinician?: { name: string };
};
type FamilySeat = {
  id: string;
  relationshipToGuardian?: string | null;
  user: { name: string; phone?: string | null };
};
type CarePlan = {
  id: string;
  protocolCode: string;
  status: string;
  adherenceScore?: number;
  tasks: { id: string; title: string; status: string; dueAt?: string }[];
};
type LabOrder = {
  id: string;
  tests: string[];
  status: string;
  partner?: { name: string } | null;
};
type RxOrder = {
  id: string;
  status: string;
  partner?: { name: string } | null;
  medicationRequest?: { drugName: string; dose?: string } | null;
};
type Document = {
  id: string;
  kind: string;
  fileName?: string | null;
  objectKey: string;
  mimeType?: string | null;
  byteSize?: number | null;
  createdAt: string;
};

type HealthReport = {
  generatedAt: string;
  title: string;
  member: {
    name: string;
    phone?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    bloodGroup?: string | null;
    city?: string;
    chronicFlags?: string[];
  };
  membership: { status: string; plan: string | null; planCode: string | null } | null;
  summary: {
    documents: number;
    encounters: number;
    labs: number;
    medications: number;
    allergies: number;
    conditions: number;
    vitalReadings: number;
  };
  allergies: { id: string; substance: string; reaction?: string | null; severity?: string | null }[];
  conditions: { id: string; display: string; clinicalStatus?: string | null }[];
  latestVitals: {
    code: string;
    label: string;
    value: string;
    unit?: string | null;
    recordedAt: string;
    hint?: string | null;
  }[];
  recentEncounters: { id: string; createdAt: string; soapAssessment?: string | null }[];
  recentLabs: { id: string; tests: string[]; status: string; createdAt: string }[];
  recentMedications: { id: string; drugName: string; dose?: string | null; createdAt: string }[];
  documents: {
    id: string;
    kind: string;
    fileName?: string | null;
    createdAt: string;
  }[];
};

type MetricDef = {
  code: string;
  label: string;
  unit: string;
  category: string;
  adultHint?: string;
};

type VitalsPack = {
  catalog: MetricDef[];
  categories: { id: string; label: string }[];
  latest: Record<
    string,
    { value: string; unit?: string | null; recordedAt: string; id: string }
  >;
  history: {
    id: string;
    code: string;
    value: string;
    unit?: string | null;
    recordedAt: string;
  }[];
};

export default function App() {
  const [phone, setPhone] = useState('+919900000001');
  const [code, setCode] = useState('');
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [tab, setTab] = useState<Tab>('home');
  const [memberName, setMemberName] = useState('Member');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [family, setFamily] = useState<FamilySeat[]>([]);
  const [carePlans, setCarePlans] = useState<CarePlan[]>([]);
  const [labs, setLabs] = useState<LabOrder[]>([]);
  const [rx, setRx] = useState<RxOrder[]>([]);
  const [docs, setDocs] = useState<Document[]>([]);
  const [healthReport, setHealthReport] = useState<HealthReport | null>(null);
  const [docKind, setDocKind] = useState<string>('lab_report');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [complaint, setComplaint] = useState('Fever and cough for 2 days');
  const [redFlag, setRedFlag] = useState(false);
  const [familyPhone, setFamilyPhone] = useState('+919900000099');
  const [familyName, setFamilyName] = useState('Family Member');
  const [bloodGroup, setBloodGroup] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [taluka, setTaluka] = useState('');
  const [locality, setLocality] = useState('');
  const [geoCities, setGeoCities] = useState<
    {
      city: string;
      talukas?: { name: string; villages: string[] }[];
    }[]
  >([{ city: 'Bengaluru', talukas: [] }]);
  const [nearbyKind, setNearbyKind] = useState('all');
  const [nearby, setNearby] = useState<NearbyPack | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [vitalsPack, setVitalsPack] = useState<VitalsPack | null>(null);
  const [metricCategory, setMetricCategory] = useState('vitals');
  const [metricDraft, setMetricDraft] = useState<Record<string, string>>({});
  const [video, setVideo] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [points, setPoints] = useState(0);
  const [largeType, setLargeType] = useState(
    () => localStorage.getItem('ao_large_type') === '1',
  );
  const [voiceOn, setVoiceOn] = useState(
    () => localStorage.getItem('ao_voice') === '1',
  );
  const [listening, setListening] = useState(false);
  const [managing, setManaging] = useState<CaregiverLinkRow[]>([]);
  const [myCaregivers, setMyCaregivers] = useState<CaregiverLinkRow[]>([]);
  const [seniorPhoneInvite, setSeniorPhoneInvite] = useState('+919900000060');
  const [activeSeniorId, setActiveSeniorId] = useState<string | null>(
    () => localStorage.getItem('ao_active_senior'),
  );
  const [seniorCtx, setSeniorCtx] = useState<SeniorContext | null>(null);
  const [nurseServices, setNurseServices] = useState<HomeNurseService[]>([]);
  const [nurseVisits, setNurseVisits] = useState<HomeNurseVisit[]>([]);
  const [nurseService, setNurseService] = useState('VITALS_CHECK');
  const [nurseReason, setNurseReason] = useState(
    'Need nurse at home for vitals and medication check',
  );
  const [nurseAddress, setNurseAddress] = useState('');
  const [nursePricing, setNursePricing] = useState<{
    visitFeeInr: number;
    overageCopayInr: number;
    includedVisitsSenior: number;
    includedVisitsFamily: number;
    includedVisitsMaternity?: number;
  } | null>(null);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [specialtyFilter, setSpecialtyFilter] = useState('');

  const speak = useCallback(
    (text: string) => {
      if (!voiceOn || typeof window === 'undefined' || !window.speechSynthesis)
        return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    },
    [voiceOn],
  );

  const toggleLargeType = () => {
    setLargeType((v) => {
      const next = !v;
      localStorage.setItem('ao_large_type', next ? '1' : '0');
      return next;
    });
  };

  const toggleVoice = () => {
    setVoiceOn((v) => {
      const next = !v;
      localStorage.setItem('ao_voice', next ? '1' : '0');
      if (next) {
        const u = new SpeechSynthesisUtterance(
          'Voice assistance on. You can dictate symptoms and hear reminders.',
        );
        window.speechSynthesis?.speak(u);
      }
      return next;
    });
  };

  const startVoiceComplaint = () => {
    type Rec = {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      webkitSpeechRecognition?: new () => Rec;
      SpeechRecognition?: new () => Rec;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setError('Voice input not supported in this browser');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => {
      const text = ev.results[0]?.[0]?.transcript ?? '';
      if (text) setComplaint((c) => (c ? `${c} ${text}` : text));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const refresh = useCallback(async () => {
    setError('');
    const [planList, appts, me, geo] = await Promise.all([
      api<Plan[]>('/membership/plans'),
      api<Appointment[]>('/scheduling/mine'),
      api<{
        name: string;
        memberProfile?: {
          bloodGroup?: string;
          city?: string;
          taluka?: string | null;
          locality?: string | null;
          gender?: string;
          dateOfBirth?: string;
          incentivePoints?: number;
          membership?: Membership;
          chronicFlags?: string[];
        };
      }>('/identity/me'),
      api<{
        cities: {
          city: string;
          talukas?: { name: string; villages: string[] }[];
        }[];
      }>('/network/clinics/cities').catch(() => ({
        cities: [{ city: 'Bengaluru', talukas: [] }],
      })),
    ]);
    setPlans(planList.filter((p) => !p.isPePm));
    setAppointments(appts);
    setMemberName(me.name);
    setMembership(me.memberProfile?.membership ?? null);
    setBloodGroup(me.memberProfile?.bloodGroup ?? '');
    const memberCity = me.memberProfile?.city ?? 'Bengaluru';
    setCity(memberCity);
    setGeoCities(geo.cities);
    const cityDef = geo.cities.find((c) => c.city === memberCity);
    const memberTaluk =
      me.memberProfile?.taluka ?? cityDef?.talukas?.[0]?.name ?? '';
    const talukDef = cityDef?.talukas?.find((t) => t.name === memberTaluk);
    setTaluka(memberTaluk);
    setLocality(
      me.memberProfile?.locality ?? talukDef?.villages[0] ?? '',
    );
    setGender(me.memberProfile?.gender ?? '');
    setDateOfBirth(
      me.memberProfile?.dateOfBirth
        ? me.memberProfile.dateOfBirth.slice(0, 10)
        : '',
    );
    setPoints(me.memberProfile?.incentivePoints ?? 0);
    const specPack = await api<{ frequent: Specialty[]; specialties: Specialty[] }>(
      '/scheduling/specialties',
    ).catch(() => ({ frequent: [], specialties: [] }));
    setSpecialties(
      specPack.frequent.length ? specPack.frequent : specPack.specialties,
    );

    const mid = me.memberProfile?.membership?.id;
    const [labsRes, rxRes, careRes, docsRes, seats, managingRes, forMeRes, nurseCat, visits] =
      await Promise.all([
        api<LabOrder[]>('/diagnostics/mine').catch(() => []),
        api<RxOrder[]>('/pharmacy/mine').catch(() => []),
        api<CarePlan[]>('/care-programs/mine').catch(() => []),
        api<Document[]>('/clinical/documents').catch(() => []),
        mid
          ? api<FamilySeat[]>(`/membership/${mid}/family-seats`).catch(() => [])
          : Promise.resolve([] as FamilySeat[]),
        api<CaregiverLinkRow[]>('/caregiver/managing').catch(() => []),
        api<CaregiverLinkRow[]>('/caregiver/for-me').catch(() => []),
        api<{
          services: HomeNurseService[];
          pricing: {
            visitFeeInr: number;
            overageCopayInr: number;
            includedVisitsSenior: number;
            includedVisitsFamily: number;
            includedVisitsMaternity?: number;
          };
        }>('/home-nursing/catalog').catch(() => ({
          services: [],
          pricing: {
            visitFeeInr: 499,
            overageCopayInr: 299,
            includedVisitsSenior: 2,
            includedVisitsFamily: 1,
            includedVisitsMaternity: 4,
          },
        })),
        api<HomeNurseVisit[]>('/home-nursing/mine').catch(() => []),
      ]);
    setLabs(labsRes);
    setRx(rxRes);
    setCarePlans(careRes);
    setDocs(docsRes);
    setFamily(seats);
    setManaging(managingRes);
    setMyCaregivers(forMeRes);
    setNurseServices(nurseCat.services);
    setNursePricing(nurseCat.pricing);
    setNurseVisits(visits);
    setNurseAddress((prev) => {
      if (prev) return prev;
      return (
        [me.memberProfile?.locality, me.memberProfile?.taluka, memberCity]
          .filter(Boolean)
          .join(', ') || 'Bengaluru'
      );
    });
  }, []);

  const loadSlots = useCallback(async () => {
    const slotQ = new URLSearchParams({ city });
    if (specialtyFilter) slotQ.set('specialty', specialtyFilter);
    setSlots(await api<Slot[]>(`/scheduling/slots?${slotQ}`).catch(() => []));
  }, [city, specialtyFilter]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!authed) return;
    void refresh().catch((e) => setError(String((e as Error).message)));
  }, [authed, refresh]);

  useEffect(() => {
    if (!authed || tab !== 'book') return;
    void loadSlots().catch((e) => setError(String((e as Error).message)));
  }, [authed, tab, loadSlots]);

  async function login(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const otp = await api<{ devCode?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      const useCode = code || otp.devCode || '';
      const res = await api<{ accessToken: string }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code: useCode, name: 'Member' }),
      });
      setToken(res.accessToken);
      await api('/compliance/consent', {
        method: 'POST',
        body: JSON.stringify({ type: 'TELEMEDICINE', granted: true }),
      });
      setAuthed(true);
    } catch (err) {
      setError(String((err as Error).message));
    }
  }

  async function subscribe(planCode: string) {
    try {
      const res = await api<Membership>('/membership/subscribe', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      });
      setMembership(res);
      setMessage(
        `Demo: ${res.plan?.name ?? planCode} activated (simulated Razorpay — no real charge).`,
      );
      await refresh();
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  async function triage() {
    try {
      const res = await api<{ tier: string; id: string }>('/triage', {
        method: 'POST',
        body: JSON.stringify({
          chiefComplaint: complaint,
          redFlags: redFlag ? ['chest pain'] : [],
          chronicConditions: carePlans.length ? ['HYPERTENSION'] : [],
          channel: 'pwa',
        }),
      });
      setMessage(`Triage routed to ${res.tier}. Care team notified.`);
      setTab('book');
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  async function book(slotId: string) {
    try {
      await api('/scheduling/book', {
        method: 'POST',
        body: JSON.stringify({ slotId }),
      });
      setMessage('Teleconsult booked.');
      await refresh();
      setTab('book');
    } catch (e) {
      setError(String((e as Error).message));
    }
  }

  async function cancelAppt(id: string) {
    await api(`/scheduling/appointments/${id}/cancel`, { method: 'POST' });
    setMessage('Appointment cancelled — fair-use refunded if applicable.');
    await refresh();
  }

  async function rescheduleAppt(id: string) {
    const open = slots[0];
    if (!open) {
      setError('No open slots to reschedule into');
      return;
    }
    await api(`/scheduling/appointments/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ newSlotId: open.id }),
    });
    setMessage(`Rescheduled to ${new Date(open.startsAt).toLocaleString()}`);
    await refresh();
  }

  async function videoToken(id: string) {
    setVideo(await api(`/scheduling/appointments/${id}/video-token`));
  }

  async function addFamily() {
    if (!membership?.id) {
      setError('Subscribe first');
      return;
    }
    await api(`/membership/${membership.id}/family-seats`, {
      method: 'POST',
      body: JSON.stringify({
        phone: familyPhone,
        name: familyName,
        relationshipToGuardian: 'spouse',
      }),
    });
    setMessage('Family seat added');
    await refresh();
  }

  async function enroll(protocolCode: string) {
    await api('/care-programs/enroll', {
      method: 'POST',
      body: JSON.stringify({ protocolCode }),
    });
    setMessage(`Enrolled in ${protocolCode}`);
    speak(`Enrolled in ${protocolCode.replace(/_/g, ' ')}`);
    await refresh();
  }

  async function inviteCaregiver() {
    const link = await api<CaregiverLinkRow>('/caregiver/invite', {
      method: 'POST',
      body: JSON.stringify({
        seniorPhone: seniorPhoneInvite,
        relationship: 'child',
      }),
    });
    setMessage(
      link.status === 'ACTIVE'
        ? `Already linked to ${link.senior?.user.name ?? 'senior'} — Manage is ready.`
        : `Invite sent to ${link.senior?.user.name ?? 'senior'} — they must Accept.`,
    );
    await refresh();
  }

  async function acceptCaregiver(linkId: string) {
    await api(`/caregiver/${linkId}/accept`, { method: 'POST' });
    setMessage('Caregiver accepted');
    speak('Caregiver access accepted');
    await refresh();
  }

  async function revokeCaregiver(linkId: string) {
    await api(`/caregiver/${linkId}/revoke`, { method: 'POST' });
    if (activeSeniorId) {
      setActiveSeniorId(null);
      localStorage.removeItem('ao_active_senior');
      setSeniorCtx(null);
    }
    setMessage('Caregiver link revoked');
    await refresh();
  }

  async function openSeniorContext(seniorMemberId: string) {
    const ctx = await api<SeniorContext>(
      `/caregiver/context/${seniorMemberId}`,
    );
    setActiveSeniorId(seniorMemberId);
    localStorage.setItem('ao_active_senior', seniorMemberId);
    setSeniorCtx(ctx);
    setLargeType(true);
    localStorage.setItem('ao_large_type', '1');
    setMessage(`Managing care for ${ctx.senior.name}`);
    speak(`Now managing care for ${ctx.senior.name}`);
    setTab('caregiver');
  }

  async function enrollForSenior(protocolCode: string) {
    if (!activeSeniorId) return;
    await api(`/caregiver/context/${activeSeniorId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ protocolCode }),
    });
    setMessage(`Enrolled ${seniorCtx?.senior.name} in ${protocolCode}`);
    await openSeniorContext(activeSeniorId);
  }

  async function bookForSenior(slotId: string) {
    if (!activeSeniorId) return;
    await api(`/caregiver/context/${activeSeniorId}/book`, {
      method: 'POST',
      body: JSON.stringify({ slotId }),
    });
    setMessage(`Booked teleconsult for ${seniorCtx?.senior.name}`);
    speak('Appointment booked for your parent');
    await openSeniorContext(activeSeniorId);
  }

  async function subscribeSeniorPlan() {
    if (!activeSeniorId) return;
    await api(`/caregiver/context/${activeSeniorId}/subscribe`, {
      method: 'POST',
      body: JSON.stringify({ planCode: 'SENIOR_CARE' }),
    });
    setMessage('Senior Care plan activated');
    await openSeniorContext(activeSeniorId);
  }

  function exitCaregiverMode() {
    setActiveSeniorId(null);
    localStorage.removeItem('ao_active_senior');
    setSeniorCtx(null);
    setMessage('Exited caregiver mode');
  }

  async function requestHomeNurse() {
    const body = {
      serviceType: nurseService,
      reason: nurseReason,
      addressLine: nurseAddress,
      city,
      taluka: taluka || undefined,
      locality: locality || undefined,
      preferredAt: new Date(Date.now() + 2 * 3600_000).toISOString(),
    };
    if (activeSeniorId && seniorCtx) {
      await api(`/caregiver/context/${activeSeniorId}/home-nursing`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setMessage(`Home nurse requested for ${seniorCtx.senior.name}`);
      speak(`Home nurse requested for ${seniorCtx.senior.name}`);
    } else {
      const res = await api<{ visit: HomeNurseVisit; pricing: { feeInr: number } }>(
        '/home-nursing/request',
        { method: 'POST', body: JSON.stringify(body) },
      );
      setMessage(
        res.pricing.feeInr === 0
          ? 'Home nurse requested — covered by your plan'
          : `Home nurse requested — ₹${res.pricing.feeInr} fee`,
      );
      speak('Home nurse visit requested. A nurse will be assigned soon.');
    }
    await refresh();
    setTab('nurse');
  }

  async function cancelHomeNurse(id: string) {
    await api(`/home-nursing/${id}/cancel`, { method: 'POST' });
    setMessage('Home nurse visit cancelled');
    await refresh();
  }

  async function loadHealthProfile() {
    const pack = await api<VitalsPack>('/clinical/vitals?limit=120');
    setVitalsPack(pack);
    const draft: Record<string, string> = {};
    for (const m of pack.catalog) {
      draft[m.code] = pack.latest[m.code]?.value ?? '';
    }
    // Auto BMI if height+weight present
    const w = Number(draft.weight);
    const h = Number(draft.height);
    if (w > 0 && h > 0 && !draft.bmi) {
      draft.bmi = (w / (h / 100) ** 2).toFixed(1);
    }
    setMetricDraft(draft);
  }

  useEffect(() => {
    if (!authed || tab !== 'profile') return;
    void loadHealthProfile().catch((e) => setError(String((e as Error).message)));
  }, [authed, tab]);

  useEffect(() => {
    if (!authed || tab !== 'records') return;
    void loadHealthReport().catch((e) => setError(String((e as Error).message)));
  }, [authed, tab]);

  const loadNearby = useCallback(async () => {
    setNearbyLoading(true);
    setError('');
    try {
      const q = new URLSearchParams({
        city,
        radiusKm: '8',
        limit: '40',
      });
      if (nearbyKind !== 'all') q.set('kind', nearbyKind);
      const pack = await api<NearbyPack>(`/public/nearby?${q}`);
      setNearby(pack);
    } catch (e) {
      setError(String((e as Error).message));
    } finally {
      setNearbyLoading(false);
    }
  }, [city, nearbyKind]);

  useEffect(() => {
    if (!authed || tab !== 'nearby') return;
    void loadNearby();
  }, [authed, tab, loadNearby]);

  async function saveProfile() {
    await api('/identity/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        bloodGroup,
        city,
        taluka: taluka || undefined,
        locality: locality || undefined,
        gender: gender || undefined,
        dateOfBirth: dateOfBirth || undefined,
      }),
    });
    setMessage('Demographics saved');
    await refresh();
  }

  async function saveHealthMetrics() {
    if (!vitalsPack) return;
    setError('');
    const weight = Number(metricDraft.weight);
    const height = Number(metricDraft.height);
    const draft = { ...metricDraft };
    if (weight > 0 && height > 0) {
      draft.bmi = (weight / (height / 100) ** 2).toFixed(1);
      setMetricDraft(draft);
    }

    const vitals = vitalsPack.catalog
      .map((m) => ({
        code: m.code,
        value: (draft[m.code] ?? '').trim(),
        unit: m.unit,
      }))
      .filter((v) => v.value !== '');

    if (!vitals.length) {
      setError('Enter at least one reading to save');
      return;
    }

    await api('/clinical/vitals', {
      method: 'POST',
      body: JSON.stringify({ vitals }),
    });
    setMessage(`Saved ${vitals.length} health reading(s)`);
    await loadHealthProfile();
  }

  async function loadHealthReport() {
    const report = await api<HealthReport>('/clinical/health-report');
    setHealthReport(report);
    return report;
  }

  async function uploadDoc(file: File) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('File too large (max 15 MB)');
      return;
    }
    setUploadingDoc(true);
    setError('');
    try {
      const contentBase64 = await fileToBase64(file);
      await api('/clinical/documents', {
        method: 'POST',
        body: JSON.stringify({
          kind: docKind,
          fileName: file.name,
          contentBase64,
          mimeType: file.type || 'application/octet-stream',
        }),
      });
      setMessage(`Saved “${file.name}” to your lifelong vault`);
      await refresh();
      await loadHealthReport().catch(() => null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function downloadDoc(doc: Document) {
    const token = getToken();
    const res = await fetch(`${API_URL}/clinical/documents/${doc.id}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError('Download failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      doc.fileName || doc.objectKey.split('/').pop() || `document-${doc.id}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteDoc(id: string) {
    if (!confirm('Remove this document from your vault?')) return;
    await api(`/clinical/documents/${id}`, { method: 'DELETE' });
    setMessage('Document removed');
    await refresh();
    await loadHealthReport().catch(() => null);
  }

  async function submitNps(score: number) {
    await api('/analytics/nps', {
      method: 'POST',
      body: JSON.stringify({ score, comment: 'PWA demo feedback' }),
    });
    setMessage(`Thanks — NPS ${score} recorded`);
  }

  if (!authed) {
    return (
      <Shell appId="member" title="Customer portal" subtitle="Member care home · installable PWA">
        <form className="ao-card" onSubmit={login}>
          <p className="ao-muted">Phone OTP sign-in (dev API returns OTP automatically)</p>
          <label className="ao-label">Phone</label>
          <input className="ao-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <label className="ao-label">OTP (optional — leave blank for dev code)</label>
          <input className="ao-input" value={code} onChange={(e) => setCode(e.target.value)} />
          <p className="ao-muted">Demo member: +919900000001</p>
          <button className="ao-btn" type="submit">
            Continue
          </button>
          {error && <p className="ao-error">{error}</p>}
        </form>
      </Shell>
    );
  }

  const quota = membership?.plan?.teleconsultQuota ?? 8;
  const used = membership?.fairUseUsed ?? 0;

  return (
    <Shell appId="member"
      wide
      title={`Hi, ${memberName}`}
      subtitle="Care home · membership · senior & caregiver"
      className={largeType ? 'ao-large-type' : undefined}
      actions={
        <>
          {membership && (
            <span className="ao-pill">{membership.plan?.name ?? 'Member'}</span>
          )}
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

      <div className="ao-a11y-bar">
        <button type="button" className="ao-btn secondary sm" onClick={toggleLargeType}>
          {largeType ? 'Standard text' : 'Large text'}
        </button>
        <button type="button" className="ao-btn secondary sm" onClick={toggleVoice}>
          {voiceOn ? 'Voice on' : 'Voice assist'}
        </button>
        {voiceOn && (
          <button
            type="button"
            className="ao-btn secondary sm"
            onClick={() =>
              speak(
                seniorCtx
                  ? `Managing care for ${seniorCtx.senior.name}`
                  : `Hello ${memberName}. You have ${appointments.filter((a) => a.status === 'SCHEDULED').length} upcoming visits.`,
              )
            }
          >
            Read summary
          </button>
        )}
      </div>

      {seniorCtx && (
        <div className="ao-caregiver-banner">
          <div>
            <strong>Caregiver mode · {seniorCtx.senior.name}</strong>
            <div style={{ opacity: 0.9, fontSize: '0.92em' }}>
              {seniorCtx.senior.membership?.plan?.name ?? 'No plan'} ·{' '}
              {seniorCtx.link.relationship}
            </div>
          </div>
          <button type="button" className="ao-btn secondary sm" onClick={exitCaregiverMode}>
            Exit
          </button>
        </div>
      )}

      <div className="ao-tabs" role="tablist">
        {(
          [
            ['home', 'Home'],
            ['care', 'Care'],
            ['nurse', 'Home nurse'],
            ['nearby', 'Nearby'],
            ['book', 'Book'],
            ['family', 'Family'],
            ['caregiver', 'Caregiver'],
            ['records', 'Vault & report'],
            ['profile', 'Health profile'],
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

      {tab === 'home' && (
        <>
          <div className="ao-banner">
            Demo mode: subscription activates without live Razorpay Checkout.
          </div>
          <div className="ao-stats">
            <div className="ao-stat">
              <strong>
                {used}/{quota}
              </strong>
              <span>Teleconsults used</span>
            </div>
            <div className="ao-stat">
              <strong>{appointments.filter((a) => a.status === 'SCHEDULED').length}</strong>
              <span>Upcoming visits</span>
            </div>
            <div className="ao-stat">
              <strong>{labs.length + rx.length}</strong>
              <span>Open lab / Rx</span>
            </div>
            <div className="ao-stat">
              <strong>{points}</strong>
              <span>Incentive points</span>
            </div>
          </div>
          <div className="ao-grid">
            <section className="ao-card">
              <h3>Need care now?</h3>
              <p className="ao-muted">Start triage — nurse or GP tele will pick up.</p>
              <button className="ao-btn" onClick={() => setTab('care')}>
                Start triage
              </button>
            </section>
            <section className="ao-card">
              <h3>Nearby care</h3>
              <p className="ao-muted">
                Clinics, hospitals, doctors, labs & pharmacies near {city} — OpenStreetMap +
                AarogyaOne network.
              </p>
              <button className="ao-btn secondary" onClick={() => setTab('nearby')}>
                Browse nearby
              </button>
            </section>
            <section className="ao-card">
              <h3>Lifelong health vault</h3>
              <p className="ao-muted">
                Save every lab, prescription, and scan in one place — and open your
                complete health report anytime.
              </p>
              <button className="ao-btn" onClick={() => setTab('records')}>
                Open vault & report
              </button>
            </section>
            <section className="ao-card">
              <h3>Nurse at home</h3>
              <p className="ao-muted">
                Licensed nurse for vitals, pregnancy, newborn care, dressings, and elders.
                Maternity plan includes 4 visits/month · Senior 2 · Family 1.
              </p>
              <button className="ao-btn" onClick={() => setTab('nurse')}>
                Request home nurse
              </button>
            </section>
            <section className="ao-card">
              <h3>Pregnancy & newborn</h3>
              <p className="ao-muted">
                Antenatal / postnatal programs plus newborn care at home — latch, weight,
                cord care.
              </p>
              <button className="ao-btn secondary" onClick={() => setTab('care')}>
                Open maternity care
              </button>
            </section>
            <section className="ao-card">
              <h3>Parents / caregivers</h3>
              <p className="ao-muted">
                Senior Care (60+) with large text, voice, and caregiver mode to manage a
                parent’s appointments and geriatric protocols.
              </p>
              <button className="ao-btn secondary" onClick={() => setTab('caregiver')}>
                Open caregiver mode
              </button>
            </section>
            <section className="ao-card">
              <h3>Membership</h3>
              {membership ? (
                <p>
                  Active plan: <strong>{membership.plan?.name}</strong>
                  <br />
                  <span className="ao-muted">Status {membership.status ?? 'ACTIVE'}</span>
                </p>
              ) : (
                <p className="ao-muted">No plan yet — choose below.</p>
              )}
              {plans.map((p) => (
                <div key={p.code} className="ao-row" style={{ marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <strong>{p.name}</strong>
                    <div className="ao-muted">₹{p.priceInrMonthly}/mo</div>
                  </div>
                  <button className="ao-btn sm" onClick={() => void subscribe(p.code)}>
                    {membership?.plan?.code === p.code ? 'Renew' : 'Subscribe'}
                  </button>
                </div>
              ))}
            </section>
            <section className="ao-card">
              <h3>How was your last visit?</h3>
              <div className="ao-row">
                {[10, 8, 6, 4].map((s) => (
                  <button key={s} className="ao-btn secondary sm" onClick={() => void submitNps(s)}>
                    NPS {s}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </>
      )}

      {tab === 'nearby' && (
        <>
          <section className="ao-card">
            <h3>Nearby clinics, labs & doctors</h3>
            <p className="ao-muted">
              Open data from OpenStreetMap (ODbL), merged with AarogyaOne contracted partners in
              your city.
            </p>
            <div className="ao-grid">
              <div>
                <label className="ao-label">City</label>
                <select
                  className="ao-select"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  {geoCities.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ao-label">Type</label>
                <select
                  className="ao-select"
                  value={nearbyKind}
                  onChange={(e) => setNearbyKind(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="clinic">Clinics</option>
                  <option value="hospital">Hospitals</option>
                  <option value="doctor">Doctors</option>
                  <option value="lab">Labs</option>
                  <option value="pharmacy">Pharmacies</option>
                </select>
              </div>
            </div>
            <button
              className="ao-btn"
              style={{ marginTop: '0.75rem' }}
              disabled={nearbyLoading}
              onClick={() => void loadNearby()}
            >
              {nearbyLoading ? 'Searching…' : 'Refresh nearby'}
            </button>
            {nearby?.warning && <p className="ao-muted">{nearby.warning}</p>}
            {nearby?.sourceNote && <p className="ao-muted">{nearby.sourceNote}</p>}
          </section>
          <section className="ao-card">
            <h3>
              Results
              {nearby?.counts?.total != null ? ` · ${nearby.counts.total}` : ''}
            </h3>
            {nearbyLoading && !nearby && <p className="ao-empty">Loading open directory…</p>}
            {!nearbyLoading && nearby && nearby.places.length === 0 && (
              <p className="ao-empty">No places found for this filter.</p>
            )}
            <div>
              {(nearby?.places ?? []).map((p) => (
                <div key={p.id} className="ao-row" style={{ marginBottom: 12, alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <strong>{p.name}</strong>
                    <div className="ao-muted">
                      {p.kind}
                      {p.source === 'aarogyaone' ? ' · AarogyaOne network' : ''}
                      {p.source === 'openstreetmap' ? ' · OpenStreetMap' : ''}
                      {p.source === 'directory' ? ' · Directory' : ''}
                      {p.exclusivity ? ` · ${p.exclusivity}` : ''}
                      {p.distanceKm != null ? ` · ${p.distanceKm} km` : ''}
                    </div>
                    {p.address && <div className="ao-muted">{p.address}</div>}
                    {p.phone && <div className="ao-muted">{p.phone}</div>}
                    {p.osmUrl && (
                      <a href={p.osmUrl} target="_blank" rel="noreferrer">
                        View on OpenStreetMap
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {nearby?.attribution && (
              <p className="ao-muted" style={{ marginTop: '1rem' }}>
                {nearby.attribution}
                {nearby.licenseUrl && (
                  <>
                    {' '}
                    ·{' '}
                    <a href={nearby.licenseUrl} target="_blank" rel="noreferrer">
                      License
                    </a>
                  </>
                )}
              </p>
            )}
          </section>
        </>
      )}

      {tab === 'care' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Symptom triage</h3>
            <textarea
              className="ao-textarea"
              rows={3}
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
            />
            <div className="ao-row" style={{ marginBottom: '0.75rem' }}>
              <button
                type="button"
                className="ao-btn secondary sm"
                onClick={startVoiceComplaint}
                disabled={listening}
              >
                {listening ? 'Listening…' : 'Speak symptoms'}
              </button>
              {voiceOn && (
                <button
                  type="button"
                  className="ao-btn secondary sm"
                  onClick={() => speak(complaint || 'No symptoms entered yet')}
                >
                  Read back
                </button>
              )}
            </div>
            <label className="ao-row" style={{ marginBottom: '0.75rem' }}>
              <input
                type="checkbox"
                checked={redFlag}
                onChange={(e) => setRedFlag(e.target.checked)}
              />
              <span>I have chest pain / severe breathing difficulty (red flag)</span>
            </label>
            <button className="ao-btn" onClick={() => void triage()}>
              Submit triage
            </button>
          </section>
          <section className="ao-card">
            <h3>Chronic & geriatric care plans</h3>
            {carePlans.length === 0 && (
              <p className="ao-empty">No active programs — enroll below.</p>
            )}
            {carePlans.map((cp) => (
              <div key={cp.id} style={{ marginBottom: '1rem' }}>
                <div className="ao-row">
                  <strong>{cp.protocolCode}</strong>
                  <span className="ao-pill">{cp.status}</span>
                </div>
                <ul className="ao-muted">
                  {cp.tasks?.map((t) => (
                    <li key={t.id}>
                      {t.title} · {t.status}
                      {t.dueAt ? ` · due ${new Date(t.dueAt).toLocaleDateString()}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="ao-row">
              <button className="ao-btn secondary sm" onClick={() => void enroll('HYPERTENSION')}>
                Enroll HTN
              </button>
              <button className="ao-btn secondary sm" onClick={() => void enroll('DIABETES_T2')}>
                Enroll Diabetes
              </button>
            </div>
            <p className="ao-muted" style={{ marginTop: '0.75rem' }}>
              Geriatric protocols (Senior Care):
            </p>
            <div className="ao-row">
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('FALLS_PREVENTION')}
              >
                Falls
              </button>
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('POLYPHARMACY')}
              >
                Polypharmacy
              </button>
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('COGNITION_SCREEN')}
              >
                Cognition
              </button>
            </div>
            <p className="ao-muted" style={{ marginTop: '0.75rem' }}>
              Pregnancy & newborn:
            </p>
            <div className="ao-row">
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('PREGNANCY_ANTENATAL')}
              >
                Antenatal
              </button>
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('PREGNANCY_POSTNATAL')}
              >
                Postnatal
              </button>
              <button
                className="ao-btn secondary sm"
                onClick={() => void enroll('NEWBORN_CARE')}
              >
                Newborn
              </button>
            </div>
            <p className="ao-muted" style={{ marginTop: '1rem' }}>
              Log BP, glucose, lipids and more in{' '}
              <button
                type="button"
                className="ao-btn secondary sm"
                onClick={() => setTab('profile')}
              >
                Health profile
              </button>
            </p>
          </section>
          <section className="ao-card">
            <h3>Labs & medicines</h3>
            <h4>Lab orders</h4>
            {labs.length === 0 && <p className="ao-empty">No lab orders</p>}
            {labs.map((o) => (
              <div key={o.id} className="ao-row" style={{ marginBottom: 6 }}>
                <span>
                  {o.tests?.join(', ')} · {o.partner?.name ?? 'Lab'}
                </span>
                <span className="ao-pill">{o.status}</span>
              </div>
            ))}
            <h4>Pharmacy</h4>
            {rx.length === 0 && <p className="ao-empty">No pharmacy orders</p>}
            {rx.map((o) => (
              <div key={o.id} className="ao-row" style={{ marginBottom: 6 }}>
                <span>
                  {o.medicationRequest?.drugName ?? 'Rx'}{' '}
                  {o.medicationRequest?.dose ?? ''} · {o.partner?.name ?? 'Pharmacy'}
                </span>
                <span className="ao-pill">{o.status}</span>
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === 'book' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Open teleconsult slots</h3>
            <p className="ao-muted">Choose a doctor division people visit often, then book.</p>
            <div className="ao-row" style={{ marginBottom: '0.85rem' }}>
              <button
                type="button"
                className={`ao-btn sm ${specialtyFilter === '' ? '' : 'secondary'}`}
                onClick={() => setSpecialtyFilter('')}
              >
                All
              </button>
              {specialties.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  className={`ao-btn sm ${
                    specialtyFilter === s.label || specialtyFilter === s.code
                      ? ''
                      : 'secondary'
                  }`}
                  onClick={() => setSpecialtyFilter(s.label)}
                >
                  {s.short}
                </button>
              ))}
            </div>
            <label className="ao-label">Or pick specialty</label>
            <select
              className="ao-select"
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
            >
              <option value="">All specialties</option>
              {specialties.map((s) => (
                <option key={s.code} value={s.label}>
                  {s.label}
                </option>
              ))}
            </select>
            {slots.length === 0 && (
              <p className="ao-empty">
                No open slots
                {specialtyFilter ? ` for ${specialtyFilter}` : ''} — try another
                specialty or ask clinic to publish more.
              </p>
            )}
            {slots.map((s) => (
              <div key={s.id} className="ao-row" style={{ marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  {new Date(s.startsAt).toLocaleString()} · {s.clinician.user.name}
                  <div className="ao-muted">
                    {s.clinician.specialty ?? 'General Practice'}
                  </div>
                </div>
                <button className="ao-btn sm" onClick={() => void book(s.id)}>
                  Book
                </button>
              </div>
            ))}
          </section>
          <section className="ao-card">
            <h3>My appointments</h3>
            {appointments.length === 0 && <p className="ao-empty">None yet</p>}
            {appointments.map((a) => (
              <div key={a.id} style={{ marginBottom: '0.85rem' }}>
                <div>
                  <strong>{new Date(a.startsAt).toLocaleString()}</strong>
                  <span className="ao-pill" style={{ marginLeft: 8 }}>
                    {a.status}
                  </span>
                </div>
                <div className="ao-muted">{a.clinician?.name ?? 'Panel doctor'}</div>
                {a.status === 'SCHEDULED' && (
                  <div className="ao-row" style={{ marginTop: 6 }}>
                    <button className="ao-btn sm" onClick={() => void videoToken(a.id)}>
                      Video link
                    </button>
                    <button
                      className="ao-btn secondary sm"
                      onClick={() => void rescheduleAppt(a.id)}
                    >
                      Reschedule
                    </button>
                    <button
                      className="ao-btn secondary sm"
                      onClick={() => void cancelAppt(a.id)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
            {video != null && (
              <pre className="ao-muted">{JSON.stringify(video, null, 2)}</pre>
            )}
          </section>
        </div>
      )}

      {tab === 'nurse' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>
              {seniorCtx
                ? `Home nurse for ${seniorCtx.senior.name}`
                : 'Request nurse at home'}
            </h3>
            <p className="ao-muted">
              A nurse comes to the address below — vitals, injections, wound care, elder
              assessment, and more.
            </p>
            {nursePricing && (
              <p className="ao-muted">
                Fee ₹{nursePricing.visitFeeInr} · Maternity{' '}
                {nursePricing.includedVisitsMaternity ?? 4}/mo · Senior{' '}
                {nursePricing.includedVisitsSenior}/mo · Family{' '}
                {nursePricing.includedVisitsFamily}/mo · then ₹
                {nursePricing.overageCopayInr}
              </p>
            )}
            <label className="ao-label">Service</label>
            <select
              className="ao-select"
              value={nurseService}
              onChange={(e) => setNurseService(e.target.value)}
            >
              {(nurseServices.length
                ? nurseServices
                : [
                    { code: 'VITALS_CHECK', label: 'Vitals & wellness check' },
                    { code: 'ANTENATAL_CHECK', label: 'Antenatal nurse check at home' },
                    { code: 'NEWBORN_CARE_VISIT', label: 'Newborn care at home' },
                  ]
              ).map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
            <div className="ao-row" style={{ marginBottom: '0.75rem' }}>
              {(
                [
                  ['ANTENATAL_CHECK', 'Antenatal'],
                  ['POSTNATAL_CARE', 'Postnatal'],
                  ['NEWBORN_CARE_VISIT', 'Newborn'],
                  ['LACTATION_SUPPORT', 'Lactation'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  className="ao-btn secondary sm"
                  onClick={() => {
                    setNurseService(code);
                    setNurseReason(
                      code === 'NEWBORN_CARE_VISIT'
                        ? 'Newborn care at home — weight, cord, feeding support'
                        : code === 'LACTATION_SUPPORT'
                          ? 'Breastfeeding / latch support at home'
                          : code === 'POSTNATAL_CARE'
                            ? 'Postnatal mother check at home'
                            : 'Antenatal nurse check at home — BP, counselling',
                    );
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="ao-label">What does the nurse need to do?</label>
            <textarea
              className="ao-textarea"
              rows={3}
              value={nurseReason}
              onChange={(e) => setNurseReason(e.target.value)}
            />
            <label className="ao-label">Home address</label>
            <input
              className="ao-input"
              value={nurseAddress}
              onChange={(e) => setNurseAddress(e.target.value)}
            />
            <button className="ao-btn" onClick={() => void requestHomeNurse()}>
              {seniorCtx ? 'Request for parent' : 'Request home nurse'}
            </button>
          </section>
          <section className="ao-card">
            <h3>Your home visits</h3>
            {nurseVisits.length === 0 && (
              <p className="ao-empty">No home nurse visits yet</p>
            )}
            {nurseVisits.map((v) => (
              <div key={v.id} style={{ marginBottom: '1rem' }}>
                <div className="ao-row">
                  <strong>{v.serviceType.replace(/_/g, ' ')}</strong>
                  <span className="ao-pill">{v.status}</span>
                </div>
                <p className="ao-muted" style={{ margin: '0.35rem 0' }}>
                  {v.reason}
                  <br />
                  {v.addressLine}, {v.city}
                  {v.preferredAt
                    ? ` · preferred ${new Date(v.preferredAt).toLocaleString()}`
                    : ''}
                  <br />
                  {v.nurse
                    ? `Nurse: ${v.nurse.name}${v.nurse.phone ? ` · ${v.nurse.phone}` : ''}`
                    : 'Nurse: pending assignment'}
                  {v.coveredByPlan
                    ? ' · Covered by plan'
                    : v.copayInr
                      ? ` · ₹${v.copayInr}`
                      : ''}
                </p>
                {v.treatmentNotes && (
                  <p className="ao-muted">Notes: {v.treatmentNotes}</p>
                )}
                {['REQUESTED', 'ASSIGNED', 'EN_ROUTE', 'ARRIVED'].includes(v.status) && (
                  <button
                    className="ao-btn secondary sm"
                    onClick={() => void cancelHomeNurse(v.id)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === 'caregiver' && (
        <div className="ao-grid">
          <section className="ao-card">
            <h3>Manage a parent’s care</h3>
            <p className="ao-muted">
              Beyond family seats — link to a senior who has their own membership. You can
              book, enroll geriatric protocols, and follow their care plans.
            </p>
            <label className="ao-label">Senior phone</label>
            <input
              className="ao-input"
              value={seniorPhoneInvite}
              onChange={(e) => setSeniorPhoneInvite(e.target.value)}
            />
            <button className="ao-btn" onClick={() => void inviteCaregiver()}>
              Invite as caregiver
            </button>
            <h4 style={{ marginTop: '1.25rem' }}>Seniors I manage</h4>
            {managing.length === 0 && (
              <p className="ao-empty">
                No links yet. Demo: invite +919900000060 (Lakshmi). Seeded ACTIVE links stay
                active if you re-invite; new links need Accept from the senior.
              </p>
            )}
            {managing.map((l) => (
              <div key={l.id} className="ao-row" style={{ marginBottom: 8 }}>
                <div>
                  <strong>{l.senior?.user.name}</strong>
                  <div className="ao-muted">
                    {l.senior?.user.phone} · {l.status} · {l.relationship}
                  </div>
                </div>
                {l.status === 'ACTIVE' ? (
                  <button
                    className="ao-btn sm"
                    onClick={() => void openSeniorContext(l.senior!.id)}
                  >
                    Manage
                  </button>
                ) : (
                  <span className="ao-pill">Awaiting accept</span>
                )}
                <button
                  className="ao-btn secondary sm"
                  onClick={() => void revokeCaregiver(l.id)}
                >
                  Revoke
                </button>
              </div>
            ))}
          </section>

          <section className="ao-card">
            <h3>My caregivers</h3>
            <p className="ao-muted">
              If you are a senior, accept or revoke people who can manage your care.
            </p>
            {myCaregivers.length === 0 && (
              <p className="ao-empty">No caregiver invites</p>
            )}
            {myCaregivers.map((l) => (
              <div key={l.id} className="ao-row" style={{ marginBottom: 8 }}>
                <div>
                  <strong>{l.caregiver?.name ?? 'Caregiver'}</strong>
                  <div className="ao-muted">
                    {l.caregiver?.phone} · {l.status}
                  </div>
                </div>
                {l.status === 'PENDING' && (
                  <button
                    className="ao-btn sm"
                    onClick={() => void acceptCaregiver(l.id)}
                  >
                    Accept
                  </button>
                )}
                <button
                  className="ao-btn secondary sm"
                  onClick={() => void revokeCaregiver(l.id)}
                >
                  Revoke
                </button>
              </div>
            ))}
          </section>

          {seniorCtx && (
            <section className="ao-card">
              <h3>Active: {seniorCtx.senior.name}</h3>
              <p className="ao-muted">
                Plan:{' '}
                {seniorCtx.senior.membership?.plan?.name ?? 'None — activate Senior Care'}
              </p>
              {!seniorCtx.senior.membership && (
                <button className="ao-btn" onClick={() => void subscribeSeniorPlan()}>
                  Activate Senior Care (₹299)
                </button>
              )}
              <h4>Geriatric protocols</h4>
              <div className="ao-row">
                {(
                  [
                    'FALLS_PREVENTION',
                    'POLYPHARMACY',
                    'COGNITION_SCREEN',
                  ] as const
                ).map((code) => (
                  <button
                    key={code}
                    className="ao-btn secondary sm"
                    onClick={() => void enrollForSenior(code)}
                  >
                    {code.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <h4 style={{ marginTop: '1rem' }}>Care plans</h4>
              {seniorCtx.carePlans.map((cp) => (
                <div key={cp.id} style={{ marginBottom: '0.75rem' }}>
                  <strong>{cp.protocolCode}</strong>
                  <ul className="ao-muted">
                    {cp.tasks?.slice(0, 3).map((t) => (
                      <li key={t.id}>
                        {t.title} · {t.status}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <h4>Book for them</h4>
              {slots.slice(0, 4).map((s) => (
                <div key={s.id} className="ao-row" style={{ marginBottom: 6 }}>
                  <span>
                    {new Date(s.startsAt).toLocaleString()} · {s.clinician.user.name}
                  </span>
                  <button
                    className="ao-btn sm"
                    disabled={!seniorCtx.link.canBook}
                    onClick={() => void bookForSenior(s.id)}
                  >
                    Book
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {tab === 'family' && (
        <section className="ao-card">
          <h3>Family seats</h3>
          <p className="ao-muted">Family Care covers up to 4 seats with guardian rules.</p>
          {family.length === 0 && <p className="ao-empty">No additional seats yet</p>}
          <table className="ao-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Relation</th>
              </tr>
            </thead>
            <tbody>
              {family.map((f) => (
                <tr key={f.id}>
                  <td>{f.user.name}</td>
                  <td>{f.user.phone ?? '—'}</td>
                  <td>{f.relationshipToGuardian ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4>Add seat</h4>
          <input
            className="ao-input"
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="Name"
          />
          <input
            className="ao-input"
            value={familyPhone}
            onChange={(e) => setFamilyPhone(e.target.value)}
            placeholder="Phone"
          />
          <button className="ao-btn" onClick={() => void addFamily()}>
            Add family seat
          </button>
        </section>
      )}

      {tab === 'records' && (
        <div className="ao-grid">
          <section className="ao-card" style={{ gridColumn: '1 / -1' }}>
            <div className="ao-banner">
              Lifelong document vault — keep every report in one place and know your
              complete health picture.
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.75rem',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <h3 style={{ margin: 0, flex: 1 }}>Complete health report</h3>
              <button
                className="ao-btn secondary"
                type="button"
                onClick={() =>
                  void loadHealthReport()
                    .then(() => setMessage('Health report refreshed'))
                    .catch((e) =>
                      setError(e instanceof Error ? e.message : 'Report failed'),
                    )
                }
              >
                Refresh report
              </button>
            </div>
            {!healthReport && (
              <button
                className="ao-btn"
                type="button"
                onClick={() =>
                  void loadHealthReport().catch((e) =>
                    setError(e instanceof Error ? e.message : 'Report failed'),
                  )
                }
              >
                Load complete report
              </button>
            )}
            {healthReport && (
              <>
                <p className="ao-muted">
                  {healthReport.member.name}
                  {healthReport.member.bloodGroup
                    ? ` · ${healthReport.member.bloodGroup}`
                    : ''}
                  {healthReport.member.city ? ` · ${healthReport.member.city}` : ''}
                  {healthReport.membership?.plan
                    ? ` · ${healthReport.membership.plan}`
                    : ''}
                  <br />
                  Generated {new Date(healthReport.generatedAt).toLocaleString()}
                </p>
                <div className="ao-stats">
                  <div className="ao-stat">
                    <strong>{healthReport.summary.documents}</strong>
                    <span>Documents</span>
                  </div>
                  <div className="ao-stat">
                    <strong>{healthReport.summary.encounters}</strong>
                    <span>Encounters</span>
                  </div>
                  <div className="ao-stat">
                    <strong>{healthReport.summary.labs}</strong>
                    <span>Lab orders</span>
                  </div>
                  <div className="ao-stat">
                    <strong>{healthReport.summary.vitalReadings}</strong>
                    <span>Vital readings</span>
                  </div>
                  <div className="ao-stat">
                    <strong>{healthReport.summary.allergies}</strong>
                    <span>Allergies</span>
                  </div>
                  <div className="ao-stat">
                    <strong>{healthReport.summary.conditions}</strong>
                    <span>Conditions</span>
                  </div>
                </div>
                {healthReport.member.chronicFlags?.length ? (
                  <p>
                    <strong>Chronic flags: </strong>
                    {healthReport.member.chronicFlags.join(', ')}
                  </p>
                ) : null}
                {healthReport.allergies.length > 0 && (
                  <>
                    <h4>Allergies</h4>
                    <ul>
                      {healthReport.allergies.map((a) => (
                        <li key={a.id}>
                          {a.substance}
                          {a.severity ? ` · ${a.severity}` : ''}
                          {a.severity ? ` · ${a.severity}` : ''}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {healthReport.conditions.length > 0 && (
                  <>
                    <h4>Conditions</h4>
                    <ul>
                      {healthReport.conditions.map((c) => (
                        <li key={c.id}>
                          {c.display}
                          {c.clinicalStatus ? ` · ${c.clinicalStatus}` : ''}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {healthReport.latestVitals.length > 0 && (
                  <>
                    <h4>Latest vitals & labs</h4>
                    <div style={{ overflowX: 'auto' }}>
                      <table className="ao-table">
                        <thead>
                          <tr>
                            <th>Metric</th>
                            <th>Value</th>
                            <th>When</th>
                          </tr>
                        </thead>
                        <tbody>
                          {healthReport.latestVitals.map((v) => (
                            <tr key={v.code}>
                              <td>{v.label}</td>
                              <td>
                                {v.value}
                                {v.unit ? ` ${v.unit}` : ''}
                              </td>
                              <td>{new Date(v.recordedAt).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {healthReport.recentMedications.length > 0 && (
                  <>
                    <h4>Recent medications</h4>
                    <ul>
                      {healthReport.recentMedications.map((m) => (
                        <li key={m.id}>
                          {m.drugName}
                          {m.dose ? ` · ${m.dose}` : ''} ·{' '}
                          {new Date(m.createdAt).toLocaleDateString()}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {healthReport.recentLabs.length > 0 && (
                  <>
                    <h4>Recent lab orders</h4>
                    <ul>
                      {healthReport.recentLabs.map((l) => (
                        <li key={l.id}>
                          {(l.tests ?? []).join(', ') || 'Lab'} · {l.status} ·{' '}
                          {new Date(l.createdAt).toLocaleDateString()}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {healthReport.recentEncounters.length > 0 && (
                  <>
                    <h4>Recent encounters</h4>
                    <ul>
                      {healthReport.recentEncounters.map((e) => (
                        <li key={e.id}>
                          {new Date(e.createdAt).toLocaleDateString()}
                          {e.soapAssessment ? ` — ${e.soapAssessment}` : ''}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </section>

          <section className="ao-card" style={{ gridColumn: '1 / -1' }}>
            <h3>Document vault</h3>
            <p className="ao-muted">
              Upload labs, prescriptions, imaging, discharge notes, and more. Stored for
              your whole membership life.
            </p>
            <div className="ao-grid" style={{ alignItems: 'end' }}>
              <div>
                <label className="ao-label">Document type</label>
                <select
                  className="ao-select"
                  value={docKind}
                  onChange={(e) => setDocKind(e.target.value)}
                >
                  {DOCUMENT_KINDS.map((k) => (
                    <option key={k.code} value={k.code}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ao-label">Choose file (max 15 MB)</label>
                <input
                  className="ao-input"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,image/*,application/pdf"
                  disabled={uploadingDoc}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void uploadDoc(file);
                  }}
                />
              </div>
            </div>
            {uploadingDoc && <p className="ao-muted">Uploading…</p>}
            {docs.length === 0 && (
              <p className="ao-empty">No documents yet — add your first report above.</p>
            )}
            {docs.length > 0 && (
              <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                <table className="ao-table">
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Type</th>
                      <th>Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.id}>
                        <td>
                          {d.fileName || d.objectKey.split('/').pop() || d.id}
                          {d.byteSize != null ? (
                            <span className="ao-muted">
                              {' '}
                              · {(d.byteSize / 1024).toFixed(0)} KB
                            </span>
                          ) : null}
                        </td>
                        <td>{kindLabel(d.kind)}</td>
                        <td>{new Date(d.createdAt).toLocaleDateString()}</td>
                        <td>
                          <button
                            type="button"
                            className="ao-btn secondary sm"
                            onClick={() => void downloadDoc(d)}
                          >
                            Download
                          </button>{' '}
                          <button
                            type="button"
                            className="ao-btn secondary sm"
                            onClick={() => void deleteDoc(d.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'profile' && (
        <>
          <div className="ao-banner">
            Adult health profile — save home and lab readings commonly checked for
            adults (BP, glucose, lipids, BMI, kidney/thyroid markers). Hints are
            educational only, not a diagnosis.
          </div>

          <section className="ao-card">
            <h3>Demographics</h3>
            <div className="ao-grid">
              <div>
                <label className="ao-label">Blood group</label>
                <select
                  className="ao-select"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                >
                  <option value="">Select</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Gender</label>
                <select
                  className="ao-select"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                >
                  <option value="">Select</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                  <option value="prefer_not">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="ao-label">Date of birth</label>
                <input
                  className="ao-input"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
                <label className="ao-label">City (Karnataka)</label>
                <select
                  className="ao-select"
                  value={city}
                  onChange={(e) => {
                    const next = e.target.value;
                    const def = geoCities.find((c) => c.city === next);
                    const t = def?.talukas?.[0];
                    setCity(next);
                    setTaluka(t?.name ?? '');
                    setLocality(t?.villages[0] ?? '');
                  }}
                >
                  {geoCities.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Taluk</label>
                <select
                  className="ao-select"
                  value={taluka}
                  onChange={(e) => {
                    const next = e.target.value;
                    const def = geoCities.find((c) => c.city === city);
                    const t = def?.talukas?.find((x) => x.name === next);
                    setTaluka(next);
                    setLocality(t?.villages[0] ?? '');
                  }}
                >
                  {(
                    geoCities.find((c) => c.city === city)?.talukas ?? []
                  ).map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <label className="ao-label">Village / locality</label>
                <select
                  className="ao-select"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                >
                  {(
                    geoCities
                      .find((c) => c.city === city)
                      ?.talukas?.find((t) => t.name === taluka)?.villages ?? []
                  ).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button className="ao-btn" onClick={() => void saveProfile()}>
              Save demographics
            </button>
          </section>

          <section className="ao-card">
            <h3>Latest adult health readings</h3>
            {!vitalsPack && <p className="ao-empty">Loading metrics…</p>}
            {vitalsPack && (
              <>
                <div className="ao-stats">
                  {(
                    [
                      ['bp_systolic', 'bp_diastolic', 'BP'],
                      ['glucose_fasting', null, 'Fasting glucose'],
                      ['hba1c', null, 'HbA1c'],
                      ['bmi', null, 'BMI'],
                      ['heart_rate', null, 'Pulse'],
                    ] as const
                  ).map(([a, b, label]) => {
                    const left = vitalsPack.latest[a];
                    const right = b ? vitalsPack.latest[b] : null;
                    const display =
                      a === 'bp_systolic' && left
                        ? `${left.value}/${right?.value ?? '—'}`
                        : left?.value ?? '—';
                    const unit =
                      a === 'bp_systolic'
                        ? 'mmHg'
                        : left?.unit ??
                          vitalsPack.catalog.find((m) => m.code === a)?.unit ??
                          '';
                    return (
                      <div key={label} className="ao-stat">
                        <strong>
                          {display}
                          {display !== '—' && unit ? (
                            <span style={{ fontSize: '0.7rem', marginLeft: 4 }}>
                              {unit}
                            </span>
                          ) : null}
                        </strong>
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="ao-tabs" style={{ marginTop: '0.5rem' }}>
                  {vitalsPack.categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`ao-tab ${metricCategory === c.id ? 'active' : ''}`}
                      onClick={() => setMetricCategory(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="ao-grid">
                  {vitalsPack.catalog
                    .filter((m) => m.category === metricCategory)
                    .map((m) => (
                      <div key={m.code}>
                        <label className="ao-label">
                          {m.label} ({m.unit})
                        </label>
                        <input
                          className="ao-input"
                          inputMode="decimal"
                          placeholder={vitalsPack.latest[m.code]?.value ?? '—'}
                          value={metricDraft[m.code] ?? ''}
                          onChange={(e) =>
                            setMetricDraft({
                              ...metricDraft,
                              [m.code]: e.target.value,
                            })
                          }
                        />
                        {m.adultHint && (
                          <div className="ao-muted" style={{ marginTop: -8, marginBottom: 8 }}>
                            {m.adultHint}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
                <div className="ao-row">
                  <button className="ao-btn" onClick={() => void saveHealthMetrics()}>
                    Save health readings
                  </button>
                  <button
                    className="ao-btn secondary"
                    onClick={() => void loadHealthProfile()}
                  >
                    Reload
                  </button>
                </div>
              </>
            )}
          </section>

          <section className="ao-card">
            <h3>Reading history</h3>
            {!vitalsPack?.history?.length && (
              <p className="ao-empty">No readings saved yet.</p>
            )}
            {!!vitalsPack?.history?.length && (
              <table className="ao-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Metric</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {vitalsPack.history.slice(0, 40).map((h) => {
                    const label =
                      vitalsPack.catalog.find((m) => m.code === h.code)?.label ??
                      h.code;
                    return (
                      <tr key={h.id}>
                        <td>{new Date(h.recordedAt).toLocaleString()}</td>
                        <td>{label}</td>
                        <td>
                          {h.value} {h.unit ?? ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </Shell>
  );
}
