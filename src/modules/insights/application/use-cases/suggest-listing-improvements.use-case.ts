import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import type { ListingSource } from '../../domain/listing-diagnosis';
import {
  SUGGESTION_INSTRUCTIONS,
  suggestionData,
  suggestions,
  type ListingSuggestions,
  type SuggestionModel,
} from '../../domain/listing-suggestions';

export class SuggestListingImprovementsUseCase {
  constructor(
    private readonly listings: ListingSource,
    private readonly model: SuggestionModel,
  ) {}

  async execute(userId: string, itemId: string): Promise<ListingSuggestions> {
    const listing = await this.listings.read(userId, itemId);
    if (!listing) throw new ProductNotFoundError();
    const data = suggestionData(listing);
    const reply = await this.model.suggest({
      instructions: SUGGESTION_INSTRUCTIONS,
      data: JSON.stringify(data),
      imageUrls: listing.images,
    });
    return suggestions(reply, data, listing);
  }
}
