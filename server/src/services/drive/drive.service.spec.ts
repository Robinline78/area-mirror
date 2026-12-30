import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceCatalog } from '../catalog/service-catalog.js';
import { ServicesModule } from '../services.module.js';
import { createFile, driveService, pollFileAdded } from './drive.service.js';

const FOLDER = '1AbC_def-456';
const NOW = new Date('2027-01-05T10:00:00.000Z');
const signal = new AbortController().signal;

const file = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: `${id}.pdf`,
  mimeType: 'application/pdf',
  webViewLink: `https://drive.google.com/file/d/${id}/view`,
  createdTime: '2027-01-05T09:59:00.000Z',
  ...extra,
});

function replies(...bodies: unknown[]) {
  const mock = vi.fn<typeof fetch>();
  for (const body of bodies) mock.mockResolvedValueOnce(Response.json(body));
  return mock;
}
const replyError = (status: number, body: unknown = {}) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }));

const poll = (
  fetchMock: typeof fetch,
  cursor: string | undefined,
  { folder = FOLDER, now = NOW, accessToken = 'token' as string | undefined } = {},
) => pollFileAdded({ folder }, { cursor, now, signal, accessToken }, fetchMock);

const urlOf = (mock: ReturnType<typeof replies>, call = 0) =>
  new URL(mock.mock.calls[call][0] as string);

describe('drive.file_added', () => {
  it('starts from now, without calling Google, on the first poll', async () => {
    const fetchMock = replies();
    await expect(poll(fetchMock, undefined)).resolves.toEqual({
      events: [],
      cursor: `${FOLDER}|${NOW.toISOString()}`,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts again from now when the folder of the workflow changes', async () => {
    const fetchMock = replies();
    const result = await poll(fetchMock, 'other|2027-01-01T00:00:00.000Z');
    expect(result.cursor).toBe(`${FOLDER}|${NOW.toISOString()}`);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('publishes each file created in the folder since the cursor', async () => {
    const fetchMock = replies({ files: [file('a')] });
    const { events } = await poll(fetchMock, `${FOLDER}|2027-01-05T09:00:00.000Z`);

    expect(events).toEqual([
      {
        id: 'a',
        payload: {
          fileId: 'a',
          name: 'a.pdf',
          mimeType: 'application/pdf',
          url: 'https://drive.google.com/file/d/a/view',
          createdAt: '2027-01-05T09:59:00.000Z',
        },
      },
    ]);
    const url = urlOf(fetchMock);
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/drive/v3/files');
    expect(url.searchParams.get('q')).toBe(
      `'${FOLDER}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder' and createdTime > '2027-01-05T09:00:00.000Z'`,
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      signal,
      redirect: 'error',
      headers: { Authorization: 'Bearer token' },
    });
  });

  it('reads the last ten minutes again, but never before the first poll', async () => {
    const late = await poll(replies({}), `${FOLDER}|2027-01-05T09:00:00.000Z`);
    expect(late.cursor).toBe(`${FOLDER}|2027-01-05T09:50:00.000Z`);

    const recent = await poll(replies({}), `${FOLDER}|2027-01-05T09:58:00.000Z`);
    expect(recent.cursor).toBe(`${FOLDER}|2027-01-05T09:58:00.000Z`);
  });

  it('reads every page', async () => {
    const fetchMock = replies(
      { files: [file('a')], nextPageToken: 'next' },
      { files: [file('b')] },
    );
    const { events } = await poll(fetchMock, `${FOLDER}|2027-01-05T09:00:00.000Z`);
    expect(events.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(urlOf(fetchMock, 1).searchParams.get('pageToken')).toBe('next');
  });

  it('ignores files created by AREA, to avoid an endless loop', async () => {
    const fetchMock = replies({
      files: [file('a', { appProperties: { createdBy: 'area' } }), file('b')],
    });
    const { events } = await poll(fetchMock, `${FOLDER}|2027-01-05T09:00:00.000Z`);
    expect(events.map(({ id }) => id)).toEqual(['b']);
  });

  it.each([
    [`https://drive.google.com/drive/folders/${FOLDER}?usp=sharing`, FOLDER],
    [`https://drive.google.com/drive/u/1/folders/${FOLDER}`, FOLDER],
    [`  ${FOLDER} `, FOLDER],
    ['root', 'root'],
  ])('accepts %j as a folder', async (folder, id) => {
    const { cursor } = await poll(replies(), undefined, { folder });
    expect(cursor).toBe(`${id}|${NOW.toISOString()}`);
  });

  it.each(['', 'https://example.com/x', "x' or name contains 'a"])(
    'refuses %j as a folder',
    async (folder) => {
      await expect(poll(replies(), undefined, { folder })).rejects.toThrow(
        'folder must be a Google Drive folder link or id',
      );
    },
  );
});

describe('drive.create_file', () => {
  const params = { folder: FOLDER, name: ' Facture.txt ', content: 'Total : 42 €\nMerci' };

  it('sends the name and the content in one request', async () => {
    const fetchMock = replies(file('new', { name: 'Facture.txt' }));
    const result = await createFile(params, { signal, accessToken: 'token' }, fetchMock);

    expect(result).toEqual({
      fileId: 'new',
      name: 'Facture.txt',
      url: 'https://drive.google.com/file/d/new/view',
      createdAt: '2027-01-05T09:59:00.000Z',
    });
    const url = urlOf(fetchMock);
    expect(url.pathname).toBe('/upload/drive/v3/files');
    expect(url.searchParams.get('uploadType')).toBe('multipart');

    const init = fetchMock.mock.calls[0][1]!;
    expect(init).toMatchObject({ method: 'POST', signal, redirect: 'error' });
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token');
    const boundary = /^multipart\/related; boundary=(.+)$/.exec(headers['Content-Type'])![1];
    const [, metadata, content, end] = (init.body as string).split(`--${boundary}`);
    expect(JSON.parse(metadata.split('\r\n\r\n')[1])).toEqual({
      name: 'Facture.txt',
      mimeType: 'text/plain',
      parents: [FOLDER],
      appProperties: { createdBy: 'area' },
    });
    expect(content.split('\r\n\r\n')[1]).toBe('Total : 42 €\nMerci\r\n');
    expect(end).toBe('--\r\n');
  });

  it.each(['', '   ', 'x'.repeat(256)])('refuses an invalid name', async (name) => {
    const fetchMock = replies();
    await expect(
      createFile({ ...params, name }, { signal, accessToken: 'token' }, fetchMock),
    ).rejects.toThrow('name must have 1 to 255 characters');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Google Drive errors', () => {
  const run = (fetchMock: typeof fetch, accessToken?: string) =>
    createFile({ folder: FOLDER, name: 'a', content: '' }, { signal, accessToken }, fetchMock);

  it('asks to reconnect without a token, or when Google refuses it', async () => {
    const fetchMock = replies();
    await expect(run(fetchMock)).rejects.toThrow('Reconnect your drive account');
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(run(replyError(401), 'token')).rejects.toThrow('Reconnect your drive account');
  });

  it('explains a missing folder', async () => {
    await expect(run(replyError(404), 'token')).rejects.toThrow('folder not found');
  });

  it('keeps the short reason given by Google, not its message', async () => {
    const body = { error: { message: 'secret detail', errors: [{ reason: 'accessNotConfigured' }] } };
    await expect(run(replyError(403, body), 'token')).rejects.toThrow(
      /^Google Drive failed with status 403 \(accessNotConfigured\)$/,
    );
    await expect(run(replyError(500, 'oops'), 'token')).rejects.toThrow(
      /^Google Drive failed with status 500$/,
    );
  });

  it('does not leak the token when the request fails', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('Bearer token'));
    await expect(run(fetchMock, 'token')).rejects.toThrow(/^Google Drive request failed$/);
  });

  it('refuses a response that is not JSON', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('<html>'));
    await expect(run(fetchMock, 'token')).rejects.toThrow('unreadable response');
  });
});

describe('driveService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is in the catalog, with one action and one reaction', async () => {
    const module = await Test.createTestingModule({ imports: [ServicesModule] }).compile();
    const catalog = module.get(ServiceCatalog);
    expect(catalog.kindOf('drive.file_added')).toBe('trigger');
    expect(catalog.kindOf('drive.create_file')).toBe('reaction');
    expect(catalog.serviceOf('drive.create_file')).toEqual({ id: 'drive', auth: 'oauth2' });
  });

  it('never records a file name or its content in the run history', () => {
    for (const node of [...driveService.actions, ...driveService.reactions]) {
      expect(node.recordedOutputs).not.toContain('name');
      expect(node.recordedOutputs).not.toContain('url');
    }
  });

  it('asks Google for a refresh token, and reads its settings from the environment', () => {
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', 'client');
    vi.stubEnv('DRIVE_OAUTH_REDIRECT_URI', '');
    const oauth = driveService.oauth!;
    const url = new URL(oauth.authorizationUrl);
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(oauth.clientId).toBe('client');
    expect(oauth.redirectUri).toBe('http://localhost:3000/services/oauth/callback/drive');

    vi.stubEnv('DRIVE_OAUTH_REDIRECT_URI', 'https://area.example/callback');
    expect(oauth.redirectUri).toBe('https://area.example/callback');
  });
});
