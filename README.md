# WalletCore — Core Banking & Internet Banking Full-Stack

Plataforma de **Core Banking** e **Internet Banking** construída com foco em segurança bancária, consistência transacional, processamento assíncrono orientado a eventos e trilha de auditoria completa.

## Arquitetura

```text
┌────────────────────────┐        JWT / REST        ┌─────────────────────────────────┐
│   Frontend (Next.js)   │ ───────────────────────▶ │     Backend (Java / Quarkus)    │
│  Tailwind CSS • Axios  │ ◀─────────────────────── │  RESTEasy • Panache • Bucket4j  │
└────────────────────────┘                          └──────┬──────────┬──────────┬────┘
                                                           │          │          │
                                               JPA/SQL     │   Cache  │  AMQP    │
                                                           ▼          ▼          ▼
                                                     ┌──────────┐ ┌───────┐ ┌──────────┐
                                                     │PostgreSQL│ │ Redis │ │ RabbitMQ │
                                                     │ Ledger / │ │Idemp. │ │ Worker   │
                                                     │ AuditLog │ │ Cache │ │ Async TX │
                                                     └──────────┘ └───────┘ └──────────┘
```

## Stack Tecnológica

* **Backend:** Java 21, Quarkus, Hibernate ORM with Panache, SmallRye JWT, OpenAPI/Swagger, Bucket4j, jBCrypt.
* **Dados & Mensageria:** PostgreSQL 15, Redis 7 (idempotência em milissegundos), RabbitMQ 3 (processamento assíncrono de transações).
* **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Axios, Lucide Icons.
* **Infraestrutura & Testes:** Docker Compose, JUnit 5, RestAssured.

## Recursos & Controles de Segurança

* **Autenticação & RBAC:** JWT Bearer Token com validação de titularidade por `accountId` extraído do token em todas as rotas sensíveis (`@RolesAllowed("USER")`).
* **Criptografia em Repouso (AES-256):** CPF, chaves Pix e CVV de cartões cifrados via `CryptoUtils` antes da persistência no PostgreSQL; senhas armazenadas com hash BCrypt.
* **Isolamento de Dados (OWASP API3):** Uso de DTOs específicos (`AccountMeResponse`, `CardResponseDTO`, `PixKeyResponseDTO`) evitando exposição de entidades JPA e campos sensíveis.
* **Ofuscação de Logs:** `LogObfuscationFilter` mascara automaticamente campos sensíveis (`rawPassword`, `documentCpf`) nos logs da aplicação.
* **Rate Limiting:** Filtro com Bucket4j limitando requisições por IP (HTTP `429 Too Many Requests`), com bypass para preflight CORS (`OPTIONS`).
* **Idempotência & Assincronismo:** Depósitos e lançamentos passam por deduplicação no Redis (`409 Conflict` em chaves repetidas) e são processados de forma assíncrona via RabbitMQ (`TransactionProducer` → `TransactionWorker`).
* **Módulo Pix Completo:** Cadastro e listagem de chaves (`CPF` validado no titular, `EMAIL`, `PHONE` e `RANDOM` gerado via UUID) e transferências atômicas entre contas com bloqueio de autotransferência.
* **Gestão de Cartões:** Emissão de cartões físicos e virtuais, bloqueio/desbloqueio imediato e revelação controlada de CVV (auto-ocultação em 30s no frontend).
* **Livro-Razão & Trilha de Auditoria:** Extrato completo com filtros e exportação em CSV, além de painel `/security` exibindo eventos de `AuditLog` em tempo real (`LOGIN`, `PIX_KEY_REGISTERED`, `PIX_TRANSFER_SENT`, `PIX_TRANSFER_RECEIVED`, `CARD_ISSUED`, `CARD_BLOCKED`, `CARD_UNBLOCKED`, `CARD_CVV_REVEALED`).

## Principais Endpoints

| Módulo | Método | Rota | Descrição |
| :--- | :---: | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/login` | Autenticação por CPF e senha (retorna JWT) |
| **Accounts** | `POST` | `/api/v1/accounts/register` | Abertura de conta (público) |
| **Accounts** | `GET` | `/api/v1/accounts/me` | Perfil e saldo da conta autenticada |
| **Accounts** | `GET` | `/api/v1/accounts/statement` | Extrato / Livro-Razão da conta |
| **Transactions** | `POST` | `/api/v1/transactions` | Cria depósito/lançamento assíncrono (RabbitMQ + Redis) |
| **Transactions** | `GET` | `/api/v1/transactions` | Lista transações da conta autenticada |
| **Pix** | `GET / POST` | `/api/v1/pix/keys` | Lista e registra chaves Pix (`CPF`, `EMAIL`, `PHONE`, `RANDOM`) |
| **Pix** | `POST` | `/api/v1/pix` | Transferência Pix atômica por qualquer chave cadastrada |
| **Cards** | `GET / POST` | `/api/v1/cards` | Lista e emite cartões físicos ou virtuais |
| **Cards** | `PATCH` | `/api/v1/cards/{cardId}/block` | Bloqueia cartão do titular |
| **Cards** | `PATCH` | `/api/v1/cards/{cardId}/unblock` | Desbloqueia cartão do titular |
| **Cards** | `GET` | `/api/v1/cards/{cardId}/reveal-cvv` | Descriptografa e retorna o CVV (auditado) |
| **Security** | `GET` | `/api/v1/security/audit-logs` | Trilha de auditoria paginada da conta |

## Como Executar Localmente

### 1. Subir infraestrutura (PostgreSQL, Redis e RabbitMQ)

```bash
cd backend
docker compose up -d
```

### 2. Rodar o Backend (Quarkus)

```bash
cd backend
./mvnw quarkus:dev
```

* **API:** `http://localhost:8080`
* **Swagger UI:** `http://localhost:8080/q/swagger-ui`

### 3. Rodar o Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

* **Aplicação Web:** `http://localhost:3000`

### 4. Executar Testes de Integração

Com os containers de infraestrutura ativos:

```bash
cd backend
./mvnw test
```

A suíte `WalletCoreIntegrationTest` valida de ponta a ponta: proteção JWT (`401`), registro sem vazamento de dados, depósito assíncrono via RabbitMQ, idempotência no Redis (`409`), transferência Pix entre duas contas, ciclo completo de cartões e trilha de auditoria.
