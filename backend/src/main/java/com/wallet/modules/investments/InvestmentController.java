package com.wallet.modules.investments;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/investments")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Investments", description = "Carteira de Investimentos, Perfil do Investidor, Tributação IR/IOF e Resgates Parciais")
public class InvestmentController {

    @Inject JsonWebToken jwt;
    @Inject InvestmentService investmentService;

    public record ApplyRequest(String productCode, BigDecimal amount, UUID linkedCardId, String password, String stoken) {}
    public record RedeemRequest(BigDecimal amount, String password, String stoken) {}
    public record SuitabilityRequest(List<Integer> answers) {}

    @GET
    @RolesAllowed("USER")
    public Response getPortfolio() {
        return Response.ok(investmentService.getPortfolio(UUID.fromString(jwt.getName()))).build();
    }

    @POST
    @Path("/profile")
    @RolesAllowed("USER")
    public Response saveProfile(SuitabilityRequest req) {
        try {
            return Response.ok(investmentService.saveInvestorProfile(UUID.fromString(jwt.getName()), req != null ? req.answers() : null)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @GET
    @Path("/cdb-preview")
    @RolesAllowed("USER")
    public Response previewCdbLimit(@QueryParam("amount") BigDecimal amount) {
        UUID accountId = UUID.fromString(jwt.getName());
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            return Response.ok(Map.of("grantedLimit", BigDecimal.ZERO)).build();
        }
        BigDecimal bonus = investmentService.resolveCdbBonusRate(accountId, amount);
        BigDecimal granted = amount.multiply(BigDecimal.ONE.add(bonus)).setScale(2, RoundingMode.HALF_UP);
        return Response.ok(Map.of("grantedLimit", granted)).build();
    }

    @POST
    @Path("/apply")
    @RolesAllowed("USER")
    public Response apply(ApplyRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe produto e valor.")).build();
            var pos = investmentService.apply(
                UUID.fromString(jwt.getName()), req.productCode(), req.amount(), req.linkedCardId(), req.password(), req.stoken()
            );
            return Response.status(201).entity(pos).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{positionId}/redeem")
    @RolesAllowed("USER")
    public Response redeem(@PathParam("positionId") UUID positionId, RedeemRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme senha e SToken.")).build();
            return Response.ok(investmentService.redeem(
                UUID.fromString(jwt.getName()), positionId, req.amount(), req.password(), req.stoken()
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/sandbox/redemptions/{redemptionId}/settle")
    @RolesAllowed("USER")
    public Response settleRedemption(@PathParam("redemptionId") UUID redemptionId) {
        try {
            return Response.ok(investmentService.sandboxSettleRedemption(UUID.fromString(jwt.getName()), redemptionId)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
