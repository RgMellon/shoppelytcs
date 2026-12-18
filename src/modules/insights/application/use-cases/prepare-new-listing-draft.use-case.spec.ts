import { ModelUnavailableError } from '../../../../common/errors/insights.errors';
import type { DraftModel, ModelDraft } from '../../domain/new-listing-draft';
import { PrepareNewListingDraftUseCase } from './prepare-new-listing-draft.use-case';

const DESCRIPTION = 'suporte de celular dobrável de alumínio para mesa';
const REPLY: ModelDraft = {
  titles: ['Suporte de Celular Dobrável Alumínio'],
  description: 'Suporte dobrável.',
  imagePrompts: ['1', '2', '3', '4', '5'],
};
const model = (reply: ModelDraft) => {
  const draft = jest.fn<
    ReturnType<DraftModel['draft']>,
    [Parameters<DraftModel['draft']>[0]]
  >();
  draft.mockResolvedValue(reply);
  return { draft };
};

describe('PrepareNewListingDraftUseCase', () => {
  it('sends the model only the description (criterion 18)', async () => {
    const fake = model(REPLY);

    await new PrepareNewListingDraftUseCase(fake).execute(DESCRIPTION);

    expect(JSON.parse(fake.draft.mock.calls[0][0].data)).toEqual({
      description: DESCRIPTION,
    });
  });

  it('is built with the model alone (criterion 18)', () => {
    expect(PrepareNewListingDraftUseCase.length).toBe(1);
  });

  it.each([
    ['fewer than five prompts', { imagePrompts: ['1', '2', '3', '4'] }],
    ['no title left', { titles: ['Garrafa 999ml'] }],
    ['an empty description', { description: '  ' }],
  ])('fails with model unavailable on %s (criterion 16)', async (_, change) => {
    const fake = model({ ...REPLY, ...change });

    await expect(
      new PrepareNewListingDraftUseCase(fake).execute(DESCRIPTION),
    ).rejects.toThrow(ModelUnavailableError);
  });
});
