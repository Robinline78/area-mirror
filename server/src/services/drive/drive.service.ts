import { randomUUID } from 'node:crypto';
import type {
  ActionContext,
  PollResult,
  ReactionContext,
  ServiceDefinition,
} from '../catalog/service-definition.js';
import { googleOAuth } from '../google/google-oauth.js';

const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
const FOLDER_ID_PATTERN = /^[\w-]+$/;
const FOLDER_LINK_PATTERN = /\/folders\/([\w-]+)/;
const MAX_NAME_LENGTH = 255;

/** Google peut lister un fichier avec du retard : chaque poll relit les dernières minutes. */
const OVERLAP_MS = 10 * 60_000;

/** Marque posée sur les fichiers créés par AREA, visible de cette application seulement. */
const CREATED_BY_AREA = { createdBy: 'area' };

const FOLDER_PARAMETER = {
  name: 'folder',
  type: 'string',
  required: true,
  description: 'Folder link or folder id; "root" for My Drive',
} as const;

export const driveService: ServiceDefinition = {
  id: 'drive',
  name: 'Google Drive',
  description: 'Watch a Google Drive folder and create text files.',
  auth: 'oauth2',
  // La portée plus étroite drive.file ne montre que les fichiers créés par AREA : elle ne
  // permettrait pas de voir ceux que l'utilisateur dépose dans son dossier.
  oauth: googleOAuth('drive', ['https://www.googleapis.com/auth/drive']),
  actions: [
    {
      type: 'drive.file_added',
      name: 'New file in a folder',
      description:
        'Fires for each file created in or uploaded to the folder, not in its subfolders. Files created by AREA are ignored.',
      parameters: [FOLDER_PARAMETER],
      outputs: ['fileId', 'name', 'mimeType', 'url', 'createdAt'],
      recordedOutputs: ['fileId', 'mimeType', 'createdAt'],
      poll: (params, context) => pollFileAdded(params, context),
    },
  ],
  reactions: [
    {
      type: 'drive.create_file',
      name: 'Create a text file',
      description: 'Creates a text file in a Google Drive folder.',
      parameters: [
        FOLDER_PARAMETER,
        {
          name: 'name',
          type: 'string',
          required: true,
          description: `File name (1 to ${MAX_NAME_LENGTH} characters)`,
        },
        {
          name: 'content',
          type: 'string',
          required: true,
          description: 'Text written in the file',
        },
      ],
      outputs: ['fileId', 'name', 'url', 'createdAt'],
      recordedOutputs: ['fileId', 'createdAt'],
      run: (params, context) => createFile(params, context),
    },
  ],
};

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  createdTime: string;
  appProperties?: Record<string, string>;
}

/**
 * Le curseur vaut `<dossier>|<date>` : la date à partir de laquelle chercher. Elle recule de
 * OVERLAP_MS sur l'heure du poll, sans jamais passer avant le premier poll. Un fichier relu
 * garde le même id d'événement : le hook ne le traite pas deux fois (ADR-0006).
 */
export async function pollFileAdded(
  params: Record<string, unknown>,
  { cursor, now, signal, accessToken }: ActionContext,
  fetchFn: typeof fetch = fetch,
): Promise<PollResult> {
  const folder = parseFolder(params.folder);
  const prefix = `${folder}|`;
  if (!cursor?.startsWith(prefix)) {
    return { events: [], cursor: prefix + now.toISOString() };
  }
  const since = cursor.slice(prefix.length);

  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `'${folder}' in parents and trashed = false and mimeType != '${FOLDER_MIME_TYPE}' and createdTime > '${since}'`,
      orderBy: 'createdTime',
      pageSize: '100',
      fields:
        'nextPageToken,files(id,name,mimeType,webViewLink,createdTime,appProperties)',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await requestDrive<{
      files?: DriveFile[];
      nextPageToken?: string;
    }>(`${FILES_URL}?${query}`, { signal }, accessToken, fetchFn);
    files.push(...(page.files ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);

  const overlapStart = new Date(now.getTime() - OVERLAP_MS).toISOString();
  return {
    events: files
      // Sinon, un workflow qui écrit dans le dossier qu'il surveille se relancerait sans fin.
      .filter((file) => file.appProperties?.createdBy !== CREATED_BY_AREA.createdBy)
      .map((file) => ({
        id: file.id,
        payload: {
          fileId: file.id,
          name: file.name,
          mimeType: file.mimeType,
          url: file.webViewLink,
          createdAt: file.createdTime,
        },
      })),
    // Deux dates ISO en UTC se comparent comme du texte.
    cursor: prefix + (overlapStart > since ? overlapStart : since),
  };
}

export async function createFile(
  params: Record<string, unknown>,
  { signal, accessToken }: ReactionContext,
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const metadata = {
    name: parseName(params.name),
    mimeType: 'text/plain',
    parents: [parseFolder(params.folder)],
    appProperties: CREATED_BY_AREA,
  };
  if (typeof params.content !== 'string') {
    throw new Error('content must be a string');
  }

  // Un seul appel pour le nom et le contenu : jamais de fichier vide si le second échouait.
  const boundary = randomUUID();
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    params.content,
    `--${boundary}--`,
    '',
  ].join('\r\n');

  const query = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,webViewLink,createdTime',
    supportsAllDrives: 'true',
  });
  const file = await requestDrive<DriveFile>(
    `${UPLOAD_URL}?${query}`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
      signal,
    },
    accessToken,
    fetchFn,
  );
  return {
    fileId: file.id,
    name: file.name,
    url: file.webViewLink,
    createdAt: file.createdTime,
  };
}

async function requestDrive<T>(
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal: AbortSignal;
  },
  accessToken: string | undefined,
  fetchFn: typeof fetch,
): Promise<T> {
  if (!accessToken) throw new Error('Reconnect your drive account');

  let response: Response;
  try {
    response = await fetchFn(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
    });
  } catch {
    // L'erreur d'origine peut contenir la requête, donc le token.
    throw new Error('Google Drive request failed');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw driveError(response.status, body);
  if (typeof body !== 'object' || body === null) {
    throw new Error('Google Drive returned an unreadable response');
  }
  return body as T;
}

function driveError(status: number, body: unknown): Error {
  if (status === 401) return new Error('Reconnect your drive account');
  if (status === 404) {
    return new Error(
      'Google Drive folder not found, or not shared with the connected account',
    );
  }
  // Seul le code court de Google est repris (« accessNotConfigured »), pas son message.
  const reason = (body as { error?: { errors?: { reason?: unknown }[] } } | null)
    ?.error?.errors?.[0]?.reason;
  const detail =
    typeof reason === 'string' && /^\w{1,60}$/.test(reason) ? ` (${reason})` : '';
  return new Error(`Google Drive failed with status ${status}${detail}`);
}

/** Accepte un id ou le lien copié depuis Google Drive. L'id est inséré dans une requête `q`. */
function parseFolder(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const id = FOLDER_LINK_PATTERN.exec(text)?.[1] ?? text;
  if (!FOLDER_ID_PATTERN.test(id)) {
    throw new Error('folder must be a Google Drive folder link or id');
  }
  return id;
}

function parseName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > MAX_NAME_LENGTH) {
    throw new Error(`name must have 1 to ${MAX_NAME_LENGTH} characters`);
  }
  return name;
}
