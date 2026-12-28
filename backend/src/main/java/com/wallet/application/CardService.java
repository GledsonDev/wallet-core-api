package com.wallet.application;

import com.wallet.application.CardTierCatalog.TierSpec;
import com.wallet.domain.*;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.security.CryptoUtils;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@ApplicationScoped
public class CardService {

    private static final int CLOSING_OFFSET_DAYS = 7;
    private static final int MAX_VIRTUAL_CARDS_PER_PHYSICAL = 10;
    private static final BigDecimal DRAGONPASS_FEE_USD = new BigDecimal("49.00");
    private final SecureRandom random = new SecureRandom();

    @Inject CryptoUtils cryptoUtils;
    @Inject InstitutionConfig institutionConfig;
    @Inject SecurityTokenService stokenService;

    public record RevealedCardDetails(
        String cvv,
        String cardNumber,
        String expirationDate,
        String holderName,
        boolean numberComplete,
        String virtualMode,
        Instant virtualExpiresAt
    ) {}

    private int computeClosingDayFromDue(int dueDay) {
        return LocalDate.now().withDayOfMonth(dueDay).minusDays(CLOSING_OFFSET_DAYS).getDayOfMonth();
    }

    private void validateDueDay(Integer dueDay, boolean required) {
        if (dueDay == null) {
            if (required) {
                throw new IllegalArgumentException("Escolha o dia de vencimento da fatura (entre 1 e 28).");
            }
            return;
        }
        if (dueDay < 1 || dueDay > 28) {
            throw new IllegalArgumentException("O dia de vencimento deve estar entre 1 e 28.");
        }
    }

    private String normalizeRewardProgram(String raw) {
        if (raw == null || raw.isBlank()) return "POINTS";
        String u = raw.trim().toUpperCase(Locale.ROOT);
        return ("CASHBACK".equals(u) || "INVESTBACK".equals(u)) ? u : "POINTS";
    }

    @Transactional
    public Card issuePhysicalCard(
        UUID accountId,
        String tier,
        String nickname,
        String cardFunction,
        Integer dueDay,
        BigDecimal creditLimit,
        String rewardProgram
    ) {
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }

        TierSpec spec = CardTierCatalog.resolve(tier);
        String normalizedFn = normalizeFunction(cardFunction);
        boolean needsCreditConfig = !"DEBIT".equalsIgnoreCase(normalizedFn);
        validateDueDay(dueDay, needsCreditConfig);

        BigDecimal preApproved = spec.preApprovedLimit();
        BigDecimal minLimit = CardTierCatalog.minimumSliderLimit(preApproved);
        BigDecimal resolvedLimit = BigDecimal.ZERO;

        if (needsCreditConfig) {
            if (creditLimit == null || creditLimit.compareTo(minLimit) < 0) {
                throw new IllegalArgumentException("O limite mínimo permitido é R$ " + minLimit + ".");
            }
            if (creditLimit.compareTo(preApproved) > 0) {
                throw new IllegalArgumentException(
                    "O limite solicitado excede o pré-aprovado para " + spec.label() + " (R$ " + preApproved + ")."
                );
            }
            resolvedLimit = creditLimit;
        }

        String pan = generateVisaPan(spec.bin6());
        String rawCvv = String.format("%03d", random.nextInt(1000));

        Card card = new Card();
        card.accountId = accountId;
        card.parentCardId = null;
        card.type = Card.CardType.PHYSICAL;
        card.status = Card.CardStatus.ACTIVE;
        card.expirationDate = LocalDate.now().plusYears(5);
        card.brand = "VISA";
        card.tier = spec.tier();
        card.issuerName = institutionConfig.legalName;
        card.isExternal = false;
        card.cardFunction = normalizedFn;
        card.rewardProgram = normalizeRewardProgram(rewardProgram);
        card.nickname = (nickname != null && !nickname.isBlank()) ? nickname.trim() : null;
        card.holderName = account.ownerName != null ? account.ownerName.toUpperCase(Locale.ROOT) : "TITULAR";
        card.cardNumberMasked = maskPan6Plus4(pan);
        card.encryptedNumber = cryptoUtils.encrypt(pan);
        card.encryptedCvv = cryptoUtils.encrypt(rawCvv);
        card.preApprovedLimit = preApproved;
        card.creditLimit = resolvedLimit;
        card.flexMultiplier = spec.flexMultiplier();
        card.monthlyInterestRate = spec.monthlyInterestRate();
        card.usedLimit = BigDecimal.ZERO;
        card.annualFee = spec.annualFee();
        card.dueDay = dueDay;
        card.closingDay = dueDay != null ? computeClosingDayFromDue(dueDay) : null;
        card.loungeQuotaAnnual = spec.loungeQuotaAnnual();
        card.loungeVisitsUsed = 0;
        card.loungeGuestsPerVisit = spec.loungeGuestsPerVisit();

        card.persist();
        new AuditLog(
            accountId,
            "CARD_ISSUED",
            "Físico " + spec.label() + " | Limite: R$ " + resolvedLimit
                + " | Programa: " + card.rewardProgram
                + (dueDay != null ? " | Venc. dia " + dueDay : "")
        ).persist();
        return card;
    }

    @Transactional
    public Card issueVirtualCard(
        UUID accountId,
        UUID parentCardId,
        String mode,
        String nickname,
        BigDecimal virtualLimit,
        String password,
        String stoken
    ) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        Card parent = findById(parentCardId);
        if (parent == null || !parent.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão físico vinculado não encontrado.");
        }
        if (Boolean.TRUE.equals(parent.isExternal) || parent.type != Card.CardType.PHYSICAL) {
            throw new IllegalArgumentException("Cartões virtuais só podem ser criados dentro de um cartão físico do Banco Samsung.");
        }
        if (parent.status != Card.CardStatus.ACTIVE) {
            throw new IllegalArgumentException("O cartão físico precisa estar ativo para emitir um virtual.");
        }

        // Expira virtuais 24h vencidos antes de contar o limite de 10
        expireOverdueTemporaryVirtuals(accountId, parentCardId);

        long activeVirtuals = Card.count(
            "accountId = ?1 and parentCardId = ?2 and status != ?3",
            accountId, parentCardId, Card.CardStatus.CANCELLED
        );
        if (activeVirtuals >= MAX_VIRTUAL_CARDS_PER_PHYSICAL) {
            throw new IllegalArgumentException(
                "Limite máximo atingido: você já possui " + MAX_VIRTUAL_CARDS_PER_PHYSICAL + " cartões virtuais vinculados a este físico."
            );
        }

        String normalizedMode = (mode != null && "TEMPORARY_24H".equalsIgnoreCase(mode.trim()))
            ? "TEMPORARY_24H"
            : "RECURRING";

        BigDecimal parentLimit = parent.creditLimit != null ? parent.creditLimit : BigDecimal.ZERO;
        BigDecimal resolvedVirtualLimit = BigDecimal.ZERO;
        if (!"DEBIT".equalsIgnoreCase(parent.cardFunction)) {
            BigDecimal minSlider = CardTierCatalog.minimumSliderLimit(parentLimit);
            resolvedVirtualLimit = (virtualLimit == null) ? parentLimit : virtualLimit;
            if (resolvedVirtualLimit.compareTo(minSlider) < 0) {
                throw new IllegalArgumentException("O limite do cartão virtual deve ser de pelo menos R$ " + minSlider + ".");
            }
            if (resolvedVirtualLimit.compareTo(parentLimit) > 0) {
                throw new IllegalArgumentException(
                    "O limite do virtual não pode exceder o limite total do cartão físico (R$ " + parentLimit + ")."
                );
            }
        }

        TierSpec spec = CardTierCatalog.resolve(parent.tier);
        String pan = generateVisaPan(spec.bin6());
        String rawCvv = String.format("%03d", random.nextInt(1000));

        Card v = new Card();
        v.accountId = accountId;
        v.parentCardId = parent.id;
        v.type = Card.CardType.VIRTUAL;
        v.virtualMode = normalizedMode;
        v.virtualExpiresAt = "TEMPORARY_24H".equals(normalizedMode)
            ? Instant.now().plusSeconds(86400)
            : null;
        v.status = Card.CardStatus.ACTIVE;
        v.expirationDate = "TEMPORARY_24H".equals(normalizedMode)
            ? LocalDate.now().plusDays(1)
            : LocalDate.now().plusYears(3);
        v.brand = parent.brand;
        v.tier = parent.tier;
        v.issuerName = parent.issuerName;
        v.isExternal = false;
        v.cardFunction = parent.cardFunction;
        v.rewardProgram = parent.rewardProgram;
        v.nickname = (nickname != null && !nickname.isBlank())
            ? nickname.trim()
            : ("TEMPORARY_24H".equals(normalizedMode) ? "Virtual 24h" : "Virtual Recorrente");
        v.holderName = parent.holderName;
        v.cardNumberMasked = maskPan6Plus4(pan);
        v.encryptedNumber = cryptoUtils.encrypt(pan);
        v.encryptedCvv = cryptoUtils.encrypt(rawCvv);
        v.preApprovedLimit = parentLimit;
        v.creditLimit = resolvedVirtualLimit;
        v.flexMultiplier = BigDecimal.ONE;
        v.monthlyInterestRate = parent.monthlyInterestRate;
        v.usedLimit = BigDecimal.ZERO;
        v.annualFee = BigDecimal.ZERO;
        v.dueDay = parent.dueDay;
        v.closingDay = parent.closingDay;
        v.persist();

        new AuditLog(
            accountId,
            "VIRTUAL_CARD_ISSUED",
            v.virtualMode + " | Limite: R$ " + v.creditLimit + " | Vinculado: " + parent.cardNumberMasked
        ).persist();
        return v;
    }

    @Transactional
    public void expireOverdueTemporaryVirtuals(UUID accountId, UUID parentCardId) {
        List<Card> list = Card.list(
            "accountId = ?1 and parentCardId = ?2 and virtualMode = 'TEMPORARY_24H' and status = ?3",
            accountId, parentCardId, Card.CardStatus.ACTIVE
        );
        Instant now = Instant.now();
        for (Card v : list) {
            if (v.virtualExpiresAt != null && now.isAfter(v.virtualExpiresAt)) {
                v.status = Card.CardStatus.CANCELLED;
                v.persist();
            }
        }
    }

    public List<Card> listVirtualsByParent(UUID accountId, UUID parentCardId) {
        return Card.find(
            "accountId = ?1 and parentCardId = ?2 and status != ?3 order by virtualMode asc, nickname asc",
            accountId, parentCardId, Card.CardStatus.CANCELLED
        ).list();
    }

    public List<Card> listPrimaryCardsByAccount(UUID accountId) {
        return Card.find("accountId = ?1 and parentCardId is null", accountId).list();
    }

    @Transactional
    public Card addExternalCard(
        UUID accountId,
        String issuerName,
        String brand,
        String cardFunction,
        String nickname,
        String holderName,
        String rawNumber,
        String expirationMmYy,
        String rawCvv,
        BigDecimal creditLimit,
        Integer dueDay
    ) {
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }
        if (issuerName == null || issuerName.isBlank()) {
            throw new IllegalArgumentException("Informe o banco emissor do cartão.");
        }

        String normalizedFn = normalizeFunction(cardFunction);
        validateDueDay(dueDay, false);

        if (creditLimit != null && creditLimit.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("O limite do cartão externo não pode ser negativo.");
        }

        String digits = rawNumber == null ? "" : rawNumber.replaceAll("\\D", "");
        if (digits.length() < 13 || digits.length() > 19) {
            throw new IllegalArgumentException("Informe um número de cartão fictício entre 13 e 19 dígitos.");
        }
        String cvvDigits = rawCvv == null ? "" : rawCvv.replaceAll("\\D", "");
        if (cvvDigits.length() < 3 || cvvDigits.length() > 4) {
            throw new IllegalArgumentException("Informe um CVV com 3 ou 4 dígitos.");
        }

        BigDecimal lim = creditLimit != null ? creditLimit : BigDecimal.ZERO;
        Card card = new Card();
        card.accountId = accountId;
        card.type = Card.CardType.PHYSICAL;
        card.status = Card.CardStatus.ACTIVE;
        card.isExternal = true;
        card.issuerName = issuerName.trim();
        card.brand = (brand != null && !brand.isBlank()) ? brand.trim().toUpperCase(Locale.ROOT) : "MASTERCARD";
        card.tier = "EXTERNAL";
        card.cardFunction = normalizedFn;
        card.nickname = (nickname != null && !nickname.isBlank()) ? nickname.trim() : null;
        card.holderName = (holderName != null && !holderName.isBlank())
            ? holderName.trim().toUpperCase(Locale.ROOT)
            : (account.ownerName != null ? account.ownerName.toUpperCase(Locale.ROOT) : "TITULAR");
        card.expirationDate = parseExpiration(expirationMmYy);
        card.cardNumberMasked = maskPan6Plus4(digits);
        card.encryptedNumber = cryptoUtils.encrypt(digits);
        card.encryptedCvv = cryptoUtils.encrypt(cvvDigits);
        card.preApprovedLimit = lim;
        card.creditLimit = lim;
        card.flexMultiplier = BigDecimal.ONE;
        card.monthlyInterestRate = new BigDecimal("0.1399");
        card.usedLimit = BigDecimal.ZERO;
        card.annualFee = BigDecimal.ZERO;
        card.dueDay = dueDay;
        card.closingDay = dueDay != null ? computeClosingDayFromDue(dueDay) : null;
        card.persist();

        new AuditLog(accountId, "EXTERNAL_CARD_ADDED", card.issuerName + " (" + card.brand + ") | " + card.cardNumberMasked).persist();
        return card;
    }


    public List<Card> listCardsByAccount(UUID accountId) {
        return Card.list("accountId", accountId);
    }

    public Card findById(UUID cardId) {
        return Card.findById(cardId);
    }

    @Transactional
    public Card updateBillingSettings(
        UUID accountId,
        UUID cardId,
        Integer dueDay,
        BigDecimal creditLimit
    ) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        if (card.status == Card.CardStatus.CANCELLED) {
            throw new IllegalArgumentException("Não é possível alterar um cartão cancelado.");
        }
        if (dueDay == null && creditLimit == null) {
            throw new IllegalArgumentException("Informe um novo vencimento ou novo limite.");
        }

        if (dueDay != null && card.parentCardId == null) {
            validateDueDay(dueDay, true);
            card.dueDay = dueDay;
            card.closingDay = computeClosingDayFromDue(dueDay);
            List<Card> virtuals = Card.list("parentCardId = ?1 and accountId = ?2", card.id, accountId);
            for (Card v : virtuals) {
                v.dueDay = dueDay;
                v.closingDay = card.closingDay;
                v.persist();
            }
        }

        if (creditLimit != null) {
            BigDecimal maxAllowed = card.parentCardId != null
                ? OptionalLimit(Card.findById(card.parentCardId))
                : (card.preApprovedLimit != null ? card.preApprovedLimit : CardTierCatalog.resolve(card.tier).preApprovedLimit());
            BigDecimal minAllowed = CardTierCatalog.minimumSliderLimit(maxAllowed);

            if (creditLimit.compareTo(minAllowed) < 0) {
                throw new IllegalArgumentException("O limite mínimo permitido é R$ " + minAllowed + ".");
            }
            if (!Boolean.TRUE.equals(card.isExternal) && creditLimit.compareTo(maxAllowed) > 0) {
                throw new IllegalArgumentException("O limite máximo permitido é R$ " + maxAllowed + ".");
            }
            BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
            if (creditLimit.compareTo(used) < 0) {
                throw new IllegalArgumentException("O limite não pode ser menor que o valor já utilizado (R$ " + used + ").");
            }
            card.creditLimit = creditLimit;
        }

        card.persist();
        new AuditLog(accountId, "CARD_BILLING_UPDATED", card.cardNumberMasked + " | Venc.: " + card.dueDay + " | Limite: R$ " + card.creditLimit).persist();
        return card;
    }

    private BigDecimal OptionalLimit(Card c) {
        return (c != null && c.creditLimit != null) ? c.creditLimit : BigDecimal.ZERO;
    }

    @Transactional
    public Card blockCard(UUID cardId, UUID accountId) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) throw new IllegalArgumentException("Cartão não encontrado.");
        card.status = Card.CardStatus.BLOCKED;
        card.persist();
        new AuditLog(accountId, "CARD_BLOCKED", "Cartão: " + card.cardNumberMasked).persist();
        return card;
    }

    @Transactional
    public Card unblockCard(UUID cardId, UUID accountId) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) throw new IllegalArgumentException("Cartão não encontrado.");
        if (card.status == Card.CardStatus.CANCELLED) throw new IllegalArgumentException("Cartão cancelado não pode ser desbloqueado.");
        if ("TEMPORARY_24H".equals(card.virtualMode) && card.virtualExpiresAt != null && Instant.now().isAfter(card.virtualExpiresAt)) {
            card.status = Card.CardStatus.CANCELLED;
            card.persist();
            throw new IllegalArgumentException("Este cartão temporário de 24h já expirou.");
        }
        card.status = Card.CardStatus.ACTIVE;
        card.persist();
        new AuditLog(accountId, "CARD_UNBLOCKED", "Cartão: " + card.cardNumberMasked).persist();
        return card;
    }

    @Transactional
    public void deleteCard(UUID cardId, UUID accountId) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) throw new IllegalArgumentException("Cartão não encontrado.");

        List<Card> virtuals = Card.list("parentCardId = ?1 and accountId = ?2", cardId, accountId);
        for (Card v : virtuals) {
            v.delete();
        }
        LoungePass.delete("cardId = ?1 and accountId = ?2", cardId, accountId);
        CardInstallment.delete("cardId = ?1 and accountId = ?2", cardId, accountId);
        CardPurchase.delete("cardId = ?1 and accountId = ?2", cardId, accountId);
        CardInvoice.delete("cardId = ?1 and accountId = ?2", cardId, accountId);
        String masked = card.cardNumberMasked;
        card.delete();
        new AuditLog(accountId, "CARD_REMOVED", "Cartão: " + masked).persist();
    }

    /**
     * Redução de limite a critério do banco (ex.: análise de risco ou atraso).
     * Permite reduzir abaixo do valor em uso, deixando o limite disponível negativo até amortização.
     */
    @Transactional
    public Card bankReduceLimit(UUID accountId, UUID cardId, BigDecimal newLimit, String reason) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        if (card.parentCardId != null) {
            throw new IllegalArgumentException("A redução de limite pelo banco se aplica ao cartão físico principal.");
        }
        if (newLimit == null || newLimit.compareTo(new BigDecimal("50.00")) < 0) {
            throw new IllegalArgumentException("O limite reduzido pelo banco deve ser de pelo menos R$ 50,00.");
        }

        card.preApprovedLimit = newLimit;
        card.creditLimit = newLimit;
        card.persist();

        // Ajusta virtuais que ficaram acima do novo limite físico
        List<Card> virtuals = Card.list("parentCardId = ?1 and accountId = ?2", card.id, accountId);
        for (Card v : virtuals) {
            if (v.creditLimit != null && v.creditLimit.compareTo(newLimit) > 0) {
                v.creditLimit = newLimit;
                v.preApprovedLimit = newLimit;
                v.persist();
            }
        }

        BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
        BigDecimal avail = newLimit.subtract(used);

        new AuditLog(
            accountId,
            "CARD_LIMIT_REDUCED_BY_BANK",
            card.cardNumberMasked + " | Novo limite: R$ " + newLimit
                + " | Disponível: R$ " + avail
                + (reason != null && !reason.isBlank() ? " | Motivo: " + reason.trim() : "")
        ).persist();

        return card;
    }

    @Transactional
    public RevealedCardDetails revealDetails(UUID cardId, UUID accountId, String rawPassword, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, rawPassword, stoken);

        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId) || card.status != Card.CardStatus.ACTIVE) {
            throw new IllegalArgumentException("Cartão inválido, bloqueado ou inativo.");
        }
        if ("TEMPORARY_24H".equals(card.virtualMode) && card.virtualExpiresAt != null && Instant.now().isAfter(card.virtualExpiresAt)) {
            card.status = Card.CardStatus.CANCELLED;
            card.persist();
            throw new IllegalArgumentException("Este cartão virtual temporário (24h) já expirou.");
        }
        if (card.encryptedCvv == null || card.encryptedCvv.isBlank()) {
            throw new IllegalArgumentException("Este cartão não possui CVV no formato atual. Remova-o e emita um novo.");
        }

        String decryptedCvv = cryptoUtils.decrypt(card.encryptedCvv);
        boolean allowFullPan = !Boolean.TRUE.equals(card.isExternal) && card.type == Card.CardType.VIRTUAL;
        String panToReturn = card.cardNumberMasked;
        boolean complete = false;
        if (allowFullPan && card.encryptedNumber != null && !card.encryptedNumber.isBlank()) {
            panToReturn = formatFullPan(cryptoUtils.decrypt(card.encryptedNumber));
            complete = true;
        }
        String exp = card.expirationDate != null
            ? String.format("%02d/%02d", card.expirationDate.getMonthValue(), card.expirationDate.getYear() % 100)
            : "—";

        new AuditLog(
            accountId,
            allowFullPan ? "CARD_VIRTUAL_DETAILS_REVEALED" : "CARD_CVV_REVEALED",
            "Cartão: " + card.cardNumberMasked
        ).persist();

        return new RevealedCardDetails(decryptedCvv, panToReturn, exp, card.holderName, complete, card.virtualMode, card.virtualExpiresAt);
    }

    @Transactional
    public LoungePass issueLoungePass(UUID accountId, UUID cardId, String airportCode, String loungeName, int guestsCount) {
        Card card = findById(cardId);
        if (card == null || !card.accountId.equals(accountId) || card.status != Card.CardStatus.ACTIVE) {
            throw new IllegalArgumentException("Cartão inválido ou inativo.");
        }
        if (Boolean.TRUE.equals(card.isExternal) || card.loungeQuotaAnnual == null) {
            throw new IllegalArgumentException("DragonPass disponível nos cartões físicos Platinum, Signature, Infinite e Infinite Private.");
        }
        int safeGuests = Math.max(0, Math.min(guestsCount, 5));
        int quota = card.loungeQuotaAnnual;
        int used = card.loungeVisitsUsed == null ? 0 : card.loungeVisitsUsed;
        int freeGuests = card.loungeGuestsPerVisit == null ? 0 : card.loungeGuestsPerVisit;

        boolean complimentary;
        BigDecimal feeUsd;
        if (quota == -1) {
            int extra = Math.max(0, safeGuests - freeGuests);
            complimentary = extra == 0;
            feeUsd = DRAGONPASS_FEE_USD.multiply(BigDecimal.valueOf(extra));
        } else if (quota > 0 && used < quota) {
            complimentary = safeGuests == 0;
            feeUsd = DRAGONPASS_FEE_USD.multiply(BigDecimal.valueOf(safeGuests));
        } else {
            complimentary = false;
            feeUsd = DRAGONPASS_FEE_USD.multiply(BigDecimal.valueOf(1 + safeGuests));
        }
        card.loungeVisitsUsed = used + 1;
        card.persist();

        String cleanAirport = (airportCode == null || airportCode.isBlank()) ? "GRU" : airportCode.trim().toUpperCase(Locale.ROOT);
        LoungePass pass = new LoungePass();
        pass.accountId = accountId;
        pass.cardId = cardId;
        pass.cardTier = card.tier;
        pass.airportCode = cleanAirport;
        pass.loungeName = (loungeName == null || loungeName.isBlank()) ? "Sala VIP " + cleanAirport : loungeName.trim();
        pass.guestsCount = safeGuests;
        pass.complimentary = complimentary;
        pass.feeUsd = feeUsd;
        pass.qrToken = "VAC-DP-" + cleanAirport + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        pass.status = "ACTIVE";
        pass.createdAt = Instant.now();
        pass.expiresAt = Instant.now().plusSeconds(86400);
        pass.persist();
        return pass;
    }

    public List<LoungePass> listLoungePasses(UUID accountId) {
        return LoungePass.find("accountId = ?1 order by createdAt desc", accountId).list();
    }

    @Transactional
    public void cancelLoungePass(UUID accountId, UUID passId) {
        LoungePass pass = LoungePass.findById(passId);
        if (pass == null || !pass.accountId.equals(accountId)) throw new IllegalArgumentException("Passe não encontrado.");
        Card card = Card.findById(pass.cardId);
        if (card != null && card.loungeVisitsUsed != null && card.loungeVisitsUsed > 0) {
            card.loungeVisitsUsed = card.loungeVisitsUsed - 1;
            card.persist();
        }
        pass.delete();
    }

    private String generateVisaPan(String bin6) {
        StringBuilder sb = new StringBuilder(16).append(bin6);
        for (int i = 0; i < 9; i++) sb.append(random.nextInt(10));
        String partial = sb.toString();
        int sum = 0;
        for (int i = 0; i < partial.length(); i++) {
            int d = partial.charAt(partial.length() - 1 - i) - '0';
            if (i % 2 == 0) { d *= 2; if (d > 9) d -= 9; }
            sum += d;
        }
        return partial + ((10 - (sum % 10)) % 10);
    }

    public String maskPan6Plus4(String digits) {
        if (digits == null || digits.length() < 10) return "**** **** **** ****";
        return digits.substring(0, 4) + " " + digits.substring(4, 6) + "** **** " + digits.substring(digits.length() - 4);
    }

    public String formatFullPan(String digits) {
        if (digits == null || digits.isBlank()) return "—";
        String d = digits.replaceAll("\\D", "");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length(); i++) {
            if (i > 0 && i % 4 == 0) sb.append(' ');
            sb.append(d.charAt(i));
        }
        return sb.toString();
    }

    private String normalizeFunction(String fn) {
        if (fn == null || fn.isBlank()) return "CREDIT";
        String u = fn.trim().toUpperCase(Locale.ROOT);
        return ("DEBIT".equals(u) || "MULTIPLE".equals(u)) ? u : "CREDIT";
    }

    private LocalDate parseExpiration(String raw) {
        if (raw == null || raw.isBlank()) return LocalDate.now().plusYears(4);
        String clean = raw.trim();
        if (clean.matches("\\d{2}/\\d{2}")) {
            return YearMonth.of(2000 + Integer.parseInt(clean.substring(3, 5)), Integer.parseInt(clean.substring(0, 2))).atEndOfMonth();
        }
        return LocalDate.parse(clean);
    }
}