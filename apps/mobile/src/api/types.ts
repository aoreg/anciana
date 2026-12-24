export type Role = 'senior' | 'caregiver' | 'provider';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  birth_year?: number | null;
  joined?: string | null;
  settings: Settings;
}

export interface Settings {
  text_scale?: number;
  speech_rate?: number;
  gender?: 'female' | 'male' | 'other';
  weight?: number;
  weight_unit?: 'kg' | 'lb';
  height?: number;
  height_unit?: 'cm' | 'ft';
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  target_date?: string;
}

export interface Bucket {
  start: string;
  end: string;
  sessions: number;
  active_days: number;
  minutes: number;
  accuracy: number | null;
  consistency: number | null;
  speed: number | null;
  domains: Record<string, { attempts: number; accuracy: number | null }>;
}

export interface Turn {
  turn_id: number;
  text: string;
  phase: 'ask' | 'setup';
  domain: string;
  domain_label: string;
  index: number;
  total: number;
  time_limit_s: number | null;
  audio_b64: string | null;
  hints: string[];
  /** What the screen shows; hides word lists that the user must hear, not read. */
  display_text: string | null;
}

export interface TurnResult {
  accuracy: number;
  correct: boolean;
  domain: string;
  level_before: number;
  level_after: number;
  reason: string;
  latency_s: number | null;
}

export interface Summary {
  text: string;
  audio_b64: string | null;
  domains: { domain: string; label: string; attempts: number; accuracy: number; level_start: number; level_end: number }[];
}

export interface AnswerResponse {
  done: boolean;
  transcript?: string;
  result: TurnResult | null;
  next: Turn | null;
  summary: Summary | null;
  safety: { category: string; text: string; audio_b64: string | null } | null;
}

export interface SeriesPoint {
  date: string;
  session_id: number;
  accuracy: number;
  speed: number | null;
  level: number;
}

export interface DomainProgress {
  domain: string;
  label: string;
  level: number;
  attempts: number;
  recent_accuracy: number | null;
  median_latency_s: number | null;
  consistency: number | null;
  series: SeriesPoint[];
}

export interface Progress {
  user: { id: number; name: string };
  summary: {
    sessions_completed: number;
    sessions_this_week: number;
    day_streak: number;
    total_minutes: number;
    last_session: string | null;
  };
  domains: DomainProgress[];
  weekly: Bucket[];
  monthly: Bucket[];
}

export interface PatientRow {
  id: number;
  name: string;
  birth_year: number | null;
  relationship: string;
  summary: Progress['summary'];
  levels: Record<string, number>;
  recent_accuracy: Record<string, number | null>;
}

export interface Alert {
  id: number;
  user_id: number;
  category: string;
  transcript: string;
  created_at: string;
}

export interface Health {
  ok: boolean;
  llm: string;
  speech: string;
  server_tts: boolean;
}
