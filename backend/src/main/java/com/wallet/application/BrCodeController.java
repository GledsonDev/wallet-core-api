package com.wallet.application;

import com.wallet.application.PixBacenDTOs.BrCodeParseRequest;
import com.wallet.application.PixBacenDTOs.BrCodeResponse;
import com.wallet.application.PixBacenDTOs.DynamicBrCodeRequest;
import com.wallet.application.PixBacenDTOs.StaticBrCodeRequest;
import com.wallet.domain.PixCharge;
import com.wallet.infrastructure.pix.BrCodeService;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SecurityScheme(securitySchemeName = "jwt", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
@SecurityRequirement(name = "jwt")
@Path("/api/v1/pix/brcode")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Pix BR Code", description = "Geração e validação de QR Codes EMV/BR Code com CRC16-CCITT")
public class BrCodeController {

    @Inject
    JsonWebToken jwt;

    @Inject
    BrCodeService brCodeService;

    @Inject
    PixProtocolUtils pixUtils;

    @Inject
    AccountService accountService;

    @Inject
    CryptoUtils cryptoUtils;

    @POST
    @Path("/static")
    @RolesAllowed("USER")
    @Operation(summary = "Gerar BR Code Estático")
    public Response generateStatic(StaticBrCodeRequest req) {
        try {
            if (req == null || req.key() == null || req.key().isBlank()) {
                return Response.status(400).entity(Map.of("message", "Informe a chave Pix.")).build();
            }
            var generated = brCodeService.generateStatic(
                req.key(),
                req.amount(),
                req.description(),
                req.txid()
            );
            return Response.ok(new BrCodeResponse(
                "STATIC",
                generated.sanitizedTxid(),
                null,
                generated.payload(),
                generated.crc16(),
                "ATIVA",
                null,
                req.amount()
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    @POST
    @Path("/dynamic")
    @Transactional
    @RolesAllowed("USER")
    @Operation(summary = "Gerar Cobrança Dinâmica (BR Code 010212)")
    public Response generateDynamic(DynamicBrCodeRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        String txid = pixUtils.generateTxid();
        int ttl = (req != null && req.expirationSeconds() != null && req.expirationSeconds() > 0)
            ? Math.min(req.expirationSeconds(), 86400)
            : 3600;
        Instant expiresAt = Instant.now().plusSeconds(ttl);

        var generated = brCodeService.generateDynamic(txid, req != null ? req.amount() : null);

        PixCharge charge = new PixCharge();
        charge.txid = txid;
        charge.accountId = accountId;
        charge.amount = req != null ? req.amount() : null;
        charge.infoPagador = req != null ? req.infoPagador() : null;
        charge.location = generated.location();
        charge.brCode = generated.payload();
        charge.status = PixCharge.ChargeStatus.ATIVA;
        charge.expiresAt = expiresAt;
        charge.persist();

        return Response.status(201).entity(new BrCodeResponse(
            "DYNAMIC",
            txid,
            generated.location(),
            generated.payload(),
            generated.crc16(),
            charge.status.name(),
            expiresAt,
            charge.amount
        )).build();
    }

    @POST
    @Path("/parse")
    @RolesAllowed("USER")
    @Operation(summary = "Validar e decodificar BR Code EMV")
    public Response parse(BrCodeParseRequest req) {
        return Response.ok(brCodeService.parseAndValidate(req != null ? req.brCode() : null)).build();
    }

    @GET
    @Path("/charges")
    @RolesAllowed("USER")
    @Operation(summary = "Listar cobranças dinâmicas da conta autenticada")
    public Response listCharges() {
        UUID accountId = UUID.fromString(jwt.getName());
        List<PixCharge> charges = PixCharge.find(
            "accountId = ?1 order by createdAt desc",
            accountId
        ).page(0, 30).list();
        return Response.ok(charges).build();
    }
}