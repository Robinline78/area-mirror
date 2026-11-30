// Appels au serveur AREA.

export type Service = {
  name: string;
  actions: { name: string; description: string }[];
  reactions: { name: string; description: string }[];
};

export type Workflow = {
  id: number;
  name: string;
  enabled: boolean;
  lastRun: { status: 'succeeded' | 'failed'; at: string } | null;
};

// Vérifie l'adresse saisie. Renvoie la clé du message d'erreur, ou null si elle est bonne.
// En release, seul https:// est accepté. En développement (allowHttp), http:// est toléré
// pour pouvoir utiliser un serveur qui tourne sur le PC.
export function checkServerUrl(url: string, allowHttp: boolean): 'invalid' | 'httpsRequired' | null {
  if (url.startsWith('https://')) return null;
  if (url.startsWith('http://')) return allowHttp ? null : 'httpsRequired';
  return 'invalid';
}

// Envoie une requête et renvoie la réponse JSON.
// Lève l'erreur « unauthorized » si le serveur répond 401 (mauvais identifiants ou token refusé).
async function request(url: string, token: string | null, options: RequestInit = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) throw new Error('unauthorized');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function getServices(serverUrl: string): Promise<Service[]> {
  const about = await request(`${serverUrl}/about.json`, null);
  return about.server.services;
}

export async function login(serverUrl: string, email: string, password: string): Promise<string> {
  const body = JSON.stringify({ email, password });
  const result = await request(`${serverUrl}/api/auth/login`, null, { method: 'POST', body });
  return result.token;
}

export async function getWorkflows(serverUrl: string, token: string): Promise<Workflow[]> {
  return request(`${serverUrl}/api/workflows`, token);
}

export async function setWorkflowEnabled(serverUrl: string, token: string, id: number, enabled: boolean) {
  const body = JSON.stringify({ enabled });
  return request(`${serverUrl}/api/workflows/${id}`, token, { method: 'PATCH', body });
}
