package com.wallet.modules.rewards;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/rewards")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Samsung Rewards", description = "Extrato, Níveis Bronze/Prata/Ouro, Gift Card Uber, Cashback e Transferência de Milhas")
public class RewardsExchangeController {

    @Inject JsonWebToken jwt;
    @Inject SecurityTokenService stokenService;

    public record PartnerOption(
        String partnerCode,
        String name,
        String category,
        int minPoints,
        BigDecimal brlPerPoint,
        String parityLabel,
        String settlementSla,
        String requiredFieldLabel,
        String requiredFieldPlaceholder,
        String rulesSummary
    ) {}

    public record ConvertRequest(
        String partnerCode,
        Integer points,
        String memberId,
        String memberEmail,
        String passportName,
        Boolean confirmSameCpf,
        Boolean acceptIrreversible,
        String password,
        String stoken
    ) {}

    private static final List<PartnerOption> PARTNERS = List.of(
        new PartnerOption(
            "UBER", "Uber (Gift Card)", "MOBILITY", 500, new BigDecimal("0.042"),
            "1.000 pts = R$ 42,00 em crédito Uber Cash", "Código imediato",
            null, null,
            "Gera um código Gift Card para resgatar diretamente no app da Uber (Carteira > Gift Card)."
        ),
        new PartnerOption(
            "CASHBACK", "Cashback em Conta", "CASH", 500, new BigDecimal("0.035"),
            "1.000 pts = R$ 35,00 na conta", "Crédito imediato",
            null, null,
            "Valor creditado diretamente no saldo disponível da sua conta Banco Samsung."
        ),
        new PartnerOption(
            "SMILES", "Smiles (GOL)", "AIRLINE_BR", 1000, BigDecimal.ZERO,
            "1 ponto = 1 milha Smiles", "Até 3 dias úteis",
            "Número Smiles (9 dígitos)", "Ex.: 123456789",
            "Transferência válida apenas para conta Smiles ativa no mesmo CPF do titular. Operação irreversível."
        ),
        new PartnerOption(
            "LATAM_PASS", "LATAM Pass", "AIRLINE_BR", 1000, BigDecimal.ZERO,
            "1 ponto = 1 ponto LATAM Pass", "Até 3 dias úteis",
            "E-mail cadastrado no LATAM Pass", "seuemail@exemplo.com",
            "A conta LATAM Pass precisa estar ativa no mesmo CPF do titular. Operação irreversível."
        ),
        new PartnerOption(
            "AZUL", "Azul Fidelidade", "AIRLINE_BR", 1000, BigDecimal.ZERO,
            "1 ponto = 1 ponto Azul", "Até 3 dias úteis",
            "Número TudoAzul ou CPF cadastrado", "Ex.: 10 dígitos ou CPF",
            "Conta Azul Fidelidade deve estar ativa na mesma titularidade (CPF). Operação irreversível."
        ),
        new PartnerOption(
            "TAP", "TAP Miles&Go", "AIRLINE_INTL", 2000, BigDecimal.ZERO,
            "1 ponto = 1 milha TAP Miles&Go", "Até 5 dias úteis",
            "Número de Cliente TAP (TP + 9 dígitos)", "Ex.: TP123456789",
            "Exige Número TAP Miles&Go ativo e nome idêntico ao cadastro/passaporte. Operação irreversível."
        )
    );

    @GET
    @Path("/statement")
    @RolesAllowed("USER")
    public Response getStatement() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account acc = Account.findById(accountId);
        int points = acc != null && acc.rewardsPoints != null ? acc.rewardsPoints : 0;

        String monthPrefix = YearMonth.now().toString();
        long walletPaysCount = RewardPointEntry.count(
            "accountId = ?1 and sourceType = 'WALLET_EXTERNAL_PAY' and referenceId like ?2",
            accountId, monthPrefix + ":%"
        );

        // Critério 2: volume mensal de gastos nos cartões Banco Samsung
        BigDecimal silverSpendTarget = new BigDecimal("1500.00");
        BigDecimal goldSpendTarget = new BigDecimal("5000.00");
        List<CardPurchase> monthPurchases = CardPurchase.find(
            "accountId = ?1 and firstInvoiceMonth = ?2", accountId, monthPrefix
        ).list();
        BigDecimal samsungCardSpend = monthPurchases.stream()
            .filter(p -> p.cardLabel == null || !p.cardLabel.contains("(Wallet)"))
            .map(p -> p.totalAmount != null ? p.totalAmount : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        int rankByCount = walletPaysCount >= 21 ? 3 : walletPaysCount >= 11 ? 2 : 1;
        int rankBySpend = samsungCardSpend.compareTo(goldSpendTarget) >= 0 ? 3
            : samsungCardSpend.compareTo(silverSpendTarget) >= 0 ? 2 : 1;
        int finalRank = Math.max(rankByCount, rankBySpend);

        String walletTier = finalRank == 3 ? "Ouro" : finalRank == 2 ? "Prata" : "Bronze";
        int ptsPerWalletPay = finalRank == 3 ? 30 : finalRank == 2 ? 20 : 10;
        String unlockedBy = finalRank == 1 ? "BASE"
            : (rankByCount == finalRank && rankBySpend == finalRank) ? "AMBOS"
            : (rankBySpend == finalRank ? "GASTOS_CARTAO" : "QUANTIDADE_COMPRAS");

        List<RewardPointEntry> entries = RewardPointEntry.find(
            "accountId = ?1 order by createdAt desc", accountId
        ).page(0, 100).list();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pointsBalance", points);
        out.put("walletTier", walletTier);
        out.put("tierUnlockedBy", unlockedBy);
        out.put("walletMonthlyTransactions", walletPaysCount);
        out.put("walletMaxMonthlyTransactions", 30);
        out.put("walletPointsPerPurchase", ptsPerWalletPay);
        out.put("samsungMonthlyCardSpend", samsungCardSpend);
        out.put("silverSpendTarget", silverSpendTarget);
        out.put("goldSpendTarget", goldSpendTarget);
        out.put("entries", entries);
        out.put("partners", PARTNERS);
        return Response.ok(out).build();
    }

    @POST
    @Path("/convert")
    @Transactional
    @RolesAllowed("USER")
    public Response convert(ConvertRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.partnerCode() == null || req.points() == null) {
                return Response.status(400).entity(Map.of("message", "Informe o destino e a quantidade de pontos.")).build();
            }
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            PartnerOption partner = PARTNERS.stream()
                .filter(p -> p.partnerCode().equalsIgnoreCase(req.partnerCode()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Parceiro inválido."));

            int pts = req.points();
            if (pts < partner.minPoints()) {
                throw new IllegalArgumentException("Mínimo para " + partner.name() + " é " + partner.minPoints() + " pontos.");
            }

            Account acc = Account.findById(accountId);
            if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
            int currentPts = acc.rewardsPoints == null ? 0 : acc.rewardsPoints;
            if (currentPts < pts) {
                throw new IllegalArgumentException("Saldo de pontos insuficiente (disponível: " + currentPts + " pts).");
            }

            // Validações reais por programa de fidelidade aéreo
            if (partner.category().startsWith("AIRLINE")) {
                if (!Boolean.TRUE.equals(req.confirmSameCpf()) || !Boolean.TRUE.equals(req.acceptIrreversible())) {
                    throw new IllegalArgumentException("Confirme a mesma titularidade (CPF) e a ciência de que a transferência é irreversível.");
                }
                switch (partner.partnerCode()) {
                    case "SMILES" -> {
                        String sm = req.memberId() == null ? "" : req.memberId().replaceAll("\\D", "");
                        if (sm.length() < 9) throw new IllegalArgumentException("Informe o Número Smiles válido (9 dígitos).");
                    }
                    case "LATAM_PASS" -> {
                        if (req.memberEmail() == null || !req.memberEmail().contains("@")) {
                            throw new IllegalArgumentException("Informe o e-mail cadastrado na sua conta LATAM Pass.");
                        }
                    }
                    case "AZUL" -> {
                        if (req.memberId() == null || req.memberId().trim().length() < 6) {
                            throw new IllegalArgumentException("Informe seu número TudoAzul / CPF cadastrado na Azul Fidelidade.");
                        }
                    }
                    case "TAP" -> {
                        String tp = req.memberId() == null ? "" : req.memberId().trim().toUpperCase(Locale.ROOT);
                        if (!tp.matches("^TP\\d{9}$")) {
                            throw new IllegalArgumentException("Informe o Número de Cliente TAP no formato TP + 9 dígitos (ex.: TP123456789).");
                        }
                        if (req.passportName() == null || req.passportName().trim().length() < 4) {
                            throw new IllegalArgumentException("Informe o nome completo conforme cadastro/passaporte na TAP Miles&Go.");
                        }
                    }
                }
            }

            int newPts = currentPts - pts;
            acc.rewardsPoints = newPts;

            String detailMsg;
            BigDecimal amountBrl = null;
            String giftCardCode = null;
            List<String> redemptionSteps = List.of();

            if ("CASHBACK".equals(partner.partnerCode())) {
                amountBrl = BigDecimal.valueOf(pts).multiply(partner.brlPerPoint()).setScale(2, RoundingMode.HALF_UP);
                acc.balance = acc.balance.add(amountBrl);
                Transaction tx = new Transaction(accountId, amountBrl, "CREDIT", "RWDC-" + UUID.randomUUID());
                tx.status = "COMPLETED";
                tx.infoPagador = "Resgate Samsung Rewards (" + pts + " pts → Cashback em conta)";
                tx.persist();
                detailMsg = pts + " pontos resgatados em R$ " + amountBrl + " diretamente na sua conta.";
            } else if ("UBER".equals(partner.partnerCode())) {
                amountBrl = BigDecimal.valueOf(pts).multiply(partner.brlPerPoint()).setScale(2, RoundingMode.HALF_UP);
                String rawHex = UUID.randomUUID().toString().replace("-", "").toUpperCase(Locale.ROOT);
                giftCardCode = "UBR" + rawHex.substring(0, 4) + rawHex.substring(4, 8) + rawHex.substring(8, 12);
                redemptionSteps = List.of(
                    "Abra o aplicativo da Uber e toque em Conta.",
                    "Selecione Carteira e toque em Adicionar forma de pagamento.",
                    "Toque em Gift Card e informe o código abaixo sem espaços.",
                    "O valor de R$ " + amountBrl + " entra imediatamente no seu saldo Uber Cash."
                );
                detailMsg = "Gift Card Uber de R$ " + amountBrl + " gerado com sucesso!";
            } else {
                String ref = "LATAM_PASS".equals(partner.partnerCode()) ? req.memberEmail().trim() : req.memberId().trim();
                detailMsg = "Solicitação enviada! " + pts + " pontos transferidos para " + partner.name()
                    + " (" + ref + "). Crédito previsto: " + partner.settlementSla() + ".";
            }

            acc.persist();

            RewardPointEntry entry = new RewardPointEntry();
            entry.accountId = accountId;
            entry.sourceType = "REDEEM";
            entry.referenceId = giftCardCode != null ? giftCardCode : partner.partnerCode();
            entry.description = "Resgate " + partner.name()
                + (giftCardCode != null ? " · Código " + giftCardCode : (amountBrl != null ? " (R$ " + amountBrl + ")" : " (" + pts + " milhas)"));
            entry.amountBrl = amountBrl;
            entry.points = -pts;
            entry.balanceAfter = newPts;
            entry.persist();

            new AuditLog(accountId, "REWARDS_CONVERTED", partner.partnerCode() + " | -" + pts + " pts").persist();

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("pointsBalance", newPts);
            out.put("newAccountBalance", acc.balance);
            out.put("amountBrl", amountBrl);
            out.put("giftCardCode", giftCardCode);
            out.put("redemptionSteps", redemptionSteps);
            out.put("settlementSla", partner.settlementSla());
            out.put("message", detailMsg);
            return Response.ok(out).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
