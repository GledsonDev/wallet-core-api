package com.wallet.modules.transfers;

import com.wallet.application.CardBillingService;
import com.wallet.domain.*;
import com.wallet.infrastructure.security.CryptoUtils;
import com.wallet.infrastructure.security.SecurityTokenService;
import com.wallet.modules.statement.StatementExtrasController;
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
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.*;

@SecurityRequirement(name = "jwt")
@Path("/api/v1/transfers")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Transfers", description = "Transferências Pix, Copia e Cola, Agência/Conta e TED via Conta Corrente, Cheque Especial, Adiantamento a Depositante ou Cartão de Crédito")
public class BankTransferController {

    private static final BigDecimal CREDIT_CARD_MONTHLY_RATE = new BigDecimal("0.0349"); // 3,49% a.m.
    private static final BigDecimal OVERDRAFT_MONTHLY_RATE = new BigDecimal("0.0799");   // 7,99% a.m. (teto CMN 8%)
    private static final BigDecimal OVERDRAFT_CET_MONTHLY = new BigDecimal("0.0865");
    private static final BigDecimal OVERDRAFT_CET_ANNUAL = new BigDecimal("1.7060");

    private static final BigDecimal AD_EMERGENCY_LIMIT = new BigDecimal("500.00");       // Adiantamento a Depositante
    private static final BigDecimal AD_FEE = new BigDecimal("49.90");                    // Tarifa Avaliação Emergencial
    private static final BigDecimal AD_MONTHLY_RATE = new BigDecimal("0.0800");          // 8,00% a.m.
    private static final BigDecimal AD_CET_MONTHLY = new BigDecimal("0.0945");
    private static final BigDecimal AD_CET_ANNUAL = new BigDecimal("1.9540");

    private static final BigDecimal IOF_FIXED_RATE = new BigDecimal("0.0038");           // 0,38% fixo
    private static final BigDecimal IOF_DAILY_RATE = new BigDecimal("0.000082");         // 0,0082% a.d.

    @Inject JsonWebToken jwt;
    @Inject SecurityTokenService stokenService;
    @Inject CryptoUtils cryptoUtils;
    @Inject CardBillingService billingService;

    public record PixLookupRequest(String key) {}

    public record TransferPreviewRequest(
        String rail,
        String destinationKey,
        BigDecimal amount,
        String fundingSource,
        UUID cardId,
        Integer installments
    ) {}

    public record ExecuteTransferRequest(
        String rail,
        String destinationKey,
        String bankCode,
        String bankName,
        String branch,
        String accountNumber,
        String recipientName,
        String recipientCpf,
        BigDecimal amount,
        String description,
        String fundingSource,
        UUID cardId,
        Integer installments,
        Boolean acceptSpecialCharges,
        String idempotencyKey,
        String password,
        String stoken
    ) {}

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

    private String maskCpf(String raw) {
        if (raw == null) return "***.***.***-**";
        String d = raw.replaceAll("\\D", "");
        if (d.length() != 11) return "***.***.***-**";
        return "***." + d.substring(3, 6) + "." + d.substring(6, 9) + "-**";
    }

    private String formatAccountNumber(UUID accountId) {
        long raw = Math.abs(accountId.getMostSignificantBits() ^ accountId.getLeastSignificantBits());
        long base = 100000L + (raw % 899999L);
        String digits = String.valueOf(base);
        int sum = 0;
        int weight = 2;
        for (int i = digits.length() - 1; i >= 0; i--) {
            sum += (digits.charAt(i) - '0') * weight;
            weight = weight == 9 ? 2 : weight + 1;
        }
        int mod = sum % 11;
        int dv = (mod == 0 || mod == 1) ? 0 : (11 - mod);
        return digits + "-" + dv;
    }

    private String generateEndToEndId() {
        String ts = DateTimeFormatter.ofPattern("yyyyMMddHHmm").format(java.time.LocalDateTime.now());
        String rand = UUID.randomUUID().toString().replace("-", "").substring(0, 11).toUpperCase(Locale.ROOT);
        return "E99845900" + ts + rand;
    }

    private String safeDecrypt(String val) {
        if (val == null) return "";
        try {
            return cryptoUtils.decrypt(val);
        } catch (Exception e) {
            return val;
        }
    }

    private String normalizeKey(String raw) {
        if (raw == null) return "";
        String t = raw.trim();
        if (t.contains("@")) return t.toLowerCase(Locale.ROOT);
        if (t.matches("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")) {
            return t.toLowerCase(Locale.ROOT);
        }
        String digits = t.replaceAll("\\D", "");
        if (digits.length() == 11 || digits.length() == 13) return digits;
        return t.toLowerCase(Locale.ROOT);
    }

    private PixKey findPixKey(String rawInput) {
        if (rawInput == null || rawInput.isBlank()) return null;
        String normInput = normalizeKey(rawInput);
        String rawTrim = rawInput.trim().toLowerCase(Locale.ROOT);

        List<PixKey> all = PixKey.listAll();
        for (PixKey pk : all) {
            String plain = safeDecrypt(pk.keyValue);
            if (plain.isBlank()) continue;
            if (plain.trim().equalsIgnoreCase(rawTrim) || normalizeKey(plain).equals(normInput)) {
                return pk;
            }
            // Compara celular com ou sem +55
            String dPlain = plain.replaceAll("\\D", "");
            String dInput = rawInput.replaceAll("\\D", "");
            if (!dPlain.isBlank() && !dInput.isBlank()) {
                if (dPlain.equals(dInput) || ("55" + dInput).equals(dPlain) || dInput.equals("55" + dPlain)) {
                    return pk;
                }
            }
        }
        return null;
    }

    private String extractLast4(String masked) {
        if (masked == null) return "0000";
        String d = masked.replaceAll("\\D", "");
        return d.length() >= 4 ? d.substring(d.length() - 4) : "0000";
    }

    /** Contexto de fontes de pagamento disponíveis (Conta, Cheque Especial, AD e Cartões de Crédito Banco Samsung). */
    @GET
    @Path("/context")
    @Transactional
    @RolesAllowed("USER")
    public Response getTransferContext() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account acc = Account.findById(accountId);
        if (acc == null) return Response.status(404).build();

        BigDecimal currentBal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        boolean odEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
        BigDecimal odLimit = odEnabled && acc.overdraftLimit != null ? acc.overdraftLimit : BigDecimal.ZERO;
        BigDecimal odUsed = currentBal.compareTo(BigDecimal.ZERO) < 0 ? currentBal.negate() : BigDecimal.ZERO;
        BigDecimal odAvail = odEnabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        List<Card> samsungCards = Card.list("accountId = ?1 and parentCardId is null and isExternal = false order by id asc", accountId);
        List<Map<String, Object>> creditCards = new ArrayList<>();
        for (Card c : samsungCards) {
            if (c.status != Card.CardStatus.ACTIVE) continue;
            if ("DEBIT".equalsIgnoreCase(c.cardFunction)) continue;
            if (c.dueDay == null || c.creditLimit == null || c.creditLimit.compareTo(BigDecimal.ZERO) <= 0) continue;

            BigDecimal used = c.usedLimit != null ? c.usedLimit : BigDecimal.ZERO;
            BigDecimal avail = c.creditLimit.subtract(used).max(BigDecimal.ZERO);
            Map<String, Object> cm = new LinkedHashMap<>();
            cm.put("id", c.id);
            cm.put("nickname", c.nickname != null && !c.nickname.isBlank() ? c.nickname : (c.brand + " " + c.tier));
            cm.put("brand", c.brand);
            cm.put("tier", c.tier);
            cm.put("cardNumberMasked", c.cardNumberMasked);
            cm.put("creditLimit", c.creditLimit);
            cm.put("availableLimit", avail);
            cm.put("dueDay", c.dueDay);
            creditCards.add(cm);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("balance", acc.balance != null ? acc.balance : BigDecimal.ZERO);
        out.put("overdraftEnabled", odEnabled);
        out.put("overdraftLimit", odLimit);
        out.put("overdraftUsed", odUsed);
        out.put("overdraftAvailable", odAvail);
        out.put("overdraftMonthlyRate", OVERDRAFT_MONTHLY_RATE);
        out.put("overdraftCetMonthly", OVERDRAFT_CET_MONTHLY);
        out.put("overdraftCetAnnual", OVERDRAFT_CET_ANNUAL);
        out.put("adEmergencyLimit", AD_EMERGENCY_LIMIT);
        out.put("adFee", AD_FEE);
        out.put("adMonthlyRate", AD_MONTHLY_RATE);
        out.put("adCetMonthly", AD_CET_MONTHLY);
        out.put("adCetAnnual", AD_CET_ANNUAL);
        out.put("creditCardMonthlyRate", CREDIT_CARD_MONTHLY_RATE);
        out.put("creditCards", creditCards);
        return Response.ok(out).build();
    }

    /** Consulta DICT pelo valor da chave Pix antes de confirmar — nunca transferir no escuro! */
    @POST
    @Path("/pix/lookup")
    @RolesAllowed("USER")
    public Response lookupPixRecipient(PixLookupRequest req) {
        UUID sourceAccountId = UUID.fromString(jwt.getName());
        if (req == null || req.key() == null || req.key().isBlank()) {
            return Response.status(400).entity(Map.of("message", "Informe a chave Pix para consultar o destinatário.")).build();
        }

        PixKey pixKey = findPixKey(req.key());
        if (pixKey == null) {
            return Response.status(404).entity(Map.of(
                "found", false,
                "message", "Chave Pix não encontrada no DICT. Confira os dados digitados."
            )).build();
        }

        Account dest = Account.findById(pixKey.accountId);
        if (dest == null || dest.status != Account.AccountStatus.ACTIVE) {
            return Response.status(400).entity(Map.of("message", "Conta de destino inativa ou bloqueada.")).build();
        }

        String cpfMasked = maskCpf(safeDecrypt(dest.documentCpf));
        boolean sameAccount = dest.id.equals(sourceAccountId);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("found", true);
        out.put("sameAccount", sameAccount);
        out.put("recipientName", dest.ownerName);
        out.put("documentMasked", cpfMasked);
        out.put("bankCode", "999");
        out.put("bankName", "Banco Samsung Brasil S.A.");
        out.put("ispb", "99845900");
        out.put("branch", "0001");
        out.put("accountNumber", formatAccountNumber(dest.id));
        out.put("keyType", pixKey.keyType != null ? pixKey.keyType.name() : "PIX");
        out.put("keyValue", req.key().trim());
        return Response.ok(out).build();
    }

    private Map<String, Object> calculateChargesPreview(
        Account acc,
        BigDecimal amount,
        String fundingSource,
        UUID cardId,
        int installments
    ) {
        Map<String, Object> res = new LinkedHashMap<>();
        BigDecimal rounded = amount.setScale(2, RoundingMode.HALF_UP);
        boolean isCredit = "CREDIT_CARD".equalsIgnoreCase(fundingSource);

        if (isCredit) {
            int n = Math.max(1, Math.min(installments, 12));
            Card card = cardId != null ? Card.findById(cardId) : null;
            if (card == null || !card.accountId.equals(acc.id) || Boolean.TRUE.equals(card.isExternal)) {
                throw new IllegalArgumentException("Selecione um cartão de crédito Banco Samsung válido.");
            }
            if (card.status != Card.CardStatus.ACTIVE || "DEBIT".equalsIgnoreCase(card.cardFunction)) {
                throw new IllegalArgumentException("Cartão selecionado indisponível para função crédito.");
            }
            if (card.dueDay == null || card.creditLimit == null) {
                throw new IllegalArgumentException("Configure o limite e vencimento do cartão selecionado.");
            }

            BigDecimal rate = CREDIT_CARD_MONTHLY_RATE;
            // IOF: 0,38% fixo + 0,0082% ao dia sobre o prazo médio da operação (máx 365 dias)
            int avgDays = Math.min(365, (int) Math.round(((n + 1) / 2.0) * 30.0));
            BigDecimal iofRate = IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(avgDays)));
            BigDecimal iofAmount = rounded.multiply(iofRate).setScale(2, RoundingMode.HALF_UP);

            BigDecimal baseForFinancing = rounded.add(iofAmount);
            BigDecimal installmentValue;
            BigDecimal totalPayable;
            if (n == 1) {
                BigDecimal interest1x = baseForFinancing.multiply(rate).setScale(2, RoundingMode.HALF_UP);
                totalPayable = baseForFinancing.add(interest1x);
                installmentValue = totalPayable;
            } else {
                MathContext mc = MathContext.DECIMAL128;
                BigDecimal onePlusI = BigDecimal.ONE.add(rate, mc);
                BigDecimal pow = onePlusI.pow(n, mc);
                installmentValue = baseForFinancing.multiply(rate.multiply(pow, mc), mc)
                    .divide(pow.subtract(BigDecimal.ONE, mc), 2, RoundingMode.HALF_UP);
                totalPayable = installmentValue.multiply(BigDecimal.valueOf(n)).setScale(2, RoundingMode.HALF_UP);
            }

            BigDecimal interestAmount = totalPayable.subtract(rounded).subtract(iofAmount).max(BigDecimal.ZERO);
            BigDecimal cetMonthly = rate.add(iofRate.divide(BigDecimal.valueOf(Math.max(1, n)), 4, RoundingMode.HALF_UP));
            double cetAnnualDouble = Math.pow(1.0 + cetMonthly.doubleValue(), 12.0) - 1.0;
            BigDecimal cetAnnual = BigDecimal.valueOf(cetAnnualDouble).setScale(4, RoundingMode.HALF_UP);

            BigDecimal used = card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO;
            BigDecimal avail = card.creditLimit.subtract(used).max(BigDecimal.ZERO);
            boolean canProceed = totalPayable.compareTo(avail) <= 0;

            res.put("fundingSource", "CREDIT_CARD");
            res.put("fundingMode", "CREDIT_CARD");
            res.put("canProceed", canProceed);
            res.put("warningLevel", "INFO");
            res.put("cardId", card.id);
            res.put("cardLabel", (card.nickname != null && !card.nickname.isBlank() ? card.nickname : (card.brand + " " + card.tier)) + " (" + card.cardNumberMasked + ")");
            res.put("availableLimit", avail);
            res.put("principalAmount", rounded);
            res.put("installments", n);
            res.put("installmentAmount", installmentValue);
            res.put("feeAmount", BigDecimal.ZERO);
            res.put("monthlyInterestRate", rate);
            res.put("interestAmount", interestAmount);
            res.put("iofAmount", iofAmount);
            res.put("cetMonthly", cetMonthly);
            res.put("cetAnnual", cetAnnual);
            res.put("totalAmount", totalPayable);
            res.put("requiresSpecialAcceptance", false);
            res.put("explanation", canProceed
                ? "O destinatário recebe " + rounded + " na hora e o valor total com juros e IOF será lançado em " + n + "x na fatura do cartão."
                : "Limite disponível insuficiente neste cartão (disponível: R$ " + avail + "; necessário com encargos: R$ " + totalPayable + ").");
            return res;
        }

        // CONTA CORRENTE: Saldo (pode já estar negativo!) / Cheque Especial / Adiantamento a Depositante (AD)
        BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        if (bal.compareTo(rounded) >= 0) {
            res.put("fundingSource", "CHECKING");
            res.put("fundingMode", "BALANCE_ONLY");
            res.put("canProceed", true);
            res.put("warningLevel", "NONE");
            res.put("principalAmount", rounded);
            res.put("fromBalance", rounded);
            res.put("overdraftCovered", BigDecimal.ZERO);
            res.put("adCovered", BigDecimal.ZERO);
            res.put("feeAmount", BigDecimal.ZERO);
            res.put("monthlyInterestRate", BigDecimal.ZERO);
            res.put("interestAmount", BigDecimal.ZERO);
            res.put("iofAmount", BigDecimal.ZERO);
            res.put("cetMonthly", BigDecimal.ZERO);
            res.put("cetAnnual", BigDecimal.ZERO);
            res.put("totalAmount", rounded);
            res.put("requiresSpecialAcceptance", false);
            res.put("explanation", "Debitado do saldo disponível em conta corrente, sem juros e sem tarifas.");
            return res;
        }

        BigDecimal shortfall = rounded.subtract(bal.max(BigDecimal.ZERO));
        BigDecimal currentBal = StatementExtrasController.normalizeAccountOverdraftBalance(acc);
        boolean odEnabled = Boolean.TRUE.equals(acc.overdraftEnabled);
        BigDecimal odLimit = odEnabled && acc.overdraftLimit != null ? acc.overdraftLimit : BigDecimal.ZERO;
        BigDecimal odUsed = currentBal.compareTo(BigDecimal.ZERO) < 0 ? currentBal.negate() : BigDecimal.ZERO;
        BigDecimal odAvail = odEnabled ? odLimit.subtract(odUsed).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        if (odEnabled && shortfall.compareTo(odAvail) <= 0) {
            BigDecimal estInt30 = shortfall.multiply(OVERDRAFT_MONTHLY_RATE).setScale(2, RoundingMode.HALF_UP);
            BigDecimal estIof30 = shortfall.multiply(IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(30)))).setScale(2, RoundingMode.HALF_UP);
            res.put("fundingSource", "CHECKING");
            res.put("fundingMode", "OVERDRAFT");
            res.put("canProceed", true);
            res.put("warningLevel", "WARNING");
            res.put("principalAmount", rounded);
            res.put("fromBalance", bal.max(BigDecimal.ZERO));
            res.put("overdraftCovered", shortfall);
            res.put("adCovered", BigDecimal.ZERO);
            res.put("feeAmount", BigDecimal.ZERO);
            res.put("monthlyInterestRate", OVERDRAFT_MONTHLY_RATE);
            res.put("interestAmount", estInt30);
            res.put("iofAmount", estIof30);
            res.put("cetMonthly", OVERDRAFT_CET_MONTHLY);
            res.put("cetAnnual", OVERDRAFT_CET_ANNUAL);
            res.put("totalAmount", rounded);
            res.put("requiresSpecialAcceptance", true);
            res.put("explanation", "Esta transferência utilizará R$ " + shortfall + " do seu Cheque Especial. "
                + "Juros de 7,99% a.m. (teto CMN), IOF de 0,38% + 0,0082% ao dia e CET estimado de 8,65% a.m. (170,60% a.a.). Tarifa de limite: R$ 0,00.");
            return res;
        }

        // Verifica Adiantamento a Depositante (cobertura emergencial de até R$ 500,00 além do saldo/Cheque Especial)
        BigDecimal excessBeyondOd = shortfall.subtract(odAvail).max(BigDecimal.ZERO);
        if (excessBeyondOd.compareTo(AD_EMERGENCY_LIMIT) <= 0 && (acc.daysOverdue == null || acc.daysOverdue == 0)) {
            BigDecimal totalCreditUsed = shortfall;
            BigDecimal estInt30 = totalCreditUsed.multiply(AD_MONTHLY_RATE).setScale(2, RoundingMode.HALF_UP);
            BigDecimal estIof30 = totalCreditUsed.multiply(IOF_FIXED_RATE.add(IOF_DAILY_RATE.multiply(BigDecimal.valueOf(30)))).setScale(2, RoundingMode.HALF_UP);

            res.put("fundingSource", "CHECKING");
            res.put("fundingMode", "ADIANTAMENTO_DEPOSITANTE");
            res.put("canProceed", true);
            res.put("warningLevel", "DANGER");
            res.put("principalAmount", rounded);
            res.put("fromBalance", bal.max(BigDecimal.ZERO));
            res.put("overdraftCovered", odAvail);
            res.put("adCovered", excessBeyondOd);
            res.put("feeAmount", AD_FEE);
            res.put("monthlyInterestRate", AD_MONTHLY_RATE);
            res.put("interestAmount", estInt30);
            res.put("iofAmount", estIof30);
            res.put("cetMonthly", AD_CET_MONTHLY);
            res.put("cetAnnual", AD_CET_ANNUAL);
            res.put("totalAmount", rounded.add(AD_FEE));
            res.put("requiresSpecialAcceptance", true);
            res.put("explanation", "Saldo insuficiente — esta operação acionará Adiantamento a Depositante (R$ " + excessBeyondOd + "). "
                + "Sujeito à tarifa de avaliação emergencial de crédito de R$ " + AD_FEE
                + ", juros de 8,00% a.m., IOF de 0,38% + 0,0082% ao dia e CET estimado de 9,45% a.m. (195,40% a.a.).");
            return res;
        }

        res.put("fundingSource", "CHECKING");
        res.put("fundingMode", "INSUFFICIENT");
        res.put("canProceed", false);
        res.put("warningLevel", "DANGER");
        res.put("principalAmount", rounded);
        res.put("fromBalance", bal.max(BigDecimal.ZERO));
        res.put("overdraftCovered", BigDecimal.ZERO);
        res.put("adCovered", BigDecimal.ZERO);
        res.put("feeAmount", BigDecimal.ZERO);
        res.put("monthlyInterestRate", BigDecimal.ZERO);
        res.put("interestAmount", BigDecimal.ZERO);
        res.put("iofAmount", BigDecimal.ZERO);
        res.put("cetMonthly", BigDecimal.ZERO);
        res.put("cetAnnual", BigDecimal.ZERO);
        res.put("totalAmount", rounded);
        res.put("requiresSpecialAcceptance", false);
        res.put("explanation", "Saldo insuficiente em conta corrente (disponível: R$ " + bal + "). Você pode optar por enviar usando o Cartão de Crédito.");
        return res;
    }

    /** Prévia transparente de custos, juros, IOF, CET e cobertura (Cheque Especial / AD / Cartão de Crédito). */
    @POST
    @Path("/preview")
    @Transactional
    @RolesAllowed("USER")
    public Response previewTransfer(TransferPreviewRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null || req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
                return Response.status(400).entity(Map.of("message", "Informe um valor maior que zero.")).build();
            }
            Account acc = Account.findById(accountId);
            if (acc == null) return Response.status(404).build();

            int n = req.installments() != null ? req.installments() : 1;
            return Response.ok(calculateChargesPreview(acc, req.amount(), req.fundingSource(), req.cardId(), n)).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    /** Executa Pix por Chave, Pix Copia e Cola, Pix Agência/Conta ou TED com origem Conta Corrente ou Cartão de Crédito. */
    @POST
    @Path("/execute")
    @Transactional
    @RolesAllowed("USER")
    public Response executeUnifiedTransfer(ExecuteTransferRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados da transferência.")).build();
            stokenService.requirePasswordAndSToken(accountId, req.password(), req.stoken());

            if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("O valor da transferência deve ser maior que zero.");
            }
            if (req.idempotencyKey() != null && !req.idempotencyKey().isBlank()) {
                Transaction dup = Transaction.find("idempotencyKey", req.idempotencyKey()).firstResult();
                if (dup != null) throw new IllegalArgumentException("Esta transferência já foi processada.");
            }

            Account sourceAcc = Account.findById(accountId);
            if (sourceAcc == null || sourceAcc.status != Account.AccountStatus.ACTIVE) {
                throw new IllegalArgumentException("Conta de origem inválida ou inativa.");
            }

            String rail = req.rail() == null ? "PIX" : req.rail().trim().toUpperCase(Locale.ROOT);
            boolean isPixRail = "PIX".equals(rail) || "PIX_COPY_PASTE".equals(rail);
            String funding = "CREDIT_CARD".equalsIgnoreCase(req.fundingSource()) ? "CREDIT_CARD" : "CHECKING";
            int nInstallments = req.installments() != null ? Math.max(1, Math.min(req.installments(), 12)) : 1;
            BigDecimal rounded = req.amount().setScale(2, RoundingMode.HALF_UP);

            // Resolve destino antes de debitar
            Account destAcc = null;
            PixKey pixKey = null;
            String recipientName;
            String destSummary;
            String endToEndId = null;

            if (isPixRail) {
                pixKey = findPixKey(req.destinationKey());
                if (pixKey == null) throw new IllegalArgumentException("Chave Pix de destino não encontrada no DICT.");
                if (pixKey.accountId.equals(accountId)) throw new IllegalArgumentException("Não é possível transferir para a própria conta.");
                destAcc = Account.findById(pixKey.accountId);
                if (destAcc == null || destAcc.status != Account.AccountStatus.ACTIVE) {
                    throw new IllegalArgumentException("Conta de destino inativa ou bloqueada.");
                }
                recipientName = destAcc.ownerName;
                destSummary = "999 - Banco Samsung Brasil S.A. · Chave: " + req.destinationKey().trim();
                endToEndId = generateEndToEndId();
            } else {
                if (req.branch() == null || req.branch().isBlank() || req.accountNumber() == null || req.accountNumber().isBlank()) {
                    throw new IllegalArgumentException("Informe agência e conta de destino.");
                }
                if (req.recipientName() == null || req.recipientName().isBlank()) {
                    throw new IllegalArgumentException("Informe o nome do favorecido.");
                }
                recipientName = req.recipientName().trim();
                String bank = (req.bankCode() != null && !req.bankCode().isBlank() ? req.bankCode().trim() : "999")
                    + " - " + (req.bankName() != null && !req.bankName().isBlank() ? req.bankName().trim() : "Instituição Destino");
                destSummary = bank + " · Ag. " + req.branch().trim() + " · Cc. " + req.accountNumber().trim();
            }

            Map<String, Object> preview = calculateChargesPreview(sourceAcc, rounded, funding, req.cardId(), nInstallments);
            if (!Boolean.TRUE.equals(preview.get("canProceed"))) {
                throw new IllegalArgumentException(String.valueOf(preview.get("explanation")));
            }
            if (Boolean.TRUE.equals(preview.get("requiresSpecialAcceptance")) && !Boolean.TRUE.equals(req.acceptSpecialCharges())) {
                throw new IllegalArgumentException("Confirme que está ciente das taxas, juros, IOF e CET da operação.");
            }

            String fundingMode = String.valueOf(preview.get("fundingMode"));
            BigDecimal totalCharged = (BigDecimal) preview.get("totalAmount");
            BigDecimal feeAmount = (BigDecimal) preview.get("feeAmount");
            BigDecimal interestAmount = (BigDecimal) preview.get("interestAmount");
            BigDecimal iofAmount = (BigDecimal) preview.get("iofAmount");
            BigDecimal installmentAmount = preview.get("installmentAmount") != null ? (BigDecimal) preview.get("installmentAmount") : totalCharged;

            String cleanDesc = (req.description() != null && !req.description().isBlank()) ? req.description().trim() : null;
            UUID txId;

            if ("CREDIT_CARD".equals(funding)) {
                Card card = Card.findById(req.cardId());
                if (card == null) throw new IllegalArgumentException("Cartão não encontrado.");

                // Lança o valor total (principal + IOF + juros) na fatura do cartão de crédito escolhido
                BigDecimal basePart = totalCharged.divide(BigDecimal.valueOf(nInstallments), 2, RoundingMode.DOWN);
                BigDecimal firstPart = basePart.add(totalCharged.subtract(basePart.multiply(BigDecimal.valueOf(nInstallments))));
                YearMonth startYm = billingService.currentOpenMonth(card.dueDay);
                String last4 = extractLast4(card.cardNumberMasked);

                CardPurchase purchase = new CardPurchase();
                purchase.accountId = accountId;
                purchase.cardId = card.id;
                purchase.cardLast4 = last4;
                purchase.cardLabel = card.nickname != null && !card.nickname.isBlank() ? card.nickname : "Cartão Físico";
                purchase.merchantName = ("TED".equals(rail) ? "TED no Crédito · " : "Pix no Crédito · ") + recipientName;
                purchase.category = "TRANSFERENCIA";
                purchase.channel = "ONLINE";
                purchase.totalAmount = totalCharged;
                purchase.installments = nInstallments;
                purchase.installmentAmount = basePart;
                purchase.firstInvoiceMonth = startYm.toString();
                purchase.pointsEarned = 0;
                purchase.status = "POSTED";
                purchase.createdAt = Instant.now();
                purchase.persist();

                for (int i = 1; i <= nInstallments; i++) {
                    CardInstallment inst = new CardInstallment();
                    inst.accountId = accountId;
                    inst.cardId = card.id;
                    inst.purchaseId = purchase.id;
                    inst.cardLast4 = last4;
                    inst.cardLabel = purchase.cardLabel;
                    inst.merchantName = purchase.merchantName;
                    inst.category = "TRANSFERENCIA";
                    inst.channel = "ONLINE";
                    inst.installmentNumber = i;
                    inst.totalInstallments = nInstallments;
                    inst.amount = (i == 1) ? firstPart : basePart;
                    inst.pointsEarned = 0;
                    inst.invoiceMonth = startYm.plusMonths(i - 1).toString();
                    inst.paid = false;
                    inst.createdAt = Instant.now();
                    inst.persist();
                }

                card.usedLimit = (card.usedLimit != null ? card.usedLimit : BigDecimal.ZERO).add(totalCharged);
                card.persist();

                // Registra lançamento informativo no extrato para comprovante
                Transaction debitTx = new Transaction(accountId, rounded, "DEBIT",
                    req.idempotencyKey() != null && !req.idempotencyKey().isBlank() ? req.idempotencyKey() : "CRTRF-" + UUID.randomUUID());
                debitTx.status = "COMPLETED";
                debitTx.endToEndId = endToEndId;
                debitTx.counterpartyName = recipientName;
                debitTx.infoPagador = ("TED".equals(rail) ? "TED no Crédito" : "Pix no Crédito")
                    + " · " + recipientName + " · Cartão Final " + last4
                    + " (" + nInstallments + "x de R$ " + installmentAmount + " · Total R$ " + totalCharged + ")"
                    + (cleanDesc != null ? " · " + cleanDesc : "");
                debitTx.persist();
                txId = debitTx.id;
            } else {
                // Conta Corrente: Saldo REAL (fica negativo ao usar Cheque Especial ou Adiantamento a Depositante!)
                BigDecimal bal = StatementExtrasController.normalizeAccountOverdraftBalance(sourceAcc);

                if ("BALANCE_ONLY".equals(fundingMode)) {
                    sourceAcc.balance = bal.subtract(rounded);
                } else if ("OVERDRAFT".equals(fundingMode)) {
                    sourceAcc.balance = bal.subtract(rounded);
                } else if ("ADIANTAMENTO_DEPOSITANTE".equals(fundingMode)) {
                    sourceAcc.balance = bal.subtract(rounded).subtract(AD_FEE);
                }
                sourceAcc.overdraftUsed = sourceAcc.balance.compareTo(BigDecimal.ZERO) < 0
                    ? sourceAcc.balance.negate()
                    : BigDecimal.ZERO;
                sourceAcc.persist();
                StatementExtrasController.touchOverdraftUsage(accountId, sourceAcc.balance);

                Transaction debitTx = new Transaction(accountId, rounded, "DEBIT",
                    req.idempotencyKey() != null && !req.idempotencyKey().isBlank() ? req.idempotencyKey() : rail + "-" + UUID.randomUUID());
                debitTx.status = "COMPLETED";
                debitTx.endToEndId = endToEndId;
                debitTx.counterpartyName = recipientName;
                if (destAcc != null) {
                    debitTx.counterpartyDocumentMasked = maskCpf(safeDecrypt(destAcc.documentCpf));
                    debitTx.counterpartyBranch = "0001";
                    debitTx.counterpartyAccount = formatAccountNumber(destAcc.id);
                    debitTx.pixKeyType = pixKey != null && pixKey.keyType != null ? pixKey.keyType.name() : null;
                }
                // O comprovante da transferência nunca expõe uso de Cheque Especial ou Adiantamento a Depositante
                debitTx.infoPagador = (isPixRail ? "Pix enviado para " + recipientName
                    : ("TED".equals(rail) ? "TED enviada" : "Pix por Agência e Conta") + " · " + recipientName + " · " + destSummary)
                    + (cleanDesc != null ? " · " + cleanDesc : "");
                debitTx.persist();
                txId = debitTx.id;

                if ("ADIANTAMENTO_DEPOSITANTE".equals(fundingMode)) {
                    Transaction feeTx = new Transaction(accountId, AD_FEE, "DEBIT", "ADFEE-" + UUID.randomUUID());
                    feeTx.status = "COMPLETED";
                    feeTx.infoPagador = "Tarifa Avaliação Emergencial de Crédito (Adiantamento a Depositante)";
                    feeTx.persist();
                }
            }

            // Credita destinatário imediatamente quando Pix interno + pontua +25 pts Samsung Rewards
            if (isPixRail && destAcc != null) {
                BigDecimal destBal = StatementExtrasController.normalizeAccountOverdraftBalance(destAcc);
                destAcc.balance = destBal.add(rounded);
                destAcc.overdraftUsed = destAcc.balance.compareTo(BigDecimal.ZERO) < 0
                    ? destAcc.balance.negate()
                    : BigDecimal.ZERO;
                destAcc.persist();
                StatementExtrasController.touchOverdraftUsage(destAcc.id, destAcc.balance);

                Transaction creditTx = new Transaction(
                    destAcc.id, rounded, "CREDIT",
                    "PIXCR-" + UUID.randomUUID()
                );
                creditTx.status = "COMPLETED";
                creditTx.endToEndId = endToEndId;
                creditTx.counterpartyName = sourceAcc.ownerName;
                creditTx.counterpartyDocumentMasked = maskCpf(safeDecrypt(sourceAcc.documentCpf));
                creditTx.counterpartyBranch = "0001";
                creditTx.counterpartyAccount = formatAccountNumber(sourceAcc.id);
                creditTx.infoPagador = "Pix recebido de " + sourceAcc.ownerName + (cleanDesc != null ? " · " + cleanDesc : "");
                creditTx.persist();

                sourceAcc.rewardsPoints = (sourceAcc.rewardsPoints == null ? 0 : sourceAcc.rewardsPoints) + 25;
                sourceAcc.persist();

                RewardPointEntry rewardEntry = new RewardPointEntry();
                rewardEntry.accountId = accountId;
                rewardEntry.sourceType = "PIX";
                rewardEntry.referenceId = endToEndId;
                rewardEntry.description = "Pix enviado para " + recipientName;
                rewardEntry.points = 25;
                rewardEntry.amountBrl = rounded;
                rewardEntry.balanceAfter = sourceAcc.rewardsPoints;
                rewardEntry.persist();
            }

            new AuditLog(accountId, "TRANSFER_EXECUTED",
                rail + " | " + fundingMode + " | R$ " + rounded + " | Dest: " + recipientName).persist();

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("transactionId", txId);
            out.put("rail", rail);
            out.put("fundingMode", fundingMode);
            out.put("amount", rounded);
            out.put("totalCharged", totalCharged);
            out.put("installments", "CREDIT_CARD".equals(funding) ? nInstallments : 1);
            out.put("installmentAmount", installmentAmount);
            out.put("feeAmount", feeAmount);
            out.put("interestAmount", interestAmount);
            out.put("iofAmount", iofAmount);
            out.put("cetMonthly", preview.get("cetMonthly"));
            out.put("cetAnnual", preview.get("cetAnnual"));
            Map<String, Object> senderInfo = new LinkedHashMap<>();
            senderInfo.put("name", sourceAcc.ownerName);
            senderInfo.put("bank", "999 - Banco Samsung Brasil S.A.");
            senderInfo.put("documentMasked", maskCpf(safeDecrypt(sourceAcc.documentCpf)));
            senderInfo.put("branch", "0001");
            senderInfo.put("accountNumber", formatAccountNumber(sourceAcc.id));

            Map<String, Object> recipientInfo = new LinkedHashMap<>();
            recipientInfo.put("name", recipientName);
            if (isPixRail && destAcc != null) {
                recipientInfo.put("bank", "999 - Banco Samsung Brasil S.A.");
                recipientInfo.put("documentMasked", maskCpf(safeDecrypt(destAcc.documentCpf)));
                recipientInfo.put("pixKey", req.destinationKey() != null ? req.destinationKey().trim() : null);
                recipientInfo.put("pixKeyType", pixKey != null && pixKey.keyType != null ? pixKey.keyType.name() : "PIX");
                recipientInfo.put("branch", "0001");
                recipientInfo.put("accountNumber", formatAccountNumber(destAcc.id));
            } else {
                String recBank = (req.bankCode() != null && !req.bankCode().isBlank() ? req.bankCode().trim() : "999")
                    + " - " + (req.bankName() != null && !req.bankName().isBlank() ? req.bankName().trim() : "Instituição Destino");
                recipientInfo.put("bank", recBank);
                recipientInfo.put("documentMasked", req.recipientCpf() != null && !req.recipientCpf().isBlank() ? req.recipientCpf().trim() : null);
                recipientInfo.put("pixKey", null);
                recipientInfo.put("branch", req.branch() != null ? req.branch().trim() : null);
                recipientInfo.put("accountNumber", req.accountNumber() != null ? req.accountNumber().trim() : null);
            }

            out.put("sender", senderInfo);
            out.put("recipient", recipientInfo);
            out.put("recipientName", recipientName);
            out.put("destinationSummary", destSummary);
            out.put("endToEndId", endToEndId);
            out.put("newBalance", sourceAcc.balance);
            out.put("message", isPixRail
                ? ("CREDIT_CARD".equals(funding) ? "Pix no Crédito enviado com sucesso!" : "Pix enviado com sucesso!")
                : ("TED".equals(rail) ? "TED enviada com sucesso!" : "Transferência enviada com sucesso!"));
            return Response.status(201).entity(out).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", e.getMessage())).build();
        }
    }

    /** Compatibilidade com endpoint anterior /api/v1/transfers/bank */
    @POST
    @Path("/bank")
    @Transactional
    @RolesAllowed("USER")
    public Response executeBankTransfer(BankTransferRequest req) {
        if (req == null) return Response.status(400).entity(Map.of("message", "Informe os dados da transferência.")).build();
        ExecuteTransferRequest mapped = new ExecuteTransferRequest(
            req.rail(), null, req.bankCode(), req.bankName(), req.branch(), req.accountNumber(),
            req.recipientName(), req.recipientCpf(), req.amount(), req.description(),
            "CHECKING", null, 1, true, null, req.password(), req.stoken()
        );
        return executeUnifiedTransfer(mapped);
    }
}
