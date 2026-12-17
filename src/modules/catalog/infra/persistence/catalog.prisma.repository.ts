import type {
  CatalogSyncState as StateRow,
  ProductCost as CostRow,
  ProductImage as ImageRow,
  ProductOption as OptionRow,
  Product as ProductRow,
  ProductVariant as VariantRow,
  ProductVariantOption as LinkRow,
} from '@prisma/client';
import { Prisma } from '@prisma/client';
import { wordsOf } from '../../../../common/text';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import type {
  CatalogRepository,
  FinishedRun,
  ProductQuery,
} from '../../domain/catalog.repository';
import {
  ACTIVE_STATUS,
  INACTIVE_STATUS,
  type CatalogOwner,
  type Product,
  type SyncedProduct,
  type Variant,
} from '../../domain/product';
import type { ProductCost } from '../../domain/product-cost';
import type { SyncError, SyncRun, SyncStatus } from '../../domain/sync-run';

const WITH_VARIANTS = {
  variants: { orderBy: { modelId: 'asc' }, include: { cost: true } },
} satisfies Prisma.ProductInclude;

const WITH_PHOTOS = {
  images: { orderBy: { position: 'asc' } },
  options: true,
  variants: {
    orderBy: { modelId: 'asc' },
    include: { cost: true, options: { include: { option: true } } },
  },
} satisfies Prisma.ProductInclude;

const WITH_COVER = {
  ...WITH_VARIANTS,
  images: { orderBy: { position: 'asc' }, take: 1 },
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
      await tx.productImage.deleteMany({ where: { productId } });
      await tx.productImage.createMany({
        data: product.images.map((url, position) => ({
          productId,
          position,
          url,
        })),
      });
      await tx.productVariantOption.deleteMany({
        where: { variant: { productId } },
      });
      await tx.productOption.deleteMany({ where: { productId } });
      const optionIds = new Map<string, string>();
      for (const option of product.options) {
        const { id } = await tx.productOption.create({
          data: { productId, ...option },
        });
        optionIds.set(`${option.tier}:${option.position}`, id);
      }
      for (const { tierIndex, ...variant } of product.variants) {
        const modelId = BigInt(variant.modelId);
        const values = { ...variant, modelId, isActive: true, syncedAt };
        const { id: variantId } = await tx.productVariant.upsert({
          where: { productId_modelId: { productId, modelId } },
          create: { productId, ...values },
          update: values,
        });
        const links = tierIndex.flatMap((position, tier) => {
          const optionId = optionIds.get(`${tier}:${position}`);
          return optionId ? [{ variantId, optionId }] : [];
        });
        await tx.productVariantOption.createMany({ data: links });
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
      include: WITH_PHOTOS,
    });
    return row && toProduct(row);
  }

  async listActiveProducts({ userId, shopId }: CatalogOwner) {
    const rows = await this.prisma.product.findMany({
      where: { userId, shopId, status: ACTIVE_STATUS },
      include: WITH_VARIANTS,
      orderBy: [{ name: 'asc' }, { itemId: 'asc' }],
    });
    return rows.map(toProduct);
  }

  async listProducts({ userId, shopId }: CatalogOwner) {
    const rows = await this.prisma.product.findMany({
      where: { userId, shopId },
      include: WITH_VARIANTS,
    });
    return rows.map(toProduct);
  }

  async saveCost(
    { userId, shopId }: CatalogOwner,
    itemId: string,
    modelId: string,
    cost: ProductCost,
  ) {
    const { id: variantId } = await this.prisma.productVariant.findFirstOrThrow(
      {
        where: {
          modelId: BigInt(modelId),
          product: { userId, shopId, itemId: BigInt(itemId) },
        },
        select: { id: true },
      },
    );
    await this.prisma.productCost.upsert({
      where: { variantId },
      create: { variantId, ...cost },
      update: cost,
    });
  }

  async findProducts(
    { userId, shopId }: CatalogOwner,
    { status, search, skip, take }: ProductQuery,
  ) {
    const where: Prisma.ProductWhereInput = {
      userId,
      shopId,
      ...(status === 'active' && { status: ACTIVE_STATUS }),
      ...(status === 'inactive' && { NOT: { status: ACTIVE_STATUS } }),
      ...(search && {
        id: { in: await this.idsByName({ userId, shopId }, search) },
      }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: WITH_COVER,
        orderBy: [{ name: 'asc' }, { itemId: 'asc' }],
        skip,
        take,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { products: rows.map(toProduct), total };
  }

  private async idsByName({ userId, shopId }: CatalogOwner, search: string) {
    const matches = wordsOf(search).map(
      (word) =>
        Prisma.sql`AND unaccent(name) ILIKE unaccent(${`%${word}%`}::text)`,
    );
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM products
      WHERE user_id = ${userId}::uuid AND shop_id = ${shopId}
      ${matches.length ? Prisma.join(matches, ' ') : Prisma.empty}`;
    return rows.map((row) => row.id);
  }

  async listPresentItemIds({ userId, shopId }: CatalogOwner) {
    const rows = await this.prisma.product.findMany({
      where: { userId, shopId, NOT: { status: INACTIVE_STATUS } },
      select: { itemId: true },
    });
    return rows.map((row) => row.itemId.toString());
  }

  async deactivate({ userId, shopId }: CatalogOwner, itemIds: string[]) {
    await this.prisma.product.updateMany({
      where: { userId, shopId, itemId: { in: itemIds.map(BigInt) } },
      data: { status: INACTIVE_STATUS },
    });
  }

  async startRun({ userId, shopId }: CatalogOwner, startedAt: Date) {
    const run = {
      startedAt,
      finishedAt: null,
      status: null,
      productsFound: 0,
      productsSaved: 0,
      variantsSaved: 0,
      productsFailed: 0,
      productsDeactivated: 0,
      errors: [],
    };
    await this.prisma.catalogSyncState.upsert({
      where: { userId_shopId: { userId, shopId } },
      create: { userId, shopId, ...run },
      update: run,
    });
  }

  async finishRun(
    { userId, shopId }: CatalogOwner,
    { finishedAt, summary, coveredCatalog }: FinishedRun,
  ) {
    await this.prisma.catalogSyncState.update({
      where: { userId_shopId: { userId, shopId } },
      data: {
        ...summary,
        errors: summary.errors.map((error) => ({ ...error })),
        finishedAt,
        ...(coveredCatalog && { lastSyncedAt: finishedAt }),
      },
    });
  }

  async state({ userId, shopId }: CatalogOwner) {
    const product = { userId, shopId, status: ACTIVE_STATUS };
    const [row, totalProducts, totalVariants] = await Promise.all([
      this.prisma.catalogSyncState.findUnique({
        where: { userId_shopId: { userId, shopId } },
      }),
      this.prisma.product.count({ where: product }),
      this.prisma.productVariant.count({ where: { isActive: true, product } }),
    ]);
    return {
      lastSyncedAt: row?.lastSyncedAt ?? null,
      lastRun: row && toRun(row),
      totalProducts,
      totalVariants,
    };
  }
}

function toRun(row: StateRow): SyncRun {
  return {
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    status: row.status as SyncStatus | null,
    productsFound: row.productsFound,
    productsSaved: row.productsSaved,
    variantsSaved: row.variantsSaved,
    productsFailed: row.productsFailed,
    productsDeactivated: row.productsDeactivated,
    errors: row.errors as unknown as SyncError[],
  };
}

type VariantWithCost = VariantRow & {
  cost: CostRow | null;
  options?: (LinkRow & { option: OptionRow })[];
};

function toProduct(
  row: ProductRow & {
    variants: VariantWithCost[];
    images?: ImageRow[];
    options?: OptionRow[];
  },
): Product {
  return {
    itemId: row.itemId.toString(),
    name: row.name,
    status: row.status ?? '',
    hasModel: row.hasModel,
    syncedAt: row.syncedAt,
    images: (row.images ?? []).map((image) => image.url),
    options: (row.options ?? []).map(({ tier, position, name, imageUrl }) => ({
      tier,
      position,
      name,
      imageUrl,
    })),
    variants: row.variants.map(toVariant),
  };
}

function toVariant(row: VariantWithCost): Variant {
  return {
    modelId: row.modelId.toString(),
    name: row.name,
    price: row.price?.toNumber() ?? null,
    originalPrice: row.originalPrice?.toNumber() ?? null,
    stockAvailable: row.stockAvailable,
    stockReserved: row.stockReserved,
    tierIndex: tierIndexOf(row.options ?? []),
    isActive: row.isActive,
    cost: row.cost && toCost(row.cost),
  };
}

function tierIndexOf(links: { option: OptionRow }[]): number[] {
  const tierIndex: number[] = [];
  for (const { option } of links) tierIndex[option.tier] = option.position;
  return tierIndex;
}

function toCost(row: CostRow): ProductCost {
  return {
    unitCost: row.unitCost?.toNumber() ?? null,
    packagingCost: row.packagingCost?.toNumber() ?? null,
    notes: row.notes,
  };
}
