import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { corsOrigins } from './common/config/cors';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';

export function configureApp(app: INestApplication) {
  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    (app as NestExpressApplication).set(
      'trust proxy',
      /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy,
    );
  }
  const origins = corsOrigins(process.env.CORS_ORIGINS);
  if (origins.length) {
    app.enableCors({ origin: origins, exposedHeaders: ['Retry-After'] });
  }
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new DomainExceptionFilter());
  app.enableShutdownHooks();
}
