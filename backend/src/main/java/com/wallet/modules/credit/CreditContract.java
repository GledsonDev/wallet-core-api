package com.wallet.modules.credit;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "credit_contracts")
public class CreditContract extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "contract_number", length = 36)
    public String contractNumber;

    /** PERSONAL_LOAN | REAL_ESTATE | VEHICLE_FINANCING */
    @Column(name = "product_type", nullable = false, length = 32)
    public String productType;

    @Column(nullable = false, length = 120)
    public String title;

    @Column(name = "principal_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal principalAmount;

    @Column(name = "present_principal_balance", precision = 15, scale = 2)
    public BigDecimal presentPrincipalBalance;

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

    @Column(name = "iof_amount", precision = 15, scale = 2)
    public BigDecimal iofAmount = BigDecimal.ZERO;

    @Column(name = "cet_monthly", precision = 6, scale = 4)
    public BigDecimal cetMonthly;

    @Column(name = "cet_annual", precision = 8, scale = 4)
    public BigDecimal cetAnnual;

    @Column(name = "due_day")
    public Integer dueDay = 10;

    @Column(name = "first_due_date")
    public LocalDate firstDueDate;

    @Column(name = "last_due_date")
    public LocalDate lastDueDate;

    @Column(nullable = false)
    public Integer installments;

    @Column(name = "paid_installments", nullable = false)
    public Integer paidInstallments = 0;

    @Column(name = "anticipated_installments")
    public Integer anticipatedInstallments = 0;

    @Column(name = "installment_amount", nullable = false, precision = 15, scale = 2)
    public BigDecimal installmentAmount;

    @Column(name = "remaining_balance", nullable = false, precision = 15, scale = 2)
    public BigDecimal remainingBalance;

    @Column(name = "total_interest_saved", precision = 15, scale = 2)
    public BigDecimal totalInterestSaved = BigDecimal.ZERO;

    /** UNDER_ANALYSIS | ACTIVE | PAID_OFF | REJECTED */
    @Column(nullable = false, length = 20)
    public String status = "ACTIVE";

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
