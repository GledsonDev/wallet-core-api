package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "pix_charges")
public class PixCharge extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(unique = true, nullable = false, length = 35)
    public String txid;

    @Column(nullable = false)
    public UUID accountId;

    public BigDecimal amount;

    @Column(name = "info_pagador", length = 140)
    public String infoPagador;

    @Column(length = 160)
    public String location;

    @Column(name = "br_code", length = 512)
    public String brCode;

    @Enumerated(EnumType.STRING)
    public ChargeStatus status = ChargeStatus.ATIVA;

    @Column(name = "end_to_end_id", length = 32)
    public String endToEndId;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "expires_at")
    public Instant expiresAt;

    public enum ChargeStatus {
        ATIVA,
        CONCLUIDA,
        EXPIRADA
    }
}