import { keywordMatches, type Listing } from './listing-diagnosis';
import { unverifiedNumbers } from './verification';

export const SUGGESTION_MODEL = Symbol('SUGGESTION_MODEL');

export const MAX_TITLES = 3;
export const IMAGE_PROMPTS = 4;
const MAX_KEYWORDS = 20;
export const DEFAULT_RATIO = '1:1';

export interface ModelSuggestions {
  titles: string[];
  description: string;
  photoCritique: string;
  imagePrompts: string[];
}

export interface SuggestionModel {
  suggest(request: {
    instructions: string;
    data: string;
    imageUrls: string[];
  }): Promise<ModelSuggestions>;
}

export type PhotoKind = 'cover' | 'existing' | 'new';

export interface ImagePrompt {
  photo: PhotoKind;
  imageUrl: string | null;
  prompt: string;
}

export interface ListingSuggestions {
  titles: string[];
  description: string;
  photoCritique: string;
  imagePrompts: ImagePrompt[];
  unverified: string[];
}

export const KEEP_PRODUCT =
  'Mantenha o produto idêntico ao da foto: mesma forma, cor, tamanho e quantidade, sem acrescentar itens que não acompanham o produto. Não coloque texto, selo, logo nem marca d’água na imagem.';

const ON_LISTING = '(?:duplic|dupliq|recri|reanunci|relanc|relanç)\\w*';
const FORBIDDEN = [
  /\brepubli(c|q)\w*/i,
  new RegExp(
    `\\b${ON_LISTING}[^.!?\\n]*\\ban[úu]ncio|\\ban[úu]ncio[^.!?\\n]*\\b${ON_LISTING}`,
    'i',
  ),
  /\b(apag|exclu|delet)\w*\s+(o|os|esse|este|seu|seus)?\s*an[úu]ncios?\b/i,
  /\b(novo|outro) an[úu]ncio|\ban[úu]ncio (novo|separado)/i,
];
const SENTENCE = /[^.!?\n]+[.!?]*/g;

export const SUGGESTION_INSTRUCTIONS = [
  'Você ajuda um lojista da Shopee Brasil a melhorar um anúncio. Responda em português.',
  'Use só os dados enviados e as fotos do anúncio. Não crie números: todo número que você escrever tem de estar nos dados.',
  'Títulos: até 3, descrevendo o produto, com o termo de busca mais importante nos primeiros 45 caracteres. Use só as palavras-chave da lista "keywords", que são as sugeridas pela Shopee para este anúncio. Nunca use marca de terceiros nem termos que não descrevem o produto. "missingKeywords" são as palavras-chave de alto volume que o diagnóstico apontou como ausentes do título atual: coloque a de maior volume que descreva o produto em pelo menos um título, sem repetir palavras.',
  'Descrição: reescreva a descrição do anúncio, clara e honesta, usando os atributos e o que as avaliações elogiam ou criticam.',
  'Crítica das fotos: diga o que melhorar em cada foto (fundo, luz, enquadramento, produto em uso, detalhes). Trate isso como boa prática, não como regra da Shopee.',
  'Prompts de imagem: escreva 4 prompts para um gerador de imagem, um para cada item de "imagePlan", na ordem, dizendo o que mudar a partir da sua crítica. Não peça para mudar o produto.',
  'Nunca recomende duplicar, republicar, apagar e recriar o anúncio nem criar outro anúncio.',
  'Responda só com JSON, sem texto fora dele: {"titles": string[], "description": string, "photoCritique": string, "imagePrompts": string[]}.',
].join('\n');

export function suggestionData(listing: Listing) {
  const names = new Map(
    (listing.categoryAttributes ?? []).map(({ id, name }) => [id, name]),
  );
  return {
    title: listing.name,
    description: listing.description,
    attributes: listing.attributes.map(({ id, values }) => ({
      name: names.get(id) ?? null,
      values,
    })),
    keywords: [...(listing.keywords ?? [])]
      .sort((a, b) => b.searchVolume - a.searchVolume)
      .slice(0, MAX_KEYWORDS)
      .map(({ keyword, searchVolume }) => ({ keyword, searchVolume })),
    missingKeywords: keywordMatches(listing.name, listing.keywords ?? [])
      .filter(({ inTitle }) => !inTitle)
      .map(({ keyword }) => keyword),
    reviews: (listing.reviews ?? []).map(({ rating, text, date }) => ({
      rating,
      text,
      date,
    })),
    imageRatio: listing.imageRatio,
    imagePlan: photoPlan(listing.images).map(({ photo }) =>
      photo === 'cover'
        ? 'capa (foto 1)'
        : photo === 'existing'
          ? 'refazer uma foto existente do anúncio'
          : 'foto nova a partir da capa',
    ),
  };
}

export function suggestions(
  reply: ModelSuggestions,
  sent: ReturnType<typeof suggestionData>,
  listing: Pick<Listing, 'images' | 'imageRatio'>,
): ListingSuggestions {
  const known = [
    {
      facts: JSON.stringify({
        title: sent.title,
        description: sent.description,
        attributes: sent.attributes,
        keywords: sent.keywords,
        reviews: sent.reviews.map(({ rating, text }) => ({ rating, text })),
      }),
    },
  ];
  const description = withoutForbidden(reply.description);
  const photoCritique = withoutForbidden(reply.photoCritique);
  const ratio = `Proporção ${listing.imageRatio ?? DEFAULT_RATIO}.`;
  return {
    titles: reply.titles
      .map((title) => title.trim())
      .filter(
        (title) =>
          title &&
          !isForbidden(title) &&
          !unverifiedNumbers(title, known, []).length,
      )
      .slice(0, MAX_TITLES),
    description,
    photoCritique,
    imagePrompts: photoPlan(listing.images).map((plan, index) => ({
      ...plan,
      prompt: [
        withoutForbidden(reply.imagePrompts[index] ?? ''),
        ratio,
        KEEP_PRODUCT,
      ]
        .filter(Boolean)
        .join(' '),
    })),
    unverified: [
      ...new Set(
        unverifiedNumbers(`${description}\n${photoCritique}`, known, []),
      ),
    ],
  };
}

export function photoPlan(images: string[]): Omit<ImagePrompt, 'prompt'>[] {
  const cover = images[0] ?? null;
  return Array.from({ length: IMAGE_PROMPTS }, (_, index) => {
    if (index === 0) return { photo: 'cover', imageUrl: cover };
    return images[index]
      ? { photo: 'existing', imageUrl: images[index] }
      : { photo: 'new', imageUrl: cover };
  });
}

export function withoutForbidden(text: string) {
  return text
    .replace(SENTENCE, (sentence) => (isForbidden(sentence) ? '' : sentence))
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function isForbidden(text: string) {
  return FORBIDDEN.some((pattern) => pattern.test(text));
}
