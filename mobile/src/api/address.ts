// Vérifie et normalise l'adresse du serveur saisie par l'utilisateur.
// Pas d'import de React Native ici : ce code se teste sans téléphone.

export type ServerAddressError =
  | 'empty'
  | 'invalid'
  | 'scheme'
  | 'https-required'
  | 'credentials'
  | 'query';

export type ParsedServerAddress =
  | { ok: true; address: string }
  | { ok: false; error: ServerAddressError };

export function parseServerAddress(input: string): ParsedServerAddress {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'empty' };
  if (!/^https?:\/\//i.test(text)) return { ok: false, error: 'scheme' };

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'invalid' };
  }

  if (url.protocol === 'http:' && !isLocalHost(url.hostname)) {
    return { ok: false, error: 'https-required' };
  }
  if (url.username !== '' || url.password !== '') return { ok: false, error: 'credentials' };
  if (url.search !== '' || url.hash !== '') return { ok: false, error: 'query' };

  // Sans « / » final, pour construire les routes avec ${address}/health.
  // Un chemin est conservé : le serveur peut être derrière un proxy, sous /api par exemple.
  return { ok: true, address: url.origin + url.pathname.replace(/\/+$/, '') };
}

// HTTP n'est accepté que vers le réseau local (docs/ADR/ADR-0004-http-reseau-local.md) :
// localhost, ::1, 127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12 et 192.168.0.0/16.
function isLocalHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true;

  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(hostname);
  if (ip === null) return false;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
