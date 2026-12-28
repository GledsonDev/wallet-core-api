package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.domain.RewardPointEntry;
import com.wallet.domain.Transaction;
import com.wallet.domain.WalletPass;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;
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
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@SecurityScheme(
    securitySchemeName = "jwt",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
@SecurityRequirement(name = "jwt")
@Path("/api/v1/wallet")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Samsung Wallet Passes", description = "Transporte, cupons, fidelidade, CPF digital, cartões de embarque e Samsung Rewards")
public class WalletPassController {

    @Inject
    JsonWebToken jwt;

    @Inject
    CryptoUtils cryptoUtils;

    @Inject
    PixProtocolUtils pixUtils;

    public record CreatePassRequest(
        String category,
        String title,
        String provider,
        String codeValue,
        String subtitle,
        BigDecimal balanceOrPoints,
        String expiresAt,
        String accentColor
    ) {}

    public record RedeemRequest(String optionId) {}

    public record RewardOption(String id, String title, String description, int pointsCost) {}

    public record RewardsResponse(int points, List<RewardOption> options) {}

    private static final List<RewardOption> REWARD_OPTIONS = List.of(
        new RewardOption("CASHBACK_5", "Cashback R$ 5,00", "Crédito imediato no saldo da conta", 500),
        new RewardOption("CASHBACK_12", "Cashback R$ 12,00", "Crédito imediato com bônus de 20%", 1000),
        new RewardOption("COUPON_30", "Cupom R$ 30 Galaxy Store", "Adicionado na sua aba de Cupons", 2000)
    );

    @GET
    @Path("/passes")
    @RolesAllowed("USER")
    public Response listPasses(@QueryParam("category") String category) {
        UUID accountId = UUID.fromString(jwt.getName());
        List<WalletPass> passes;
        if (category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)) {
            WalletPass.PassCategory cat = WalletPass.PassCategory.valueOf(category.trim().toUpperCase(Locale.ROOT));
            passes = WalletPass.find("accountId = ?1 and category = ?2 order by createdAt desc", accountId, cat).list();
        } else {
            passes = WalletPass.find("accountId = ?1 order by createdAt desc", accountId).list();
        }
        // Nunca expõe codeValue cifrado de CPF Digital
        passes.forEach(p -> {
            if (p.category == WalletPass.PassCategory.DIGITAL_ID) {
                p.codeValue = null;
            }
        });
        return Response.ok(passes).build();
    }

    @POST
    @Path("/passes")
    @Transactional
    @RolesAllowed("USER")
    public Response createPass(CreatePassRequest req) {
        try {
            UUID accountId = UUID.fromString(jwt.getName());
            Account account = Account.findById(accountId);
            if (account == null || account.status != Account.AccountStatus.ACTIVE) {
                return Response.status(400).entity(Map.of("message", "Conta inválida ou inativa.")).build();
            }
            if (req == null || req.category() == null || req.category().isBlank()) {
                return Response.status(400).entity(Map.of("message", "Informe a categoria do passe.")).build();
            }

            WalletPass.PassCategory cat = WalletPass.PassCategory.valueOf(req.category().trim().toUpperCase(Locale.ROOT));
            WalletPass pass = new WalletPass();
            pass.accountId = accountId;
            pass.category = cat;
            pass.accentColor = (req.accentColor() != null && !req.accentColor().isBlank()) ? req.accentColor().trim() : "#1428A0";
            pass.subtitle = req.subtitle();
            pass.expiresAt = req.expiresAt();
            pass.balanceOrPoints = req.balanceOrPoints();

            if (cat == WalletPass.PassCategory.DIGITAL_ID) {
                String rawCpf = cryptoUtils.decrypt(account.documentCpf);
                pass.title = (req.title() != null && !req.title().isBlank()) ? req.title().trim() : "CPF Digital · " + account.ownerName;
                pass.provider = (req.provider() != null && !req.provider().isBlank()) ? req.provider().trim() : "Receita Federal (Sandbox)";
                pass.codeValue = account.documentCpf; // já cifrado com AES-256
                pass.displayCodeMasked = pixUtils.maskCpf(rawCpf);
                pass.accentColor = "#0D7A5F";
            } else {
                if (req.title() == null || req.title().isBlank()) {
                    return Response.status(400).entity(Map.of("message", "Informe o título do item.")).build();
                }
                pass.title = req.title().trim();
                pass.provider = req.provider() != null ? req.provider().trim() : "Samsung Wallet";
                String code = (req.codeValue() != null && !req.codeValue().isBlank())
                    ? req.codeValue().trim()
                    : UUID.randomUUID().toString().substring(0, 10).toUpperCase(Locale.ROOT);
                pass.codeValue = code;
                pass.displayCodeMasked = code;
            }

            pass.persist();
            new AuditLog(accountId, "WALLET_PASS_ADDED", cat.name() + " | " + pass.title).persist();

            if (pass.category == WalletPass.PassCategory.DIGITAL_ID) {
                pass.codeValue = null;
            }
            return Response.status(Response.Status.CREATED).entity(pass).build();
        } catch (IllegalArgumentException e) {
            return Response.status(400).entity(Map.of("message", "Categoria ou dados inválidos.")).build();
        }
    }

    @DELETE
    @Path("/passes/{passId}")
    @Transactional
    @RolesAllowed("USER")
    public Response deletePass(@PathParam("passId") UUID passId) {
        UUID accountId = UUID.fromString(jwt.getName());
        WalletPass pass = WalletPass.findById(passId);
        if (pass == null || !pass.accountId.equals(accountId)) {
            return Response.status(Response.Status.NOT_FOUND)
                .entity(Map.of("message", "Item não encontrado na carteira."))
                .build();
        }
        String label = pass.category.name() + " | " + pass.title;
        pass.delete();
        new AuditLog(accountId, "WALLET_PASS_REMOVED", label).persist();
        return Response.noContent().build();
    }

    @GET
    @Path("/rewards")
    @RolesAllowed("USER")
    public Response getRewards() {
        UUID accountId = UUID.fromString(jwt.getName());
        Account account = Account.findById(accountId);
        int pts = (account == null || account.rewardsPoints == null) ? 0 : account.rewardsPoints;
        return Response.ok(new RewardsResponse(pts, REWARD_OPTIONS)).build();
    }

    @POST
    @Path("/rewards/redeem")
    @Transactional
    @RolesAllowed("USER")
    public Response redeemPoints(RedeemRequest req) {
        UUID accountId = UUID.fromString(jwt.getName());
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            return Response.status(400).entity(Map.of("message", "Conta inválida.")).build();
        }

        String optionId = req != null && req.optionId() != null ? req.optionId().trim().toUpperCase(Locale.ROOT) : "";
        RewardOption opt = REWARD_OPTIONS.stream()
            .filter(o -> o.id().equals(optionId))
            .findFirst()
            .orElse(null);
        if (opt == null) {
            return Response.status(400).entity(Map.of("message", "Opção de resgate inválida.")).build();
        }

        int current = account.rewardsPoints == null ? 0 : account.rewardsPoints;
        if (current < opt.pointsCost()) {
            return Response.status(400).entity(Map.of("message", "Pontos Samsung Rewards insuficientes.")).build();
        }

        account.rewardsPoints = current - opt.pointsCost();

        if ("CASHBACK_5".equals(opt.id()) || "CASHBACK_12".equals(opt.id())) {
            BigDecimal cashback = "CASHBACK_5".equals(opt.id())
                ? new BigDecimal("5.00")
                : new BigDecimal("12.00");
            account.balance = account.balance.add(cashback);
            Transaction tx = new Transaction(accountId, cashback, "CREDIT", "RWD-" + UUID.randomUUID());
            tx.status = "COMPLETED";
            tx.infoPagador = "Resgate Samsung Rewards (" + opt.pointsCost() + " pts)";
            tx.persist();
        } else {
            WalletPass coupon = new WalletPass();
            coupon.accountId = accountId;
            coupon.category = WalletPass.PassCategory.COUPON;
            coupon.title = "Cupom R$ 30 Galaxy Store";
            coupon.provider = "Samsung Rewards";
            String code = "GLX-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
            coupon.codeValue = code;
            coupon.displayCodeMasked = code;
            coupon.subtitle = "Resgatado com 2.000 pts Samsung Rewards";
            coupon.expiresAt = "31/12/2027";
            coupon.accentColor = "#1428A0";
            coupon.persist();
        }

        account.persist();

        RewardPointEntry entry = new RewardPointEntry();
        entry.accountId = accountId;
        entry.sourceType = "REDEEM";
        entry.referenceId = opt.id();
        entry.description = "Resgate: " + opt.title();
        entry.points = -opt.pointsCost();
        entry.balanceAfter = account.rewardsPoints;
        entry.persist();

        new AuditLog(accountId, "REWARDS_REDEEMED", opt.title() + " (-" + opt.pointsCost() + " pts)").persist();

        return Response.ok(Map.of(
            "message", "Resgate realizado: " + opt.title(),
            "remainingPoints", account.rewardsPoints
        )).build();
    }

    @GET
    @Path("/rewards/statement")
    @RolesAllowed("USER")
    public Response getRewardsStatement() {
        UUID accountId = UUID.fromString(jwt.getName());
        List<RewardPointEntry> entries = RewardPointEntry.find(
            "accountId = ?1 order by createdAt desc",
            accountId
        ).page(0, 100).list();
        return Response.ok(entries).build();
    }

}