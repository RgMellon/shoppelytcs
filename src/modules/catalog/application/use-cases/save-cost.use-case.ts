import {
  EmptyCostError,
  IncompleteFilamentError,
} from '../../../../common/errors/catalog.errors';
import type { CatalogRepository } from '../../domain/catalog.repository';
import { COST_AMOUNTS, type ProductCost } from '../../domain/product-cost';
import type { CatalogAccess } from '../catalog-access';
import { costView } from '../cost-view';
import { findOwnedVariant } from '../find-variant';

export interface SaveCostInput extends Partial<ProductCost> {
  userId: string;
  itemId: string;
  modelId: string;
}

export class SaveCostUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute({ userId, itemId, modelId, ...input }: SaveCostInput) {
    if (COST_AMOUNTS.every((field) => input[field] === undefined)) {
      throw new EmptyCostError();
    }
    const filamentGrams = input.filamentGrams ?? null;
    const filamentPricePerKg = input.filamentPricePerKg ?? null;
    if ((filamentGrams === null) !== (filamentPricePerKg === null)) {
      throw new IncompleteFilamentError();
    }
    const { owner } = await findOwnedVariant(
      this.catalog,
      this.access,
      userId,
      itemId,
      modelId,
    );
    const cost: ProductCost = {
      filamentGrams,
      filamentPricePerKg,
      energyCost: input.energyCost ?? null,
      packagingCost: input.packagingCost ?? null,
      failureReserve: input.failureReserve ?? null,
      notes: input.notes ?? null,
    };
    await this.catalog.saveCost(owner, itemId, modelId, cost);
    return costView(modelId, cost);
  }
}
