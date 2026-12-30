import { describe, expect, it } from 'vitest';
import type { WorkflowNodeDto } from '../api/client';
import { adminError, formatParam, workflowState } from './format';

describe('adminError', () => {
  it('tells a normal user that the page is for administrators', () => {
    expect(adminError(403)).toContain('réservée aux administrateurs');
  });

  it('explains why an administrator cannot disable their own account', () => {
    expect(adminError(409)).toContain('ton propre compte');
  });

  it('tells apart a silent server and a server error', () => {
    expect(adminError(undefined)).toContain('Impossible de joindre le serveur');
    expect(adminError(500)).toContain('Une erreur est survenue');
  });
});

describe('formatParam', () => {
  it('shows a hidden parameter as hidden', () => {
    expect(formatParam('[redacted]')).toBe('masqué');
  });

  it('shows text as is and other values as JSON', () => {
    expect(formatParam('Bonjour')).toBe('Bonjour');
    expect(formatParam(5)).toBe('5');
    expect(formatParam({ a: 1 })).toBe('{"a":1}');
  });
});

describe('workflowState', () => {
  const node = (type: string, branch: WorkflowNodeDto['branch'] = 'MAIN') =>
    ({ key: type, kind: 'REACTION', type, branch, position: 0, params: {} }) as WorkflowNodeDto;
  const workflow = {
    enabled: true,
    nodes: [node('timer.every_interval'), node('discord.send_webhook_message', 'THEN')],
  };
  const discord = { id: 'discord', name: 'Discord', disabledAt: '2026-12-30T10:00:00Z' };

  it('runs when nothing is disabled', () => {
    const services = [{ ...discord, disabledAt: null }];
    expect(workflowState(workflow, false, services)).toEqual({ label: 'Actif', running: true });
  });

  it('is stopped by a disabled service, even in a branch', () => {
    expect(workflowState(workflow, false, [discord])).toEqual({
      label: 'Arrêté : Discord désactivé',
      running: false,
    });
  });

  it('ignores a disabled service that it does not use', () => {
    const github = { ...discord, id: 'github', name: 'GitHub' };
    expect(workflowState(workflow, false, [github]).running).toBe(true);
  });

  it('is stopped when the account is disabled', () => {
    expect(workflowState(workflow, true, []).label).toBe('Arrêté : compte désactivé');
  });

  it('shows first the choice of the owner', () => {
    expect(workflowState({ ...workflow, enabled: false }, true, [discord]).label).toContain('propriétaire');
  });
});
