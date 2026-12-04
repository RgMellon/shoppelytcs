# Convenções de código

## Interface-First com namespace (DTOs de resposta)

```typescript
export interface EventResponseDto {
  id: string;
  name: string;
  items: EventResponseDto.Item[];
}

export namespace EventResponseDto {
  export interface Item { /* ... */ }

  export function fromEntity(entity: Event): EventResponseDto { /* ... */ }
}
```

## Validação

Todo DTO de entrada usa `class-validator`:

```typescript
export class CreateEventDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  category?: string;
}
```

## Injeção de dependência

Repositórios são injetados por token, nunca pela classe concreta:

```typescript
// module
providers: [{ provide: EVENTS_REPOSITORY_TOKEN, useClass: EventsDbRepository }]

// use case
constructor(
  @Inject(EVENTS_REPOSITORY_TOKEN) private readonly repo: EventsRepository,
) {}
```

`@Inject` vem de `@nestjs/common`. Para manter o use case sem esse import, registre-o no módulo com `useFactory` + `inject: [TOKEN]`.

## ESLint

Regras desabilitadas: `@typescript-eslint/no-explicit-any` e `@typescript-eslint/no-namespace`.
