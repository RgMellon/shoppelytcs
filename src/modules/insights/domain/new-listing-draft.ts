import { REFERENCE } from './listing-diagnosis';
import { DEFAULT_RATIO, KEEP_PRODUCT, MAX_TITLES } from './listing-suggestions';
import { unverifiedNumbers } from './verification';

export const DRAFT_MODEL = Symbol('DRAFT_MODEL');

export const IMAGE_SLOTS = [
  'cover',
  'second',
  'third',
  'fourth',
  'fifth',
] as const;

export type ImageSlot = (typeof IMAGE_SLOTS)[number];

export interface ModelDraft {
  titles: string[];
  description: string;
  imagePrompts: string[];
}

export interface DraftModel {
  draft(request: { instructions: string; data: string }): Promise<ModelDraft>;
}

export interface DraftImagePrompt {
  slot: ImageSlot;
  prompt: string;
}

export interface ChecklistItem {
  id: 'photos' | 'video' | 'title' | 'attributes' | 'description';
  text: string;
  source: 'reference';
}

export interface NewListingDraft {
  titles: string[];
  description: string;
  keywordSource: 'model';
  imagePrompts: DraftImagePrompt[];
  checklist: ChecklistItem[];
  unverified: string[];
}

export const USE_ATTACHED_PHOTO =
  'Use a foto anexada do produto como referência da imagem.';

export const DRAFT_INSTRUCTIONS = [
  'Você ajuda um lojista da Shopee Brasil a cadastrar um produto novo. Responda em português.',
  'Use só a descrição enviada. Não crie números: todo número que você escrever tem de estar na descrição.',
  'Títulos: até 3, descrevendo o produto, com o termo de busca mais importante nos primeiros 45 caracteres. Use as palavras que compradores brasileiros mais usam para procurar esse tipo de produto. Nunca use marca de terceiros nem termos que não descrevem o produto.',
  'Descrição: escreva a descrição do anúncio, clara e honesta, só com o que a descrição enviada permite afirmar. Não prometa o que o produto não faz.',
  'Prompts de imagem: escreva 5 prompts para um gerador de imagem, na ordem: 1 capa (produto centralizado, fundo limpo, boa luz, sem texto); 2 outro ângulo ou detalhe do material e do acabamento; 3 o produto em uso, em um ambiente real; 4 o tamanho ou o que acompanha o produto, sem inventar medidas; 5 variações, cores ou combo, quando fizer sentido. Não peça para mudar o produto.',
  'Responda só com JSON, sem texto fora dele: {"titles": string[], "description": string, "imagePrompts": string[]}.',
].join('\n');

const UNIT =
  /(\d+(?:[.,]\d+)?)\s*(kg|mg|ml|mah|gb|tb|cm|mm|litros?|watts?|polegadas?|pol|g|l|m|w|v)(?![a-zà-ú])/giu;
const UNIT_ALIASES: Record<string, string> = {
  litro: 'l',
  litros: 'l',
  watt: 'w',
  watts: 'w',
  polegada: 'pol',
  polegadas: 'pol',
};

function measures(text: string) {
  return [...text.matchAll(UNIT)].map(([written, value, unit]) => {
    const name = unit.toLowerCase();
    return {
      written: written.trim(),
      key: `${Number(value.replace(',', '.'))}${UNIT_ALIASES[name] ?? name}`,
    };
  });
}

function unknownMeasures(text: string, description: string) {
  const known = new Set(measures(description).map(({ key }) => key));
  return measures(text)
    .filter(({ key }) => !known.has(key))
    .map(({ written }) => written);
}

export function draftData(description: string) {
  return { description };
}

export function checklist(
  reference: Record<keyof typeof REFERENCE, number> = REFERENCE,
): ChecklistItem[] {
  const items: Omit<ChecklistItem, 'source'>[] = [
    {
      id: 'photos',
      text: `Use pelo menos ${reference.minPhotos} fotos, com a capa limpa e o produto em destaque.`,
    },
    {
      id: 'video',
      text: `Publique ${reference.minVideos} vídeo mostrando o produto.`,
    },
    {
      id: 'title',
      text: `Coloque o termo de busca principal nos primeiros ${reference.titleChars} caracteres do título.`,
    },
    {
      id: 'attributes',
      text: `Preencha todos os atributos obrigatórios e pelo menos ${Math.round(reference.optionalShare * 100)}% dos opcionais.`,
    },
    {
      id: 'description',
      text: 'Escreva uma descrição clara e honesta, sem prometer o que o produto não faz.',
    },
  ];
  return items.map((item) => ({ ...item, source: 'reference' }));
}

export function newListingDraft(
  reply: ModelDraft,
  description: string,
): NewListingDraft {
  const known = [{ facts: description }];
  const written = IMAGE_SLOTS.map(
    (_, index) => reply.imagePrompts[index]?.trim() ?? '',
  );
  const text = reply.description.trim();
  const flagged = unverifiedNumbers(text, known, []);
  const extra = unknownMeasures(text, description).filter(
    (measure) => !flagged.some((number) => measure.startsWith(number)),
  );
  return {
    titles: reply.titles
      .map((title) => title.trim())
      .filter(
        (title) =>
          title &&
          !unverifiedNumbers(title, known, []).length &&
          !unknownMeasures(title, description).length,
      )
      .slice(0, MAX_TITLES),
    description: text,
    keywordSource: 'model',
    imagePrompts: written.every(Boolean)
      ? IMAGE_SLOTS.map((slot, index) => ({
          slot,
          prompt: [
            written[index],
            `Proporção ${DEFAULT_RATIO}.`,
            USE_ATTACHED_PHOTO,
            KEEP_PRODUCT,
          ].join(' '),
        }))
      : [],
    checklist: checklist(),
    unverified: [...new Set([...flagged, ...extra])],
  };
}
