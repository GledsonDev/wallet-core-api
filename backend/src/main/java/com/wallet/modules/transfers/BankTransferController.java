package com.wallet.modules.transfers;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/transfers")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Transfers", description = "Transferências por Agência/Conta e TED com suporte automático a Cheque Especial")
public class BankTransferController {

    @Inject JsonWebToken jwt;
    @Inject SecurityTokenService stokenService;

    public record BankTransferRequest(
        String rail,
        String bankCode,
        String bankName,
        String branch,
        String accountNumber,
        String recipientName,
        String recipientCpf,
        BigDecimal amount,
        String description,
        String password,
        String stoken
    ) {}

    @POST
    @Path("/bank")
    @Transactional
    @RolesAllowed("USER")
    public Response executeBankTransfer(BankTransferRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados da transferência.")).build();
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("Informe um valor maior que zero.");
            }
            if (req.branch() == null || req.branch().isBlank() || req.accountNumber() == null || req.accountNumber().isBlank()) {
                throw new IllegalArgumentException("Informe agência e conta de destino.");
            }
            if (req.recipientName() == null || req.recipientName().isBlank()) {
                throw new IllegalArgumentException("Informe o nome do favorecido.");
            }

            BigDecimal rounded = req.amount().setScale(2, RoundingMode.HALF_UP);
            Account acc = Account.findById(accountId);
            if (acc == null || acc.status != Account.AccountStatus.ACTIVE) {
                throw new IllegalArgumentException("Conta inválida ou inativa.");
            }

            BigDecimal overdraftUsedNow = BigDecimal.ZERO;
            if (acc.balance.compareTo(rounded) >= 0) {
                acc.balance = acc.balance.subtract(rounded);
            } else {
                BigDecimal shortfall = rounded.subtract(acc.balance.max(BigDecimal.ZERO));
                boolean odEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
                BigDecimal odLimit = acc.overdraftLimit != null ? acc.overdraftLimit : BigDecimal.ZERO;
                BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;
                BigDecimal odAvail = odEnabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;
                if (!odEnabled || shortfall.compareTo(odAvail) > 0) {
                    throw new IllegalArgumentException("Saldo em conta insuficiente (disponível: R$ " + acc.balance + ").");
                }
                acc.balance = BigDecimal.ZERO;
                acc.overdraftUsed = odUsed.add(shortfall);
                overdraftUsedNow = shortfall;
            }
            acc.persist();

            String rail = "TED".equalsIgnoreCase(req.rail()) ? "TED" : "PIX_ACCOUNT";
            String bank = (req.bankCode() != null && !req.bankCode().isBlank() ? req.bankCode().trim() : "999")
                + " - " + (req.bankName() != null && !req.bankName().isBlank() ? req.bankName().trim() : "Instituição Destino");

            Transaction tx = new Transaction(accountId, rounded, "DEBIT", rail + "-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = ("TED".equals(rail) ? "TED enviada" : "Pix por Agência e Conta")
                + " · Favorecido: " + req.recipientName().trim()
                + " · " + bank + " · Ag. " + req.branch().trim() + " Cc. " + req.accountNumber().trim()
                + (req.description() != null && !req.description().isBlank() ? " · " + req.description().trim() : "")
                + (overdraftUsedNow.compareTo(BigDecimal.ZERO) > 0 ? " (Cheque Especial automático: R$ " + overdraftUsedNow + ")" : "");
            tx.persist();

            new AuditLog(accountId, "TED".equals(rail) ? "TED_SENT" : "PIX_ACCOUNT_SENT",
                "R$ " + rounded + " | " + req.recipientName().trim() + " | " + bank).persist();

            String msg = ("TED".equals(rail) ? "TED" : "Pix por Agência e Conta") + " enviado com sucesso!";
            if (overdraftUsedNow.compareTo(BigDecimal.ZERO) > 0) {
                msg += " Cheque Especial cobriu automaticamente R$ " + overdraftUsedNow + ".";
            }

            return Response.status(201).entity(Map.of(
                "transactionId", tx.id,
                "rail", rail,
                "amount", rounded,
                "newBalance", acc.balance,
                "overdraftUsed", acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO,
                "message", msg
            )).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }
}
