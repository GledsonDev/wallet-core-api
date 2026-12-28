package com.wallet.modules.credit;

import com.wallet.application.CardService;
import com.wallet.domain.*;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils;
import com.wallet.infrastructure.security.SecurityTokenService;
import com.wallet.modules.investments.InvestmentService;
import com.wallet.modules.statement.StatementExtrasController;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@ApplicationScoped
public class CreditService {

    public static final BigDecimal OVERDRAFT_MONTHLY_RATE = new BigDecimal("0.0799");
    public static final BigDecimal OVERDRAFT_ANNUAL_RATE = new BigDecimal("1.5155");
    public static final BigDecimal OVERDRAFT_CET_MONTHLY = new BigDecimal("0.0865");
    public static final BigDecimal OVERDRAFT_CET_ANNUAL = new BigDecimal("1.7060");
    public static final BigDecimal DEFAULT_OVERDRAFT_PRE_APPROVED = new BigDecimal("3000.00");

    private static final BigDecimal IOF_FIXED_RATE = new BigDecimal("0.0038");
    private static final BigDecimal IOF_DAILY_RATE = new BigDecimal("0.000082");
    private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    @Inject SecurityTokenService stokenService;
    @Inject CardService cardService;
    @Inject InvestmentService investmentService;
    @Inject BrazilianBusinessDayUtils businessDayUtils;

    public record CreditLineItem(
        String code, String name, String status,
        BigDecimal preApprovedLimit, BigDecimal usedAmount, BigDecimal availableAmount,
        String rateLabel, String notes
    ) {}

    public record CreditOverviewDTO(
        int daysOverdue,
        boolean creditBlockedByDelinquency,
        int creditScore,
        String scoreBand,
        String cpfStatus,
        List<String> scoreInsights,
        boolean overdraftEnabled,
        boolean overdraftEligible,
        BigDecimal overdraftPreApproved,
        BigDecimal overdraftLimit,
        BigDecimal overdraftUsed,
        BigDecimal overdraftAvailable,
        BigDecimal overdraftMonthlyRate,
        BigDecimal overdraftAnnualRate,
        BigDecimal overdraftCetMonthly,
        BigDecimal overdraftCetAnnual,
        String overdraftTransparencyNote,
        BigDecimal totalBankPreApproved,
        BigDecimal totalBankContracted,
        BigDecimal totalBankAvailable,
        BigDecimal totalDebtBalance,
        List<CreditLineItem> creditLines,
        List<CreditContract> contracts
    ) {}

    public record CreditProposalInput(
        String productType,
        BigDecimal amount,
        BigDecimal assetValue,
        BigDecimal downPayment,
        BigDecimal fgtsAmount,
        String amortizationSystem,
        Integer installments,
        Integer dueDay,
        Integer graceDays,
        BigDecimal declaredIncome,
        String occupation,
        String assetDescription,
        String purpose,
        String password,
        String stoken
    ) {}

    public record ScheduleRowDTO(
        int number,
        LocalDate dueDate,
        BigDecimal installmentAmount,
        BigDecimal amortizationAmount,
        BigDecimal interestAmount,
        BigDecimal remainingPrincipal,
        String status
    ) {}

    public record ContractDetailDTO(
        UUID id,
        String contractNumber,
        String productType,
        String title,
        String status,
        String amortizationSystem,
        String proposalSummary,
        String analysisStage,
        LocalDate contractedDate,
        int dueDay,
        LocalDate firstDueDate,
        LocalDate nextDueDate,
        LocalDate lastDueDate,
        BigDecimal principalAmount,
        BigDecimal assetValue,
        BigDecimal downPayment,
        BigDecimal presentPrincipalBalance,
        BigDecimal remainingNominalTotal,
        BigDecimal payoffDiscountToday,
        BigDecimal totalInterestSaved,
        BigDecimal iofAmount,
        BigDecimal monthlyRate,
        BigDecimal annualRate,
        BigDecimal cetMonthly,
        BigDecimal cetAnnual,
        int totalInstallments,
        int paidInstallments,
        int anticipatedInstallments,
        int remainingInstallments,
        BigDecimal currentInstallmentAmount,
        List<ScheduleRowDTO> schedule
    ) {}

    public record PrepaymentRequest(
        String mode,       // INSTALLMENTS | AMOUNT | FULL_PAYOFF
        String strategy,   // REDUCE_TERM | REDUCE_INSTALLMENT (for AMOUNT) | LAST_TO_FIRST | NEXT_UPCOMING (for INSTALLMENTS)
        Integer installmentsCount,
        BigDecimal amount,
        String password,
        String stoken
    ) {}

    public record PrepaymentSimulationDTO(
        String mode,
        String strategy,
        BigDecimal originalNominalAmount,
        BigDecimal discountAmount,
        BigDecimal amountToPayNow,
        BigDecimal currentPresentBalance,
        BigDecimal newPresentBalance,
        int currentRemainingInstallments,
        int newRemainingInstallments,
        int monthsReduced,
        BigDecimal currentInstallmentAmount,
        BigDecimal newInstallmentAmount,
        BigDecimal monthlyRelief,
        LocalDate currentEndDate,
        LocalDate newEndDate,
        BigDecimal totalInterestSaved,
        String summary
    ) {}

    public boolean hasDelinquency(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) return true;
        if (acc.daysOverdue != null && acc.daysOverdue > 0) return true;
        return CardInvoice.count("accountId = ?1 and (status = 'OVERDUE_PARTIAL' or status = 'OVERDUE')", accountId) > 0;
    }

    private BigDecimal computePricePmt(BigDecimal pv, BigDecimal rate, int n) {
        if (n <= 0 || pv.compareTo(BigDecimal.ZERO) <= 0) return BigDecimal.ZERO;
        if (rate.compareTo(BigDecimal.ZERO) <= 0) return pv.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
        MathContext mc = MathContext.DECIMAL128;
        BigDecimal onePlusI = BigDecimal.ONE.add(rate, mc);
        BigDecimal pow = onePlusI.pow(n, mc);
        return pv.multiply(rate.multiply(pow, mc), mc)
            .divide(pow.subtract(BigDecimal.ONE, mc), 2, RoundingMode.HALF_UP);
    }

    private BigDecimal computeAnnualRate(BigDecimal monthlyRate) {
        double ann = Math.pow(1.0 + monthlyRate.doubleValue(), 12.0) - 1.0;
        return BigDecimal.valueOf(ann).setScale(4, RoundingMode.HALF_UP);
    }

    private LocalDate resolveDueDateForMonth(LocalDate base, int monthsOffset, int dueDay) {
        LocalDate targetMonth = base.plusMonths(monthsOffset);
        int safeDay = Math.min(dueDay, targetMonth.lengthOfMonth());
        return businessDayUtils.adjustToNextBusinessDay(targetMonth.withDayOfMonth(safeDay)).effectiveDate();
    }

    private LocalDate computeFirstDueDate(LocalDate startDate, int dueDay, int graceDays) {
        int safeGrace = Math.max(25, Math.min(graceDays, 65));
        LocalDate minDate = startDate.plusDays(safeGrace);
        LocalDate candidate = minDate.withDayOfMonth(Math.min(dueDay, minDate.lengthOfMonth()));
        if (candidate.isBefore(minDate)) {
            LocalDate next = minDate.plusMonths(1);
            candidate = next.withDayOfMonth(Math.min(dueDay, next.lengthOfMonth()));
        }
        return businessDayUtils.adjustToNextBusinessDay(candidate).effectiveDate();
    }

    private void ensureContractMetadata(CreditContract c) {
        LocalDate contracted = c.createdAt != null
            ? c.createdAt.atZone(ZoneId.systemDefault()).toLocalDate()
            : LocalDate.now();
        boolean changed = false;

        if (c.contractNumber == null || c.contractNumber.isBlank()) {
            c.contractNumber = "CTR-999-" + contracted.getYear() + "-" + String.format("%06d", Math.abs(c.id.hashCode()) % 1_000_000);
            changed = true;
        }
        if (c.dueDay == null || c.dueDay < 1 || c.dueDay > 28) {
            c.dueDay = 10;
            changed = true;
        }
        if (c.firstDueDate == null) {
            c.firstDueDate = computeFirstDueDate(contracted, c.dueDay, 30);
            changed = true;
        }
        int totalN = c.installments != null ? Math.max(1, c.installments) : 12;
        if (c.lastDueDate == null) {
            c.lastDueDate = resolveDueDateForMonth(c.firstDueDate, Math.max(0, totalN - 1), c.dueDay);
            changed = true;
        }
        if (c.iofAmount == null) {
            if ("REAL_ESTATE".equals(c.productType)) {
                c.iofAmount = BigDecimal.ZERO;
            } else {
                int avgDays = Math.min(365, (int) Math.round(((totalN + 1) / 2.0) * 30.0));
                BigDecimal iofRate = IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(avgDays)));
                c.iofAmount = c.principalAmount.multiply(iofRate).setScale(2, RoundingMode.HALF_UP);
            }
            changed = true;
        }
        if (c.cetMonthly == null || c.cetAnnual == null) {
            BigDecimal iofSpread = c.principalAmount.compareTo(BigDecimal.ZERO) > 0
                ? c.iofAmount.divide(c.principalAmount, 6, RoundingMode.HALF_UP).divide(BigDecimal.valueOf(Math.max(1, totalN)), 4, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
            c.cetMonthly = c.monthlyRate.add(iofSpread).setScale(4, RoundingMode.HALF_UP);
            c.cetAnnual = computeAnnualRate(c.cetMonthly);
            changed = true;
        }
        if (c.presentPrincipalBalance == null) {
            int remN = Math.max(0, totalN - (c.paidInstallments != null ? c.paidInstallments : 0));
            if ("PAID_OFF".equals(c.status) || remN == 0) {
                c.presentPrincipalBalance = BigDecimal.ZERO;
            } else if ("SAC".equalsIgnoreCase(c.amortizationSystem)) {
                BigDecimal ratio = BigDecimal.valueOf(remN).divide(BigDecimal.valueOf(totalN), 8, RoundingMode.HALF_UP);
                c.presentPrincipalBalance = c.principalAmount.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
            } else {
                // Valor presente das parcelas restantes na Tabela Price
                double i = c.monthlyRate.doubleValue();
                double pvFactor = i > 0 ? (1.0 - Math.pow(1.0 + i, -remN)) / i : remN;
                c.presentPrincipalBalance = c.installmentAmount.multiply(BigDecimal.valueOf(pvFactor))
                    .min(c.principalAmount)
                    .setScale(2, RoundingMode.HALF_UP);
            }
            changed = true;
        }
        if (c.totalInterestSaved == null) {
            c.totalInterestSaved = BigDecimal.ZERO;
            changed = true;
        }
        if (c.anticipatedInstallments == null) {
            c.anticipatedInstallments = 0;
            changed = true;
        }
        if (changed) c.persist();
    }

    @Transactional
    public CreditOverviewDTO getOverview(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        StatementExtrasController.normalizeAccountOverdraftBalance(acc);

        List<CreditContract> contracts = CreditContract.find("accountId = ?1 order by createdAt desc", accountId).list();
        for (CreditContract c : contracts) ensureContractMetadata(c);

        List<Card> primaryCards = Card.list("accountId = ?1 and parentCardId is null and isExternal = false", accountId);

        BigDecimal cardsLimit = BigDecimal.ZERO;
        BigDecimal cardsUsed = BigDecimal.ZERO;
        for (Card c : primaryCards) {
            cardsLimit = cardsLimit.add(c.creditLimit != null ? c.creditLimit : BigDecimal.ZERO);
            cardsUsed = cardsUsed.add(c.usedLimit != null ? c.usedLimit : BigDecimal.ZERO);
        }

        BigDecimal personalUsed = BigDecimal.ZERO;
        BigDecimal realEstateUsed = BigDecimal.ZERO;
        BigDecimal vehicleUsed = BigDecimal.ZERO;
        BigDecimal totalContractsDebt = BigDecimal.ZERO;
        for (CreditContract c : contracts) {
            if ("ACTIVE".equals(c.status)) {
                totalContractsDebt = totalContractsDebt.add(c.presentPrincipalBalance != null ? c.presentPrincipalBalance : c.remainingBalance);
                switch (c.productType) {
                    case "REAL_ESTATE" -> realEstateUsed = realEstateUsed.add(c.principalAmount);
                    case "VEHICLE_FINANCING" -> vehicleUsed = vehicleUsed.add(c.principalAmount);
                    default -> personalUsed = personalUsed.add(c.principalAmount);
                }
            }
        }

        boolean delinquent = hasDelinquency(accountId);
        int daysOverdue = acc.daysOverdue == null ? 0 : acc.daysOverdue;
        BigDecimal invested = investmentService.getTotalInvested(accountId);

        boolean odEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
        BigDecimal odPreApproved = (!delinquent)
            ? (acc.overdraftPreApproved != null ? acc.overdraftPreApproved : DEFAULT_OVERDRAFT_PRE_APPROVED)
            : BigDecimal.ZERO;
        boolean odEligible = !delinquent && odPreApproved.compareTo(BigDecimal.ZERO) > 0;

        BigDecimal odLimit = odEnabled ? (acc.overdraftLimit != null ? acc.overdraftLimit : BigDecimal.ZERO) : BigDecimal.ZERO;
        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
        BigDecimal odAvail = odEnabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        BigDecimal personalPre = delinquent ? BigDecimal.ZERO : new BigDecimal("25000.00");
        BigDecimal vehiclePre = delinquent ? BigDecimal.ZERO : new BigDecimal("80000.00");
        BigDecimal realEstatePre = delinquent ? BigDecimal.ZERO : new BigDecimal("450000.00");

        int score = 740;
        List<String> insights = new ArrayList<>();
        if (delinquent) {
            score -= Math.min(420, 180 + (daysOverdue * 3));
            insights.add("Existem pendências em aberto. Regularize suas faturas para liberar novas ofertas.");
        } else {
            score += 65;
            insights.add("Pagamentos em dia mantêm seu relacionamento positivo com o banco.");
        }
        if (invested.compareTo(new BigDecimal("1000.00")) >= 0) {
            score += 55;
            insights.add("Seus investimentos fortalecem a avaliação de crédito.");
        }
        if (cardsLimit.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal util = cardsUsed.divide(cardsLimit, 2, RoundingMode.HALF_UP);
            if (util.compareTo(new BigDecimal("0.35")) <= 0) {
                score += 45;
                insights.add("Uso equilibrado do limite de cartões.");
            } else if (util.compareTo(new BigDecimal("0.80")) >= 0) {
                score -= 70;
                insights.add("Uso elevado do limite de cartões neste momento.");
            }
        }
        if (odUsed.compareTo(BigDecimal.ZERO) > 0) {
            score -= 50;
            insights.add("Há saldo em uso no Cheque Especial.");
        }
        score = Math.max(150, Math.min(990, score));
        String scoreBand = score >= 800 ? "Excelente" : score >= 650 ? "Bom" : score >= 450 ? "Atenção" : "Restrito";
        String cpfStatus = delinquent ? "Com pendências" : "Regular";

        List<CreditLineItem> lines = List.of(
            new CreditLineItem(
                "CARDS", "Cartões de Crédito", primaryCards.isEmpty() ? "Disponível" : "Ativo",
                cardsLimit, cardsUsed, cardsLimit.subtract(cardsUsed),
                "Conforme categoria do cartão",
                primaryCards.size() + " cartão(ões) Banco Samsung"
            ),
            new CreditLineItem(
                "OVERDRAFT", "Cheque Especial",
                odEnabled ? "Ativo" : (odEligible ? "Disponível" : "Indisponível"),
                odEligible ? odPreApproved : odLimit, odUsed, odEnabled ? odAvail : (odEligible ? odPreApproved : BigDecimal.ZERO),
                "7,99% a.m. · CET 8,65% a.m.",
                odEnabled ? "Acionado automaticamente se faltar saldo" : (odEligible ? "Disponível para contratação" : "Indisponível no momento")
            ),
            new CreditLineItem(
                "PERSONAL_LOAN", "Empréstimo Pessoal",
                personalUsed.compareTo(BigDecimal.ZERO) > 0 ? "Ativo" : (delinquent ? "Indisponível" : "Pré-aprovado"),
                personalPre, personalUsed, personalPre.subtract(personalUsed).max(BigDecimal.ZERO),
                "A partir de 2,99% a.m.",
                "Sujeito à confirmação de renda e análise"
            ),
            new CreditLineItem(
                "VEHICLE_FINANCING", "Financiamento de Veículo",
                vehicleUsed.compareTo(BigDecimal.ZERO) > 0 ? "Ativo" : (delinquent ? "Indisponível" : "Sujeito à análise"),
                vehiclePre, vehicleUsed, vehiclePre.subtract(vehicleUsed).max(BigDecimal.ZERO),
                "A partir de 1,59% a.m.",
                "Exige entrada mínima de 20% e avaliação do veículo"
            ),
            new CreditLineItem(
                "REAL_ESTATE", "Financiamento Imobiliário",
                realEstateUsed.compareTo(BigDecimal.ZERO) > 0 ? "Ativo" : (delinquent ? "Indisponível" : "Sujeito à análise"),
                realEstatePre, realEstateUsed, realEstatePre.subtract(realEstateUsed).max(BigDecimal.ZERO),
                "A partir de 0,89% a.m. + TR",
                "Exige entrada mínima de 20%, avaliação de engenharia e análise jurídica"
            )
        );

        BigDecimal totalPre = cardsLimit.add(odEligible ? odPreApproved : odLimit).add(personalPre).add(vehiclePre).add(realEstatePre);
        BigDecimal totalUsed = cardsUsed.add(odUsed).add(personalUsed).add(vehicleUsed).add(realEstateUsed);
        BigDecimal totalAvail = totalPre.subtract(totalUsed).max(BigDecimal.ZERO);

        String transparency = "O Cheque Especial é acionado automaticamente somente quando um pagamento ou transferência ultrapassar o saldo em conta e é coberto automaticamente no próximo crédito recebido. "
            + "Taxa máxima de 7,99% a.m. (teto de 8% a.m. — Res. CMN nº 4.765/2019), IOF de 0,38% + 0,0082% ao dia, CET estimado de 8,65% a.m. (170,60% a.a.) e tarifa de disponibilização isenta.";

        return new CreditOverviewDTO(
            daysOverdue, delinquent, score, scoreBand, cpfStatus, insights,
            odEnabled, odEligible, odPreApproved, odLimit, odUsed, odAvail,
            OVERDRAFT_MONTHLY_RATE, OVERDRAFT_ANNUAL_RATE, OVERDRAFT_CET_MONTHLY, OVERDRAFT_CET_ANNUAL,
            transparency,
            totalPre, totalUsed, totalAvail,
            totalContractsDebt.add(odUsed),
            lines,
            contracts
        );
    }

    /** Detalhamento completo do contrato de empréstimo / financiamento + Cronograma de parcelas. */
    @Transactional
    public ContractDetailDTO getContractDetails(UUID accountId, UUID contractId) {
        CreditContract c = CreditContract.findById(contractId);
        if (c == null || !c.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Contrato de crédito não encontrado.");
        }
        ensureContractMetadata(c);

        int totalN = Math.max(1, c.installments);
        int paidN = Math.max(0, c.paidInstallments);
        int remN = Math.max(0, totalN - paidN);
        boolean isSac = "SAC".equalsIgnoreCase(c.amortizationSystem);

        LocalDate contractedDate = c.createdAt != null
            ? c.createdAt.atZone(ZoneId.systemDefault()).toLocalDate()
            : LocalDate.now();

        List<ScheduleRowDTO> schedule = new ArrayList<>();
        BigDecimal runningPrincipal = c.presentPrincipalBalance != null ? c.presentPrincipalBalance : BigDecimal.ZERO;

        // Parcelas já pagas (resumo histórico)
        for (int k = 1; k <= paidN; k++) {
            LocalDate due = resolveDueDateForMonth(c.firstDueDate, k - 1, c.dueDay);
            schedule.add(new ScheduleRowDTO(
                k, due, c.installmentAmount, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "PAID"
            ));
        }

        // Parcelas restantes projetadas a partir do saldo devedor presente real
        BigDecimal nominalRemainingSum = BigDecimal.ZERO;
        BigDecimal sacAmort = (isSac && remN > 0)
            ? runningPrincipal.divide(BigDecimal.valueOf(remN), 2, RoundingMode.HALF_UP)
            : BigDecimal.ZERO;

        for (int step = 1; step <= remN; step++) {
            int instNum = paidN + step;
            LocalDate due = resolveDueDateForMonth(c.firstDueDate, instNum - 1, c.dueDay);
            BigDecimal interestPart = runningPrincipal.multiply(c.monthlyRate).setScale(2, RoundingMode.HALF_UP);
            BigDecimal amortPart;
            BigDecimal pmtVal;

            if (isSac) {
                amortPart = (step == remN) ? runningPrincipal : sacAmort.min(runningPrincipal);
                pmtVal = amortPart.add(interestPart);
            } else {
                pmtVal = (step == remN) ? runningPrincipal.add(interestPart) : c.installmentAmount;
                amortPart = pmtVal.subtract(interestPart).max(BigDecimal.ZERO).min(runningPrincipal);
                if (step == remN) {
                    amortPart = runningPrincipal;
                    pmtVal = amortPart.add(interestPart);
                }
            }
            runningPrincipal = runningPrincipal.subtract(amortPart).max(BigDecimal.ZERO);
            nominalRemainingSum = nominalRemainingSum.add(pmtVal);

            String rowStatus = "PAID_OFF".equals(c.status) ? "PAID" : (step == 1 ? "NEXT" : "UPCOMING");
            schedule.add(new ScheduleRowDTO(instNum, due, pmtVal, amortPart, interestPart, runningPrincipal, rowStatus));
        }

        LocalDate nextDue = (remN > 0 && "ACTIVE".equals(c.status))
            ? resolveDueDateForMonth(c.firstDueDate, paidN, c.dueDay)
            : null;
        LocalDate lastDue = remN > 0
            ? resolveDueDateForMonth(c.firstDueDate, totalN - 1, c.dueDay)
            : c.lastDueDate;

        BigDecimal presentBal = c.presentPrincipalBalance != null ? c.presentPrincipalBalance : BigDecimal.ZERO;
        BigDecimal payoffDiscount = nominalRemainingSum.subtract(presentBal).max(BigDecimal.ZERO);

        return new ContractDetailDTO(
            c.id, c.contractNumber, c.productType, c.title, c.status,
            c.amortizationSystem != null ? c.amortizationSystem : "PRICE",
            c.proposalSummary, c.analysisStage,
            contractedDate, c.dueDay, c.firstDueDate, nextDue, lastDue,
            c.principalAmount, c.assetValue, c.downPayment,
            presentBal, nominalRemainingSum, payoffDiscount,
            c.totalInterestSaved != null ? c.totalInterestSaved : BigDecimal.ZERO,
            c.iofAmount != null ? c.iofAmount : BigDecimal.ZERO,
            c.monthlyRate, computeAnnualRate(c.monthlyRate),
            c.cetMonthly, c.cetAnnual,
            totalN, paidN, c.anticipatedInstallments != null ? c.anticipatedInstallments : 0, remN,
            remN > 0 && schedule.size() > paidN ? schedule.get(paidN).installmentAmount() : c.installmentAmount,
            schedule
        );
    }

    /** Simula antecipação por Parcelas, por Valor (Reduzir Prazo ou Reduzir Parcela) ou Quitação Total Hoje. */
    @Transactional
    public PrepaymentSimulationDTO simulatePrepayment(UUID accountId, UUID contractId, PrepaymentRequest req) {
        CreditContract c = CreditContract.findById(contractId);
        if (c == null || !c.accountId.equals(accountId) || !"ACTIVE".equals(c.status)) {
            throw new IllegalArgumentException("Contrato ativo não encontrado para simulação.");
        }
        ensureContractMetadata(c);
        ContractDetailDTO detail = getContractDetails(accountId, contractId);

        int remN = detail.remainingInstallments();
        if (remN <= 0) throw new IllegalArgumentException("Este contrato já está quitado.");

        String mode = (req != null && req.mode() != null) ? req.mode().trim().toUpperCase(Locale.ROOT) : "INSTALLMENTS";
        String strategy = (req != null && req.strategy() != null) ? req.strategy().trim().toUpperCase(Locale.ROOT) : "REDUCE_TERM";
        BigDecimal pv = detail.presentPrincipalBalance();
        BigDecimal curPmt = detail.currentInstallmentAmount();
        BigDecimal curNomTotal = detail.remainingNominalTotal();
        LocalDate curEnd = detail.lastDueDate();
        boolean isSac = "SAC".equalsIgnoreCase(c.amortizationSystem);
        double r = c.monthlyRate.doubleValue();

        if ("FULL_PAYOFF".equals(mode)) {
            BigDecimal discount = curNomTotal.subtract(pv).max(BigDecimal.ZERO);
            return new PrepaymentSimulationDTO(
                "FULL_PAYOFF", "FULL_PAYOFF",
                curNomTotal, discount, pv, pv, BigDecimal.ZERO,
                remN, 0, remN,
                curPmt, BigDecimal.ZERO, curPmt,
                curEnd, LocalDate.now(), discount,
                "Quitação integral hoje com 100% de abatimento dos juros futuros (economia de R$ " + discount + ")."
            );
        }

        if ("INSTALLMENTS".equals(mode)) {
            int count = (req != null && req.installmentsCount() != null) ? req.installmentsCount() : 1;
            if (count < 1 || count > remN) {
                throw new IllegalArgumentException("Escolha entre 1 e " + remN + " parcela(s) para antecipar.");
            }
            if (count == remN) {
                return simulatePrepayment(accountId, contractId, new PrepaymentRequest("FULL_PAYOFF", "FULL_PAYOFF", remN, null, null, null));
            }

            List<ScheduleRowDTO> upcoming = detail.schedule().stream()
                .filter(row -> "NEXT".equals(row.status()) || "UPCOMING".equals(row.status()))
                .toList();

            boolean fromLast = !"NEXT_UPCOMING".equals(strategy);
            BigDecimal nominalSelected = BigDecimal.ZERO;
            BigDecimal pvSelected = BigDecimal.ZERO;

            for (int idx = 0; idx < count; idx++) {
                int posInUpcoming = fromLast ? (upcoming.size() - 1 - idx) : idx;
                ScheduleRowDTO row = upcoming.get(posInUpcoming);
                int monthsAhead = posInUpcoming + 1; // 1 = próxima, remN = última
                nominalSelected = nominalSelected.add(row.installmentAmount());
                double discounted = row.installmentAmount().doubleValue() / Math.pow(1.0 + r, monthsAhead);
                pvSelected = pvSelected.add(BigDecimal.valueOf(discounted));
            }
            pvSelected = pvSelected.setScale(2, RoundingMode.HALF_UP).min(pv);
            BigDecimal discount = nominalSelected.subtract(pvSelected).max(BigDecimal.ZERO);
            BigDecimal newPv = pv.subtract(pvSelected).max(BigDecimal.ZERO);
            int newRemN = remN - count;
            LocalDate newEnd = resolveDueDateForMonth(c.firstDueDate, c.paidInstallments + newRemN - 1, c.dueDay);

            return new PrepaymentSimulationDTO(
                "INSTALLMENTS", fromLast ? "LAST_TO_FIRST" : "NEXT_UPCOMING",
                nominalSelected, discount, pvSelected, pv, newPv,
                remN, newRemN, count,
                curPmt, curPmt, BigDecimal.ZERO,
                curEnd, newEnd, discount,
                "Antecipação de " + count + " parcela(s) (" + (fromLast ? "das últimas para as primeiras" : "próximas a vencer")
                    + "): você economiza R$ " + discount + " em juros e antecipa o término para " + newEnd.format(BR_DATE) + "."
            );
        }

        // MODE = AMOUNT (Amortização Extraordinária por Valor -> Reduzir Prazo OU Reduzir Parcela)
        BigDecimal extraVal = (req != null && req.amount() != null) ? req.amount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        if (extraVal.compareTo(new BigDecimal("10.00")) < 0) {
            throw new IllegalArgumentException("Informe um valor de amortização de pelo menos R$ 10,00.");
        }
        if (extraVal.compareTo(pv) >= 0) {
            return simulatePrepayment(accountId, contractId, new PrepaymentRequest("FULL_PAYOFF", "FULL_PAYOFF", remN, pv, null, null));
        }

        BigDecimal newPv = pv.subtract(extraVal).setScale(2, RoundingMode.HALF_UP);

        if ("REDUCE_INSTALLMENT".equals(strategy)) {
            BigDecimal newPmt;
            BigDecimal newNominalTotal;
            if (isSac) {
                BigDecimal newAmort = newPv.divide(BigDecimal.valueOf(remN), 2, RoundingMode.HALF_UP);
                newPmt = newAmort.add(newPv.multiply(c.monthlyRate).setScale(2, RoundingMode.HALF_UP));
                BigDecimal newTotalInt = newPv.multiply(c.monthlyRate).multiply(BigDecimal.valueOf(remN + 1))
                    .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
                newNominalTotal = newPv.add(newTotalInt);
            } else {
                newPmt = computePricePmt(newPv, c.monthlyRate, remN);
                newNominalTotal = newPmt.multiply(BigDecimal.valueOf(remN)).setScale(2, RoundingMode.HALF_UP);
            }
            BigDecimal interestSaved = curNomTotal.subtract(extraVal).subtract(newNominalTotal).max(BigDecimal.ZERO);
            BigDecimal relief = curPmt.subtract(newPmt).max(BigDecimal.ZERO);

            return new PrepaymentSimulationDTO(
                "AMOUNT", "REDUCE_INSTALLMENT",
                extraVal.add(interestSaved), interestSaved, extraVal, pv, newPv,
                remN, remN, 0,
                curPmt, newPmt, relief,
                curEnd, curEnd, interestSaved,
                "Amortizando R$ " + extraVal + " para reduzir o valor da parcela: sua parcela cai de R$ " + curPmt
                    + " para R$ " + newPmt + " (-R$ " + relief + "/mês), economizando R$ " + interestSaved + " em juros."
            );
        } else {
            // REDUCE_TERM (Reduzir Prazo — maior economia de juros!)
            int newRemN;
            BigDecimal newPmt;
            BigDecimal newNominalTotal;

            if (isSac) {
                BigDecimal oldAmort = pv.divide(BigDecimal.valueOf(remN), 4, RoundingMode.HALF_UP);
                newRemN = Math.max(1, (int) Math.ceil(newPv.doubleValue() / Math.max(1.0, oldAmort.doubleValue())));
                newRemN = Math.min(newRemN, remN);
                BigDecimal newAmort = newPv.divide(BigDecimal.valueOf(newRemN), 2, RoundingMode.HALF_UP);
                newPmt = newAmort.add(newPv.multiply(c.monthlyRate).setScale(2, RoundingMode.HALF_UP));
                BigDecimal newTotalInt = newPv.multiply(c.monthlyRate).multiply(BigDecimal.valueOf(newRemN + 1))
                    .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
                newNominalTotal = newPv.add(newTotalInt);
            } else {
                double pmtD = curPmt.doubleValue();
                double pvNewD = newPv.doubleValue();
                if (r > 0 && pmtD > pvNewD * r) {
                    double exactN = Math.log(pmtD / (pmtD - pvNewD * r)) / Math.log(1.0 + r);
                    newRemN = Math.max(1, Math.min(remN, (int) Math.ceil(exactN)));
                } else {
                    newRemN = Math.max(1, (int) Math.ceil(pvNewD / Math.max(1.0, pmtD)));
                }
                newPmt = computePricePmt(newPv, c.monthlyRate, newRemN);
                newNominalTotal = newPmt.multiply(BigDecimal.valueOf(newRemN)).setScale(2, RoundingMode.HALF_UP);
            }

            int reduced = Math.max(0, remN - newRemN);
            LocalDate newEnd = resolveDueDateForMonth(c.firstDueDate, c.paidInstallments + newRemN - 1, c.dueDay);
            BigDecimal interestSaved = curNomTotal.subtract(extraVal).subtract(newNominalTotal).max(BigDecimal.ZERO);

            return new PrepaymentSimulationDTO(
                "AMOUNT", "REDUCE_TERM",
                extraVal.add(interestSaved), interestSaved, extraVal, pv, newPv,
                remN, newRemN, reduced,
                curPmt, newPmt, curPmt.subtract(newPmt).max(BigDecimal.ZERO),
                curEnd, newEnd, interestSaved,
                "Amortizando R$ " + extraVal + " para reduzir o prazo: você elimina " + reduced + " parcela(s), "
                    + "antecipa o término para " + newEnd.format(BR_DATE) + " e economiza R$ " + interestSaved + " em juros."
            );
        }
    }

    /** Efetiva a antecipação / amortização / quitação total debitando da conta. */
    @Transactional
    public Map<String, Object> executePrepayment(UUID accountId, UUID contractId, PrepaymentRequest req) {
        if (req == null) throw new IllegalArgumentException("Informe os dados da antecipação.");
        stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

        PrepaymentSimulationDTO sim = simulatePrepayment(accountId, contractId, req);
        CreditContract c = CreditContract.findById(contractId);
        Account acc = Account.findById(accountId);
        if (c == null || acc == null) throw new IllegalArgumentException("Contrato ou conta não encontrados.");

        BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        if (bal.compareTo(sim.amountToPayNow()) < 0) {
            throw new IllegalArgumentException(
                "Saldo disponível insuficiente em conta (disponível: R$ " + bal + "; necessário: R$ " + sim.amountToPayNow() + ")."
            );
        }

        acc.balance = bal.subtract(sim.amountToPayNow());
        acc.overdraftUsed = acc.balance.compareTo(BigDecimal.ZERO) < 0 ? acc.balance.negate() : BigDecimal.ZERO;
        acc.persist();

        c.presentPrincipalBalance = sim.newPresentBalance();
        c.totalInterestSaved = (c.totalInterestSaved != null ? c.totalInterestSaved : BigDecimal.ZERO).add(sim.totalInterestSaved());
        c.anticipatedInstallments = (c.anticipatedInstallments != null ? c.anticipatedInstallments : 0) + sim.monthsReduced();

        if (sim.newRemainingInstallments() <= 0 || sim.newPresentBalance().compareTo(BigDecimal.ZERO) <= 0) {
            c.status = "PAID_OFF";
            c.paidInstallments = c.installments;
            c.presentPrincipalBalance = BigDecimal.ZERO;
            c.remainingBalance = BigDecimal.ZERO;
            c.lastDueDate = LocalDate.now();
        } else {
            c.installments = c.paidInstallments + sim.newRemainingInstallments();
            c.installmentAmount = sim.newInstallmentAmount();
            c.lastDueDate = sim.newEndDate();
            c.remainingBalance = sim.newInstallmentAmount().multiply(BigDecimal.valueOf(sim.newRemainingInstallments())).setScale(2, RoundingMode.HALF_UP);
        }
        c.persist();

        String txDesc = "FULL_PAYOFF".equals(sim.mode())
            ? "Quitação antecipada total · " + c.title + " (" + c.contractNumber + ") · Economia R$ " + sim.totalInterestSaved()
            : "INSTALLMENTS".equals(sim.mode())
            ? "Antecipação de " + sim.monthsReduced() + " parcela(s) · " + c.title + " (" + c.contractNumber + ") · Desconto R$ " + sim.discountAmount()
            : "Amortização extraordinária (" + ("REDUCE_INSTALLMENT".equals(sim.strategy()) ? "Redução de parcela" : "Redução de prazo")
                + ") · " + c.title + " (" + c.contractNumber + ")";

        Transaction tx = new Transaction(accountId, sim.amountToPayNow(), "DEBIT", "PREPAY-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = txDesc;
        tx.persist();

        new AuditLog(accountId, "CREDIT_PREPAYMENT", c.contractNumber + " | Pago R$ " + sim.amountToPayNow() + " | Economia R$ " + sim.totalInterestSaved()).persist();

        return Map.of(
            "contract", getContractDetails(accountId, contractId),
            "newBalance", acc.balance,
            "message", "FULL_PAYOFF".equals(sim.mode())
                ? "Contrato quitado integralmente! Você economizou R$ " + sim.totalInterestSaved() + " em juros."
                : "Antecipação concluída! Você economizou R$ " + sim.totalInterestSaved() + " em juros."
        );
    }

    @Transactional
    public Map<String, Object> configureOverdraft(UUID accountId, boolean enabled, BigDecimal desiredLimit, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        Account acc = Account.findById(accountId);
        if (acc == null || acc.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }
        StatementExtrasController.normalizeAccountOverdraftBalance(acc);

        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
        boolean delinquent = hasDelinquency(accountId);

        if (!enabled) {
            if (odUsed.compareTo(BigDecimal.ZERO) > 0) {
                throw new IllegalArgumentException("Cubra o saldo utilizado (R$ " + odUsed + ") antes de cancelar o Cheque Especial.");
            }
            acc.overdraftEnabled = false;
            acc.overdraftLimit = BigDecimal.ZERO;
            acc.persist();
            new AuditLog(accountId, "OVERDRAFT_CANCELLED", "Cheque especial cancelado").persist();
            return Map.of("overdraftEnabled", false, "overdraftLimit", BigDecimal.ZERO, "message", "Cheque Especial cancelado.");
        }

        if (delinquent) {
            throw new IllegalArgumentException("Limite de conta indisponível para contratação no momento.");
        }

        BigDecimal odPre = acc.overdraftPreApproved != null ? acc.overdraftPreApproved : DEFAULT_OVERDRAFT_PRE_APPROVED;
        if (desiredLimit == null || desiredLimit.compareTo(new BigDecimal("100.00")) < 0 || desiredLimit.compareTo(odPre) > 0) {
            throw new IllegalArgumentException("Escolha um limite entre R$ 100,00 e R$ " + odPre + ".");
        }
        BigDecimal rounded = desiredLimit.setScale(2, RoundingMode.HALF_UP);
        if (rounded.compareTo(odUsed) < 0) {
            throw new IllegalArgumentException("O limite não pode ser menor que o valor em uso (R$ " + odUsed + ").");
        }

        boolean wasEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
        acc.overdraftEnabled = true;
        acc.overdraftLimit = rounded;
        acc.persist();

        new AuditLog(accountId, wasEnabled ? "OVERDRAFT_LIMIT_ADJUSTED" : "OVERDRAFT_CONTRACTED", "Limite: R$ " + rounded).persist();
        return Map.of(
            "overdraftEnabled", true,
            "overdraftLimit", rounded,
            "message", wasEnabled ? "Limite atualizado para R$ " + rounded + "." : "Cheque Especial ativado com limite de R$ " + rounded + "."
        );
    }

    @Transactional
    public CreditContract submitProposal(UUID accountId, CreditProposalInput input) {
        stokenService.requirePasswordAndSToken(accountId, input.password(), input.stoken());

        if (hasDelinquency(accountId)) {
            throw new IllegalArgumentException("Crédito indisponível no momento devido a pendências em aberto.");
        }
        Account acc = Account.findById(accountId);
        if (acc == null || acc.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }
        if (input.declaredIncome() == null || input.declaredIncome().compareTo(new BigDecimal("1000.00")) < 0) {
            throw new IllegalArgumentException("Informe sua renda mensal bruta (mínimo R$ 1.000,00).");
        }
        if (input.occupation() == null || input.occupation().isBlank()) {
            throw new IllegalArgumentException("Informe sua ocupação / vínculo profissional.");
        }

        String type = input.productType() == null ? "PERSONAL_LOAN" : input.productType().trim().toUpperCase(Locale.ROOT);
        BigDecimal monthlyRate;
        int maxInstallments;
        String title;
        BigDecimal financedAmount;
        BigDecimal assetVal = input.assetValue();
        BigDecimal downPay = input.downPayment() != null ? input.downPayment() : BigDecimal.ZERO;
        BigDecimal fgts = input.fgtsAmount() != null ? input.fgtsAmount() : BigDecimal.ZERO;
        String amort = "SAC".equalsIgnoreCase(input.amortizationSystem()) ? "SAC" : "PRICE";
        String summary;
        boolean requiresUnderwriting;

        switch (type) {
            case "REAL_ESTATE" -> {
                if (assetVal == null || assetVal.compareTo(new BigDecimal("100000.00")) < 0) {
                    throw new IllegalArgumentException("Informe o valor do imóvel (mínimo R$ 100.000,00).");
                }
                BigDecimal totalEntry = downPay.add(fgts);
                BigDecimal minEntry = assetVal.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);
                if (totalEntry.compareTo(minEntry) < 0) {
                    throw new IllegalArgumentException("A entrada + FGTS deve ser de no mínimo 20% do imóvel (R$ " + minEntry + ").");
                }
                if (input.assetDescription() == null || input.assetDescription().isBlank()) {
                    throw new IllegalArgumentException("Informe o tipo e a cidade/UF do imóvel.");
                }
                financedAmount = assetVal.subtract(totalEntry).setScale(2, RoundingMode.HALF_UP);
                monthlyRate = new BigDecimal("0.0089");
                maxInstallments = 360;
                title = "Financiamento Imobiliário (" + amort + ")";
                summary = "Imóvel: " + input.assetDescription().trim() + " · Valor R$ " + assetVal
                    + " · Entrada R$ " + downPay + (fgts.compareTo(BigDecimal.ZERO) > 0 ? " + FGTS R$ " + fgts : "");
                requiresUnderwriting = true;
            }
            case "VEHICLE_FINANCING" -> {
                if (assetVal == null || assetVal.compareTo(new BigDecimal("15000.00")) < 0) {
                    throw new IllegalArgumentException("Informe o valor do veículo (mínimo R$ 15.000,00).");
                }
                BigDecimal minEntry = assetVal.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);
                if (downPay.compareTo(minEntry) < 0) {
                    throw new IllegalArgumentException("A entrada mínima para veículo é 20% (R$ " + minEntry + ").");
                }
                if (input.assetDescription() == null || input.assetDescription().isBlank()) {
                    throw new IllegalArgumentException("Informe marca, modelo e ano do veículo.");
                }
                financedAmount = assetVal.subtract(downPay).setScale(2, RoundingMode.HALF_UP);
                monthlyRate = new BigDecimal("0.0159");
                maxInstallments = 60;
                title = "Financiamento de Veículo";
                summary = "Veículo: " + input.assetDescription().trim() + " · Valor R$ " + assetVal + " · Entrada R$ " + downPay;
                requiresUnderwriting = true;
            }
            default -> {
                type = "PERSONAL_LOAN";
                if (input.amount() == null || input.amount().compareTo(new BigDecimal("300.00")) < 0) {
                    throw new IllegalArgumentException("Valor mínimo para Empréstimo Pessoal é R$ 300,00.");
                }
                financedAmount = input.amount().setScale(2, RoundingMode.HALF_UP);
                monthlyRate = new BigDecimal("0.0299");
                maxInstallments = 48;
                title = "Empréstimo Pessoal";
                summary = "Finalidade: " + (input.purpose() != null && !input.purpose().isBlank() ? input.purpose().trim() : "Uso livre")
                    + " · Ocupação: " + input.occupation().trim();
                requiresUnderwriting = financedAmount.compareTo(new BigDecimal("10000.00")) > 0;
            }
        }

        if (financedAmount.compareTo(new BigDecimal("100.00")) < 0) {
            throw new IllegalArgumentException("O valor financiado deve ser maior que R$ 100,00.");
        }

        int n = Math.max(2, Math.min(input.installments() != null ? input.installments() : 12, maxInstallments));
        int dueDay = input.dueDay() != null ? Math.max(1, Math.min(input.dueDay(), 28)) : 10;
        int graceDays = input.graceDays() != null ? Math.max(30, Math.min(input.graceDays(), 60)) : 30;
        LocalDate firstDue = computeFirstDueDate(LocalDate.now(), dueDay, graceDays);
        LocalDate lastDue = resolveDueDateForMonth(firstDue, n - 1, dueDay);

        // IOF (isento para crédito imobiliário residencial; 0,38% + 0,0082% a.d. para pessoal e veículo)
        BigDecimal iofAmt = BigDecimal.ZERO;
        if (!"REAL_ESTATE".equals(type)) {
            int avgDays = Math.min(365, (int) Math.round(((n + 1) / 2.0) * 30.0));
            BigDecimal iofRate = IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(avgDays)));
            iofAmt = financedAmount.multiply(iofRate).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal baseWithIof = financedAmount.add(iofAmt);
        BigDecimal firstInstallment;
        BigDecimal totalPayable;

        if ("SAC".equals(amort) && "REAL_ESTATE".equals(type)) {
            BigDecimal amortPart = baseWithIof.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
            BigDecimal firstInterest = baseWithIof.multiply(monthlyRate).setScale(2, RoundingMode.HALF_UP);
            firstInstallment = amortPart.add(firstInterest);
            BigDecimal avgInterest = baseWithIof.multiply(monthlyRate).multiply(BigDecimal.valueOf(n + 1))
                .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
            totalPayable = baseWithIof.add(avgInterest).setScale(2, RoundingMode.HALF_UP);
        } else {
            firstInstallment = computePricePmt(baseWithIof, monthlyRate, n);
            totalPayable = firstInstallment.multiply(BigDecimal.valueOf(n)).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal maxAllowedPmt = input.declaredIncome().multiply(new BigDecimal("0.30")).setScale(2, RoundingMode.HALF_UP);
        if (firstInstallment.compareTo(maxAllowedPmt) > 0) {
            throw new IllegalArgumentException(
                "A parcela estimada (R$ " + firstInstallment + ") excede 30% da renda mensal informada (limite de parcela: R$ "
                    + maxAllowedPmt + "). Aumente a entrada ou o prazo."
            );
        }

        BigDecimal iofSpread = iofAmt.divide(financedAmount, 6, RoundingMode.HALF_UP)
            .divide(BigDecimal.valueOf(n), 4, RoundingMode.HALF_UP);
        BigDecimal cetMonthly = monthlyRate.add(iofSpread).setScale(4, RoundingMode.HALF_UP);
        BigDecimal cetAnnual = computeAnnualRate(cetMonthly);

        CreditContract contract = new CreditContract();
        contract.accountId = accountId;
        contract.contractNumber = "CTR-999-" + LocalDate.now().getYear() + "-" + String.format("%06d", Math.abs(UUID.randomUUID().hashCode()) % 1_000_000);
        contract.productType = type;
        contract.title = title;
        contract.principalAmount = financedAmount;
        contract.presentPrincipalBalance = baseWithIof;
        contract.assetValue = assetVal;
        contract.downPayment = downPay;
        contract.amortizationSystem = amort;
        contract.declaredIncome = input.declaredIncome();
        contract.occupation = input.occupation().trim();
        contract.proposalSummary = summary.substring(0, Math.min(summary.length(), 320));
        contract.monthlyRate = monthlyRate;
        contract.iofAmount = iofAmt;
        contract.cetMonthly = cetMonthly;
        contract.cetAnnual = cetAnnual;
        contract.dueDay = dueDay;
        contract.firstDueDate = firstDue;
        contract.lastDueDate = lastDue;
        contract.installments = n;
        contract.paidInstallments = 0;
        contract.anticipatedInstallments = 0;
        contract.installmentAmount = firstInstallment;
        contract.remainingBalance = totalPayable;
        contract.totalInterestSaved = BigDecimal.ZERO;

        if (requiresUnderwriting) {
            contract.status = "UNDER_ANALYSIS";
            contract.analysisStage = "REAL_ESTATE".equals(type)
                ? "1/4 Análise de crédito e renda (próx.: documentação e avaliação do imóvel)"
                : "VEHICLE_FINANCING".equals(type)
                ? "1/3 Análise de crédito e vistoria do veículo"
                : "1/2 Validação de comprovante de renda";
            contract.persist();
            new AuditLog(accountId, "CREDIT_PROPOSAL_SUBMITTED", contract.contractNumber + " | R$ " + financedAmount).persist();
        } else {
            contract.status = "ACTIVE";
            contract.analysisStage = "Liberado em conta";
            contract.persist();
            creditWithAutomaticOverdraftRepayment(acc, financedAmount);

            Transaction tx = new Transaction(accountId, financedAmount, "CREDIT", "LOAN-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = "Liberação " + title + " (" + contract.contractNumber + " · " + n + "x de R$ " + firstInstallment + ")";
            tx.persist();
            new AuditLog(accountId, "CREDIT_CONTRACTED", contract.contractNumber + " | R$ " + financedAmount).persist();
        }
        return contract;
    }

    @Transactional
    public CreditContract sandboxDecideProposal(UUID accountId, UUID contractId, boolean approve) {
        CreditContract c = CreditContract.findById(contractId);
        if (c == null || !c.accountId.equals(accountId) || !"UNDER_ANALYSIS".equals(c.status)) {
            throw new IllegalArgumentException("Proposta em análise não encontrada.");
        }
        if (approve) {
            c.status = "ACTIVE";
            c.analysisStage = "Aprovado e liberado";
            c.persist();

            Account acc = Account.findById(accountId);
            if (acc != null && "PERSONAL_LOAN".equals(c.productType)) {
                creditWithAutomaticOverdraftRepayment(acc, c.principalAmount);
                Transaction tx = new Transaction(accountId, c.principalAmount, "CREDIT", "LOAN-" + UUID.randomUUID());
                tx.status = "COMPLETED";
                tx.infoPagador = "Liberação " + c.title + " após análise";
                tx.persist();
            }
            new AuditLog(accountId, "CREDIT_PROPOSAL_APPROVED", c.productType + " | R$ " + c.principalAmount).persist();
        } else {
            c.status = "REJECTED";
            c.analysisStage = "Não aprovada na política de crédito";
            c.persist();
            new AuditLog(accountId, "CREDIT_PROPOSAL_REJECTED", c.productType + " | R$ " + c.principalAmount).persist();
        }
        return c;
    }

    private void creditWithAutomaticOverdraftRepayment(Account acc, BigDecimal incoming) {
        BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        acc.balance = bal.add(incoming);
        acc.overdraftUsed = acc.balance.compareTo(BigDecimal.ZERO) < 0 ? acc.balance.negate() : BigDecimal.ZERO;
        acc.persist();
        StatementExtrasController.touchOverdraftUsage(acc.id, acc.balance);
    }

    @Transactional
    public Map<String, Object> payInstallment(UUID accountId, UUID contractId, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        CreditContract c = CreditContract.findById(contractId);
        if (c == null || !c.accountId.equals(accountId) || !"ACTIVE".equals(c.status)) {
            throw new IllegalArgumentException("Contrato de crédito não encontrado ou inativo.");
        }
        ensureContractMetadata(c);
        ContractDetailDTO detail = getContractDetails(accountId, contractId);
        BigDecimal nextAmt = detail.currentInstallmentAmount();

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        if (bal.compareTo(nextAmt) < 0) {
            throw new IllegalArgumentException("Saldo em conta insuficiente para pagar a parcela de R$ " + nextAmt + ".");
        }

        acc.balance = bal.subtract(nextAmt);
        acc.overdraftUsed = acc.balance.compareTo(BigDecimal.ZERO) < 0 ? acc.balance.negate() : BigDecimal.ZERO;
        acc.persist();

        BigDecimal presentBal = c.presentPrincipalBalance != null ? c.presentPrincipalBalance : BigDecimal.ZERO;
        BigDecimal interestPart = presentBal.multiply(c.monthlyRate).setScale(2, RoundingMode.HALF_UP);
        BigDecimal amortPart = nextAmt.subtract(interestPart).max(BigDecimal.ZERO).min(presentBal);

        c.paidInstallments = c.paidInstallments + 1;
        c.presentPrincipalBalance = presentBal.subtract(amortPart).max(BigDecimal.ZERO);
        c.remainingBalance = c.remainingBalance.subtract(nextAmt).max(BigDecimal.ZERO);
        if (c.paidInstallments >= c.installments || c.presentPrincipalBalance.compareTo(new BigDecimal("0.01")) <= 0) {
            c.status = "PAID_OFF";
            c.presentPrincipalBalance = BigDecimal.ZERO;
            c.remainingBalance = BigDecimal.ZERO;
        }
        c.persist();

        Transaction tx = new Transaction(accountId, nextAmt, "DEBIT", "LNPAY-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Pagamento parcela " + c.paidInstallments + "/" + c.installments + " · " + c.title + " (" + c.contractNumber + ")";
        tx.persist();
        return Map.of("contract", getContractDetails(accountId, contractId), "newBalance", acc.balance, "message", "Parcela paga com sucesso.");
    }

    @Transactional
    public Map<String, Object> repayOverdraft(UUID accountId, BigDecimal amount, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
        if (odUsed.compareTo(BigDecimal.ZERO) <= 0) throw new IllegalArgumentException("Não há saldo utilizado no cheque especial.");

        BigDecimal pay = (amount == null ? odUsed : amount.setScale(2, RoundingMode.HALF_UP)).min(odUsed);
        if (pay.compareTo(BigDecimal.ZERO) <= 0 || acc.balance.compareTo(pay) < 0) {
            throw new IllegalArgumentException("Receba um crédito ou transferência em conta para cobrir o saldo negativo de R$ " + odUsed + ".");
        }

        acc.balance = acc.balance.subtract(pay);
        acc.overdraftUsed = odUsed.subtract(pay).max(BigDecimal.ZERO);
        acc.persist();
        StatementExtrasController.touchOverdraftUsage(accountId, acc.balance);

        Transaction tx = new Transaction(accountId, pay, "DEBIT", "ODPAY-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Cobertura de Cheque Especial Banco Samsung";
        tx.persist();
        return Map.of("overdraftUsed", acc.overdraftUsed, "newBalance", acc.balance, "message", "Saldo do Cheque Especial coberto.");
    }

    @Transactional
    public Map<String, Object> sandboxSetOverdueDays(UUID accountId, int days) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        int safeDays = Math.max(0, days);
        acc.daysOverdue = safeDays;
        int reducedCards = 0;

        if (safeDays >= 90) {
            acc.overdraftEnabled = false;
            acc.overdraftLimit = BigDecimal.ZERO;
            List<Card> physicals = Card.list("accountId = ?1 and parentCardId is null and isExternal = false", accountId);
            for (Card c : physicals) {
                if (c.creditLimit != null && c.creditLimit.compareTo(new BigDecimal("100.00")) > 0) {
                    BigDecimal reduced = c.creditLimit.multiply(new BigDecimal("0.50")).setScale(2, RoundingMode.HALF_UP).max(new BigDecimal("50.00"));
                    cardService.bankReduceLimit(accountId, c.id, reduced, "Atraso superior a 90 dias (" + safeDays + "d)");
                    reducedCards++;
                }
            }
        }
        acc.persist();
        new AuditLog(accountId, "SANDBOX_DELINQUENCY_SET", "Dias em atraso: " + safeDays).persist();
        return Map.of(
            "daysOverdue", safeDays,
            "reducedCardsCount", reducedCards,
            "message", safeDays >= 90
                ? "Atraso de " + safeDays + " dias aplicado."
                : safeDays > 0 ? "Atraso de " + safeDays + " dias aplicado." : "Situação regularizada (0 dias)."
        );
    }
}
