# ADR-001 - Aceitar o risco do `redirect` da Shopee trocado numa URL assinada

- **Status:** Aceito (provisório, "por enquanto")
- **Data:** 2026-12-03

## Contexto

A assinatura da URL de autorização cobre `partner_id + path + timestamp`, e não o parâmetro
`redirect`. Em produção, em 2026-12-03, uma autorização real com retorno para
`http://127.0.0.1:9/callback`, endereço diferente do usado pela POC
(`http://localhost:3000/callback`), foi concluída e o `code` foi entregue nele. Não verificamos se o
painel de parceiro da Shopee permite restringir o domínio de retorno.

Com o cadastro aberto, este ataque é possível:

1. O atacante cria uma conta e gera a própria URL de conexão, com o próprio `state`.
2. Ele troca o `redirect` por um endereço dele e envia a URL a um lojista.
3. O lojista autoriza, e o `code` e o `shop_id` chegam ao atacante.
4. O atacante chama o callback com o próprio JWT e o próprio `state`, e a loja fica na conta dele.

Se a loja já estava ligada a outra conta, ela é transferida para a do atacante, porque quem prova a
autorização na Shopee leva a loja. O atacante passa a ter acesso, pelo sistema, aos dados da loja.

O `state`, o callback autenticado e a conferência do `shop_id` contra o `shop_id_list` não impedem
esse caso: para o sistema, todos os valores são válidos.

## Decisão

Aceitar o risco por enquanto e manter o cadastro aberto. Nas palavras do responsável pelo produto:
"vamos aceitar o risco por enquanto, salve em uma adr pro futuro".

Alternativas não adotadas agora:

- Restringir o domínio de retorno no painel de parceiro, caso a Shopee ofereça essa opção.
- Fechar o cadastro a uma lista de emails permitidos.
- Exigir confirmação adicional para transferir uma loja já ligada a outra conta.

## Consequências

- Um lojista que abra a URL de um atacante e autorize entrega a loja a ele, sem alerta do sistema.
- A garantia "uma loja só é ligada à conta que iniciou a conexão" vale apenas quando o `redirect`
  não foi alterado.
- Revisar esta decisão antes de abrir o sistema a lojistas de terceiros, ou antes disso se o painel
  de parceiro permitir restringir o domínio.
