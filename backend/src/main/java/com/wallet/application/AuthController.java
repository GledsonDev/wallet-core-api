package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.infrastructure.security.TokenService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.Map;
import java.util.UUID;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

@Path("/api/v1/auth")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Auth", description = "Autenticação e Geração de Tokens")
public class AuthController {

    @Inject
    AccountService accountService;

    @Inject
    TokenService tokenService;

    @Inject
    JsonWebToken jwt;

    @POST
    @Path("/login")
    @Transactional
    public Response login(LoginRequestDTO dto) {
        Account account = accountService.authenticate(dto.documentCpf, dto.rawPassword);
        if (account == null) {
            return Response.status(Response.Status.UNAUTHORIZED).entity("Credenciais inválidas.").build();
        }

        String accessToken = tokenService.generateAccessToken(account.id);
        String refreshToken = tokenService.generateRefreshToken(account.id);

        new AuditLog(account.id, "LOGIN", "Login realizado com sucesso").persist();

        return Response.ok(String.format("{\"accessToken\": \"%s\", \"refreshToken\": \"%s\"}", accessToken, refreshToken)).build();
    }

    @POST
    @Path("/refresh")
    @RolesAllowed("USER")
    public Response refreshToken() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            return Response.status(Response.Status.UNAUTHORIZED).build();
        }
        String freshToken = tokenService.generateAccessToken(account.id);
        return Response.ok(Map.of("token", freshToken, "expiresInSeconds", 900)).build();
    }
}
