# Tratamento de erros

Use cases nunca importam nada de `@nestjs/common`. Erros são classes puras, lançadas em `application/` e mapeadas para HTTP por um exception filter.

```typescript
// src/common/errors/domain.error.ts
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

// src/common/errors/not-found.error.ts
export class ProductNotFoundException extends DomainError {}

// use case
if (!product) throw new ProductNotFoundException(`Product ${id} not found`);
```

O filter fica em `src/common/filters/domain-exception.filter.ts`, mapeia cada subclasse para um status HTTP e é registrado no `main.ts`:

```typescript
app.useGlobalFilters(new DomainExceptionFilter());
```
