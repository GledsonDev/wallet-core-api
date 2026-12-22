package com.wallet.infrastructure.security;

import com.wallet.domain.Account;
import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.mindrot.jbcrypt.BCrypt;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.UUID;

@ApplicationScoped
public class SecurityTokenService {

    private static final long STEP_SECONDS = 30L;

    @ConfigProperty(
        name = "wallet.security.stoken-master-secret",
        defaultValue = "sw-sandbox-stoken-master-secret-2026"
    )
    String masterSecret;

    public record STokenPayload(
        String token,
        long expiresInSeconds,
        long periodSeconds,
        long generatedAtEpoch
    ) {}

    public STokenPayload generateCurrentToken(UUID accountId) {
        long now = Instant.now().getEpochSecond();
        long counter = now / STEP_SECONDS;
        long remaining = STEP_SECONDS - (now % STEP_SECONDS);
        return new STokenPayload(computeOtp(accountId, counter), remaining, STEP_SECONDS, now);
    }

    public boolean verifySToken(UUID accountId, String provided) {
        if (provided == null) return false;
        String clean = provided.replaceAll("\\D", "");
        if (clean.length() != 6) return false;

        long counter = Instant.now().getEpochSecond() / STEP_SECONDS;
        String current = computeOtp(accountId, counter);
        String previous = computeOtp(accountId, counter - 1);
        byte[] givenBytes = clean.getBytes(StandardCharsets.UTF_8);

        return MessageDigest.isEqual(givenBytes, current.getBytes(StandardCharsets.UTF_8))
            || MessageDigest.isEqual(givenBytes, previous.getBytes(StandardCharsets.UTF_8));
    }

    public void requirePasswordAndSToken(UUID accountId, String rawPassword, String stoken) {
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }
        if (rawPassword == null || rawPassword.isBlank()
            || !BCrypt.checkpw(rawPassword, account.passwordHash)) {
            throw new IllegalArgumentException("Senha incorreta.");
        }
        if (!verifySToken(accountId, stoken)) {
            throw new IllegalArgumentException("Chave de segurança (SToken) inválida ou expirada.");
        }
    }

    private String computeOtp(UUID accountId, long counter) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(masterSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String message = accountId.toString() + ":" + counter;
            byte[] hash = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
            int offset = hash[hash.length - 1] & 0x0f;
            int binary = ((hash[offset] & 0x7f) << 24)
                | ((hash[offset + 1] & 0xff) << 16)
                | ((hash[offset + 2] & 0xff) << 8)
                | (hash[offset + 3] & 0xff);
            int code = binary % 1_000_000;
            return String.format("%06d", code);
        } catch (Exception e) {
            throw new IllegalStateException("Erro ao gerar SToken.", e);
        }
    }
}