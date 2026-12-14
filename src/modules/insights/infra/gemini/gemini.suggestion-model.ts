import { Logger } from '@nestjs/common';
import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import type {
  ModelSuggestions,
  SuggestionModel,
} from '../../domain/listing-suggestions';
import {
  DEFAULT_MODEL,
  outputText,
  sendInteraction,
} from './gemini.interactions';

const TIMEOUT_MS = 60_000;

export class GeminiSuggestionModel implements SuggestionModel {
  private readonly logger = new Logger(GeminiSuggestionModel.name);

  constructor(
    private readonly apiKey: () => string | undefined,
    private readonly model: () => string | undefined,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {}

  async suggest(request: {
    instructions: string;
    data: string;
    imageUrls: string[];
  }): Promise<ModelSuggestions> {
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
            content: [
              { type: 'text', text: request.data },
              ...request.imageUrls.map((uri) => ({
                type: 'image',
                uri,
                mime_type: 'image/jpeg',
              })),
            ],
          },
        ],
      },
      this.timeoutMs,
      this.logger,
    );
    const reply =
      body.status === 'completed' ? parse(outputText(body.steps ?? [])) : null;
    if (!reply) {
      this.logger.warn(`Gemini suggestions unreadable: ${body.status}`);
      throw new ModelUnavailableError();
    }
    return reply;
  }
}

function parse(text: string): ModelSuggestions | null {
  try {
    const value = JSON.parse(
      text.replace(/^```(?:json)?\s*|\s*```$/g, ''),
    ) as Record<string, unknown>;
    const strings = (list: unknown) =>
      Array.isArray(list) && list.every((item) => typeof item === 'string');
    if (
      !strings(value.titles) ||
      !strings(value.imagePrompts) ||
      typeof value.description !== 'string' ||
      typeof value.photoCritique !== 'string'
    ) {
      return null;
    }
    return value as unknown as ModelSuggestions;
  } catch {
    return null;
  }
}
