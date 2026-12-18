import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';

import { api, type Alert, type PatientRow, type Progress, type SessionRow, type User } from './api';
import { DomainChart } from './charts';

const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const DOMAIN_ORDER = ['memory', 'attention', 'executive', 'language', 'visual'];
const DOMAIN_SHORT: Record<string, string> = {
  memory: 'Memory',
  attention: 'Attention',
  executive: 'Executive',
  language: 'Language',
  visual: 'Visual',
};
const DEMO = [
  { email: 'dr.shah@demo.anciana.app', label: 'Dr. Priya Shah (provider)' },
  { email: 'maria@demo.anciana.app', label: 'Maria Reid (caregiver)' },
];

function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = async (e: string, p: string) => {
    setError(null);
    try {
      onLogin(await api.login(e, p));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <main className="login">
      <h1>
        Anciana <span className="muted">Care Portal</span>
      </h1>
      <p className="muted">For clinicians and family caregivers following a participant's cognitive training.</p>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          go(email, pin);
        }}
      >
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" />
        </label>
        <label>
          PIN
          <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Sign in</button>
      </form>
      <div className="demo">
        <p className="muted">Demo accounts (PIN 1234)</p>
        {DEMO.map((d) => (
          <button key={d.email} className="secondary" onClick={() => go(d.email, '1234')}>
            {d.label}
          </button>
        ))}
      </div>
    </main>
  );
}

function AlertBanner({ alerts, patients, onAck }: { alerts: Alert[]; patients: PatientRow[]; onAck: (id: number) => void }) {
  if (!alerts.length) return null;
  return (
    <section className="alerts" aria-label="Safety alerts">
      {alerts.map((a) => (
        <div key={a.id} className="alert">
          <div>
            <strong>
              ⚠ {patients.find((p) => p.id === a.user_id)?.name ?? 'Participant'} · {a.category.replace('_', ' ')}
            </strong>
            <span className="muted"> · {new Date(a.created_at).toLocaleString('en-CA')}</span>
            <p>“{a.transcript}”</p>
          </div>
          <button className="secondary" onClick={() => onAck(a.id)}>
            Mark handled
          </button>
        </div>
      ))}
    </section>
  );
}

function PatientTable({ patients, onOpen }: { patients: PatientRow[]; onOpen: (id: number) => void }) {
  return (
    <table className="patients">
      <thead>
        <tr>
          <th>Participant</th>
          <th>Last session</th>
          <th className="num">This week</th>
          <th className="num">Streak</th>
          {DOMAIN_ORDER.map((d) => (
            <th key={d} className="num">
              {DOMAIN_SHORT[d]} level
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {patients.map((p) => (
          <tr key={p.id} onClick={() => onOpen(p.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(p.id)}>
            <td>
              <strong>{p.name}</strong>
              <div className="muted small">
                {p.relationship}
                {p.birth_year ? ` · born ${p.birth_year}` : ''}
              </div>
            </td>
            <td>{p.summary.last_session ?? 'Never'}</td>
            <td className="num">{p.summary.sessions_this_week}</td>
            <td className="num">{p.summary.day_streak} d</td>
            {DOMAIN_ORDER.map((d) => (
              <td key={d} className="num">
                {p.levels[d] ?? '–'}
                <div className="muted small">{pct(p.recent_accuracy[d])}</div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SessionList({ sessions }: { sessions: SessionRow[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <table className="sessions">
      <thead>
        <tr>
          <th>Date</th>
          <th>Status</th>
          <th className="num">Exercises</th>
          <th className="num">Accuracy</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {sessions.map((s) => (
          <Fragment key={s.id}>
            <tr>
              <td>{new Date(s.started_at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</td>
              <td>{s.status}</td>
              <td className="num">{s.turns.filter((t) => t.phase === 'ask').length}</td>
              <td className="num">{pct(s.accuracy)}</td>
              <td>
                <button className="link" onClick={() => setOpen(open === s.id ? null : s.id)}>
                  {open === s.id ? 'Hide transcript' : 'Transcript'}
                </button>
              </td>
            </tr>
            {open === s.id && (
              <tr className="transcript-row">
                <td colSpan={5}>
                  <ol className="transcript">
                    {s.turns.map((t) => (
                      <li key={t.id}>
                        <div className="small muted">
                          {DOMAIN_SHORT[t.domain]} · level {t.level}
                          {t.phase === 'setup' ? ' · memorise' : ''}
                          {t.latency_s != null ? ` · answered in ${t.latency_s.toFixed(1)}s` : ''}
                          {t.accuracy != null ? ` · ${pct(t.accuracy)}` : ''}
                          {t.note ? ` · ${t.note}` : ''}
                        </div>
                        <p>
                          <b>Anciana:</b> {t.prompt}
                        </p>
                        <p>
                          <b>Participant:</b> {t.transcript ?? <i className="muted">no answer</i>}
                        </p>
                      </li>
                    ))}
                  </ol>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function PatientDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  useEffect(() => {
    api.progress(id).then(setProgress);
    api.sessions(id).then((r) => setSessions(r.sessions));
  }, [id]);
  if (!progress) return <p className="muted">Loading…</p>;
  const s = progress.summary;
  return (
    <>
      <button className="link" onClick={onBack}>
        ← All participants
      </button>
      <h2>{progress.user.name}</h2>
      <div className="tiles">
        <div>
          <b>{s.sessions_completed}</b>
          <span>sessions completed</span>
        </div>
        <div>
          <b>{s.sessions_this_week}</b>
          <span>this week</span>
        </div>
        <div>
          <b>{s.day_streak}</b>
          <span>day streak</span>
        </div>
        <div>
          <b>{s.total_minutes}</b>
          <span>minutes trained</span>
        </div>
      </div>

      <h3>Adaptive difficulty by domain</h3>
      <p className="muted small">
        Levels rise after two strong answers in a row and fall after a weak one. Bars show each session's accuracy.
      </p>
      <div className="grid">
        {progress.domains.map((d) => (
          <section key={d.domain} className="card">
            <header>
              <h4>{d.label}</h4>
              <span className="level">Level {d.level}</span>
            </header>
            <DomainChart d={d} />
            <dl>
              <div>
                <dt>Recent accuracy</dt>
                <dd>{pct(d.recent_accuracy)}</dd>
              </div>
              <div>
                <dt>Median response</dt>
                <dd>{d.median_latency_s != null ? `${d.median_latency_s}s` : '–'}</dd>
              </div>
              <div>
                <dt title="How even response times are across recent answers">Pacing consistency</dt>
                <dd>{pct(d.consistency)}</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>

      <h3>Sessions and transcripts</h3>
      <SessionList sessions={sessions} />
    </>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    if (!api.hasToken()) {
      setReady(true);
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => api.logout())
      .finally(() => setReady(true));
  }, []);

  const load = useCallback(() => {
    api.patients().then((r) => {
      setPatients(r.patients);
      setAlerts(r.alerts);
    });
  }, []);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (!ready) return null;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="top">
        <strong>Anciana</strong> <span className="muted">Care Portal</span>
        <span className="spacer" />
        <span className="muted">{user.name}</span>
        <button
          className="link"
          onClick={() => {
            api.logout();
            setUser(null);
          }}
        >
          Sign out
        </button>
      </header>
      <main>
        <AlertBanner alerts={alerts} patients={patients} onAck={(id) => api.acknowledge(id).then(load)} />
        {selected == null ? (
          <>
            <h2>{user.role === 'provider' ? 'Your participants' : 'Your family'}</h2>
            <PatientTable patients={patients} onOpen={setSelected} />
          </>
        ) : (
          <PatientDetail id={selected} onBack={() => setSelected(null)} />
        )}
      </main>
    </div>
  );
}
