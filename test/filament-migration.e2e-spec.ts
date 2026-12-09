import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp, resetDatabase, signUp } from './support/app';

const TOOTHBRUSH_HOLDER = 'b07485bf-d6fc-40c7-b38e-53bc641d3d6c';
const ADJUSTMENT = readFileSync(
  join(
    __dirname,
    '../prisma/migrations/20261208210100_toothbrush_holder_filament/migration.sql',
  ),
  'utf8',
);

describe('Toothbrush holder cost adjustment (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => resetDatabase(app));

  it('changes only the four variations of that product', async () => {
    const prisma = app.get(PrismaService);
    const { userId } = await signUp(app, 'ana@loja.com');
    const seed = (itemId: bigint, names: string[], id?: string) =>
      prisma.product.create({
        data: {
          id,
          userId,
          shopId: 55n,
          itemId,
          name: 'Produto',
          variants: {
            create: names.map((name, index) => ({
              modelId: BigInt(index + 1),
              name,
              cost: {
                create: {
                  filamentCost: 2.38,
                  energyCost: 0.18,
                  failureReserve: 4.5,
                },
              },
            })),
          },
        },
      });
    await seed(
      1n,
      ['Preto,01', 'Branco,01', 'Preto,02', 'Branco,02'],
      TOOTHBRUSH_HOLDER,
    );
    await seed(2n, ['Preto,01']);

    await prisma.$executeRawUnsafe(ADJUSTMENT);

    const rows = await prisma.productCost.findMany({
      include: { variant: { include: { product: true } } },
    });
    const found = rows
      .map((row) => [
        Number(row.variant.product.itemId),
        row.variant.name,
        row.filamentGrams?.toNumber() ?? null,
        row.filamentPricePerKg?.toNumber() ?? null,
        row.failureReserve?.toNumber() ?? null,
        row.filamentCost?.toNumber(),
        row.energyCost?.toNumber(),
      ])
      .sort();
    expect(found).toEqual(
      [
        [1, 'Branco,01', 35, 68, null, 2.38, 0.18],
        [1, 'Branco,02', 70, 68, null, 2.38, 0.18],
        [1, 'Preto,01', 35, 68, null, 2.38, 0.18],
        [1, 'Preto,02', 70, 68, null, 2.38, 0.18],
        [2, 'Preto,01', null, null, 4.5, 2.38, 0.18],
      ].sort(),
    );
  });
});
