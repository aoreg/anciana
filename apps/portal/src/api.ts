export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export interface SeriesPoint { date: string; session_id: number; accuracy: number; speed: number | null; level: number }
export interface DomainProgress {
  domain: string; label: string; level: number; attempts: number; recent_accuracy: number | null;
  median_latency_s: number | null; consistency: number | null; series: SeriesPoint[];
}
export interface Summary {
  sessions_completed: number; sessions_this_week: number; day_streak: number; total_minutes: number; last_session: string | null;
}
export interface Progress { user: { id: number; name: string }; summary: Summary; domains: DomainProgress[] }
export interface PatientRow {
  id: number; name: string; birth_year: number | null; relationship: string; summary: Summary;
  levels: Record<string, number>; recent_accuracy: Record<string, number | null>; flags: Flag[];
}
export interface Flag { kind: 'inactive' | 'declining' | 'struggling'; text: string }
export interface Note { id: number; text: string; created_at: string; author: string; author_role: string | null }
export interface Alert { id: number; user_id: number; category: string; transcript: string; created_at: string }
export interface TurnRow {
  id: number; phase: string; domain: string; level: number; prompt: string; transcript: string | null;
  accuracy: number | null; latency_s: number | null; level_after: number | null; note: string | null;
}
export interface SessionRow { id: number; status: string; started_at: string; ended_at: string | null; accuracy: number | null; turns: TurnRow[] }
export interface User { id: number; name: string; email: string; role: string }

let token: string | null = localStorage.getItem('anciana.portal.token');

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === 'string' ? body.detail : res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  hasToken: () => token !== null,
  async login(email: string, pin: string) {
    const r = await request<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, pin }) });
    token = r.token;
    localStorage.setItem('anciana.portal.token', r.token);
    return r.user;
  },
  logout() {
    token = null;
    localStorage.removeItem('anciana.portal.token');
  },
  me: () => request<User>('/me'),
  patients: () => request<{ patients: PatientRow[]; alerts: Alert[] }>('/patients'),
  progress: (id: number) => request<Progress>(`/patients/${id}/progress`),
  sessions: (id: number) => request<{ sessions: SessionRow[] }>(`/patients/${id}/sessions?limit=30`),
  notes: (id: number) => request<{ notes: Note[] }>(`/patients/${id}/notes`),
  addNote: (id: number, text: string) =>
    request<Note>(`/patients/${id}/notes`, { method: 'POST', body: JSON.stringify({ text }) }),
  acknowledge: (id: number) => request<{ ok: boolean }>(`/alerts/${id}/acknowledge`, { method: 'POST' }),
};
