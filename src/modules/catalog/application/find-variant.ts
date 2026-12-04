import {
  ProductNotFoundError,
  VariantNotFoundError,
} from '../../../common/errors/catalog.errors';
import type { CatalogRepository } from '../domain/catalog.repository';
import type { CatalogAccess } from './catalog-access';

export async function findOwnedProduct(
  catalog: CatalogRepository,
  access: CatalogAccess,
  userId: string,
  itemId: string,
) {
  const owner = await access.ownerOf(userId);
  const product = owner && (await catalog.findProduct(owner, itemId));
  if (!owner || !product) throw new ProductNotFoundError();
  return { owner, product };
}

export async function findOwnedVariant(
  catalog: CatalogRepository,
  access: CatalogAccess,
  userId: string,
  itemId: string,
  modelId: string,
) {
  const { owner, product } = await findOwnedProduct(
    catalog,
    access,
    userId,
    itemId,
  );
  const variant = product.variants.find((v) => v.modelId === modelId);
  if (!variant) throw new VariantNotFoundError();
  return { owner, variant };
}
