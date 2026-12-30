import { Module } from '@nestjs/common';
import { ServiceCatalog } from './catalog/service-catalog.js';
import { discordService } from './discord/discord.service.js';
import { driveService } from './drive/drive.service.js';
import { echoService } from './examples/echo.service.js';
import { githubService } from './examples/github.service.js';
import { timerService } from './timer/timer.service.js';

@Module({
  providers: [
    {
      provide: ServiceCatalog,
      useFactory: () =>
        new ServiceCatalog([
          echoService,
          timerService,
          discordService,
          githubService,
          driveService,
        ]),
    },
  ],
  exports: [ServiceCatalog],
})
export class ServicesModule {}
