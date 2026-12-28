package com.wallet.domain;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "cards")
public class Card extends PanacheEntityBase {
    @Id
    public UUID id = UUID.randomUUID();

    public UUID accountId;

    @Column(name = "card_number_masked", length = 32)
    public String cardNumberMasked;

    @Column(name = "encrypted_number", length = 512)
    public String encryptedNumber;

    @Column(name = "encrypted_cvv", length = 256)
    public String encryptedCvv;

    @Enumerated(EnumType.STRING)
    public CardType type = CardType.VIRTUAL;

    @Enumerated(EnumType.STRING)
    public CardStatus status = CardStatus.ACTIVE;

    public LocalDate expirationDate;

    @Column(length = 24)
    public String brand = "VISA";

    @Column(length = 24)
    public String tier = "PLATINUM";

    @Column(length = 60)
    public String nickname;

    @Column(name = "issuer_name", length = 80)
    public String issuerName;

    @Column(name = "is_external")
    public Boolean isExternal = false;

    @Column(name = "card_function", length = 20)
    public String cardFunction = "CREDIT";

    @Column(name = "holder_name", length = 80)
    public String holderName;

    @Column(name = "credit_limit", precision = 15, scale = 2)
    public BigDecimal creditLimit;

    @Column(name = "used_limit", precision = 15, scale = 2)
    public BigDecimal usedLimit = BigDecimal.ZERO;

    @Column(name = "annual_fee", precision = 10, scale = 2)
    public BigDecimal annualFee = BigDecimal.ZERO;

    /** null = não elegível | 0 = pago por visita | >0 = visitas grátis/ano | -1 = ilimitado */
    @Column(name = "lounge_quota_annual")
    public Integer loungeQuotaAnnual;

    @Column(name = "lounge_visits_used")
    public Integer loungeVisitsUsed = 0;

    @Column(name = "lounge_guests_per_visit")
    public Integer loungeGuestsPerVisit = 0;

    @Column(name = "closing_day")
    public Integer closingDay;

    @Column(name = "due_day")
    public Integer dueDay;

    @Column(name = "parent_card_id")
    public UUID parentCardId;

    /** TEMPORARY_24H | RECURRING | null (físico ou externo) */
    @Column(name = "virtual_mode", length = 20)
    public String virtualMode;

    @Column(name = "virtual_expires_at")
    public Instant virtualExpiresAt;

    /** POINTS | CASHBACK | INVESTBACK */
    @Column(name = "reward_program", length = 20)
    public String rewardProgram = "POINTS";

    @Column(name = "pre_approved_limit", precision = 15, scale = 2)
    public BigDecimal preApprovedLimit;

    @Column(name = "flex_multiplier", precision = 5, scale = 2)
    public BigDecimal flexMultiplier = BigDecimal.ONE;

    @Column(name = "monthly_interest_rate", precision = 6, scale = 4)
    public BigDecimal monthlyInterestRate;

    @Column(name = "delivery_status", length = 24)
    public String deliveryStatus = "ACTIVATED";

    @Column(name = "tracking_code", length = 40)
    public String trackingCode;

    @Column(name = "delivery_address", length = 240)
    public String deliveryAddress;

    public enum CardType { VIRTUAL, PHYSICAL }
    public enum CardStatus { ACTIVE, BLOCKED, CANCELLED }
}
