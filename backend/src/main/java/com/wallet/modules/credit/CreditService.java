package com.wallet.modules.credit;

import com.wallet.application.CardService;
import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import com.wallet.modules.investments.InvestmentService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.*;

@ApplicationScoped
public class CreditService {

    public static final BigDecimal OVERDRAFT_MONTHLY_RATE = new BigDecimal("0.0799");
    public static final BigDecimal OVERDRAFT_ANNUAL_RATE = new BigDecimal("1.5155");
    public static final BigDecimal OVERDRAFT_CET_MONTHLY = new BigDecimal("0.0865");
    public static final BigDecimal OVERDRAFT_CET_ANNUAL = new BigDecimal("1.7060");
    public static final BigDecimal DEFAULT_OVERDRAFT_PRE_APPROVED = new BigDecimal("3000.00");

    @Inject SecurityTokenService stokenService;
    @Inject CardService cardService;
    @Inject InvestmentService investmentService;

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
        BigDecimal declaredIncome,
        String occupation,
        String assetDescription,
        String purpose,
        String password,
        String stoken
    ) {}

    public boolean hasDelinquency(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) return true;
        if (acc.daysOverdue != null && acc.daysOverdue > 0) return true;
        return CardInvoice.count("accountId = ?1 and (status = 'OVERDUE_PARTIAL' or status = 'OVERDUE')", accountId) > 0;
    }

    public CreditOverviewDTO getOverview(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");

        List<CreditContract> contracts = CreditContract.find("accountId = ?1 order by createdAt desc", accountId).list();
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
                totalContractsDebt = totalContractsDebt.add(c.remainingBalance);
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
        // Se houver atraso/pendência e NÃO estiver contratado, NÃO existe limite pré-aprovado elegível!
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

    @Transactional
    public Map<String, Object> configureOverdraft(UUID accountId, boolean enabled, BigDecimal desiredLimit, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        Account acc = Account.findById(accountId);
        if (acc == null || acc.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }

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

    /**
     * Contratação realista:
     * - Exige renda mensal declarada e ocupação para TODOS os produtos.
     * - Valida comprometimento de renda (máx. 30% da renda mensal na parcela).
     * - Financiamento de Veículo e Imobiliário exigem valor do bem, entrada >= 20% e descrição do bem,
     *   e entram em status UNDER_ANALYSIS (não liberam dinheiro instantaneamente!).
     */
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
                // Empréstimo pessoal acima de R$ 10 mil também passa por análise!
                requiresUnderwriting = financedAmount.compareTo(new BigDecimal("10000.00")) > 0;
            }
        }

        if (financedAmount.compareTo(new BigDecimal("100.00")) < 0) {
            throw new IllegalArgumentException("O valor financiado deve ser maior que R$ 100,00.");
        }

        int n = Math.max(2, Math.min(input.installments() != null ? input.installments() : 12, maxInstallments));
        BigDecimal firstInstallment;
        BigDecimal totalPayable;

        if ("SAC".equals(amort) && "REAL_ESTATE".equals(type)) {
            BigDecimal amortPart = financedAmount.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
            BigDecimal firstInterest = financedAmount.multiply(monthlyRate).setScale(2, RoundingMode.HALF_UP);
            firstInstallment = amortPart.add(firstInterest);
            BigDecimal avgInterest = financedAmount.multiply(monthlyRate).multiply(BigDecimal.valueOf(n + 1))
                .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
            totalPayable = financedAmount.add(avgInterest).setScale(2, RoundingMode.HALF_UP);
        } else {
            MathContext mc = MathContext.DECIMAL128;
            BigDecimal onePlusI = BigDecimal.ONE.add(monthlyRate, mc);
            BigDecimal pow = onePlusI.pow(n, mc);
            firstInstallment = financedAmount.multiply(monthlyRate.multiply(pow, mc), mc)
                .divide(pow.subtract(BigDecimal.ONE, mc), 2, RoundingMode.HALF_UP);
            totalPayable = firstInstallment.multiply(BigDecimal.valueOf(n)).setScale(2, RoundingMode.HALF_UP);
        }

        // Regra bancária real: comprometimento máximo de 30% da renda mensal na parcela
        BigDecimal maxAllowedPmt = input.declaredIncome().multiply(new BigDecimal("0.30")).setScale(2, RoundingMode.HALF_UP);
        if (firstInstallment.compareTo(maxAllowedPmt) > 0) {
            throw new IllegalArgumentException(
                "A parcela estimada (R$ " + firstInstallment + ") excede 30% da renda mensal informada (limite de parcela: R$ "
                    + maxAllowedPmt + "). Aumente a entrada ou o prazo."
            );
        }

        CreditContract contract = new CreditContract();
        contract.accountId = accountId;
        contract.productType = type;
        contract.title = title;
        contract.principalAmount = financedAmount;
        contract.assetValue = assetVal;
        contract.downPayment = downPay;
        contract.amortizationSystem = amort;
        contract.declaredIncome = input.declaredIncome();
        contract.occupation = input.occupation().trim();
        contract.proposalSummary = summary.substring(0, Math.min(summary.length(), 320));
        contract.monthlyRate = monthlyRate;
        contract.installments = n;
        contract.paidInstallments = 0;
        contract.installmentAmount = firstInstallment;
        contract.remainingBalance = totalPayable;

        if (requiresUnderwriting) {
            contract.status = "UNDER_ANALYSIS";
            contract.analysisStage = "REAL_ESTATE".equals(type)
                ? "1/4 Análise de crédito e renda (próx.: documentação e avaliação do imóvel)"
                : "VEHICLE_FINANCING".equals(type)
                ? "1/3 Análise de crédito e vistoria do veículo"
                : "1/2 Validação de comprovante de renda";
            contract.persist();
            new AuditLog(accountId, "CREDIT_PROPOSAL_SUBMITTED", type + " | R$ " + financedAmount + " | EM ANALISE").persist();
        } else {
            contract.status = "ACTIVE";
            contract.analysisStage = "Liberado em conta";
            contract.persist();
            creditWithAutomaticOverdraftRepayment(acc, financedAmount);

            Transaction tx = new Transaction(accountId, financedAmount, "CREDIT", "LOAN-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = "Liberação " + title + " (" + n + "x de R$ " + firstInstallment + ")";
            tx.persist();
            new AuditLog(accountId, "CREDIT_CONTRACTED", type + " | R$ " + financedAmount).persist();
        }
        return contract;
    }

    /** Aprova ou reprova proposta de crédito em análise (Simulador). */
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
        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
        if (odUsed.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal repaid = incoming.min(odUsed);
            acc.overdraftUsed = odUsed.subtract(repaid);
            acc.balance = acc.balance.add(incoming.subtract(repaid));
        } else {
            acc.balance = acc.balance.add(incoming);
        }
        acc.persist();
    }

    @Transactional
    public Map<String, Object> payInstallment(UUID accountId, UUID contractId, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        CreditContract c = CreditContract.findById(contractId);
        if (c == null || !c.accountId.equals(accountId) || !"ACTIVE".equals(c.status)) {
            throw new IllegalArgumentException("Contrato de crédito não encontrado ou inativo.");
        }
        Account acc = Account.findById(accountId);
        if (acc == null || acc.balance.compareTo(c.installmentAmount) < 0) {
            throw new IllegalArgumentException("Saldo em conta insuficiente para pagar a parcela de R$ " + c.installmentAmount + ".");
        }
        acc.balance = acc.balance.subtract(c.installmentAmount);
        acc.persist();

        c.paidInstallments = c.paidInstallments + 1;
        c.remainingBalance = c.remainingBalance.subtract(c.installmentAmount).max(BigDecimal.ZERO);
        if (c.paidInstallments >= c.installments || c.remainingBalance.compareTo(BigDecimal.ZERO) == 0) {
            c.status = "PAID_OFF";
            c.remainingBalance = BigDecimal.ZERO;
        }
        c.persist();

        Transaction tx = new Transaction(accountId, c.installmentAmount, "DEBIT", "LNPAY-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Pagamento parcela " + c.paidInstallments + "/" + c.installments + " · " + c.title;
        tx.persist();
        return Map.of("contract", c, "newBalance", acc.balance, "message", "Parcela paga com sucesso.");
    }

    @Transactional
    public Map<String, Object> repayOverdraft(UUID accountId, BigDecimal amount, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
        if (odUsed.compareTo(BigDecimal.ZERO) <= 0) throw new IllegalArgumentException("Não há saldo utilizado no cheque especial.");

        BigDecimal pay = (amount == null ? odUsed : amount.setScale(2, RoundingMode.HALF_UP)).min(odUsed);
        if (pay.compareTo(BigDecimal.ZERO) <= 0 || acc.balance.compareTo(pay) < 0) {
            throw new IllegalArgumentException("Saldo em conta insuficiente para cobrir R$ " + pay + ".");
        }
        acc.balance = acc.balance.subtract(pay);
        acc.overdraftUsed = odUsed.subtract(pay).max(BigDecimal.ZERO);
        acc.persist();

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
