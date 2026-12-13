import type { Listing } from './listing-diagnosis';
import {
  KEEP_PRODUCT,
  SUGGESTION_INSTRUCTIONS,
  photoPlan,
  suggestionData,
  suggestions,
  withoutForbidden,
  type ModelSuggestions,
} from './listing-suggestions';

const listing = (change: Partial<Listing> = {}): Listing => ({
  name: 'Saboneteira Inox',
  description: 'Saboneteira de inox para banheiro',
  violation: {},
  images: ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'],
  imageRatio: '3:4',
  videos: 0,
  attributes: [{ id: 7, values: ['15 CM'] }],
  filledAttributes: [7],
  categoryAttributes: [{ id: 7, name: 'Tamanho', mandatory: false }],
  extra: null,
  reviews: [{ rating: 5, text: 'ótima', date: '2026-12-01T00:00:00.000Z' }],
  keywords: [
    { keyword: 'saboneteira', qualityScore: 10, searchVolume: 900 },
    { keyword: 'porta sabonete', qualityScore: 9, searchVolume: 400 },
  ],
  shopMetrics: null,
  ...change,
});

const reply = (change: Partial<ModelSuggestions> = {}): ModelSuggestions => ({
  titles: ['Saboneteira Inox Banheiro'],
  description: 'Saboneteira de inox.',
  photoCritique: 'Capa com fundo escuro.',
  imagePrompts: ['capa', 'foto 2', 'foto 3', 'foto 4'],
  ...change,
});

const suggest = (change: Partial<ModelSuggestions>, item = listing()) =>
  suggestions(reply(change), suggestionData(item), item);

describe('listing suggestions', () => {
  it('sends title, description, attributes, keywords and reviews with only rating, text and date', () => {
    const data = suggestionData(
      listing({
        reviews: [
          {
            rating: 4,
            text: 'boa',
            date: '2026-12-01T00:00:00.000Z',
            buyer_username: 'maria',
          } as never,
        ],
      }),
    );

    expect(data).toMatchObject({
      title: 'Saboneteira Inox',
      description: 'Saboneteira de inox para banheiro',
      attributes: [{ name: 'Tamanho', values: ['15 CM'] }],
      keywords: [
        { keyword: 'saboneteira', searchVolume: 900 },
        { keyword: 'porta sabonete', searchVolume: 400 },
      ],
      reviews: [{ rating: 4, text: 'boa', date: '2026-12-01T00:00:00.000Z' }],
    });
    expect(JSON.stringify(data)).not.toContain('maria');
  });

  it.each([
    ['Duplique o anúncio para ganhar alcance.', ''],
    ['Republique o produto.', ''],
    ['Apague e recrie o anúncio do zero.', ''],
    ['Exclua o anúncio e suba de novo.', ''],
    [
      'Apague o fundo bagunçado e crie um fundo branco liso.',
      'Apague o fundo bagunçado e crie um fundo branco liso.',
    ],
    [
      'Exclua os objetos ao redor e crie um cenário de banheiro.',
      'Exclua os objetos ao redor e crie um cenário de banheiro.',
    ],
    ['Crie um novo anúncio com outra capa.', ''],
    [
      'Ofereça duplicar a quantidade no kit.',
      'Ofereça duplicar a quantidade no kit.',
    ],
    ['Recrie a foto com fundo branco.', 'Recrie a foto com fundo branco.'],
    [
      'As fotos do anúncio têm fundo apagado.',
      'As fotos do anúncio têm fundo apagado.',
    ],
    [
      'Use fundo branco. Duplique o anúncio. Mostre o produto em uso.',
      'Use fundo branco. Mostre o produto em uso.',
    ],
  ])('removes advice to duplicate or republish: %s', (text, expected) => {
    expect(withoutForbidden(text)).toBe(expected);
  });

  it('removes the forbidden sentence from description, critique, prompts and titles', () => {
    const result = suggest({
      titles: ['Duplique o anúncio', 'Saboneteira Inox'],
      description: 'Boa peça. Republique o anúncio.',
      photoCritique: 'Fundo escuro. Duplique o anúncio.',
      imagePrompts: ['Fundo branco. Apague e recrie o anúncio.', 'b', 'c', 'd'],
    });

    expect(result.titles).toEqual(['Saboneteira Inox']);
    expect(result.description).toBe('Boa peça.');
    expect(result.photoCritique).toBe('Fundo escuro.');
    expect(result.imagePrompts[0].prompt).toMatch(/^Fundo branco\. Proporção/);
  });

  it('drops a title with a number that was not sent and keeps one that was', () => {
    const result = suggest({
      titles: ['Kit 2 peças Saboneteira', 'Saboneteira Inox 15 cm'],
    });

    expect(result.titles).toEqual(['Saboneteira Inox 15 cm']);
  });

  it('does not take review dates, the image ratio or the photo plan as data sent', () => {
    const item = listing({
      name: 'Saboneteira Inox',
      description: 'Saboneteira',
      attributes: [],
      keywords: [],
      imageRatio: '3:4',
      reviews: [{ rating: 5, text: 'ótima', date: '2026-12-02T14:33:21.000Z' }],
    });

    const result = suggest(
      {
        titles: [
          'Kit 2 Saboneteiras',
          'Kit 14 Saboneteiras',
          'Kit 3 Saboneteiras',
        ],
        description: 'Kit com 33 peças.',
      },
      item,
    );

    expect(result.titles).toEqual([]);
    expect(result.unverified).toEqual(['33']);
  });

  it('keeps at most 3 titles', () => {
    const result = suggest({ titles: ['a', 'b', 'c', 'd'] });

    expect(result.titles).toEqual(['a', 'b', 'c']);
  });

  it('lists numbers of the description and critique that were not sent, once each', () => {
    const result = suggest({
      description: 'Tem 15 cm e aguenta 8 kg.',
      photoCritique: 'Mostre os 8 kg na foto.',
    });

    expect(result.unverified).toEqual(['8']);
    expect(result.description).toBe('Tem 15 cm e aguenta 8 kg.');
  });

  it.each([
    [5, ['cover', 'existing', 'existing', 'existing']],
    [2, ['cover', 'existing', 'new', 'new']],
  ])('plans 4 photos for a listing with %i photos', (count, kinds) => {
    const images = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'].slice(
      0,
      count,
    );
    expect(photoPlan(images).map(({ photo }) => photo)).toEqual(kinds);
  });

  it('points each prompt at its photo, a new one at the cover', () => {
    const result = suggest({}, listing({ images: ['1.jpg', '2.jpg'] }));

    expect(result.imagePrompts).toEqual([
      expect.objectContaining({ photo: 'cover', imageUrl: '1.jpg' }),
      expect.objectContaining({ photo: 'existing', imageUrl: '2.jpg' }),
      expect.objectContaining({ photo: 'new', imageUrl: '1.jpg' }),
      expect.objectContaining({ photo: 'new', imageUrl: '1.jpg' }),
    ]);
  });

  it.each([
    ['3:4', 'Proporção 3:4.'],
    [null, 'Proporção 1:1.'],
  ])('asks for the listing ratio %s', (imageRatio, expected) => {
    const result = suggest({}, listing({ imageRatio }));

    expect(
      result.imagePrompts.every(({ prompt }) => prompt.includes(expected)),
    ).toBe(true);
  });

  it('ends every prompt with the fixed text that keeps the product identical, even if the model wrote none', () => {
    const result = suggest({ imagePrompts: ['', 'fundo claro'] });

    expect(result.imagePrompts).toHaveLength(4);
    for (const { prompt } of result.imagePrompts) {
      expect(prompt.endsWith(KEEP_PRODUCT)).toBe(true);
    }
    expect(KEEP_PRODUCT).toMatch(/forma, cor, tamanho e quantidade/);
    expect(KEEP_PRODUCT).toMatch(/texto, selo, logo nem marca d’água/);
  });

  it('tells the model to avoid third-party brands and use only the keywords of the item', () => {
    expect(SUGGESTION_INSTRUCTIONS).toMatch(/Nunca use marca de terceiros/);
    expect(SUGGESTION_INSTRUCTIONS).toMatch(/Use só as palavras-chave/);
  });
});
