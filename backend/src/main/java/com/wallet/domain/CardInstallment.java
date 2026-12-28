package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "card_installments")
public class CardInstallment extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "card_last4", length = 8)
    public String cardLast4;

    @Column(name = "card_label", length = 40)
    public String cardLabel;

    @Column(name = "points_earned")
    public Integer pointsEarned = 0;
    
    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "card_id", nullable = false)
    public UUID cardId;

    @Column(name = "purchase_id", nullable = false)
    public UUID purchaseId;

    @Column(name = "merchant_name", nullable = false, length = 120)
    public String merchantName;

    @Column(length = 40)
    public String category = "COMPRAS";

    @Column(name = "installment_number", nullable = false)
    public Integer installmentNumber;

    @Column(name = "total_installments", nullable = false)
    public Integer totalInstallments;

    @Column(nullable = false, precision = 15, scale = 2)
    public BigDecimal amount;

    /** Formato YYYY-MM (ex.: 2026-12) */
    @Column(name = "invoice_month", nullable = false, length = 7)
    public String invoiceMonth;

    @Column(nullable = false)
    public Boolean paid = false;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    /** ONLINE | PHYSICAL */
    @Column(name = "channel", length = 16)
    public String channel = "PHYSICAL";

    @Column(name = "virtual_card_id")
    public UUID virtualCardId;
}
