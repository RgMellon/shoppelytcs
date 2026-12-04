# Domínio: Auth

## Contexto
O sistema precisa de autenticação própria (login/senha) combinada com o OAuth da Shopee.
O usuário faz login no sistema e conecta sua loja Shopee para que os dados possam ser buscados.

---

## História 1 — Cadastro e login do usuário

**Como** usuário do sistema
**Quero** criar minha conta e fazer login
**Para** acessar o sistema com segurança

### Critérios de aceite
- Consigo criar conta com email e senha
- Senha é armazenada com hash (bcrypt)
- Consigo fazer login e receber um JWT
- JWT expira em 24h
- Não consigo acessar nenhuma rota sem estar autenticado

### Tasks
- [ ] Criar módulo `AuthModule` no Nest
- [ ] Criar entidade `User` com TypeORM
- [ ] Criar migration `create_users_table`
- [ ] Implementar `POST /auth/register` — valida email único, salva com bcrypt
- [ ] Implementar `POST /auth/login` — valida credenciais, retorna JWT
- [ ] Implementar `JwtStrategy` com Passport
- [ ] Criar guard `JwtAuthGuard` para proteger rotas
- [ ] Criar `POST /auth/logout` (invalida token no cliente)
- [ ] Testes unitários: register, login, token inválido

---

## História 2 — Conexão com a Shopee via OAuth

**Como** usuário autenticado
**Quero** conectar minha loja Shopee ao sistema
**Para** que o sistema possa buscar meus dados automaticamente

### Critérios de aceite
- Consigo iniciar o fluxo OAuth clicando em "Conectar Shopee"
- Após autorizar na Shopee, sou redirecionado de volta ao sistema
- Meu `access_token`, `refresh_token` e `shop_id` ficam salvos no banco
- Consigo ver se minha loja está conectada ou não
- Não consigo usar funcionalidades de sync sem a loja conectada

### Tasks
- [ ] Criar entidade `ShopeeCredential` com TypeORM
- [ ] Criar migration `create_shopee_credentials_table`
- [ ] Implementar `GET /auth/shopee` — gera URL de autorização com assinatura HMAC-SHA256
- [ ] Implementar `GET /auth/shopee/callback` — recebe `code` + `shop_id`, troca por tokens, salva no banco
- [ ] Implementar `ShopeeCredentialService` — salva, busca e atualiza credenciais por usuário
- [ ] Implementar `GET /auth/shopee/status` — retorna se loja está conectada e quando expira
- [ ] Criar `ShopeeAuthGuard` — verifica se usuário tem credencial válida antes de sync
- [ ] Testes unitários: geração de URL, callback com code válido, callback sem code

---

## História 3 — Refresh automático do token Shopee

**Como** sistema
**Quero** renovar o token da Shopee automaticamente antes de expirar
**Para** que as sincronizações nunca falhem por token expirado

### Critérios de aceite
- Token é renovado automaticamente quando falta menos de 30 minutos para expirar
- Se o refresh falhar, o usuário é notificado que precisa reconectar
- O novo `access_token` e `refresh_token` são salvos no banco
- Consigo renovar manualmente via endpoint

### Tasks
- [ ] Implementar `ShopeeTokenRefreshService` — lógica de refresh com a API Shopee
- [ ] Criar interceptor HTTP que detecta erro de token expirado e faz refresh automático
- [ ] Implementar `POST /auth/shopee/refresh` — refresh manual
- [ ] Atualizar `expires_at` no banco após cada refresh
- [ ] Testes unitários: refresh bem-sucedido, refresh com token inválido

---

## Tabelas deste domínio
- `users`
- `shopee_credentials`

> Detalhes das colunas em `00-database.md`
