import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { loadToken } from './session';
import { getWorkflowRun, listWorkflowRuns, listWorkflows, setWorkflowEnabled } from './workflows';

jest.mock('./session', () => ({ loadToken: jest.fn() }));

const mockedLoadToken = jest.mocked(loadToken);
const mockedFetch = jest.fn<typeof fetch>();
globalThis.fetch = mockedFetch as unknown as typeof globalThis.fetch;
function response(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

describe('workflow API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLoadToken.mockResolvedValue('opaque-token');
  });

  it('lists owned workflows with the session token', async () => {
    mockedFetch.mockResolvedValueOnce(response(200, [{ id: 'wf-1' }]));

    await expect(listWorkflows('http://area.local')).resolves.toEqual([{ id: 'wf-1' }]);
    expect(mockedFetch).toHaveBeenCalledWith('http://area.local/workflows', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer opaque-token' }),
    }));
  });

  it('activates or deactivates a workflow through the dedicated endpoint', async () => {
    mockedFetch.mockResolvedValueOnce(response(200, { id: 'wf-1', enabled: false }));

    await setWorkflowEnabled('http://area.local', 'wf-1', false);

    expect(mockedFetch).toHaveBeenCalledWith('http://area.local/workflows/wf-1/enabled', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ enabled: false }),
    }));
  });

  it('loads run summaries and node details', async () => {
    mockedFetch
      .mockResolvedValueOnce(response(200, []))
      .mockResolvedValueOnce(response(200, { workflowId: 'wf-1', steps: [] }));

    await expect(listWorkflowRuns('http://area.local', 'wf-1')).resolves.toEqual([]);
    await expect(getWorkflowRun('http://area.local', 'wf-1', 'run-1')).resolves.toMatchObject({ workflowId: 'wf-1' });
    expect(mockedFetch.mock.calls.map(([url]) => url)).toEqual([
      'http://area.local/workflows/wf-1/runs',
      'http://area.local/workflows/wf-1/runs/run-1',
    ]);
  });

  it('surfaces a readable server error', async () => {
    mockedFetch.mockResolvedValueOnce(response(404, { message: 'Workflow not found' }));
    await expect(listWorkflowRuns('http://area.local', 'missing')).rejects.toThrow('Workflow not found');
  });
});
