-- =============================================================================
-- V2: Tabelas dos módulos 5C / 5D + colunas adicionadas em accounts e cards
-- Idempotente (segura para bancos novos após V1__baseline_schema.sql e bancos legados)
-- =============================================================================

CREATE TABLE IF NOT EXISTS challenge_participations (
    id              UUID PRIMARY KEY,
    account_id      UUID NOT NULL,
    campaign_month  VARCHAR(10) NOT NULL,
    selected_goal   VARCHAR(20) NOT NULL,
    target_spend    NUMERIC(15, 2) NOT NULL,
    bonus_points    INTEGER NOT NULL,
    reward_type     VARCHAR(20) NOT NULL DEFAULT 'POINTS',
    cashback_bonus  NUMERIC(15, 2) DEFAULT 0.00,
    claimed         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS credit_contracts (
    id                        UUID PRIMARY KEY,
    account_id                UUID NOT NULL,
    contract_number           VARCHAR(36),
    product_type              VARCHAR(32) NOT NULL,
    title                     VARCHAR(120) NOT NULL,
    principal_amount          NUMERIC(15, 2) NOT NULL,
    present_principal_balance NUMERIC(15, 2),
    asset_value               NUMERIC(15, 2),
    down_payment              NUMERIC(15, 2),
    amortization_system       VARCHAR(16) DEFAULT 'PRICE',
    declared_income           NUMERIC(15, 2),
    occupation                VARCHAR(60),
    proposal_summary          VARCHAR(320),
    analysis_stage            VARCHAR(60),
    monthly_rate              NUMERIC(6, 4) NOT NULL,
    iof_amount                NUMERIC(15, 2) DEFAULT 0.00,
    cet_monthly               NUMERIC(6, 4),
    cet_annual                NUMERIC(8, 4),
    due_day                   INTEGER DEFAULT 10,
    first_due_date            DATE,
    last_due_date             DATE,
    installments              INTEGER NOT NULL,
    paid_installments         INTEGER NOT NULL DEFAULT 0,
    anticipated_installments  INTEGER DEFAULT 0,
    installment_amount        NUMERIC(15, 2) NOT NULL,
    remaining_balance         NUMERIC(15, 2) NOT NULL,
    total_interest_saved      NUMERIC(15, 2) DEFAULT 0.00,
    status                    VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at                TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS investment_redemptions (
    id                       UUID PRIMARY KEY,
    account_id               UUID NOT NULL,
    position_id              UUID,
    product_code             VARCHAR(40) NOT NULL,
    product_name             VARCHAR(140) NOT NULL,
    gross_amount             NUMERIC(15, 2) NOT NULL,
    iof_amount               NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    ir_amount                NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    net_amount               NUMERIC(15, 2) NOT NULL,
    liquidity_label          VARCHAR(60),
    expected_settlement_date DATE,
    status                   VARCHAR(24) NOT NULL DEFAULT 'PENDING_SETTLEMENT',
    requested_at             TIMESTAMPTZ,
    settled_at               TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS card_pin_credentials (
    id         UUID PRIMARY KEY,
    account_id UUID NOT NULL,
    card_id    UUID NOT NULL UNIQUE,
    pin_hash   VARCHAR(120) NOT NULL,
    updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS customer_assets (
    id              UUID PRIMARY KEY,
    account_id      UUID NOT NULL,
    asset_type      VARCHAR(32) NOT NULL,
    description     VARCHAR(160) NOT NULL,
    estimated_value NUMERIC(15, 2) NOT NULL,
    details         VARCHAR(180),
    created_at      TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS customer_profiles (
    id                        UUID PRIMARY KEY,
    account_id                UUID NOT NULL UNIQUE,
    branch_number             VARCHAR(10) NOT NULL DEFAULT '0001',
    account_number            VARCHAR(24) NOT NULL,
    email                     VARCHAR(140),
    phone                     VARCHAR(30),
    birth_date                DATE,
    marital_status            VARCHAR(40),
    cep                       VARCHAR(16),
    street                    VARCHAR(140),
    address_number            VARCHAR(24),
    complement                VARCHAR(80),
    neighborhood              VARCHAR(80),
    city                      VARCHAR(80),
    state_code                VARCHAR(4),
    monthly_income            NUMERIC(15, 2),
    occupation                VARCHAR(100),
    education_level           VARCHAR(80),
    scr_authorized            BOOLEAN NOT NULL DEFAULT FALSE,
    scr_authorized_at         TIMESTAMPTZ,
    sicor_authorized          BOOLEAN NOT NULL DEFAULT FALSE,
    sicor_authorized_at       TIMESTAMPTZ,
    transaction_password_hash VARCHAR(120),
    created_at                TIMESTAMPTZ,
    updated_at                TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_devices (
    id                 UUID PRIMARY KEY,
    account_id         UUID NOT NULL,
    device_fingerprint VARCHAR(120) NOT NULL,
    device_name        VARCHAR(120) NOT NULL,
    browser            VARCHAR(80),
    operating_system   VARCHAR(80),
    device_type        VARCHAR(24) DEFAULT 'DESKTOP',
    trusted            BOOLEAN NOT NULL DEFAULT TRUE,
    revoked            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ,
    last_seen_at       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS overdraft_trackers (
    id                   UUID PRIMARY KEY,
    account_id           UUID NOT NULL UNIQUE,
    started_date         DATE,
    simulated_extra_days INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS scheduled_entries (
    id            UUID PRIMARY KEY,
    account_id    UUID NOT NULL,
    type          VARCHAR(12) NOT NULL,
    category      VARCHAR(32) NOT NULL,
    description   VARCHAR(180) NOT NULL,
    amount        NUMERIC(15, 2) NOT NULL,
    expected_date DATE NOT NULL,
    status        VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    created_at    TIMESTAMPTZ
);

-- Colunas incrementais adicionadas em tabelas pré-existentes (accounts e cards)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'accounts') THEN
        ALTER TABLE accounts ADD COLUMN IF NOT EXISTS investor_profile VARCHAR(24);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'cards') THEN
        ALTER TABLE cards ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(24) DEFAULT 'ACTIVATED';
        ALTER TABLE cards ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(40);
        ALTER TABLE cards ADD COLUMN IF NOT EXISTS delivery_address VARCHAR(240);
    END IF;
END $$;
