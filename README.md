# Samsung Wallet · Core Banking (Sandbox)

Carteira digital e plataforma de Core Banking educacional inspirada no **Samsung Wallet** e na identidade visual da **Samsung (One UI / Samsung.com)**, construída com rigor nas regras financeiras brasileiras (**BACEN / CMN / FEBRABAN / LGPD**).

> **Aviso:** Este projeto é um simulador educacional (*Sandbox*). Não processa valores reais nem armazena dados pessoais reais. Utilize apenas informações fictícias.

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Backend** | Java 21 · Quarkus 3.x · Hibernate ORM Panache · SmallRye JWT · RabbitMQ · Redis · Bucket4j · OpenAPI / Swagger UI |
| **Banco de Dados** | PostgreSQL 14+ |
| **Frontend** | Next.js (App Router) · TypeScript · Tailwind CSS · Lucide Icons · `qrcode.react` |
| **Segurança** | AES-256 · BCrypt · HMAC-SHA256 · SToken (TOTP 6 dígitos / 30s) · Mascaramento LGPD · Ofuscação de Logs |

---

## Funcionalidades Implementadas

### 1. Identidade Visual & Experiência Samsung
- **Logo oficial vetorial da Samsung** (SVG adaptativo ao modo claro, noturno e impressão PDF A4).
- **Top Navbar** horizontal estilo Samsung.com com navegação responsiva.
- **Modo Claro / Modo Noturno (One UI Dark)** com persistência em `localStorage` e sem flash no carregamento.
- **Tela inicial limpa** identificando a instituição como `999 - Banco Samsung Brasil S.A.` com resumo do titular e atalhos rápidos.

### 2. Core Banking, Pix & Comprovantes (Padrão BACEN)
- **Depósitos assíncronos** via fila **RabbitMQ** com **idempotência** no Redis (`idempotencyKey`).
- **Pix completo:** consulta de diretório **DICT** (`GetEntryResponse`), geração de **`EndToEndId`** (32 caracteres), **BR Code EMV estático e dinâmico** com checksum **CRC16-CCITT**, parser/validador **TLV** e **Webhook Pix** protegido por assinatura **HMAC-SHA256**.
- **Gestão de chaves Pix:** cadastro (`CPF`, `EMAIL`, `PHONE`, `EVP / RANDOM`) e **descadastro** (`DELETE /api/v1/pix/keys/{keyId}`).
- **Extrato e Comprovante Oficial (`/extract/[id]`):** página formatada para impressão/PDF A4 (sempre clara) com logo Samsung, dados mascarados LGPD, código de autenticação HMAC-SHA256 e QR Code de verificação.

### 3. Cartões, Faturas & Regras Financeiras Brasileiras (até a Fase 5A)
- **Modelo Físico-Mestre + Virtuais Vinculados:**
  - A emissão principal gera **exclusivamente cartão físico** (`Visa Classic`, `Gold`, `Platinum`, `Signature`, `Infinite` e `Infinite Private`).
  - Cartões **virtuais** são criados **dentro do físico** (máximo de **10** ativos por físico), nas modalidades **Temporário 24h** ou **Recorrente**, com limite próprio ≤ limite do físico e fatura consolidada no físico.
- **Flexibilidade escolhida pelo cliente:** escolha livre de **dia de vencimento (1 a 28)**, **limite desejado** (slider mínimo de R$ 100, ou R$ 50 se o limite aprovado for `< R$ 100`) e **programa de recompensa** (`POINTS`, `CASHBACK` ou `INVESTBACK`).
- **Calendário bancário brasileiro (`BrazilianBusinessDayUtils`):** fechamento dinâmico **7 dias antes** do vencimento nominal e prorrogação automática para o **próximo dia útil** em sábados, domingos, 13 feriados bancários nacionais (incluindo Carnaval, Corpus Christi e 20/11 — Lei nº 14.759/2023) e último dia útil do ano (Resolução CMN nº 4.880/2020 e Lei nº 7.089/1983).
- **Limite flexível, rotativo e pagamento parcial:**
  - Multiplicador de limite flexível por categoria para aprovação de compras acima do limite base.
  - Pagamento **total, parcial, mínimo (15%)** e **antecipação** com juros rotativos diferenciados por categoria e **trava legal de 100%** sobre o principal original.
  - Marcação de canal de compra (`ONLINE` ou `PHYSICAL`).
- **Cartões de outros bancos:** cadastro (número fictício, bandeira e emissor) e exclusão.
- **Exibição segura de dados:** oculto exibe **BIN (6 primeiros) + 4 últimos** (`4532 55** **** 7890`); ao revelar (exigindo **senha + SToken**), os **16 dígitos completos** são exibidos **apenas em cartões virtuais do Banco Samsung** com ocultação automática em 30s.

### 4. Salas VIP, Passes & Samsung Rewards
- **DragonPass (Visa Airport Companion):** elegibilidade real por categoria (Classic/Gold sem acesso; Platinum/Signature pago US$ 49; Infinite 4 grátis/ano; Infinite Private ilimitado + 2 convidados) com emissão de passe QR Code.
- **Carteira de Passes:** Transporte, Cupons, Fidelidade, CPF Digital (mascarado LGPD) e Cartões de Embarque.
- **Samsung Rewards:** acúmulo por transação/dólar e resgate de cashback ou cupons.

### 5. Perfil, Segurança & Auditoria
- **Perfil (`/profile`):** edição de e-mail/telefone, alteração de senha, **nome próprio imutável por segurança** e encerramento definitivo de conta (com saldo zerado, cancelamento automático de cartões e remoção de chaves Pix).
- **SToken (`/api/v1/security/stoken`):** chave de segurança rotativa de 6 dígitos (HMAC-SHA256, janela de 30s) exigida junto à senha para revelar dados do cartão e autorizar operações sensíveis.
- **Trilha de Auditoria (`/security`):** histórico de ações da conta (`AuditLog`) com filtro de busca e ofuscação de payloads sensíveis.

---

## Como Executar Localmente

### Pré-requisitos
- Java 21+
- Node.js 20+
- Docker e Docker Compose (PostgreSQL, RabbitMQ e Redis)

### 1. Backend (Quarkus)
```powershell
cd backend
./mvnw quarkus:dev
```
- API disponível em: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/q/swagger-ui`

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
- Aplicação disponível em: `http://localhost:3000`

### 3. Testes e Validação
```powershell
# Backend (JUnit / RestAssured / QuarkusTest)
cd backend
./mvnw test

# Frontend (checagem estrita de tipos TypeScript)
cd frontend
npx tsc --noEmit
```

---

## Roadmap das Próximas Etapas
- **Fase 5B:** Telas `/cards` e `/cards/[id]` (cores oficiais por categoria, **logo oficial da Visa**, **loading Samsung de 4 esferas**, slider de limite, virtuais 24h/recorrentes, compras Online/Físico, antecipação/mínimo, exportação de fatura em PDF e SToken no topo).
- **Fase 5C:** Investimentos (`/investments` com Renda Fixa, Variável, Fundo Multimercado e CDB Mais Limite), Crédito/Empréstimos/Cheque Especial (`/services`), Contestações & Saldo Bloqueado, transferências estendidas (Copia e Cola, Agência/Conta e TED), fidelidade (Smiles, LATAM Pass, Azul, TAP e Uber) e revisão final de segurança bancária.