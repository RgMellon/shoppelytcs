import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { FakeGemini, say } from './support/insights-app';

const DESCRIPTION =
  'suporte de celular dobrável de alumínio para mesa, com ajuste de ângulo';
const KEEP = /Mantenha o produto idêntico/;

describe('New listing draft (e2e)', () => {
  let app: INestApplication<App>;
  let bearer: string;
  const gemini = new FakeGemini();

  beforeAll(async () => {
    app = await createApp();
    gemini.start();
  });
  afterAll(async () => {
    gemini.stop();
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    gemini.reset();
    ({ bearer } = await signUp(app, 'draft@test.dev'));
  });

  const model = (change: object = {}) =>
    say(
      JSON.stringify({
        titles: [
          'Suporte de Celular Dobrável Alumínio',
          'Suporte Celular Mesa Ajustável',
        ],
        description: 'Suporte dobrável de alumínio com ajuste de ângulo.',
        imagePrompts: [
          'Fundo branco.',
          'Detalhe.',
          'Em uso.',
          'Tamanho.',
          'Cores.',
        ],
        ...change,
      }),
    );

  const draft = (...args: [] | [unknown]) =>
    request(app.getHttpServer())
      .post('/insights/new-listing-draft')
      .set('Authorization', bearer)
      .send(args.length ? { description: args[0] } : {});

  it('answers titles, description, five image prompts and the checklist (criteria 10, 11, 20)', async () => {
    gemini.reset(model());

    const response = await draft(DESCRIPTION).expect(200);

    expect(response.body).toMatchObject({
      titles: [
        'Suporte de Celular Dobrável Alumínio',
        'Suporte Celular Mesa Ajustável',
      ],
      description: 'Suporte dobrável de alumínio com ajuste de ângulo.',
      keywordSource: 'model',
      unverified: [],
    });
    const body = response.body as {
      imagePrompts: { slot: string; prompt: string }[];
      checklist: { id: string; source: string }[];
    };
    expect(body.imagePrompts.map(({ slot }) => slot)).toEqual([
      'cover',
      'second',
      'third',
      'fourth',
      'fifth',
    ]);
    expect(body.imagePrompts[0].prompt).toMatch(
      /^Fundo branco\. Proporção 1:1\./,
    );
    expect(body.imagePrompts.every(({ prompt }) => KEEP.test(prompt))).toBe(
      true,
    );
    expect(body.checklist.map(({ id }) => id)).toEqual([
      'photos',
      'video',
      'title',
      'attributes',
      'description',
    ]);
  });

  it('sends Gemini only the description (criterion 18)', async () => {
    gemini.reset(model());

    await draft(DESCRIPTION).expect(200);

    expect(gemini.requests).toHaveLength(1);
    expect(gemini.requests[0].input[0].content).toEqual([
      { type: 'text', text: JSON.stringify({ description: DESCRIPTION }) },
    ]);
    expect(gemini.raw[0]).not.toContain('draft@test.dev');
  });

  it('lists the numbers the model made up (criteria 13, 14)', async () => {
    gemini.reset(
      model({
        titles: ['Suporte 500ml', 'Suporte Celular Mesa'],
        description: 'Aguenta 8 kg.',
      }),
    );

    const response = await draft(DESCRIPTION).expect(200);

    expect(response.body).toMatchObject({
      titles: ['Suporte Celular Mesa'],
      unverified: ['8'],
    });
  });

  it('refuses a request without the description with 400 (criterion 15)', async () => {
    await draft().expect(400);
  });

  it.each([
    [null],
    ['   '],
    ['curto'],
    ['a'.repeat(9)],
    ['a'.repeat(1001)],
    [12345],
  ])(
    'refuses the description %j with 400 (criterion 15)',
    async (description) => {
      await draft(description).expect(400);
      expect(gemini.requests).toHaveLength(0);
    },
  );

  it.each([['a'.repeat(10)], ['a'.repeat(1000)]])(
    'accepts a description of %s characters (criterion 15)',
    async (description) => {
      gemini.reset(model());

      await draft(description).expect(200);
    },
  );

  it('answers 502 when the model gives fewer than five prompts (criterion 16)', async () => {
    gemini.reset(model({ imagePrompts: ['1', '2', '3', '4'] }));

    const response = await draft(DESCRIPTION).expect(502);

    expect(response.body).toMatchObject({ code: 'model_unavailable' });
  });

  it('answers 502 when the model fails (criterion 17)', async () => {
    const response = await draft(DESCRIPTION).expect(502);

    expect(response.body).toMatchObject({ code: 'model_unavailable' });
  });

  it('answers 503 without a key (criterion 17)', async () => {
    const config = app.get(ConfigService, { strict: false });
    const spy = jest.spyOn(config, 'get').mockReturnValue('');

    const response = await draft(DESCRIPTION).expect(503);
    spy.mockRestore();

    expect(response.body).toMatchObject({ code: 'model_not_configured' });
  });

  it('allows five drafts a minute and refuses the sixth (criterion 19)', async () => {
    for (let made = 0; made < 5; made++) {
      gemini.reset(model());
      await draft(DESCRIPTION).expect(200);
    }

    await draft(DESCRIPTION).expect(429);
  });

  it('keeps ten questions a minute on the other routes (criterion 19)', async () => {
    for (let made = 0; made < 5; made++) {
      gemini.reset(model());
      await draft(DESCRIPTION).expect(200);
    }

    const other = await request(app.getHttpServer())
      .post('/insights/questions')
      .set('Authorization', bearer)
      .send({ question: 'como vão as vendas?' });

    expect(other.status).not.toBe(429);
  });

  it('asks for a login (criterion 21)', async () => {
    await request(app.getHttpServer())
      .post('/insights/new-listing-draft')
      .send({ description: DESCRIPTION })
      .expect(401);
  });
});
