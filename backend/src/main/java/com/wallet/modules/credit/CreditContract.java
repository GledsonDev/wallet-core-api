package com.wallet.modules.credit;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "credit_contracts")
public class CreditContract extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    /** PERSONAL_LOAN | REAL_ESTATE | VEHICLE_FINANCING */
    @Column(name = "product_type", nullable = false, length = 32)
    public String productType;

    @Column(nullable = false, length = 120)
    public String title;

    @Column(name = "principal_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal principalAmount;

    @Column(name = "asset_value", precision = 15, scale = 2)
    public BigDecimal assetValue;

    @Column(name = "down_payment", precision = 15, scale = 2)
    public BigDecimal downPayment;

    @Column(name = "amortization_system", length = 16)
    public String amortizationSystem = "PRICE";

    @Column(name = "declared_income", precision = 15, scale = 2)
    public BigDecimal declaredIncome;

    @Column(name = "occupation", length = 60)
    public String occupation;

    @Column(name = "proposal_summary", length = 320)
    public String proposalSummary;

    @Column(name = "analysis_stage", length = 60)
    public String analysisStage;

    @Column(name = "monthly_rate", nullable = false, precision = 6, scale = 4)
    public BigDecimal monthlyRate;

    @Column(nullable = false)
    public Integer installments;

    @Column(name = "paid_installments", nullable = false)
    public Integer paidInstallments = 0;

    @Column(name = "installment_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal installmentAmount;

    @Column(name = "remaining_balance", nullable = false, precision = 15, scale = 2)
    public BigDecimal remainingBalance;

    /** UNDER_ANALYSIS | ACTIVE | PAID_OFF | REJECTED */
    @Column(nullable = false, length = 20)
    public String status = "ACTIVE";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
