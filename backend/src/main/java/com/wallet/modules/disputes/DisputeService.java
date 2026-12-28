package com.wallet.modules.disputes;

import com.wallet.domain.*;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@ApplicationScoped
public class DisputeService {

    @Inject SecurityTokenService stokenService;

    public record DisputeStage(String title, String sla, String status) {}

    public record DisputeViewDTO(
        UUID id,
        String disputeType,
        UUID referenceId,
        String protocolCode,
        String title,
        String reason,
        BigDecimal amount,
        String status,
        String responsibleEntity,
        String expectedDeadline,
        String legalRuleSummary,
        List<DisputeStage> timeline,
        Instant createdAt,
        Instant resolvedAt
    ) {}

    public List<DisputeViewDTO> listByAccount(UUID accountId) {
        List<DisputeCase> list = DisputeCase.find("accountId = ?1 order by createdAt desc", accountId).list();
        return list.stream().map(this::toView).toList();
    }

    public DisputeViewDTO toView(DisputeCase dc) {
        boolean isPix = "PIX_MED".equalsIgnoreCase(dc.disputeType);
        boolean resolved = !"UNDER_REVIEW".equalsIgnoreCase(dc.status);
        boolean approved = "APPROVED_REFUNDED".equalsIgnoreCase(dc.status);

        List<DisputeStage> timeline;
        String responsible;
        String deadline;
        String rule;

        if (isPix) {
            responsible = "Instituição recebedora e Banco Central (MED — Mecanismo Especial de Devolução)";
            deadline = "Análise em até 7 dias corridos + devolução em até 96h após aprovação";
            rule = "Prazo para solicitação: até 80 dias da transação. Aplicável em casos de fraude, golpe ou falha operacional, com bloqueio cautelar na conta recebedora.";
            timeline = List.of(
                new DisputeStage("1. Abertura do protocolo MED e notificação ao banco recebedor", "Imediato", "DONE"),
                new DisputeStage("2. Bloqueio cautelar e análise de fraude pela instituição de destino", "Até 7 dias corridos", resolved ? "DONE" : "CURRENT"),
                new DisputeStage(approved ? "3. Devolução MED efetivada em conta" : (resolved ? "3. Contestação encerrada como improcedente" : "3. Decisão final e devolução do saldo bloqueado"), "Até 96 horas", resolved ? "DONE" : "PENDING")
            );
        } else {
            responsible = "Emissor Banco Samsung, Estabelecimento e Bandeira Visa (Chargeback)";
            deadline = "Análise preliminar em até 5 dias úteis · Disputa na bandeira em 30 a 45 dias (máx. 90 dias)";
            rule = "Prazo para contestação de compras no cartão: até 120 dias da transação. Envolve notificação ao estabelecimento, envio de comprovantes e arbitragem Visa.";
            timeline = List.of(
                new DisputeStage("1. Registro da contestação da compra", "Imediato", "DONE"),
                new DisputeStage("2. Análise preliminar e envio de evidências", "Até 5 dias úteis", "DONE"),
                new DisputeStage("3. Disputa na bandeira Visa e defesa do estabelecimento", "30 a 45 dias", resolved ? "DONE" : "CURRENT"),
                new DisputeStage(approved ? "4. Estorno definitivo lançado na fatura" : (resolved ? "4. Compra mantida após defesa do lojista" : "4. Conclusão definitiva do chargeback"), "Até 90 dias", resolved ? "DONE" : "PENDING")
            );
        }

        return new DisputeViewDTO(
            dc.id, dc.disputeType, dc.referenceId, dc.protocolCode,
            dc.title, dc.reason, dc.amount, dc.status,
            responsible, deadline, rule, timeline, dc.createdAt, dc.resolvedAt
        );
    }

    @Transactional
    public DisputeCase openCardPurchaseDispute(UUID accountId, UUID purchaseId, String reason, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        CardPurchase purchase = CardPurchase.findById(purchaseId);
        if (purchase == null || !purchase.accountId.equals(accountId)) throw new IllegalArgumentException("Compra não encontrada.");
        if (Boolean.TRUE.equals(purchase.disputed)) throw new IllegalArgumentException("Esta compra já possui contestação aberta.");
        if (reason == null || reason.isBlank()) throw new IllegalArgumentException("Informe o motivo da contestação.");

        purchase.disputed = true;
        purchase.persist();

        DisputeCase dc = new DisputeCase();
        dc.accountId = accountId;
        dc.disputeType = "CARD_PURCHASE";
        dc.referenceId = purchase.id;
        dc.title = "Compra no cartão · " + purchase.merchantName;
        dc.reason = reason.trim();
        dc.amount = purchase.totalAmount;
        dc.status = "UNDER_REVIEW";
        dc.protocolCode = "CBK-VISA-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        dc.persist();

        new AuditLog(accountId, "DISPUTE_OPENED", dc.protocolCode + " | " + dc.title).persist();
        return dc;
    }

    @Transactional
    public DisputeCase openPixDispute(UUID accountId, UUID transactionId, String reason, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        Transaction tx = Transaction.findById(transactionId);
        if (tx == null || !tx.accountId.equals(accountId)) throw new IllegalArgumentException("Transação Pix não encontrada.");
        if (DisputeCase.count("accountId = ?1 and referenceId = ?2 and status = 'UNDER_REVIEW'", accountId, transactionId) > 0) {
            throw new IllegalArgumentException("Já existe uma contestação MED em análise para esta transação.");
        }
        if (reason == null || reason.isBlank()) throw new IllegalArgumentException("Informe o motivo da contestação.");

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");

        BigDecimal blockable = tx.amount.min(acc.balance.max(BigDecimal.ZERO));
        if ("CREDIT".equalsIgnoreCase(tx.type) && blockable.compareTo(BigDecimal.ZERO) > 0) {
            acc.balance = acc.balance.subtract(blockable);
            acc.blockedBalance = (acc.blockedBalance == null ? BigDecimal.ZERO : acc.blockedBalance).add(blockable);
            acc.persist();
        } else {
            acc.blockedBalance = (acc.blockedBalance == null ? BigDecimal.ZERO : acc.blockedBalance).add(tx.amount);
            acc.persist();
        }

        DisputeCase dc = new DisputeCase();
        dc.accountId = accountId;
        dc.disputeType = "PIX_MED";
        dc.referenceId = tx.id;
        dc.title = "Pix · " + (tx.infoPagador != null ? tx.infoPagador : "Transação Pix");
        dc.reason = reason.trim();
        dc.amount = tx.amount;
        dc.status = "UNDER_REVIEW";
        dc.protocolCode = "MED-PIX-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        dc.persist();

        new AuditLog(accountId, "PIX_DISPUTE_OPENED", dc.protocolCode + " | R$ " + dc.amount).persist();
        return dc;
    }

    @Transactional
    public DisputeCase sandboxResolve(UUID accountId, UUID disputeId, boolean approve) {
        DisputeCase dc = DisputeCase.findById(disputeId);
        if (dc == null || !dc.accountId.equals(accountId)) throw new IllegalArgumentException("Contestação não encontrada.");
        if (!"UNDER_REVIEW".equals(dc.status)) throw new IllegalArgumentException("Esta contestação já foi encerrada.");

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");

        if ("PIX_MED".equals(dc.disputeType)) {
            BigDecimal blk = acc.blockedBalance == null ? BigDecimal.ZERO : acc.blockedBalance;
            acc.blockedBalance = blk.subtract(dc.amount).max(BigDecimal.ZERO);
            if (approve) {
                acc.balance = acc.balance.add(dc.amount);
                Transaction refund = new Transaction(accountId, dc.amount, "CREDIT", "MEDRF-" + UUID.randomUUID());
                refund.status = "COMPLETED";
                refund.infoPagador = "Devolução MED aprovada · Protocolo " + dc.protocolCode;
                refund.persist();
            }
            acc.persist();
        } else if ("CARD_PURCHASE".equals(dc.disputeType)) {
            CardPurchase p = CardPurchase.findById(dc.referenceId);
            if (p != null && approve) {
                List<CardInstallment> unpaid = CardInstallment.list("purchaseId = ?1 and paid = false", p.id);
                BigDecimal cancelled = BigDecimal.ZERO;
                for (CardInstallment inst : unpaid) {
                    cancelled = cancelled.add(inst.amount);
                    inst.paid = true;
                    inst.persist();
                }
                Card card = Card.findById(p.cardId);
                if (card != null && card.usedLimit != null) {
                    card.usedLimit = card.usedLimit.subtract(cancelled).max(BigDecimal.ZERO);
                    card.persist();
                }
                p.status = "REFUNDED";
                p.persist();
            }
        }

        dc.status = approve ? "APPROVED_REFUNDED" : "REJECTED";
        dc.resolvedAt = Instant.now();
        dc.persist();
        new AuditLog(accountId, "DISPUTE_RESOLVED", dc.protocolCode + " | " + dc.status).persist();
        return dc;
    }
}
