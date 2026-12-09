import { ModelUnavailableError } from '../../../../common/errors/insights.errors';
import { InvalidQuestionPeriodError } from '../../../../common/errors/insights.errors';
import type { ChatModel, ToolCall, Turn } from '../../domain/chat-model';
import { instructions } from '../../domain/instructions';
import { defaultPeriod, type Period, periodOf } from '../../domain/period';
import type { ProductFiguresReader } from '../../domain/product-figures';
import {
  adsView,
  marginView,
  periodView,
  pricesView,
  salesView,
  TOOLS,
} from '../../domain/tools';

const MAX_MODEL_CALLS = 5;

export interface Question {
  question: string;
  from?: string;
  to?: string;
}

export interface Figure {
  tool: string;
  from: string | null;
  to: string | null;
  data: { complete: boolean };
}

export class AskProductQuestionUseCase {
  constructor(
    private readonly model: ChatModel,
    private readonly products: ProductFiguresReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, itemId: string, input: Question) {
    const now = this.now();
    const fallback = this.requestedPeriod(input, now);
    const { catalogSyncedAt } = await this.products.product(
      userId,
      itemId,
      fallback,
    );
    const figures: Figure[] = [];
    const turns: Turn[] = [{ type: 'user', text: input.question }];

    for (let call = 0; call < MAX_MODEL_CALLS; call++) {
      const reply = await this.model.reply({
        instructions: instructions(fallback, now),
        tools: TOOLS,
        turns,
      });
      if (!reply.calls.length) {
        return {
          answer: reply.text,
          periods: periodsOf(figures),
          complete: figures.every((figure) => figure.data.complete),
          catalogSyncedAt,
          figures,
        };
      }
      turns.push({ type: 'model', steps: reply.steps });
      for (const toolCall of reply.calls) {
        const result = await this.run(
          { userId, itemId, fallback, now },
          toolCall,
          figures,
        );
        turns.push({ type: 'tool_result', call: toolCall, result });
      }
    }
    throw new ModelUnavailableError();
  }

  private requestedPeriod({ from, to }: Question, now: Date) {
    if (from === undefined && to === undefined) return defaultPeriod(now);
    const period = periodOf(from, to, now);
    if (!period) throw new InvalidQuestionPeriodError();
    return period;
  }

  private async run(
    scope: { userId: string; itemId: string; fallback: Period; now: Date },
    call: ToolCall,
    figures: Figure[],
  ): Promise<object> {
    if (!TOOLS.some((tool) => tool.name === call.name)) {
      return { error: 'ferramenta desconhecida' };
    }
    const { from, to } = call.arguments;
    const period =
      call.name === 'unit_margin' || (from === undefined && to === undefined)
        ? scope.fallback
        : periodOf(from, to, scope.now);
    if (!period) {
      return {
        error:
          'período inválido: envie from e to em AAAA-MM-DD, até ontem, com no máximo 90 dias',
      };
    }
    const data = await this.read(call.name, scope, period);
    if (call.name === 'unit_margin') {
      figures.push({ tool: call.name, from: null, to: null, data });
      return data;
    }
    figures.push({ tool: call.name, ...period, data });
    return { period: periodView(period), ...data };
  }

  private async read(
    tool: string,
    { userId, itemId }: { userId: string; itemId: string },
    period: Period,
  ) {
    const of = [userId, itemId, period] as const;
    if (tool === 'unit_margin') {
      return marginView(await this.products.unitMargin(...of));
    }
    if (tool === 'ads_performance') {
      return adsView(await this.products.adsPerformance(...of));
    }
    if (tool === 'selling_prices') {
      return pricesView(await this.products.sellingPrices(...of));
    }
    return salesView(await this.products.salesAndProfit(...of));
  }
}

function periodsOf(figures: Figure[]) {
  const periods = new Map<string, Period>();
  for (const { from, to } of figures) {
    if (from && to) periods.set(`${from}${to}`, { from, to });
  }
  return [...periods.values()];
}
