# Samsung Wallet · Core Banking (Sandbox)

Plataforma de carteira digital e Core Banking educacional inspirada no **Samsung Wallet** e na identidade visual da **Samsung (One UI / Samsung.com)**, desenvolvida com aderência rigorosa às regras do Sistema Financeiro Nacional (**BACEN · CMN · FEBRABAN · SUSEP · LGPD**).

> **Aviso:** Este projeto é um simulador educacional (*Sandbox*). Não processa valores reais nem armazena dados pessoais reais. Utilize apenas informações fictícias.

---

## Arquitetura

O backend é estruturado como um **Monólito Modular orientado a eventos** (`com.wallet.modules.*`), combinando consistência transacional ACID no PostgreSQL com processamento assíncrono via RabbitMQ e cache/idempotência no Redis.

| Camada | Tecnologias |
| :--- | :--- |
| **Backend** | Java 21 · Quarkus 3.x · Hibernate ORM Panache · SmallRye JWT · RabbitMQ · Redis · Bucket4j · OpenAPI / Swagger UI |
| **Banco de Dados** | PostgreSQL 14+ |
| **Frontend** | Next.js (App Router) · TypeScript · Tailwind CSS v4 · Lucide Icons · `qrcode.react` |
| **Segurança** | AES-256 · BCrypt · HMAC-SHA256 · SToken (TOTP 6 dígitos / 30s estrito / uso único) · Sessão 15 min · Headers OWASP · Ofuscação de Logs |

---

## Funcionalidades Implementadas

### 1. Identidade Visual & Experiência Samsung (One UI)
* **Logo oficial vetorial da Samsung** e **Logo oficial da Visa** adaptativos ao modo claro, modo noturno e impressão PDF A4.
* **Loading oficial estilo Samsung One UI** (4 esferas na paleta Samsung) e micro-animações discretas.
* **Layout responsivo amplo (`max-w-[1480px]`)** com grids de 12 colunas otimizados para desktop e mobile.
* **Home consolidada (`/`):** saldo disponível, saldo bloqueado (MED), banner de faturas fechadas/vencidas em destaque, carrossel interativo de cartões Banco Samsung + consolidado de limites, mini-gráfico de investimentos com navegação entre posições, resumo de crédito e seguros.

### 2. Core Banking, Pix, Transferências & Comprovantes
* **Depósitos assíncronos** via RabbitMQ com chave de idempotência (`idempotencyKey`) no Redis.
* **Pix completo (`/pix` e `/transfers`):** diretório **DICT**, geração de `EndToEndId` (32 caracteres), **BR Code EMV estático e dinâmico** (CRC16-CCITT), parser TLV, Pix Copia e Cola, **Pix por Agência/Conta** e **TED**.
* **Extrato e Comprovante Oficial (`/extract` e `/extract/[id]`):** layout A4 para impressão/PDF com dados mascarados LGPD, autenticação HMAC-SHA256, QR Code de verificação e botão de contestação **MED**.

### 3. Cartões Visa Brasil, Virtuais, Entrega & Fatura PDF (`/cards` e `/cards/[id]`)
* **Modelo Físico-Mestre + até 10 Virtuais Vinculados:** emissão principal física (`Visa Classic`, `Gold`, `Platinum`, `Signature`, `Infinite` e `Infinite Private`) com envio simulado, código de rastreamento (`SW-BR-...`), bloqueio prévio até a entrega e desbloqueio validando **4 últimos dígitos + CVV + senha + SToken**.
* **Cartões Virtuais:** modalidades **Temporário 24h** e **Recorrente**, limite próprio via slider (≤ físico), fatura consolidada no físico e revelação de **16 dígitos + CVV** protegida por step-up (oculta em 30s).
* **Cartões de Outros Bancos:** cadastro apenas para pagamentos via Samsung Wallet (sem exibição na Home), pontuando nas faixas **Bronze (10 pts)**, **Prata (20 pts)** e **Ouro (30 pts)** por compra no mês.
* **Calendário Bancário Brasileiro (`BrazilianBusinessDayUtils`):** fechamento 7 dias antes do vencimento e prorrogação automática para o próximo dia útil em finais de semana e feriados bancários nacionais.
* **Pagamentos, Antecipação, Rotativo & Limite Negativo:** antecipação e pagamento parcial antes do vencimento sem encargos; pagamento pós-vencimento com mínimo (15%), rotativo por categoria, pagamento abaixo do mínimo com atraso (`OVERDUE_PARTIAL`, multa 2% + mora 1% a.m. + IOF) e **trava legal de 100%** (Lei nº 14.690/2023); suporte a limite disponível negativo quando reduzido pelo banco.
* **Fatura PDF Completa (`InvoicePdfDocument`):** layout 100% Samsung em A4, lançamentos agrupados por final do cartão (`Físico` / `Virtual Recorrente` / `Virtual 24h`) com canal (`Online` / `Loja física`) e pontos ganhos, encargos + CET, QR Code Pix + Copia e Cola e Ficha de Compensação (boleto com linha digitável e código de barras SVG protegido contra quebra de página).
* **Modal de Isenção de Anuidade:** progresso em tempo real por gastos mensais ou investimentos.

### 4. DragonPass, Samsung Rewards & Desafio Samsung
* **DragonPass (Visa Airport Companion):** passe digital realista com QR Code, código de membro, bandeira, banco, titular e validade até `31/12` do ano vigente.
* **Samsung Rewards:** extrato completo de pontos (`RewardPointEntry`), simulador em tempo real para **Cashback** e **Uber Gift Card** (gerando código PIN + passo a passo de resgate), e transferência para **Smiles**, **LATAM Pass**, **Azul Fidelidade** e **TAP Miles&Go** com validações reais de titularidade e prazo.
* **Desafio Samsung:** metas mensais de gastos com escolha de bônus em pontos ou cashback.

### 5. Crédito & Cheque Especial (`/credit`)
* **Meu Momento de Crédito:** score interno (0–1000), situação cadastral e consolidado de todas as linhas pré-aprovadas, em uso e disponíveis.
* **Propostas Realistas:** Empréstimo Pessoal, Financiamento de Veículo e Financiamento Imobiliário (**SAC / Price**, entrada mínima de 20%, FGTS opcional, validação de comprometimento máximo de **30% da renda**) com fluxo de análise de crédito (`UNDER_ANALYSIS`).
* **Cheque Especial Automático:** acionado automaticamente quando falta saldo e coberto na entrada de créditos; controles de contratar, ajustar limite via slider ou cancelar; transparência regulatória (taxa 7,99% a.m. sob teto CMN 4.765/2019, IOF, CET e tarifa zero).

### 6. Investimentos (`/investments`)
* **Perfil do Investidor (Suitability):** questionário de 5 perguntas (`CONSERVADOR`, `MODERADO`, `ARROJADO`) com opção de refazer.
* **Carteira Completa:** Renda Fixa (`CDB`, `Tesouro Selic`, `LCI`), Fundo Multimercado (`Investback`), Renda Variável (`ETF`, `FII`) e **CDB Mais Limite**.
* **Tributação & Gráficos:** cálculo de valor bruto vs líquido com tabela regressiva oficial de **IOF (dias 1–29)** e **IR**, gráficos de evolução (**Diária, Mensal e Anual/Total**) e composição percentual da carteira.

### 7. Seguros SUSEP (`/services`) & Contestações (`/disputes`)
* **Seguros:** 4 categorias (`Residencial`, `Samsung Care+`, `Vida` e `Cartão & Pix Protegido`) × 3 planos cada, formulário contextual obrigatório (endereço/CEP, IMEI, beneficiário), emissão de apólice numerada (`APOL-999-...`), detalhes completos e abertura de sinistro (`SIN-999-...`).
* **Contestações:** página dedicada separando **Pix (MED — Banco Central)** e **Cartão (Chargeback Visa)** com prazos legais e timeline de etapas.

### 8. Segurança Bancária & Backoffice Oculto (`/security` e `/simulator`)
* **SToken:** código de 6 dígitos (HMAC-SHA256), validade estrita de **30 segundos**, **uso único (anti-replay)** e bloqueio temporário após 5 tentativas inválidas.
* **Sessão Internet Banking:** timeout automático após **15 minutos** de inatividade com aviso nos últimos 60s e renovação silenciosa de JWT durante o uso.
* **Hardening:** `SecurityHeadersFilter`, `ProductionSecretsGuard` (*fail-fast* em produção) e `LogObfuscationFilter`.
* **Acesso Oculto à Auditoria:** 5 cliques no logo **SAMSUNG** ou `Ctrl + Shift + A` com login diferenciado de operador backoffice.

---

## Como Executar Localmente

### Pré-requisitos
* Java 21+ · Node.js 20+ · Docker (PostgreSQL, RabbitMQ e Redis)

### Backend (Quarkus)
```bash
cd backend
./mvnw quarkus:dev
```
* API: `http://localhost:8080` · Swagger UI: `http://localhost:8080/q/swagger-ui`

### Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
* Aplicação: `http://localhost:3000`

### Testes e Validação
```bash
# Backend
cd backend && ./mvnw clean test

# Frontend
cd frontend && npx tsc --noEmit
```