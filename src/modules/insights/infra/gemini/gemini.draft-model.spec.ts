import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import { GeminiDraftModel } from './gemini.draft-model';

const REQUEST = { instructions: 'i', data: '{"description":"garrafa"}' };
const REPLY = {
  titles: ['Garrafa Inox'],
  description: 'd',
  imagePrompts: ['1', '2', '3', '4', '5'],
};
const model = (key = 'k') =>
  new GeminiDraftModel(
    () => key,
    () => undefined,
  );
const answers = (text: string, status = 'completed') =>
  jest.spyOn(global, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify({
        status,
        steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
      }),
      { status: 200 },
    ),
  );

describe('GeminiDraftModel', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not call without a key', async () => {
    const spy = jest.spyOn(global, 'fetch');

    await expect(model('').draft(REQUEST)).rejects.toThrow(
      ModelNotConfiguredError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('sends only the text, never asks Google to store, and reads the JSON', async () => {
    const spy = answers('```json\n' + JSON.stringify(REPLY) + '\n```');

    await expect(model().draft(REQUEST)).resolves.toEqual(REPLY);

    const body = JSON.parse(spy.mock.calls[0][1]!.body as string) as {
      input: unknown;
    };
    expect(body).toMatchObject({ store: false, system_instruction: 'i' });
    expect(body.input).toEqual([
      { type: 'user_input', content: [{ type: 'text', text: REQUEST.data }] },
    ]);
  });

  it.each([
    ['not JSON', 'oi'],
    ['without prompts', JSON.stringify({ titles: [], description: 'd' })],
    ['titles that are not text', JSON.stringify({ ...REPLY, titles: [1] })],
  ])('refuses a reply %s', async (_, text) => {
    answers(text);

    await expect(model().draft(REQUEST)).rejects.toThrow(ModelUnavailableError);
  });

  it('refuses a reply that did not complete', async () => {
    answers(JSON.stringify(REPLY), 'failed');

    await expect(model().draft(REQUEST)).rejects.toThrow(ModelUnavailableError);
  });
});
