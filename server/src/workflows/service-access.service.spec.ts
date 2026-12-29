import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from '../services/catalog/service-catalog.js';
import { OAuthTokenService } from '../services/oauth/oauth-token.service.js';
import { ServiceAccess } from './service-access.service.js';

describe('ServiceAccess OAuth integration', () => {
  it('uses the injected token service to refresh the context token', async () => {
    const catalog = new ServiceCatalog([
      {
        id: 'mail',
        name: 'Mail',
        auth: 'oauth2',
        actions: [
          {
            type: 'mail.new_mail',
            name: 'New mail',
            parameters: [],
            outputs: [],
            async poll() {
              return { events: [] };
            },
          },
        ],
        reactions: [],
      },
    ]);
    const prisma = {
      service: { findUnique: vi.fn(async () => null) },
    };
    const oauthTokens = { accessTokenFor: vi.fn(async () => 'fresh-token') };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ServiceAccess,
        { provide: PrismaService, useValue: prisma },
        { provide: ServiceCatalog, useValue: catalog },
        { provide: OAuthTokenService, useValue: oauthTokens },
      ],
    }).compile();

    const access = moduleRef.get(ServiceAccess);
    await expect(access.contextFor('user-1', 'mail.new_mail')).resolves.toEqual({
      accessToken: 'fresh-token',
    });
    expect(oauthTokens.accessTokenFor).toHaveBeenCalledWith('user-1', 'mail');
  });
});
