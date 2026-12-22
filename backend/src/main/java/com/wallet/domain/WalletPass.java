package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "wallet_passes")
public class WalletPass extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(nullable = false)
    public UUID accountId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    public PassCategory category;

    @Column(nullable = false, length = 100)
    public String title;

    @Column(length = 80)
    public String provider;

    @Column(name = "code_value", length = 512)
    public String codeValue;

    @Column(name = "display_code_masked", length = 80)
    public String displayCodeMasked;

    @Column(length = 140)
    public String subtitle;

    @Column(name = "balance_or_points", precision = 15, scale = 2)
    public BigDecimal balanceOrPoints;

    @Column(name = "expires_at", length = 32)
    public String expiresAt;

    @Column(name = "accent_color", length = 16)
    public String accentColor = "#1428A0";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    public enum PassCategory {
        TRANSPORT,
        COUPON,
        LOYALTY,
        DIGITAL_ID,
        BOARDING_PASS
    }
}