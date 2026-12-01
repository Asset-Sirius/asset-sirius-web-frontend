import api, { setAuthToken } from '../lib/api';
import { env } from '../env';
import type { ModuleKey, Permission } from '../data';

export type LoginRequest = {
  email: string;
  password: string;
};

export type RegisterRequest = {
  email: string;
  password: string;
  fkGerente?: string | number | null;
  fkGestorFundo?: string | number | null;
  fkPerfil?: string | number | null;
};

export type PermissionMap = Record<ModuleKey, Partial<Record<Permission, boolean>>>;

export type AuthUser = {
  id: string;
  email: string;
  isAdm: boolean;
  fkGerente?: string | null;
  fkGestorFundo?: string | null;
  profile: { id: string; name: string; active: boolean } | null;
  permissions: PermissionMap;
};

// Resposta de POST /api/auth/login
export type AuthResponse = {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number; // segundos
  user: AuthUser;
};

// O token fica no sessionStorage (some ao fechar a aba). Vulnerável a XSS:
// para produção, considerar cookie HttpOnly.
const TOKEN_KEY = 'asset-sirius.token';
const EXPIRES_KEY = 'asset-sirius.token-expires-at';

const USE_MOCK_AUTH = env('VITE_USE_MOCK_AUTH') === 'true';

function mockUser(email: string): AuthUser {
  const isAnalyst = email.toLowerCase().includes('analista');
  return {
    id: 'local-user',
    email,
    isAdm: !isAnalyst,
    profile: { id: isAnalyst ? '2' : '1', name: isAnalyst ? 'Analista' : 'Administrador', active: true },
    permissions: isAnalyst
      ? { dashboard1: { view: true }, dashboard2: { view: true }, employees: {}, profiles: {} }
      : {
          dashboard1: { view: true },
          dashboard2: { view: true },
          employees: { view: true, create: true, edit: true, delete: true },
          profiles: { view: true, create: true, edit: true, delete: true },
        },
  };
}

function saveToken(token: string, expiresIn: number) {
  setAuthToken(token);
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(EXPIRES_KEY, String(Date.now() + expiresIn * 1000));
  } catch {
    // storage indisponível (modo privado etc.): token fica só em memória
  }
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  if (USE_MOCK_AUTH) {
    if (email.toLowerCase().includes('bloqueado')) {
      throw Object.assign(new Error('Acesso bloqueado'), { status: 423 });
    }

    if (email.toLowerCase().includes('offline')) {
      throw Object.assign(new Error('Servidor indisponível'), { status: 0 });
    }

    const res: AuthResponse = { accessToken: 'mock-token', tokenType: 'Bearer', expiresIn: 3600, user: mockUser(email) };
    saveToken(res.accessToken, res.expiresIn);
    return res;
  }

  try {
    const res = await api.post<AuthResponse>('/api/auth/login', { email, password });
    saveToken(res.accessToken, res.expiresIn);
    return res;
  } catch (err: any) {
    const status = err?.status ?? (err?.body && err.body.status) ?? null;
    const bodyMessage = err?.body && (err.body.message || err.body?.msg || null);

    if (status === 400) {
      const e = new Error(bodyMessage || 'Missing email or password');
      (e as any).status = 400;
      throw e;
    }

    if (status === 401) {
      const e = new Error(bodyMessage || 'Invalid credentials');
      (e as any).status = 401;
      throw e;
    }

    // propagate other errors (including timeouts/status=0) unchanged
    throw err;
  }
}

/** Busca o usuário logado e suas permissões atuais (GET /api/auth/me). */
export async function fetchMe(): Promise<AuthUser> {
  if (USE_MOCK_AUTH) {
    return mockUser('admin@assetsirius.com.br');
  }
  const res = await api.get<{ user: AuthUser }>('/api/auth/me');
  return res.user;
}

/** Cadastro de usuário: exige estar logado com permissão employees:create. */
export async function register(payload: RegisterRequest): Promise<{ user: AuthUser }> {
  return api.post('/api/auth/register', payload);
}

/** Carrega o token salvo (se ainda não expirou) para o cliente da API. */
export function loadTokenFromStorage(): string | null {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const expiresAt = Number(sessionStorage.getItem(EXPIRES_KEY) || 0);
    if (!token || (expiresAt && Date.now() >= expiresAt)) {
      clearAuth();
      return null;
    }
    setAuthToken(token);
    return token;
  } catch {
    return null;
  }
}

export function hasStoredToken(): boolean {
  try {
    return !!sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return false;
  }
}

export function clearAuth() {
  setAuthToken(null);
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRES_KEY);
  } catch {
    // ignore
  }
}
