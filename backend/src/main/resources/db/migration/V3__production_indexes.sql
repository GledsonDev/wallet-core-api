-- =============================================================================
-- V3: Índices de performance para consultas frequentes em produção
-- Usa verificação condicional para rodar com segurança em qualquer ambiente
-- =============================================================================

DO $$
DECLARE
    idx RECORD;
BEGIN
    FOR idx IN
        SELECT * FROM (VALUES
            ('idx_challenge_acc_month',    'challenge_participations', 'account_id, campaign_month'),
            ('idx_credit_contracts_acc',   'credit_contracts',         'account_id, status'),
            ('idx_inv_redemptions_acc',    'investment_redemptions',   'account_id, status'),
            ('idx_customer_assets_acc',    'customer_assets',          'account_id'),
            ('idx_user_devices_acc_rev',   'user_devices',             'account_id, revoked'),
            ('idx_scheduled_entries_acc',  'scheduled_entries',        'account_id, status, expected_date'),
            ('idx_transactions_acc',       'transactions',             'account_id'),
            ('idx_cards_acc',              'cards',                    'account_id'),
            ('idx_card_invoices_card_ref', 'card_invoices',            'card_id, reference_month'),
            ('idx_card_installments_card', 'card_installments',        'card_id, invoice_month'),
            ('idx_card_purchases_card',    'card_purchases',           'card_id'),
            ('idx_audit_logs_acc',         'audit_logs',               'account_id')
        ) AS t(index_name, table_name, columns_expr)
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = current_schema() AND table_name = idx.table_name
        ) THEN
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS %I ON %I (%s)',
                idx.index_name, idx.table_name, idx.columns_expr
            );
        END IF;
    END LOOP;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'transactions' AND column_name = 'end_to_end_id'
    ) THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_transactions_e2e ON transactions (end_to_end_id)';
    END IF;
END $$;
