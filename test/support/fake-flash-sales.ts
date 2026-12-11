import { type FakeAnswer, type FakeCall, tokens } from './fake-shopee';

export interface FakeSale {
  id: number;
  day: string;
  type: number;
  status?: number;
  models: {
    itemId: number;
    modelId: number;
    price: number;
    stock: number;
    status?: number;
  }[];
}

export const startOf = (day: string) => Date.parse(`${day}T03:00:00Z`) / 1000;

export class FakeFlashSales {
  sales: FakeSale[] = [];
  slots: { id: number; day: string }[] = [];
  rejects: number[] = [];
  plainItems: Record<string, unknown>[] = [];
  failing: string | null = null;
  private nextId = 900;

  answer(call: FakeCall): FakeAnswer {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    const endpoint = call.path.split('/').pop()!;
    if (endpoint === this.failing) {
      return { body: { error: 'error_server', response: {} } };
    }
    return { body: { error: '', response: this.respond(endpoint, call) } };
  }

  private respond(endpoint: string, call: FakeCall): unknown {
    if (endpoint === 'get_shop_flash_sale_list') {
      const offset = Number(call.query.offset);
      return {
        flash_sale_list: this.sales
          .filter((sale) => sale.models.length > 0)
          .slice(offset, offset + Number(call.query.limit))
          .map((sale) => ({
            flash_sale_id: sale.id,
            timeslot_id: this.slotOf(sale.day),
            status: sale.status ?? 1,
            type: sale.type,
            start_time: startOf(sale.day),
            end_time: startOf(sale.day) + 86_400,
            item_count: new Set(sale.models.map((m) => m.itemId)).size,
          })),
      };
    }
    if (endpoint === 'get_shop_flash_sale_items') {
      const sale = this.sale(Number(call.query.flash_sale_id));
      return {
        item_info: [
          ...[...new Set(sale.models.map((m) => m.itemId))].map((id) => ({
            item_id: id,
            item_name: `Item ${id}`,
            image: `img-${id}`,
          })),
          ...this.plainItems,
        ],
        models: sale.models.map((m) => ({
          item_id: m.itemId,
          model_id: m.modelId,
          input_promotion_price: m.price,
          campaign_stock: m.stock,
          purchase_limit: 0,
          status: m.status ?? 1,
        })),
      };
    }
    if (endpoint === 'get_time_slot_id') {
      return this.slots.map((slot) => ({
        timeslot_id: slot.id,
        start_time: startOf(slot.day),
        end_time: startOf(slot.day) + 86_400,
      }));
    }
    if (endpoint === 'create_shop_flash_sale') {
      const slot = this.slots.find((s) => s.id === call.body.timeslot_id)!;
      const id = this.nextId++;
      this.sales.push({ id, day: slot.day, type: 1, models: [] });
      return { flash_sale_id: id, status: 1 };
    }
    if (endpoint === 'delete_shop_flash_sale') {
      this.sales = this.sales.filter((s) => s.id !== call.body.flash_sale_id);
      return { status: 0 };
    }
    return this.addItems(call);
  }

  private addItems(call: FakeCall) {
    const sale = this.sale(call.body.flash_sale_id as number);
    const failed: unknown[] = [];
    for (const item of call.body.items as {
      item_id: number;
      models: { model_id: number; input_promo_price: number; stock: number }[];
    }[]) {
      for (const model of item.models) {
        if (this.rejects.includes(model.model_id)) {
          failed.push({
            item_id: item.item_id,
            model_id: model.model_id,
            err_msg: 'item invalid',
          });
          continue;
        }
        sale.models.push({
          itemId: item.item_id,
          modelId: model.model_id,
          price: model.input_promo_price,
          stock: model.stock,
        });
      }
    }
    return { failed_items: failed };
  }

  private sale(id: number) {
    return this.sales.find((sale) => sale.id === id)!;
  }

  private slotOf(day: string) {
    return this.slots.find((slot) => slot.day === day)?.id ?? startOf(day);
  }
}
