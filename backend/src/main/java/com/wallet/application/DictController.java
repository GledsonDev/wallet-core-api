package com.wallet.application;

import com.wallet.application.PixBacenDTOs.DictAccount;
import com.wallet.application.PixBacenDTOs.DictEntryResponse;
import com.wallet.application.PixBacenDTOs.DictOwner;
import com.wallet.domain.Account;
import com.wallet.domain.PixKey;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.time.Instant;
import java.util.Map;

@SecurityScheme(securitySchemeName = "jwt", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
@SecurityRequirement(name = "jwt")
@Path("/api/v1/dict")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "DICT (BACEN)", description = "Consulta de chaves no diretório simulado no padrão DICT")
public class DictController {

    @Inject
    AccountService accountService;

    @Inject
    CryptoUtils cryptoUtils;

    @Inject
    InstitutionConfig config;

    @Inject
    PixProtocolUtils pixUtils;

    @GET
    @Path("/entries/{key}")
    @RolesAllowed("USER")
    @Operation(summary = "Consultar vínculo de chave Pix", description = "Retorna payload compatível com GetEntryResponse do DICT com mascaramento LGPD.")
    public Response getEntry(
        @PathParam("key") String key,
        @HeaderParam("PI-EndToEndId") String headerE2e,
        @QueryParam("endToEndId") String queryE2e
    ) {
        PixKey pixKey = accountService.findPixKeyByRawValue(key);
        if (pixKey == null) {
            return Response.status(Response.Status.NOT_FOUND)
                .entity(Map.of("title", "Chave Pix não encontrada no DICT.", "status", 404))
                .build();
        }

        Account account = Account.findById(pixKey.accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            return Response.status(Response.Status.NOT_FOUND)
                .entity(Map.of("title", "Conta vinculada inativa ou não encontrada.", "status", 404))
                .build();
        }

        String rawKey = cryptoUtils.decrypt(pixKey.keyValue);
        String maskedOwnerDoc = pixUtils.maskCpf(cryptoUtils.decrypt(account.documentCpf));
        Instant created = pixKey.createdAt != null ? pixKey.createdAt : Instant.now();
        String e2e = (headerE2e != null && !headerE2e.isBlank())
            ? headerE2e.trim()
            : ((queryE2e != null && !queryE2e.isBlank()) ? queryE2e.trim() : pixUtils.generateEndToEndId());

        DictEntryResponse response = new DictEntryResponse(
            rawKey,
            pixUtils.toDictKeyType(pixKey.keyType),
            new DictAccount(
                config.ispb,
                config.defaultBranch,
                pixUtils.formatAccountNumber(account.id),
                "CACC",
                created.toString()
            ),
            new DictOwner(
                "NATURAL_PERSON",
                maskedOwnerDoc,
                account.ownerName
            ),
            created.toString(),
            created.toString(),
            e2e
        );

        return Response.ok(response).build();
    }
}