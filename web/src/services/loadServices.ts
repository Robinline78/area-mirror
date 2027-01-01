import { aboutControllerGetAbout, oAuthControllerSubscription, type AboutServiceDto } from '../api/client';
import { serviceError, subscriptionStatus, type ServiceStatus } from './status';

export type Service = Pick<AboutServiceDto, 'id' | 'name' | 'description'> & { status: ServiceStatus };

// services of GET /about.json
export async function loadServices(): Promise<{ services?: Service[]; error?: string }> {

    const { data, response } = await aboutControllerGetAbout();
    if (!data)
        return { error: serviceError(response?.status) };

  // service with no action or reaction = not usable workflow
  const usable = data.services.filter((service) => service.actions.length + service.reactions.length > 0);
  const answers = await Promise.all(
    usable.map((service) =>
      service.auth === 'oauth2' ? oAuthControllerSubscription({ path: { serviceId: service.id } }) : null,
    ),
  );

  const services: Service[] = [];
  for (const [index, { id, name, description }] of usable.entries()) {
    const answer = answers[index];
    const status = answer ? subscriptionStatus(answer.response?.status, answer.data) : 'notNeeded';
    if (!status)
        return { error: serviceError(answer?.response?.status) };
    services.push({ id, name, description, status });
  }
  return { services };
}