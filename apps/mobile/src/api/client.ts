import { Platform } from 'react-native';

import type { Alert, AnswerResponse, Health, PatientRow, Progress, Settings, Turn, User } from './types';

// Set EXPO_PUBLIC_API_URL to your computer's LAN address (e.g. http://192.168.1.20:8000) when
// running on a phone. The Android emulator reaches the host computer at 10.0.2.2.
const DEFAULT_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_URL;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let token: string | null = null;
export function setToken(value: string | null) {
  token = value;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Can't reach Anciana right now. Check your internet connection.");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : detail;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<Health>('/health'),
  login: (email: string, pin: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, pin }),
    }),
  register: (body: {
    email: string;
    pin: string;
    name: string;
    consent: boolean;
    birth_year?: number;
    settings?: Settings;
  }) =>
    request<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...body, role: 'senior' }),
    }),
  me: () => request<User>('/me'),
  updateProfile: (body: { name?: string; birth_year?: number }) =>
    request<User>('/me', { method: 'PATCH', body: JSON.stringify(body) }),
  updateSettings: (settings: Settings) =>
    request<User>('/me/settings', { method: 'PATCH', body: JSON.stringify(settings) }),
  deleteAccount: () => request<void>('/me', { method: 'DELETE' }),

  startSession: () => request<{ session_id: number; turn: Turn }>('/sessions', { method: 'POST' }),
  answer: (sessionId: number, transcript: string, latencyMs: number | null) =>
    request<AnswerResponse>(`/sessions/${sessionId}/answer`, {
      method: 'POST',
      body: JSON.stringify({ transcript, response_latency_ms: latencyMs }),
    }),
  answerAudio: async (sessionId: number, uri: string, latencyMs: number | null) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(uri)).blob();
      form.append('audio', blob, 'answer.webm');
    } else {
      // React Native's FormData accepts a file descriptor object.
      form.append('audio', { uri, name: 'answer.m4a', type: 'audio/mp4' } as unknown as Blob);
    }
    if (latencyMs != null) form.append('response_latency_ms', String(latencyMs));
    return request<AnswerResponse>(`/sessions/${sessionId}/answer/audio`, { method: 'POST', body: form });
  },
  endSession: (sessionId: number) => request<{ status: string }>(`/sessions/${sessionId}/end`, { method: 'POST' }),

  progress: () => request<Progress>('/progress'),
  patients: () => request<{ patients: PatientRow[]; alerts: Alert[] }>('/patients'),
  patientProgress: (id: number) => request<Progress>(`/patients/${id}/progress`),
  acknowledgeAlert: (id: number) => request<{ ok: boolean }>(`/alerts/${id}/acknowledge`, { method: 'POST' }),
};
