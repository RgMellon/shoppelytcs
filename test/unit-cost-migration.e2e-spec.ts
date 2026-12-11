import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp, resetDatabase, signUp } from './support/app';

const BACKFILL = readFileSync(
  join(
    __dirname,
    '../prisma/migrations/20261211200000_unit_cost/migration.sql',
  ),
  'utf8',
)
  .split(';')
  .find((statement) => statement.includes('UPDATE'))!;

type OldCost = [
  grams: number | null,
  pricePerKg: number | null,
  energy: number | null,
  packaging: number | null,
  reserve: number | null,
];

describe('Unit cost migration (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => resetDatabase(app));

  it('turns the 3D cost into the unit cost and keeps the rest', async () => {
    const prisma = app.get(PrismaService);
    const { userId } = await signUp(app, 'ana@loja.com');
    const old: Record<string, OldCost> = {
      a: [35, 68, 0.18, 1, null],
      b: [50, 70, 1.5, 2, 0.5],
      c: [33.33, 68.15, 0, null, null],
      d: [1, 5, 0, 0, null],
      e: [null, null, 1, 1, 4.5],
      f: [35, 68, null, 1, null],
    };
    const { variants } = await prisma.product.create({
      data: {
        userId,
        shopId: 55n,
        itemId: 1n,
        name: 'Produto',
        variants: {
          create: Object.keys(old).map((name, index) => ({
            modelId: BigInt(index + 1),
            name,
          })),
        },
      },
      include: { variants: true },
    });
    for (const { id, name } of variants) {
      const [grams, price, energy, packaging, reserve] = old[name!];
      await prisma.$executeRaw`
        INSERT INTO product_costs (variant_id, filament_grams, filament_price_per_kg, energy_cost, packaging_cost, failure_reserve, notes)
        VALUES (${id}::uuid, ${grams}::decimal, ${price}::decimal, ${energy}::decimal, ${packaging}::decimal, ${reserve}::decimal, ${name})`;
    }

    await prisma.$executeRawUnsafe(BACKFILL);

    const rows = await prisma.$queryRaw<
      {
        notes: string;
        unit_cost: string | null;
        packaging_cost: string | null;
        filament_grams: string | null;
        energy_cost: string | null;
        failure_reserve: string | null;
      }[]
    >`SELECT notes, unit_cost::text, packaging_cost::text, filament_grams::text, energy_cost::text, failure_reserve::text FROM product_costs ORDER BY notes`;
    expect(
      rows.map((row) => [row.notes, row.unit_cost, row.packaging_cost]),
    ).toEqual([
      ['a', '2.56', '1.00'],
      ['b', '5.50', '2.00'],
      ['c', '2.27', null],
      ['d', '0.01', '0.00'],
      ['e', null, '1.00'],
      ['f', null, '1.00'],
    ]);
    expect(
      rows
        .filter((row) => ['e', 'f'].includes(row.notes))
        .map((row) => [
          row.filament_grams,
          row.energy_cost,
          row.failure_reserve,
        ]),
    ).toEqual([
      [null, '1.00', '4.50'],
      ['35.00', null, null],
    ]);
  });
});
