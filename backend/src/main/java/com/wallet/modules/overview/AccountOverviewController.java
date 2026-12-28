package com.wallet.modules.overview;

import com.wallet.application.CardBillingService;
import com.wallet.domain.*;
import com.wallet.modules.credit.CreditService;
import com.wallet.modules.disputes.DisputeCase;
import com.wallet.modules.insurance.InsurancePolicy;
import com.wallet.modules.investments.InvestmentService;
import com.wallet.modules.statement.StatementExtrasController;
import jakarta.transaction.Transactional;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

import java.math.BigDecimal;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/accounts/overview")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Account Overview", description = "Resumo consolidado da Home")
public class AccountOverviewController {

    @Inject JsonWebToken jwt;
    @Inject InvestmentService investmentService;
    @Inject CreditService creditService;
    @Inject CardBillingService billingService;

    @GET
    @Transactional
    @RolesAllowed("USER")
    public Response getOverview() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account acc = Account.findById(accountId);
        if (acc == null) return Response.status(404).build();
        StatementExtrasController.normalizeAccountOverdraftBalance(acc);

        // Apenas cartões físicos emitidos pelo Banco Samsung aparecem na Home (outros bancos ficam só na Carteira!)
        List<Card> samsungCards = Card.list("accountId = ?1 and parentCardId is null and isExternal = false order by id asc", accountId);
        BigDecimal totalCreditLimit = BigDecimal.ZERO;
        BigDecimal totalCreditUsed = BigDecimal.ZERO;
        BigDecimal totalOpenInvoices = BigDecimal.ZERO;
        BigDecimal totalClosedInvoices = BigDecimal.ZERO;

        List<Map<String, Object>> cardSummaries = new ArrayList<>();
        List<Map<String, Object>> closedHighlights = new ArrayList<>();

        for (Card c : samsungCards) {
            BigDecimal cLimit = c.creditLimit != null ? c.creditLimit : BigDecimal.ZERO;
            BigDecimal cUsed = c.usedLimit != null ? c.usedLimit : BigDecimal.ZERO;
            BigDecimal cAvail = cLimit.subtract(cUsed);
            totalCreditLimit = totalCreditLimit.add(cLimit);
            totalCreditUsed = totalCreditUsed.add(cUsed);

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", c.id);
            item.put("nickname", c.nickname);
            item.put("brand", c.brand);
            item.put("tier", c.tier);
            item.put("external", false);
            item.put("issuerName", c.issuerName);
            item.put("cardNumberMasked", c.cardNumberMasked);
            item.put("holderName", c.holderName);
            item.put("expirationDate", c.expirationDate != null ? c.expirationDate.toString() : null);
            item.put("status", c.status != null ? c.status.name() : "ACTIVE");
            item.put("deliveryStatus", c.deliveryStatus != null ? c.deliveryStatus : "ACTIVATED");
            item.put("trackingCode", c.trackingCode);
            item.put("cardFunction", c.cardFunction);
            item.put("dueDay", c.dueDay);
            item.put("creditLimit", cLimit);
            item.put("usedLimit", cUsed);
            item.put("availableLimit", cAvail);

            try {
                var det = billingService.getCardDetails(accountId, c.id);
                if (det.openInvoice() != null) {
                    BigDecimal openRem = det.openInvoice().remainingAmount();
                    totalOpenInvoices = totalOpenInvoices.add(openRem);
                    item.put("openInvoiceMonth", det.openInvoice().referenceMonth());
                    item.put("openInvoiceTotal", openRem);
                }
                if (det.closedInvoice() != null && det.closedInvoice().remainingAmount().compareTo(BigDecimal.ZERO) > 0) {
                    var cl = det.closedInvoice();
                    totalClosedInvoices = totalClosedInvoices.add(cl.remainingAmount());
                    item.put("hasClosedInvoice", true);
                    item.put("closedInvoiceMonth", cl.referenceMonth());
                    item.put("closedInvoiceTotal", cl.remainingAmount());
                    item.put("closedInvoiceDueDate", cl.dueDate().toString());
                    item.put("closedInvoiceOverdue", cl.overdue());

                    Map<String, Object> hl = new LinkedHashMap<>();
                    hl.put("cardId", c.id);
                    hl.put("cardTitle", c.nickname != null && !c.nickname.isBlank() ? c.nickname : (c.brand + " " + c.tier));
                    hl.put("cardNumberMasked", c.cardNumberMasked);
                    hl.put("referenceMonth", cl.referenceMonth());
                    hl.put("remainingAmount", cl.remainingAmount());
                    hl.put("minimumPayment", cl.minimumPayment());
                    hl.put("dueDate", cl.dueDate().toString());
                    hl.put("overdue", cl.overdue());
                    hl.put("itemsCount", cl.items().size());
                    closedHighlights.add(hl);
                } else {
                    item.put("hasClosedInvoice", false);
                }
            } catch (Exception ignored) {
                item.put("hasClosedInvoice", false);
            }
            cardSummaries.add(item);
        }

        var inv = investmentService.getPortfolio(accountId);
        var credit = creditService.getOverview(accountId);
        List<InsurancePolicy> activePolicies = InsurancePolicy.list("accountId = ?1 and status = 'ACTIVE'", accountId);
        long openDisputes = DisputeCase.count("accountId = ?1 and status = 'UNDER_REVIEW'", accountId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ownerName", acc.ownerName);
        result.put("address", acc.address);
        result.put("balance", acc.balance);
        result.put("blockedBalance", acc.blockedBalance != null ? acc.blockedBalance : BigDecimal.ZERO);
        result.put("rewardsPoints", acc.rewardsPoints != null ? acc.rewardsPoints : 0);
        result.put("daysOverdue", acc.daysOverdue != null ? acc.daysOverdue : 0);
        result.put("closedInvoicesHighlight", closedHighlights);

        Map<String, Object> cardsMap = new LinkedHashMap<>();
        cardsMap.put("count", samsungCards.size());
        cardsMap.put("totalLimit", totalCreditLimit);
        cardsMap.put("totalUsed", totalCreditUsed);
        cardsMap.put("totalAvailable", totalCreditLimit.subtract(totalCreditUsed));
        cardsMap.put("currentInvoicesTotal", totalOpenInvoices);
        cardsMap.put("closedInvoicesTotal", totalClosedInvoices);
        cardsMap.put("items", cardSummaries);
        result.put("cards", cardsMap);

        Map<String, Object> creditMap = new LinkedHashMap<>();
        creditMap.put("creditScore", credit.creditScore());
        creditMap.put("scoreBand", credit.scoreBand());
        creditMap.put("overdraftEnabled", credit.overdraftEnabled());
        creditMap.put("overdraftEligible", credit.overdraftEligible());
        creditMap.put("overdraftPreApproved", credit.overdraftPreApproved());
        creditMap.put("overdraftLimit", credit.overdraftLimit());
        creditMap.put("overdraftUsed", credit.overdraftUsed());
        creditMap.put("overdraftAvailable", credit.overdraftAvailable());
        creditMap.put("activeContractsCount", credit.contracts().stream().filter(c -> "ACTIVE".equals(c.status)).count());
        creditMap.put("totalDebtBalance", credit.totalDebtBalance());
        creditMap.put("totalBankAvailable", credit.totalBankAvailable());
        creditMap.put("creditBlockedByDelinquency", credit.creditBlockedByDelinquency());
        result.put("credit", creditMap);

        Map<String, Object> invMap = new LinkedHashMap<>();
        invMap.put("investorProfile", inv.investorProfile());
        invMap.put("totalValue", inv.totalCurrentValue());
        invMap.put("totalNetValue", inv.totalNetValue());
        invMap.put("fixedIncomeTotal", inv.fixedIncomeTotal());
        invMap.put("variableIncomeTotal", inv.variableIncomeTotal());
        invMap.put("investbackTotal", inv.investbackTotal());
        invMap.put("cdbLimitTotal", inv.cdbLimitTotal());
        invMap.put("positionsCount", inv.positions().size());
        invMap.put("items", inv.positions());
        result.put("investments", invMap);

        result.put("insurances", Map.of(
            "activeCount", activePolicies.size(),
            "totalMonthlyPremium", activePolicies.stream().map(p -> p.monthlyPremium).reduce(BigDecimal.ZERO, BigDecimal::add),
            "totalCoverage", activePolicies.stream().map(p -> p.coverageAmount).reduce(BigDecimal.ZERO, BigDecimal::add)
        ));

        result.put("openDisputesCount", openDisputes);
        return Response.ok(result).build();
    }
}
