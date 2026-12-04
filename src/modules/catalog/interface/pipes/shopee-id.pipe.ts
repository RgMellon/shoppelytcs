import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_ID = 9223372036854775807n;

@Injectable()
export class ItemIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    return parseId(value, /^[1-9]\d{0,18}$/, 'itemId');
  }
}

@Injectable()
export class ModelIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    return parseId(value, /^(0|[1-9]\d{0,18})$/, 'modelId');
  }
}

function parseId(value: string, pattern: RegExp, name: string) {
  if (!pattern.test(value) || BigInt(value) > MAX_ID) {
    throw new BadRequestException(`${name} is not a valid Shopee id`);
  }
  return value;
}
