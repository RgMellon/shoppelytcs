import {
  ModelNotConfiguredError,
  ModelUnavailableError,
} from '../../../../common/errors/insights.errors';
import { GeminiSuggestionModel } from './gemini.suggestion-model';

const REQUEST = {
  instructions: 'i',
  data: '{"title":"Saboneteira"}',
  imageUrls: [
    'https://cf.shopee.com.br/file/a',
    'https://cf.shopee.com.br/file/b',
  ],
};
const REPLY = {
  titles: ['Saboneteira Inox'],
  description: 'd',
  photoCritique: 'c',
  imagePrompts: ['1', '2', '3', '4'],
};
const model = (key = 'k') =>
  new GeminiSuggestionModel(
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

describe('GeminiSuggestionModel', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not call without a key', async () => {
    const spy = jest.spyOn(global, 'fetch');

    await expect(model('').suggest(REQUEST)).rejects.toThrow(
      ModelNotConfiguredError,
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('sends the photos by URL, without upload, and never asks Google to store', async () => {
    const spy = answers(JSON.stringify(REPLY));

    await expect(model().suggest(REQUEST)).resolves.toEqual(REPLY);

    const body = JSON.parse(spy.mock.calls[0][1]!.body as string) as {
      input: unknown;
    };
    expect(body).toMatchObject({ store: false, system_instruction: 'i' });
    expect(body.input).toEqual([
      {
        type: 'user_input',
        content: [
          { type: 'text', text: REQUEST.data },
          { type: 'image', uri: REQUEST.imageUrls[0], mime_type: 'image/jpeg' },
          { type: 'image', uri: REQUEST.imageUrls[1], mime_type: 'image/jpeg' },
        ],
      },
    ]);
  });

  it('reads JSON wrapped in a code fence', async () => {
    answers('```json\n' + JSON.stringify(REPLY) + '\n```');

    await expect(model().suggest(REQUEST)).resolves.toEqual(REPLY);
  });

  it.each([
    ['not json'],
    [JSON.stringify({ ...REPLY, titles: 'one' })],
    [JSON.stringify({ ...REPLY, description: undefined })],
  ])('answers model unavailable for an unreadable reply: %s', async (text) => {
    answers(text);

    await expect(model().suggest(REQUEST)).rejects.toThrow(
      ModelUnavailableError,
    );
  });

  it('answers model unavailable when the interaction did not complete', async () => {
    answers(JSON.stringify(REPLY), 'failed');

    await expect(model().suggest(REQUEST)).rejects.toThrow(
      ModelUnavailableError,
    );
  });
});
