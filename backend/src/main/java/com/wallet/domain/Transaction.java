package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "transactions")
public class Transaction extends PanacheEntityBase {

    @Id
    public UUID id;

    public UUID accountId;

    public BigDecimal amount;

    public String type; // DEBIT ou CREDIT

    public String status; // PENDING, COMPLETED, FAILED

    public String idempotencyKey;

    public Instant createdAt;

    @Column(name = "end_to_end_id", length = 32)
    public String endToEndId;

    @Column(length = 35)
    public String txid;

    @Column(name = "info_pagador", length = 140)
    public String infoPagador;

    @Column(name = "pix_key_type", length = 10)
    public String pixKeyType;

    @Column(name = "counterparty_name", length = 120)
    public String counterpartyName;

    @Column(name = "counterparty_document_masked", length = 32)
    public String counterpartyDocumentMasked;

    @Column(name = "counterparty_ispb", length = 8)
    public String counterpartyIspb;

    @Column(name = "counterparty_branch", length = 10)
    public String counterpartyBranch;

    @Column(name = "counterparty_account", length = 20)
    public String counterpartyAccount;

    public Transaction() {
    }

    public Transaction(UUID accountId, BigDecimal amount, String type, String idempotencyKey) {
        this.id = UUID.randomUUID();
        this.accountId = accountId;
        this.amount = amount;
        this.type = type;
        this.status = "PENDING";
        this.idempotencyKey = idempotencyKey;
        this.createdAt = Instant.now();
    }
}
