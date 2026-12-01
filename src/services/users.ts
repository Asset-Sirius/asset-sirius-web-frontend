import api from '../lib/api';
import { env } from '../env';
import { register } from './auth';

const USE_MOCK_AUTH = env('VITE_USE_MOCK_AUTH') === 'true';

export type UserItem = {
  id: string;
  email: string;
  isAdm: boolean;
  profile: { id: string; name: string } | null;
};

export type ProfileOption = { id: string; name: string; active: boolean };

let mockUsers: UserItem[] = [
  { id: '1', email: 'camila.andrade@assetsirius.com.br', isAdm: true, profile: { id: '1', name: 'Administrador' } },
  { id: '2', email: 'ricardo.monteiro@assetsirius.com.br', isAdm: false, profile: { id: '2', name: 'Analista' } },
  { id: '3', email: 'fernanda.lopes@assetsirius.com.br', isAdm: false, profile: { id: '3', name: 'Gestor de Relacionamento' } },
];
const mockProfiles: ProfileOption[] = [
  { id: '1', name: 'Administrador', active: true },
  { id: '2', name: 'Analista', active: true },
  { id: '3', name: 'Gestor de Relacionamento', active: true },
  { id: '4', name: 'Auditoria', active: false },
];

export async function listUsers(): Promise<UserItem[]> {
  if (USE_MOCK_AUTH) return mockUsers;
  return api.get<UserItem[]>('/api/users');
}

export async function listProfileOptions(): Promise<ProfileOption[]> {
  if (USE_MOCK_AUTH) return mockProfiles;
  return api.get<ProfileOption[]>('/api/users/profile-options');
}

/** Cadastra o usuário (POST /api/auth/register) já vinculado a um perfil. */
export async function createUser(email: string, password: string, profileId: string | null): Promise<UserItem> {
  if (USE_MOCK_AUTH) {
    const p = mockProfiles.find((x) => x.id === profileId);
    const u: UserItem = { id: Date.now().toString(), email, isAdm: false, profile: p ? { id: p.id, name: p.name } : null };
    mockUsers = [u, ...mockUsers];
    return u;
  }
  const { user } = await register({ email, password, fkPerfil: profileId });
  return { id: user.id, email: user.email, isAdm: user.isAdm, profile: user.profile ? { id: user.profile.id, name: user.profile.name } : null };
}

export async function updateUserAccess(
  id: string,
  access: { profileId?: string | null; isAdm?: boolean },
): Promise<UserItem> {
  if (USE_MOCK_AUTH) {
    const p = mockProfiles.find((x) => x.id === access.profileId);
    mockUsers = mockUsers.map((u) =>
      u.id === id
        ? {
            ...u,
            isAdm: access.isAdm ?? u.isAdm,
            profile: access.profileId === undefined ? u.profile : p ? { id: p.id, name: p.name } : null,
          }
        : u,
    );
    return mockUsers.find((u) => u.id === id)!;
  }
  return api.put<UserItem>(`/api/users/${encodeURIComponent(id)}/access`, access);
}

export async function deleteUser(id: string): Promise<void> {
  if (USE_MOCK_AUTH) {
    mockUsers = mockUsers.filter((u) => u.id !== id);
    return;
  }
  await api.delete(`/api/users/${encodeURIComponent(id)}`);
}

/** Nome de exibição derivado do e-mail (o banco não guarda nome). */
export function displayName(email: string): string {
  return email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
