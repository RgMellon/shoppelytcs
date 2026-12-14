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
import {
  DEFAULT_MODEL,
  type Interaction,
  outputText,
  sendInteraction,
} from './gemini.interactions';

const TIMEOUT_MS = 30_000;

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
    const body = await sendInteraction(
      key,
      {
        model: this.model()?.trim() || DEFAULT_MODEL,
        store: false,
        system_instruction: request.instructions,
        tools: request.tools.map((tool) => ({ type: 'function', ...tool })),
        input: request.turns.flatMap(toSteps),
      },
      this.timeoutMs,
      this.logger,
    );
    return toReply(body);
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

function toReply(body: Interaction): ModelReply {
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
    const text = outputText(steps);
    if (text) return { steps, calls: [], text };
  }
  throw new ModelUnavailableError();
}
