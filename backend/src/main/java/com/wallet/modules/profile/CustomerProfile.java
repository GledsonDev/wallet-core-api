package com.wallet.modules.profile;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "customer_profiles")
public class CustomerProfile extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false, unique = true)
    public UUID accountId;

    @Column(name = "branch_number", nullable = false, length = 10)
    public String branchNumber = "0001";

    @Column(name = "account_number", nullable = false, length = 24)
    public String accountNumber;

    @Column(length = 140)
    public String email;

    @Column(length = 30)
    public String phone;

    @Column(name = "birth_date")
    public LocalDate birthDate;

    @Column(name = "marital_status", length = 40)
    public String maritalStatus;

    @Column(length = 16)
    public String cep;

    @Column(length = 140)
    public String street;

    @Column(name = "address_number", length = 24)
    public String addressNumber;

    @Column(length = 80)
    public String complement;

    @Column(length = 80)
    public String neighborhood;

    @Column(length = 80)
    public String city;

    @Column(name = "state_code", length = 4)
    public String stateCode;

    @Column(name = "monthly_income", precision = 15, scale = 2)
    public BigDecimal monthlyIncome;

    @Column(length = 100)
    public String occupation;

    @Column(name = "education_level", length = 80)
    public String educationLevel;

    @Column(name = "scr_authorized", nullable = false)
    public Boolean scrAuthorized = false;

    @Column(name = "scr_authorized_at")
    public Instant scrAuthorizedAt;

    @Column(name = "sicor_authorized", nullable = false)
    public Boolean sicorAuthorized = false;

    @Column(name = "sicor_authorized_at")
    public Instant sicorAuthorizedAt;

    @Column(name = "transaction_password_hash", length = 120)
    public String transactionPasswordHash;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "updated_at")
    public Instant updatedAt = Instant.now();
}
