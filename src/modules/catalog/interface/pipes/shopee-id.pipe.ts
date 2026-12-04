import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_ID = 9223372036854775807n;

@Injectable()
export class ItemIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    return parseId(value, /^[1-9]\d{0,18}$/, 'itemId');
  }
}

function parseId(value: string, pattern: RegExp, name: string) {
  if (!pattern.test(value) || BigInt(value) > MAX_ID) {
    throw new BadRequestException(`${name} must be a positive integer`);
  }
  return value;
}
