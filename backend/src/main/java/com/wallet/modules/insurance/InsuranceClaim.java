package com.wallet.modules.insurance;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "insurance_claims")
public class InsuranceClaim extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "policy_id", nullable = false)
    public UUID policyId;

    @Column(name = "policy_number", length = 40)
    public String policyNumber;

    @Column(name = "protocol_number", nullable = false, length = 40)
    public String protocolNumber;

    @Column(name = "incident_type", nullable = false, length = 80)
    public String incidentType;

    @Column(name = "incident_date")
    public LocalDate incidentDate;

    @Column(nullable = false, length = 400)
    public String description;

    @Column(name = "required_documents", length = 400)
    public String requiredDocuments;

    /** OPENED | IN_ANALYSIS | APPROVED */
    @Column(nullable = false, length = 24)
    public String status = "OPENED";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
