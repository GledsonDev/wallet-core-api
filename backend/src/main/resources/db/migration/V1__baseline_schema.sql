--
-- PostgreSQL database dump
--


-- Dumped from database version 15.19 (Debian 15.19-1.pgdg13+2)
-- Dumped by pg_dump version 15.19 (Debian 15.19-1.pgdg13+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.accounts (
    id uuid NOT NULL,
    balance numeric(38,2) NOT NULL,
    documentcpf character varying(255) NOT NULL,
    ownername character varying(255) NOT NULL,
    passwordhash character varying(255) NOT NULL,
    status character varying(255) NOT NULL,
    close_reason character varying(240),
    closed_at timestamp(6) with time zone,
    email character varying(255),
    phone character varying(255),
    rewards_points integer,
    address character varying(220),
    blocked_balance numeric(15,2),
    days_overdue integer,
    overdraft_limit numeric(15,2),
    overdraft_used numeric(15,2),
    overdraft_enabled boolean,
    overdraft_pre_approved numeric(15,2),
    investor_profile character varying(24),
    CONSTRAINT accounts_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'BLOCKED_SUSPICIOUS'::character varying, 'CLOSED'::character varying])::text[])))
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid NOT NULL,
    accountid uuid,
    action character varying(255),
    details character varying(255),
    "timestamp" timestamp(6) without time zone
);


--
-- Name: card_installments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_installments (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    amount numeric(15,2) NOT NULL,
    card_id uuid NOT NULL,
    category character varying(40),
    created_at timestamp(6) with time zone,
    installment_number integer NOT NULL,
    invoice_month character varying(7) NOT NULL,
    merchant_name character varying(120) NOT NULL,
    paid boolean NOT NULL,
    purchase_id uuid NOT NULL,
    total_installments integer NOT NULL,
    channel character varying(16),
    virtual_card_id uuid,
    card_label character varying(40),
    card_last4 character varying(8),
    points_earned integer
);


--
-- Name: card_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_invoices (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    card_id uuid NOT NULL,
    closing_date date,
    due_date date,
    paid_amount numeric(15,2),
    paid_at timestamp(6) with time zone,
    payment_transaction_id uuid,
    reference_month character varying(7) NOT NULL,
    status character varying(20),
    carried_balance numeric(15,2),
    interest_charged numeric(15,2),
    total_billed numeric(15,2),
    fine_charged numeric(15,2),
    iof_charged numeric(15,2),
    late_interest_charged numeric(15,2)
);


--
-- Name: card_pin_credentials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_pin_credentials (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    card_id uuid NOT NULL,
    pin_hash character varying(120) NOT NULL,
    updated_at timestamp(6) with time zone
);


--
-- Name: card_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.card_purchases (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    card_id uuid NOT NULL,
    category character varying(40),
    created_at timestamp(6) with time zone,
    first_invoice_month character varying(7),
    installment_amount numeric(15,2) NOT NULL,
    installments integer NOT NULL,
    merchant_name character varying(120) NOT NULL,
    reference_id character varying(80),
    status character varying(20),
    total_amount numeric(15,2) NOT NULL,
    channel character varying(16),
    disputed boolean,
    virtual_card_id uuid,
    card_label character varying(40),
    card_last4 character varying(8),
    points_earned integer
);


--
-- Name: cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cards (
    id uuid NOT NULL,
    accountid uuid NOT NULL,
    expirationdate date NOT NULL,
    status character varying(255) NOT NULL,
    type character varying(255) NOT NULL,
    annual_fee numeric(10,2),
    brand character varying(24),
    card_function character varying(20),
    card_number_masked character varying(32),
    credit_limit numeric(15,2),
    encrypted_cvv character varying(256),
    encrypted_number character varying(512),
    holder_name character varying(80),
    is_external boolean,
    issuer_name character varying(80),
    lounge_guests_per_visit integer,
    lounge_quota_annual integer,
    lounge_visits_used integer,
    nickname character varying(60),
    tier character varying(24),
    used_limit numeric(15,2),
    closing_day integer,
    due_day integer,
    flex_multiplier numeric(5,2),
    monthly_interest_rate numeric(6,4),
    parent_card_id uuid,
    pre_approved_limit numeric(15,2),
    reward_program character varying(20),
    virtual_expires_at timestamp(6) with time zone,
    virtual_mode character varying(20),
    delivery_address character varying(240),
    delivery_status character varying(24),
    tracking_code character varying(40),
    CONSTRAINT cards_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'BLOCKED'::character varying, 'CANCELLED'::character varying])::text[]))),
    CONSTRAINT cards_type_check CHECK (((type)::text = ANY ((ARRAY['PHYSICAL'::character varying, 'VIRTUAL'::character varying])::text[])))
);


--
-- Name: challenge_participations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.challenge_participations (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    bonus_points integer NOT NULL,
    campaign_month character varying(10) NOT NULL,
    cashback_bonus numeric(15,2),
    claimed boolean NOT NULL,
    created_at timestamp(6) with time zone,
    reward_type character varying(20) NOT NULL,
    selected_goal character varying(20) NOT NULL,
    target_spend numeric(15,2) NOT NULL
);


--
-- Name: credit_contracts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.credit_contracts (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    created_at timestamp(6) with time zone,
    installment_amount numeric(15,2) NOT NULL,
    installments integer NOT NULL,
    monthly_rate numeric(6,4) NOT NULL,
    paid_installments integer NOT NULL,
    principal_amount numeric(15,2) NOT NULL,
    product_type character varying(32) NOT NULL,
    remaining_balance numeric(15,2) NOT NULL,
    status character varying(20) NOT NULL,
    title character varying(120) NOT NULL,
    amortization_system character varying(16),
    analysis_stage character varying(60),
    asset_value numeric(15,2),
    declared_income numeric(15,2),
    down_payment numeric(15,2),
    occupation character varying(60),
    proposal_summary character varying(320),
    anticipated_installments integer,
    cet_annual numeric(8,4),
    cet_monthly numeric(6,4),
    contract_number character varying(36),
    due_day integer,
    first_due_date date,
    iof_amount numeric(15,2),
    last_due_date date,
    present_principal_balance numeric(15,2),
    total_interest_saved numeric(15,2)
);


--
-- Name: customer_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_assets (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    asset_type character varying(32) NOT NULL,
    created_at timestamp(6) with time zone,
    description character varying(160) NOT NULL,
    details character varying(180),
    estimated_value numeric(15,2) NOT NULL
);


--
-- Name: customer_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_profiles (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    account_number character varying(24) NOT NULL,
    address_number character varying(24),
    birth_date date,
    branch_number character varying(10) NOT NULL,
    cep character varying(16),
    city character varying(80),
    complement character varying(80),
    created_at timestamp(6) with time zone,
    education_level character varying(80),
    email character varying(140),
    marital_status character varying(40),
    monthly_income numeric(15,2),
    neighborhood character varying(80),
    occupation character varying(100),
    phone character varying(30),
    scr_authorized boolean NOT NULL,
    scr_authorized_at timestamp(6) with time zone,
    sicor_authorized boolean NOT NULL,
    sicor_authorized_at timestamp(6) with time zone,
    state_code character varying(4),
    street character varying(140),
    transaction_password_hash character varying(120),
    updated_at timestamp(6) with time zone
);


--
-- Name: dispute_cases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dispute_cases (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    amount numeric(15,2) NOT NULL,
    created_at timestamp(6) with time zone,
    dispute_type character varying(24) NOT NULL,
    protocol_code character varying(32) NOT NULL,
    reason character varying(280) NOT NULL,
    reference_id uuid NOT NULL,
    resolved_at timestamp(6) with time zone,
    status character varying(24) NOT NULL,
    title character varying(160) NOT NULL
);


--
-- Name: insurance_claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.insurance_claims (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    created_at timestamp(6) with time zone,
    description character varying(400) NOT NULL,
    incident_date date,
    incident_type character varying(80) NOT NULL,
    policy_id uuid NOT NULL,
    policy_number character varying(40),
    protocol_number character varying(40) NOT NULL,
    required_documents character varying(400),
    status character varying(24) NOT NULL
);


--
-- Name: insurance_policies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.insurance_policies (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    coverage_amount numeric(15,2) NOT NULL,
    created_at timestamp(6) with time zone,
    monthly_premium numeric(15,2) NOT NULL,
    policy_type character varying(32) NOT NULL,
    status character varying(20) NOT NULL,
    title character varying(140) NOT NULL,
    assistance_phone character varying(100),
    coverages_text character varying(600),
    deductible_info character varying(220),
    end_date date,
    grace_period_days integer,
    insured_summary character varying(300),
    insurer_name character varying(120),
    plan_tier character varying(24),
    policy_number character varying(40),
    start_date date,
    susep_process character varying(40)
);


--
-- Name: investment_positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.investment_positions (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    annual_yield_rate numeric(6,4),
    asset_class character varying(32) NOT NULL,
    created_at timestamp(6) with time zone,
    credit_bonus_rate numeric(5,4),
    current_value numeric(15,2) NOT NULL,
    granted_limit_amount numeric(15,2),
    invested_amount numeric(15,2) NOT NULL,
    linked_card_id uuid,
    product_code character varying(40) NOT NULL,
    product_name character varying(120) NOT NULL,
    updated_at timestamp(6) with time zone
);


--
-- Name: investment_redemptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.investment_redemptions (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    expected_settlement_date date,
    gross_amount numeric(15,2) NOT NULL,
    iof_amount numeric(15,2) NOT NULL,
    ir_amount numeric(15,2) NOT NULL,
    liquidity_label character varying(60),
    net_amount numeric(15,2) NOT NULL,
    position_id uuid,
    product_code character varying(40) NOT NULL,
    product_name character varying(140) NOT NULL,
    requested_at timestamp(6) with time zone,
    settled_at timestamp(6) with time zone,
    status character varying(24) NOT NULL
);


--
-- Name: lounge_passes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lounge_passes (
    id uuid NOT NULL,
    accountid uuid NOT NULL,
    airport_code character varying(8),
    cardid uuid NOT NULL,
    card_tier character varying(24),
    complimentary boolean,
    created_at timestamp(6) with time zone,
    expires_at timestamp(6) with time zone,
    fee_usd numeric(10,2),
    guests_count integer,
    lounge_name character varying(120),
    qr_token character varying(80),
    status character varying(20)
);


--
-- Name: myentity; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.myentity (
    id bigint NOT NULL,
    field character varying(255)
);


--
-- Name: myentity_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.myentity_seq
    START WITH 1
    INCREMENT BY 50
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: overdraft_trackers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.overdraft_trackers (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    simulated_extra_days integer NOT NULL,
    started_date date
);


--
-- Name: pix_charges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pix_charges (
    id uuid NOT NULL,
    accountid uuid NOT NULL,
    amount numeric(38,2),
    br_code character varying(512),
    created_at timestamp(6) with time zone,
    end_to_end_id character varying(32),
    expires_at timestamp(6) with time zone,
    info_pagador character varying(140),
    location character varying(160),
    status character varying(255),
    txid character varying(35) NOT NULL,
    CONSTRAINT pix_charges_status_check CHECK (((status)::text = ANY ((ARRAY['ATIVA'::character varying, 'CONCLUIDA'::character varying, 'EXPIRADA'::character varying])::text[])))
);


--
-- Name: pix_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pix_keys (
    id uuid NOT NULL,
    accountid uuid,
    keytype character varying(255),
    keyvalue character varying(255),
    created_at timestamp(6) with time zone
);


--
-- Name: reward_point_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reward_point_entries (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    amount_brl numeric(15,2),
    balance_after integer,
    card_last4 character varying(8),
    created_at timestamp(6) with time zone,
    description character varying(160) NOT NULL,
    points integer NOT NULL,
    reference_id character varying(80),
    source_type character varying(32) NOT NULL
);


--
-- Name: scheduled_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scheduled_entries (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    amount numeric(15,2) NOT NULL,
    category character varying(32) NOT NULL,
    created_at timestamp(6) with time zone,
    description character varying(180) NOT NULL,
    expected_date date NOT NULL,
    status character varying(20) NOT NULL,
    type character varying(12) NOT NULL
);


--
-- Name: transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transactions (
    id uuid NOT NULL,
    accountid uuid,
    amount numeric(38,2),
    createdat timestamp(6) with time zone,
    idempotencykey character varying(255),
    status character varying(255),
    type character varying(255),
    counterparty_account character varying(20),
    counterparty_branch character varying(10),
    counterparty_document_masked character varying(32),
    counterparty_ispb character varying(8),
    counterparty_name character varying(120),
    end_to_end_id character varying(32),
    info_pagador character varying(140),
    pix_key_type character varying(10),
    txid character varying(35)
);


--
-- Name: user_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_devices (
    id uuid NOT NULL,
    account_id uuid NOT NULL,
    browser character varying(80),
    created_at timestamp(6) with time zone,
    device_fingerprint character varying(120) NOT NULL,
    device_name character varying(120) NOT NULL,
    device_type character varying(24),
    last_seen_at timestamp(6) with time zone,
    operating_system character varying(80),
    revoked boolean NOT NULL,
    trusted boolean NOT NULL
);


--
-- Name: wallet_passes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wallet_passes (
    id uuid NOT NULL,
    accent_color character varying(16),
    accountid uuid NOT NULL,
    balance_or_points numeric(15,2),
    category character varying(24) NOT NULL,
    code_value character varying(512),
    created_at timestamp(6) with time zone,
    display_code_masked character varying(80),
    expires_at character varying(32),
    provider character varying(80),
    subtitle character varying(140),
    title character varying(100) NOT NULL,
    CONSTRAINT wallet_passes_category_check CHECK (((category)::text = ANY ((ARRAY['TRANSPORT'::character varying, 'COUPON'::character varying, 'LOYALTY'::character varying, 'DIGITAL_ID'::character varying, 'BOARDING_PASS'::character varying])::text[])))
);


--
-- Name: accounts accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: card_installments card_installments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_installments
    ADD CONSTRAINT card_installments_pkey PRIMARY KEY (id);


--
-- Name: card_invoices card_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_invoices
    ADD CONSTRAINT card_invoices_pkey PRIMARY KEY (id);


--
-- Name: card_pin_credentials card_pin_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_pin_credentials
    ADD CONSTRAINT card_pin_credentials_pkey PRIMARY KEY (id);


--
-- Name: card_purchases card_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_purchases
    ADD CONSTRAINT card_purchases_pkey PRIMARY KEY (id);


--
-- Name: cards cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cards
    ADD CONSTRAINT cards_pkey PRIMARY KEY (id);


--
-- Name: challenge_participations challenge_participations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.challenge_participations
    ADD CONSTRAINT challenge_participations_pkey PRIMARY KEY (id);


--
-- Name: credit_contracts credit_contracts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credit_contracts
    ADD CONSTRAINT credit_contracts_pkey PRIMARY KEY (id);


--
-- Name: customer_assets customer_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_assets
    ADD CONSTRAINT customer_assets_pkey PRIMARY KEY (id);


--
-- Name: customer_profiles customer_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_profiles
    ADD CONSTRAINT customer_profiles_pkey PRIMARY KEY (id);


--
-- Name: dispute_cases dispute_cases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dispute_cases
    ADD CONSTRAINT dispute_cases_pkey PRIMARY KEY (id);


--
-- Name: insurance_claims insurance_claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insurance_claims
    ADD CONSTRAINT insurance_claims_pkey PRIMARY KEY (id);


--
-- Name: insurance_policies insurance_policies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insurance_policies
    ADD CONSTRAINT insurance_policies_pkey PRIMARY KEY (id);


--
-- Name: investment_positions investment_positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.investment_positions
    ADD CONSTRAINT investment_positions_pkey PRIMARY KEY (id);


--
-- Name: investment_redemptions investment_redemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.investment_redemptions
    ADD CONSTRAINT investment_redemptions_pkey PRIMARY KEY (id);


--
-- Name: lounge_passes lounge_passes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lounge_passes
    ADD CONSTRAINT lounge_passes_pkey PRIMARY KEY (id);


--
-- Name: myentity myentity_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.myentity
    ADD CONSTRAINT myentity_pkey PRIMARY KEY (id);


--
-- Name: overdraft_trackers overdraft_trackers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.overdraft_trackers
    ADD CONSTRAINT overdraft_trackers_pkey PRIMARY KEY (id);


--
-- Name: pix_charges pix_charges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pix_charges
    ADD CONSTRAINT pix_charges_pkey PRIMARY KEY (id);


--
-- Name: pix_keys pix_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pix_keys
    ADD CONSTRAINT pix_keys_pkey PRIMARY KEY (id);


--
-- Name: reward_point_entries reward_point_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reward_point_entries
    ADD CONSTRAINT reward_point_entries_pkey PRIMARY KEY (id);


--
-- Name: scheduled_entries scheduled_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scheduled_entries
    ADD CONSTRAINT scheduled_entries_pkey PRIMARY KEY (id);


--
-- Name: transactions transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transactions
    ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);


--
-- Name: card_invoices uk2n8yy9xk5r4978b5jiim1i0n8; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_invoices
    ADD CONSTRAINT uk2n8yy9xk5r4978b5jiim1i0n8 UNIQUE (card_id, reference_month);


--
-- Name: pix_charges uk5lsm5dm7g231r43vut6igr5eb; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pix_charges
    ADD CONSTRAINT uk5lsm5dm7g231r43vut6igr5eb UNIQUE (txid);


--
-- Name: overdraft_trackers uk76gfkhsgncm4ni4svjh9x08d9; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.overdraft_trackers
    ADD CONSTRAINT uk76gfkhsgncm4ni4svjh9x08d9 UNIQUE (account_id);


--
-- Name: accounts ukcgp3txlb4vbm08jrr8ppr0e1g; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT ukcgp3txlb4vbm08jrr8ppr0e1g UNIQUE (documentcpf);


--
-- Name: lounge_passes ukgyod7h0w1kecbrvvosmolb4g7; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lounge_passes
    ADD CONSTRAINT ukgyod7h0w1kecbrvvosmolb4g7 UNIQUE (qr_token);


--
-- Name: customer_profiles ukk3ybdcu6w99nsjge1tp3mes0m; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_profiles
    ADD CONSTRAINT ukk3ybdcu6w99nsjge1tp3mes0m UNIQUE (account_id);


--
-- Name: pix_keys ukp8am4jj2v3yls9gjos7rnf5qd; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pix_keys
    ADD CONSTRAINT ukp8am4jj2v3yls9gjos7rnf5qd UNIQUE (keyvalue);


--
-- Name: card_pin_credentials ukpr9sqgc7qq7n0v45u7jiiyakv; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.card_pin_credentials
    ADD CONSTRAINT ukpr9sqgc7qq7n0v45u7jiiyakv UNIQUE (card_id);


--
-- Name: user_devices user_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_devices
    ADD CONSTRAINT user_devices_pkey PRIMARY KEY (id);


--
-- Name: wallet_passes wallet_passes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallet_passes
    ADD CONSTRAINT wallet_passes_pkey PRIMARY KEY (id);


--
-- PostgreSQL database dump complete
--


