# Samsung Wallet — Core Banking Educacional (`v2.0.0`)

Plataforma digital full-stack inspirada no ecossistema **Samsung Wallet / Banco Samsung Brasil S.A. (999)**, construída com **Quarkus (Java 21)** no backend, **Next.js 16 (TypeScript + Tailwind CSS v4 + Fluid Design)** no frontend e **PostgreSQL** versionado com **Flyway**.

> **Aviso de escopo:** projeto educacional e de portfólio, sem vínculos comerciais com a Samsung Electronics ou bandeira Visa. Nenhum dado pessoal ou financeiro real é utilizado.

---

## Sumário

1. [Arquitetura do Sistema](#arquitetura-do-sistema)
2. [Stack Tecnológica](#stack-tecnológica)
3. [Funcionalidades Principais](#funcionalidades-principais)
4. [Banco de Dados (PostgreSQL + Flyway)](#banco-de-dados-postgresql--flyway)
5. [Mapa de Rotas do Frontend](#mapa-de-rotas-do-frontend)
6. [Segurança e Conformidade](#segurança-e-conformidade)
7. [Observabilidade, Testes e CI/CD](#observabilidade-testes-e-cicd)
8. [Como Executar Localmente](#como-executar-localmente)
9. [Deploy em Nuvem Gratuita](#deploy-em-nuvem-gratuita)
10. [Fluxo de Branches e Release](#fluxo-de-branches-e-release)

---

## Arquitetura do Sistema

```mermaid
flowchart LR
    User([Cliente / Navegador]) -->|HTTPS + OWASP Headers| FE[Next.js 16 · App Router<br/>Fluid Design Light/Dark<br/>Vercel Hobby]
    FE -->|REST JSON + JWT Bearer<br/>CORS Restrito| BE[Quarkus 3 · Java 21<br/>Docker fast-jar<br/>Render Free]
    FE -.->|Consulta CEP| ViaCEP[ViaCEP API]
    BE -->|JDBC Pool · Flyway<br/>SSL require| DB[(PostgreSQL<br/>Neon Free · 26 tabelas)]
    BE -.->|Idempotência / Cache| Redis[(Redis · Upstash Free)]
    BE -.->|Mensageria opcional| MQ[(RabbitMQ · CloudAMQP)]
    BE -->|Readiness / Liveness| Health[/q/health/live & ready/]
```

### Estrutura de Diretórios

```text
wallet-core-api/
├── .github/workflows/ci.yml              # CI/CD: Maven tests + TypeScript + next build
├── .env.example                          # Referência de variáveis de ambiente (sem segredos)
├── render.yaml                           # Blueprint Render Free (Docker + Health Check)
├── scripts/generate-prod-secrets.ps1     # Gerador local de chaves RSA/AES e SToken (.secrets/)
├── backend/
│   ├── Dockerfile                        # Multi-stage Java 21 (fast-jar, usuário não-root)
│   └── src/main/
│       ├── java/com/wallet/
│       │   ├── application/              # CardService, CardBillingService, AccountService...
│       │   ├── domain/                   # Entidades core (Account, Card, Transaction...)
│       │   ├── infrastructure/           # Security (SToken, Crypto, Guards), Calendar, Health
│       │   └── modules/                  # campaigns, cards, credit, disputes, insurance,
│       │                                 # investments, overview, profile, rewards,
│       │                                 # statement, transfers
│       └── resources/
│           ├── application.properties
│           ├── application-prod.properties
│           └── db/migration/             # V1__baseline_schema.sql, V2, V3 (Flyway)
└── frontend/
    ├── vercel.json                       # Cabeçalhos OWASP (CSP/HSTS/X-Frame-Options...)
    └── src/
        ├── app/                          # Rotas App Router + animations.css (Fluid Glass)
        ├── components/                   # AppShell, TopNavbar, AuthStepUpModal, DragonPassCard...
        └── lib/                          # api.ts, viacep.ts, passwordRules.ts, institution.ts
```

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Backend** | Java 21, Quarkus 3, Hibernate ORM with Panache, SmallRye JWT (RSA), SmallRye Health, Flyway, BCrypt, OpenAPI |
| **Frontend** | Next.js 16.4.4 (App Router + Turbopack), React, TypeScript, Tailwind CSS v4, Lucide Icons, `qrcode.react` |
| **Banco & Infra** | PostgreSQL (Neon Free), Redis (Upstash — opcional), RabbitMQ (CloudAMQP — opcional), Docker |
| **CI/CD & Cloud** | GitHub Actions, Vercel (Hobby), Render (Free Docker Web Service) |

---

## Funcionalidades Principais

* **Conta Corrente, Cheque Especial e Extrato (`/`, `/extract`, `/extract/[id]`):**
  * Saldo negativo real ao acionar Cheque Especial ou Adiantamento a Depositante, com amortização automática ao receber créditos.
  * Painel diário do Cheque Especial (valor em uso, dias utilizados, juros `7,99% a.m.` pro-rata diário e IOF `0,38% + 0,0082% a.d.`).
  * Aba **Lançamentos futuros** em tempo real (provisões de juros/IOF, resgates D+1/D+2 de investimentos, parcelas de crédito e agendamentos como salário/tarifas).
  * Comprovante detalhado e limpo (sem expor uso de Cheque Especial/AD), com **Quem enviou** e **Quem recebeu**, modo de impressão claro de alto contraste e nome descritivo automático ao salvar como PDF.
* **Pix e Transferências (`/pix`, `/transfers`):**
  * Chave Pix CPF vinculada automaticamente ao titular, sem digitação manual.
  * Consulta prévia ao recebedor (DICT) antes de confirmar Pix por chave ou Copia e Cola.
  * Origem em **Conta Corrente** (com aviso prévio de Cheque Especial/AD) ou **Cartão de Crédito** (até 12x com cálculo de juros, IOF e CET).
  * Confirmação animada com comprovante instantâneo lado a lado.
* **Cartões, Faturas e Entrega (`/cards`, `/cards/[id]`):**
  * Cartões físicos com envio simulado (rastreio, bloqueio prévio e desbloqueio via últimos 4 dígitos + CVV), sem botão de exibir CVV após ativação.
  * Até 10 cartões virtuais (recorrente ou temporário 24h) com revelação protegida.
  * Cartões de outros bancos isolados exclusivamente para pagamentos via Samsung Wallet.
  * Fatura PDF A4 com Pix + Boleto sem quebra de página, encargos pós-vencimento lançados na fatura seguinte e pagamento a maior gerando saldo credor negativo.
* **Crédito e Financiamentos (`/credit`):**
  * Empréstimo Pessoal, Financiamento de Veículo e Imobiliário (SAC/Price, entrada mínima 20%, FGTS, limite de 30% da renda, dia de vencimento e carência de 30/45/60 dias).
  * Modal detalhado por contrato: número do contrato, taxas, IOF, CET, datas de início/próximo vencimento/término, cronograma completo e **antecipação/amortização** (por parcelas, por valor reduzindo prazo ou parcela, ou quitação total com desconto de juros).
* **Investimentos (`/investments`):**
  * Questionário de Perfil do Investidor (Suitability), alerta de desenquadramento, lâminas completas com escala de risco, composição, IOF/IR regressivos ou isenção (LCI) e simulador de 12 meses.
  * Resgate parcial ou total individual respeitando regras reais: `D+0`, `D+1` útil, `D+2` úteis (com fila de liquidação), carência de 90 dias e vencimento.
* **Samsung Rewards, DragonPass, Seguros e Contestações (`/cards`, `/services`, `/disputes`):**
  * Níveis Bronze/Prata/Ouro com **duplo critério** (compras via Samsung Wallet ou gastos mensais nos cartões Banco Samsung).
  * Resgate para Uber Gift Card, Cashback e milhas aéreas; promoção Desafio Samsung; passes DragonPass (Visa Airport Companion) válidos até 31/12.
  * Planos de seguros com apólice/sinistro e contestações separadas com timeline para **Pix (MED — BACEN)** e **Cartão (Chargeback — Visa)**.
* **Onboarding, Perfil e Páginas Legais (`/register`, `/profile`, `/seguranca`, `/privacidade`, `/termos`):**
  * Abertura em 3 etapas com ViaCEP, atribuição de Agência e Conta (`999`), consentimentos SCR/SICOR, gestão de bens patrimoniais, revogação de dispositivos e 3 senhas independentes.
  * Páginas institucionais completas: Central de Segurança, Política de Privacidade (LGPD) e Termos e Condições Gerais.
* **Backoffice & Simulador Oculto (`/security`):**
  * Acesso restrito por 5 cliques no logo ou `Ctrl + Shift + A` + credencial de operador, reunindo logs de auditoria e simuladores (compras, webhook, atraso, aprovação de propostas, liquidação de resgates, lançamentos futuros e dias de Cheque Especial).

---

## Banco de Dados (PostgreSQL + Flyway)

Migrations em `backend/src/main/resources/db/migration/`:
* `V1__baseline_schema.sql` — schema base das 26 tabelas.
* `V2__modules_5c_5d_tables.sql` — DDL idempotente dos módulos 5C/5D e colunas incrementais.
* `V3__production_indexes.sql` — índices de performance condicionais.

| Domínio | Tabelas (`public.*`) |
| --- | --- |
| **Contas & Extrato** | `accounts`, `transactions`, `overdraft_trackers`, `scheduled_entries` |
| **Perfil & Segurança** | `customer_profiles`, `customer_assets`, `user_devices`, `card_pin_credentials`, `audit_logs` |
| **Pix** | `pix_keys`, `pix_charges` |
| **Cartões & Wallet** | `cards`, `card_purchases`, `card_installments`, `card_invoices`, `wallet_passes`, `lounge_passes` |
| **Crédito** | `credit_contracts` |
| **Investimentos** | `investment_positions`, `investment_redemptions` |
| **Rewards & Campanhas** | `reward_point_entries`, `challenge_participations` |
| **Seguros & Contestações** | `insurance_policies`, `insurance_claims`, `dispute_cases` |
| **Legado (template)** | `myentity` *(opcional limpar junto da classe se existir)* |

---

## Mapa de Rotas do Frontend

| Rota | Acesso | Descrição |
| --- | --- | --- |
| `/login` | Pública | Acesso em 2 colunas (CPF e senha + Como funciona?) |
| `/register` | Pública | Abertura de conta digital em 3 etapas com ViaCEP |
| `/seguranca` | Pública | Central de Segurança e Prevenção a Fraudes |
| `/privacidade` | Pública | Política de Privacidade e LGPD |
| `/termos` | Pública | Termos e Condições Gerais de Uso |
| `/` | Autenticada | Visão geral, saldo, mini-gráfico de investimentos e cartões Samsung |
| `/extract` · `/extract/[id]` | Autenticada | Extrato amplo, Cheque Especial diário, lançamentos futuros e comprovante PDF |
| `/pix` · `/transfers` | Autenticada | Chaves/QR Pix e transferências com consulta DICT e opção Crédito |
| `/cards` · `/cards/[id]` | Autenticada | Carteira, entrega/CVV, virtuais, faturas PDF, Rewards e DragonPass |
| `/credit` | Autenticada | Limites, Cheque Especial, propostas e antecipação/cronograma |
| `/investments` | Autenticada | Suitability, lâminas, IR/IOF, composição e resgate parcial |
| `/services` · `/disputes` | Autenticada | Seguros, sinistros e contestações MED / Chargeback |
| `/profile` | Autenticada | Dados cadastrais, bens, SCR/SICOR, dispositivos e central de senhas |
| `/security` | Operador | Trilha de auditoria e Central de Simulação |

---

## Segurança e Conformidade

* **Criptografia:** AES-256 para dados sensíveis em repouso (CPF, chaves Pix, número do cartão e CVV); BCrypt para senhas.
* **Autenticação:** JWT assinado com par de chaves RSA 2048-bit + timeout de sessão por inatividade (15 min).
* **Step-Up (SToken):** código HMAC-SHA256 de 6 dígitos com validade estrita de 30 s, uso único (anti-replay) e bloqueio contra força bruta.
* **Política de senhas:** bloqueio de sequências, repetições, palavras óbvias, primeiro nome, data/ano de nascimento e trechos do CPF no cadastro e em alterações, exigindo validação da senha atual na troca.
* **Fail-fast de produção (`ProductionSecretsGuard`):** impede boot em `QUARKUS_PROFILE=prod` com segredos padrão de sandbox.
* **Cabeçalhos OWASP (`frontend/vercel.json`):** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e `HSTS`.

---

## Observabilidade, Testes e CI/CD

* **Health Checks (SmallRye Health):**
  * `GET /q/health/live` — status da aplicação (`wallet-core-api-liveness` + versão).
  * `GET /q/health/ready` — verificação ativa de conexão PostgreSQL (`wallet-core-db-readiness`).
* **Testes automatizados (`backend/src/test/`):** inclui `PasswordPolicyTest` (regras bancárias de senha e PINs) e `InvestmentCatalogTest` (regras de liquidez, carência, vencimento, isenção e composição).
* **GitHub Actions (`.github/workflows/ci.yml`):** executa `./mvnw -B clean test` no backend e `npx tsc --noEmit && npm run build` no frontend a cada push/PR em `dev`, `hmg` e `main`.

---

## Como Executar Localmente

```powershell
# 1. Infraestrutura local (PostgreSQL, Redis, RabbitMQ)
cd backend
docker compose up -d

# 2. Backend Quarkus (porta 8080)
./mvnw quarkus:dev

# 3. Frontend Next.js (em outro terminal, porta 3000)
cd ..\frontend
npm install
npm run dev
```

---

## Deploy em Nuvem Gratuita

| Camada | Provedor (Free) | Configuração principal |
| --- | --- | --- |
| **PostgreSQL** | Neon (`neon.tech`) | URL JDBC com `?sslmode=require` |
| **Backend** | Render (`render.com`) | Blueprint `render.yaml` (Docker em `backend/`), Secret Files `/etc/secrets/privateKey.pem` e `publicKey.pem`, health check `/q/health/ready` |
| **Frontend** | Vercel (`vercel.com`) | `Root Directory = frontend`, `NEXT_PUBLIC_API_URL=https://<app>.onrender.com/api/v1`, `NEXT_PUBLIC_SANDBOX_MODE=false` |
| **Redis (opcional)** | Upstash | Variável `REDIS_URL` com TLS (`rediss://...`) |

Gere os segredos localmente antes de subir no Render:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\generate-prod-secrets.ps1
```

*(A pasta `.secrets/` está listada no `.gitignore` e não deve ser versionada. Consulte `.env.example` para todas as variáveis.)*

---

## Fluxo de Branches e Release

```text
dev  ──►  hmg (homologação)  ──►  main (produção + tag v2.0.0)
```
