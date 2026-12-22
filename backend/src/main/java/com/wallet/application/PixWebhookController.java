package com.wallet.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wallet.application.PixBacenDTOs.*;
import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.domain.PixCharge;
import com.wallet.domain.PixKey;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.IdempotencyService;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import jakarta.annotation.security.PermitAll;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Path("/api/v1/pix/webhook")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Pix Webhook (BACEN)", description = "Recepção HMAC-SHA256 e simulação de webhook Pix")
public class PixWebhookController {

    @Inject
    JsonWebToken jwt;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    AccountService accountService;

    @Inject
    IdempotencyService idempotencyService;

    @Inject
    PixProtocolUtils pixUtils;

    @Inject
    InstitutionConfig config;

    @ConfigProperty(name = "wallet.pix.webhook-secret")
    String webhookSecret;

    @POST
    @PermitAll
    @Transactional
    @Operation(summary = "Receptor de Webhook Pix (HMAC-SHA256)", description = "Valida X-Pix-Signature com comparação em tempo constante e aplica idempotência por endToEndId.")
    public Response receiveWebhook(
        @HeaderParam("X-Pix-Signature") String signature,
        String rawBody
    ) {
        if (!pixUtils.verifyHmacSha256(rawBody, signature, webhookSecret)) {
            return Response.status(Response.Status.UNAUTHORIZED)
                .entity(Map.of("message", "Assinatura HMAC-SHA256 inválida ou ausente."))
                .build();
        }

        PixWebhookPayload payload;
        try {
            payload = objectMapper.readValue(rawBody, PixWebhookPayload.class);
        } catch (Exception e) {
            return Response.status(400)
                .entity(Map.of("message", "Payload JSON de webhook inválido."))
                .build();
        }

        List<PixWebhookProcessResult> results = processPayload(payload);
        return Response.ok(Map.of("results", results)).build();
    }

    @POST
    @Path("/simulate")
    @RolesAllowed("USER")
    @Transactional
    @Operation(summary = "Simular recebimento de Webhook Pix (Sandbox autenticado)")
    public Response simulateWebhook(PixWebhookSimulateRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        if (req == null || req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            return Response.status(400).entity(Map.of("message", "Informe um valor maior que zero.")).build();
        }

        String targetKey = req.key();
        if (targetKey == null || targetKey.isBlank()) {
            List<PixKeyResponseDTO> keys = accountService.listPixKeys(accountId);
            if (keys.isEmpty()) {
                return Response.status(400).entity(Map.of("message", "Cadastre ao menos uma chave Pix antes de simular o webhook.")).build();
            }
            targetKey = keys.get(0).keyValue();
        } else {
            PixKey ownedKey = accountService.findPixKeyByRawValue(targetKey);
            if (ownedKey == null || !ownedKey.accountId.equals(accountId)) {
                return Response.status(Response.Status.FORBIDDEN)
                    .entity(Map.of("message", "A simulação só pode creditar uma chave Pix da sua própria conta."))
                    .build();
            }
        }

        String e2e = pixUtils.generateEndToEndId();
        String txid = (req.txid() != null && !req.txid().isBlank()) ? req.txid().trim() : pixUtils.generateTxid();
        String valorStr = req.amount().setScale(2, java.math.RoundingMode.HALF_UP).toPlainString();
        String payerName = (req.payerName() != null && !req.payerName().isBlank()) ? req.payerName().trim() : "Joao Silva Santos";
        String payerCpf = (req.payerCpf() != null && !req.payerCpf().isBlank()) ? req.payerCpf().replaceAll("\\D", "") : "12345678909";
        String info = (req.infoPagador() != null && !req.infoPagador().isBlank()) ? req.infoPagador().trim() : "Pagamento Galaxy Store (Sandbox)";

        PixWebhookPayload payload = new PixWebhookPayload(List.of(
            new PixWebhookItem(
                e2e,
                txid,
                targetKey,
                valorStr,
                Instant.now().toString(),
                info,
                new PixWebhookPayer(
                    payerCpf,
                    null,
                    payerName,
                    config.ispb,
                    config.defaultBranch,
                    "000123456",
                    "CACC"
                ),
                new PixWebhookComponentesValor(new PixWebhookValorOriginal(valorStr))
            )
        ));

        String json;
        try {
            json = objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            return Response.serverError().entity(Map.of("message", "Erro ao serializar webhook simulado.")).build();
        }
        String signature = "sha256=" + pixUtils.computeHmacSha256(json, webhookSecret);
        List<PixWebhookProcessResult> results = processPayload(payload);

        return Response.ok(new PixWebhookSimulateResponse(signature, payload, results)).build();
    }

    private List<PixWebhookProcessResult> processPayload(PixWebhookPayload payload) {
        List<PixWebhookProcessResult> results = new ArrayList<>();
        if (payload == null || payload.pix() == null) {
            return results;
        }

        for (PixWebhookItem item : payload.pix()) {
            String e2e = item.endToEndId();
            if (e2e == null || e2e.length() != 32) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "IGNORED", "EndToEndId inválido (esperado 32 chars).", null));
                continue;
            }

            // Idempotência dupla: Redis + banco por endToEndId
            if (idempotencyService.isDuplicate("pix:webhook:" + e2e)
                || Transaction.find("endToEndId = ?1 and type = 'CREDIT'", e2e).firstResult() != null) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "DUPLICATE", "Evento já liquidado anteriormente.", null));
                continue;
            }

            PixKey pixKey = accountService.findPixKeyByRawValue(item.chave());
            if (pixKey == null) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "REJECTED", "Chave Pix de destino não encontrada.", null));
                continue;
            }

            Account account = Account.findById(pixKey.accountId);
            if (account == null || account.status != Account.AccountStatus.ACTIVE) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "REJECTED", "Conta de destino inativa.", null));
                continue;
            }

            String rawValor = item.valor();
            if ((rawValor == null || rawValor.isBlank()) && item.componentesValor() != null && item.componentesValor().original() != null) {
                rawValor = item.componentesValor().original().valor();
            }

            BigDecimal amount;
            try {
                amount = new BigDecimal(rawValor.trim());
            } catch (Exception e) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "REJECTED", "Valor monetário inválido.", null));
                continue;
            }

            if (amount.compareTo(BigDecimal.ZERO) <= 0) {
                results.add(new PixWebhookProcessResult(e2e, item.txid(), "REJECTED", "Valor deve ser maior que zero.", null));
                continue;
            }

            account.balance = account.balance.add(amount);
            account.persist();

            Transaction credit = new Transaction(account.id, amount, "CREDIT", "WH-" + e2e);
            credit.status = "COMPLETED";
            credit.endToEndId = e2e;
            credit.txid = item.txid();
            credit.infoPagador = item.infoPagador();
            credit.pixKeyType = pixUtils.toDictKeyType(pixKey.keyType);

            if (item.pagador() != null) {
                credit.counterpartyName = item.pagador().nome();
                String doc = (item.pagador().cnpj() != null && !item.pagador().cnpj().isBlank())
                    ? item.pagador().cnpj()
                    : item.pagador().cpf();
                credit.counterpartyDocumentMasked = pixUtils.maskDocument(doc);
                credit.counterpartyIspb = item.pagador().ispb();
                credit.counterpartyBranch = item.pagador().agencia();
                credit.counterpartyAccount = item.pagador().conta();
            }
            credit.persist();

            if (item.txid() != null && !item.txid().isBlank()) {
                PixCharge charge = PixCharge.find("txid = ?1 and accountId = ?2", item.txid(), account.id).firstResult();
                if (charge != null && charge.status == PixCharge.ChargeStatus.ATIVA) {
                    charge.status = PixCharge.ChargeStatus.CONCLUIDA;
                    charge.endToEndId = e2e;
                    charge.persist();
                }
            }

            new AuditLog(
                account.id,
                "PIX_WEBHOOK_RECEIVED",
                "E2E: " + e2e + " | Valor: R$ " + amount
            ).persist();

            results.add(new PixWebhookProcessResult(e2e, item.txid(), "LIQUIDADO", "Crédito liquidado via Webhook Pix.", amount));
        }
        return results;
    }
}