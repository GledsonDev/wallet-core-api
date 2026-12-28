package com.wallet.modules.investments;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "investment_positions")
public class InvestmentPosition extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** FIXED_INCOME | VARIABLE_INCOME | MULTIMARKET_INVESTBACK | CDB_CREDIT_LIMIT */
    @Column(name = "asset_class", nullable = false, length = 32)
    public String assetClass;

    @Column(name = "product_code", nullable = false, length = 40)
    public String productCode;

    @Column(name = "product_name", nullable = false, length = 120)
    public String productName;

    @Column(name = "invested_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal investedAmount = BigDecimal.ZERO;

    @Column(name = "current_value", nullable = false, precision = 15, scale = 2)
    public BigDecimal currentValue = BigDecimal.ZERO;

    /** Taxa anual estimada (ex.: 0.1325 = 13,25% a.a.) */
    @Column(name = "annual_yield_rate", precision = 6, scale = 4)
    public BigDecimal annualYieldRate = new BigDecimal("0.1150");

    /** Vinculado apenas quando assetClass = CDB_CREDIT_LIMIT */
    @Column(name = "linked_card_id")
    public UUID linkedCardId;

    /** Bônus concedido (0.00 para 1:1, ou 0.10 a 0.50 para bom pagador) */
    @Column(name = "credit_bonus_rate", precision = 5, scale = 4)
    public BigDecimal creditBonusRate = BigDecimal.ZERO;

    @Column(name = "granted_limit_amount", precision = 15, scale = 2)
    public BigDecimal grantedLimitAmount = BigDecimal.ZERO;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "updated_at")
    public Instant updatedAt = Instant.now();
}
