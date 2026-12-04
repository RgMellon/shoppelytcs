import { Module } from '@nestjs/common';
import { Pacer } from './pacer';

export const SHOPEE_PACER = Symbol('SHOPEE_PACER');

const CALL_INTERVAL_MS = 120;

@Module({
  providers: [
    { provide: SHOPEE_PACER, useFactory: () => new Pacer(CALL_INTERVAL_MS) },
  ],
  exports: [SHOPEE_PACER],
})
export class PacerModule {}
