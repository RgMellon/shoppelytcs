import { dayOf } from '../../../../common/calendar/sao-paulo-calendar';
import { wordsOf } from '../../../../common/text';
import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import {
  InvalidQuestionPeriodError,
  ModelUnavailableError,
  UnverifiedAnswerError,
} from '../../../../common/errors/insights.errors';
import type {
  ChatModel,
  ToolCall,
  ToolDeclaration,
  Turn,
} from '../../domain/chat-model';
import { footer } from '../../domain/footer';
import { instructions, rewriteRequest } from '../../domain/instructions';
import {
  daysOf,
  defaultPeriod,
  type Period,
  periodOf,
} from '../../domain/period';
import type { ProductCatalog } from '../../domain/product-catalog';
import type { ProductFiguresReader } from '../../domain/product-figures';
import {
  findByName,
  suggestByWord,
  unwrittenWords,
} from '../../domain/product-match';
import {
  adsView,
  FIND_PRODUCT,
  marginView,
  periodView,
  pricesView,
  salesView,
  TOOLS,
} from '../../domain/tools';
import { pickVariants } from '../../domain/variant-pick';
import { unverifiedNumbers } from '../../domain/verification';

const MAX_MODEL_CALLS = 5;
const MAX_MODEL_CALLS_BY_NAME = 6;
const MAX_CANDIDATES = 10;
const MAX_SUGGESTIONS = 5;

export interface Question {
  question: string;
  history?: { question: string; answer: string }[];
  from?: string;
  to?: string;
}

export interface ProductRef {
  itemId: string;
  name: string;
}

export interface ProductChoice {
  type: 'choose_product';
  reason: 'ambiguous' | 'not_found' | 'unspecified';
  answer: string;
  candidates: { itemId: string; name: string }[];
  total: number;
}

export interface Figure {
  tool: string;
  product: ProductRef;
  from: string | null;
  to: string | null;
  data: { complete: boolean; missing: string[] };
}

interface Scope {
  userId: string;
  product: ProductRef | null;
  byName: boolean;
  catalogSyncedAt: Date | null;
  fallback: Period;
  now: Date;
  tools: ToolDeclaration[];
  said: string[];
  choice: ProductChoice | null;
}

export class AskProductQuestionUseCase {
  constructor(
    private readonly model: ChatModel,
    private readonly products: ProductFiguresReader,
    private readonly catalog: ProductCatalog,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(
    userId: string,
    itemId: string | undefined,
    input: Question,
    announce = false,
  ) {
    const now = this.now();
    const fallback = this.requestedPeriod(input, now);
    const byName = itemId === undefined;
    const scope: Scope = {
      userId,
      product: null,
      byName,
      catalogSyncedAt: null,
      fallback,
      now,
      tools: byName ? [FIND_PRODUCT, ...TOOLS] : TOOLS,
      choice: null,
      said: [
        input.question,
        ...(input.history ?? []).flatMap((past) => [
          past.question,
          past.answer,
        ]),
      ],
    };
    if (itemId !== undefined) await this.fix(scope, itemId);
    const figures: Figure[] = [];
    const results: object[] = scope.product
      ? [{ product: scope.product.name }]
      : [];
    const turns: Turn[] = [
      ...(input.history ?? []).flatMap((past): Turn[] => [
        { type: 'user', text: past.question },
        { type: 'answer', text: past.answer },
      ]),
      { type: 'user', text: input.question },
    ];
    const maxCalls = byName ? MAX_MODEL_CALLS_BY_NAME : MAX_MODEL_CALLS;
    let rewritten = false;

    for (let call = 0; call < maxCalls; call++) {
      const reply = await this.model.reply({
        instructions: instructions(fallback, now, !byName),
        tools: scope.tools,
        turns,
      });
      turns.push({ type: 'model', steps: reply.steps });
      if (reply.calls.length) {
        const done = new Map<ToolCall, object>();
        const ordered = [
          ...reply.calls.filter((toolCall) => toolCall.name === 'find_product'),
          ...reply.calls.filter((toolCall) => toolCall.name !== 'find_product'),
        ];
        for (const toolCall of ordered) {
          done.set(toolCall, await this.run(scope, toolCall, figures));
        }
        if (scope.choice) return scope.choice;
        for (const toolCall of reply.calls) {
          const result = done.get(toolCall)!;
          if (!('error' in result)) results.push(result);
          turns.push({ type: 'tool_result', call: toolCall, result });
        }
        continue;
      }
      if (!figures.length) {
        if (byName && !scope.product) return UNSPECIFIED;
        throw new UnverifiedAnswerError();
      }
      const unverified = unverifiedNumbers(
        reply.text,
        results,
        knownDays(figures, scope),
      );
      if (!unverified.length)
        return answerOf(reply.text, figures, scope, byName || announce);
      if (rewritten) throw new UnverifiedAnswerError();
      rewritten = true;
      turns.push({ type: 'user', text: rewriteRequest(unverified) });
    }
    if (rewritten) throw new UnverifiedAnswerError();
    throw new ModelUnavailableError();
  }

  private async fix(scope: Scope, itemId: string) {
    const { catalogSyncedAt } = await this.products.product(
      scope.userId,
      itemId,
      scope.fallback,
    );
    const known = (await this.catalog.products(scope.userId)).find(
      (product) => product.itemId === itemId,
    );
    if (!known) throw new ProductNotFoundError();
    scope.product = { itemId, name: known.name };
    scope.catalogSyncedAt = catalogSyncedAt;
  }

  private async find(scope: Scope, call: ToolCall): Promise<object> {
    const { name } = call.arguments;
    if (scope.product) {
      return { error: 'o produto desta pergunta já foi definido' };
    }
    if (typeof name !== 'string' || !wordsOf(name).length) {
      return { error: 'envie o nome do produto em "name"' };
    }
    const unwritten = unwrittenWords(name, scope.said);
    if (unwritten.length) {
      return {
        error: `use só palavras que o lojista escreveu; não estão no texto dele: ${unwritten.join(', ')}`,
      };
    }
    const active = (await this.catalog.products(scope.userId)).filter(
      (product) => product.isActive,
    );
    const found = findByName(active, name);
    if (found.length !== 1) {
      scope.choice = choiceOf(found, suggestByWord(active, name));
      return { error: 'o lojista precisa escolher o produto' };
    }
    await this.fix(scope, found[0].itemId);
    return { product: found[0].name };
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
    if (!scope.tools.some((tool) => tool.name === call.name)) {
      return { error: 'ferramenta desconhecida' };
    }
    if (call.name === 'find_product') return this.find(scope, call);
    if (!scope.product) {
      return { error: 'defina o produto antes, com find_product' };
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
    const data = await this.read(call.name, scope, period, call.arguments);
    if ('error' in data) return data;
    figures.push({
      tool: call.name,
      product: scope.product,
      from: dated ? period.from : null,
      to: dated ? period.to : null,
      data,
    });
    return dated ? { period: periodView(period), ...data } : data;
  }

  private async read(
    tool: string,
    scope: Scope,
    period: Period,
    { variant }: Record<string, unknown>,
  ) {
    const of = [scope.userId, scope.product!.itemId, period] as const;
    if (tool === 'unit_margin') {
      const figures = await this.products.unitMargin(...of);
      const picked = pickVariants(figures.variants, variant);
      if ('error' in picked) return picked;
      return marginView({ ...figures, variants: picked.variants });
    }
    if (tool === 'ads_performance') {
      return adsView(await this.products.adsPerformance(...of));
    }
    if (tool === 'selling_prices') {
      const figures = await this.products.sellingPrices(...of);
      const picked = pickVariants(figures.variants, variant);
      if ('error' in picked) return picked;
      return pricesView({ ...figures, variants: picked.variants });
    }
    const figures = await this.products.salesAndProfit(...of);
    const picked = pickVariants(figures.variants, variant);
    if ('error' in picked) return picked;
    return salesView({ ...figures, variants: picked.variants });
  }
}

function answerOf(
  text: string,
  figures: Figure[],
  scope: Scope,
  announce: boolean,
) {
  const { catalogSyncedAt, product } = scope;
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
    product: announce ? product!.name : undefined,
  });
  return {
    type: 'answer' as const,
    answer: notes ? `${text}\n\n${notes}` : text,
    product,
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

const UNSPECIFIED: ProductChoice = {
  type: 'choose_product',
  reason: 'unspecified',
  answer: 'Sobre qual produto é a pergunta?',
  candidates: [],
  total: 0,
};

function choiceOf(
  found: { itemId: string; name: string }[],
  similar: { itemId: string; name: string }[],
): ProductChoice {
  const ambiguous = found.length > 1;
  const listed = ambiguous ? found : similar;
  const candidates = listed
    .slice(0, ambiguous ? MAX_CANDIDATES : MAX_SUGGESTIONS)
    .map(({ itemId, name }) => ({ itemId, name }));
  const answer = ambiguous
    ? `Encontrei ${found.length} produtos com esse nome. Qual deles?`
    : `Não encontrei um produto com esse nome.${candidates.length ? ' Algum destes?' : ''}`;
  return {
    type: 'choose_product',
    reason: ambiguous ? 'ambiguous' : 'not_found',
    answer,
    candidates,
    total: listed.length,
  };
}

function knownDays(
  figures: Figure[],
  { fallback, now, catalogSyncedAt }: Scope,
) {
  const days = [fallback, ...periodsOf(figures)].flatMap(daysOf);
  if (catalogSyncedAt) days.push(dayOf(catalogSyncedAt));
  return [...new Set([...days, dayOf(now)])];
}
