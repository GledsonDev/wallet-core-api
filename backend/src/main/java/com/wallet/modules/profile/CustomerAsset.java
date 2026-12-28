package com.wallet.modules.profile;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "customer_assets")
public class CustomerAsset extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** REAL_ESTATE | VEHICLE | FINANCIAL | COMPANY | OTHER */
    @Column(name = "asset_type", nullable = false, length = 32)
    public String assetType;

    @Column(nullable = false, length = 160)
    public String description;

    @Column(name = "estimated_value", nullable = false, precision = 15, scale = 2)
    public BigDecimal estimatedValue;

    @Column(name = "details", length = 180)
    public String details;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
