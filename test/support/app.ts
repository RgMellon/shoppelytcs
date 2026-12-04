import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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
