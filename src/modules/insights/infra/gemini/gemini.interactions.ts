import type { Logger } from '@nestjs/common';
import { ModelUnavailableError } from '../../../../common/errors/insights.errors';

const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const DEFAULT_MODEL = 'gemini-3.8-flash';

export interface Step {
  type?: string;
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  content?: { type?: string; text?: string }[];
}

export interface Interaction {
  status?: string;
  steps?: Step[];
}

export async function sendInteraction(
  key: string,
  body: object,
  timeoutMs: number,
  logger: Logger,
): Promise<Interaction> {
  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Gemini answered ${response.status}`);
    }
    return (await response.json()) as Interaction;
  } catch (error) {
    logger.warn(error instanceof Error ? error.message : error);
    throw new ModelUnavailableError();
  }
}

export function outputText(steps: Step[]) {
  return steps
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}
