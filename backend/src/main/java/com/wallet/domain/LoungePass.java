package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "lounge_passes")
public class LoungePass extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(nullable = false)
    public UUID accountId;

    @Column(nullable = false)
    public UUID cardId;

    @Column(name = "card_tier", length = 24)
    public String cardTier;

    @Column(name = "airport_code", length = 8)
    public String airportCode;

    @Column(name = "lounge_name", length = 120)
    public String loungeName;

    @Column(name = "guests_count")
    public Integer guestsCount = 0;

    @Column(name = "qr_token", unique = true, length = 80)
    public String qrToken;

    public Boolean complimentary = false;

    @Column(name = "fee_usd", precision = 10, scale = 2)
    public BigDecimal feeUsd = BigDecimal.ZERO;

    @Column(length = 20)
    public String status = "ACTIVE";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "expires_at")
    public Instant expiresAt;
}