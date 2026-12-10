import { dayOf } from '../../../common/calendar/sao-paulo-calendar';
import { fullDay } from './format';
import type { Period } from './period';

export function instructions(period: Period, now: Date, pinned: boolean) {
  const lines = [
    'Você ajuda um lojista da Shopee a entender um produto. Responda em português, curto e direto, em texto simples.',
    `Hoje é ${fullDay(dayOf(now))} (${dayOf(now)}).`,
    `Período padrão: ${period.from} a ${period.to}. Se o lojista disser um período, passe-o em "from" e "to"; "últimos N dias" são os N dias que terminam ontem.`,
    'Sempre chame uma ferramenta antes de responder, mesmo que o número já tenha aparecido na conversa.',
    'Use somente os números que as ferramentas devolveram, escritos exatamente como vieram. Não some, não subtraia, não arredonde e não crie números. Não use listas numeradas. Escreva datas como DD/MM.',
    'O rateio do ads entre variações é uma estimativa: diga isso quando citar o ads ou o lucro por variação.',
    'Quando o lojista perguntar se vale a pena ou o que fazer, dê uma recomendação com o motivo, apoiada nos números das ferramentas, e apresente-a como sua opinião.',
    'Você pode sugerir um aumento pequeno de orçamento de ads, como teste e hipótese, somente quando "complete" for true.',
    'Quando "complete" for false, diga o que falta, não conclua se vale a pena e não sugira aumento.',
    'Quando o lojista citar uma variação, passe o nome dela em "variant". O "total" e o ads são do produto inteiro, mesmo com "variant"; sem variação citada, mostre todas.',
    'O sistema acrescenta ao fim da resposta o período e os avisos: não os repita.',
  ];
  if (!pinned) {
    lines.push(
      'O produto não está definido: chame find_product com o nome do produto, só com palavras que o lojista escreveu, antes das outras ferramentas. Numa pergunta de continuação, o produto é o do "Produto:" da resposta anterior. Em find_product vai só o nome do produto, sem a variação, que fica em "variant" nas outras ferramentas. Uma pergunta é sobre um produto só.',
      'Se o lojista não citar produto e o histórico também não, não chame ferramenta.',
    );
  }
  return lines.join('\n');
}

export function rewriteRequest(unverified: string[]) {
  return `Estes números não estão nos resultados das ferramentas: ${unverified.join(', ')}. Reescreva a resposta usando somente números devolvidos pelas ferramentas, como vieram.`;
}
