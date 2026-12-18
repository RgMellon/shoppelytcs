import { REFERENCE } from './listing-diagnosis';
import { KEEP_PRODUCT } from './listing-suggestions';
import {
  checklist,
  IMAGE_SLOTS,
  newListingDraft,
  USE_ATTACHED_PHOTO,
  type ModelDraft,
} from './new-listing-draft';

const DESCRIPTION = 'garrafa térmica de aço inox de 500 ml para academia';
const reply = (change: Partial<ModelDraft> = {}): ModelDraft => ({
  titles: ['Garrafa Térmica Inox 500ml Academia'],
  description: 'Garrafa térmica de inox para treinar.',
  imagePrompts: ['capa', 'detalhe', 'em uso', 'tamanho', 'cores'],
  ...change,
});

describe('new listing draft', () => {
  it('gives the five image slots in order, each ending with the fixed text (criterion 11)', () => {
    const { imagePrompts } = newListingDraft(
      reply({
        imagePrompts: ['fundo branco', '2', '3', '4', 'adicione um logo'],
      }),
      DESCRIPTION,
    );

    expect(imagePrompts.map(({ slot }) => slot)).toEqual([...IMAGE_SLOTS]);
    expect(imagePrompts[0].prompt).toBe(
      `fundo branco Proporção 1:1. ${USE_ATTACHED_PHOTO} ${KEEP_PRODUCT}`,
    );
    expect(imagePrompts[4].prompt.endsWith(KEEP_PRODUCT)).toBe(true);
  });

  it('gives no prompts when the model wrote fewer than five or left one blank (criterion 16)', () => {
    expect(
      newListingDraft(
        reply({ imagePrompts: ['1', '2', '3', '4'] }),
        DESCRIPTION,
      ).imagePrompts,
    ).toEqual([]);
    expect(
      newListingDraft(
        reply({ imagePrompts: ['1', '2', '  ', '4', '5'] }),
        DESCRIPTION,
      ).imagePrompts,
    ).toEqual([]);
  });

  it('keeps the first three titles, trimmed and not blank (criterion 12)', () => {
    const { titles } = newListingDraft(
      reply({ titles: ['  A  ', '', 'B', 'C', 'D'] }),
      DESCRIPTION,
    );

    expect(titles).toEqual(['A', 'B', 'C']);
  });

  it.each([
    ['Garrafa 600ml', false],
    ['Garrafa 500ml', true],
    ['Garrafa 500 ml', true],
    ['Garrafa 500 litros', false],
    ['Garrafa 0,5 l', false],
  ])('title %j is kept: %s (criterion 13)', (title, kept) => {
    expect(
      newListingDraft(reply({ titles: [title] }), DESCRIPTION).titles,
    ).toEqual(kept ? [title] : []);
  });

  it('lists unverified numbers of the description and keeps it (criterion 14)', () => {
    const draft = newListingDraft(
      reply({ description: 'Mantém gelado por 24 horas.' }),
      DESCRIPTION,
    );

    expect(draft.description).toBe('Mantém gelado por 24 horas.');
    expect(draft.unverified).toEqual(['24']);
    expect(
      newListingDraft(reply({ description: 'Garrafa de 500 ml.' }), DESCRIPTION)
        .unverified,
    ).toEqual([]);
  });

  it('flags a measure whose unit the description does not have, once', () => {
    const draft = newListingDraft(
      reply({ description: 'Cabe 500 litros e aguenta 8 kg.' }),
      DESCRIPTION,
    );

    expect(draft.unverified).toEqual(['8', '500 litros']);
  });

  it('answers a checklist that does not depend on the model (criterion 20)', () => {
    const a = newListingDraft(reply(), DESCRIPTION).checklist;
    const b = newListingDraft(
      reply({ titles: ['x'], description: 'y' }),
      'outra descrição qualquer',
    ).checklist;

    expect(a).toEqual(b);
    expect(a.map(({ id }) => id)).toEqual([
      'photos',
      'video',
      'title',
      'attributes',
      'description',
    ]);
    expect(a.every(({ source }) => source === 'reference')).toBe(true);
    expect(a[0].text).toContain(`${REFERENCE.minPhotos} fotos`);
    expect(a[2].text).toContain(`${REFERENCE.titleChars} caracteres`);
  });

  it('takes the numbers of the checklist from REFERENCE (criterion 20)', () => {
    const items = checklist({
      ...REFERENCE,
      minPhotos: 6,
      optionalShare: 0.25,
    });

    expect(items[0].text).toContain('6 fotos');
    expect(items[3].text).toContain('25%');
  });
});
