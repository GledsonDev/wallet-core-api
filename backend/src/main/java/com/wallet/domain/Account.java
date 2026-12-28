package com.wallet.domain;

import com.wallet.infrastructure.security.EncryptedStringConverter;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "accounts")
public class Account extends PanacheEntityBase {

    @Id
    @GeneratedValue
    public UUID id;

    @Column(nullable = false)
    public String ownerName;

    @Convert(converter = EncryptedStringConverter.class)
    @Column(nullable = false, unique = true)
    public String documentCpf;

    @Column(nullable = false)
    public String passwordHash;

    @Column(nullable = false)
    public BigDecimal balance = BigDecimal.ZERO;

    @Column(name = "blocked_balance", precision = 15, scale = 2)
    public BigDecimal blockedBalance = BigDecimal.ZERO;

    @Column(name = "overdraft_limit", precision = 15, scale = 2)
    public BigDecimal overdraftLimit = new BigDecimal("1000.00");

    @Column(name = "overdraft_used", precision = 15, scale = 2)
    public BigDecimal overdraftUsed = BigDecimal.ZERO;

    @Column(name = "overdraft_enabled")
    public Boolean overdraftEnabled = false;

    @Column(name = "overdraft_pre_approved", precision = 15, scale = 2)
    public BigDecimal overdraftPreApproved = new BigDecimal("3000.00");

    @Column(name = "days_overdue")
    public Integer daysOverdue = 0;

    @Column(name = "investor_profile", length = 24)
    public String investorProfile;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    public AccountStatus status = AccountStatus.ACTIVE;

    public String email;

    public String phone;

    @Column(length = 220)
    public String address;

    @Column(name = "rewards_points")
    public Integer rewardsPoints = 0;

    @Column(name = "closed_at")
    public Instant closedAt;

    @Column(name = "close_reason", length = 240)
    public String closeReason;

    public enum AccountStatus {
        ACTIVE, BLOCKED_SUSPICIOUS, CLOSED
    }

    public Account() {
    }

    public Account(String ownerName, String documentCpf, String passwordHash) {
        this.id = UUID.randomUUID();
        this.ownerName = ownerName;
        this.documentCpf = documentCpf;
        this.passwordHash = passwordHash;
        this.balance = BigDecimal.ZERO;
        this.status = AccountStatus.ACTIVE;
    }
}
