package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;

import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.Map;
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

    @Inject
    InstitutionConfig config;

    @Inject
    PixProtocolUtils pixUtils;

    @Inject
    CryptoUtils cryptoUtils;

    public record UpdateProfileRequest(
        String ownerName,
        String email,
        String phone,
        String currentPassword,
        String newPassword
    ) {}

    public record CloseAccountRequest(
        String password,
        String reason
    ) {}

    @POST
    @Path("/register")
    @Operation(summary = "Criar nova conta", description = "Regista um novo utilizador no banco (endpoint público).")
    public Response register(RegisterAccountDTO dto) {
        try {
            Account account = accountService.registerAccount(dto.ownerName, dto.documentCpf, dto.rawPassword);
            return Response.status(Response.Status.CREATED)
                .entity(toMeResponse(account))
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
    public Response getMe() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account account = accountService.findById(accountId);
        if (account == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        return Response.ok(toMeResponse(account)).build();
    }

    @PUT
    @Path("/me")
    @SecurityRequirement(name = "jwt")
    @RolesAllowed("USER")
    @Operation(summary = "Atualizar perfil", description = "Atualiza nome, e-mail, telefone e/ou senha da conta autenticada.")
    public Response updateMe(UpdateProfileRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            Account updated = accountService.updateProfile(
                accountId,
                req != null ? req.ownerName() : null,
                req != null ? req.email() : null,
                req != null ? req.phone() : null,
                req != null ? req.currentPassword() : null,
                req != null ? req.newPassword() : null
            );
            return Response.ok(toMeResponse(updated)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(Response.Status.BAD_REQUEST)
                .entity(Map.of("message", e.getMessage()))
                .build();
        }
    }

    @POST
    @Path("/me/close")
    @SecurityRequirement(name = "jwt")
    @RolesAllowed("USER")
    @Operation(summary = "Encerrar conta", description = "Encerra a conta autenticada mediante confirmação de senha e saldo zerado.")
    public Response closeMyAccount(CloseAccountRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            accountService.closeAccount(
                accountId,
                req != null ? req.password() : null,
                req != null ? req.reason() : null
            );
            return Response.ok(Map.of(
                "status", "CLOSED",
                "message", "Conta encerrada e cartões vinculados cancelados com sucesso."
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(Response.Status.BAD_REQUEST)
                .entity(Map.of("message", e.getMessage()))
                .build();
        }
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

        return Response.ok(toMeResponse(account)).build();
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

        return Response.ok(toMeResponse(account)).build();
    }

    private AccountMeResponse toMeResponse(Account account) {
        String maskedCpf = pixUtils.maskCpf(cryptoUtils.decrypt(account.documentCpf));
        return new AccountMeResponse(
            account.id,
            account.ownerName,
            account.balance,
            account.status != null ? account.status.name() : "ACTIVE",
            account.email,
            account.phone,
            maskedCpf,
            pixUtils.formatAccountNumber(account.id),
            config.defaultBranch,
            config.compeCode + " - " + config.legalName,
            account.rewardsPoints == null ? 0 : account.rewardsPoints
        );
    }
}
