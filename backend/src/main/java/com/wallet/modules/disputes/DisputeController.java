package com.wallet.modules.disputes;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.util.Map;
import java.util.UUID;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/disputes")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Disputes", description = "Contestações de Pix (MED) e Compras no Cartão com bloqueio cautelar")
public class DisputeController {

    @Inject JsonWebToken jwt;
    @Inject DisputeService disputeService;

    public record OpenDisputeRequest(UUID referenceId, String reason, String password, String stoken) {}
    public record ResolveRequest(boolean approve) {}

    @GET
    @RolesAllowed("USER")
    public Response list() {
        return Response.ok(disputeService.listByAccount(UUID.fromString(jwt.getName()))).build();
    }

    @POST
    @Path("/card-purchase")
    @RolesAllowed("USER")
    public Response disputePurchase(OpenDisputeRequest req) {
        try {
            if (req == null || req.referenceId() == null) return Response.status(400).entity(Map.of("message", "Informe a compra e o motivo.")).build();
            var d = disputeService.openCardPurchaseDispute(UUID.fromString(jwt.getName()), req.referenceId(), req.reason(), req.password(), req.stoken());
            return Response.status(201).entity(d).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/pix")
    @RolesAllowed("USER")
    public Response disputePix(OpenDisputeRequest req) {
        try {
            if (req == null || req.referenceId() == null) return Response.status(400).entity(Map.of("message", "Informe a transação e o motivo.")).build();
            var d = disputeService.openPixDispute(UUID.fromString(jwt.getName()), req.referenceId(), req.reason(), req.password(), req.stoken());
            return Response.status(201).entity(d).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/{disputeId}/sandbox/resolve")
    @RolesAllowed("USER")
    public Response sandboxResolve(@PathParam("disputeId") UUID disputeId, ResolveRequest req) {
        try {
            return Response.ok(disputeService.sandboxResolve(UUID.fromString(jwt.getName()), disputeId, req != null && req.approve())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
