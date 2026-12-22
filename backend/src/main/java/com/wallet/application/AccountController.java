package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.UUID;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

@SecurityScheme(
    securitySchemeName = "jwt",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
@Path("/api/v1/accounts")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Accounts", description = "Gestão de Contas e Perfil")
public class AccountController {

    @Inject
    AccountService accountService;

    @Inject
    JsonWebToken jwt;

    @POST
    @Path("/register")
    @Operation(summary = "Criar nova conta", description = "Regista um novo utilizador no banco (endpoint público).")
    public Response register(RegisterAccountDTO dto) {
        try {
            Account account = accountService.registerAccount(dto.ownerName, dto.documentCpf, dto.rawPassword);
            return Response.status(Response.Status.CREATED)
                .entity(AccountMeResponse.from(account))
                .build();
        } catch (IllegalArgumentException e) {
            return Response.status(Response.Status.BAD_REQUEST).entity(e.getMessage()).build();
        }
    }

    @GET
    @Path("/me")
    @SecurityRequirement(name = "jwt")
    @RolesAllowed("USER")
    @Operation(summary = "Dados do perfil", description = "Retorna os dados da conta autenticada, incluindo saldo.")
    public Response getMyProfile() {
        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        Account account = accountService.findById(authenticatedAccountId);
        if (account == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(AccountMeResponse.from(account)).build();
    }

    @GET
    @Path("/statement")
    @SecurityRequirement(name = "jwt")
    @RolesAllowed("USER")
    @Operation(summary = "Extrato", description = "Retorna o histórico de transações da conta.")
    public Response getStatement() {
        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        return Response.ok(accountService.getStatement(authenticatedAccountId)).build();
    }

    @PATCH
    @Path("/{id}/suspend")
    @RolesAllowed("USER") // Temporariamente USER
    @Transactional
    public Response suspendAccount(@PathParam("id") UUID accountId) {
        Account account = Account.findById(accountId);
        if (account == null) return Response.status(Response.Status.NOT_FOUND).build();

        account.status = Account.AccountStatus.BLOCKED_SUSPICIOUS;
        account.persist();
        new AuditLog(accountId, "ACCOUNT_SUSPENDED", "Conta bloqueada por atividade suspeita").persist();

        return Response.ok(AccountMeResponse.from(account)).build();
    }

    @PATCH
    @Path("/{id}/close")
    @RolesAllowed("USER")
    @Transactional
    public Response closeAccount(@PathParam("id") UUID accountId) {
        Account account = Account.findById(accountId);
        if (account == null) return Response.status(Response.Status.NOT_FOUND).build();

        account.status = Account.AccountStatus.CLOSED;
        account.persist();
        new AuditLog(accountId, "ACCOUNT_CLOSED", "Encerramento de conta solicitado").persist();

        return Response.ok(AccountMeResponse.from(account)).build();
    }
}