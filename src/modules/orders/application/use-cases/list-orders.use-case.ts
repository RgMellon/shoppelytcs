import { InvalidDateRangeError } from '../../../../common/errors/orders.errors';
import { offsetOf, type PageRequest } from '../../../../common/pagination';
import type { Order } from '../../domain/order';
import type { OrderRepository } from '../../domain/order.repository';
import {
  addDays,
  startOfDay,
} from '../../../../common/calendar/sao-paulo-calendar';
import type { OrderAccess } from '../order-access';

const FIRST_DAY = '1970-01-01';
const LAST_DAY = '9998-12-31';

export interface ListOrdersRequest extends PageRequest {
  status?: string;
  from?: string;
  to?: string;
}

export class ListOrdersUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly access: OrderAccess,
  ) {}

  async execute(userId: string, request: ListOrdersRequest) {
    const { page, pageSize, status, from, to } = request;
    if (from && to && from > to) throw new InvalidDateRangeError();
    const owner = await this.access.ownerOf(userId);
    const found = owner
      ? await this.orders.findOrders(owner, {
          status,
          createdFrom: from ? startOfDay(within(from)) : undefined,
          createdBefore: to ? startOfDay(addDays(within(to), 1)) : undefined,
          skip: offsetOf({ page, pageSize }),
          take: pageSize,
        })
      : { orders: [] as Order[], total: 0 };
    return { items: found.orders, page, pageSize, total: found.total };
  }
}

function within(day: string) {
  if (day < FIRST_DAY) return FIRST_DAY;
  return day > LAST_DAY ? LAST_DAY : day;
}
