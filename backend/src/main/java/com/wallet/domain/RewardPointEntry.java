package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "reward_point_entries")
public class RewardPointEntry extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** CARD_PURCHASE | PIX | INVOICE_PAID | REDEEM */
    @Column(name = "source_type", nullable = false, length = 32)
    public String sourceType;

    @Column(name = "reference_id", length = 80)
    public String referenceId;

    @Column(nullable = false, length = 160)
    public String description;

    @Column(name = "card_last4", length = 8)
    public String cardLast4;

    @Column(name = "amount_brl", precision = 15, scale = 2)
    public BigDecimal amountBrl;

    /** Positivo = ganho | Negativo = resgate/transferência */
    @Column(nullable = false)
    public Integer points;

    @Column(name = "balance_after")
    public Integer balanceAfter;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}