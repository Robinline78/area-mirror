// Client HTTP minimal du faux serveur AREA.
// Dans le vrai projet, ce fichier sera remplacé par le client généré depuis l'OpenAPI,
// partagé avec le web.

export type Service = {
  name: string;
  actions: { name: string; description: string }[];
  reactions: { name: string; description: string }[];
};

export type About = {
  client: { host: string };
  server: { current_time: number; services: Service[] };
};

export type Workflow = {
  id: number;
  name: string;
  enabled: boolean;
  lastRun: { status: 'succeeded' | 'failed' | 'running'; at: string } | null;
};

export class ApiError extends Error {
  constructor(
    readonly kind: 'network' | 'unauthorized' | 'http',
    readonly status?: number,
  ) {
    super(kind === 'http' ? `HTTP ${status}` : kind);
  }
}

export type UrlCheck =
  | { ok: true; url: string }
  | { ok: false; reason: 'invalid' | 'https_required' };

/**
 * Vérifie l'adresse saisie par l'utilisateur.
 * En release (allowHttp = false), seul HTTPS est accepté : le token ne doit jamais
 * circuler en clair. Android bloque aussi le HTTP en clair de son côté depuis la version 9.
 * Pas de `new URL()` : son implémentation est incomplète dans React Native.
 */
export function checkServerUrl(raw: string, allowHttp: boolean): UrlCheck {
  const value = raw.trim().replace(/\/+$/, '');
  const m = /^(https?):\/\/[^\s/?#@]+(:\d{1,5})?(\/[^\s?#]*)?$/i.exec(value);
  if (!m) return { ok: false, reason: 'invalid' };
  if (m[1].toLowerCase() === 'http' && !allowHttp) return { ok: false, reason: 'https_required' };
  return { ok: true, url: value };
}

const TIMEOUT_MS = 8000;

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch {
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw new ApiError('unauthorized', 401);
  if (!res.ok) throw new ApiError('http', res.status);
  return (await res.json()) as T;
}

export function createApi(baseUrl: string, token: string | null) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  return {
    about: () => request<About>(`${baseUrl}/about.json`),
    login: (email: string, password: string) =>
      request<{ token: string }>(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, password }),
      }),
    workflows: () => request<Workflow[]>(`${baseUrl}/api/workflows`, { headers }),
    setEnabled: (id: number, enabled: boolean) =>
      request<Workflow>(`${baseUrl}/api/workflows/${id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ enabled }),
      }),
  };
}

export type Api = ReturnType<typeof createApi>;
