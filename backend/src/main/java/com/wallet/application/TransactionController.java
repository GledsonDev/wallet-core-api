package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.IdempotencyService;
import com.wallet.infrastructure.TransactionProducer;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@SecurityScheme(
    securitySchemeName = "jwt",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
@SecurityRequirement(name = "jwt")
@Path("/api/v1/transactions")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Transactions", description = "Movimentações e Depósitos Assíncronos")
public class TransactionController {

    @Inject
    JsonWebToken jwt;

    @Inject
    IdempotencyService idempotencyService;

    @Inject
    TransactionProducer producer;

    @POST
    @Transactional
    @RolesAllowed("USER")
    public Response createTransaction(TransactionRequestDTO dto) {
        if (dto == null || dto.amount == null || dto.amount.compareTo(BigDecimal.ZERO) <= 0) {
            return Response.status(400).entity("O valor deve ser maior que zero.").build();
        }

        String normalizedType = dto.type == null ? "" : dto.type.trim().toUpperCase();
        if ("DEPOSIT".equals(normalizedType)) {
            normalizedType = "CREDIT";
        }
        if (!"CREDIT".equals(normalizedType) && !"DEBIT".equals(normalizedType)) {
            return Response.status(400).entity("Tipo inválido. Use CREDIT ou DEBIT.").build();
        }

        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        if (dto.accountId != null && !dto.accountId.equals(authenticatedAccountId)) {
            return Response.status(Response.Status.FORBIDDEN)
                           .entity("Você não pode criar transações para outra conta.")
                           .build();
        }

        Account account = Account.findById(authenticatedAccountId);
        if (account == null) {
            return Response.status(404).entity("Conta não encontrada.").build();
        }

        if (account.status != Account.AccountStatus.ACTIVE) {
            return Response.status(Response.Status.FORBIDDEN)
                           .entity("Operação negada. Conta com status: " + account.status)
                           .build();
        }

        if (dto.idempotencyKey != null && !dto.idempotencyKey.isBlank()
                && idempotencyService.isDuplicate(dto.idempotencyKey)) {
            return Response.status(409).entity("Transação duplicada interceptada pelo Cache.").build();
        }

        Transaction tx = new Transaction(authenticatedAccountId, dto.amount, normalizedType, dto.idempotencyKey);
        tx.persist();

        producer.sendTransactionToQueue(tx.id);

        return Response.status(202).entity(tx).build();
    }

    @GET
    @RolesAllowed("USER")
    public Response getTransactions(@QueryParam("accountId") UUID accountId) {
        UUID authenticatedAccountId = UUID.fromString(jwt.getName());
        if (accountId != null && !accountId.equals(authenticatedAccountId)) {
            return Response.status(Response.Status.FORBIDDEN)
                           .entity("Acesso negado ao extrato de outra conta.")
                           .build();
        }

        List<Transaction> transactions = Transaction.find(
            "accountId = ?1 order by createdAt desc",
            authenticatedAccountId
        ).list();
        return Response.ok(transactions).build();
    }
}