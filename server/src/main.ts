import { config } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './common/filters/api-exception.filter.js';

async function bootstrap() {
  config({ path: resolve(process.cwd(), '../.env') });
  const app = await NestFactory.create(AppModule);
  app.useGlobalFilters(new ApiExceptionFilter());
  const webOrigin = new URL(process.env.WEB_APP_URL ?? 'http://localhost:5173').origin;
  app.enableCors({ origin: webOrigin });

  const openApiConfig = new DocumentBuilder()
    .setTitle('AREA API')
    .setDescription('Contrat HTTP du serveur AREA.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const openApiDocument = SwaggerModule.createDocument(app, openApiConfig);
  SwaggerModule.setup('docs', app, openApiDocument, {
    jsonDocumentUrl: '/openapi.json',
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  const apiUrl = `http://localhost:${port}`;
  console.info(`\nAREA is ready:\n  Frontend: ${process.env.WEB_APP_URL ?? 'http://localhost:5173'}\n  Backend:  ${apiUrl}\n  Swagger:  ${apiUrl}/docs\n  OpenAPI:  ${apiUrl}/openapi.json\n`);
}
await bootstrap();
