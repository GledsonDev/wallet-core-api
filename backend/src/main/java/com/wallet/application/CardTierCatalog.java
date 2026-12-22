package com.wallet.application;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

public final class CardTierCatalog {

    private CardTierCatalog() {}

    public record TierSpec(
        String tier,
        String label,
        String bin6,
        BigDecimal preApprovedLimit,
        BigDecimal flexMultiplier,
        BigDecimal monthlyInterestRate,
        BigDecimal annualFee,
        BigDecimal waiverMonthlySpend,
        BigDecimal waiverInvestment,
        BigDecimal pointsPerUsd,
        BigDecimal cashbackRate,
        BigDecimal investbackRate,
        Integer loungeQuotaAnnual,
        int loungeGuestsPerVisit,
        List<String> visaBenefits
    ) {}

    private static final List<TierSpec> ALL = List.of(
        new TierSpec(
            "CLASSIC",
            "Visa Classic",
            "453211",
            new BigDecimal("2500.00"),
            new BigDecimal("1.00"),
            new BigDecimal("0.1499"),
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            new BigDecimal("1.0"),
            new BigDecimal("0.005"),
            new BigDecimal("0.006"),
            null,
            0,
            List.of(
                "Aceitação global em lojas físicas e online",
                "Pagamento por aproximação e carteiras digitais",
                "Programa de descontos Vai de Visa",
                "Saque emergencial na rede Visa Plus"
            )
        ),
        new TierSpec(
            "GOLD",
            "Visa Gold",
            "453222",
            new BigDecimal("5000.00"),
            new BigDecimal("1.00"),
            new BigDecimal("0.1349"),
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            BigDecimal.ZERO,
            new BigDecimal("1.2"),
            new BigDecimal("0.007"),
            new BigDecimal("0.008"),
            null,
            0,
            List.of(
                "Proteção de Compra contra roubo ou dano acidental",
                "Garantia Estendida Original (até 12 meses)",
                "Programa Vai de Visa",
                "Saque emergencial na rede Visa Plus"
            )
        ),
        new TierSpec(
            "PLATINUM",
            "Visa Platinum",
            "453233",
            new BigDecimal("12000.00"),
            new BigDecimal("1.05"),
            new BigDecimal("0.1199"),
            new BigDecimal("360.00"),
            new BigDecimal("3000.00"),
            new BigDecimal("50000.00"),
            new BigDecimal("1.6"),
            new BigDecimal("0.009"),
            new BigDecimal("0.010"),
            0,
            0,
            List.of(
                "Seguro de Emergência Médica Internacional",
                "Visa Médico Online",
                "Seguro para Veículos de Locadora",
                "Proteção de Compra e Garantia Estendida Original",
                "DragonPass / Visa Airport Companion pago (US$ 49/visita)"
            )
        ),
        new TierSpec(
            "SIGNATURE",
            "Visa Signature",
            "453244",
            new BigDecimal("22000.00"),
            new BigDecimal("1.15"),
            new BigDecimal("0.1049"),
            new BigDecimal("540.00"),
            new BigDecimal("5000.00"),
            new BigDecimal("100000.00"),
            new BigDecimal("2.0"),
            new BigDecimal("0.011"),
            new BigDecimal("0.0125"),
            0,
            0,
            List.of(
                "Seguro de Emergência Médica Internacional e Visa Médico Online",
                "Cobertura de Atraso de Bagagem Ampliada",
                "Cancelamento de Viagem",
                "Proteção de Compra e Garantia Estendida Original",
                "Vantagens em assinaturas, delivery e Duty Free"
            )
        ),
        new TierSpec(
            "INFINITE",
            "Visa Infinite",
            "453255",
            new BigDecimal("50000.00"),
            new BigDecimal("1.30"),
            new BigDecimal("0.0899"),
            new BigDecimal("960.00"),
            new BigDecimal("10000.00"),
            new BigDecimal("250000.00"),
            new BigDecimal("2.5"),
            new BigDecimal("0.014"),
            new BigDecimal("0.016"),
            4,
            0,
            List.of(
                "4 acessos grátis/ano DragonPass (Visa Airport Companion)",
                "Visa Infinite Lounge (GRU T3) e Fast Pass (GRU e GIG)",
                "Visa Luxury Hotel Collection",
                "Perda de Conexão Aérea, Atraso de Bagagem e Cancelamento de Viagem",
                "Seguro Emergência Médica Internacional e Visa Médico Online"
            )
        ),
        new TierSpec(
            "INFINITE_PRIVATE",
            "Visa Infinite Private",
            "453266",
            new BigDecimal("150000.00"),
            new BigDecimal("1.60"),
            new BigDecimal("0.0699"),
            new BigDecimal("1800.00"),
            new BigDecimal("25000.00"),
            new BigDecimal("1000000.00"),
            new BigDecimal("3.5"),
            new BigDecimal("0.020"),
            new BigDecimal("0.0225"),
            -1,
            2,
            List.of(
                "Acesso ilimitado DragonPass + até 2 convidados grátis por visita",
                "Sala exclusiva Visa Privilege em Guarulhos (GRU)",
                "Limite flexível ampliado (até 1,6x do limite base)",
                "Visa Luxury Hotel Collection, Fast Pass e seguros completos de viagem",
                "Maior pontuação Samsung Rewards e Investback"
            )
        )
    );

    public static List<TierSpec> listAll() {
        return ALL;
    }

    public static TierSpec resolve(String rawTier) {
        String key = rawTier == null ? "PLATINUM" : rawTier.trim().toUpperCase(Locale.ROOT);
        return ALL.stream()
            .filter(t -> t.tier().equals(key))
            .findFirst()
            .orElse(ALL.get(2));
    }

    /** Mínimo do slider: R$ 100 (ou R$ 50 se o limite aprovado for menor que 100; nunca abaixo de R$ 50). */
    public static BigDecimal minimumSliderLimit(BigDecimal maxLimit) {
        if (maxLimit == null) return new BigDecimal("100.00");
        return maxLimit.compareTo(new BigDecimal("100.00")) < 0
            ? new BigDecimal("50.00")
            : new BigDecimal("100.00");
    }
}