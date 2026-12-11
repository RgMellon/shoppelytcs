import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp } from './support/app';

describe('Cost schema (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('keeps only what depends on the variation in product_costs', async () => {
    const prisma = app.get(PrismaService);
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'product_costs' ORDER BY column_name`;
    expect(columns.map((c) => c.column_name)).toEqual([
      'created_at',
      'id',
      'notes',
      'packaging_cost',
      'unit_cost',
      'updated_at',
      'variant_id',
    ]);
  });

  it('has no table of stored profitability', async () => {
    const prisma = app.get(PrismaService);
    const [{ found }] = await prisma.$queryRaw<{ found: string | null }[]>`
      SELECT to_regclass('profitability_snapshots')::text AS found`;
    expect(found).toBeNull();
  });
});
