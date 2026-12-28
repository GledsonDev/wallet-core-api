package com.wallet.modules.disputes;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "dispute_cases")
public class DisputeCase extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** PIX_MED | CARD_PURCHASE */
    @Column(name = "dispute_type", nullable = false, length = 24)
    public String disputeType;

    @Column(name = "reference_id", nullable = false)
    public UUID referenceId;

    @Column(nullable = false, length = 160)
    public String title;

    @Column(nullable = false, length = 280)
    public String reason;

    @Column(nullable = false, precision = 15, scale = 2)
    public BigDecimal amount;

    /** UNDER_REVIEW | APPROVED_REFUNDED | REJECTED */
    @Column(nullable = false, length = 24)
    public String status = "UNDER_REVIEW";

    @Column(name = "protocol_code", nullable = false, length = 32)
    public String protocolCode;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "resolved_at")
    public Instant resolvedAt;
}
