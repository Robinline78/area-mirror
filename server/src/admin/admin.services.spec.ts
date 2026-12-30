import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { discordService } from '../services/discord/discord.service.js';
import { timerService } from '../services/timer/timer.service.js';
import { AdminServicesService } from './admin-services.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { setRole, USAGE } from './cli/set-role.js';

const catalog = new ServiceCatalog([timerService, discordService]);
const WEBHOOK_URL = 'https://discord.com/api/webhooks/123/secret-token';

const row = {
  id: 'u1',
  email: 'user@example.com',
  role: 'USER',
  createdAt: new Date(),
  confirmedAt: new Date() as Date | null,
  disabledAt: null,
  _count: { workflows: 2 },
  subscriptions: [],
};

let changed: number;
const prisma = {
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(async () => [{ id: 'admin', email: 'admin@example.com' }]),
    updateMany: vi.fn(async (_args: unknown) => ({ count: changed })),
  },
  service: {
    findMany: vi.fn(async () => [
      { id: 'discord', disabledAt: new Date(), disabledBy: 'admin' },
    ]),
    updateMany: vi.fn(async (_args: unknown) => ({ count: changed })),
  },
  workflow: { findMany: vi.fn(), count: vi.fn(async () => 3) },
  serviceSubscription: { count: vi.fn(async () => 0) },
  authSession: { updateMany: vi.fn() },
  hook: { updateMany: vi.fn() },
  adminLogEntry: { create: vi.fn() },
  $transaction: vi.fn(),
};
const db = prisma as unknown as PrismaService;
const users = new AdminUsersService(db, catalog);
const services = new AdminServicesService(db, catalog);

beforeEach(() => {
  vi.clearAllMocks();
  changed = 1;
  prisma.user.findUnique.mockResolvedValue(row);
  prisma.$transaction.mockImplementation(
    async (callback: (transaction: typeof prisma) => Promise<unknown>) =>
      callback(prisma),
  );
});

describe('disabling a user', () => {
  it('closes every session and records who did it', async () => {
    await users.setEnabled('admin', 'u1', false);

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', disabledAt: null },
      data: { disabledAt: expect.any(Date) },
    });
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.adminLogEntry.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin',
        action: 'USER_DISABLED',
        targetId: 'u1',
        targetLabel: 'user@example.com',
      },
    });
  });

  it('restarts the hooks from now when the user is enabled again', async () => {
    await users.setEnabled('admin', 'u1', true);

    expect(prisma.hook.updateMany).toHaveBeenCalledWith({
      where: { workflow: { userId: 'u1' } },
      data: { cursor: null, lastPolledAt: null },
    });
    expect(prisma.adminLogEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'USER_ENABLED' }),
    });
  });

  it('records nothing when the state does not change', async () => {
    changed = 0;

    await users.setEnabled('admin', 'u1', false);

    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.adminLogEntry.create).not.toHaveBeenCalled();
  });

  it('refuses to lock the administrator out of their own account', async () => {
    await expect(
      users.setEnabled('admin', 'admin', false),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      users.setEnabled('admin', 'nobody', false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('workflows of a user', () => {
  const node = (kind: string, type: string, params: object) => ({
    key: 'node',
    kind,
    type,
    branch: 'MAIN',
    position: 0,
    params,
  });
  const paramsSeenFor = async (...nodes: object[]) => {
    prisma.workflow.findMany.mockResolvedValue([{ id: 'w1', nodes }]);
    const [workflow] = await users.workflows('u1');
    return workflow.nodes.map(({ params }) => params);
  };

  it('hides third-party credentials and keeps the rest', async () => {
    const seen = await paramsSeenFor(
      node('TRIGGER', 'timer.every_day', { time: '09:00' }),
      node('REACTION', 'discord.send_webhook_message', {
        webhookUrl: WEBHOOK_URL,
        content: 'Bonjour',
      }),
      node('CONDITION', 'condition', { left: 'a', operator: 'eq' }),
    );

    expect(seen).toEqual([
      { time: '09:00' },
      { webhookUrl: '[redacted]', content: 'Bonjour' },
      { left: 'a', operator: 'eq' },
    ]);
  });

  it('hides everything when the node type is no longer in the catalogue', async () => {
    await expect(
      paramsSeenFor(node('REACTION', 'old.send', { apiKey: 'secret' })),
    ).resolves.toEqual([{ apiKey: '[redacted]' }]);
  });
});

describe('services', () => {
  it('lists the catalogue with the state and the author of the change', async () => {
    await expect(services.list()).resolves.toEqual([
      expect.objectContaining({
        id: 'timer',
        disabledAt: null,
        disabledBy: null,
        activeWorkflows: 3,
      }),
      expect.objectContaining({
        id: 'discord',
        disabledAt: expect.any(Date),
        disabledBy: 'admin@example.com',
      }),
    ]);
  });

  it('disables a service and records it, once', async () => {
    await services.setEnabled('admin', 'discord', false);
    changed = 0;
    await services.setEnabled('admin', 'discord', false);

    expect(prisma.service.updateMany).toHaveBeenCalledWith({
      where: { id: 'discord', disabledAt: null },
      data: { disabledAt: expect.any(Date), disabledBy: 'admin' },
    });
    expect(prisma.adminLogEntry.create).toHaveBeenCalledOnce();
    expect(prisma.adminLogEntry.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin',
        action: 'SERVICE_DISABLED',
        targetId: 'discord',
        targetLabel: 'Discord',
      },
    });
  });

  it('restarts from now the hooks of every workflow that uses the service', async () => {
    await services.setEnabled('admin', 'discord', true);

    expect(prisma.hook.updateMany).toHaveBeenCalledWith({
      where: {
        workflow: {
          nodes: { some: { type: { in: ['discord.send_webhook_message'] } } },
        },
      },
      data: { cursor: null, lastPolledAt: null },
    });
  });

  it('answers 404 for a service that is not in the catalogue', async () => {
    await expect(
      services.setEnabled('admin', 'nope', false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('admin command', () => {
  it('grants the role and records it without an author', async () => {
    await expect(setRole(db, ['grant', ' User@Example.com '])).resolves.toBe(
      'user@example.com is now an administrator',
    );
    expect(prisma.adminLogEntry.create).toHaveBeenCalledWith({
      data: {
        action: 'ADMIN_GRANTED',
        targetId: 'u1',
        targetLabel: 'user@example.com',
      },
    });
  });

  it('records nothing when the role is already right', async () => {
    changed = 0;
    await expect(setRole(db, ['revoke', 'user@example.com'])).resolves.toBe(
      'user@example.com is already a regular user',
    );
    expect(prisma.adminLogEntry.create).not.toHaveBeenCalled();
  });

  it('refuses an unknown or unconfirmed account, and a wrong command', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(setRole(db, ['grant', 'x@example.com'])).rejects.toThrow(
      'No account',
    );
    prisma.user.findUnique.mockResolvedValueOnce({ ...row, confirmedAt: null });
    await expect(setRole(db, ['grant', row.email])).rejects.toThrow(
      'not confirmed',
    );
    for (const args of [[], ['grant'], ['delete', 'a@b.com'], ['grant', 'a', 'b']]) {
      await expect(setRole(db, args)).rejects.toThrow(USAGE);
    }
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });
});
