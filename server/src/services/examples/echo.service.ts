import { ServiceDefinition } from '../catalog/service-definition.js';

/** Small local example connector used to demonstrate service registration. */
export const echoService: ServiceDefinition = {
  id: 'echo',
  name: 'Echo',
  description: 'Example service that echoes a submitted message.',
  auth: 'none',
  actions: [
    {
      type: 'echo.message_received',
      name: 'Message received',
      parameters: [],
      outputs: ['message'],
      // Example only: nothing to detect.
      async poll() {
        return { events: [] };
      },
    },
  ],
  reactions: [
    {
      type: 'echo.repeat_message',
      name: 'Repeat message',
      parameters: [
        { name: 'message', type: 'string', required: true },
      ],
      outputs: ['message'],
      async run(params) {
        return { message: params.message };
      },
    },
  ],
};
