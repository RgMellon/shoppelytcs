import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import { GeminiChatModel } from './gemini.chat-model';

const REQUEST = {
  instructions: 'i',
  tools: [],
  turns: [{ type: 'user' as const, text: 'oi' }],
};
const model = (key = 'k', timeout?: number) =>
  new GeminiChatModel(
    () => key,
    () => undefined,
    timeout,
  );
const answers = (status: number, body: object) =>
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('GeminiChatModel', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not call without a key', async () => {
    const spy = jest.spyOn(global, 'fetch');

    await expect(model('').reply(REQUEST)).rejects.toThrow(
      ModelNotConfiguredError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('sends the key in a header and never asks Google to store', async () => {
    const spy = answers(200, {
      status: 'completed',
      steps: [{ type: 'model_output', content: [{ text: 'olá' }] }],
    });

    await expect(model().reply(REQUEST)).resolves.toMatchObject({
      text: 'olá',
    });

    const [url, init] = spy.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
    );
    expect(init!.headers).toMatchObject({ 'x-goog-api-key': 'k' });
    expect(JSON.parse(init!.body as string)).toMatchObject({
      model: 'gemini-3.8-flash',
      store: false,
    });
  });

  it.each([
    [429, { error: { message: 'quota of project x' } }],
    [402, {}],
    [200, { status: 'failed' }],
    [200, { status: 'incomplete', steps: [] }],
    [200, { status: 'completed', steps: [] }],
    [200, { status: 'requires_action', steps: [] }],
  ])('turns %i %j into a generic failure', async (status, body) => {
    answers(status, body);

    await expect(model().reply(REQUEST)).rejects.toThrow(
      'The assistant did not answer',
    );
  });

  it('gives up when the answer takes too long', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          const signal = init!.signal!;
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );

    await expect(model('k', 20).reply(REQUEST)).rejects.toThrow(
      ModelUnavailableError,
    );
  });
});
