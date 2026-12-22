package com.wallet.application;

import com.wallet.domain.AuditLog;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.util.List;
import java.util.UUID;

@SecurityScheme(
    securitySchemeName = "jwt",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
@SecurityRequirement(name = "jwt")
@Path("/api/v1/security")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Security", description = "Auditoria e Controles de Segurança")
public class SecurityController {

    @Inject
    JsonWebToken jwt;

    @Inject
    SecurityTokenService stokenService;

    @GET
    @Path("/audit-logs")
    @RolesAllowed("USER")
    @Operation(summary = "Listar logs de auditoria", description = "Retorna a trilha de auditoria da conta autenticada.")
    public Response listAuditLogs(@QueryParam("limit") @DefaultValue("50") int limit) {
        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        int safeLimit = Math.min(Math.max(limit, 1), 200);

        List<AuditLog> logs = AuditLog.find(
            "accountId = ?1 order by timestamp desc",
            authenticatedAccountId
        ).page(0, safeLimit).list();

        return Response.ok(logs).build();
    }

    @GET
    @Path("/stoken")
    @RolesAllowed("USER")
    @Operation(summary = "Gerar SToken", description = "Retorna o token de segurança atual (SToken) da conta autenticada.")
    public Response getSToken() {
        UUID accountId = UUID.fromString(jwt.getName());
        return Response.ok(stokenService.generateCurrentToken(accountId)).build();
    }
}
