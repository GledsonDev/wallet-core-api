package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;
import jakarta.annotation.security.PermitAll;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@SecurityScheme(
    securitySchemeName = "jwt",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
@Path("/api/v1/receipts")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Receipts", description = "Comprovantes detalhados e validação de autenticidade")
public class ReceiptController {

    @Inject
    JsonWebToken jwt;

    @Inject
    InstitutionConfig config;

    @Inject
    PixProtocolUtils pixUtils;

    @Inject
    CryptoUtils cryptoUtils;

    @ConfigProperty(name = "wallet.pix.webhook-secret")
    String webhookSecret;

    public record PartyInfo(
        String name,
        String documentMasked,
        String institutionName,
        String ispb,
        String branch,
        String accountNumber,
        String accountType
    ) {}

    public record IssuerInfo(
        String appName,
        String legalName,
        String compeCode,
        String ispb,
        String cnpj,
        boolean sandbox,
        String disclaimer
    ) {}

    public record ReceiptResponse(
        String transactionId,
        String direction,
        String operationLabel,
        String status,
        BigDecimal amount,
        String createdAt,
        String endToEndId,
        String txid,
        String infoPagador,
        String pixKeyType,
        String idempotencyKey,
        String authenticationCode,
        PartyInfo payer,
        PartyInfo receiver,
        IssuerInfo issuer
    ) {}

    public record VerificationResponse(
        boolean valid,
        String transactionId,
        String endToEndId,
        String status,
        String issuedAt,
        String issuerLegalName,
        String issuerCompeCode,
        String issuerIspb,
        String issuerCnpj,
        String message
    ) {}

    @GET
    @Path("/{transactionId}")
    @RolesAllowed("USER")
    @SecurityRequirement(name = "jwt")
    @Operation(
        summary = "Emitir comprovante detalhado",
        description = "Retorna dados completos de quem pagou e quem recebeu com mascaramento LGPD e código de autenticação HMAC-SHA256."
    )
    public Response getReceipt(@PathParam("transactionId") String transactionIdRaw) {
        UUID txId;
        try {
            txId = UUID.fromString(transactionIdRaw);
        } catch (IllegalArgumentException e) {
            return Response.status(Response.Status.BAD_REQUEST)
                .entity(Map.of("message", "ID de transação inválido."))
                .build();
        }

        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        Transaction tx = Transaction.findById(txId);
        if (tx == null || !authenticatedAccountId.equals(tx.accountId)) {
            return Response.status(Response.Status.NOT_FOUND)
                .entity(Map.of("message", "Comprovante não encontrado para esta conta."))
                .build();
        }

        Account account = Account.findById(authenticatedAccountId);
        if (account == null) {
            return Response.status(Response.Status.NOT_FOUND)
                .entity(Map.of("message", "Conta titular não encontrada."))
                .build();
        }

        String rawType = tx.type != null ? tx.type.trim().toUpperCase(Locale.ROOT) : "";
        boolean isCredit = "CREDIT".equals(rawType) || "DEPOSIT".equals(rawType);
        boolean hasCounterparty = tx.counterpartyName != null && !tx.counterpartyName.isBlank();

        String ownerCpfMasked = pixUtils.maskCpf(cryptoUtils.decrypt(account.documentCpf));
        PartyInfo ownerParty = new PartyInfo(
            account.ownerName,
            ownerCpfMasked,
            config.legalName,
            config.ispb,
            config.defaultBranch,
            pixUtils.formatAccountNumber(account.id),
            "CACC"
        );

        PartyInfo payer;
        PartyInfo receiver;
        String operationLabel;

        if (hasCounterparty) {
            String cpIspb = (tx.counterpartyIspb != null && !tx.counterpartyIspb.isBlank())
                ? tx.counterpartyIspb
                : config.ispb;
            String cpInstitution = config.ispb.equals(cpIspb)
                ? config.legalName
                : "Participante Pix (ISPB " + cpIspb + ")";

            PartyInfo counterparty = new PartyInfo(
                tx.counterpartyName,
                tx.counterpartyDocumentMasked != null ? tx.counterpartyDocumentMasked : "***.***.***-**",
                cpInstitution,
                cpIspb,
                tx.counterpartyBranch != null ? tx.counterpartyBranch : "0001",
                tx.counterpartyAccount != null ? tx.counterpartyAccount : "—",
                "CACC"
            );

            if (isCredit) {
                payer = counterparty;
                receiver = ownerParty;
                operationLabel = "Pix Recebido";
            } else {
                payer = ownerParty;
                receiver = counterparty;
                operationLabel = "Pix Enviado";
            }
        } else if (isCredit) {
            payer = new PartyInfo(
                "Crédito Assíncrono (Sandbox)",
                config.cnpj,
                config.legalName,
                config.ispb,
                config.defaultBranch,
                "LIQ-AMQP",
                "INTERNA"
            );
            receiver = ownerParty;
            operationLabel = "Depósito em Conta";
        } else {
            payer = ownerParty;
            receiver = new PartyInfo(
                "Liquidação Interna (Sandbox)",
                config.cnpj,
                config.legalName,
                config.ispb,
                config.defaultBranch,
                "LIQ-INT",
                "INTERNA"
            );
            operationLabel = "Débito em Conta";
        }

        String authCode = generateAuthenticationCode(tx);
        IssuerInfo issuer = new IssuerInfo(
            config.appName,
            config.legalName,
            config.compeCode,
            config.ispb,
            config.cnpj,
            config.sandbox,
            config.disclaimer
        );

        ReceiptResponse response = new ReceiptResponse(
            tx.id.toString(),
            isCredit ? "IN" : "OUT",
            operationLabel,
            tx.status,
            tx.amount != null ? tx.amount.abs().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO,
            tx.createdAt != null ? tx.createdAt.toString() : null,
            tx.endToEndId,
            tx.txid,
            tx.infoPagador,
            tx.pixKeyType,
            tx.idempotencyKey,
            authCode,
            payer,
            receiver,
            issuer
        );

        return Response.ok(response).build();
    }

    @GET
    @Path("/verify/{transactionId}")
    @PermitAll
    @Operation(
        summary = "Verificar autenticidade do comprovante",
        description = "Valida o código HMAC-SHA256 sem expor dados pessoais (LGPD)."
    )
    public Response verifyReceipt(
        @PathParam("transactionId") String transactionIdRaw,
        @QueryParam("code") String code
    ) {
        if (code == null || code.isBlank()) {
            return Response.ok(new VerificationResponse(
                false, transactionIdRaw, null, null, null,
                config.legalName, config.compeCode, config.ispb, config.cnpj,
                "Informe o código de autenticação."
            )).build();
        }

        UUID txId;
        try {
            txId = UUID.fromString(transactionIdRaw);
        } catch (IllegalArgumentException e) {
            return Response.ok(new VerificationResponse(
                false, transactionIdRaw, null, null, null,
                config.legalName, config.compeCode, config.ispb, config.cnpj,
                "ID de transação inválido."
            )).build();
        }

        Transaction tx = Transaction.findById(txId);
        if (tx == null) {
            return Response.ok(new VerificationResponse(
                false, transactionIdRaw, null, null, null,
                config.legalName, config.compeCode, config.ispb, config.cnpj,
                "Registro não localizado."
            )).build();
        }

        String expected = generateAuthenticationCode(tx);
        String provided = code.trim().toUpperCase(Locale.ROOT);
        boolean valid = MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8),
            provided.getBytes(StandardCharsets.UTF_8)
        );

        if (!valid) {
            return Response.ok(new VerificationResponse(
                false, tx.id.toString(), null, null, null,
                config.legalName, config.compeCode, config.ispb, config.cnpj,
                "Código de autenticação inválido ou adulterado."
            )).build();
        }

        return Response.ok(new VerificationResponse(
            true,
            tx.id.toString(),
            tx.endToEndId,
            tx.status,
            tx.createdAt != null ? tx.createdAt.toString() : null,
            config.legalName,
            config.compeCode,
            config.ispb,
            config.cnpj,
            "Comprovante autêntico registrado no livro-razão."
        )).build();
    }

    private String generateAuthenticationCode(Transaction tx) {
        String amountStr = tx.amount != null
            ? tx.amount.abs().setScale(2, RoundingMode.HALF_UP).toPlainString()
            : "0.00";
        String canonical = String.join("|",
            tx.id.toString(),
            tx.accountId != null ? tx.accountId.toString() : "",
            tx.type != null ? tx.type : "",
            amountStr,
            tx.endToEndId != null ? tx.endToEndId : "",
            tx.createdAt != null ? tx.createdAt.toString() : "",
            config.ispb
        );
        String hex = pixUtils.computeHmacSha256(canonical, webhookSecret)
            .substring(0, 16)
            .toUpperCase(Locale.ROOT);
        return "SW-" + hex.substring(0, 4) + "-" + hex.substring(4, 8)
            + "-" + hex.substring(8, 12) + "-" + hex.substring(12, 16);
    }
}