package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "card_purchases")
public class CardPurchase extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "card_last4", length = 8)
    public String cardLast4;

    /** Físico | Virtual Recorrente | Virtual 24h */
    @Column(name = "card_label", length = 40)
    public String cardLabel;

    @Column(name = "points_earned")
    public Integer pointsEarned = 0;

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "card_id", nullable = false)
    public UUID cardId;

    @Column(name = "merchant_name", nullable = false, length = 120)
    public String merchantName;

    @Column(length = 40)
    public String category = "COMPRAS";

    @Column(name = "total_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal totalAmount;

    @Column(nullable = false)
    public Integer installments = 1;

    @Column(name = "installment_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal installmentAmount;

    @Column(name = "first_invoice_month", length = 7)
    public String firstInvoiceMonth;

    @Column(name = "reference_id", length = 80)
    public String referenceId;

    @Column(length = 20)
    public String status = "POSTED";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    /** ONLINE | PHYSICAL */
    @Column(name = "channel", length = 16)
    public String channel = "PHYSICAL";

    @Column(name = "virtual_card_id")
    public UUID virtualCardId;

    @Column(name = "disputed")
    public Boolean disputed = false;
}
