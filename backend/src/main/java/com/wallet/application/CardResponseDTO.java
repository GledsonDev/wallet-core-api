package com.wallet.application;

import com.wallet.domain.Card;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CardResponseDTO(
    UUID id,
    UUID accountId,
    UUID parentCardId,
    String virtualMode,
    Instant virtualExpiresAt,
    String cardNumberMasked,
    String type,
    String status,
    LocalDate expirationDate,
    String brand,
    String tier,
    String nickname,
    String issuerName,
    boolean external,
    String cardFunction,
    String holderName,
    String rewardProgram,
    BigDecimal preApprovedLimit,
    BigDecimal creditLimit,
    BigDecimal minSliderLimit,
    BigDecimal flexMultiplier,
    BigDecimal effectiveMaxLimit,
    BigDecimal monthlyInterestRate,
    BigDecimal usedLimit,
    BigDecimal availableLimit,
    BigDecimal annualFee,
    Integer dueDay,
    Integer closingDay,
    boolean loungeEligible,
    Integer loungeQuotaAnnual,
    int loungeVisitsUsed,
    int loungeGuestsPerVisit
) {
    public static CardResponseDTO from(Card c) {
        boolean isExt = Boolean.TRUE.equals(c.isExternal);
        CardTierCatalog.TierSpec spec = CardTierCatalog.resolve(c.tier);

        BigDecimal limit = c.creditLimit != null ? c.creditLimit : BigDecimal.ZERO;
        BigDecimal used = c.usedLimit != null ? c.usedLimit : BigDecimal.ZERO;
        BigDecimal avail = limit.subtract(used).max(BigDecimal.ZERO);
        BigDecimal preApproved = c.preApprovedLimit != null ? c.preApprovedLimit
            : (isExt ? limit : spec.preApprovedLimit());
        BigDecimal mult = c.flexMultiplier != null ? c.flexMultiplier
            : (isExt ? BigDecimal.ONE : spec.flexMultiplier());
        BigDecimal effectiveMax = limit.multiply(mult);
        BigDecimal interest = c.monthlyInterestRate != null ? c.monthlyInterestRate
            : spec.monthlyInterestRate();
        BigDecimal minSlider = CardTierCatalog.minimumSliderLimit(preApproved);
        boolean eligible = !isExt && c.type == Card.CardType.PHYSICAL && c.loungeQuotaAnnual != null;

        return new CardResponseDTO(
            c.id,
            c.accountId,
            c.parentCardId,
            c.virtualMode,
            c.virtualExpiresAt,
            c.cardNumberMasked,
            c.type != null ? c.type.name() : "PHYSICAL",
            c.status != null ? c.status.name() : "ACTIVE",
            c.expirationDate,
            c.brand != null ? c.brand : "VISA",
            c.tier != null ? c.tier : (isExt ? "EXTERNAL" : "PLATINUM"),
            c.nickname,
            c.issuerName != null ? c.issuerName : "Banco Samsung Brasil S.A.",
            isExt,
            c.cardFunction != null ? c.cardFunction : "CREDIT",
            c.holderName,
            c.rewardProgram != null ? c.rewardProgram : "POINTS",
            preApproved,
            limit,
            minSlider,
            mult,
            effectiveMax,
            interest,
            used,
            avail,
            c.annualFee != null ? c.annualFee : BigDecimal.ZERO,
            c.dueDay,
            c.closingDay,
            eligible,
            c.loungeQuotaAnnual,
            c.loungeVisitsUsed == null ? 0 : c.loungeVisitsUsed,
            c.loungeGuestsPerVisit == null ? 0 : c.loungeGuestsPerVisit
        );
    }
}