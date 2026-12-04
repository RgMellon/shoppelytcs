import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ShopeeAuthGuard } from '../src/modules/shopee.connection/interface/shopee-auth.guard';
import { ShopeeConnectionModule } from '../src/modules/shopee.connection/shopee-connection.module';
import { connectShop, resetDatabase, signUp } from './support/app';
import { FakeShopee } from './support/fake-shopee';

/** Stands in for the sync routes of the next domains. */
@Controller('test-sync')
class SyncController {
  @UseGuards(ShopeeAuthGuard)
  @Get()
  sync() {
    return { synced: true };
  }
}

describe('ShopeeAuthGuard (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();

  beforeAll(async () => {
    await shopee.start();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, ShopeeConnectionModule],
      controllers: [SyncController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
  });

  it('opens a sync route only for a usable connection', async () => {
    await resetDatabase(app);
    const { bearer } = await signUp(app, 'ana@loja.com');
    const sync = () =>
      request(app.getHttpServer())
        .get('/test-sync')
        .set('Authorization', bearer);
    const credential = (data: object) =>
      app.get(PrismaService).shopeeCredential.updateMany({ data });

    expect((await sync().expect(403)).body).toMatchObject({
      code: 'shopee_not_connected',
    });
    await connectShop(app, bearer);
    await sync().expect(200);
    await credential({ refreshFailedAt: new Date() });
    await sync().expect(200);
    await credential({ expiresAt: new Date(Date.now() - 1000) });
    expect((await sync().expect(403)).body).toMatchObject({
      code: 'shopee_reconnect_required',
    });
  });
});
