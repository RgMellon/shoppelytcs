import { createHmac } from 'node:crypto';

/** `shop` is empty for partner-level calls and `access_token + shop_id` for shop-level ones. */
export function shopeeSignature(
  partnerKey: string,
  partnerId: string,
  path: string,
  timestamp: number,
  shop = '',
): string {
  return createHmac('sha256', partnerKey)
    .update(`${partnerId}${path}${timestamp}${shop}`)
    .digest('hex');
}
