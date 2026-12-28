package com.wallet.modules.statement;

import com.wallet.domain.*;
import com.wallet.infrastructure.calendar.BrazilianBusinessDayUtils;
import com.wallet.infrastructure.security.CryptoUtils;
import com.wallet.modules.disputes.DisputeCase;
import com.wallet.modules.profile.CustomerProfile;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import com.wallet.modules.credit.CreditContract;
import com.wallet.modules.investments.InvestmentRedemption;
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
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/statement")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Statement Extras", description = "Lançamentos futuros em tempo real e detalhamento diário do Cheque Especial no extrato")
public class StatementExtrasController {

    private static final BigDecimal OVERDRAFT_MONTHLY_RATE = new BigDecimal("0.0799"); // 7,99% a.m.
    private static final BigDecimal IOF_FIXED_RATE = new BigDecimal("0.0038");         // 0,38% fixo
    private static final BigDecimal IOF_DAILY_RATE = new BigDecimal("0.000082");       // 0,0082% a.d.

    @Inject JsonWebToken jwt;
    @Inject BrazilianBusinessDayUtils businessDayUtils;
    @Inject CryptoUtils cryptoUtils;

    public record CreateScheduledRequest(String type, String category, String description, BigDecimal amount, String expectedDate) {}
    public record SimulateOverdraftDaysRequest(Integer extraDays) {}

    /**
     * Garante consistência contábil: se a conta usou cheque especial no formato antigo (balance == 0 && overdraftUsed > 0),
     * converte automaticamente para saldo negativo real (balance = -overdraftUsed).
     */
    @Transactional
    public static BigDecimal normalizeAccountOverdraftBalance(Account acc) {
        if (acc == null) return BigDecimal.ZERO;
        BigDecimal bal = acc.balance != null ? acc.balance : BigDecimal.ZERO;
        BigDecimal odUsed = acc.overdraftUsed != null ? acc.overdraftUsed : BigDecimal.ZERO;

        if (bal.compareTo(BigDecimal.ZERO) >= 0 && odUsed.compareTo(BigDecimal.ZERO) > 0) {
            acc.balance = bal.subtract(odUsed);
            acc.overdraftUsed = acc.balance.compareTo(BigDecimal.ZERO) < 0 ? acc.balance.negate() : BigDecimal.ZERO;
            acc.persist();
        } else if (bal.compareTo(BigDecimal.ZERO) < 0) {
            BigDecimal expectedOd = bal.negate();
            if (odUsed.compareTo(expectedOd) != 0) {
                acc.overdraftUsed = expectedOd;
                acc.persist();
            }
        }
        return acc.balance != null ? acc.balance : BigDecimal.ZERO;
    }

    @Transactional
    public static void touchOverdraftUsage(UUID accountId, BigDecimal currentBalance) {
        OverdraftTracker tr = OverdraftTracker.find("accountId", accountId).firstResult();
        if (currentBalance != null && currentBalance.compareTo(BigDecimal.ZERO) < 0) {
            if (tr == null) {
                tr = new OverdraftTracker();
                tr.accountId = accountId;
                tr.startedDate = LocalDate.now();
                tr.simulatedExtraDays = 0;
                tr.persist();
            } else if (tr.startedDate == null) {
                tr.startedDate = LocalDate.now();
                tr.persist();
            }
        } else if (tr != null) {
            tr.startedDate = null;
            tr.simulatedExtraDays = 0;
            tr.persist();
        }
    }

    @GET
    @Path("/enriched")
    @Transactional
    @RolesAllowed("USER")
    public Response getEnrichedStatement() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account acc = Account.findById(accountId);
        if (acc == null) return Response.status(404).build();

        BigDecimal balance = normalizeAccountOverdraftBalance(acc);
        touchOverdraftUsage(accountId, balance);

        BigDecimal odUsed = balance.compareTo(BigDecimal.ZERO) < 0 ? balance.negate() : BigDecimal.ZERO;
        boolean odEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
        BigDecimal odLimit = odEnabled && acc.overdraftLimit != null ? acc.overdraftLimit : BigDecimal.ZERO;
        BigDecimal odAvailable = odEnabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        int daysUsed = 0;
        BigDecimal dailyRate = BigDecimal.valueOf(Math.pow(1.0 + OVERDRAFT_MONTHLY_RATE.doubleValue(), 1.0 / 30.0) - 1.0)
            .setScale(6, RoundingMode.HALF_UP);
        BigDecimal accruedInterest = BigDecimal.ZERO;
        BigDecimal accruedIof = BigDecimal.ZERO;
        LocalDate nextChargeDate = businessDayUtils.adjustToNextBusinessDay(
            YearMonth.now().plusMonths(1).atDay(1)
        ).effectiveDate();

        if (odUsed.compareTo(BigDecimal.ZERO) > 0) {
            OverdraftTracker tr = OverdraftTracker.find("accountId", accountId).firstResult();
            long naturalDays = (tr != null && tr.startedDate != null)
                ? Math.max(1, ChronoUnit.DAYS.between(tr.startedDate, LocalDate.now()) + 1)
                : 1;
            int extra = (tr != null && tr.simulatedExtraDays != null) ? Math.max(0, tr.simulatedExtraDays) : 0;
            daysUsed = (int) (naturalDays + extra);

            double compoundFactor = Math.pow(1.0 + dailyRate.doubleValue(), daysUsed) - 1.0;
            accruedInterest = odUsed.multiply(BigDecimal.valueOf(compoundFactor)).setScale(2, RoundingMode.HALF_UP);
            BigDecimal iofRate = IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(Math.min(365, daysUsed))));
            accruedIof = odUsed.multiply(iofRate).setScale(2, RoundingMode.HALF_UP);
        }

        // === LANÇAMENTOS FUTUROS EM TEMPO REAL ===
        List<Map<String, Object>> futureEntries = new ArrayList<>();

        // 1. Provisões em tempo real do Cheque Especial (juros + IOF)
        if (odUsed.compareTo(BigDecimal.ZERO) > 0) {
            if (accruedInterest.compareTo(BigDecimal.ZERO) > 0) {
                Map<String, Object> fInt = new LinkedHashMap<>();
                fInt.put("id", "auto-od-interest");
                fInt.put("source", "AUTO_OVERDRAFT");
                fInt.put("type", "DEBIT");
                fInt.put("category", "JUROS");
                fInt.put("description", "Provisão de juros do Cheque Especial (" + daysUsed + " dia(s) · 7,99% a.m.)");
                fInt.put("amount", accruedInterest);
                fInt.put("expectedDate", nextChargeDate.toString());
                fInt.put("status", "PROVISIONED");
                futureEntries.add(fInt);
            }
            if (accruedIof.compareTo(BigDecimal.ZERO) > 0) {
                Map<String, Object> fIof = new LinkedHashMap<>();
                fIof.put("id", "auto-od-iof");
                fIof.put("source", "AUTO_OVERDRAFT");
                fIof.put("type", "DEBIT");
                fIof.put("category", "IOF");
                fIof.put("description", "Provisão de IOF sobre Cheque Especial (0,38% + 0,0082% a.d. · " + daysUsed + "d)");
                fIof.put("amount", accruedIof);
                fIof.put("expectedDate", nextChargeDate.toString());
                fIof.put("status", "PROVISIONED");
                futureEntries.add(fIof);
            }
        }

        // 2. Resgates D+1/D+2 de investimentos pendentes de liquidação
        List<InvestmentRedemption> pendingRedemptions = InvestmentRedemption.find(
            "accountId = ?1 and status = 'PENDING_SETTLEMENT' order by expectedSettlementDate asc", accountId
        ).list();
        for (InvestmentRedemption r : pendingRedemptions) {
            Map<String, Object> fr = new LinkedHashMap<>();
            fr.put("id", "inv-" + r.id);
            fr.put("source", "INVESTMENT_REDEMPTION");
            fr.put("type", "CREDIT");
            fr.put("category", "CREDITO_FUTURO");
            fr.put("description", "Liquidação de resgate (" + r.liquidityLabel + ") · " + r.productName);
            fr.put("amount", r.netAmount);
            fr.put("expectedDate", r.expectedSettlementDate != null ? r.expectedSettlementDate.toString() : LocalDate.now().plusDays(1).toString());
            fr.put("status", "SCHEDULED");
            futureEntries.add(fr);
        }

        // 3. Próxima parcela de contratos de crédito ativos
        List<CreditContract> activeLoans = CreditContract.find("accountId = ?1 and status = 'ACTIVE'", accountId).list();
        LocalDate nextInstallmentDate = businessDayUtils.adjustToNextBusinessDay(LocalDate.now().plusMonths(1).withDayOfMonth(10)).effectiveDate();
        for (CreditContract c : activeLoans) {
            if (c.paidInstallments < c.installments) {
                Map<String, Object> fl = new LinkedHashMap<>();
                fl.put("id", "loan-" + c.id);
                fl.put("source", "CREDIT_INSTALLMENT");
                fl.put("type", "DEBIT");
                fl.put("category", "DEBITO_AUTOMATICO");
                fl.put("description", "Parcela " + (c.paidInstallments + 1) + "/" + c.installments + " · " + c.title);
                fl.put("amount", c.installmentAmount);
                fl.put("expectedDate", nextInstallmentDate.toString());
                fl.put("status", "SCHEDULED");
                futureEntries.add(fl);
            }
        }

        // 4. Lançamentos futuros agendados (Salário, Tarifas, Créditos futuros etc.)
        List<ScheduledEntry> custom = ScheduledEntry.find(
            "accountId = ?1 and status = 'SCHEDULED' order by expectedDate asc", accountId
        ).list();
        for (ScheduledEntry se : custom) {
            Map<String, Object> fc = new LinkedHashMap<>();
            fc.put("id", se.id.toString());
            fc.put("source", "SCHEDULED_ENTRY");
            fc.put("type", se.type);
            fc.put("category", se.category);
            fc.put("description", se.description);
            fc.put("amount", se.amount);
            fc.put("expectedDate", se.expectedDate.toString());
            fc.put("status", se.status);
            futureEntries.add(fc);
        }

        futureEntries.sort(Comparator.comparing(m -> String.valueOf(m.get("expectedDate"))));

        BigDecimal futureCreditsTotal = BigDecimal.ZERO;
        BigDecimal futureDebitsTotal = BigDecimal.ZERO;
        for (Map<String, Object> fe : futureEntries) {
            BigDecimal amt = (BigDecimal) fe.get("amount");
            if ("CREDIT".equals(fe.get("type"))) futureCreditsTotal = futureCreditsTotal.add(amt);
            else futureDebitsTotal = futureDebitsTotal.add(amt);
        }

        Map<String, Object> odSummary = new LinkedHashMap<>();
        odSummary.put("inUse", odUsed.compareTo(BigDecimal.ZERO) > 0);
        odSummary.put("enabled", odEnabled);
        odSummary.put("limit", odLimit);
        odSummary.put("used", odUsed);
        odSummary.put("available", odAvailable);
        odSummary.put("daysUsed", daysUsed);
        odSummary.put("monthlyRate", OVERDRAFT_MONTHLY_RATE);
        odSummary.put("dailyRate", dailyRate);
        odSummary.put("accruedInterest", accruedInterest);
        odSummary.put("accruedIof", accruedIof);
        odSummary.put("totalAccruedCharges", accruedInterest.add(accruedIof));
        odSummary.put("nextChargeDate", nextChargeDate.toString());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("balance", balance);
        out.put("blockedBalance", acc.blockedBalance != null ? acc.blockedBalance : BigDecimal.ZERO);
        out.put("overdraft", odSummary);
        out.put("futureEntries", futureEntries);
        out.put("futureCreditsTotal", futureCreditsTotal);
        out.put("futureDebitsTotal", futureDebitsTotal);
        out.put("projectedBalance", balance.add(futureCreditsTotal).subtract(futureDebitsTotal));
        return Response.ok(out).build();
    }

    /** Backoffice: adiciona lançamento futuro (ex.: Salário futuro, Tarifa, Bônus) para aparecer em tempo real no extrato. */
    @POST
    @Path("/sandbox/scheduled")
    @Transactional
    @RolesAllowed("USER")
    public Response createScheduled(CreateScheduledRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        if (req == null || req.description() == null || req.description().isBlank() || req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            return Response.status(400).entity(Map.of("message", "Informe descrição e valor maior que zero.")).build();
        }
        ScheduledEntry entry = new ScheduledEntry();
        entry.accountId = accountId;
        entry.type = "CREDIT".equalsIgnoreCase(req.type()) ? "CREDIT" : "DEBIT";
        entry.category = (req.category() != null && !req.category().isBlank()) ? req.category().trim().toUpperCase(Locale.ROOT)
            : ("CREDIT".equals(entry.type) ? "SALARIO" : "TARIFA");
        entry.description = req.description().trim();
        entry.amount = req.amount().setScale(2, RoundingMode.HALF_UP);
        entry.expectedDate = (req.expectedDate() != null && req.expectedDate().matches("\\d{4}-\\d{2}-\\d{2}"))
            ? LocalDate.parse(req.expectedDate()) : LocalDate.now().plusDays(5);
        entry.status = "SCHEDULED";
        entry.persist();
        return Response.status(201).entity(entry).build();
    }

    /** Backoffice: liquida um lançamento futuro agendado na conta imediatamente. */
    @POST
    @Path("/sandbox/scheduled/{id}/settle")
    @Transactional
    @RolesAllowed("USER")
    public Response settleScheduled(@PathParam("id") UUID id) {
        UUID accountId = UUID.fromString(jwt.getName());
        ScheduledEntry entry = ScheduledEntry.findById(id);
        if (entry == null || !entry.accountId.equals(accountId) || !"SCHEDULED".equals(entry.status)) {
            return Response.status(404).entity(Map.of("message", "Lançamento futuro não encontrado.")).build();
        }
        Account acc = Account.findById(accountId);
        if (acc == null) return Response.status(404).build();

        normalizeAccountOverdraftBalance(acc);
        if ("CREDIT".equals(entry.type)) {
            acc.balance = acc.balance.add(entry.amount);
        } else {
            acc.balance = acc.balance.subtract(entry.amount);
        }
        acc.overdraftUsed = acc.balance.compareTo(BigDecimal.ZERO) < 0 ? acc.balance.negate() : BigDecimal.ZERO;
        acc.persist();
        touchOverdraftUsage(accountId, acc.balance);

        entry.status = "SETTLED";
        entry.persist();

        Transaction tx = new Transaction(accountId, entry.amount, entry.type, "SCH-" + UUID.randomUUID());
        tx.status = "COMPLETED";
        tx.infoPagador = entry.description;
        tx.persist();

        return Response.ok(Map.of("message", "Lançamento efetivado na conta.", "newBalance", acc.balance)).build();
    }

    /** Backoffice: simula dias adicionais de uso do Cheque Especial para testar evolução de juros/IOF no extrato. */
    @POST
    @Path("/sandbox/overdraft-days")
    @Transactional
    @RolesAllowed("USER")
    public Response simulateOverdraftDays(SimulateOverdraftDaysRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        int extra = req != null && req.extraDays() != null ? Math.max(0, Math.min(req.extraDays(), 90)) : 0;
        OverdraftTracker tr = OverdraftTracker.find("accountId", accountId).firstResult();
        if (tr == null) {
            tr = new OverdraftTracker();
            tr.accountId = accountId;
            tr.startedDate = LocalDate.now();
        }
        tr.simulatedExtraDays = extra;
        tr.persist();
        return Response.ok(Map.of("extraDays", extra, "message", "Simulação de " + (extra + 1) + " dia(s) de uso do Cheque Especial aplicada no extrato.")).build();
    }

    private String maskCpfSafe(String encryptedCpf) {
        if (encryptedCpf == null || encryptedCpf.isBlank()) return "***.***.***-**";
        String plain = encryptedCpf;
        try {
            plain = cryptoUtils.decrypt(encryptedCpf);
        } catch (Exception ignored) {}
        String d = plain.replaceAll("\\D", "");
        if (d.length() != 11) return "***.***.***-**";
        return "***." + d.substring(3, 6) + "." + d.substring(6, 9) + "-**";
    }

    private String formatAccountNum(UUID accountId) {
        CustomerProfile prof = CustomerProfile.find("accountId", accountId).firstResult();
        if (prof != null && prof.accountNumber != null && !prof.accountNumber.isBlank()) {
            return prof.accountNumber;
        }
        long raw = Math.abs(accountId.getMostSignificantBits() ^ accountId.getLeastSignificantBits());
        long base = 100000L + (raw % 899999L);
        String digits = String.valueOf(base);
        int sum = 0, weight = 2;
        for (int i = digits.length() - 1; i >= 0; i--) {
            sum += (digits.charAt(i) - '0') * weight;
            weight = weight == 9 ? 2 : weight + 1;
        }
        int mod = sum % 11;
        int dv = (mod == 0 || mod == 1) ? 0 : (11 - mod);
        return digits + "-" + dv;
    }

    private String resolveBranch(UUID accountId) {
        CustomerProfile prof = CustomerProfile.find("accountId", accountId).firstResult();
        return (prof != null && prof.branchNumber != null && !prof.branchNumber.isBlank()) ? prof.branchNumber : "0001";
    }

    private String resolveFirstPixKey(UUID accountId, String preferredType) {
        List<PixKey> keys = PixKey.list("accountId", accountId);
        if (keys.isEmpty()) return null;
        PixKey chosen = keys.get(0);
        if (preferredType != null && !preferredType.isBlank()) {
            for (PixKey k : keys) {
                if (k.keyType != null && k.keyType.name().equalsIgnoreCase(preferredType)) {
                    chosen = k;
                    break;
                }
            }
        }
        try {
            return cryptoUtils.decrypt(chosen.keyValue);
        } catch (Exception e) {
            return chosen.keyValue;
        }
    }

    /**
     * Comprovante detalhado completo (/extract/[id]):
     * Retorna sempre Quem Enviou (nome, banco, CPF, agência e conta) e Quem Recebeu
     * (nome, banco, CPF, chave Pix ou agência e conta).
     */
    @GET
    @Path("/receipt/{txId}")
    @RolesAllowed("USER")
    public Response getTransactionReceipt(@PathParam("txId") UUID txId) {
        UUID accountId = UUID.fromString(jwt.getName());
        Transaction tx = Transaction.findById(txId);
        if (tx == null || !tx.accountId.equals(accountId)) {
            return Response.status(404).entity(Map.of("message", "Comprovante não encontrado.")).build();
        }

        Account ownerAcc = Account.findById(accountId);
        if (ownerAcc == null) return Response.status(404).build();

        boolean isCredit = "CREDIT".equalsIgnoreCase(tx.type);
        String rawInfo = tx.infoPagador != null ? tx.infoPagador : "";
        // Remove qualquer menção a Cheque Especial / Adiantamento a Depositante do comprovante (inclusive registros anteriores)
        String info = rawInfo
            .replaceAll("\\s*·\\s*Cheque Especial utilizado", "")
            .replaceAll("\\s*\\(Cheque Especial automático:[^)]*\\)", "")
            .replaceAll("\\s*·\\s*Adiantamento a Depositante\\s*\\([^)]*\\)", "")
            .trim();
        String infoLower = info.toLowerCase(Locale.ROOT);

        boolean isPixKeyTransfer = tx.endToEndId != null && !tx.endToEndId.isBlank();
        boolean isTed = infoLower.contains("ted");
        boolean isPixByAccount = infoLower.contains("agência e conta") || infoLower.contains("agencia e conta");
        boolean isCardInvoice = infoLower.contains("fatura de cartão") || infoLower.contains("fatura de cartao");
        boolean isPixCredit = infoLower.contains("pix no crédito") || infoLower.contains("pix no credito");

        String railLabel;
        if (isPixCredit) railLabel = "Pix no Crédito";
        else if (isTed) railLabel = isCredit ? "TED recebida" : "TED enviada";
        else if (isPixByAccount) railLabel = "Pix por Agência e Conta";
        else if (isPixKeyTransfer) railLabel = isCredit ? "Pix recebido" : "Pix enviado";
        else if (isCardInvoice) railLabel = "Pagamento de Fatura";
        else railLabel = isCredit ? "Crédito em Conta" : "Débito em Conta";

        // Dados completos do titular logado
        Map<String, Object> ownerParty = new LinkedHashMap<>();
        ownerParty.put("name", ownerAcc.ownerName);
        ownerParty.put("bank", "999 - Banco Samsung Brasil S.A.");
        ownerParty.put("documentMasked", maskCpfSafe(ownerAcc.documentCpf));
        ownerParty.put("branch", resolveBranch(ownerAcc.id));
        ownerParty.put("accountNumber", formatAccountNum(ownerAcc.id));

        // Tenta localizar a contraparte real no banco pelo endToEndId (Pix interno)
        Account counterpartAcc = null;
        if (isPixKeyTransfer) {
            String oppositeType = isCredit ? "DEBIT" : "CREDIT";
            Transaction peerTx = Transaction.find("endToEndId = ?1 and type = ?2", tx.endToEndId, oppositeType).firstResult();
            if (peerTx != null && peerTx.accountId != null) {
                counterpartAcc = Account.findById(peerTx.accountId);
            }
        }

        // Monta os dados da contraparte (Pix interno ou TED/Agência-Conta parseados)
        Map<String, Object> counterpartParty = new LinkedHashMap<>();
        if (counterpartAcc != null) {
            counterpartParty.put("name", counterpartAcc.ownerName);
            counterpartParty.put("bank", "999 - Banco Samsung Brasil S.A.");
            counterpartParty.put("documentMasked", maskCpfSafe(counterpartAcc.documentCpf));
            counterpartParty.put("branch", resolveBranch(counterpartAcc.id));
            counterpartParty.put("accountNumber", formatAccountNum(counterpartAcc.id));
            String cpPixKey = resolveFirstPixKey(counterpartAcc.id, tx.pixKeyType);
            if (cpPixKey != null && !cpPixKey.isBlank()) {
                counterpartParty.put("pixKey", cpPixKey);
                counterpartParty.put("pixKeyType", tx.pixKeyType != null ? tx.pixKeyType : "PIX");
            }
        } else {
            // Extrai dados de TED / Pix por Agência e Conta ou Pix externo
            String cpName = tx.counterpartyName != null && !tx.counterpartyName.isBlank() ? tx.counterpartyName : null;
            if (cpName == null) {
                Matcher mFav = Pattern.compile("Favorecido:\\s*([^·]+)").matcher(info);
                if (mFav.find()) cpName = mFav.group(1).trim();
            }
            String cpBank = "999 - Banco Samsung Brasil S.A.";
            Matcher mBank = Pattern.compile("(\\d{3}\\s*-\\s*[^·]+)").matcher(info);
            if (mBank.find()) cpBank = mBank.group(1).trim();

            String cpBranch = tx.counterpartyBranch;
            if (cpBranch == null || cpBranch.isBlank()) {
                Matcher mAg = Pattern.compile("Ag\\.\\s*([0-9A-Za-z-]+)").matcher(info);
                if (mAg.find()) cpBranch = mAg.group(1).trim();
            }
            String cpAcc = tx.counterpartyAccount;
            if (cpAcc == null || cpAcc.isBlank()) {
                Matcher mCc = Pattern.compile("Cc\\.\\s*([0-9A-Za-z-]+)").matcher(info);
                if (mCc.find()) cpAcc = mCc.group(1).trim();
            }

            counterpartParty.put("name", cpName != null ? cpName : (isCardInvoice ? "999 - Banco Samsung Cartões" : "Instituição / Favorecido"));
            counterpartParty.put("bank", cpBank);
            counterpartParty.put("documentMasked", tx.counterpartyDocumentMasked);
            counterpartParty.put("branch", cpBranch);
            counterpartParty.put("accountNumber", cpAcc);
            counterpartParty.put("pixKey", null);
        }

        // Se for Pix recebido pelo titular, inclui a chave Pix do próprio titular no recebedor
        if (isCredit && isPixKeyTransfer) {
            String myKey = resolveFirstPixKey(ownerAcc.id, tx.pixKeyType);
            if (myKey != null && !myKey.isBlank()) {
                ownerParty.put("pixKey", myKey);
                ownerParty.put("pixKeyType", tx.pixKeyType != null ? tx.pixKeyType : "PIX");
            }
        }

        Map<String, Object> sender = isCredit ? counterpartParty : ownerParty;
        Map<String, Object> recipient = isCredit ? ownerParty : counterpartParty;

        boolean hasDispute = DisputeCase.count("accountId = ?1 and referenceId = ?2", accountId, tx.id) > 0;
        boolean canDisputePix = (isPixKeyTransfer || isPixByAccount) && !hasDispute;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", tx.id);
        out.put("type", tx.type);
        out.put("status", tx.status != null ? tx.status : "COMPLETED");
        out.put("amount", tx.amount);
        out.put("createdAt", tx.createdAt);
        out.put("railLabel", railLabel);
        out.put("isPixKeyTransfer", isPixKeyTransfer && !isPixByAccount && !isTed);
        out.put("isAccountTransfer", isPixByAccount || isTed);
        out.put("endToEndId", tx.endToEndId);
        out.put("txid", tx.txid);
        out.put("description", info);
        out.put("sender", sender);
        out.put("recipient", recipient);
        out.put("hasDispute", hasDispute);
        out.put("canDisputePix", canDisputePix);
        return Response.ok(out).build();
    }

}
