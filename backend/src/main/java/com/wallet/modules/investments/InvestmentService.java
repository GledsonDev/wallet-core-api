package com.wallet.modules.investments;

import com.wallet.domain.*;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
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

    private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    @Inject SecurityTokenService stokenService;
    @Inject BrazilianBusinessDayUtils businessDayUtils;

    public record AssetCompositionSlice(String label, int percent, String color) {}

    public record ChartPoint(String label, BigDecimal value) {}

    public record InvestmentCatalogItem(
        String productCode,
        String productName,
        String issuer,
        String guarantee,
        String assetClass,
        String recommendedProfile,
        String riskLevel,
        int riskScale,
        String indexer,
        String liquidity,
        String redemptionRule,
        int settlementDays,
        int lockupDays,
        int maturityMonths,
        BigDecimal minRedemption,
        String cutoffTime,
        String adminFee,
        String taxRegime,
        String taxDetails,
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
        String guarantee,
        String riskLevel,
        int riskScale,
        String liquidity,
        String redemptionRule,
        boolean redemptionAllowed,
        String redemptionBlockedReason,
        LocalDate unlockDate,
        LocalDate maturityDate,
        BigDecimal minRedemption,
        BigDecimal maxRedeemableAmount,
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
        List<InvestmentRedemption> pendingRedemptions,
        List<InvestmentCatalogItem> catalog
    ) {}

    private static final List<InvestmentCatalogItem> CATALOG = List.of(
        new InvestmentCatalogItem(
            "CDB_DI_LIQ",
            "CDB Liquidez Diária 105% CDI",
            "Banco Samsung Brasil S.A.",
            "Garantia FGC até R$ 250.000 por CPF e instituição",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Baixo",
            1,
            "105% do CDI (Pós-fixado)",
            "Diária (D+0 — crédito imediato)",
            "DAILY_D0",
            0, 0, 24,
            new BigDecimal("1.00"),
            "Resgate disponível 24h (crédito imediato em conta)",
            "Taxa zero (administração e custódia isentas)",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            "IR sobre o rendimento: 22,5% (até 180d), 20% (181–360d), 17,5% (361–720d) e 15% (acima de 720d). IOF zerado após 30 dias.",
            false, true,
            new BigDecimal("0.1380"),
            new BigDecimal("50.00"),
            "Indicado para reserva de emergência e objetivos de curto prazo, com resgate parcial ou total na hora.",
            null,
            List.of(new AssetCompositionSlice("Títulos Bancários Pós-Fixados (CDI)", 100, "#0072DE"))
        ),
        new InvestmentCatalogItem(
            "TESOURO_SELIC",
            "Tesouro Selic 2029",
            "Tesouro Nacional (Governo Federal)",
            "Garantia Soberana do Tesouro Nacional",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Muito Baixo",
            1,
            "Taxa Selic + 0,06% a.a.",
            "D+1 útil (solicita hoje, cai no próximo dia útil)",
            "D_PLUS_1",
            1, 0, 36,
            new BigDecimal("10.00"),
            "Solicitações até 13h em dias úteis liquidam em D+1 útil",
            "0,20% a.a. custódia B3 (isento para saldo até R$ 10 mil)",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            "Tributação regressiva de Renda Fixa sobre o lucro no resgate ou vencimento. IOF regressivo nos primeiros 29 dias.",
            false, true,
            new BigDecimal("0.1325"),
            new BigDecimal("100.00"),
            "Título público federal indexado à taxa básica de juros Selic, com baixa volatilidade e liquidez diária D+1.",
            null,
            List.of(new AssetCompositionSlice("LFT — Tesouro Selic 2029", 100, "#00A9E0"))
        ),
        new InvestmentCatalogItem(
            "LCI_SAMSUNG",
            "LCI Imobiliária 94% CDI",
            "Banco Samsung Brasil S.A.",
            "Garantia FGC até R$ 250.000 por CPF e instituição",
            "FIXED_INCOME",
            "CONSERVADOR",
            "Baixo",
            2,
            "94% do CDI (Isento de IR)",
            "Carência de 90 dias (após carência, liquidez diária D+0)",
            "LOCKED_CARENCIA",
            0, 90, 24,
            new BigDecimal("100.00"),
            "Resgate bloqueado nos primeiros 90 dias; após carência, D+0",
            "Taxa zero",
            "Isento de IR e IOF para Pessoa Física",
            "Conforme legislação vigente, rendimentos de LCI são 100% isentos de Imposto de Renda e IOF para pessoas físicas.",
            true, false,
            new BigDecimal("0.1240"),
            new BigDecimal("500.00"),
            "Letra de Crédito Imobiliário lastreada em financiamentos habitacionais, unindo proteção FGC e isenção fiscal.",
            null,
            List.of(new AssetCompositionSlice("Crédito Imobiliário (LCI)", 100, "#00B388"))
        ),
        new InvestmentCatalogItem(
            "CDB_PREFIXADO_2028",
            "CDB Prefixado 13,90% a.a. (Venc. 2028)",
            "Banco Samsung Brasil S.A.",
            "Garantia FGC até R$ 250.000 por CPF e instituição",
            "FIXED_INCOME",
            "MODERADO",
            "Baixo-Médio",
            2,
            "13,90% a.a. (Prefixado)",
            "Somente no vencimento (24 meses)",
            "AT_MATURITY",
            0, 0, 24,
            new BigDecimal("100.00"),
            "Sem resgate antecipado — crédito automático na data de vencimento",
            "Taxa zero",
            "IR regressivo (15% no vencimento de 24 meses)",
            "Taxa travada até o vencimento. Por permanecer acima de 720 dias, conta com a menor alíquota da tabela regressiva de IR (15%).",
            false, false,
            new BigDecimal("0.1390"),
            new BigDecimal("500.00"),
            "Você sabe exatamente quanto vai receber no vencimento, independente das oscilações da taxa Selic.",
            null,
            List.of(new AssetCompositionSlice("CDB Prefixado Vencimento 2028", 100, "#4F46E5"))
        ),
        new InvestmentCatalogItem(
            "CDB_MAIS_LIMITE",
            "CDB Mais Limite (102% CDI)",
            "Banco Samsung Brasil S.A.",
            "Garantia FGC até R$ 250.000 por CPF e instituição",
            "CDB_CREDIT_LIMIT",
            "CONSERVADOR",
            "Baixo",
            1,
            "102% do CDI",
            "Diária (D+0) sobre o valor não comprometido no cartão",
            "DAILY_D0",
            0, 0, 24,
            new BigDecimal("1.00"),
            "Resgate parcial ou total da parcela livre com crédito imediato",
            "Taxa zero",
            "IR regressivo (22,5% a 15%) · IOF regressivo até 29 dias",
            "O valor aplicado rende 102% do CDI e amplia o limite do cartão físico vinculado. A parcela livre pode ser resgatada a qualquer momento.",
            false, true,
            new BigDecimal("0.1350"),
            new BigDecimal("100.00"),
            "Amplia o limite do seu cartão físico Banco Samsung enquanto seu dinheiro rende 102% do CDI com proteção FGC.",
            null,
            List.of(new AssetCompositionSlice("CDB Pós-Fixado Vinculado", 100, "#1428A0"))
        ),
        new InvestmentCatalogItem(
            "FUNDO_INVESTBACK",
            "Fundo Multimercado Samsung Macro FIC FIM",
            "Samsung Asset Management Ltda.",
            "Patrimônio segregado sob fiscalização CVM/ANBIMA (sem FGC)",
            "MULTIMARKET_INVESTBACK",
            "MODERADO",
            "Médio",
            3,
            "Estratégia Macro Multimercado (meta CDI + 2%)",
            "Cotização D+1 · Liquidação D+2 úteis",
            "D_PLUS_2",
            2, 0, 0,
            new BigDecimal("10.00"),
            "Solicitações até 14h cotizam em D+1 e creditam em conta em D+2 úteis",
            "0,65% a.a. administração · 10% performance acima do CDI",
            "IR regressivo (22,5% a 15%) · Come-cotas mai/nov · IOF < 30d",
            "Fundo de longo prazo sujeito a come-cotas semestral (15% em maio e novembro) e complemento de IR regressivo no resgate.",
            false, true,
            new BigDecimal("0.1450"),
            new BigDecimal("10.00"),
            "Gestão ativa diversificada entre juros, inflação, crédito privado e moedas. Também recebe aportes automáticos de Investback.",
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
            "BlackRock Brasil / Negociado na B3",
            "Cotas custodiadas na B3 em nome do investidor (sem FGC)",
            "VARIABLE_INCOME",
            "ARROJADO",
            "Alto",
            5,
            "Índice Ibovespa (B3)",
            "Pregão B3 · Liquidação em D+2 úteis",
            "D_PLUS_2",
            2, 0, 0,
            new BigDecimal("20.00"),
            "Ordens executadas em horário de pregão B3 (10h–17h) liquidam em D+2 úteis",
            "0,10% a.a. gestão ETF · Corretagem zero",
            "IR de 15% sobre ganho de capital · Isento de IOF",
            "ETFs de renda variável possuem alíquota fixa de 15% de IR sobre o lucro líquido na venda (sem isenção de R$ 20 mil).",
            false, false,
            new BigDecimal("0.1650"),
            new BigDecimal("100.00"),
            "Exposição diversificada em uma única cota às principais empresas listadas na Bolsa de Valores brasileira.",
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
            "Pátria Investimentos / Negociado na B3",
            "Cotas custodiadas na B3 lastreadas em imóveis logísticos (sem FGC)",
            "VARIABLE_INCOME",
            "ARROJADO",
            "Médio-Alto",
            4,
            "IFIX · Galpões Logísticos AAA",
            "Pregão B3 · Liquidação em D+2 úteis",
            "D_PLUS_2",
            2, 0, 0,
            new BigDecimal("20.00"),
            "Vendas em pregão B3 liquidam em conta em D+2 úteis",
            "0,60% a.a. gestão FII · Corretagem zero",
            "Proventos isentos de IR · 20% IR sobre ganho de capital na venda",
            "Rendimentos mensais distribuídos são isentos de IR para PF; lucro eventual na venda das cotas tem alíquota de 20%.",
            false, false,
            new BigDecimal("0.1180"),
            new BigDecimal("150.00"),
            "Fundo imobiliário focado em galpões logísticos de alto padrão com distribuição recorrente de aluguéis.",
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
            .orElse(CATALOG.get(0));
    }

    public boolean isGoodPayer(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) return false;
        if (acc.daysOverdue != null && acc.daysOverdue > 0) return false;
        return CardInvoice.count("accountId = ?1 and (status = 'OVERDUE_PARTIAL' or status = 'OVERDUE')", accountId) == 0;
    }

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

    private LocalDate addBusinessDays(LocalDate start, int businessDays) {
        LocalDate d = start;
        int added = 0;
        while (added < businessDays) {
            d = d.plusDays(1);
            d = businessDayUtils.adjustToNextBusinessDay(d).effectiveDate();
            added++;
        }
        return d;
    }

    public PositionDetailDTO toPositionDetail(InvestmentPosition p) {
        InvestmentCatalogItem cat = findCatalog(p.productCode);
        LocalDate createdDate = p.createdAt != null
            ? p.createdAt.atZone(ZoneId.systemDefault()).toLocalDate()
            : LocalDate.now();
        long daysHeld = Math.max(1, ChronoUnit.DAYS.between(createdDate, LocalDate.now()) + 1);

        BigDecimal principal = p.investedAmount != null ? p.investedAmount : BigDecimal.ZERO;
        BigDecimal annualRate = p.annualYieldRate != null ? p.annualYieldRate : cat.annualYieldRate();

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

        // Avaliação das regras reais de resgate
        LocalDate unlockDate = cat.lockupDays() > 0 ? createdDate.plusDays(cat.lockupDays()) : null;
        LocalDate maturityDate = cat.maturityMonths() > 0 ? createdDate.plusMonths(cat.maturityMonths()) : null;
        boolean allowed = true;
        String blockedReason = null;
        BigDecimal maxRedeemable = grossValue;

        if ("AT_MATURITY".equals(cat.redemptionRule()) && maturityDate != null && LocalDate.now().isBefore(maturityDate)) {
            allowed = false;
            maxRedeemable = BigDecimal.ZERO;
            blockedReason = "Resgate permitido apenas no vencimento (" + maturityDate.format(BR_DATE) + ").";
        } else if ("LOCKED_CARENCIA".equals(cat.redemptionRule()) && unlockDate != null && LocalDate.now().isBefore(unlockDate)) {
            allowed = false;
            maxRedeemable = BigDecimal.ZERO;
            blockedReason = "Em período de carência de " + cat.lockupDays() + " dias. Resgate liberado a partir de " + unlockDate.format(BR_DATE) + ".";
        } else if ("CDB_CREDIT_LIMIT".equals(p.assetClass) && p.linkedCardId != null && p.grantedLimitAmount != null && p.grantedLimitAmount.compareTo(BigDecimal.ZERO) > 0) {
            Card card = Card.findById(p.linkedCardId);
            if (card != null) {
                BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
                BigDecimal currentLimit = card.creditLimit != null ? card.creditLimit : BigDecimal.ZERO;
                BigDecimal reducibleLimit = currentLimit.subtract(used).max(BigDecimal.ZERO);
                if (reducibleLimit.compareTo(BigDecimal.ZERO) <= 0) {
                    allowed = false;
                    maxRedeemable = BigDecimal.ZERO;
                    blockedReason = "Limite garantido totalmente comprometido na fatura do cartão. Pague a fatura para liberar o resgate.";
                } else if (reducibleLimit.compareTo(p.grantedLimitAmount) < 0) {
                    BigDecimal freeRatio = reducibleLimit.divide(p.grantedLimitAmount, 6, RoundingMode.DOWN);
                    maxRedeemable = grossValue.multiply(freeRatio).setScale(2, RoundingMode.DOWN);
                }
            }
        }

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
            p.id, p.assetClass, p.productCode, p.productName, cat.issuer(), cat.guarantee(),
            cat.riskLevel(), cat.riskScale(), cat.liquidity(), cat.redemptionRule(),
            allowed, blockedReason, unlockDate, maturityDate, cat.minRedemption(), maxRedeemable,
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
        List<InvestmentRedemption> pending = InvestmentRedemption.find(
            "accountId = ?1 and status = 'PENDING_SETTLEMENT' order by requestedAt desc", accountId
        ).list();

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

        BigDecimal baseMultiplier = BigDecimal.ONE.add(resolveCdbBonusRate(accountId, new BigDecimal("1000.00")));

        return new PortfolioSummaryDTO(
            profile, describeProfile(profile),
            totalInv, totalGross, totalNet, fixed, variable, investback, cdbLimit,
            baseMultiplier, detailed, pending, CATALOG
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
        return Map.of("investorProfile", profile, "description", describeProfile(profile), "message", "Perfil atualizado para " + profile + ".");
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

    /**
     * Resgate parcial ou total de UMA posição específica, validando regras reais de liquidez:
     * - DAILY_D0: crédito líquido imediato em conta
     * - D_PLUS_1 / D_PLUS_2: cria ordem em liquidação com data útil prevista (InvestmentRedemption)
     * - LOCKED_CARENCIA / AT_MATURITY: bloqueia antes da data liberada
     */
    @Transactional
    public Map<String, Object> redeem(
        UUID accountId,
        UUID positionId,
        BigDecimal requestedGrossAmount,
        String password,
        String stoken
    ) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);

        InvestmentPosition pos = InvestmentPosition.findById(positionId);
        if (pos == null || !pos.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Investimento não encontrado.");
        }

        PositionDetailDTO detail = toPositionDetail(pos);
        InvestmentCatalogItem cat = findCatalog(pos.productCode);

        if (!detail.redemptionAllowed()) {
            throw new IllegalArgumentException(
                detail.redemptionBlockedReason() != null
                    ? detail.redemptionBlockedReason()
                    : "Resgate indisponível para este título no momento."
            );
        }

        BigDecimal grossTotal = detail.grossValue();
        BigDecimal maxAllowed = detail.maxRedeemableAmount();
        BigDecimal grossToRedeem = (requestedGrossAmount == null)
            ? maxAllowed
            : requestedGrossAmount.setScale(2, RoundingMode.HALF_UP);

        if (grossToRedeem.compareTo(BigDecimal.ZERO) <= 0 || grossToRedeem.compareTo(maxAllowed) > 0) {
            throw new IllegalArgumentException("Informe um valor de resgate entre R$ 1,00 e R$ " + maxAllowed + ".");
        }
        boolean isFullRedemption = grossTotal.subtract(grossToRedeem).compareTo(new BigDecimal("0.01")) <= 0;
        if (!isFullRedemption && grossToRedeem.compareTo(cat.minRedemption()) < 0) {
            throw new IllegalArgumentException("O resgate parcial mínimo para este produto é R$ " + cat.minRedemption() + ".");
        }

        BigDecimal ratio = isFullRedemption
            ? BigDecimal.ONE
            : grossToRedeem.divide(grossTotal, 8, RoundingMode.HALF_UP);

        BigDecimal iofSlice = detail.iofAmount().multiply(ratio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal irSlice = detail.irAmount().multiply(ratio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal netSlice = grossToRedeem.subtract(iofSlice).subtract(irSlice).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        // Ajuste proporcional do limite do cartão para CDB Mais Limite
        if ("CDB_CREDIT_LIMIT".equals(pos.assetClass) && pos.linkedCardId != null && pos.grantedLimitAmount != null) {
            Card card = Card.findById(pos.linkedCardId);
            if (card != null) {
                BigDecimal limitToRemove = isFullRedemption
                    ? pos.grantedLimitAmount
                    : pos.grantedLimitAmount.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
                BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
                BigDecimal newLimit = card.creditLimit.subtract(limitToRemove).max(BigDecimal.ZERO);
                if (newLimit.compareTo(used) < 0) {
                    throw new IllegalArgumentException(
                        "Este valor de resgate ultrapassa a parcela livre no cartão. Pague a fatura ou reduza o valor."
                    );
                }
                card.creditLimit = newLimit;
                card.preApprovedLimit = card.preApprovedLimit != null
                    ? card.preApprovedLimit.subtract(limitToRemove).max(newLimit)
                    : newLimit;
                card.persist();
                pos.grantedLimitAmount = pos.grantedLimitAmount.subtract(limitToRemove).max(BigDecimal.ZERO);
            }
        }

        // Atualiza ou encerra SOMENTE a posição selecionada
        if (isFullRedemption) {
            pos.delete();
        } else {
            BigDecimal principalSlice = pos.investedAmount.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
            pos.investedAmount = pos.investedAmount.subtract(principalSlice).max(BigDecimal.ZERO);
            pos.currentValue = grossTotal.subtract(grossToRedeem).max(BigDecimal.ZERO);
            pos.updatedAt = Instant.now();
            pos.persist();
        }

        Account account = Account.findById(accountId);
        if (account == null) throw new IllegalArgumentException("Conta não encontrada.");

        // Se liquidez D+1 ou D+2: agenda liquidação na data útil prevista
        if (cat.settlementDays() > 0) {
            LocalDate settleDate = addBusinessDays(LocalDate.now(), cat.settlementDays());
            InvestmentRedemption order = new InvestmentRedemption();
            order.accountId = accountId;
            order.positionId = isFullRedemption ? null : pos.id;
            order.productCode = pos.productCode;
            order.productName = pos.productName;
            order.grossAmount = grossToRedeem;
            order.iofAmount = iofSlice;
            order.irAmount = irSlice;
            order.netAmount = netSlice;
            order.liquidityLabel = "D+" + cat.settlementDays() + " útil";
            order.expectedSettlementDate = settleDate;
            order.status = "PENDING_SETTLEMENT";
            order.persist();

            new AuditLog(accountId, "INVESTMENT_REDEMPTION_SCHEDULED",
                pos.productCode + " | Líquido R$ " + netSlice + " | Liquidação " + settleDate.format(BR_DATE)).persist();

            return Map.of(
                "immediate", false,
                "partial", !isFullRedemption,
                "grossRedeemed", grossToRedeem,
                "redeemedAmount", netSlice,
                "iofAmount", iofSlice,
                "irAmount", irSlice,
                "expectedSettlementDate", settleDate.toString(),
                "message", "Resgate " + (isFullRedemption ? "total" : "parcial") + " solicitado! Valor líquido estimado de R$ "
                    + netSlice + " será creditado em conta em " + settleDate.format(BR_DATE) + " (D+" + cat.settlementDays() + " útil)."
            );
        }

        // Liquidez Diária (D+0): credita imediatamente na conta
        account.balance = account.balance.add(netSlice);
        account.persist();

        Transaction tx = new Transaction(accountId, netSlice, "CREDIT", "REDM-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Resgate " + (isFullRedemption ? "total" : "parcial") + " · " + pos.productName
            + " (IOF: R$ " + iofSlice + " · IR: R$ " + irSlice + ")";
        tx.persist();

        new AuditLog(accountId, "INVESTMENT_REDEEMED", pos.productCode + " | Líquido R$ " + netSlice).persist();

        return Map.of(
            "immediate", true,
            "partial", !isFullRedemption,
            "grossRedeemed", grossToRedeem,
            "redeemedAmount", netSlice,
            "iofAmount", iofSlice,
            "irAmount", irSlice,
            "newBalance", account.balance,
            "message", "Resgate " + (isFullRedemption ? "total" : "parcial") + " concluído! R$ " + netSlice + " creditados na sua conta."
        );
    }

    /** Backoffice: liquida manualmente um resgate D+1/D+2 pendente para testes. */
    @Transactional
    public Map<String, Object> sandboxSettleRedemption(UUID accountId, UUID redemptionId) {
        InvestmentRedemption order = InvestmentRedemption.findById(redemptionId);
        if (order == null || !order.accountId.equals(accountId) || !"PENDING_SETTLEMENT".equals(order.status)) {
            throw new IllegalArgumentException("Resgate pendente não encontrado.");
        }
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");

        acc.balance = acc.balance.add(order.netAmount);
        acc.persist();

        order.status = "SETTLED";
        order.settledAt = Instant.now();
        order.persist();

        Transaction tx = new Transaction(accountId, order.netAmount, "CREDIT", "RSET-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = "Liquidação de resgate (" + order.liquidityLabel + ") · " + order.productName;
        tx.persist();

        new AuditLog(accountId, "INVESTMENT_REDEMPTION_SETTLED", order.productCode + " | R$ " + order.netAmount).persist();
        return Map.of("message", "Resgate de R$ " + order.netAmount + " liquidado e creditado na conta.", "newBalance", acc.balance);
    }
}
