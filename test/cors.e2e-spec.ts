import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, resetThrottle } from './support/app';

const FRONT = 'http://localhost:8080';

describe('CORS', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(() => resetThrottle(app));

  afterAll(() => app.close());

  it('answers the preflight of a protected route without a token', async () => {
    const response = await request(app.getHttpServer())
      .options('/catalog/products/100/variants/11/cost')
      .set('Origin', FRONT)
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'authorization,content-type')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBe(FRONT);
    expect(response.headers['access-control-allow-methods']).toContain('PUT');
    expect(response.headers['access-control-allow-headers']).toBe(
      'authorization,content-type',
    );
  });

  it('lets the front read an error answer', async () => {
    const response = await request(app.getHttpServer())
      .get('/catalog/products')
      .set('Origin', FRONT)
      .expect(401);

    expect(response.headers['access-control-allow-origin']).toBe(FRONT);
    expect(response.headers['access-control-expose-headers']).toBe(
      'Retry-After',
    );
  });

  it('does not allow another origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/catalog/products')
      .set('Origin', 'http://localhost:9000');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
