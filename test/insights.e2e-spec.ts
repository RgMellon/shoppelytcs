import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';
import {
  ask,
  askAny,
  callTool,
  callTools,
  FakeGemini,
  say,
} from './support/insights-app';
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

  const question = { question: 'quanto lucrei?' };

  it('asks once for a rewrite and then accepts the corrected text', async () => {
    const { bearer } = await world.synced();
    gemini.reset(
      callTool('sales_and_profit'),
      say('Sim, lucrou R$ 500,00 com 61 unidades.'),
      say('Lucrou R$ 200,00.'),
    );

    const response = await ask(app, bearer, {
      question: 'lucrei R$ 500?',
    }).expect(200);

    expect((response.body as { answer: string }).answer).toMatch(
      /^Lucrou R\$ 200,00\.\n\nPeríodo: \d\d\/\d\d a \d\d\/\d\d\.$/,
    );
    expect(gemini.requests[2].input.at(-1)).toMatchObject({
      type: 'user_input',
      content: [{ text: expect.stringContaining('61') as string }],
    });
  });

  it.each([
    [
      'keeps inventing a number',
      [callTool('sales_and_profit'), say('R$ 9,00'), say('R$ 9,00')],
    ],
    ['uses no tool', [say('Você lucrou bastante.')]],
    ['only gets tool errors', [callTool('delete_all'), say('Tudo certo.')]],
  ])('withholds the text when the model %s', async (_, answers) => {
    const { bearer } = await world.synced();
    gemini.reset(...answers);

    const response = await ask(app, bearer, question).expect(502);

    expect(response.body).toEqual({
      statusCode: 502,
      code: 'unverified_answer',
      message: 'The numbers of the answer could not be verified',
    });
    expect(gemini.requests).toHaveLength(answers.length);
  });

  it('only trusts history as context, never as a source of numbers', async () => {
    const { bearer } = await world.synced();
    const history = [{ question: 'e o ads?', answer: 'Gastou R$ 999,00.' }];
    gemini.reset(
      callTool('sales_and_profit'),
      say('R$ 999,00'),
      say('R$ 999,00'),
    );

    await ask(app, bearer, { ...question, history }).expect(502);

    expect(gemini.requests[0].input).toEqual([
      { type: 'user_input', content: [{ type: 'text', text: 'e o ads?' }] },
      {
        type: 'model_output',
        content: [{ type: 'text', text: 'Gastou R$ 999,00.' }],
      },
      {
        type: 'user_input',
        content: [{ type: 'text', text: 'quanto lucrei?' }],
      },
    ]);
  });

  it.each([
    [Array(11).fill({ question: 'a', answer: 'b' })],
    [[{ question: 'a'.repeat(501), answer: 'b' }]],
    [[{ question: 'a', answer: 'b'.repeat(4001) }]],
    [['solto']],
    [[[]]],
    [null],
  ])('refuses an invalid history %#', async (history) => {
    const { bearer } = await world.synced();

    await ask(app, bearer, { ...question, history }).expect(400);

    expect(gemini.requests).toEqual([]);
  });

  it('shows every period used and rejects a bad one from the model', async () => {
    const { bearer } = await world.synced();
    const month = { from: adDay(30), to: adDay(1) };
    gemini.reset(
      callTool('sales_and_profit', month),
      callTool('sales_and_profit', { from: adDay(91), to: adDay(1) }),
      callTool('sales_and_profit', { itemId: '999', userId: 'outro' }),
      say('Vendeu 10 unidades.'),
    );

    const response = await ask(app, bearer, question).expect(200);

    expect(response.body).toMatchObject({
      periods: [month, lastWeek],
      figures: [{ ...month }, { data: { total: { units: '10' } } }],
    });
    expect((response.body as { answer: string }).answer).toContain('Períodos:');
    expect(gemini.results()[1]).toEqual({
      error: expect.stringContaining('período inválido') as string,
    });
  });

  it('adds the fixed notes for incomplete data, ads and catalog', async () => {
    const { bearer } = await world.synced();
    await request(app.getHttpServer())
      .delete('/catalog/products/100/variants/11/cost')
      .set('Authorization', bearer);
    world.catalog.products[0].models.push({
      id: 12,
      name: 'Verde',
      price: 40,
      stock: 1,
    });
    await request(app.getHttpServer())
      .post('/catalog/sync')
      .set('Authorization', bearer)
      .expect(200);
    gemini.reset(
      callTool('unit_margin'),
      callTool('ads_performance'),
      say('Falta custo.'),
    );

    const response = await ask(app, bearer, question).expect(200);

    const body = response.body as { answer: string; complete: boolean };
    expect(body.complete).toBe(false);
    expect(body.answer).toMatch(
      /dados incompletos: falta cadastrar o custo.*\.\nRessalva: parte das vendas atribuídas talvez acontecesse sem o anúncio\.\nPreços e estoque do catálogo de \d\d\/\d\d\/\d{4}\.$/,
    );
  });

  it('writes nothing, calls no Shopee and sends no private data', async () => {
    world.orders.orders[0].sn = 'PEDIDO-SECRETO';
    const { bearer, userId } = await world.synced();
    const before = await world.rows();
    shopee.calls = [];
    gemini.reset(
      callTool('sales_and_profit'),
      callTool('unit_margin'),
      callTool('ads_performance'),
      callTool('selling_prices'),
      say('Tudo certo.'),
    );

    await ask(app, bearer, question).expect(200);

    expect(await world.rows()).toEqual(before);
    expect(shopee.calls).toEqual([]);
    const sent = gemini.raw.join('');
    for (const secret of [
      'PEDIDO-SECRETO',
      'comprador-secreto',
      'ana@loja.com',
      userId,
      bearer.slice(7),
      'test-partner-key',
      'test-gemini-key',
      'access-',
    ]) {
      expect(sent).not.toContain(secret);
    }
  });

  it('stops after five calls to the model', async () => {
    const { bearer } = await world.synced();
    gemini.reset(
      ...Array.from({ length: 6 }, () => callTool('sales_and_profit')),
    );

    const response = await ask(app, bearer, question).expect(502);

    expect(response.body).toMatchObject({ code: 'model_unavailable' });
    expect(gemini.requests).toHaveLength(5);
  });

  it('does not repeat what Google said when it fails', async () => {
    const { bearer } = await world.synced();
    gemini.reset({ status: 429, body: { error: { message: 'segredo' } } });

    const response = await ask(app, bearer, question).expect(502);

    expect(response.body).toMatchObject({ code: 'model_unavailable' });
    expect(JSON.stringify(response.body)).not.toContain('segredo');
  });

  it('answers 503 without a key', async () => {
    const { bearer } = await world.synced();
    const config = app.get(ConfigService, { strict: false });
    const spy = jest.spyOn(config, 'get').mockReturnValue('');

    const response = await ask(app, bearer, question).expect(503);
    spy.mockRestore();

    expect(response.body).toMatchObject({ code: 'model_not_configured' });
  });

  it('allows ten questions a minute', async () => {
    const { bearer } = await world.synced();
    for (let asked = 0; asked < 10; asked++) {
      await ask(app, bearer, question).expect(502);
    }

    await ask(app, bearer, question).expect(429);
  });

  describe('naming the product in the question', () => {
    const named = { question: 'quanto o vaso vendeu?' };

    it('finds the product by name and says which one it is', async () => {
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'VASO', itemId: '999' }),
        callTool('sales_and_profit'),
        say('Vendeu 10 unidades.'),
      );

      const response = await askAny(app, bearer, named).expect(200);

      const body = response.body as { answer: string };
      expect(response.body).toMatchObject({
        type: 'answer',
        product: { itemId: '100', name: 'Vaso' },
        figures: [{ tool: 'sales_and_profit', product: { itemId: '100' } }],
      });
      expect(body.answer).toMatch(/\nProduto: Vaso\.$/);
      expect(gemini.requests[0].tools.map((tool) => tool.name)).toContain(
        'find_product',
      );
      expect(gemini.results(1)).toEqual([{ product: 'Vaso' }]);
    });

    it('keeps the product fixed when the id is sent, and names it only on the new route', async () => {
      const { bearer } = await world.synced();
      const answers = [callTool('sales_and_profit'), say('Vendeu 10.')];
      gemini.reset(...answers);
      const piece = await ask(app, bearer, named).expect(200);
      gemini.reset(...answers);

      const sent = await askAny(app, bearer, {
        ...named,
        itemId: '100',
      }).expect(200);

      for (const response of [piece, sent]) {
        expect(response.body).toMatchObject({
          type: 'answer',
          product: { itemId: '100', name: 'Vaso' },
        });
      }
      expect((piece.body as { answer: string }).answer).not.toContain(
        'Produto:',
      );
      expect((sent.body as { answer: string }).answer).toMatch(
        /\nProduto: Vaso\.$/,
      );
      expect(gemini.requests[0].tools.map((tool) => tool.name)).not.toContain(
        'find_product',
      );
      expect(gemini.requests[0].system_instruction).not.toContain(
        'find_product',
      );
    });

    it('refuses an id from another account without calling the model', async () => {
      await world.synced();
      const stranger = await signUp(app, 'bia@loja.com');

      const response = await askAny(app, stranger.bearer, {
        ...named,
        itemId: '100',
      }).expect(404);
      await askAny(app, '', named).expect(401);

      expect(response.body).toMatchObject({ code: 'product_not_found' });
      expect(gemini.requests).toEqual([]);
    });

    it.each([['0'], ['abc'], ['9223372036854775808'], [100]])(
      'refuses the id %j with 400',
      async (itemId) => {
        const { bearer } = await world.synced();

        await askAny(app, bearer, { ...named, itemId }).expect(400);

        expect(gemini.requests).toEqual([]);
      },
    );

    it('refuses a second product and an empty name', async () => {
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: '  ' }),
        callTool('find_product', { name: 'vaso' }),
        callTool('find_product', { name: 'vaso' }),
        callTool('sales_and_profit'),
        say('Vendeu 10 unidades.'),
      );

      await askAny(app, bearer, named).expect(200);

      expect(gemini.results(1)).toEqual([
        { error: expect.stringContaining('name') as string },
      ]);
      expect(gemini.results(3)[2]).toEqual({
        error: expect.stringContaining('já foi definido') as string,
      });
    });

    it('runs find_product before the other tools of the same reply', async () => {
      const { bearer } = await world.synced();
      gemini.reset(
        callTools(['sales_and_profit'], ['find_product', { name: 'vaso' }]),
        say('Vendeu 10 unidades.'),
      );

      const response = await askAny(app, bearer, named).expect(200);

      expect(response.body).toMatchObject({
        figures: [
          { tool: 'sales_and_profit', data: { total: { units: '10' } } },
        ],
      });
      expect(gemini.results()).toEqual([
        { period: expect.anything() as object, ...gemini.results()[0] },
        { product: 'Vaso' },
      ]);
    });

    it('refuses a number tool before the product is known', async () => {
      const { bearer } = await world.synced();
      gemini.reset(callTool('sales_and_profit'), say('Vendeu 10 unidades.'));

      const response = await askAny(app, bearer, named).expect(200);

      expect(response.body).toMatchObject({ reason: 'unspecified' });
      expect(gemini.results()).toEqual([
        { error: expect.stringContaining('find_product') as string },
      ]);
    });

    it('accepts a number that only the product name has', async () => {
      world.catalog.products[0].name = 'Vaso 3 em 1';
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'vaso 3' }),
        callTool('sales_and_profit'),
        say('O Vaso 3 em 1 vendeu 10 unidades.'),
      );

      await askAny(app, bearer, { question: 'e o vaso 3 em 1?' }).expect(200);
    });

    it('accepts a number of the product name when the id was sent', async () => {
      world.catalog.products[0].name = 'Vaso 3 em 1';
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('sales_and_profit'),
        say('O Vaso 3 em 1 vendeu 10 unidades.'),
      );

      await askAny(app, bearer, {
        question: 'e o vaso?',
        itemId: '100',
      }).expect(200);
    });

    it('does not take a word the owner only wrote inside another word', async () => {
      world.catalog.products.push(
        product(101, 'Escova Dupla'),
        product(102, 'Escova Dupla Pro'),
      );
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'escova dupla pro' }),
        callTool('find_product', { name: 'escova dupla' }),
      );

      const response = await askAny(app, bearer, {
        question: 'como vai o produto escova dupla?',
      }).expect(200);

      expect(gemini.results(1)).toEqual([
        { error: expect.stringContaining('pro') as string },
      ]);
      expect(response.body).toMatchObject({
        type: 'choose_product',
        reason: 'ambiguous',
        total: 2,
      });
    });

    it('only accepts words the owner wrote or the history has', async () => {
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'vaso pro' }),
        callTool('find_product', { name: 'vaso' }),
        callTool('sales_and_profit'),
        say('Vendeu 10 unidades.'),
      );

      await askAny(app, bearer, {
        question: 'e os gastos?',
        history: [{ question: 'como está o vaso?', answer: 'Bem.' }],
      }).expect(200);

      expect(gemini.results(1)).toEqual([
        { error: expect.stringContaining('pro') as string },
      ]);
    });

    it('takes the product from the history in a follow-up', async () => {
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'vaso' }),
        callTool('sales_and_profit'),
        say('Vendeu 10 unidades.'),
      );

      const response = await askAny(app, bearer, {
        question: 'e os gastos?',
        history: [
          { question: 'como está o vaso?', answer: 'Bem.\nProduto: Vaso.' },
        ],
      }).expect(200);

      expect(response.body).toMatchObject({ product: { name: 'Vaso' } });
    });

    const product = (id: number, name: string) => ({
      id,
      name,
      models: [{ id: 1, name: 'Azul', price: 10, stock: 1 }],
    });

    it('lets the owner choose between products with the same name', async () => {
      world.catalog.products.push(
        ...[
          product(101, 'Porta XPTO'),
          product(102, 'Porta XPTO'),
          product(103, 'Vaso ZZZ'),
        ],
      );
      const { bearer } = await world.synced();
      gemini.reset(callTool('find_product', { name: 'porta xpto' }));

      const response = await askAny(app, bearer, {
        question: 'como está a porta xpto?',
      }).expect(200);

      expect(response.body).toEqual({
        type: 'choose_product',
        reason: 'ambiguous',
        answer: 'Encontrei 2 produtos com esse nome. Qual deles?',
        candidates: [
          { itemId: '101', name: 'Porta XPTO' },
          { itemId: '102', name: 'Porta XPTO' },
        ],
        total: 2,
      });
      expect(gemini.requests).toHaveLength(1);
      expect(gemini.raw.join('')).not.toContain('ZZZ');
    });

    it('lists ten candidates and the total of what was found', async () => {
      world.catalog.products.push(
        ...Array.from({ length: 12 }, (_, index) =>
          product(200 + index, `Capa ${String.fromCharCode(65 + index)}`),
        ),
      );
      const { bearer } = await world.synced();
      gemini.reset(callTool('find_product', { name: 'capa' }));

      const response = await askAny(app, bearer, {
        question: 'como está a capa?',
      }).expect(200);

      const body = response.body as { candidates: { name: string }[] };
      expect(body).toMatchObject({ reason: 'ambiguous', total: 12 });
      expect(body.candidates.map((item) => item.name)).toEqual(
        Array.from(
          { length: 10 },
          (_, index) => `Capa ${String.fromCharCode(65 + index)}`,
        ),
      );
    });

    it('offers similar products when none matches', async () => {
      world.catalog.products.push(
        ...[product(101, 'Saboneteira XPTO'), product(102, 'Escova')],
      );
      const { bearer } = await world.synced();
      gemini.reset(
        callTool('find_product', { name: 'saboneteira azul' }),
        callTool('find_product', { name: 'xyz' }),
      );

      const similar = await askAny(app, bearer, {
        question: 'e a saboneteira azul?',
      }).expect(200);
      const none = await askAny(app, bearer, { question: 'e o xyz?' }).expect(
        200,
      );

      expect(similar.body).toEqual({
        type: 'choose_product',
        reason: 'not_found',
        answer: 'Não encontrei um produto com esse nome. Algum destes?',
        candidates: [{ itemId: '101', name: 'Saboneteira XPTO' }],
        total: 1,
      });
      expect(none.body).toEqual({
        type: 'choose_product',
        reason: 'not_found',
        answer: 'Não encontrei um produto com esse nome.',
        candidates: [],
        total: 0,
      });
    });

    it('does not find an inactive product nor a product of another account', async () => {
      world.catalog.products.push(
        ...[product(101, 'Porta A'), product(102, 'Porta B')],
      );
      const { bearer } = await world.synced();
      world.catalog.products = world.catalog.products.filter(
        (item) => item.id !== 102,
      );
      await request(app.getHttpServer())
        .post('/catalog/sync')
        .set('Authorization', bearer)
        .expect(200);
      const stranger = await signUp(app, 'bia@loja.com');
      gemini.reset(
        callTool('find_product', { name: 'porta' }),
        callTool('unit_margin'),
        say('Pronto.'),
        callTool('find_product', { name: 'porta b' }),
        callTool('find_product', { name: 'porta' }),
      );

      const mine = await askAny(app, bearer, { question: 'e a porta?' });
      const hidden = await askAny(app, bearer, { question: 'e a porta b?' });
      const theirs = await askAny(app, stranger.bearer, {
        question: 'e a porta?',
      });

      expect(mine.body).toMatchObject({
        type: 'answer',
        product: { itemId: '101' },
      });
      expect(hidden.body).toMatchObject({
        reason: 'not_found',
        candidates: [{ name: 'Porta A' }],
      });
      expect(theirs.body).toMatchObject({
        reason: 'not_found',
        candidates: [],
      });
    });

    it('asks which product when the question names none', async () => {
      const { bearer } = await world.synced();
      gemini.reset(say('Posso ajudar.'), say('Posso ajudar.'));

      const response = await askAny(app, bearer, { question: 'oi' }).expect(
        200,
      );
      await ask(app, bearer, { question: 'oi' }).expect(502);

      expect(response.body).toEqual({
        type: 'choose_product',
        reason: 'unspecified',
        answer: 'Sobre qual produto é a pergunta?',
        candidates: [],
        total: 0,
      });
    });

    it('answers once the front sends the chosen id', async () => {
      world.catalog.products.push(
        ...[product(101, 'Porta XPTO'), product(102, 'Porta XPTO')],
      );
      const { bearer } = await world.synced();
      gemini.reset(callTool('find_product', { name: 'porta' }));
      await askAny(app, bearer, { question: 'e a porta?' }).expect(200);
      gemini.reset(callTool('unit_margin'), say('Pronto.'));

      const response = await askAny(app, bearer, {
        question: 'e a porta?',
        itemId: '102',
      }).expect(200);

      expect(response.body).toMatchObject({
        type: 'answer',
        product: { itemId: '102', name: 'Porta XPTO' },
      });
    });

    describe('naming a variant', () => {
      const withGreen = () =>
        world.catalog.products[0].models.push({
          id: 12,
          name: 'Verde',
          price: 40,
          stock: 3,
        });
      const namesIn = (figure: unknown) =>
        (figure as { variants: { name: string }[] }).variants.map(
          (variant) => variant.name,
        );

      it('brings every variant when none is named', async () => {
        withGreen();
        const { bearer } = await world.synced();
        gemini.reset(
          callTool('find_product', { name: 'vaso' }),
          callTool('sales_and_profit'),
          say('Vendeu 10 unidades.'),
        );

        const response = await askAny(app, bearer, named).expect(200);

        const [figure] = (response.body as { figures: { data: object }[] })
          .figures;
        expect(namesIn(figure.data).sort()).toEqual(['Azul', 'Verde']);
        expect(figure.data).toMatchObject({ total: { units: '10' } });
      });

      it('brings the named variant and the total of the whole product', async () => {
        withGreen();
        const { bearer } = await world.synced();
        gemini.reset(
          callTool('sales_and_profit', { variant: 'AZUL' }),
          callTool('unit_margin', { variant: 'verde' }),
          callTool('selling_prices', { variant: 'azul' }),
          callTool('ads_performance', { variant: 'azul' }),
          say('Vendeu 10 unidades.'),
        );

        const response = await ask(app, bearer, named).expect(200);

        const figures = (response.body as { figures: { data: object }[] })
          .figures;
        expect(namesIn(figures[0].data)).toEqual(['Azul']);
        expect(figures[0].data).toMatchObject({
          total: { units: '10', revenue: 'R$ 500,00' },
          productAds: 'R$ 80,00',
          shopAds: 'R$ 80,00',
        });
        expect(namesIn(figures[1].data)).toEqual(['Verde']);
        expect(namesIn(figures[2].data)).toEqual(['Azul']);
        expect(figures[3].data).toMatchObject({ expense: 'R$ 80,00' });
        expect(gemini.requests[0].system_instruction).toContain('"variant"');
      });

      it('lists the variants when none matches', async () => {
        withGreen();
        const { bearer } = await world.synced();
        gemini.reset(
          callTool('sales_and_profit', { variant: 'roxo' }),
          callTool('sales_and_profit', { variant: 'verde' }),
          say('Vendeu 10 unidades.'),
        );

        await ask(app, bearer, named).expect(200);

        expect(gemini.results(1)).toEqual([
          { error: expect.stringContaining('Azul, Verde') as string },
        ]);
      });
    });

    it('allows six calls by name and five with the id', async () => {
      const { bearer } = await world.synced();
      const loop = () =>
        Array.from({ length: 7 }, () =>
          callTool('find_product', { name: 'vaso' }),
        );
      gemini.reset(...loop());
      await askAny(app, bearer, named).expect(502);
      expect(gemini.requests).toHaveLength(6);

      gemini.reset(...loop());
      await askAny(app, bearer, { ...named, itemId: '100' }).expect(502);
      expect(gemini.requests).toHaveLength(5);
    });

    it('shares one limit of ten questions between the two routes', async () => {
      const { bearer } = await world.synced();
      for (let asked = 0; asked < 10; asked++) {
        await ask(app, bearer, named).expect(502);
      }

      await askAny(app, bearer, named).expect(429);
    });
  });
});
