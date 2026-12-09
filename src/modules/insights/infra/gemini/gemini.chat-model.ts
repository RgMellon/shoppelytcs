import { Logger } from '@nestjs/common';
import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import type {
  ChatModel,
  ModelReply,
  ToolDeclaration,
  Turn,
} from '../../domain/chat-model';

const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_MODEL = 'gemini-3.8-flash';
const TIMEOUT_MS = 30_000;

interface Step {
  type?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  content?: { type?: string; text?: string }[];
}

export class GeminiChatModel implements ChatModel {
  private readonly logger = new Logger(GeminiChatModel.name);

  constructor(
    private readonly apiKey: () => string | undefined,
    private readonly model: () => string | undefined,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  async reply(request: {
    instructions: string;
    tools: ToolDeclaration[];
    turns: Turn[];
  }): Promise<ModelReply> {
    const key = this.apiKey()?.trim();
    if (!key) throw new ModelNotConfiguredError();
    const body = await this.send(key, {
      model: this.model()?.trim() || DEFAULT_MODEL,
      store: false,
      system_instruction: request.instructions,
      tools: request.tools.map((tool) => ({ type: 'function', ...tool })),
      input: request.turns.flatMap(toSteps),
    });
    return toReply(body);
  }

  private async send(key: string, body: object) {
    try {
      const response = await fetch(URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`Gemini answered ${response.status}`);
      }
      return (await response.json()) as { status?: string; steps?: Step[] };
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : error);
      throw new ModelUnavailableError();
    }
  }
}

function toSteps(turn: Turn): unknown[] {
  if (turn.type === 'model') return turn.steps;
  if (turn.type === 'tool_result') {
    return [
      {
        type: 'function_result',
        name: turn.call.name,
        call_id: turn.call.id,
        result: [{ type: 'text', text: JSON.stringify(turn.result) }],
      },
    ];
  }
  return [
    {
      type: turn.type === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: turn.text }],
    },
  ];
}

function toReply(body: { status?: string; steps?: Step[] }): ModelReply {
  const steps = body.steps ?? [];
  if (body.status === 'requires_action') {
    const calls = steps
      .filter((step) => step.type === 'function_call')
      .map((step) => ({
        id: step.id ?? '',
        name: step.name ?? '',
        arguments: step.arguments ?? {},
      }));
    if (calls.length) return { steps, calls, text: '' };
  }
  if (body.status === 'completed') {
    const text = steps
      .filter((step) => step.type === 'model_output')
      .flatMap((step) => step.content ?? [])
      .map((part) => part.text ?? '')
      .join('')
      .trim();
    if (text) return { steps, calls: [], text };
  }
  throw new ModelUnavailableError();
}
