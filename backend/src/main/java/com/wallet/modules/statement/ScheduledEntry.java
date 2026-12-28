package com.wallet.modules.statement;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "scheduled_entries")
public class ScheduledEntry extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** CREDIT | DEBIT */
    @Column(nullable = false, length = 12)
    public String type;

    /** SALARIO | JUROS | IOF | TARIFA | CREDITO_FUTURO | DEBITO_AUTOMATICO */
    @Column(nullable = false, length = 32)
    public String category;

    @Column(nullable = false, length = 180)
    public String description;

    @Column(nullable = false, precision = 15, scale = 2)
    public BigDecimal amount;

    @Column(name = "expected_date", nullable = false)
    public LocalDate expectedDate;

    /** SCHEDULED | SETTLED | CANCELLED */
    @Column(nullable = false, length = 20)
    public String status = "SCHEDULED";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
