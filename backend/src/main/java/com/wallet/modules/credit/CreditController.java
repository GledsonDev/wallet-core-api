package com.wallet.modules.credit;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/credit")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Credit & Overdraft", description = "Crédito, Detalhamento de Contratos, Antecipação/Amortização e Cheque Especial")
public class CreditController {

    @Inject JsonWebToken jwt;
    @Inject CreditService creditService;

    public record AuthOnlyRequest(String password, String stoken) {}
    public record OverdraftConfigRequest(Boolean enabled, BigDecimal creditLimit, String password, String stoken) {}
    public record OverdraftRepayRequest(BigDecimal amount, String password, String stoken) {}
    public record SandboxDelinquencyRequest(Integer daysOverdue) {}
    public record SandboxDecideRequest(boolean approve) {}

    @GET
    @RolesAllowed("USER")
    public Response getOverview() {
        return Response.ok(creditService.getOverview(UUID.fromString(jwt.getName()))).build();
    }

    @GET
    @Path("/contracts/{contractId}")
    @RolesAllowed("USER")
    public Response getContractDetails(@PathParam("contractId") UUID contractId) {
        try {
            return Response.ok(creditService.getContractDetails(UUID.fromString(jwt.getName()), contractId)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(404).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/contracts")
    @RolesAllowed("USER")
    public Response contract(CreditService.CreditProposalInput req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados da proposta.")).build();
            var c = creditService.submitProposal(UUID.fromString(jwt.getName()), req);
            return Response.status(201).entity(c).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/contracts/{contractId}/pay")
    @RolesAllowed("USER")
    public Response payInstallment(@PathParam("contractId") UUID contractId, AuthOnlyRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme a operação.")).build();
            return Response.ok(creditService.payInstallment(UUID.fromString(jwt.getName()), contractId, req.password(), req.stoken())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/contracts/{contractId}/prepay/simulate")
    @RolesAllowed("USER")
    public Response simulatePrepayment(@PathParam("contractId") UUID contractId, CreditService.PrepaymentRequest req) {
        try {
            return Response.ok(creditService.simulatePrepayment(UUID.fromString(jwt.getName()), contractId, req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/contracts/{contractId}/prepay")
    @RolesAllowed("USER")
    public Response executePrepayment(@PathParam("contractId") UUID contractId, CreditService.PrepaymentRequest req) {
        try {
            return Response.ok(creditService.executePrepayment(UUID.fromString(jwt.getName()), contractId, req)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/sandbox/contracts/{contractId}/decide")
    @RolesAllowed("USER")
    public Response sandboxDecide(@PathParam("contractId") UUID contractId, SandboxDecideRequest req) {
        try {
            return Response.ok(creditService.sandboxDecideProposal(UUID.fromString(jwt.getName()), contractId, req != null && req.approve())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @PUT
    @Path("/overdraft/config")
    @RolesAllowed("USER")
    public Response configureOverdraft(OverdraftConfigRequest req) {
        try {
            if (req == null || req.enabled() == null) {
                return Response.status(400).entity(Map.of("message", "Informe a configuração do Cheque Especial.")).build();
            }
            return Response.ok(creditService.configureOverdraft(
                UUID.fromString(jwt.getName()), req.enabled(), req.creditLimit(), req.password(), req.stoken()
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/overdraft/repay")
    @RolesAllowed("USER")
    public Response repayOverdraft(OverdraftRepayRequest req) {
        try {
            if (req == null) return Response.status(400).entity(Map.of("message", "Confirme a operação.")).build();
            return Response.ok(creditService.repayOverdraft(UUID.fromString(jwt.getName()), req.amount(), req.password(), req.stoken())).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/sandbox/delinquency")
    @RolesAllowed("USER")
    public Response sandboxDelinquency(SandboxDelinquencyRequest req) {
        try {
            int days = req != null && req.daysOverdue() != null ? req.daysOverdue() : 0;
            return Response.ok(creditService.sandboxSetOverdueDays(UUID.fromString(jwt.getName()), days)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
