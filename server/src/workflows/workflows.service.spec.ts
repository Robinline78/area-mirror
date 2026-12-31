import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { echoService } from '../services/examples/echo.service.js';
import { timerService } from '../services/timer/timer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WorkflowsService } from './workflows.service.js';

const validWorkflow = {
  name: 'Morning reminder',
  enabled: true,
  nodes: [
    { key: 'trigger', kind: 'TRIGGER', type: 'timer.every_day', branch: 'MAIN', position: 0, params: { time: '09:00' } },
    { key: 'reaction', kind: 'REACTION', type: 'echo.repeat_message', branch: 'MAIN', position: 1, params: { message: 'Good morning' } },
  ],
};

describe('WorkflowsService', () => {
  const create = vi.fn();
  const findMany = vi.fn();
  const findFirst = vi.fn();
  const update = vi.fn();
  const remove = vi.fn();
  let service: WorkflowsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new WorkflowsService(
      { workflow: { create, findMany, findFirst, update, delete: remove } } as unknown as PrismaService,
      new ServiceCatalog([echoService, timerService]),
    );
  });

  it('refuses an invalid workflow with readable validation details before writing to the database', async () => {
    const invalid = {
      ...validWorkflow,
      nodes: [
        { ...validWorkflow.nodes[0], type: 'unknown.trigger' },
        { ...validWorkflow.nodes[1], params: {} },
      ],
    };

    const error = service.create('user-1', invalid);
    await expect(error).rejects.toBeInstanceOf(BadRequestException);
    await expect(error).rejects.toMatchObject({
      response: {
        message: 'Workflow is invalid',
        errors: expect.arrayContaining([
          expect.objectContaining({ rule: 'unknown_type', nodeKey: 'trigger' }),
          expect.objectContaining({ rule: 'missing_param', nodeKey: 'reaction' }),
        ]),
      },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('creates only after validation and associates the workflow with its owner', async () => {
    create.mockResolvedValueOnce({ id: 'workflow-1', ...validWorkflow });
    await service.create('user-1', validWorkflow);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'user-1', name: 'Morning reminder', enabled: true }),
      include: expect.objectContaining({ nodes: expect.any(Object) }),
    }));
  });

  it('lists and reads only the current user\'s workflows', async () => {
    findMany.mockResolvedValueOnce([]);
    await service.list('user-1');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1' } }));

    findFirst.mockResolvedValueOnce({ id: 'workflow-1' });
    await service.get('user-1', 'workflow-1');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'workflow-1', userId: 'user-1' } }));
    findFirst.mockResolvedValueOnce(null);
    await expect(service.get('user-1', 'other-user-workflow')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('validates replacement data before update and supports deletion', async () => {
    findFirst.mockResolvedValue({ id: 'workflow-1' });
    await expect(service.update('user-1', 'workflow-1', { ...validWorkflow, nodes: [] }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();

    update.mockResolvedValueOnce({ id: 'workflow-1' });
    await service.update('user-1', 'workflow-1', validWorkflow);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'workflow-1' },
      data: expect.objectContaining({ nodes: expect.objectContaining({ deleteMany: {}, create: expect.any(Array) }) }),
    }));

    remove.mockResolvedValueOnce({ id: 'workflow-1' });
    await service.remove('user-1', 'workflow-1');
    expect(remove).toHaveBeenCalledWith({ where: { id: 'workflow-1' } });
  });

  it('changes only the enabled flag for an owned workflow', async () => {
    findFirst.mockResolvedValueOnce({ id: 'workflow-1' });
    update.mockResolvedValueOnce({ id: 'workflow-1', enabled: false });

    await service.setEnabled('user-1', 'workflow-1', false);

    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'workflow-1', userId: 'user-1' },
    }));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'workflow-1' },
      data: { enabled: false },
    }));
  });

  describe('hook restart', () => {
    const restarted = { upsert: { create: {}, update: { cursor: null, lastPolledAt: null } } };
    const enableWith = {
      'the switch': () => service.setEnabled('user-1', 'workflow-1', true),
      'an edit': () => service.update('user-1', 'workflow-1', validWorkflow),
    };
    const writtenData = () => update.mock.calls[0][0].data;

    it.each(Object.entries(enableWith))('restarts from now when %s enables a paused workflow', async (_name, enable) => {
      findFirst.mockResolvedValueOnce({ id: 'workflow-1', enabled: false });
      await enable();
      expect(writtenData()).toMatchObject({ enabled: true, hook: restarted });
    });

    it.each(Object.entries(enableWith))('keeps the cursor when %s leaves the workflow enabled', async (_name, enable) => {
      findFirst.mockResolvedValueOnce({ id: 'workflow-1', enabled: true });
      await enable();
      expect(writtenData()).toMatchObject({ enabled: true });
      expect(writtenData()).not.toHaveProperty('hook');
    });

    it('keeps the cursor when an edit pauses the workflow', async () => {
      findFirst.mockResolvedValueOnce({ id: 'workflow-1', enabled: true });
      await service.update('user-1', 'workflow-1', { ...validWorkflow, enabled: false });
      expect(writtenData()).not.toHaveProperty('hook');
    });
  });

  it('rejects a non-boolean enabled value', async () => {
    await expect(service.setEnabled('user-1', 'workflow-1', 'false'))
      .rejects.toThrow('Workflow enabled must be a boolean');
    expect(findFirst).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
