package com.wallet.application;

import com.wallet.application.CardTierCatalog.TierSpec;
import com.wallet.domain.*;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils.AdjustedDueDate;
import com.wallet.infrastructure.security.SecurityTokenService;
import com.wallet.modules.investments.InvestmentService;
import com.wallet.modules.statement.StatementExtrasController;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;

@ApplicationScoped
public class CardBillingService {

    public static final int CLOSING_OFFSET_DAYS = 7;
    private static final BigDecimal USD_FX_SANDBOX = new BigDecimal("5.50");
    private static final BigDecimal MINIMUM_PAYMENT_RATE = new BigDecimal("0.15");
    private static final BigDecimal LATE_FINE_RATE = new BigDecimal("0.02");
    private static final BigDecimal LATE_MORA_RATE = new BigDecimal("0.01");
    private static final BigDecimal IOF_FIXED_RATE = new BigDecimal("0.0038");
    private static final BigDecimal IOF_DAILY_30D = new BigDecimal("0.00246");

    @Inject BrazilianBusinessDayUtils businessDayUtils;
    @Inject CardService cardService;
    @Inject SecurityTokenService stokenService;
    @Inject InvestmentService investmentService;

    public record InstallmentDTO(
        UUID id, UUID purchaseId, UUID virtualCardId,
        String cardLast4, String cardLabel,
        String merchantName, String category, String channel,
        int installmentNumber, int totalInstallments,
        BigDecimal amount, String invoiceMonth,
        int pointsEarned, boolean paid, Instant createdAt
    ) {}

    public record PurchaseDTO(
        UUID id, UUID virtualCardId,
        String cardLast4, String cardLabel,
        String merchantName, String category, String channel,
        BigDecimal totalAmount, int installments, BigDecimal installmentAmount,
        String firstInvoiceMonth, int pointsEarned,
        boolean disputed, String status, Instant createdAt
    ) {}

    public record InvoiceDTO(
        String referenceMonth, LocalDate closingDate, LocalDate nextClosingDate,
        LocalDate bestPurchaseDate, LocalDate originalDueDate, LocalDate dueDate,
        boolean dueDateAdjusted, String dueDateAdjustmentReason,
        String status,
        boolean overdue,
        boolean pastDueDate,
        BigDecimal totalAmount, BigDecimal paidAmount,
        BigDecimal remainingAmount, BigDecimal minimumPayment,
        BigDecimal monthlyInterestRate, BigDecimal interestCharged,
        BigDecimal fineCharged, BigDecimal lateInterestCharged, BigDecimal iofCharged,
        int totalPointsEarned,
        String pixCopyPaste,
        String boletoLinhaDigitavel,
        String boletoBarcode,
        String nossoNumero,
        boolean canPay, Instant paidAt, UUID paymentTransactionId, List<InstallmentDTO> items
    ) {}

    public record ClosableInvoiceOption(
        String referenceMonth,
        String status,
        BigDecimal totalAmount,
        LocalDate dueDate
    ) {}

    public record CardDetailsDTO(
        CardResponseDTO card,
        String holderAddress,
        List<CardResponseDTO> virtualCards,
        int virtualCardsCount,
        int maxVirtualCards,
        boolean billingConfigured,
        Integer dueDay,
        Integer closingDay,
        String currentInvoiceMonth,
        BigDecimal currentInvoiceTotal,
        BigDecimal futureTotal,
        BigDecimal paidTotal,
        InvoiceDTO closedInvoice,
        InvoiceDTO openInvoice,
        InvoiceDTO currentInvoice,
        List<InvoiceDTO> futureInvoices,
        List<InvoiceDTO> paidInvoices,
        List<PurchaseDTO> purchases,
        List<ClosableInvoiceOption> closableInvoices
    ) {}

    public record PayInvoiceResult(
        String referenceMonth, String paymentMode, boolean overdueWarning,
        BigDecimal paidAmount, BigDecimal remainingInvoiceBalance,
        BigDecimal interestProjected, BigDecimal fineProjected,
        BigDecimal lateMoraProjected, BigDecimal iofProjected,
        BigDecimal remainingAccountBalance, BigDecimal availableLimit,
        UUID transactionId, String message
    ) {}

    public record FeeWaiverCriterion(
        String type, String label, BigDecimal currentValue,
        BigDecimal targetValue, BigDecimal remainingValue,
        int progressPercent, boolean achieved
    ) {}

    public record FeeWaiverStatusDTO(
        String tier, String tierLabel, BigDecimal annualFee,
        boolean naturallyFree, boolean waived,
        String summary, List<FeeWaiverCriterion> criteria
    ) {}

    private LocalDate nominalDueDateFor(YearMonth month, int dueDay) {
        return month.atDay(Math.min(dueDay, month.lengthOfMonth()));
    }

    private LocalDate closingDateFor(YearMonth month, int dueDay) {
        return nominalDueDateFor(month, dueDay).minusDays(CLOSING_OFFSET_DAYS);
    }

    public YearMonth currentOpenMonth(int dueDay) {
        LocalDate today = LocalDate.now();
        YearMonth base = YearMonth.from(today);
        for (int delta = 0; delta <= 2; delta++) {
            YearMonth candidate = base.plusMonths(delta);
            if (today.isBefore(closingDateFor(candidate, dueDay))) return candidate;
        }
        return base.plusMonths(2);
    }

    private String extractLast4(String masked) {
        if (masked == null) return "0000";
        String digits = masked.replaceAll("\\D", "");
        return digits.length() >= 4 ? digits.substring(digits.length() - 4) : "0000";
    }

    private String resolveCardLabel(Card usedCard) {
        if (usedCard.parentCardId == null) {
            return Boolean.TRUE.equals(usedCard.isExternal) ? "Cartão Externo" : "Cartão Físico";
        }
        return "TEMPORARY_24H".equalsIgnoreCase(usedCard.virtualMode)
            ? "Virtual Temporário 24h"
            : "Virtual Recorrente";
    }

    private String emvField(String id, String value) {
        return id + String.format("%02d", value.length()) + value;
    }

    private String crc16Ccitt(String input) {
        int crc = 0xFFFF;
        for (byte b : input.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                crc = (crc & 0x8000) != 0 ? ((crc << 1) ^ 0x1021) : (crc << 1);
                crc &= 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }

    private String buildInvoicePixCopyPaste(Card card, String monthKey, BigDecimal amount) {
        String txid = ("FAT" + extractLast4(card.cardNumberMasked) + monthKey.replace("-", "")).toUpperCase(Locale.ROOT);
        String gui = emvField("00", "br.gov.bcb.pix");
        String url = emvField("25", "sandbox.pix.samsungwallet.local/fat/" + txid);
        String merchantAccount = emvField("26", gui + url);
        String amtStr = amount.setScale(2, RoundingMode.HALF_UP).toPlainString();
        String payload = emvField("00", "01")
            + emvField("01", "12")
            + merchantAccount
            + emvField("52", "0000")
            + emvField("53", "986")
            + (amount.compareTo(BigDecimal.ZERO) > 0 ? emvField("54", amtStr) : "")
            + emvField("58", "BR")
            + emvField("59", "BANCO SAMSUNG BRASIL SA")
            + emvField("60", "SAO PAULO")
            + emvField("62", emvField("05", txid))
            + "6304";
        return payload + crc16Ccitt(payload);
    }

    private String[] buildBoletoData(Card card, String monthKey, LocalDate dueDate, BigDecimal amount) {
        String last4 = extractLast4(card.cardNumberMasked);
        String ymDigits = monthKey.replace("-", "");
        String nossoNum = "999" + ymDigits.substring(2) + last4;
        long factor = Math.max(1000, ChronoUnit.DAYS.between(LocalDate.of(2025, 2, 22), dueDate) + 1000);
        String factorStr = String.format("%04d", factor % 10000);
        long cents = amount.multiply(BigDecimal.valueOf(100)).setScale(0, RoundingMode.HALF_UP).longValue();
        String valStr = String.format("%010d", Math.max(0, cents));
        String freeField = String.format("%-25s", "00010" + nossoNum + "0000000000").replace(' ', '0').substring(0, 25);
        String barcode43 = "9999" + factorStr + valStr + freeField;
        int dv = 11 - (barcode43.chars().map(c -> c - '0').sum() % 9);
        if (dv <= 0 || dv > 9) dv = 1;
        String barcode44 = barcode43.substring(0, 4) + dv + barcode43.substring(4);

        String c1 = "9999" + freeField.substring(0, 5);
        String c2 = freeField.substring(5, 15);
        String c3 = freeField.substring(15, 25);
        String linha = c1.substring(0, 5) + "." + c1.substring(5) + "0 "
            + c2.substring(0, 5) + "." + c2.substring(5) + "1 "
            + c3.substring(0, 5) + "." + c3.substring(5) + "2 "
            + dv + " " + factorStr + valStr;
        return new String[] { linha, barcode44, nossoNum };
    }

    @Transactional
    public CardPurchase createPurchase(
        UUID accountId,
        UUID cardId,
        String merchantName,
        String category,
        String channel,
        BigDecimal totalAmount,
        int installments,
        String password,
        String stoken
    ) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        Card usedCard = Card.findById(cardId);
        if (usedCard == null || !usedCard.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        if (usedCard.status != Card.CardStatus.ACTIVE) {
            throw new IllegalArgumentException("Cartão bloqueado, expirado ou cancelado.");
        }
        if ("TEMPORARY_24H".equals(usedCard.virtualMode) && usedCard.virtualExpiresAt != null
            && Instant.now().isAfter(usedCard.virtualExpiresAt)) {
            usedCard.status = Card.CardStatus.CANCELLED;
            usedCard.persist();
            throw new IllegalArgumentException("Cartão virtual temporário (24h) expirado.");
        }

        Card billingCard = usedCard.parentCardId != null ? Card.findById(usedCard.parentCardId) : usedCard;
        if (billingCard == null || billingCard.status != Card.CardStatus.ACTIVE) {
            throw new IllegalArgumentException("O cartão físico vinculado está bloqueado ou inativo.");
        }
        if ("DEBIT".equalsIgnoreCase(billingCard.cardFunction)) {
            throw new IllegalArgumentException("Compras parceladas exigem função Crédito ou Múltiplo.");
        }
        if (billingCard.dueDay == null || billingCard.creditLimit == null || billingCard.creditLimit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Configure o vencimento e o limite do cartão físico antes de comprar.");
        }
        if (merchantName == null || merchantName.isBlank()) {
            throw new IllegalArgumentException("Informe o estabelecimento.");
        }
        if (totalAmount == null || totalAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("O valor da compra deve ser maior que zero.");
        }

        BigDecimal rounded = totalAmount.setScale(2, RoundingMode.HALF_UP);
        int safeInstallments = Math.max(1, Math.min(installments, 12));
        String cleanChannel = (channel != null && "ONLINE".equalsIgnoreCase(channel.trim()))
            ? "ONLINE"
            : (usedCard.type == Card.CardType.VIRTUAL ? "ONLINE" : "PHYSICAL");

        if (usedCard.parentCardId != null) {
            BigDecimal vUsed = usedCard.usedLimit != null ? usedCard.usedLimit : BigDecimal.ZERO;
            BigDecimal vLimit = usedCard.creditLimit != null ? usedCard.creditLimit : BigDecimal.ZERO;
            if (vUsed.add(rounded).compareTo(vLimit) > 0) {
                throw new IllegalArgumentException(
                    "Limite disponível insuficiente neste cartão virtual (R$ " + vLimit.subtract(vUsed) + ")."
                );
            }
        }

        BigDecimal mult = billingCard.flexMultiplier != null ? billingCard.flexMultiplier : BigDecimal.ONE;
        BigDecimal effectiveMax = billingCard.creditLimit.multiply(mult).setScale(2, RoundingMode.HALF_UP);
        BigDecimal parentUsed = billingCard.usedLimit != null ? billingCard.usedLimit : BigDecimal.ZERO;
        if (parentUsed.add(rounded).compareTo(effectiveMax) > 0) {
            throw new IllegalArgumentException(
                "Compra ultrapassa o limite disponível (máx. com flexível: R$ " + effectiveMax + ")."
            );
        }

        boolean usedFlexOverlimit = parentUsed.add(rounded).compareTo(billingCard.creditLimit) > 0;
        BigDecimal basePart = rounded.divide(BigDecimal.valueOf(safeInstallments), 2, RoundingMode.DOWN);
        BigDecimal firstPart = basePart.add(rounded.subtract(basePart.multiply(BigDecimal.valueOf(safeInstallments))));
        YearMonth startMonth = resolveNextOpenMonthForCard(billingCard);

        String last4 = extractLast4(usedCard.cardNumberMasked);
        String cardLabel = resolveCardLabel(usedCard);

        CardPurchase purchase = new CardPurchase();
        purchase.accountId = accountId;
        purchase.cardId = billingCard.id;
        purchase.virtualCardId = usedCard.parentCardId != null ? usedCard.id : null;
        purchase.cardLast4 = last4;
        purchase.cardLabel = cardLabel;
        purchase.merchantName = merchantName.trim();
        purchase.category = (category == null || category.isBlank()) ? "COMPRAS" : category.trim().toUpperCase(Locale.ROOT);
        purchase.channel = cleanChannel;
        purchase.totalAmount = rounded;
        purchase.installments = safeInstallments;
        purchase.installmentAmount = basePart;
        purchase.firstInvoiceMonth = startMonth.toString();
        purchase.status = "POSTED";
        purchase.createdAt = Instant.now();

        int totalPoints = applyPurchaseReward(accountId, billingCard, purchase, rounded, last4);
        purchase.pointsEarned = totalPoints;
        purchase.persist();

        int ptsPerPart = totalPoints / safeInstallments;
        int ptsRemainder = totalPoints - (ptsPerPart * safeInstallments);

        for (int i = 1; i <= safeInstallments; i++) {
            CardInstallment inst = new CardInstallment();
            inst.accountId = accountId;
            inst.cardId = billingCard.id;
            inst.purchaseId = purchase.id;
            inst.virtualCardId = purchase.virtualCardId;
            inst.cardLast4 = last4;
            inst.cardLabel = cardLabel;
            inst.merchantName = purchase.merchantName;
            inst.category = purchase.category;
            inst.channel = cleanChannel;
            inst.installmentNumber = i;
            inst.totalInstallments = safeInstallments;
            inst.amount = (i == 1) ? firstPart : basePart;
            inst.pointsEarned = (i == 1) ? (ptsPerPart + ptsRemainder) : ptsPerPart;
            inst.invoiceMonth = startMonth.plusMonths(i - 1).toString();
            inst.paid = false;
            inst.createdAt = Instant.now();
            inst.persist();
        }

        billingCard.usedLimit = parentUsed.add(rounded);
        billingCard.persist();
        if (usedCard.parentCardId != null) {
            BigDecimal vUsed = usedCard.usedLimit != null ? usedCard.usedLimit : BigDecimal.ZERO;
            usedCard.usedLimit = vUsed.add(rounded);
            usedCard.persist();
        }

        new AuditLog(
            accountId,
            usedFlexOverlimit ? "CARD_FLEX_PURCHASE" : "CARD_PURCHASE",
            purchase.merchantName + " [" + cleanChannel + " · Final " + last4 + "] | R$ " + rounded
                + " (" + safeInstallments + "x)" + (totalPoints > 0 ? " | +" + totalPoints + " pts" : "")
        ).persist();

        return purchase;
    }

    private YearMonth resolveNextOpenMonthForCard(Card billingCard) {
        YearMonth candidate = currentOpenMonth(billingCard.dueDay);
        for (int i = 0; i < 12; i++) {
            YearMonth ym = candidate.plusMonths(i);
            CardInvoice existing = CardInvoice.find("cardId = ?1 and referenceMonth = ?2", billingCard.id, ym.toString()).firstResult();
            if (existing == null || "OPEN".equalsIgnoreCase(existing.status)) {
                return ym;
            }
        }
        return candidate;
    }

    private int applyPurchaseReward(UUID accountId, Card card, CardPurchase purchase, BigDecimal amount, String last4) {
        if (Boolean.TRUE.equals(card.isExternal)) return 0;
        Account account = Account.findById(accountId);
        if (account == null) return 0;
        TierSpec spec = CardTierCatalog.resolve(card.tier);
        String program = card.rewardProgram != null ? card.rewardProgram : "POINTS";

        if ("POINTS".equals(program)) {
            int pts = Math.max(1, amount.divide(USD_FX_SANDBOX, 2, RoundingMode.HALF_UP)
                .multiply(spec.pointsPerUsd())
                .setScale(0, RoundingMode.HALF_UP)
                .intValue());
            int newBal = (account.rewardsPoints == null ? 0 : account.rewardsPoints) + pts;
            account.rewardsPoints = newBal;
            account.persist();

            RewardPointEntry entry = new RewardPointEntry();
            entry.accountId = accountId;
            entry.sourceType = "CARD_PURCHASE";
            entry.referenceId = purchase.id.toString();
            entry.description = purchase.merchantName + " (" + spec.label() + " · " + spec.pointsPerUsd() + " pts/US$)";
            entry.cardLast4 = last4;
            entry.amountBrl = amount;
            entry.points = pts;
            entry.balanceAfter = newBal;
            entry.persist();
            return pts;
        } else if ("INVESTBACK".equals(program)) {
            BigDecimal cash = amount.multiply(spec.investbackRate()).setScale(2, RoundingMode.HALF_UP);
            investmentService.creditInvestback(accountId, cash, purchase.merchantName);
            return 0;
        } else {
            BigDecimal cash = amount.multiply(spec.cashbackRate()).setScale(2, RoundingMode.HALF_UP);
            if (cash.compareTo(BigDecimal.ZERO) > 0) {
                account.balance = account.balance.add(cash);
                account.persist();
                Transaction tx = new Transaction(accountId, cash, "CREDIT", "CBK-" + UUID.randomUUID());
                tx.status = "COMPLETED";
                tx.infoPagador = "Cashback · " + purchase.merchantName + " · " + spec.label();
                tx.persist();
            }
            return 0;
        }
    }

    public CardDetailsDTO getCardDetails(UUID accountId, UUID cardId) {
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        Card billingCard = card.parentCardId != null ? Card.findById(card.parentCardId) : card;
        if (billingCard == null) billingCard = card;

        Account acc = Account.findById(accountId);
        String holderAddress = (acc != null && acc.address != null && !acc.address.isBlank())
            ? acc.address
            : "Av. Paulista, 1000 · Bela Vista · São Paulo - SP · CEP 01310-100";

        cardService.expireOverdueTemporaryVirtuals(accountId, billingCard.id);
        List<CardResponseDTO> virtuals = billingCard.parentCardId == null
            ? cardService.listVirtualsByParent(accountId, billingCard.id).stream().map(CardResponseDTO::from).toList()
            : List.of();

        String parentLast4 = extractLast4(billingCard.cardNumberMasked);

        List<CardPurchase> purchases = CardPurchase.find(
            "cardId = ?1 and accountId = ?2 order by createdAt desc",
            billingCard.id, accountId
        ).list();
        List<PurchaseDTO> purchaseDtos = purchases.stream()
            .map(p -> new PurchaseDTO(
                p.id, p.virtualCardId,
                p.cardLast4 != null ? p.cardLast4 : parentLast4,
                p.cardLabel != null ? p.cardLabel : "Cartão Físico",
                p.merchantName, p.category,
                p.channel != null ? p.channel : "PHYSICAL",
                p.totalAmount, p.installments, p.installmentAmount,
                p.firstInvoiceMonth, p.pointsEarned == null ? 0 : p.pointsEarned,
                Boolean.TRUE.equals(p.disputed), p.status, p.createdAt
            ))
            .toList();

        if (billingCard.dueDay == null || billingCard.dueDay < 1 || billingCard.dueDay > 28) {
            return new CardDetailsDTO(
                CardResponseDTO.from(billingCard), holderAddress, virtuals, virtuals.size(), 10,
                false, null, null, null,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                null, null, null, List.of(), List.of(), purchaseDtos, List.of()
            );
        }

        int dueDay = billingCard.dueDay;
        YearMonth openYm = resolveNextOpenMonthForCard(billingCard);
        String openKey = openYm.toString();
        int closingDay = closingDateFor(openYm, dueDay).getDayOfMonth();
        BigDecimal monthlyRate = billingCard.monthlyInterestRate != null
            ? billingCard.monthlyInterestRate
            : CardTierCatalog.resolve(billingCard.tier).monthlyInterestRate();

        List<CardInstallment> installments = CardInstallment.find(
            "cardId = ?1 and accountId = ?2 order by invoiceMonth asc, createdAt asc, installmentNumber asc",
            billingCard.id, accountId
        ).list();
        List<CardInvoice> savedInvoices = CardInvoice.find(
            "cardId = ?1 and accountId = ?2 order by referenceMonth desc",
            billingCard.id, accountId
        ).list();

        Map<String, CardInvoice> invoiceByMonth = new HashMap<>();
        for (CardInvoice inv : savedInvoices) invoiceByMonth.put(inv.referenceMonth, inv);

        Map<String, List<InstallmentDTO>> byMonth = new TreeMap<>();
        for (CardInstallment inst : installments) {
            byMonth.computeIfAbsent(inst.invoiceMonth, k -> new ArrayList<>()).add(new InstallmentDTO(
                inst.id, inst.purchaseId, inst.virtualCardId,
                inst.cardLast4 != null ? inst.cardLast4 : parentLast4,
                inst.cardLabel != null ? inst.cardLabel : "Cartão Físico",
                inst.merchantName, inst.category,
                inst.channel != null ? inst.channel : "PHYSICAL",
                inst.installmentNumber, inst.totalInstallments, inst.amount,
                inst.invoiceMonth, inst.pointsEarned == null ? 0 : inst.pointsEarned,
                Boolean.TRUE.equals(inst.paid), inst.createdAt
            ));
        }

        Set<String> allMonths = new TreeSet<>(byMonth.keySet());
        allMonths.addAll(invoiceByMonth.keySet());
        allMonths.add(openKey);

        InvoiceDTO closedInvoice = null;
        InvoiceDTO openInvoice = null;
        List<InvoiceDTO> futureInvoices = new ArrayList<>();
        List<InvoiceDTO> paidInvoices = new ArrayList<>();
        List<ClosableInvoiceOption> closable = new ArrayList<>();
        BigDecimal futureTotal = BigDecimal.ZERO;
        BigDecimal paidTotal = BigDecimal.ZERO;

        for (String monthKey : allMonths) {
            YearMonth ym = YearMonth.parse(monthKey);
            List<InstallmentDTO> items = byMonth.getOrDefault(monthKey, List.of());
            CardInvoice rec = invoiceByMonth.get(monthKey);

            BigDecimal monthSum = items.stream().map(InstallmentDTO::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            int totalPts = items.stream().mapToInt(InstallmentDTO::pointsEarned).sum();
            BigDecimal paidAmt = (rec != null && rec.paidAmount != null) ? rec.paidAmount : BigDecimal.ZERO;
            BigDecimal interestAmt = (rec != null && rec.interestCharged != null) ? rec.interestCharged : BigDecimal.ZERO;
            BigDecimal fineAmt = (rec != null && rec.fineCharged != null) ? rec.fineCharged : BigDecimal.ZERO;
            BigDecimal moraAmt = (rec != null && rec.lateInterestCharged != null) ? rec.lateInterestCharged : BigDecimal.ZERO;
            BigDecimal iofAmt = (rec != null && rec.iofCharged != null) ? rec.iofCharged : BigDecimal.ZERO;

            BigDecimal remaining = monthSum.subtract(paidAmt);
            BigDecimal positiveRem = remaining.max(BigDecimal.ZERO);
            BigDecimal positiveSum = monthSum.max(BigDecimal.ZERO);
            BigDecimal minPay = positiveSum.multiply(MINIMUM_PAYMENT_RATE).setScale(2, RoundingMode.CEILING)
                .subtract(paidAmt).max(BigDecimal.ZERO).min(positiveRem);

            AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(ym, dueDay));
            LocalDate effectiveDue = (rec != null && rec.dueDate != null) ? rec.dueDate : adj.effectiveDate();
            LocalDate closingDate = (rec != null && rec.closingDate != null) ? rec.closingDate : closingDateFor(ym, dueDay);
            LocalDate nextClosingDate = closingDateFor(ym.plusMonths(1), dueDay);
            LocalDate bestPurchaseDate = closingDate.plusDays(1);
            boolean pastDue = LocalDate.now().isAfter(effectiveDue)
                || (rec != null && ("OVERDUE".equalsIgnoreCase(rec.status) || "OVERDUE_PARTIAL".equalsIgnoreCase(rec.status)));

            String pixCode = buildInvoicePixCopyPaste(billingCard, monthKey, positiveRem);
            String[] boleto = buildBoletoData(billingCard, monthKey, effectiveDue, positiveRem);

            if (rec != null && "PAID".equalsIgnoreCase(rec.status)) {
                paidTotal = paidTotal.add(paidAmt);
                paidInvoices.add(new InvoiceDTO(
                    monthKey, closingDate, nextClosingDate, bestPurchaseDate,
                    adj.originalDate(), effectiveDue, adj.adjusted(), adj.reason(),
                    "PAID", false, false, monthSum, paidAmt, BigDecimal.ZERO, BigDecimal.ZERO,
                    monthlyRate, interestAmt, fineAmt, moraAmt, iofAmt, totalPts,
                    pixCode, boleto[0], boleto[1], boleto[2],
                    false, rec.paidAt, rec.paymentTransactionId, items
                ));
            } else if (rec != null && ("CLOSED".equalsIgnoreCase(rec.status)
                || "OVERDUE".equalsIgnoreCase(rec.status)
                || "OVERDUE_PARTIAL".equalsIgnoreCase(rec.status)
                || "PARTIAL".equalsIgnoreCase(rec.status))) {
                boolean isOverdue = "OVERDUE".equalsIgnoreCase(rec.status) || "OVERDUE_PARTIAL".equalsIgnoreCase(rec.status);
                InvoiceDTO closedOrPartial = new InvoiceDTO(
                    monthKey, closingDate, nextClosingDate, bestPurchaseDate,
                    adj.originalDate(), effectiveDue, adj.adjusted(), adj.reason(),
                    rec.status, isOverdue, pastDue, monthSum, paidAmt, remaining, minPay,
                    monthlyRate, interestAmt, fineAmt, moraAmt, iofAmt, totalPts,
                    pixCode, boleto[0], boleto[1], boleto[2],
                    remaining.compareTo(BigDecimal.ZERO) > 0,
                    rec.paidAt, rec.paymentTransactionId, items
                );
                if (closedInvoice == null) closedInvoice = closedOrPartial;
                else futureInvoices.add(0, closedOrPartial);
            } else if (monthKey.equals(openKey)) {
                openInvoice = new InvoiceDTO(
                    monthKey, closingDate, nextClosingDate, bestPurchaseDate,
                    adj.originalDate(), effectiveDue, adj.adjusted(), adj.reason(),
                    "OPEN", false, false, monthSum, paidAmt, remaining, minPay,
                    monthlyRate, interestAmt, fineAmt, moraAmt, iofAmt, totalPts,
                    pixCode, boleto[0], boleto[1], boleto[2],
                    remaining.compareTo(BigDecimal.ZERO) > 0,
                    rec != null ? rec.paidAt : null, rec != null ? rec.paymentTransactionId : null, items
                );
                closable.add(new ClosableInvoiceOption(monthKey, "OPEN", remaining, effectiveDue));
            } else if (ym.isAfter(openYm) && !items.isEmpty()) {
                futureTotal = futureTotal.add(remaining);
                futureInvoices.add(new InvoiceDTO(
                    monthKey, closingDate, nextClosingDate, bestPurchaseDate,
                    adj.originalDate(), effectiveDue, adj.adjusted(), adj.reason(),
                    "FUTURE", false, false, monthSum, paidAmt, remaining, minPay,
                    monthlyRate, interestAmt, fineAmt, moraAmt, iofAmt, totalPts,
                    pixCode, boleto[0], boleto[1], boleto[2],
                    remaining.compareTo(BigDecimal.ZERO) > 0,
                    null, null, items
                ));
                closable.add(new ClosableInvoiceOption(monthKey, "FUTURE", remaining, effectiveDue));
            }
        }

        if (openInvoice == null) {
            AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(openYm, dueDay));
            LocalDate closingDate = closingDateFor(openYm, dueDay);
            String pixCode = buildInvoicePixCopyPaste(billingCard, openKey, BigDecimal.ZERO);
            String[] boleto = buildBoletoData(billingCard, openKey, adj.effectiveDate(), BigDecimal.ZERO);
            openInvoice = new InvoiceDTO(
                openKey, closingDate, closingDateFor(openYm.plusMonths(1), dueDay), closingDate.plusDays(1),
                adj.originalDate(), adj.effectiveDate(), adj.adjusted(), adj.reason(),
                "OPEN", false, false, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                monthlyRate, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, 0,
                pixCode, boleto[0], boleto[1], boleto[2], false, null, null, List.of()
            );
            closable.add(0, new ClosableInvoiceOption(openKey, "OPEN", BigDecimal.ZERO, adj.effectiveDate()));
        }

        // Destaque principal: se houver fatura FECHADA/ATRASADA não paga, ela assume o foco principal!
        InvoiceDTO primaryInvoice = closedInvoice != null ? closedInvoice : openInvoice;
        paidInvoices.sort(Comparator.comparing(InvoiceDTO::referenceMonth).reversed());

        return new CardDetailsDTO(
            CardResponseDTO.from(billingCard), holderAddress, virtuals, virtuals.size(), 10,
            true, dueDay, closingDay, primaryInvoice.referenceMonth(),
            primaryInvoice.remainingAmount(), futureTotal, paidTotal,
            closedInvoice, openInvoice, primaryInvoice,
            futureInvoices, paidInvoices, purchaseDtos, closable
        );
    }

    /**
     * Regra bancária real:
     * - Pagamento na fatura ABERTA, FUTURA ou FECHADA ANTES DO VENCIMENTO:
     *   NUNCA entra em atraso nem cobra multa/mora/juros — apenas abate o saldo (antecipação / pagamento parcial antes do vencimento).
     * - Pagamento APÓS o vencimento (ou fatura simulada como vencida):
     *   - Se o acumulado pago < mínimo (15%): permanece EM ATRASO (OVERDUE_PARTIAL) com multa 2%, mora 1% a.m., rotativo e IOF.
     *   - Se o acumulado pago >= mínimo (15%) e < total: entra no rotativo (PARTIAL) com juros da categoria + IOF.
     * - Se o cliente tiver Cheque Especial ATIVO, o valor faltante na conta é coberto automaticamente pelo Cheque Especial!
     */
    @Transactional
    public PayInvoiceResult payInvoice(
        UUID accountId,
        UUID cardId,
        String referenceMonth,
        BigDecimal requestedAmount,
        String password,
        String stoken
    ) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        if (referenceMonth == null || !referenceMonth.matches("\\d{4}-\\d{2}")) {
            throw new IllegalArgumentException("Mês de referência inválido.");
        }
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) throw new IllegalArgumentException("Cartão não encontrado.");
        if (card.dueDay == null) throw new IllegalArgumentException("Configure o vencimento do cartão primeiro.");

        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }

        CardInvoice existing = CardInvoice.find("cardId = ?1 and referenceMonth = ?2", cardId, referenceMonth).firstResult();
        if (existing != null && "PAID".equalsIgnoreCase(existing.status)) {
            throw new IllegalArgumentException("Esta fatura já está quitada.");
        }

        List<CardInstallment> installments = CardInstallment.find(
            "cardId = ?1 and accountId = ?2 and invoiceMonth = ?3",
            cardId, accountId, referenceMonth
        ).list();
        BigDecimal billed = installments.stream().map(i -> i.amount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        if (billed.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Não há lançamentos nesta fatura.");
        }

        BigDecimal alreadyPaid = (existing != null && existing.paidAmount != null) ? existing.paidAmount : BigDecimal.ZERO;
        BigDecimal alreadyInt = (existing != null && existing.interestCharged != null) ? existing.interestCharged : BigDecimal.ZERO;
        BigDecimal alreadyFine = (existing != null && existing.fineCharged != null) ? existing.fineCharged : BigDecimal.ZERO;
        BigDecimal alreadyMora = (existing != null && existing.lateInterestCharged != null) ? existing.lateInterestCharged : BigDecimal.ZERO;
        BigDecimal alreadyIof = (existing != null && existing.iofCharged != null) ? existing.iofCharged : BigDecimal.ZERO;
        BigDecimal totalAlreadyCharges = alreadyInt.add(alreadyFine).add(alreadyMora).add(alreadyIof);

        BigDecimal currentBalance = billed.subtract(alreadyPaid).max(BigDecimal.ZERO);
        BigDecimal payAmount = (requestedAmount == null) ? currentBalance : requestedAmount.setScale(2, RoundingMode.HALF_UP);

        if (payAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Informe um valor maior que R$ 0,00.");
        }
        BigDecimal overpayment = payAmount.subtract(currentBalance).max(BigDecimal.ZERO);

        // Uso automático do Cheque Especial se ativo e saldo em conta insuficiente
        BigDecimal overdraftUsedNow = debitWithAutomaticOverdraft(account, payAmount);

        BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
        card.usedLimit = used.subtract(payAmount);
        card.persist();

        YearMonth ym = YearMonth.parse(referenceMonth);
        AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(ym, card.dueDay));
        LocalDate effectiveDue = (existing != null && existing.dueDate != null) ? existing.dueDate : adj.effectiveDate();

        boolean isClosedRecord = existing != null && (
            "CLOSED".equalsIgnoreCase(existing.status)
            || "OVERDUE".equalsIgnoreCase(existing.status)
            || "OVERDUE_PARTIAL".equalsIgnoreCase(existing.status)
            || "PARTIAL".equalsIgnoreCase(existing.status)
        );
        boolean pastDueDate = (existing != null && ("OVERDUE".equalsIgnoreCase(existing.status) || "OVERDUE_PARTIAL".equalsIgnoreCase(existing.status)))
            || (isClosedRecord && LocalDate.now().isAfter(effectiveDue));

        BigDecimal newPaid = alreadyPaid.add(payAmount);
        BigDecimal remaining = currentBalance.subtract(payAmount).max(BigDecimal.ZERO);
        BigDecimal totalMinRequired = billed.multiply(MINIMUM_PAYMENT_RATE).setScale(2, RoundingMode.CEILING);

        BigDecimal projectedInterest = BigDecimal.ZERO;
        BigDecimal projectedFine = BigDecimal.ZERO;
        BigDecimal projectedMora = BigDecimal.ZERO;
        BigDecimal projectedIof = BigDecimal.ZERO;
        boolean overdueWarning = false;
        String mode = "TOTAL";
        String newStatus = "PAID";

        if (remaining.compareTo(BigDecimal.ZERO) > 0) {
            if (!isClosedRecord) {
                // Fatura ABERTA ou FUTURA: antecipação parcial — ZERO juros e ZERO atraso!
                mode = "PARTIAL_ADVANCE";
                newStatus = "OPEN";
            } else if (!pastDueDate) {
                // Fatura FECHADA, mas paga ANTES ou NO DIA do vencimento — NÃO está em atraso!
                mode = "PARTIAL_BEFORE_DUE";
                newStatus = "CLOSED";
            } else {
                // APÓS o vencimento: aplica regras de rotativo ou atraso abaixo do mínimo
                BigDecimal rate = card.monthlyInterestRate != null
                    ? card.monthlyInterestRate
                    : CardTierCatalog.resolve(card.tier).monthlyInterestRate();
                BigDecimal roomLeft = billed.subtract(totalAlreadyCharges).max(BigDecimal.ZERO);

                if (newPaid.compareTo(totalMinRequired) < 0) {
                    mode = "BELOW_MINIMUM";
                    newStatus = "OVERDUE_PARTIAL";
                    overdueWarning = true;

                    BigDecimal rawInt = remaining.multiply(rate).setScale(2, RoundingMode.HALF_UP);
                    BigDecimal rawFine = remaining.multiply(LATE_FINE_RATE).setScale(2, RoundingMode.HALF_UP);
                    BigDecimal rawMora = remaining.multiply(LATE_MORA_RATE).setScale(2, RoundingMode.HALF_UP);
                    BigDecimal rawIof = remaining.multiply(IOF_FIXED_RATE.add(IOF_DAILY_30D)).setScale(2, RoundingMode.HALF_UP);

                    BigDecimal cap = roomLeft;
                    projectedFine = rawFine.min(cap); cap = cap.subtract(projectedFine);
                    projectedMora = rawMora.min(cap); cap = cap.subtract(projectedMora);
                    projectedIof = rawIof.min(cap); cap = cap.subtract(projectedIof);
                    projectedInterest = rawInt.min(cap);
                } else {
                    mode = newPaid.compareTo(totalMinRequired) == 0 ? "MINIMUM" : "PARTIAL_ROTATIVO";
                    newStatus = "PARTIAL";
                    BigDecimal rawInt = remaining.multiply(rate).setScale(2, RoundingMode.HALF_UP);
                    BigDecimal rawIof = remaining.multiply(IOF_FIXED_RATE.add(IOF_DAILY_30D)).setScale(2, RoundingMode.HALF_UP);
                    BigDecimal cap = roomLeft;
                    projectedIof = rawIof.min(cap); cap = cap.subtract(projectedIof);
                    projectedInterest = rawInt.min(cap);
                }
            }
        } else {
            for (CardInstallment inst : installments) {
                inst.paid = true;
                inst.persist();
                if (inst.virtualCardId != null) {
                    Card v = Card.findById(inst.virtualCardId);
                    if (v != null && v.usedLimit != null) {
                        v.usedLimit = v.usedLimit.subtract(inst.amount).max(BigDecimal.ZERO);
                        v.persist();
                    }
                }
            }
            if (overpayment.compareTo(BigDecimal.ZERO) > 0) {
                YearMonth nextYm = ym.plusMonths(1);
                CardInstallment creditEntry = new CardInstallment();
                creditEntry.accountId = accountId;
                creditEntry.cardId = cardId;
                creditEntry.purchaseId = UUID.randomUUID();
                creditEntry.cardLast4 = extractLast4(card.cardNumberMasked);
                creditEntry.cardLabel = "Crédito em Fatura";
                creditEntry.merchantName = "Crédito por pagamento a maior (Ref. " + referenceMonth + ")";
                creditEntry.category = "CREDITO_FATURA";
                creditEntry.channel = "ONLINE";
                creditEntry.installmentNumber = 1;
                creditEntry.totalInstallments = 1;
                creditEntry.amount = overpayment.negate();
                creditEntry.pointsEarned = 0;
                creditEntry.invoiceMonth = nextYm.toString();
                creditEntry.paid = false;
                creditEntry.createdAt = Instant.now();
                creditEntry.persist();
            }
        }

        String nextMonthKey = ym.plusMonths(1).toString();
        String last4Card = extractLast4(card.cardNumberMasked);
        if (projectedInterest.compareTo(BigDecimal.ZERO) > 0) {
            postNextInvoiceCharge(accountId, cardId, last4Card, nextMonthKey, "Juros do rotativo (Ref. " + referenceMonth + ")", projectedInterest);
        }
        if (projectedFine.compareTo(BigDecimal.ZERO) > 0) {
            postNextInvoiceCharge(accountId, cardId, last4Card, nextMonthKey, "Multa por atraso 2% (Ref. " + referenceMonth + ")", projectedFine);
        }
        if (projectedMora.compareTo(BigDecimal.ZERO) > 0) {
            postNextInvoiceCharge(accountId, cardId, last4Card, nextMonthKey, "Juros de mora 1% a.m. (Ref. " + referenceMonth + ")", projectedMora);
        }
        if (projectedIof.compareTo(BigDecimal.ZERO) > 0) {
            postNextInvoiceCharge(accountId, cardId, last4Card, nextMonthKey, "IOF financiamento fatura (Ref. " + referenceMonth + ")", projectedIof);
        }

        String idemp = "INV-" + cardId.toString().substring(0, 8) + "-" + referenceMonth + "-" + UUID.randomUUID().toString().substring(0, 6);
        Transaction tx = new Transaction(accountId, payAmount, "DEBIT", idemp);
        tx.status = "COMPLETED";
        tx.infoPagador = "Pagamento de Fatura de Cartão de Crédito · 999 - Banco Samsung Brasil S.A. · "
            + card.brand + " " + card.tier + " (Final " + extractLast4(card.cardNumberMasked) + ") · Ref. " + referenceMonth
            + " · Modalidade: " + mode;
        tx.persist();

        CardInvoice inv = existing != null ? existing : new CardInvoice();
        inv.accountId = accountId;
        inv.cardId = cardId;
        inv.referenceMonth = referenceMonth;
        inv.closingDate = (existing != null && existing.closingDate != null) ? existing.closingDate : closingDateFor(ym, card.dueDay);
        inv.dueDate = effectiveDue;
        inv.totalBilled = billed;
        inv.paidAmount = newPaid;
        inv.carriedBalance = remaining;
        inv.interestCharged = alreadyInt.add(projectedInterest);
        inv.fineCharged = alreadyFine.add(projectedFine);
        inv.lateInterestCharged = alreadyMora.add(projectedMora);
        inv.iofCharged = alreadyIof.add(projectedIof);
        inv.status = newStatus;
        inv.paidAt = Instant.now();
        inv.paymentTransactionId = tx.id;
        inv.persist();

        new AuditLog(
            accountId,
            overdueWarning ? "CARD_INVOICE_BELOW_MIN_OVERDUE" : "CARD_INVOICE_PAID",
            mode + " | Fatura " + referenceMonth + " | Pago: R$ " + payAmount + " | Restante: R$ " + remaining
        ).persist();

        String msg;
        if (remaining.compareTo(BigDecimal.ZERO) == 0) {
            msg = overpayment.compareTo(BigDecimal.ZERO) > 0
                ? "Fatura quitada! O excedente de R$ " + overpayment + " foi lançado como crédito negativo na próxima fatura."
                : "Fatura quitada com sucesso! Limite liberado.";
        } else if ("PARTIAL_ADVANCE".equals(mode)) {
            msg = "Antecipação de R$ " + payAmount + " abatida da fatura aberta sem encargos. Restam R$ " + remaining + ".";
        } else if ("PARTIAL_BEFORE_DUE".equals(mode)) {
            BigDecimal faltaMin = totalMinRequired.subtract(newPaid).max(BigDecimal.ZERO);
            msg = "Pagamento parcial de R$ " + payAmount + " registrado antes do vencimento (" + effectiveDue + "). "
                + "A fatura NÃO está em atraso — restam R$ " + remaining + " para quitação total"
                + (faltaMin.compareTo(BigDecimal.ZERO) > 0 ? " (ou R$ " + faltaMin + " para completar o mínimo de 15% até o vencimento)." : ".");
        } else if (overdueWarning) {
            msg = "Pagamento após o vencimento abaixo do mínimo (R$ " + payAmount
                + "). A fatura continua EM ATRASO, sujeita a multa de 2%, mora de 1% a.m., rotativo e IOF.";
        } else {
            msg = "Pagamento parcial pós-vencimento registrado (restam R$ " + remaining + " no rotativo).";
        }
        if (overdraftUsedNow.compareTo(BigDecimal.ZERO) > 0) {
            msg += " Cheque Especial cobriu automaticamente R$ " + overdraftUsedNow + ".";
        }

        return new PayInvoiceResult(
            referenceMonth, mode, overdueWarning, payAmount, remaining,
            projectedInterest, projectedFine, projectedMora, projectedIof,
            account.balance, card.creditLimit.subtract(card.usedLimit), tx.id, msg
        );
    }

    private void postNextInvoiceCharge(UUID accountId, UUID cardId, String last4, String nextMonthKey, String label, BigDecimal amount) {
        CardInstallment charge = new CardInstallment();
        charge.accountId = accountId;
        charge.cardId = cardId;
        charge.purchaseId = UUID.randomUUID();
        charge.cardLast4 = last4;
        charge.cardLabel = "Encargos da Fatura";
        charge.merchantName = label;
        charge.category = "ENCARGOS";
        charge.channel = "ONLINE";
        charge.installmentNumber = 1;
        charge.totalInstallments = 1;
        charge.amount = amount;
        charge.pointsEarned = 0;
        charge.invoiceMonth = nextMonthKey;
        charge.paid = false;
        charge.createdAt = Instant.now();
        charge.persist();
    }

    private BigDecimal debitWithAutomaticOverdraft(Account account, BigDecimal amount) {
        BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(account);
        if (bal.compareTo(amount) >= 0) {
            account.balance = bal.subtract(amount);
            account.overdraftUsed = BigDecimal.ZERO;
            account.persist();
            return BigDecimal.ZERO;
        }
        BigDecimal shortfall = amount.subtract(bal.max(BigDecimal.ZERO));
        boolean enabled = Boolean.TRUE.equals(account.overdraftEnabled);
        BigDecimal odLimit = account.overdraftLimit != null ? account.overdraftLimit : BigDecimal.ZERO;
        BigDecimal odUsed = bal.compareTo(BigDecimal.ZERO) < 0 ? bal.negate() : BigDecimal.ZERO;
        BigDecimal odAvail = enabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        if (!enabled || shortfall.compareTo(odAvail) > 0) {
            throw new IllegalArgumentException(
                "Saldo em conta insuficiente para pagar R$ " + amount
                    + (enabled ? " (mesmo somando R$ " + odAvail + " de Cheque Especial disponível)." : ".")
            );
        }
        account.balance = bal.subtract(amount);
        account.overdraftUsed = account.balance.compareTo(BigDecimal.ZERO) < 0 ? account.balance.negate() : BigDecimal.ZERO;
        account.persist();
        StatementExtrasController.touchOverdraftUsage(account.id, account.balance);
        new AuditLog(account.id, "OVERDRAFT_AUTO_USED", "Uso automático de R$ " + shortfall + " no pagamento de fatura").persist();
        return shortfall;
    }

    /**
     * Fecha uma fatura ESPECÍFICA do cartão escolhido (exclusivo para testes no Sandbox).
     * Se simulatePastDue = true, marca como OVERDUE com vencimento simulado para ontem (para testar rotativo/atraso).
     */
    @Transactional
    public Map<String, Object> closeCurrentInvoiceForTesting(UUID accountId, UUID cardId) {
        return closeInvoiceForTesting(accountId, cardId, null, false);
    }

    @Transactional
    public Map<String, Object> closeInvoiceForTesting(UUID accountId, UUID cardId, String requestedMonth, boolean simulatePastDue) {
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        if (card.dueDay == null) {
            throw new IllegalArgumentException("Configure o vencimento deste cartão antes de fechar a fatura.");
        }

        YearMonth targetYm = (requestedMonth != null && requestedMonth.matches("\\d{4}-\\d{2}"))
            ? YearMonth.parse(requestedMonth)
            : resolveNextOpenMonthForCard(card);
        String monthKey = targetYm.toString();

        List<CardInstallment> items = CardInstallment.find(
            "cardId = ?1 and accountId = ?2 and invoiceMonth = ?3",
            cardId, accountId, monthKey
        ).list();
        BigDecimal total = items.stream().map(i -> i.amount).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);

        CardInvoice inv = CardInvoice.find("cardId = ?1 and referenceMonth = ?2", cardId, monthKey).firstResult();
        if (inv == null) {
            inv = new CardInvoice();
            inv.accountId = accountId;
            inv.cardId = cardId;
            inv.referenceMonth = monthKey;
        }
        BigDecimal paidAmt = inv.paidAmount != null ? inv.paidAmount : BigDecimal.ZERO;
        BigDecimal remaining = total.subtract(paidAmt).max(BigDecimal.ZERO);

        AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(targetYm, card.dueDay));
        inv.closingDate = LocalDate.now();
        inv.dueDate = simulatePastDue ? LocalDate.now().minusDays(1) : adj.effectiveDate();
        inv.totalBilled = total;
        if (remaining.compareTo(BigDecimal.ZERO) == 0) {
            inv.status = "PAID";
        } else {
            inv.status = simulatePastDue ? "OVERDUE" : "CLOSED";
        }
        inv.persist();

        new AuditLog(
            accountId,
            "SANDBOX_INVOICE_CLOSED",
            "Cartão " + card.cardNumberMasked + " | Fatura " + monthKey
                + " | Status: " + inv.status + " | Restante: R$ " + remaining
        ).persist();

        return Map.of(
            "closedMonth", monthKey,
            "nextOpenMonth", targetYm.plusMonths(1).toString(),
            "totalBilled", total,
            "remaining", remaining,
            "status", inv.status,
            "message", "Fatura " + monthKey + " do cartão " + card.cardNumberMasked
                + (simulatePastDue ? " fechada e marcada como VENCIDA (Sandbox) para teste de rotativo/atraso." : " fechada com sucesso (Sandbox)! Ela agora aparece em destaque para pagamento.")
        );
    }

    public FeeWaiverStatusDTO getFeeWaiverStatus(UUID accountId, UUID cardId) {
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        TierSpec spec = CardTierCatalog.resolve(card.tier);
        if (Boolean.TRUE.equals(card.isExternal) || spec.annualFee().compareTo(BigDecimal.ZERO) == 0) {
            return new FeeWaiverStatusDTO(
                spec.tier(), spec.label(), BigDecimal.ZERO, true, true,
                "Este cartão já possui anuidade isenta permanentemente.",
                List.of()
            );
        }

        BigDecimal currentSpend = BigDecimal.ZERO;
        if (card.dueDay != null) {
            String openKey = resolveNextOpenMonthForCard(card).toString();
            List<CardInstallment> items = CardInstallment.find(
                "cardId = ?1 and accountId = ?2 and invoiceMonth = ?3",
                card.id, accountId, openKey
            ).list();
            currentSpend = items.stream().map(i -> i.amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        BigDecimal investedTotal = investmentService.getTotalInvested(accountId);

        List<FeeWaiverCriterion> criteria = new ArrayList<>();
        boolean spendAchieved = currentSpend.compareTo(spec.waiverMonthlySpend()) >= 0;
        int spendPct = spec.waiverMonthlySpend().compareTo(BigDecimal.ZERO) > 0
            ? Math.min(100, currentSpend.multiply(BigDecimal.valueOf(100)).divide(spec.waiverMonthlySpend(), 0, RoundingMode.DOWN).intValue())
            : 100;
        criteria.add(new FeeWaiverCriterion(
            "MONTHLY_SPEND", "Gastos mensais na fatura", currentSpend, spec.waiverMonthlySpend(),
            spec.waiverMonthlySpend().subtract(currentSpend).max(BigDecimal.ZERO), spendPct, spendAchieved
        ));

        boolean invAchieved = investedTotal.compareTo(spec.waiverInvestment()) >= 0;
        int invPct = spec.waiverInvestment().compareTo(BigDecimal.ZERO) > 0
            ? Math.min(100, investedTotal.multiply(BigDecimal.valueOf(100)).divide(spec.waiverInvestment(), 0, RoundingMode.DOWN).intValue())
            : 100;
        criteria.add(new FeeWaiverCriterion(
            "INVESTMENTS", "Investimentos no Banco Samsung", investedTotal, spec.waiverInvestment(),
            spec.waiverInvestment().subtract(investedTotal).max(BigDecimal.ZERO), invPct, invAchieved
        ));

        boolean waived = spendAchieved || invAchieved;
        String summary = waived
            ? "Parabéns! Você atingiu o critério e está isento da anuidade neste ciclo."
            : "Atinja qualquer um dos critérios abaixo para isentar 100% da anuidade (" + spec.label() + ").";

        return new FeeWaiverStatusDTO(spec.tier(), spec.label(), spec.annualFee(), false, waived, summary, criteria);
    }
}
