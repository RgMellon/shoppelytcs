import { dayOf } from '../../../../common/calendar/sao-paulo-calendar';
import {
  InvalidQuestionPeriodError,
  ModelUnavailableError,
  UnverifiedAnswerError,
} from '../../../../common/errors/insights.errors';
import type { ChatModel, ToolCall, Turn } from '../../domain/chat-model';
import { footer } from '../../domain/footer';
import { instructions, rewriteRequest } from '../../domain/instructions';
import {
  daysOf,
  defaultPeriod,
  type Period,
  periodOf,
} from '../../domain/period';
import type { ProductFiguresReader } from '../../domain/product-figures';
import {
  adsView,
  marginView,
  periodView,
  pricesView,
  salesView,
  TOOLS,
} from '../../domain/tools';
import { unverifiedNumbers } from '../../domain/verification';

const MAX_MODEL_CALLS = 5;

export interface Question {
  question: string;
  history?: { question: string; answer: string }[];
  from?: string;
  to?: string;
}

export interface Figure {
  tool: string;
  from: string | null;
  to: string | null;
  data: { complete: boolean; missing: string[] };
}

interface Scope {
  userId: string;
  itemId: string;
  fallback: Period;
  now: Date;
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
    const scope = { userId, itemId, fallback, now };
    const figures: Figure[] = [];
    const results: object[] = [];
    const turns: Turn[] = [
      ...(input.history ?? []).flatMap((past): Turn[] => [
        { type: 'user', text: past.question },
        { type: 'answer', text: past.answer },
      ]),
      { type: 'user', text: input.question },
    ];
    let rewritten = false;

    for (let call = 0; call < MAX_MODEL_CALLS; call++) {
      const reply = await this.model.reply({
        instructions: instructions(fallback, now),
        tools: TOOLS,
        turns,
      });
      turns.push({ type: 'model', steps: reply.steps });
      if (reply.calls.length) {
        for (const toolCall of reply.calls) {
          const result = await this.run(scope, toolCall, figures);
          if (!('error' in result)) results.push(result);
          turns.push({ type: 'tool_result', call: toolCall, result });
        }
        continue;
      }
      if (!figures.length) throw new UnverifiedAnswerError();
      const unverified = unverifiedNumbers(
        reply.text,
        results,
        knownDays(figures, scope, catalogSyncedAt),
      );
      if (!unverified.length) {
        return answerOf(reply.text, figures, catalogSyncedAt);
      }
      if (rewritten) throw new UnverifiedAnswerError();
      rewritten = true;
      turns.push({ type: 'user', text: rewriteRequest(unverified) });
    }
    if (rewritten) throw new UnverifiedAnswerError();
    throw new ModelUnavailableError();
  }

  private requestedPeriod({ from, to }: Question, now: Date) {
    if (from === undefined && to === undefined) return defaultPeriod(now);
    const period = periodOf(from, to, now);
    if (!period) throw new InvalidQuestionPeriodError();
    return period;
  }

  private async run(
    scope: Scope,
    call: ToolCall,
    figures: Figure[],
  ): Promise<object> {
    if (!TOOLS.some((tool) => tool.name === call.name)) {
      return { error: 'ferramenta desconhecida' };
    }
    const dated = call.name !== 'unit_margin';
    const { from, to } = call.arguments;
    const period =
      !dated || (from === undefined && to === undefined)
        ? scope.fallback
        : periodOf(from, to, scope.now);
    if (!period) {
      return {
        error:
          'período inválido: envie from e to em AAAA-MM-DD, até ontem, com no máximo 90 dias',
      };
    }
    const data = await this.read(call.name, scope, period);
    figures.push({
      tool: call.name,
      from: dated ? period.from : null,
      to: dated ? period.to : null,
      data,
    });
    return dated ? { period: periodView(period), ...data } : data;
  }

  private async read(tool: string, scope: Scope, period: Period) {
    const of = [scope.userId, scope.itemId, period] as const;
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

function answerOf(
  text: string,
  figures: Figure[],
  catalogSyncedAt: Date | null,
) {
  const periods = periodsOf(figures);
  const complete = figures.every((figure) => figure.data.complete);
  const used = new Set(figures.map((figure) => figure.tool));
  const notes = footer({
    periods,
    complete,
    missing: [...new Set(figures.flatMap((figure) => figure.data.missing))],
    usedAds: used.has('ads_performance'),
    usedMargin: used.has('unit_margin'),
    catalogSyncedAt,
  });
  return {
    answer: notes ? `${text}\n\n${notes}` : text,
    periods,
    complete,
    catalogSyncedAt,
    figures,
  };
}

function periodsOf(figures: Figure[]) {
  const periods = new Map<string, Period>();
  for (const { from, to } of figures) {
    if (from && to) periods.set(`${from}${to}`, { from, to });
  }
  return [...periods.values()];
}

function knownDays(
  figures: Figure[],
  { fallback, now }: Scope,
  catalogSyncedAt: Date | null,
) {
  const days = [fallback, ...periodsOf(figures)].flatMap(daysOf);
  if (catalogSyncedAt) days.push(dayOf(catalogSyncedAt));
  return [...new Set([...days, dayOf(now)])];
}
