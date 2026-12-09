import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

export interface GeminiRequest {
  store: boolean;
  model: string;
  system_instruction: string;
  tools: { name: string }[];
  input: {
    type: string;
    content?: { text: string }[];
    result?: { text: string }[];
  }[];
}

export type ToolResult = Record<string, unknown>;

type Answer = { status: number; body: object };

export const callTool = (name: string, args: object = {}): Answer => ({
  status: 200,
  body: {
    status: 'requires_action',
    steps: [
      { type: 'thought', signature: 'abc' },
      { type: 'function_call', id: `call-${name}`, name, arguments: args },
    ],
  },
});

export const callTools = (...calls: [string, object?][]): Answer => ({
  status: 200,
  body: {
    status: 'requires_action',
    steps: [
      { type: 'thought', signature: 'abc' },
      ...calls.map(([name, args = {}]) => ({
        type: 'function_call',
        id: `call-${name}`,
        name,
        arguments: args,
      })),
    ],
  },
});

export const say = (text: string): Answer => ({
  status: 200,
  body: {
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
  },
});

export class FakeGemini {
  requests: GeminiRequest[] = [];
  raw: string[] = [];
  answers: Answer[] = [];
  private spy?: jest.SpyInstance;

  start() {
    const real = global.fetch;
    this.spy = jest.spyOn(global, 'fetch').mockImplementation((url, init) => {
      const target = url instanceof Request ? url.url : url.toString();
      if (!target.startsWith('https://generativelanguage.googleapis.com')) {
        return real(url, init);
      }
      this.raw.push(init!.body as string);
      this.requests.push(JSON.parse(init!.body as string) as GeminiRequest);
      const next = this.answers.shift() ?? { status: 500, body: {} };
      return Promise.resolve(
        new Response(JSON.stringify(next.body), { status: next.status }),
      );
    });
  }

  reset(...answers: Answer[]) {
    this.requests = [];
    this.raw = [];
    this.answers = answers;
  }

  stop() {
    this.spy?.mockRestore();
  }

  results(index = this.requests.length - 1): ToolResult[] {
    return this.requests[index].input
      .filter((step) => step.type === 'function_result')
      .map((step) => JSON.parse(step.result![0].text) as ToolResult);
  }
}

export const ask = (
  app: INestApplication<Server>,
  bearer: string,
  body: object,
  itemId = '100',
) =>
  request(app.getHttpServer())
    .post(`/insights/products/${itemId}/questions`)
    .set('Authorization', bearer)
    .send(body);

export const askAny = (
  app: INestApplication<Server>,
  bearer: string,
  body: object,
) =>
  request(app.getHttpServer())
    .post('/insights/questions')
    .set('Authorization', bearer)
    .send(body);
