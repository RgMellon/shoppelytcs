import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';

describe('Unit simulation (e2e)', () => {
  let app: INestApplication<App>;
  let bearer: string;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    ({ bearer } = await signUp(app, 'simulation@test.dev'));
  });

  const simulate = (query: string) =>
    request(app.getHttpServer())
      .get(`/profitability/simulation?${query}`)
      .set('Authorization', bearer);

  it('simulates one sale', async () => {
    const response = await simulate(
      'price=100&unitCost=30&packagingCost=5',
    ).expect(200);

    expect(response.body).toMatchObject({
      fee: 34,
      profitPerSale: 31,
      marginPct: 0.31,
      breakEvenRoas: 3.2258,
      minPrice: 65.84,
      targetMarginPct: 20,
      targetRoas: 9.0909,
      sellsAtLoss: false,
    });
  });

  it('defaults the packaging to zero and accepts the highest margin', async () => {
    const response = await simulate('price=100&unitCost=30&targetMarginPct=90');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ packagingCost: 0, targetRoas: null });
  });

  it.each([
    'unitCost=30',
    'price=0&unitCost=30',
    'price=abc&unitCost=30',
    'price=19.999&unitCost=30',
    'price=100001&unitCost=30',
    'price=100',
    'price=100&unitCost=-1',
    'price=100&unitCost=30&packagingCost=-1',
    'price=100&unitCost=30&targetMarginPct=91',
    'price=100&unitCost=30&targetMarginPct=-1',
  ])('refuses %s with 400', async (query) => {
    await simulate(query).expect(400);
  });

  it('asks for a login', async () => {
    await request(app.getHttpServer())
      .get('/profitability/simulation?price=100&unitCost=30')
      .expect(401);
  });
});
