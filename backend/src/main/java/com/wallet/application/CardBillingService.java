package com.wallet.application;

import com.wallet.application.CardTierCatalog.TierSpec;
import com.wallet.domain.*;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils.AdjustedDueDate;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

@ApplicationScoped
public class CardBillingService {

    public static final int CLOSING_OFFSET_DAYS = 7;
    private static final BigDecimal USD_FX_SANDBOX = new BigDecimal("5.50");
    private static final BigDecimal MINIMUM_PAYMENT_RATE = new BigDecimal("0.15");

    @Inject BrazilianBusinessDayUtils businessDayUtils;
    @Inject CardService cardService;
    @Inject SecurityTokenService stokenService;

    public record InstallmentDTO(
        UUID id, UUID purchaseId, UUID virtualCardId, String merchantName,
        String category, String channel, int installmentNumber, int totalInstallments,
        BigDecimal amount, String invoiceMonth, boolean paid, Instant createdAt
    ) {}

    public record PurchaseDTO(
        UUID id, UUID virtualCardId, String merchantName, String category, String channel,
        BigDecimal totalAmount, int installments, BigDecimal installmentAmount,
        String firstInvoiceMonth, boolean disputed, String status, Instant createdAt
    ) {}

    public record InvoiceDTO(
        String referenceMonth, LocalDate closingDate, LocalDate originalDueDate,
        LocalDate dueDate, boolean dueDateAdjusted, String dueDateAdjustmentReason,
        String status, BigDecimal totalAmount, BigDecimal paidAmount,
        BigDecimal remainingAmount, BigDecimal minimumPayment,
        BigDecimal monthlyInterestRate, BigDecimal interestCharged,
        boolean canPay, Instant paidAt, UUID paymentTransactionId, List<InstallmentDTO> items
    ) {}

    public record CardDetailsDTO(
        CardResponseDTO card,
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
        InvoiceDTO currentInvoice,
        List<InvoiceDTO> futureInvoices,
        List<InvoiceDTO> paidInvoices,
        List<PurchaseDTO> purchases
    ) {}

    public record PayInvoiceResult(
        String referenceMonth, String paymentMode, BigDecimal paidAmount,
        BigDecimal remainingInvoiceBalance, BigDecimal interestProjected,
        BigDecimal remainingAccountBalance, BigDecimal availableLimit,
        UUID transactionId, String message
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

        // Se usou virtual, checa limite individual do virtual
        if (usedCard.parentCardId != null) {
            BigDecimal vUsed = usedCard.usedLimit != null ? usedCard.usedLimit : BigDecimal.ZERO;
            BigDecimal vLimit = usedCard.creditLimit != null ? usedCard.creditLimit : BigDecimal.ZERO;
            if (vUsed.add(rounded).compareTo(vLimit) > 0) {
                throw new IllegalArgumentException(
                    "Limite disponível insuficiente neste cartão virtual (R$ " + vLimit.subtract(vUsed).max(BigDecimal.ZERO) + ")."
                );
            }
        }

        // Checa limite flexível (multiplicador por categoria) no cartão físico
        BigDecimal mult = billingCard.flexMultiplier != null ? billingCard.flexMultiplier : BigDecimal.ONE;
        BigDecimal effectiveMax = billingCard.creditLimit.multiply(mult).setScale(2, RoundingMode.HALF_UP);
        BigDecimal parentUsed = billingCard.usedLimit != null ? billingCard.usedLimit : BigDecimal.ZERO;
        if (parentUsed.add(rounded).compareTo(effectiveMax) > 0) {
            throw new IllegalArgumentException(
                "Compra ultrapassa até mesmo o limite flexível disponível (máx. R$ " + effectiveMax + ")."
            );
        }

        boolean usedFlexOverlimit = parentUsed.add(rounded).compareTo(billingCard.creditLimit) > 0;
        BigDecimal basePart = rounded.divide(BigDecimal.valueOf(safeInstallments), 2, RoundingMode.DOWN);
        BigDecimal firstPart = basePart.add(rounded.subtract(basePart.multiply(BigDecimal.valueOf(safeInstallments))));
        YearMonth startMonth = currentOpenMonth(billingCard.dueDay);

        CardPurchase purchase = new CardPurchase();
        purchase.accountId = accountId;
        purchase.cardId = billingCard.id;
        purchase.virtualCardId = usedCard.parentCardId != null ? usedCard.id : null;
        purchase.merchantName = merchantName.trim();
        purchase.category = (category == null || category.isBlank()) ? "COMPRAS" : category.trim().toUpperCase(Locale.ROOT);
        purchase.channel = cleanChannel;
        purchase.totalAmount = rounded;
        purchase.installments = safeInstallments;
        purchase.installmentAmount = basePart;
        purchase.firstInvoiceMonth = startMonth.toString();
        purchase.status = "POSTED";
        purchase.createdAt = Instant.now();
        purchase.persist();

        for (int i = 1; i <= safeInstallments; i++) {
            CardInstallment inst = new CardInstallment();
            inst.accountId = accountId;
            inst.cardId = billingCard.id;
            inst.purchaseId = purchase.id;
            inst.virtualCardId = purchase.virtualCardId;
            inst.merchantName = purchase.merchantName;
            inst.category = purchase.category;
            inst.channel = cleanChannel;
            inst.installmentNumber = i;
            inst.totalInstallments = safeInstallments;
            inst.amount = (i == 1) ? firstPart : basePart;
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

        // Credita recompensa da categoria (Pontos por dólar / Cashback / Investback)
        applyPurchaseReward(accountId, billingCard, rounded);

        new AuditLog(
            accountId,
            usedFlexOverlimit ? "CARD_FLEX_PURCHASE" : "CARD_PURCHASE",
            purchase.merchantName + " [" + cleanChannel + "] | R$ " + rounded + " (" + safeInstallments + "x)"
                + (usedFlexOverlimit ? " | LIMITE FLEXÍVEL" : "")
        ).persist();

        return purchase;
    }

    private void applyPurchaseReward(UUID accountId, Card card, BigDecimal amount) {
        if (Boolean.TRUE.equals(card.isExternal)) return;
        Account account = Account.findById(accountId);
        if (account == null) return;
        TierSpec spec = CardTierCatalog.resolve(card.tier);
        String program = card.rewardProgram != null ? card.rewardProgram : "POINTS";

        if ("POINTS".equals(program)) {
            int pts = amount.divide(USD_FX_SANDBOX, 2, RoundingMode.HALF_UP)
                .multiply(spec.pointsPerUsd())
                .setScale(0, RoundingMode.HALF_UP)
                .intValue();
            account.rewardsPoints = (account.rewardsPoints == null ? 0 : account.rewardsPoints) + Math.max(1, pts);
            account.persist();
        } else {
            BigDecimal rate = "INVESTBACK".equals(program) ? spec.investbackRate() : spec.cashbackRate();
            BigDecimal cash = amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
            if (cash.compareTo(BigDecimal.ZERO) > 0) {
                account.balance = account.balance.add(cash);
                account.persist();
                Transaction tx = new Transaction(accountId, cash, "CREDIT", "CBK-" + UUID.randomUUID());
                tx.status = "COMPLETED";
                tx.infoPagador = ("INVESTBACK".equals(program) ? "Investback Fundo Multimercado" : "Cashback")
                    + " · " + spec.label();
                tx.persist();
            }
        }
    }

    public CardDetailsDTO getCardDetails(UUID accountId, UUID cardId) {
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Cartão não encontrado.");
        }
        // Se abrir URL de um virtual, consolida a fatura no físico mestre
        Card billingCard = card.parentCardId != null ? Card.findById(card.parentCardId) : card;
        if (billingCard == null) billingCard = card;

        cardService.expireOverdueTemporaryVirtuals(accountId, billingCard.id);
        List<CardResponseDTO> virtuals = billingCard.parentCardId == null
            ? cardService.listVirtualsByParent(accountId, billingCard.id).stream().map(CardResponseDTO::from).toList()
            : List.of();

        List<CardPurchase> purchases = CardPurchase.find(
            "cardId = ?1 and accountId = ?2 order by createdAt desc",
            billingCard.id, accountId
        ).list();
        List<PurchaseDTO> purchaseDtos = purchases.stream()
            .map(p -> new PurchaseDTO(
                p.id, p.virtualCardId, p.merchantName, p.category,
                p.channel != null ? p.channel : "PHYSICAL",
                p.totalAmount, p.installments, p.installmentAmount,
                p.firstInvoiceMonth, Boolean.TRUE.equals(p.disputed), p.status, p.createdAt
            ))
            .toList();

        if (billingCard.dueDay == null || billingCard.dueDay < 1 || billingCard.dueDay > 28) {
            return new CardDetailsDTO(
                CardResponseDTO.from(billingCard), virtuals, virtuals.size(), 10,
                false, null, null, null,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                null, List.of(), List.of(), purchaseDtos
            );
        }

        int dueDay = billingCard.dueDay;
        YearMonth openYm = currentOpenMonth(dueDay);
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
                inst.id, inst.purchaseId, inst.virtualCardId, inst.merchantName, inst.category,
                inst.channel != null ? inst.channel : "PHYSICAL",
                inst.installmentNumber, inst.totalInstallments, inst.amount,
                inst.invoiceMonth, Boolean.TRUE.equals(inst.paid), inst.createdAt
            ));
        }

        Set<String> allMonths = new TreeSet<>(byMonth.keySet());
        allMonths.addAll(invoiceByMonth.keySet());
        allMonths.add(openKey);

        InvoiceDTO currentInvoice = null;
        List<InvoiceDTO> futureInvoices = new ArrayList<>();
        List<InvoiceDTO> paidInvoices = new ArrayList<>();
        BigDecimal futureTotal = BigDecimal.ZERO;
        BigDecimal paidTotal = BigDecimal.ZERO;

        for (String monthKey : allMonths) {
            YearMonth ym = YearMonth.parse(monthKey);
            List<InstallmentDTO> items = byMonth.getOrDefault(monthKey, List.of());
            CardInvoice rec = invoiceByMonth.get(monthKey);

            BigDecimal monthSum = items.stream().map(InstallmentDTO::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal paidAmt = (rec != null && rec.paidAmount != null) ? rec.paidAmount : BigDecimal.ZERO;
            BigDecimal interestAmt = (rec != null && rec.interestCharged != null) ? rec.interestCharged : BigDecimal.ZERO;
            BigDecimal remaining = monthSum.add(interestAmt).subtract(paidAmt).max(BigDecimal.ZERO);
            BigDecimal minPay = remaining.multiply(MINIMUM_PAYMENT_RATE).setScale(2, RoundingMode.CEILING);
            boolean isPaid = rec != null && "PAID".equalsIgnoreCase(rec.status);

            AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(ym, dueDay));
            LocalDate closingDate = closingDateFor(ym, dueDay);

            if (isPaid) {
                paidTotal = paidTotal.add(paidAmt);
                paidInvoices.add(new InvoiceDTO(
                    monthKey, closingDate, adj.originalDate(), adj.effectiveDate(),
                    adj.adjusted(), adj.reason(), "PAID", monthSum, paidAmt, BigDecimal.ZERO,
                    BigDecimal.ZERO, monthlyRate, interestAmt, false, rec.paidAt, rec.paymentTransactionId, items
                ));
            } else if (monthKey.equals(openKey)) {
                currentInvoice = new InvoiceDTO(
                    monthKey, closingDate, adj.originalDate(), adj.effectiveDate(),
                    adj.adjusted(), adj.reason(), "OPEN", monthSum, paidAmt, remaining,
                    minPay, monthlyRate, interestAmt, remaining.compareTo(BigDecimal.ZERO) > 0,
                    rec != null ? rec.paidAt : null, rec != null ? rec.paymentTransactionId : null, items
                );
            } else if (ym.isAfter(openYm) && !items.isEmpty()) {
                futureTotal = futureTotal.add(remaining);
                futureInvoices.add(new InvoiceDTO(
                    monthKey, closingDate, adj.originalDate(), adj.effectiveDate(),
                    adj.adjusted(), adj.reason(), "FUTURE", monthSum, paidAmt, remaining,
                    minPay, monthlyRate, interestAmt, remaining.compareTo(BigDecimal.ZERO) > 0,
                    null, null, items
                ));
            } else if (ym.isBefore(openYm) && remaining.compareTo(BigDecimal.ZERO) > 0) {
                futureInvoices.add(0, new InvoiceDTO(
                    monthKey, closingDate, adj.originalDate(), adj.effectiveDate(),
                    adj.adjusted(), adj.reason(), "CLOSED", monthSum, paidAmt, remaining,
                    minPay, monthlyRate, interestAmt, true, null, null, items
                ));
            }
        }

        if (currentInvoice == null) {
            AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(openYm, dueDay));
            currentInvoice = new InvoiceDTO(
                openKey, closingDateFor(openYm, dueDay), adj.originalDate(), adj.effectiveDate(),
                adj.adjusted(), adj.reason(), "OPEN", BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, monthlyRate, BigDecimal.ZERO, false, null, null, List.of()
            );
        }

        paidInvoices.sort(Comparator.comparing(InvoiceDTO::referenceMonth).reversed());

        return new CardDetailsDTO(
            CardResponseDTO.from(billingCard), virtuals, virtuals.size(), 10,
            true, dueDay, closingDay, openKey,
            currentInvoice.remainingAmount(), futureTotal, paidTotal,
            currentInvoice, futureInvoices, paidInvoices, purchaseDtos
        );
    }

    /** Aceita pagamento total, parcial ou mínimo (com juros rotativos da categoria travados em 100% do principal). */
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
        BigDecimal alreadyInterest = (existing != null && existing.interestCharged != null) ? existing.interestCharged : BigDecimal.ZERO;
        BigDecimal currentBalance = billed.add(alreadyInterest).subtract(alreadyPaid).max(BigDecimal.ZERO);

        BigDecimal payAmount = (requestedAmount == null) ? currentBalance : requestedAmount.setScale(2, RoundingMode.HALF_UP);
        if (payAmount.compareTo(BigDecimal.ZERO) <= 0 || payAmount.compareTo(currentBalance) > 0) {
            throw new IllegalArgumentException("Informe um valor entre R$ 0,01 e R$ " + currentBalance + ".");
        }
        if (account.balance.compareTo(payAmount) < 0) {
            throw new IllegalArgumentException("Saldo insuficiente na conta para pagar R$ " + payAmount + ".");
        }

        YearMonth ym = YearMonth.parse(referenceMonth);
        YearMonth openYm = currentOpenMonth(card.dueDay);
        boolean isAdvance = ym.isAfter(openYm);

        BigDecimal minPayment = currentBalance.multiply(MINIMUM_PAYMENT_RATE).setScale(2, RoundingMode.CEILING);
        if (!isAdvance && payAmount.compareTo(minPayment) < 0 && payAmount.compareTo(currentBalance) < 0) {
            throw new IllegalArgumentException(
                "Para evitar atraso na fatura atual, o pagamento mínimo é R$ " + minPayment + " (15%)."
            );
        }

        account.balance = account.balance.subtract(payAmount);
        account.persist();

        // Libera limite proporcionalmente no físico (e virtuais quando quita)
        BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
        card.usedLimit = used.subtract(payAmount).max(BigDecimal.ZERO);
        card.persist();

        BigDecimal newPaid = alreadyPaid.add(payAmount);
        BigDecimal remaining = currentBalance.subtract(payAmount).max(BigDecimal.ZERO);
        BigDecimal projectedInterest = BigDecimal.ZERO;
        String mode = "TOTAL";

        if (remaining.compareTo(BigDecimal.ZERO) > 0) {
            mode = isAdvance ? "PARTIAL_ADVANCE" : (payAmount.compareTo(minPayment) == 0 ? "MINIMUM" : "PARTIAL");
            if (!isAdvance) {
                BigDecimal rate = card.monthlyInterestRate != null
                    ? card.monthlyInterestRate
                    : CardTierCatalog.resolve(card.tier).monthlyInterestRate();
                BigDecimal rawInterest = remaining.multiply(rate).setScale(2, RoundingMode.HALF_UP);
                // Trava legal de 100% sobre o principal original (Lei nº 14.690/2023)
                BigDecimal maxTotalInterest = billed;
                BigDecimal roomLeft = maxTotalInterest.subtract(alreadyInterest).max(BigDecimal.ZERO);
                projectedInterest = rawInterest.min(roomLeft);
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
        }

        String idemp = "INV-" + cardId.toString().substring(0, 8) + "-" + referenceMonth + "-" + UUID.randomUUID().toString().substring(0, 6);
        Transaction tx = new Transaction(accountId, payAmount, "DEBIT", idemp);
        tx.status = "COMPLETED";
        tx.infoPagador = "Pagamento de Fatura · " + (isAdvance ? "Antecipação" : mode)
            + " · Cartão " + card.brand + " " + card.tier + " (" + card.cardNumberMasked + ") · Ref. " + referenceMonth;
        tx.persist();

        AdjustedDueDate adj = businessDayUtils.adjustToNextBusinessDay(nominalDueDateFor(ym, card.dueDay));
        CardInvoice inv = existing != null ? existing : new CardInvoice();
        inv.accountId = accountId;
        inv.cardId = cardId;
        inv.referenceMonth = referenceMonth;
        inv.closingDate = closingDateFor(ym, card.dueDay);
        inv.dueDate = adj.effectiveDate();
        inv.totalBilled = billed;
        inv.paidAmount = newPaid;
        inv.carriedBalance = remaining;
        inv.interestCharged = alreadyInterest.add(projectedInterest);
        inv.status = remaining.compareTo(BigDecimal.ZERO) == 0 ? "PAID" : "PARTIAL";
        inv.paidAt = Instant.now();
        inv.paymentTransactionId = tx.id;
        inv.persist();

        new AuditLog(
            accountId,
            "CARD_INVOICE_PAID",
            mode + " | Fatura " + referenceMonth + " | Pago: R$ " + payAmount + " | Restante: R$ " + remaining
                + (projectedInterest.compareTo(BigDecimal.ZERO) > 0 ? " | Juros rotativo: R$ " + projectedInterest : "")
        ).persist();

        return new PayInvoiceResult(
            referenceMonth, mode, payAmount, remaining, projectedInterest,
            account.balance, card.creditLimit.subtract(card.usedLimit).max(BigDecimal.ZERO), tx.id,
            remaining.compareTo(BigDecimal.ZERO) == 0
                ? "Fatura quitada com sucesso! Limite liberado."
                : "Pagamento parcial registrado (restam R$ " + remaining + ")."
        );
    }
}