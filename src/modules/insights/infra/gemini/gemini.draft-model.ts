import { Logger } from '@nestjs/common';
import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import type { DraftModel, ModelDraft } from '../../domain/new-listing-draft';
import {
  DEFAULT_MODEL,
  outputText,
  sendInteraction,
} from './gemini.interactions';

const TIMEOUT_MS = 60_000;

export class GeminiDraftModel implements DraftModel {
  private readonly logger = new Logger(GeminiDraftModel.name);

  constructor(
    private readonly apiKey: () => string | undefined,
    private readonly model: () => string | undefined,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  async draft(request: {
    instructions: string;
    data: string;
  }): Promise<ModelDraft> {
    const key = this.apiKey()?.trim();
    if (!key) throw new ModelNotConfiguredError();
    const body = await sendInteraction(
      key,
      {
        model: this.model()?.trim() || DEFAULT_MODEL,
        store: false,
        system_instruction: request.instructions,
        input: [
          {
            type: 'user_input',
            content: [{ type: 'text', text: request.data }],
          },
        ],
      },
      this.timeoutMs,
      this.logger,
    );
    const reply =
      body.status === 'completed' ? parse(outputText(body.steps ?? [])) : null;
    if (!reply) {
      this.logger.warn(`Gemini draft unreadable: ${body.status}`);
      throw new ModelUnavailableError();
    }
    return reply;
  }
}

function parse(text: string): ModelDraft | null {
  try {
    const value = JSON.parse(
      text.replace(/^```(?:json)?\s*|\s*```$/g, ''),
    ) as Record<string, unknown>;
    const strings = (list: unknown) =>
      Array.isArray(list) && list.every((item) => typeof item === 'string');
    if (
      !strings(value.titles) ||
      !strings(value.imagePrompts) ||
      typeof value.description !== 'string'
    ) {
      return null;
    }
    return value as unknown as ModelDraft;
  } catch {
    return null;
  }
}
