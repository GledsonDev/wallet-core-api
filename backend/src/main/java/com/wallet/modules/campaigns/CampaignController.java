package com.wallet.modules.campaigns;

import com.wallet.domain.*;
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
import java.time.YearMonth;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/campaigns")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Campaigns", description = "Desafio Samsung — metas mensais de gastos com bônus de pontos ou cashback")
public class CampaignController {

    @Inject JsonWebToken jwt;

    public record GoalOption(
        String code,
        String label,
        BigDecimal targetSpend,
        int bonusPoints,
        BigDecimal cashbackBonus
    ) {}

    public record EnrollRequest(String goalCode, String rewardType) {}

    private static final List<GoalOption> GOALS = List.of(
        new GoalOption("GOAL_1", "Meta Essencial", new BigDecimal("1500.00"), 1500, new BigDecimal("45.00")),
        new GoalOption("GOAL_2", "Meta Avançada", new BigDecimal("4000.00"), 5000, new BigDecimal("160.00")),
        new GoalOption("GOAL_3", "Meta Máxima", new BigDecimal("8500.00"), 14000, new BigDecimal("450.00"))
    );

    @GET
    @Path("/current")
    @RolesAllowed("USER")
    public Response getCurrent() {
        UUID accountId = UUID.fromString(jwt.getName());
        String month = YearMonth.now().toString();

        BigDecimal monthSpend = calculateMonthSpend(accountId, month);
        ChallengeParticipation part = ChallengeParticipation.find(
            "accountId = ?1 and campaignMonth = ?2", accountId, month
        ).firstResult();

        int progressPct = 0;
        boolean achieved = false;
        BigDecimal remaining = BigDecimal.ZERO;
        if (part != null && part.targetSpend.compareTo(BigDecimal.ZERO) > 0) {
            progressPct = Math.min(100, monthSpend.multiply(BigDecimal.valueOf(100))
                .divide(part.targetSpend, 0, RoundingMode.DOWN).intValue());
            achieved = monthSpend.compareTo(part.targetSpend) >= 0;
            remaining = part.targetSpend.subtract(monthSpend).max(BigDecimal.ZERO);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("campaignMonth", month);
        out.put("title", "Desafio Samsung · Meta Premiada");
        out.put("description", "Escolha sua meta de gastos no cartão neste mês e destrave bônus extras em pontos Samsung Rewards ou cashback.");
        out.put("currentMonthSpend", monthSpend);
        out.put("goals", GOALS);
        out.put("participation", part);
        out.put("progressPercent", progressPct);
        out.put("achieved", achieved);
        out.put("remainingToGoal", remaining);
        return Response.ok(out).build();
    }

    @POST
    @Path("/enroll")
    @Transactional
    @RolesAllowed("USER")
    public Response enroll(EnrollRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        if (req == null || req.goalCode() == null) {
            return Response.status(400).entity(Map.of("message", "Selecione uma meta.")).build();
        }
        GoalOption goal = GOALS.stream()
            .filter(g -> g.code().equalsIgnoreCase(req.goalCode()))
            .findFirst()
            .orElse(null);
        if (goal == null) {
            return Response.status(400).entity(Map.of("message", "Meta inválida.")).build();
        }

        String month = YearMonth.now().toString();
        ChallengeParticipation existing = ChallengeParticipation.find(
            "accountId = ?1 and campaignMonth = ?2", accountId, month
        ).firstResult();
        if (existing != null && Boolean.TRUE.equals(existing.claimed)) {
            return Response.status(400).entity(Map.of("message", "Você já resgatou o prêmio deste mês.")).build();
        }

        ChallengeParticipation p = existing != null ? existing : new ChallengeParticipation();
        p.accountId = accountId;
        p.campaignMonth = month;
        p.selectedGoal = goal.code();
        p.targetSpend = goal.targetSpend();
        p.bonusPoints = goal.bonusPoints();
        p.cashbackBonus = goal.cashbackBonus();
        p.rewardType = "CASHBACK".equalsIgnoreCase(req.rewardType()) ? "CASHBACK" : "POINTS";
        p.persist();

        new AuditLog(accountId, "CAMPAIGN_ENROLLED", month + " | " + goal.code() + " | " + p.rewardType).persist();
        return Response.ok(p).build();
    }

    @POST
    @Path("/claim")
    @Transactional
    @RolesAllowed("USER")
    public Response claim() {
        UUID accountId = UUID.fromString(jwt.getName());
        String month = YearMonth.now().toString();

        ChallengeParticipation part = ChallengeParticipation.find(
            "accountId = ?1 and campaignMonth = ?2", accountId, month
        ).firstResult();
        if (part == null) {
            return Response.status(400).entity(Map.of("message", "Escolha uma meta antes de resgatar.")).build();
        }
        if (Boolean.TRUE.equals(part.claimed)) {
            return Response.status(400).entity(Map.of("message", "Recompensa deste mês já resgatada.")).build();
        }

        BigDecimal monthSpend = calculateMonthSpend(accountId, month);
        if (monthSpend.compareTo(part.targetSpend) < 0) {
            return Response.status(400).entity(Map.of(
                "message", "Você ainda não atingiu a meta de R$ " + part.targetSpend + " (atual: R$ " + monthSpend + ")."
            )).build();
        }

        Account acc = Account.findById(accountId);
        if (acc == null) return Response.status(404).build();

        String msg;
        if ("CASHBACK".equalsIgnoreCase(part.rewardType)) {
            acc.balance = acc.balance.add(part.cashbackBonus);
            acc.persist();
            Transaction tx = new Transaction(accountId, part.cashbackBonus, "CREDIT", "CHLG-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = "Bônus Desafio Samsung · Meta " + part.selectedGoal + " (" + month + ")";
            tx.persist();
            msg = "Parabéns! Cashback bônus de R$ " + part.cashbackBonus + " creditado na sua conta.";
        } else {
            int newBal = (acc.rewardsPoints == null ? 0 : acc.rewardsPoints) + part.bonusPoints;
            acc.rewardsPoints = newBal;
            acc.persist();

            RewardPointEntry entry = new RewardPointEntry();
            entry.accountId = accountId;
            entry.sourceType = "CAMPAIGN_BONUS";
            entry.referenceId = month + ":" + part.selectedGoal;
            entry.description = "Bônus Desafio Samsung (" + month + ")";
            entry.amountBrl = monthSpend;
            entry.points = part.bonusPoints;
            entry.balanceAfter = newBal;
            entry.persist();
            msg = "Parabéns! +" + part.bonusPoints + " pontos Samsung Rewards creditados.";
        }

        part.claimed = true;
        part.persist();
        new AuditLog(accountId, "CAMPAIGN_REWARD_CLAIMED", month + " | " + part.selectedGoal).persist();
        return Response.ok(Map.of("message", msg)).build();
    }

    private BigDecimal calculateMonthSpend(UUID accountId, String month) {
        List<CardPurchase> list = CardPurchase.find("accountId = ?1", accountId).list();
        return list.stream()
            .filter(p -> p.firstInvoiceMonth != null && p.firstInvoiceMonth.equals(month))
            .map(p -> p.totalAmount != null ? p.totalAmount : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
