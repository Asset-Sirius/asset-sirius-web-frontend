import api from '../lib/api';
import { env } from '../env';
import { INITIAL_PROFILES, type Profile } from '../data';

const USE_MOCK_AUTH = env('VITE_USE_MOCK_AUTH') === 'true';

type ProfileDto = Omit<Profile, 'updatedAt'> & { updatedAt: string | null };

export type ProfilePayload = Pick<Profile, 'name' | 'description' | 'status' | 'permissions'>;

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso)
    .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(/\./g, '')
    .replace(/ de /g, ' ');
}

function fromDto(p: ProfileDto): Profile {
  return {
    ...p,
    status: p.status === 'inactive' ? 'inactive' : 'active',
    updatedAt: formatDate(p.updatedAt),
  };
}

let mockRows: Profile[] = INITIAL_PROFILES;

export async function listProfiles(): Promise<Profile[]> {
  if (USE_MOCK_AUTH) return mockRows;
  return (await api.get<ProfileDto[]>('/api/profiles')).map(fromDto);
}

export async function createProfile(payload: ProfilePayload): Promise<Profile> {
  if (USE_MOCK_AUTH) {
    const p: Profile = { ...payload, id: Date.now().toString(), users: 0, updatedAt: formatDate(new Date().toISOString()) };
    mockRows = [p, ...mockRows];
    return p;
  }
  return fromDto(await api.post<ProfileDto>('/api/profiles', payload));
}

export async function updateProfile(id: string, payload: ProfilePayload): Promise<Profile> {
  if (USE_MOCK_AUTH) {
    const current = mockRows.find((x) => x.id === id)!;
    const p: Profile = { ...current, ...payload, updatedAt: formatDate(new Date().toISOString()) };
    mockRows = mockRows.map((x) => (x.id === id ? p : x));
    return p;
  }
  return fromDto(await api.put<ProfileDto>(`/api/profiles/${encodeURIComponent(id)}`, payload));
}

export async function deleteProfile(id: string): Promise<void> {
  if (USE_MOCK_AUTH) {
    mockRows = mockRows.filter((x) => x.id !== id);
    return;
  }
  await api.delete(`/api/profiles/${encodeURIComponent(id)}`);
}

/** Extrai a mensagem de erro devolvida pelo backend. */
export function apiErrorMessage(err: any, fallback: string): string {
  return (err?.body && typeof err.body === 'object' && err.body.message) || fallback;
}
