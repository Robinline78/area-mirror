import type { WorkflowInputDto } from '../workflows/dto/workflow.dto.js';

/** Forme valide mais sans webhook derrière : les workflows qui l'utilisent sont désactivés. */
const PLACEHOLDER_WEBHOOK_URL =
  'https://discord.com/api/webhooks/000000000000000000/a-remplacer';

export function demoWorkflows(discordWebhookUrl?: string): WorkflowInputDto[] {
  const webhookUrl = discordWebhookUrl ?? PLACEHOLDER_WEBHOOK_URL;
  const discordEnabled = discordWebhookUrl !== undefined;

  return [
    {
      name: 'Démo – Battement chaque minute',
      enabled: true,
      nodes: [
        {
          key: 'trigger',
          kind: 'TRIGGER',
          type: 'timer.every_interval',
          branch: 'MAIN',
          position: 0,
          params: { minutes: 1 },
        },
        {
          key: 'battement',
          kind: 'REACTION',
          type: 'echo.repeat_message',
          branch: 'MAIN',
          position: 1,
          params: { message: 'Le serveur tourne, il est {{ trigger.time }}' },
        },
      ],
    },
    {
      name: 'Démo – Rappel du matin',
      enabled: discordEnabled,
      nodes: [
        {
          key: 'trigger',
          kind: 'TRIGGER',
          type: 'timer.every_day',
          branch: 'MAIN',
          position: 0,
          params: { time: '09:00' },
        },
        {
          key: 'rappel',
          kind: 'REACTION',
          type: 'discord.send_webhook_message',
          branch: 'MAIN',
          position: 1,
          params: {
            webhookUrl,
            content:
              'Bonjour ! Nous sommes le {{ trigger.date }} : pensez à mettre à jour vos tâches.',
          },
        },
      ],
    },
    {
      // Une exécution à l'heure pile passe par quatre réactions.
      name: 'Démo – Point toutes les 15 minutes',
      enabled: discordEnabled,
      nodes: [
        {
          key: 'trigger',
          kind: 'TRIGGER',
          type: 'timer.every_interval',
          branch: 'MAIN',
          position: 0,
          params: { minutes: 15 },
        },
        {
          key: 'texte',
          kind: 'REACTION',
          type: 'echo.repeat_message',
          branch: 'MAIN',
          position: 1,
          params: {
            message: 'Point du {{ trigger.date }} à {{ trigger.time }}',
          },
        },
        {
          key: 'heure_pile',
          kind: 'CONDITION',
          type: 'condition',
          branch: 'MAIN',
          position: 2,
          params: {
            left: '{{ trigger.time }}',
            operator: 'contains',
            right: ':00',
          },
        },
        {
          key: 'annonce',
          kind: 'REACTION',
          type: 'discord.send_webhook_message',
          branch: 'THEN',
          position: 0,
          params: { webhookUrl, content: '{{ texte.message }}' },
        },
        {
          key: 'pause',
          kind: 'REACTION',
          type: 'discord.send_webhook_message',
          branch: 'THEN',
          position: 1,
          params: { webhookUrl, content: "C'est l'heure de faire une pause." },
        },
        {
          key: 'trace_envoi',
          kind: 'REACTION',
          type: 'echo.repeat_message',
          branch: 'THEN',
          position: 2,
          params: { message: 'Annonce envoyée à {{ annonce.sentAt }}' },
        },
        {
          key: 'trace_attente',
          kind: 'REACTION',
          type: 'echo.repeat_message',
          branch: 'ELSE',
          position: 0,
          params: {
            message: "{{ texte.message }} : rien à envoyer avant l'heure pile",
          },
        },
      ],
    },
  ];
}
