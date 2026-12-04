import type {
  Prisma,
  Product as ProductRow,
  ProductVariant as VariantRow,
} from '@prisma/client';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import type { CatalogRepository } from '../../domain/catalog.repository';
import type {
  CatalogOwner,
  Product,
  SyncedProduct,
  Variant,
} from '../../domain/product';

const WITH_VARIANTS = {
  variants: { orderBy: { modelId: 'asc' } },
} satisfies Prisma.ProductInclude;

export class CatalogPrismaRepository implements CatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async saveProduct(
    { userId, shopId }: CatalogOwner,
    product: SyncedProduct,
    syncedAt: Date,
  ) {
    const itemId = BigInt(product.itemId);
    const data = {
      shopId,
      name: product.name,
      status: product.status,
      hasModel: product.hasModel,
      syncedAt,
    };
    await this.prisma.$transaction(async (tx) => {
      const { id: productId } = await tx.product.upsert({
        where: { userId_itemId: { userId, itemId } },
        create: { userId, itemId, ...data },
        update: data,
      });
      for (const variant of product.variants) {
        const modelId = BigInt(variant.modelId);
        const values = { ...variant, modelId, isActive: true, syncedAt };
        await tx.productVariant.upsert({
          where: { productId_modelId: { productId, modelId } },
          create: { productId, ...values },
          update: values,
        });
      }
      await tx.productVariant.updateMany({
        where: {
          productId,
          modelId: { notIn: product.variants.map((v) => BigInt(v.modelId)) },
        },
        data: { isActive: false },
      });
    });
  }

  async findProduct({ userId, shopId }: CatalogOwner, itemId: string) {
    const row = await this.prisma.product.findFirst({
      where: { userId, shopId, itemId: BigInt(itemId) },
      include: WITH_VARIANTS,
    });
    return row && toProduct(row);
  }
}

function toProduct(row: ProductRow & { variants: VariantRow[] }): Product {
  return {
    itemId: row.itemId.toString(),
    name: row.name,
    status: row.status ?? '',
    hasModel: row.hasModel,
    syncedAt: row.syncedAt,
    variants: row.variants.map(toVariant),
  };
}

function toVariant(row: VariantRow): Variant {
  return {
    modelId: row.modelId.toString(),
    name: row.name,
    price: row.price?.toNumber() ?? null,
    originalPrice: row.originalPrice?.toNumber() ?? null,
    stockAvailable: row.stockAvailable,
    stockReserved: row.stockReserved,
    isActive: row.isActive,
  };
}
