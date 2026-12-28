package com.wallet.application;

import com.wallet.domain.Card;
import com.wallet.domain.LoungePass;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SecurityScheme(securitySchemeName = "jwt", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
@SecurityRequirement(name = "jwt")
@Path("/api/v1/cards")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Cards & DragonPass", description = "Cartões físicos, virtuais vinculados (24h/recorrente), faturas e salas VIP")
public class CardController {

    @Inject JsonWebToken jwt;
    @Inject CardService cardService;
    @Inject CardBillingService billingService;

    public record IssueCardRequest(String tier, String nickname, String cardFunction, Integer dueDay, BigDecimal creditLimit, String rewardProgram) {}
    public record IssueVirtualRequest(String mode, String nickname, BigDecimal creditLimit, String password, String stoken) {}
    public record RevealRequest(String password, String stoken) {}
    public record AddExternalCardRequest(String issuerName, String brand, String cardFunction, String nickname, String holderName, String cardNumber, String expirationDate, String cvv, BigDecimal creditLimit, Integer dueDay) {}
    public record UpdateBillingRequest(Integer dueDay, BigDecimal creditLimit) {}
    public record CreatePurchaseRequest(String merchantName, String category, String channel, BigDecimal totalAmount, Integer installments, String password, String stoken) {}
    public record PayInvoiceRequest(BigDecimal amount, String password, String stoken) {}
    public record IssueLoungePassRequest(UUID cardId, String airportCode, String loungeName, Integer guestsCount) {}
    public record BankReduceLimitRequest(BigDecimal newLimit, String reason) {}
    public record SandboxCloseInvoiceRequest(String referenceMonth, Boolean simulatePastDue) {}

    @GET
    @Path("/tiers")
    public Response listTiers() {
        return Response.ok(CardTierCatalog.listAll()).build();
    }

    @POST
    @RolesAllowed("USER")
    public Response issueCard(IssueCardRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados do cartão físico.")).build();
            Card card = cardService.issuePhysicalCard(
                accountId, req.tier(), req.nickname(), req.cardFunction(), req.dueDay(), req.creditLimit(), req.rewardProgram()
            );
            return Response.status(Response.Status.CREATED).entity(CardResponseDTO.from(card)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/virtuals")
    @RolesAllowed("USER")
    public Response issueVirtual(@PathParam("cardId") UUID cardId, IssueVirtualRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Dados do cartão virtual obrigatórios.")).build();
            Card virtual = cardService.issueVirtualCard(
                accountId, cardId, req.mode(), req.nickname(), req.creditLimit(), req.password(), req.stoken()
            );
            return Response.status(Response.Status.CREATED).entity(CardResponseDTO.from(virtual)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/external")
    @RolesAllowed("USER")
    public Response addExternalCard(AddExternalCardRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Dados obrigatórios.")).build();
            Card card = cardService.addExternalCard(
                accountId, req.issuerName(), req.brand(), req.cardFunction(), req.nickname(),
                req.holderName(), req.cardNumber(), req.expirationDate(), req.cvv(), req.creditLimit(), req.dueDay()
            );
            return Response.status(Response.Status.CREATED).entity(CardResponseDTO.from(card)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @GET
    @RolesAllowed("USER")
    public Response listCards() {
        UUID accountId = UUID.fromString(jwt.getName());
        List<CardResponseDTO> cards = cardService.listPrimaryCardsByAccount(accountId)
            .stream().map(CardResponseDTO::from).toList();
        return Response.ok(cards).build();
    }

    @GET
    @Path("/{cardId}")
    @RolesAllowed("USER")
    public Response getCardDetails(@PathParam("cardId") UUID cardId) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            return Response.ok(billingService.getCardDetails(accountId, cardId)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PATCH
    @Path("/{cardId}/billing")
    @RolesAllowed("USER")
    public Response updateBilling(@PathParam("cardId") UUID cardId, UpdateBillingRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe vencimento ou limite.")).build();
            Card updated = cardService.updateBillingSettings(accountId, cardId, req.dueDay(), req.creditLimit());
            return Response.ok(CardResponseDTO.from(updated)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PATCH
    @Path("/{cardId}/block")
    @RolesAllowed("USER")
    public Response blockCard(@PathParam("cardId") UUID cardId) {
        try {
            return Response.ok(CardResponseDTO.from(cardService.blockCard(cardId, UUID.fromString(jwt.getName())))).build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PATCH
    @Path("/{cardId}/unblock")
    @RolesAllowed("USER")
    public Response unblockCard(@PathParam("cardId") UUID cardId) {
        try {
            return Response.ok(CardResponseDTO.from(cardService.unblockCard(cardId, UUID.fromString(jwt.getName())))).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @DELETE
    @Path("/{cardId}")
    @RolesAllowed("USER")
    public Response deleteCard(@PathParam("cardId") UUID cardId) {
        try {
            cardService.deleteCard(cardId, UUID.fromString(jwt.getName()));
            return Response.noContent().build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/reveal")
    @RolesAllowed("USER")
    public Response revealDetails(@PathParam("cardId") UUID cardId, RevealRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme senha e SToken.")).build();
            return Response.ok(cardService.revealDetails(cardId, accountId, req.password(), req.stoken())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/purchases")
    @RolesAllowed("USER")
    public Response createPurchase(@PathParam("cardId") UUID cardId, CreatePurchaseRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados da compra.")).build();
            var purchase = billingService.createPurchase(
                accountId, cardId, req.merchantName(), req.category(), req.channel(),
                req.totalAmount(), req.installments() == null ? 1 : req.installments(),
                req.password(), req.stoken()
            );
            return Response.status(Response.Status.CREATED).entity(purchase).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/invoices/{referenceMonth}/pay")
    @RolesAllowed("USER")
    public Response payInvoice(
        @PathParam("cardId") UUID cardId,
        @PathParam("referenceMonth") String referenceMonth,
        PayInvoiceRequest req
    ) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme senha e SToken.")).build();
            return Response.ok(billingService.payInvoice(accountId, cardId, referenceMonth, req.amount(), req.password(), req.stoken())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @GET @Path("/lounge-passes") @RolesAllowed("USER")
    public Response listLoungePasses() {
        return Response.ok(cardService.listLoungePasses(UUID.fromString(jwt.getName()))).build();
    }

    @POST @Path("/lounge-passes") @RolesAllowed("USER")
    public Response issueLoungePass(IssueLoungePassRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.cardId() == null) return Response.status(400).entity(Map.of("message", "Selecione um cartão elegível.")).build();
            LoungePass pass = cardService.issueLoungePass(accountId, req.cardId(), req.airportCode(), req.loungeName(), req.guestsCount() == null ? 0 : req.guestsCount());
            return Response.status(Response.Status.CREATED).entity(pass).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @DELETE @Path("/lounge-passes/{passId}") @RolesAllowed("USER")
    public Response cancelLoungePass(@PathParam("passId") UUID passId) {
        try {
            cardService.cancelLoungePass(UUID.fromString(jwt.getName()), passId);
            return Response.noContent().build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @GET
    @Path("/{cardId}/fee-waiver")
    @RolesAllowed("USER")
    public Response getFeeWaiver(@PathParam("cardId") UUID cardId) {
        try {
            return Response.ok(billingService.getFeeWaiverStatus(UUID.fromString(jwt.getName()), cardId)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/sandbox/close-invoice")
    @RolesAllowed("USER")
    public Response sandboxCloseInvoice(@PathParam("cardId") UUID cardId, SandboxCloseInvoiceRequest req) {
        try {
            String month = req != null ? req.referenceMonth() : null;
            boolean pastDue = req != null && Boolean.TRUE.equals(req.simulatePastDue());
            return Response.ok(
                billingService.closeInvoiceForTesting(UUID.fromString(jwt.getName()), cardId, month, pastDue)
            ).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{cardId}/sandbox/bank-reduce-limit")
    @RolesAllowed("USER")
    public Response sandboxBankReduceLimit(@PathParam("cardId") UUID cardId, BankReduceLimitRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe o novo limite.")).build();
            Card updated = cardService.bankReduceLimit(UUID.fromString(jwt.getName()), cardId, req.newLimit(), req.reason());
            return Response.ok(CardResponseDTO.from(updated)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}