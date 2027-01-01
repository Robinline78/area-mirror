import { UnprocessableEntityException } from '@nestjs/common';

const MAX_LENGTH = 500;

/**
 * Adresse de l'app mobile vers laquelle revenir après l'autorisation. Une adresse web est
 * refusée : sinon un lien vers notre serveur pourrait mener vers n'importe quel site.
 */
export function parseReturnUrl(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    typeof value !== 'string' ||
    value.length > MAX_LENGTH ||
    !URL.canParse(value) ||
    !allowedProtocols().includes(new URL(value).protocol)
  ) {
    throw new UnprocessableEntityException(
      'returnUrl must be an address of the AREA mobile app',
    );
  }
  return value;
}

/** `area:` est l'APK. `exp:` est Expo Go, qui sert seulement à développer. */
function allowedProtocols(): readonly string[] {
  return process.env.NODE_ENV === 'production' ? ['area:'] : ['area:', 'exp:'];
}
