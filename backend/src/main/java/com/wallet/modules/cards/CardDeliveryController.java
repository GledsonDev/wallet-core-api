package com.wallet.modules.cards;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.CryptoUtils;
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
import java.time.Instant;
import java.time.YearMonth;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/cards")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Cards Delivery & External Pay", description = "Rastreamento de entrega de cartão físico, desbloqueio por CVV e pagamentos via Wallet em cartões externos")
public class CardDeliveryController {

    @Inject JsonWebToken jwt;
    @Inject CryptoUtils cryptoUtils;
    @Inject SecurityTokenService stokenService;

    public record DeliverySetupRequest(String deliveryAddress) {}
    public record ActivateCardRequest(String last4, String cvv, String password, String stoken) {}
    public record ExternalPayRequest(String merchantName, String channel, BigDecimal amount, String password, String stoken) {}

    /** Registra endereço de entrega e coloca cartão físico recém-emitido em trânsito (bloqueado até chegada). */
    @POST
    @Path("/{cardId}/delivery/dispatch")
    @Transactional
    @RolesAllowed("USER")
    public Response dispatchPhysical(@PathParam("cardId") UUID cardId, DeliverySetupRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId) || Boolean.TRUE.equals(card.isExternal) || card.parentCardId != null) {
            return Response.status(404).entity(Map.of("message", "Cartão físico não encontrado.")).build();
        }
        if (req == null || req.deliveryAddress() == null || req.deliveryAddress().isBlank()) {
            return Response.status(400).entity(Map.of("message", "Confirme o endereço de entrega do cartão.")).build();
        }

        String code = "SW-BR-" + String.format("%06d", Math.abs(card.id.hashCode()) % 1_000_000) + "-SP";
        card.deliveryAddress = req.deliveryAddress().trim();
        card.trackingCode = code;
        card.deliveryStatus = "IN_PRODUCTION";
        card.status = Card.CardStatus.BLOCKED;
        card.persist();

        new AuditLog(accountId, "CARD_DISPATCHED", code + " | " + card.cardNumberMasked).persist();
        return Response.ok(Map.of(
            "trackingCode", code,
            "deliveryStatus", card.deliveryStatus,
            "deliveryAddress", card.deliveryAddress,
            "status", card.status.name(),
            "message", "Cartão enviado para produção! Ele permanece bloqueado por segurança até você confirmar o recebimento com o CVV."
        )).build();
    }

    /** Retorna status de rastreamento do cartão físico (inclui CVV de envelope simulado apenas quando DELIVERED). */
    @GET
    @Path("/{cardId}/delivery")
    @RolesAllowed("USER")
    public Response getDeliveryStatus(@PathParam("cardId") UUID cardId) {
        UUID accountId = UUID.fromString(jwt.getName());
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) return Response.status(404).build();

        String dStatus = card.deliveryStatus != null ? card.deliveryStatus : "ACTIVATED";
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("cardId", card.id);
        resp.put("cardNumberMasked", card.cardNumberMasked);
        resp.put("status", card.status.name());
        resp.put("deliveryStatus", dStatus);
        resp.put("trackingCode", card.trackingCode);
        resp.put("deliveryAddress", card.deliveryAddress);

        if ("DELIVERED".equals(dStatus) && card.encryptedCvv != null) {
            // Simula o cliente olhando o verso do cartão físico que acabou de chegar no envelope
            resp.put("envelopeCvvHint", cryptoUtils.decrypt(card.encryptedCvv));
        }
        return Response.ok(resp).build();
    }

    /** Avança etapa logística no Sandbox: IN_PRODUCTION -> SHIPPED -> OUT_FOR_DELIVERY -> DELIVERED */
    @POST
    @Path("/{cardId}/sandbox/advance-delivery")
    @Transactional
    @RolesAllowed("USER")
    public Response advanceDelivery(@PathParam("cardId") UUID cardId) {
        UUID accountId = UUID.fromString(jwt.getName());
        Card card = Card.findById(cardId);
        if (card == null || !card.accountId.equals(accountId)) {
            return Response.status(404).entity(Map.of("message", "Cartão não encontrado.")).build();
        }
        String curr = card.deliveryStatus != null ? card.deliveryStatus : "ACTIVATED";
        String next = switch (curr) {
            case "IN_PRODUCTION" -> "SHIPPED";
            case "SHIPPED" -> "OUT_FOR_DELIVERY";
            case "OUT_FOR_DELIVERY" -> "DELIVERED";
            default -> curr;
        };
        card.deliveryStatus = next;
        card.persist();

        return Response.ok(Map.of(
            "deliveryStatus", next,
            "trackingCode", card.trackingCode != null ? card.trackingCode : "",
            "message", "Rastreio atualizado para: " + next
        )).build();
    }

    /** Desbloqueia cartão físico após entrega validando últimos 4 dígitos + CVV impresso + senha + SToken. */
    @POST
    @Path("/{cardId}/activate-delivery")
    @Transactional
    @RolesAllowed("USER")
    public Response activateDelivery(@PathParam("cardId") UUID cardId, ActivateCardRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados do cartão recebido.")).build();
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            Card card = Card.findById(cardId);
            if (card == null || !card.accountId.equals(accountId)) {
                throw new IllegalArgumentException("Cartão não encontrado.");
            }
            if (!"DELIVERED".equals(card.deliveryStatus)) {
                throw new IllegalArgumentException("O cartão ainda não consta como entregue. Acompanhe o rastreamento.");
            }

            String digits = card.cardNumberMasked != null ? card.cardNumberMasked.replaceAll("\\D", "") : "";
            String expectedLast4 = digits.length() >= 4 ? digits.substring(digits.length() - 4) : "";
            String expectedCvv = card.encryptedCvv != null ? cryptoUtils.decrypt(card.encryptedCvv) : "";

            if (req.last4() == null || !req.last4().trim().equals(expectedLast4)) {
                throw new IllegalArgumentException("Os 4 últimos dígitos não conferem com o cartão emitido.");
            }
            if (req.cvv() == null || !req.cvv().trim().equals(expectedCvv)) {
                throw new IllegalArgumentException("Código de segurança (CVV) incorreto.");
            }

            card.deliveryStatus = "ACTIVATED";
            card.status = Card.CardStatus.ACTIVE;
            card.persist();

            new AuditLog(accountId, "CARD_ACTIVATED_AFTER_DELIVERY", card.cardNumberMasked).persist();
            return Response.ok(Map.of("status", "ACTIVE", "deliveryStatus", "ACTIVATED", "message", "Cartão físico desbloqueado e pronto para uso!")).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    /**
     * Pagamento com cartão de OUTRO BANCO via Samsung Wallet (NFC / Online).
     * Segue a regra oficial do Samsung Rewards Brasil:
     * - Bronze (1–10 compras/mês): 10 pts/compra
     * - Prata (11–20 compras/mês): 20 pts/compra
     * - Ouro (21–30 compras/mês): 30 pts/compra (máximo 30 compras pontuáveis/mês)
     */
    @POST
    @Path("/{cardId}/wallet-pay")
    @Transactional
    @RolesAllowed("USER")
    public Response payWithExternalWalletCard(@PathParam("cardId") UUID cardId, ExternalPayRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.merchantName() == null || req.merchantName().isBlank() || req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
                return Response.status(400).entity(Map.of("message", "Informe estabelecimento e valor válido.")).build();
            }
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            Card card = Card.findById(cardId);
            if (card == null || !card.accountId.equals(accountId) || !Boolean.TRUE.equals(card.isExternal)) {
                throw new IllegalArgumentException("Cartão de outro banco não encontrado.");
            }
            if (card.status != Card.CardStatus.ACTIVE) {
                throw new IllegalArgumentException("Este cartão está bloqueado na carteira.");
            }

            BigDecimal rounded = req.amount().setScale(2, RoundingMode.HALF_UP);
            String channel = "ONLINE".equalsIgnoreCase(req.channel()) ? "ONLINE" : "PHYSICAL";
            String monthPrefix = YearMonth.now().toString();
            String last4 = card.cardNumberMasked != null ? card.cardNumberMasked.replaceAll("\\D", "") : "0000";
            if (last4.length() > 4) last4 = last4.substring(last4.length() - 4);

            long walletTxCountThisMonth = RewardPointEntry.count(
                "accountId = ?1 and sourceType = 'WALLET_EXTERNAL_PAY' and referenceId like ?2",
                accountId, monthPrefix + ":%"
            );

            int nextTxNumber = (int) walletTxCountThisMonth + 1;
            List<CardPurchase> monthPurchases = CardPurchase.find(
                "accountId = ?1 and firstInvoiceMonth = ?2", accountId, monthPrefix
            ).list();
            BigDecimal samsungCardSpend = monthPurchases.stream()
                .filter(p -> p.cardLabel == null || !p.cardLabel.contains("(Wallet)"))
                .map(p -> p.totalAmount != null ? p.totalAmount : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

            int rankByCount = nextTxNumber >= 21 ? 3 : nextTxNumber >= 11 ? 2 : 1;
            int rankBySpend = samsungCardSpend.compareTo(new BigDecimal("5000.00")) >= 0 ? 3
                : samsungCardSpend.compareTo(new BigDecimal("1500.00")) >= 0 ? 2 : 1;
            int finalRank = Math.max(rankByCount, rankBySpend);

            int earnedPoints = 0;
            String tierName = finalRank == 3 ? "Ouro" : finalRank == 2 ? "Prata" : "Bronze";
            if (nextTxNumber <= 30) {
                earnedPoints = finalRank == 3 ? 30 : finalRank == 2 ? 20 : 10;
            } else {
                tierName = tierName + " (limite mensal atingido)";
            }

            CardPurchase purchase = new CardPurchase();
            purchase.accountId = accountId;
            purchase.cardId = card.id;
            purchase.cardLast4 = last4;
            purchase.cardLabel = card.issuerName + " (Wallet)";
            purchase.merchantName = req.merchantName().trim();
            purchase.category = "WALLET";
            purchase.channel = channel;
            purchase.totalAmount = rounded;
            purchase.installments = 1;
            purchase.installmentAmount = rounded;
            purchase.firstInvoiceMonth = monthPrefix;
            purchase.pointsEarned = earnedPoints;
            purchase.status = "POSTED";
            purchase.createdAt = Instant.now();
            purchase.persist();

            Account acc = Account.findById(accountId);
            if (acc != null && earnedPoints > 0) {
                int newBal = (acc.rewardsPoints == null ? 0 : acc.rewardsPoints) + earnedPoints;
                acc.rewardsPoints = newBal;
                acc.persist();

                RewardPointEntry entry = new RewardPointEntry();
                entry.accountId = accountId;
                entry.sourceType = "WALLET_EXTERNAL_PAY";
                entry.referenceId = monthPrefix + ":" + purchase.id;
                entry.description = "Pagamento Samsung Wallet · " + purchase.merchantName + " (Nível " + tierName + ")";
                entry.cardLast4 = last4;
                entry.amountBrl = rounded;
                entry.points = earnedPoints;
                entry.balanceAfter = newBal;
                entry.persist();
            }

            return Response.status(201).entity(Map.of(
                "purchaseId", purchase.id,
                "pointsEarned", earnedPoints,
                "walletTier", tierName,
                "monthlyWalletPurchases", nextTxNumber,
                "message", "Pagamento via Samsung Wallet registrado!"
                    + (earnedPoints > 0 ? " +" + earnedPoints + " pontos Samsung Rewards (Nível " + tierName + ")." : "")
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
