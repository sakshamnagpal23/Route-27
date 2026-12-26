import type { AppState } from '../types/travel';

export interface CloudUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthResponse {
  user: CloudUser;
  state?: AppState | null;
  updatedAt?: string | null;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function fetchCurrentSession(): Promise<AuthResponse | null> {
  return fetch('/api/auth/me', { credentials: 'include' })
    .then(async (res) => {
      if (res.status === 401 || res.status === 404) return null;
      if (!res.ok) return null;
      return (await res.json()) as AuthResponse;
    })
    .catch(() => null);
}

export function registerAccount(payload: {
  email: string;
  password: string;
  name: string;
  initialState?: AppState;
}): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export function pushCloudState(state: AppState): Promise<{ ok: boolean; updatedAt: string }> {
  return requestJson<{ ok: boolean; updatedAt: string }>('/api/state', {
    method: 'PUT',
    body: JSON.stringify({ state }),
  });
}

export interface SharedSplitResponse {
  shareCode: string;
  shareUrl?: string;
  tripTitle: string;
  currencyCode: string;
  split?: import('../types/travel').TripSplit;
  version: number;
  updatedAt: string;
}

export function publishSharedSplit(payload: {
  tripId: string;
  tripTitle: string;
  currencyCode: string;
  split: import('../types/travel').TripSplit;
}): Promise<SharedSplitResponse> {
  return requestJson<SharedSplitResponse>('/api/splits/publish', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function revokeSharedSplit(tripId: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/splits/publish', {
    method: 'DELETE',
    body: JSON.stringify({ tripId }),
  });
}

export function fetchSharedSplit(code: string): Promise<SharedSplitResponse> {
  return requestJson<SharedSplitResponse>(`/api/splits/${encodeURIComponent(code)}`, {
    method: 'GET',
  });
}

export async function updateSharedSplit(
  code: string,
  split: import('../types/travel').TripSplit,
  version?: number
): Promise<{
  ok?: boolean;
  version?: number;
  updatedAt?: string;
  conflict?: SharedSplitResponse;
  error?: string;
}> {
  const response = await fetch(`/api/splits/${encodeURIComponent(code)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ split, version }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    version?: number;
    updatedAt?: string;
    latest?: SharedSplitResponse;
    error?: string;
  };
  if (response.status === 409 && data.latest) {
    return { conflict: data.latest, error: data.error };
  }
  if (!response.ok) {
    throw new Error(data.error || `Failed to save split (${response.status})`);
  }
  return { ok: true, version: data.version, updatedAt: data.updatedAt };
}
