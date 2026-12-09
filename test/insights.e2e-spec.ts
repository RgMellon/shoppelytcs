import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';
import { ask, callTool, FakeGemini, say } from './support/insights-app';
import { ProfitabilityShop } from './support/profitability-app';

describe('Questions about a product (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const gemini = new FakeGemini();
  const world = new ProfitabilityShop(shopee);

  beforeAll(async () => {
    await shopee.start();
    gemini.start();
    app = await createApp();
    world.attach(app);
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
    gemini.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    world.reset();
    gemini.reset();
  });

  const lastWeek = { from: adDay(7), to: adDay(1) };

  it('answers with the figures of the last seven closed days', async () => {
    const { bearer } = await world.synced();
    gemini.reset(
      callTool('sales_and_profit'),
      say('Você lucrou R$ 200,00, margem de 40,0%.'),
    );

    const response = await ask(app, bearer, {
      question: 'quanto lucrei?',
    }).expect(200);

    expect(response.body).toMatchObject({
      periods: [lastWeek],
      complete: true,
      figures: [
        {
          tool: 'sales_and_profit',
          ...lastWeek,
          data: {
            total: { units: '10', revenue: 'R$ 500,00', profit: 'R$ 200,00' },
            shopAds: 'R$ 80,00',
            productAds: 'R$ 80,00',
          },
        },
      ],
    });
    expect((response.body as { answer: string }).answer).toContain(
      'Você lucrou R$ 200,00, margem de 40,0%.',
    );
    expect(gemini.requests).toHaveLength(2);
    expect(gemini.requests.map((sent) => sent.store)).toEqual([false, false]);
    expect(gemini.requests[1].input.map((step) => step.type)).toEqual([
      'user_input',
      'thought',
      'function_call',
      'function_result',
    ]);
  });

  it('uses the dates sent by the client', async () => {
    const { bearer } = await world.synced();
    gemini.reset(callTool('sales_and_profit'), say('Vendeu 10 unidades.'));
    const window = { from: adDay(3), to: adDay(3) };

    const response = await ask(app, bearer, {
      question: 'quanto vendi?',
      ...window,
    }).expect(200);

    expect(response.body).toMatchObject({
      periods: [window],
      figures: [{ data: { total: { units: '10', ads: 'R$ 0,00' } } }],
    });
  });

  it('does not call the model for a product of another account', async () => {
    await world.synced();
    const stranger = await signUp(app, 'bia@loja.com');
    const body = { question: 'quanto vendi?' };

    const response = await ask(app, stranger.bearer, body).expect(404);
    await ask(app, '', body).expect(401);

    expect(response.body).toMatchObject({ code: 'product_not_found' });
    expect(gemini.requests).toEqual([]);
  });

  it.each([
    [{ question: '   ' }],
    [{ question: 'a'.repeat(501) }],
    [{ question: 'ok?', from: adDay(3) }],
    [{ question: 'ok?', to: adDay(3) }],
    [{ question: 'ok?', from: adDay(1), to: adDay(2) }],
    [{ question: 'ok?', from: adDay(3), to: adDay(0) }],
    [{ question: 'ok?', from: adDay(91), to: adDay(1) }],
    [{ question: 'ok?', from: '2026-02-30', to: '2026-03-01' }],
  ])('refuses %j without calling the model', async (body) => {
    const { bearer } = await world.synced();

    await ask(app, bearer, body).expect(400);

    expect(gemini.requests).toEqual([]);
  });

  it('answers about margin, ads and prices', async () => {
    const { bearer } = await world.synced();
    gemini.reset(
      callTool('unit_margin'),
      callTool('ads_performance'),
      callTool('selling_prices'),
      say('Sobra R$ 28,00 por venda; o ROAS é 2,00.'),
    );

    const response = await ask(app, bearer, {
      question: 'vale a pena?',
    }).expect(200);

    expect(response.body).toMatchObject({
      periods: [lastWeek],
      figures: [
        {
          tool: 'unit_margin',
          from: null,
          to: null,
          data: { variants: [{ leftPerSaleBeforeAds: 'R$ 28,00' }] },
        },
        {
          tool: 'ads_performance',
          data: { roas: '2,00', costPerDirectOrder: 'R$ 40,00' },
        },
        {
          tool: 'selling_prices',
          data: {
            variants: [
              { prices: [{ price: 'R$ 50,00', fullPrice: 'R$ 55,00' }] },
            ],
          },
        },
      ],
    });
    expect(gemini.requests[0].system_instruction).toContain(
      'apresente-a como sua opinião',
    );
  });
});
