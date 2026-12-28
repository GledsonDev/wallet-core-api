package com.wallet.modules.insurance;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "insurance_policies")
public class InsurancePolicy extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** HOME | GALAXY_CARE | LIFE | CARD_PROTECTION */
    @Column(name = "policy_type", nullable = false, length = 32)
    public String policyType;

    /** ESSENCIAL | PLUS | COMPLETO */
    @Column(name = "plan_tier", length = 24)
    public String planTier = "ESSENCIAL";

    @Column(name = "policy_number", length = 40)
    public String policyNumber;

    @Column(name = "susep_process", length = 40)
    public String susepProcess;

    @Column(name = "insurer_name", length = 120)
    public String insurerName = "Samsung Seguros Brasil S.A. · CNPJ 99.845.901/0001-96";

    @Column(nullable = false, length = 140)
    public String title;

    @Column(name = "monthly_premium", nullable = false, precision = 15, scale = 2)
    public BigDecimal monthlyPremium;

    @Column(name = "coverage_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal coverageAmount;

    @Column(name = "deductible_info", length = 220)
    public String deductibleInfo;

    @Column(name = "grace_period_days")
    public Integer gracePeriodDays = 0;

    @Column(name = "insured_summary", length = 300)
    public String insuredSummary;

    @Column(name = "coverages_text", length = 600)
    public String coveragesText;

    @Column(name = "assistance_phone", length = 100)
    public String assistancePhone = "0800 999 2424 (Sinistros e Assistência 24h)";

    @Column(name = "start_date")
    public LocalDate startDate;

    @Column(name = "end_date")
    public LocalDate endDate;

    @Column(nullable = false, length = 20)
    public String status = "ACTIVE";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
