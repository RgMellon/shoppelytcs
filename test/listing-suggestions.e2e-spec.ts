import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  connectShop,
  createApp,
  resetDatabase,
  resetThrottle,
  signUp,
} from './support/app';
import { FakeListings } from './support/fake-listings';
import { FakeShopee } from './support/fake-shopee';
import { FakeGemini, say } from './support/insights-app';

interface ImageInput {
  type: string;
  text?: string;
  uri?: string;
}

const KEEP = /Mantenha o produto idêntico/;

describe('Listing suggestions (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const gemini = new FakeGemini();
  let fake: FakeListings;

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
    gemini.start();
  });
  afterAll(async () => {
    gemini.stop();
    await app.close();
    await shopee.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    gemini.reset();
    fake = new FakeListings();
    fake.items = [
      {
        item_id: 100,
        item_name: 'Saboneteira Inox',
        item_status: 'NORMAL',
        deboost: false,
      },
    ];
    fake.images = [
      'https://cf.shopee.com.br/file/a',
      'https://cf.shopee.com.br/file/b',
    ];
    fake.tree = [{ attribute_id: 7, mandatory: false, name: 'Tamanho' }];
    fake.attributes = [
      {
        attribute_id: 7,
        attribute_value_list: [{ value_id: 0, original_value_name: '15 CM' }],
      },
    ];
    fake.keywords = [
      { keyword: 'saboneteira', quality_score: 10, search_volume: 900 },
    ];
    fake.comments = [
      {
        comment: 'veio certinho',
        rating_star: 5,
        create_time: 1_700_000_000,
        buyer_username: 'maria.compradora',
      },
    ];
    shopee.answer = (call) => fake.answer(call);
  });

  async function connected() {
    const user = await signUp(app, 'ana@loja.com');
    expect((await connectShop(app, user.bearer, 55)).status).toBe(200);
    shopee.calls = [];
    return user;
  }

  const suggest = (bearer: string, itemId = '100') =>
    request(app.getHttpServer())
      .post(`/insights/products/${itemId}/diagnosis/suggestions`)
      .set('Authorization', bearer);

  const model = (change: object = {}) =>
    say(
      JSON.stringify({
        titles: [
          'Saboneteira Inox 15 cm',
          'Kit 2 Saboneteiras Inox',
          'Saboneteira Inox Banheiro',
        ],
        description:
          'Saboneteira de inox. Duplique o anúncio para vender mais.',
        photoCritique: 'A capa tem fundo escuro e aguenta 8 kg.',
        imagePrompts: [
          'Fundo branco liso.',
          'Luz suave.',
          'Em uso.',
          'Detalhe.',
        ],
        ...change,
      }),
    );

  it('sends the photos by URL with the listing data and answers titles, description, critique and 4 prompts', async () => {
    gemini.reset(model());
    const { bearer } = await connected();

    const response = await suggest(bearer).expect(200);

    expect(response.body).toEqual({
      titles: ['Saboneteira Inox 15 cm', 'Saboneteira Inox Banheiro'],
      description: 'Saboneteira de inox.',
      photoCritique: 'A capa tem fundo escuro e aguenta 8 kg.',
      imagePrompts: [
        {
          photo: 'cover',
          imageUrl: 'https://cf.shopee.com.br/file/a',
          prompt: expect.stringMatching(
            /^Fundo branco liso\. Proporção 1:1\./,
          ) as string,
        },
        {
          photo: 'existing',
          imageUrl: 'https://cf.shopee.com.br/file/b',
          prompt: expect.stringMatching(KEEP) as string,
        },
        {
          photo: 'new',
          imageUrl: 'https://cf.shopee.com.br/file/a',
          prompt: expect.stringMatching(KEEP) as string,
        },
        {
          photo: 'new',
          imageUrl: 'https://cf.shopee.com.br/file/a',
          prompt: expect.stringMatching(KEEP) as string,
        },
      ],
      unverified: ['8'],
    });

    const [input] = gemini.requests[0].input as unknown as {
      content: ImageInput[];
    }[];
    expect(input.content.filter((part) => part.type === 'image')).toEqual([
      expect.objectContaining({ uri: 'https://cf.shopee.com.br/file/a' }),
      expect.objectContaining({ uri: 'https://cf.shopee.com.br/file/b' }),
    ]);
    const data = JSON.parse(input.content[0].text!) as Record<string, unknown>;
    expect(data).toMatchObject({
      title: 'Saboneteira Inox',
      description: 'Saboneteira de inox para banheiro',
      attributes: [{ name: 'Tamanho', values: ['15 CM'] }],
      keywords: [{ keyword: 'saboneteira', searchVolume: 900 }],
      reviews: [{ rating: 5, text: 'veio certinho' }],
    });
    expect(gemini.raw[0]).not.toContain('maria.compradora');
    expect(shopee.calls.every((call) => call.method === 'GET')).toBe(true);
  });

  it('answers 404 for an item of another shop without calling the model', async () => {
    const { bearer } = await connected();

    await suggest(bearer, '999').expect(404);
    expect(gemini.requests).toHaveLength(0);
  });

  it('answers 502 model unavailable when the model fails', async () => {
    gemini.reset({ status: 500, body: {} });
    const { bearer } = await connected();

    const response = await suggest(bearer).expect(502);

    expect(response.body).toMatchObject({ code: 'model_unavailable' });
  });

  it('answers 401 without a token', async () => {
    await request(app.getHttpServer())
      .post('/insights/products/100/diagnosis/suggestions')
      .expect(401);
  });
});
