import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { PrismaService } from '../../src/common/prisma/prisma.service';

export async function createApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}

export function resetThrottle(app: INestApplication) {
  app
    .get<ThrottlerStorageService>(ThrottlerStorage, { strict: false })
    .onApplicationShutdown();
}

export async function resetDatabase(app: INestApplication) {
  await app
    .get(PrismaService)
    .$executeRawUnsafe('TRUNCATE TABLE shopee_credentials, users CASCADE');
}

export async function signUp(app: INestApplication<App>, email: string) {
  const password = 'password-123';
  const user = await request(app.getHttpServer())
    .post('/auth/register')
    .send({ email, password })
    .expect(201);
  const session = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  return {
    userId: (user.body as { id: string }).id,
    bearer: `Bearer ${(session.body as { accessToken: string }).accessToken}`,
  };
}

export async function connectShop(
  app: INestApplication<App>,
  bearer: string,
  shopId = 55,
) {
  const issued = await request(app.getHttpServer())
    .get('/auth/shopee')
    .set('Authorization', bearer)
    .expect(200);
  const redirect = new URL(
    new URL((issued.body as { url: string }).url).searchParams.get('redirect')!,
  );
  return request(app.getHttpServer())
    .get('/auth/shopee/callback')
    .set('Authorization', bearer)
    .query({
      code: 'the-code',
      shop_id: shopId,
      state: redirect.searchParams.get('state'),
    });
}
