package com.wallet.modules.investments;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@ApplicationScoped
public class InvestmentService {

    /** Tabela regressiva oficial de IOF (Decreto nº 6.306/2007) — dias 1 a 29 (dia 30+ = 0%) */
    private static final int[] IOF_TABLE_DAYS = {
        96, 93, 90, 86, 83, 80, 76, 73, 70, 66,
        63, 60, 56, 53, 50, 46, 43, 40, 36, 33,
        30, 26, 23, 20, 16, 13, 10, 6, 3, 0
    };

    @Inject SecurityTokenService stokenService;

    public record AssetCompositionSlice(String label, int percent, String color) {}

    public record ChartPoint(String label, BigDecimal value) {}

    public record InvestmentCatalogItem(
        String productCode,
        String productName,
        String issuer,
        String assetClass,
        String recommendedProfile,
        String riskLevel,
        String liquidity,
        String adminFee,
        String taxRegime,
        boolean taxExempt,
        boolean iofApplicable,
        BigDecimal annualYieldRate,
        BigDecimal minApplication,
        String description,
        String pastPerformanceDisclaimer,
        List<AssetCompositionSlice> composition
    ) {}

    public record PositionDetailDTO(
        UUID id,
        String assetClass,
        String productCode,
        String productName,
        String issuer,
        String riskLevel,
        String adminFee,
        String taxRegime,
        BigDecimal investedAmount,
        BigDecimal grossValue,
        BigDecimal grossProfit,
        BigDecimal iofRatePercent,
        BigDecimal iofAmount,
        BigDecimal irRatePercent,
        BigDecimal irAmount,
        BigDecimal netValue,
        BigDecimal annualYieldRate,
        long daysHeld,
        UUID linkedCardId,
        BigDecimal grantedLimitAmount,
        String pastPerformanceDisclaimer,
        List<AssetCompositionSlice> composition,
        List<ChartPoint> dailySeries,
        List<ChartPoint> monthlySeries,
        List<ChartPoint> annualSeries,
        Instant createdAt
    ) {}

    public record PortfolioSummaryDTO(
        String investorProfile,
        String investorProfileDescription,
        BigDecimal totalInvested,
        BigDecimal totalCurrentValue,
        BigDecimal totalNetValue,
        BigDecimal fixedIncomeTotal,
        BigDecimal variableIncomeTotal,
        BigDecimal investbackTotal,
        BigDecimal cdbLimitTotal,
        BigDecimal cdbLimitMultiplier,
        List<PositionDetailDTO> positions,
        List<InvestmentCatalogItem> catalog
    ) {}

    private static final List<InvestmentCatalogItem> CATALOG = List.of(
        new InvestmentCatalogItem(
            "CDB_MAIS_LIMITE",
            "CDB Mais Limite (102% CDI)",
            "Banco Samsung Brasil S.A.",
            "CDB_CREDIT_LIMIT",
            "CONSERVADOR",
            "Baixo",
            "Vinculado ao cartão",
            "Taxa zero",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            false, true,
            new BigDecimal("0.1350"),
            new BigDecimal("100.00"),
            "CDB com garantia do FGC até R$ 250 mil por CPF. O valor aplicado rende 102% do CDI e amplia o limite do seu cartão físico.",
            null,
            List.of(new AssetCompositionSlice("CDB Pós-Fixado CDI", 100, "#1428A0"))
        ),
        new InvestmentCatalogItem(
            "CDB_DI_LIQ",
            "CDB Liquidez Diária 105% CDI",
            "Banco Samsung Brasil S.A.",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Baixo",
            "Diária (D+0)",
            "Taxa zero",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            false, true,
            new BigDecimal("0.1380"),
            new BigDecimal("50.00"),
            "Ideal para reserva de emergência, com proteção FGC e resgate imediato para sua conta.",
            null,
            List.of(new AssetCompositionSlice("Títulos Bancários Pós-Fixados", 100, "#0072DE"))
        ),
        new InvestmentCatalogItem(
            "TESOURO_SELIC",
            "Tesouro Selic 2029",
            "Tesouro Nacional (Governo Federal)",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Muito Baixo",
            "D+1 útil",
            "0,20% a.a. custódia B3 (isento até R$ 10 mil)",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            false, true,
            new BigDecimal("0.1325"),
            new BigDecimal("100.00"),
            "Título público federal indexado à taxa básica Selic, emitido pelo Tesouro Nacional.",
            null,
            List.of(new AssetCompositionSlice("LFT — Tesouro Selic", 100, "#00A9E0"))
        ),
        new InvestmentCatalogItem(
            "LCI_SAMSUNG",
            "LCI Imobiliária 94% CDI",
            "Banco Samsung Brasil S.A.",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Baixo",
            "Carência 90 dias",
            "Taxa zero",
            "Isento de IR e IOF para Pessoa Física",
            true, false,
            new BigDecimal("0.1240"),
            new BigDecimal("500.00"),
            "Letra de Crédito Imobiliário com proteção FGC e isenção total de Imposto de Renda para pessoa física.",
            null,
            List.of(new AssetCompositionSlice("Crédito Imobiliário (LCI)", 100, "#00B388"))
        ),
        new InvestmentCatalogItem(
            "FUNDO_INVESTBACK",
            "Fundo Multimercado Samsung Macro FIC FIM",
            "Samsung Asset Management Ltda.",
            "MULTIMARKET_INVESTBACK",
            "MODERADO",
            "Médio",
            "Cotização D+1 · Liquidação D+2",
            "0,65% a.a. adm. · 10% perf. acima CDI",
            "IR regressivo (22,5% a 15%) · Come-cotas mai/nov · IOF < 30d",
            false, true,
            new BigDecimal("0.1450"),
            new BigDecimal("10.00"),
            "Carteira diversificada entre juros, inflação, câmbio e crédito privado. Recebe também aportes automáticos de Investback.",
            "Rentabilidade exibida refere-se aos últimos 12 meses. Rentabilidade passada não é garantia de resultados futuros.",
            List.of(
                new AssetCompositionSlice("Títulos Públicos & Juros", 42, "#1428A0"),
                new AssetCompositionSlice("Crédito Privado IG", 26, "#0072DE"),
                new AssetCompositionSlice("Ações & Índices Brasil", 18, "#00A9E0"),
                new AssetCompositionSlice("Moedas & Proteção Internacional", 14, "#00B388")
            )
        ),
        new InvestmentCatalogItem(
            "ETF_BOVA11",
            "BOVA11 · ETF Índice Bovespa",
            "BlackRock Brasil / B3",
            "VARIABLE_INCOME",
            "ARROJADO",
            "Alto",
            "Pregão B3 (D+2 útil)",
            "0,10% a.a. gestão ETF",
            "IR de 15% sobre ganho de capital · Isento de IOF",
            false, false,
            new BigDecimal("0.1650"),
            new BigDecimal("100.00"),
            "Fundo de índice negociado na B3 que replica a carteira teórica do Ibovespa.",
            "Rentabilidade exibida refere-se aos últimos 12 meses. Renda variável apresenta oscilações e não possui garantia do FGC.",
            List.of(
                new AssetCompositionSlice("Bancos & Financeiro", 28, "#1428A0"),
                new AssetCompositionSlice("Petróleo, Gás & Energia", 24, "#0072DE"),
                new AssetCompositionSlice("Mineração & Siderurgia", 19, "#00A9E0"),
                new AssetCompositionSlice("Utilities & Saneamento", 15, "#00B388"),
                new AssetCompositionSlice("Varejo, Saúde & Outros", 14, "#6366F1")
            )
        ),
        new InvestmentCatalogItem(
            "FII_HGLG11",
            "HGLG11 · Fundo Imobiliário Logística",
            "Pátria Investimentos / B3",
            "VARIABLE_INCOME",
            "ARROJADO",
            "Médio-Alto",
            "Pregão B3 (D+2 útil)",
            "0,60% a.a. gestão FII",
            "Proventos isentos de IR · 20% IR sobre ganho de capital na venda",
            false, false,
            new BigDecimal("0.1180"),
            new BigDecimal("150.00"),
            "Fundo imobiliário focado em galpões logísticos de alto padrão com distribuição mensal de rendimentos.",
            "Dividend yield e rentabilidade referem-se aos últimos 12 meses. Retornos passados não asseguram resultados futuros.",
            List.of(
                new AssetCompositionSlice("Galpões Logísticos SP/MG", 64, "#1428A0"),
                new AssetCompositionSlice("Centros de Distribuição Sul/NE", 22, "#0072DE"),
                new AssetCompositionSlice("CRI & Caixa Liquidez", 14, "#00B388")
            )
        )
    );

    public InvestmentCatalogItem findCatalog(String code) {
        return CATALOG.stream()
            .filter(c -> c.productCode().equalsIgnoreCase(code))
            .findFirst()
            .orElse(CATALOG.get(1));
    }

    public boolean isGoodPayer(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) return false;
        if (acc.daysOverdue != null && acc.daysOverdue > 0) return false;
        return CardInvoice.count("accountId = ?1 and (status = 'OVERDUE_PARTIAL' or status = 'OVERDUE')", accountId) == 0;
    }

    /** Regra interna silenciosa — nunca exposta ao cliente final na UI. */
    public BigDecimal resolveCdbBonusRate(UUID accountId, BigDecimal amount) {
        if (!isGoodPayer(accountId)) return BigDecimal.ZERO;
        if (amount.compareTo(new BigDecimal("10000.00")) >= 0) return new BigDecimal("0.50");
        if (amount.compareTo(new BigDecimal("5000.00")) >= 0) return new BigDecimal("0.35");
        if (amount.compareTo(new BigDecimal("2000.00")) >= 0) return new BigDecimal("0.25");
        return new BigDecimal("0.10");
    }

    public BigDecimal getTotalInvested(UUID accountId) {
        List<InvestmentPosition> positions = InvestmentPosition.list("accountId", accountId);
        return positions.stream()
            .map(p -> p.currentValue != null ? p.currentValue : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private BigDecimal iofRateForDays(long days, boolean applicable) {
        if (!applicable || days >= 30) return BigDecimal.ZERO;
        int idx = (int) Math.max(1, Math.min(30, days)) - 1;
        return BigDecimal.valueOf(IOF_TABLE_DAYS[idx]).divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
    }

    private BigDecimal irRateForDays(long days, InvestmentCatalogItem cat) {
        if (cat.taxExempt()) return BigDecimal.ZERO;
        if ("VARIABLE_INCOME".equals(cat.assetClass())) {
            return "FII_HGLG11".equals(cat.productCode()) ? new BigDecimal("0.20") : new BigDecimal("0.15");
        }
        if (days <= 180) return new BigDecimal("0.225");
        if (days <= 360) return new BigDecimal("0.200");
        if (days <= 720) return new BigDecimal("0.175");
        return new BigDecimal("0.150");
    }

    public PositionDetailDTO toPositionDetail(InvestmentPosition p) {
        InvestmentCatalogItem cat = findCatalog(p.productCode);
        long daysHeld = p.createdAt != null ? Math.max(1, ChronoUnit.DAYS.between(p.createdAt, Instant.now()) + 1) : 1;

        BigDecimal principal = p.investedAmount != null ? p.investedAmount : BigDecimal.ZERO;
        BigDecimal annualRate = p.annualYieldRate != null ? p.annualYieldRate : cat.annualYieldRate();

        // Rendimento acumulado realista (mínimo 1 dia útil para visualização na carteira)
        double dailyRate = Math.pow(1.0 + annualRate.doubleValue(), 1.0 / 252.0) - 1.0;
        double accruedFactor = Math.pow(1.0 + dailyRate, Math.max(1, daysHeld));
        BigDecimal grossValue = principal.multiply(BigDecimal.valueOf(accruedFactor)).setScale(2, RoundingMode.HALF_UP);
        if (p.currentValue != null && p.currentValue.compareTo(grossValue) > 0) {
            grossValue = p.currentValue.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal grossProfit = grossValue.subtract(principal).max(BigDecimal.ZERO);

        BigDecimal iofRate = iofRateForDays(daysHeld, cat.iofApplicable());
        BigDecimal iofAmount = grossProfit.multiply(iofRate).setScale(2, RoundingMode.HALF_UP);
        BigDecimal taxableBase = grossProfit.subtract(iofAmount).max(BigDecimal.ZERO);

        BigDecimal irRate = irRateForDays(daysHeld, cat);
        BigDecimal irAmount = taxableBase.multiply(irRate).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netValue = grossValue.subtract(iofAmount).subtract(irAmount).setScale(2, RoundingMode.HALF_UP);

        // Séries para gráficos (Diária 15d, Mensal 12m, Anual 5a)
        List<ChartPoint> daily = new ArrayList<>();
        for (int i = 1; i <= 15; i++) {
            double wave = "VARIABLE_INCOME".equals(cat.assetClass()) ? Math.sin(i * 0.9) * 0.008 : 0.0;
            BigDecimal v = principal.multiply(BigDecimal.valueOf(Math.pow(1.0 + dailyRate, i) + wave)).setScale(2, RoundingMode.HALF_UP);
            daily.add(new ChartPoint("D" + i, v));
        }

        double monthlyRate = Math.pow(1.0 + annualRate.doubleValue(), 1.0 / 12.0) - 1.0;
        List<ChartPoint> monthly = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            double wave = "VARIABLE_INCOME".equals(cat.assetClass()) ? Math.sin(m * 0.8) * 0.018
                : "MULTIMARKET_INVESTBACK".equals(cat.assetClass()) ? Math.sin(m * 0.7) * 0.007 : 0.0;
            BigDecimal v = principal.multiply(BigDecimal.valueOf(Math.pow(1.0 + monthlyRate, m) + wave)).setScale(2, RoundingMode.HALF_UP);
            monthly.add(new ChartPoint(m + "m", v));
        }

        List<ChartPoint> annual = new ArrayList<>();
        for (int y = 1; y <= 5; y++) {
            BigDecimal v = principal.multiply(BigDecimal.valueOf(Math.pow(1.0 + annualRate.doubleValue(), y))).setScale(2, RoundingMode.HALF_UP);
            annual.add(new ChartPoint(y + "a", v));
        }

        return new PositionDetailDTO(
            p.id, p.assetClass, p.productCode, p.productName, cat.issuer(), cat.riskLevel(),
            cat.adminFee(), cat.taxRegime(), principal, grossValue, grossProfit,
            iofRate.multiply(BigDecimal.valueOf(100)).setScale(0, RoundingMode.HALF_UP), iofAmount,
            irRate.multiply(BigDecimal.valueOf(100)).setScale(1, RoundingMode.HALF_UP), irAmount,
            netValue, annualRate, daysHeld, p.linkedCardId, p.grantedLimitAmount,
            cat.pastPerformanceDisclaimer(), cat.composition(), daily, monthly, annual, p.createdAt
        );
    }

    public PortfolioSummaryDTO getPortfolio(UUID accountId) {
        Account acc = Account.findById(accountId);
        String profile = (acc != null && acc.investorProfile != null && !acc.investorProfile.isBlank())
            ? acc.investorProfile : null;

        List<InvestmentPosition> raw = InvestmentPosition.find("accountId = ?1 order by createdAt desc", accountId).list();
        List<PositionDetailDTO> detailed = raw.stream().map(this::toPositionDetail).toList();

        BigDecimal totalInv = BigDecimal.ZERO;
        BigDecimal totalGross = BigDecimal.ZERO;
        BigDecimal totalNet = BigDecimal.ZERO;
        BigDecimal fixed = BigDecimal.ZERO;
        BigDecimal variable = BigDecimal.ZERO;
        BigDecimal investback = BigDecimal.ZERO;
        BigDecimal cdbLimit = BigDecimal.ZERO;

        for (PositionDetailDTO d : detailed) {
            totalInv = totalInv.add(d.investedAmount());
            totalGross = totalGross.add(d.grossValue());
            totalNet = totalNet.add(d.netValue());
            switch (d.assetClass()) {
                case "FIXED_INCOME" -> fixed = fixed.add(d.grossValue());
                case "VARIABLE_INCOME" -> variable = variable.add(d.grossValue());
                case "MULTIMARKET_INVESTBACK" -> investback = investback.add(d.grossValue());
                case "CDB_CREDIT_LIMIT" -> cdbLimit = cdbLimit.add(d.grossValue());
            }
        }

        // Multiplicador disponível silenciosamente para o cliente atual (sem explicar regras internas!)
        BigDecimal baseMultiplier = BigDecimal.ONE.add(resolveCdbBonusRate(accountId, new BigDecimal("1000.00")));

        return new PortfolioSummaryDTO(
            profile,
            describeProfile(profile),
            totalInv, totalGross, totalNet, fixed, variable, investback, cdbLimit,
            baseMultiplier,
            detailed,
            CATALOG
        );
    }

    private String describeProfile(String profile) {
        if (profile == null) return "Responda ao questionário para descobrir seu perfil de investidor.";
        return switch (profile) {
            case "CONSERVADOR" -> "Prioriza segurança, previsibilidade e liquidez com foco em Renda Fixa.";
            case "MODERADO" -> "Busca equilíbrio entre segurança da Renda Fixa e diversificação em Multimercados.";
            case "ARROJADO" -> "Aceita oscilações de curto prazo em busca de maior retorno no longo prazo.";
            default -> "Perfil definido.";
        };
    }

    @Transactional
    public Map<String, Object> saveInvestorProfile(UUID accountId, List<Integer> answers) {
        if (answers == null || answers.size() < 5) {
            throw new IllegalArgumentException("Responda todas as 5 perguntas do perfil de investidor.");
        }
        int totalScore = answers.stream().mapToInt(a -> Math.max(1, Math.min(3, a == null ? 1 : a))).sum();
        String profile = totalScore <= 7 ? "CONSERVADOR" : totalScore <= 11 ? "MODERADO" : "ARROJADO";

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        acc.investorProfile = profile;
        acc.persist();

        new AuditLog(accountId, "INVESTOR_PROFILE_UPDATED", "Perfil: " + profile + " | Pontuação: " + totalScore).persist();
        return Map.of(
            "investorProfile", profile,
            "description", describeProfile(profile),
            "message", "Perfil de investidor atualizado para " + profile + "."
        );
    }

    @Transactional
    public void creditInvestback(UUID accountId, BigDecimal amount, String merchantName) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) return;
        InvestmentPosition pos = InvestmentPosition.find(
            "accountId = ?1 and productCode = 'FUNDO_INVESTBACK'", accountId
        ).firstResult();
        if (pos == null) {
            pos = new InvestmentPosition();
            pos.accountId = accountId;
            pos.assetClass = "MULTIMARKET_INVESTBACK";
            pos.productCode = "FUNDO_INVESTBACK";
            pos.productName = "Fundo Multimercado Samsung Macro FIC FIM";
            pos.annualYieldRate = new BigDecimal("0.1450");
            pos.investedAmount = BigDecimal.ZERO;
            pos.currentValue = BigDecimal.ZERO;
        }
        pos.investedAmount = pos.investedAmount.add(amount);
        pos.currentValue = pos.currentValue.add(amount);
        pos.updatedAt = Instant.now();
        pos.persist();

        Transaction tx = new Transaction(accountId, amount, "CREDIT", "IVB-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Investback aplicado no Fundo Multimercado · " + merchantName;
        tx.persist();
    }

    @Transactional
    public InvestmentPosition apply(
        UUID accountId,
        String productCode,
        BigDecimal amount,
        UUID linkedCardId,
        String password,
        String stoken
    ) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        InvestmentCatalogItem item = CATALOG.stream()
            .filter(c -> c.productCode().equalsIgnoreCase(productCode))
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Produto de investimento inválido."));

        if (amount == null || amount.compareTo(item.minApplication()) < 0) {
            throw new IllegalArgumentException("Valor mínimo para " + item.productName() + " é R$ " + item.minApplication() + ".");
        }
        BigDecimal rounded = amount.setScale(2, RoundingMode.HALF_UP);

        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }
        if (account.balance.compareTo(rounded) < 0) {
            throw new IllegalArgumentException("Saldo em conta insuficiente para aplicar R$ " + rounded + ".");
        }

        Card linkedCard = null;
        BigDecimal bonusRate = BigDecimal.ZERO;
        BigDecimal grantedLimit = BigDecimal.ZERO;

        if ("CDB_CREDIT_LIMIT".equals(item.assetClass())) {
            if (linkedCardId == null) {
                throw new IllegalArgumentException("Selecione o cartão físico para vincular o CDB Mais Limite.");
            }
            linkedCard = Card.findById(linkedCardId);
            if (linkedCard == null || !linkedCard.accountId.equals(accountId) || linkedCard.parentCardId != null || Boolean.TRUE.equals(linkedCard.isExternal)) {
                throw new IllegalArgumentException("Selecione um cartão físico do Banco Samsung válido.");
            }
            bonusRate = resolveCdbBonusRate(accountId, rounded);
            grantedLimit = rounded.multiply(BigDecimal.ONE.add(bonusRate)).setScale(2, RoundingMode.HALF_UP);

            linkedCard.creditLimit = (linkedCard.creditLimit == null ? BigDecimal.ZERO : linkedCard.creditLimit).add(grantedLimit);
            linkedCard.preApprovedLimit = (linkedCard.preApprovedLimit == null ? BigDecimal.ZERO : linkedCard.preApprovedLimit).add(grantedLimit);
            linkedCard.persist();
        }

        account.balance = account.balance.subtract(rounded);
        account.persist();

        InvestmentPosition pos = new InvestmentPosition();
        pos.accountId = accountId;
        pos.assetClass = item.assetClass();
        pos.productCode = item.productCode();
        pos.productName = item.productName();
        pos.investedAmount = rounded;
        pos.currentValue = rounded;
        pos.annualYieldRate = item.annualYieldRate();
        pos.linkedCardId = linkedCard != null ? linkedCard.id : null;
        pos.creditBonusRate = bonusRate;
        pos.grantedLimitAmount = grantedLimit;
        pos.persist();

        Transaction tx = new Transaction(accountId, rounded, "DEBIT", "INVST-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Aplicação " + item.productName()
            + (grantedLimit.compareTo(BigDecimal.ZERO) > 0 ? " · Limite liberado no cartão: R$ " + grantedLimit : "");
        tx.persist();

        new AuditLog(accountId, "INVESTMENT_APPLIED", item.productCode() + " | R$ " + rounded).persist();
        return pos;
    }

    @Transactional
    public Map<String, Object> redeem(UUID accountId, UUID positionId, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        InvestmentPosition pos = InvestmentPosition.findById(positionId);
        if (pos == null || !pos.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Investimento não encontrado.");
        }

        if ("CDB_CREDIT_LIMIT".equals(pos.assetClass) && pos.linkedCardId != null) {
            Card card = Card.findById(pos.linkedCardId);
            if (card != null) {
                BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
                BigDecimal newLimit = card.creditLimit.subtract(pos.grantedLimitAmount).max(BigDecimal.ZERO);
                if (newLimit.compareTo(used) < 0) {
                    throw new IllegalArgumentException(
                        "Este CDB está garantindo parte do limite utilizado no cartão. Pague a fatura antes de resgatar."
                    );
                }
                card.creditLimit = newLimit;
                card.preApprovedLimit = card.preApprovedLimit != null
                    ? card.preApprovedLimit.subtract(pos.grantedLimitAmount).max(newLimit)
                    : newLimit;
                card.persist();
            }
        }

        PositionDetailDTO detail = toPositionDetail(pos);
        Account account = Account.findById(accountId);
        if (account == null) throw new IllegalArgumentException("Conta não encontrada.");

        BigDecimal netRedeemed = detail.netValue();
        account.balance = account.balance.add(netRedeemed);
        account.persist();

        Transaction tx = new Transaction(accountId, netRedeemed, "CREDIT", "REDM-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Resgate líquido · " + pos.productName
            + " (IOF: R$ " + detail.iofAmount() + " · IR: R$ " + detail.irAmount() + ")";
        tx.persist();

        new AuditLog(accountId, "INVESTMENT_REDEEMED", pos.productCode + " | Líquido R$ " + netRedeemed).persist();
        pos.delete();

        return Map.of(
            "redeemedAmount", netRedeemed,
            "iofAmount", detail.iofAmount(),
            "irAmount", detail.irAmount(),
            "newBalance", account.balance,
            "message", "Resgate líquido de R$ " + netRedeemed + " creditado em sua conta."
        );
    }
}
