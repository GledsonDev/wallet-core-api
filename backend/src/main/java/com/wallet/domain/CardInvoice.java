package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(
    name = "card_invoices",
    uniqueConstraints = @UniqueConstraint(columnNames = {"card_id", "reference_month"})
)
public class CardInvoice extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();
    
    @Column(name = "fine_charged", precision = 15, scale = 2)
    public BigDecimal fineCharged = BigDecimal.ZERO;

    @Column(name = "late_interest_charged", precision = 15, scale = 2)
    public BigDecimal lateInterestCharged = BigDecimal.ZERO;

    @Column(name = "iof_charged", precision = 15, scale = 2)
    public BigDecimal iofCharged = BigDecimal.ZERO;

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "card_id", nullable = false)
    public UUID cardId;

    /** Formato YYYY-MM */
    @Column(name = "reference_month", nullable = false, length = 7)
    public String referenceMonth;

    @Column(name = "closing_date")
    public LocalDate closingDate;

    @Column(name = "due_date")
    public LocalDate dueDate;

    @Column(name = "paid_amount", precision = 15, scale = 2)
    public BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(length = 20)
    public String status = "PAID";

    @Column(name = "paid_at")
    public Instant paidAt;

    @Column(name = "payment_transaction_id")
    public UUID paymentTransactionId;

    @Column(name = "total_billed", precision = 15, scale = 2)
    public BigDecimal totalBilled = BigDecimal.ZERO;

    @Column(name = "carried_balance", precision = 15, scale = 2)
    public BigDecimal carriedBalance = BigDecimal.ZERO;

    @Column(name = "interest_charged", precision = 15, scale = 2)
    public BigDecimal interestCharged = BigDecimal.ZERO;
}
