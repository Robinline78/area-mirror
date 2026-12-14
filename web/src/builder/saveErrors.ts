import type { ApiErrorResponseDto } from '../api/client';

// error validation failed
export function saveErrorMessages(status: number | undefined, error: ApiErrorResponseDto | undefined): string[] {
  if (status === 400 && error?.errors?.length) {
    return error.errors.map(({ nodeKey, message }) => (nodeKey ? `${nodeKey} : ${message}` : message));
  }
  if (status === 401)
        return ['Session expired: please log in again.'];
  if (status === 422 && error)
        return [error.message];
  return ["Can't save the workflow. Try again later."];
}