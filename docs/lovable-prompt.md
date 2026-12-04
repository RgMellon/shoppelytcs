# Prompt — Lovable (Geração de Mockup UI)

---

Crie o mockup completo de um sistema web de gestão de performance para lojistas da Shopee. O sistema se chama **Shopee Insights**. Design moderno, clean, dark mode, inspirado em ferramentas como Linear e Vercel. Use a cor laranja da Shopee (#EE4D2D) como cor de destaque.

O sistema tem 5 módulos principais. Crie todas as telas descritas abaixo.

---

## Autenticação

### Tela: Login
- Logo do sistema centralizado
- Campo email e senha
- Botão "Entrar"
- Link "Criar conta"

### Tela: Cadastro
- Campos: nome, email, senha, confirmar senha
- Botão "Criar conta"
- Link "Já tenho conta"

### Tela: Conectar Shopee
- Exibida após o primeiro login, antes de qualquer outra tela
- Ícone da Shopee centralizado
- Texto: "Conecte sua loja Shopee para começar"
- Botão laranja "Conectar minha loja"
- Status de conexão: "Loja não conectada"

### Tela: Loja conectada
- Mesma tela acima mas com status "✅ Loja conectada"
- Nome da loja, shop_id
- Data de expiração do token
- Botão "Reconectar" (secundário)

---

## Dashboard (tela inicial após login)

### Tela: Dashboard
- Header com logo, nome do usuário, botão "Sincronizar tudo"
- 4 cards de resumo no topo:
  - Receita bruta (30d) com variação vs período anterior
  - Lucro real (30d) com variação
  - Gasto em Ads (30d) com variação
  - Saldo de créditos Ads (valor atual + alerta se crítico)
- Seção "Alertas urgentes" — lista de até 5 itens com ícone ⚠️ ou ❌, nome do produto e motivo resumido
- Seção "Distribuição de saúde dos produtos" — gráfico de rosca com 4 fatias: Saudável (verde), Atenção (amarelo), Prejuízo (vermelho), Sem dados (cinza) + legenda com contagem
- Seção "Top 5 produtos por lucro real (30d)" — tabela simples com nome, receita, lucro, margem %
- Seletor de período no canto superior direito: 7d / 30d / 90d

---

## Módulo: Catálogo

### Tela: Lista de produtos
- Barra de busca por nome
- Filtro por status: Todos / Ativo / Inativo
- Filtro por custo: Todos / Com custo / Sem custo
- Tabela com colunas: Nome do produto, Variações, Preço mínimo, Estoque total, Status, Custo cadastrado (✅ / ⚠️ parcial / ❌ ausente), Ações
- Botão "Sincronizar produtos" no topo direito
- Badge "Última sync: há 2 horas"
- Paginação no rodapé

### Tela: Detalhe do produto
- Nome do produto no topo, status badge
- Tabs: "Variações e Estoque" | "Custos de Produção"

**Tab Variações e Estoque:**
- Tabela com colunas: Variação, Preço atual, Preço original, Estoque disponível, Estoque reservado

**Tab Custos de Produção:**
- Para cada variação: formulário inline com campos:
  - Custo do filamento (R$)
  - Custo de energia (R$)
  - Custo de embalagem (R$)
  - Reserva para falhas (R$)
  - Taxa Shopee (%)
  - Observações (texto livre)
- Indicador de custo total calculado automaticamente
- Botão "Salvar" por variação
- Badge "Completo" ou "Incompleto" por variação

---

## Módulo: Pedidos

### Tela: Lista de pedidos
- Filtro por status: Todos / Concluídos / Enviados / Em processamento / Cancelados
- Filtro por período: 7d / 30d / 90d / Personalizado
- Cards de resumo no topo: Total de pedidos, Unidades vendidas, Receita bruta
- Tabela com colunas: Nº do pedido, Data, Status (badge colorido), Itens, Valor total
- Botão "Sincronizar pedidos" com seletor de período (30d / 60d / 90d)

### Tela: Detalhe do pedido
- Nº do pedido, status, data de criação, data de pagamento
- Tabela de itens: Nome do produto, Variação, Quantidade, Preço unitário, Subtotal
- Total do pedido

---

## Módulo: Ads

### Tela: Painel de Ads
- Cards de resumo no topo:
  - Saldo de créditos (com barra de progresso indicando runway em dias)
  - Gasto total no período
  - GMV direto total
  - ROAS médio
- Seção "Alertas de Ads":
  - Lista de campanhas com problemas: ícone, nome da campanha, motivo (ex: "Gastando sem converter", "ROAS abaixo do equilíbrio", "Saldo crítico")
- Tabela de campanhas com colunas:
  - Nome da campanha
  - Status (badge: ativo / pausado / encerrado)
  - Gasto (período)
  - Impressões
  - Cliques
  - CTR
  - Pedidos diretos
  - GMV direto
  - ROAS direto
  - ACOS direto
- Seletor de período: Hoje / 7d / 30d / 90d
- Botão "Sincronizar Ads"

### Tela: Detalhe da campanha
- Nome da campanha, status, tipo
- Cards: Gasto total, GMV direto, ROAS, Pedidos diretos
- Gráfico de linha com evolução diária de: Gasto, GMV direto, ROAS (eixos separados)
- Tabela de performance diária: Data, Impressões, Cliques, CTR, Gasto, Pedidos, GMV, ROAS

---

## Módulo: Rentabilidade

### Tela: Painel de Rentabilidade
- Seletor de período: 7d / 30d / 90d
- Cards de resumo:
  - Receita bruta total
  - Custo de produção total
  - Taxa Shopee total
  - Gasto em Ads total
  - Lucro real total (destaque maior, verde se positivo, vermelho se negativo)
  - Margem % média
- Gráfico de barras empilhadas: por produto, mostrando receita vs custos vs lucro
- Tabela de produtos com colunas:
  - Nome do produto
  - Status de saúde (badge colorido: ✅ Saudável / ⚠️ Atenção / ❌ Prejuízo / 🔍 Sem dados)
  - Unidades vendidas
  - Receita bruta
  - Custo produção
  - Taxa Shopee
  - Gasto Ads
  - Lucro real
  - Margem %
- Filtro por status de saúde
- Clique na linha abre o detalhe do produto

### Tela: Detalhe de rentabilidade do produto
- Nome do produto no topo + badge de status de saúde
- Cards: Receita bruta, Lucro real, Margem %, ROAS atual, ROAS de equilíbrio
- Seção "Diagnóstico" — lista de cards com:
  - Ícone (⚠️ ou ❌ ou ✅)
  - Título do diagnóstico (ex: "Campanha gastando sem converter")
  - Descrição do motivo
  - Recomendação em destaque (ex: "Pause o anúncio deste produto")
- Tabs: "Por variação" | "Evolução temporal"

**Tab Por variação:**
- Tabela: Variação, Preço, Custo unitário, Margem unitária, Unidades vendidas, Lucro total

**Tab Evolução temporal:**
- Gráfico de linha: Receita vs Lucro real ao longo do período

### Tela: Alertas
- Lista completa de produtos que precisam de ação
- Ordenados por impacto (maior prejuízo primeiro)
- Cada item: nome do produto, status badge, diagnóstico principal, valor do impacto (ex: "-R$ 45,00")
- Botão "Ver detalhe" em cada item

---

## Navegação

Sidebar fixa à esquerda com:
- Logo no topo
- Links: Dashboard, Catálogo, Pedidos, Ads, Rentabilidade
- Ícone de status da conexão Shopee no rodapé da sidebar (verde = conectado, vermelho = desconectado)
- Nome do usuário + botão de logout

---

## Dados mockados para usar nas telas

Use estes dados fictícios para popular as telas:

**Produtos:**
- Saboneteira Folha Costela de Adão — ✅ Saudável — margem 53% — lucro R$ 160,97
- Kit Decoração Natal Papai Noel — ✅ Saudável — margem 38% — lucro R$ 76,90
- Porta Escova Dente Preto 4 Divisões — ⚠️ Atenção — margem 12% — lucro R$ 18,40
- Chaveiro Porta Whey Protein — ❌ Prejuízo — margem -8% — prejuízo R$ 3,20
- Luminária Charmander Pokemon — 🔍 Sem dados — custo não cadastrado
- Suporte Porta Foto Polaroid Coração — ✅ Saudável — margem 44% — lucro R$ 92,10

**Ads:**
- Saldo de créditos: R$ 75,50 (1.6 dias de runway — crítico)
- Gasto 30d: R$ 312,40
- GMV direto 30d: R$ 1.847,20
- ROAS médio: 5.91

**Resumo geral (30d):**
- Receita bruta: R$ 3.240,00
- Custo produção: R$ 980,00
- Taxa Shopee: R$ 453,60
- Gasto Ads: R$ 312,40
- Lucro real: R$ 1.494,00
- Margem média: 46,1%
