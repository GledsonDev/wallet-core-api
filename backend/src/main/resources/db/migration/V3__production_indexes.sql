-- =============================================================================
-- V3: Indices de performance para consultas frequentes em producao
-- Alinhado ao schema real da V1 (transactions, cards e audit_logs usam accountid)
-- Verifica tabela e colunas antes de criar cada indice
-- =============================================================================

DO $$
DECLARE
    idx RECORD;
    expected_count INTEGER;
    col_count INTEGER;
BEGIN
    FOR idx IN
        SELECT * FROM (VALUES
            ('idx_challenge_acc_month',    'challenge_participations', 'account_id, campaign_month'),
            ('idx_credit_contracts_acc',   'credit_contracts',         'account_id, status'),
            ('idx_inv_redemptions_acc',    'investment_redemptions',   'account_id, status'),
            ('idx_customer_assets_acc',    'customer_assets',          'account_id'),
            ('idx_user_devices_acc_rev',   'user_devices',             'account_id, revoked'),
            ('idx_scheduled_entries_acc',  'scheduled_entries',        'account_id, status, expected_date'),
            ('idx_transactions_acc',       'transactions',             'accountid'),
            ('idx_cards_acc',              'cards',                    'accountid'),
            ('idx_card_invoices_card_ref', 'card_invoices',            'card_id, reference_month'),
            ('idx_card_installments_card', 'card_installments',        'card_id, invoice_month'),
            ('idx_card_purchases_card',    'card_purchases',           'card_id'),
            ('idx_audit_logs_acc',         'audit_logs',               'accountid'),
            ('idx_transactions_e2e',       'transactions',             'end_to_end_id')
        ) AS t(index_name, table_name, columns_expr)
    LOOP
        SELECT array_length(string_to_array(idx.columns_expr, ','), 1)
          INTO expected_count;

        SELECT COUNT(*)
          INTO col_count
          FROM information_schema.columns c
         WHERE c.table_schema = current_schema()
           AND c.table_name = idx.table_name
           AND c.column_name IN (
               SELECT trim(col)
                 FROM unnest(string_to_array(idx.columns_expr, ',')) AS col
           );

        IF col_count = expected_count THEN
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS %I ON %I (%s)',
                idx.index_name, idx.table_name, idx.columns_expr
            );
        END IF;
    END LOOP;
END $$;