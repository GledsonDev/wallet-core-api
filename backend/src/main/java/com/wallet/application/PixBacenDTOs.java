package com.wallet.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class PixBacenDTOs {
    private PixBacenDTOs() {}

    // ---- DICT ----
    public record DictAccount(
        String participant,
        String branch,
        String accountNumber,
        String accountType,
        String openingDate
    ) {}

    public record DictOwner(
        String type,
        String taxIdNumber,
        String name
    ) {}

    public record DictEntryResponse(
        String key,
        String keyType,
        DictAccount account,
        DictOwner owner,
        String creationDate,
        String keyOwnershipDate,
        String endToEndId
    ) {}

    // ---- BR Code ----
    public record StaticBrCodeRequest(
        String key,
        BigDecimal amount,
        String description,
        String txid
    ) {}

    public record DynamicBrCodeRequest(
        BigDecimal amount,
        String infoPagador,
        Integer expirationSeconds
    ) {}

    public record BrCodeResponse(
        String type,
        String txid,
        String location,
        String brCode,
        String crc16,
        String status,
        Instant expiresAt,
        BigDecimal amount
    ) {}

    public record BrCodeParseRequest(String brCode) {}

    public record TlvField(
        String tag,
        int length,
        String value,
        String label
    ) {}

    public record BrCodeParseResponse(
        boolean valid,
        boolean crcValid,
        String expectedCrc,
        String receivedCrc,
        String type,
        String gui,
        String pixKey,
        String dynamicUrl,
        String description,
        String amount,
        String merchantName,
        String merchantCity,
        String txid,
        List<String> errors,
        List<TlvField> fields
    ) {}

    // ---- Webhook Pix (BACEN) ----
    public record PixWebhookValorOriginal(String valor) {}

    public record PixWebhookComponentesValor(PixWebhookValorOriginal original) {}

    public record PixWebhookPayer(
        String cpf,
        String cnpj,
        String nome,
        String ispb,
        String agencia,
        String conta,
        String tipoConta
    ) {}

    public record PixWebhookItem(
        String endToEndId,
        String txid,
        String chave,
        String valor,
        String horario,
        String infoPagador,
        PixWebhookPayer pagador,
        PixWebhookComponentesValor componentesValor
    ) {}

    public record PixWebhookPayload(List<PixWebhookItem> pix) {}

    public record PixWebhookSimulateRequest(
        String key,
        BigDecimal amount,
        String txid,
        String infoPagador,
        String payerName,
        String payerCpf
    ) {}

    public record PixWebhookProcessResult(
        String endToEndId,
        String txid,
        String status,
        String message,
        BigDecimal creditedAmount
    ) {}

    public record PixWebhookSimulateResponse(
        String signatureHeader,
        PixWebhookPayload payload,
        List<PixWebhookProcessResult> results
    ) {}
}