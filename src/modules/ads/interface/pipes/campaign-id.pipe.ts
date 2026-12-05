import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const LARGEST_ID = 9_223_372_036_854_775_807n;

@Injectable()
export class CampaignIdPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (!/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > LARGEST_ID) {
      throw new BadRequestException('campaignId must be a positive integer');
    }
    return value;
  }
}
