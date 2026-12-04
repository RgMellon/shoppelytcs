import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class OrderSnPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^[A-Za-z0-9]{1,100}$/.test(value)) {
      throw new BadRequestException('orderSn is not a valid Shopee order');
    }
    return value;
  }
}
