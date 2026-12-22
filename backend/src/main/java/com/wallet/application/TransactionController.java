package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.IdempotencyService;
import com.wallet.infrastructure.TransactionProducer;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Path("/api/v1/transactions")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class TransactionController {

    @Inject
    IdempotencyService idempotencyService;

    @Inject
    TransactionProducer producer;

    @POST
    @Transactional
    public Response createTransaction(TransactionRequestDTO dto) {
        if (dto.amount == null || dto.amount.compareTo(BigDecimal.ZERO) <= 0) {
            return Response.status(400).entity("O valor deve ser maior que zero.").build();
        }

        String normalizedType = dto.type == null ? "" : dto.type.trim().toUpperCase();
        if ("DEPOSIT".equals(normalizedType)) {
            normalizedType = "CREDIT";
        }
        if (!"CREDIT".equals(normalizedType) && !"DEBIT".equals(normalizedType)) {
            return Response.status(400).entity("Tipo inválido. Use CREDIT ou DEBIT.").build();
        }

        Account account = Account.findById(dto.accountId);
        if (account == null) {
            return Response.status(404).entity("Conta não encontrada.").build();
        }

        if (account.status != Account.AccountStatus.ACTIVE) {
            return Response.status(Response.Status.FORBIDDEN)
                           .entity("Operação negada. Conta com status: " + account.status)
                           .build();
        }

        if (idempotencyService.isDuplicate(dto.idempotencyKey)) {
            return Response.status(409).entity("Transação duplicada interceptada pelo Cache.").build();
        }

        Transaction tx = new Transaction(dto.accountId, dto.amount, normalizedType, dto.idempotencyKey);
        tx.persist();

        producer.sendTransactionToQueue(tx.id);

        return Response.status(202).entity(tx).build();
    }

    @GET
    public Response getTransactions(@QueryParam("accountId") UUID accountId) {
        List<Transaction> transactions = Transaction.find("accountId = ?1 order by createdAt desc", accountId).list();
        return Response.ok(transactions).build();
    }
}