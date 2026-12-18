import { ModelUnavailableError } from '../../../../common/errors/insights.errors';
import {
  draftData,
  DRAFT_INSTRUCTIONS,
  IMAGE_SLOTS,
  newListingDraft,
  type DraftModel,
  type NewListingDraft,
} from '../../domain/new-listing-draft';

export class PrepareNewListingDraftUseCase {
  constructor(private readonly model: DraftModel) {}

  async execute(description: string): Promise<NewListingDraft> {
    const reply = await this.model.draft({
      instructions: DRAFT_INSTRUCTIONS,
      data: JSON.stringify(draftData(description)),
    });
    const draft = newListingDraft(reply, description);
    if (
      !draft.titles.length ||
      !draft.description ||
      draft.imagePrompts.length < IMAGE_SLOTS.length
    ) {
      throw new ModelUnavailableError();
    }
    return draft;
  }
}
