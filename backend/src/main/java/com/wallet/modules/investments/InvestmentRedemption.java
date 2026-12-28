package com.wallet.modules.investments;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "investment_redemptions")
public class InvestmentRedemption extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "position_id")
    public UUID positionId;

    @Column(name = "product_code", nullable = false, length = 40)
    public String productCode;

    @Column(name = "product_name", nullable = false, length = 140)
    public String productName;

    @Column(name = "gross_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal grossAmount;

    @Column(name = "iof_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal iofAmount = BigDecimal.ZERO;

    @Column(name = "ir_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal irAmount = BigDecimal.ZERO;

    @Column(name = "net_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal netAmount;

    @Column(name = "liquidity_label", length = 60)
    public String liquidityLabel;

    @Column(name = "expected_settlement_date")
    public LocalDate expectedSettlementDate;

    /** PENDING_SETTLEMENT | SETTLED */
    @Column(nullable = false, length = 24)
    public String status = "PENDING_SETTLEMENT";

    @Column(name = "requested_at")
    public Instant requestedAt = Instant.now();

    @Column(name = "settled_at")
    public Instant settledAt;
}
