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
import java.util.concurrent.ConcurrentHashMap;

@ApplicationScoped
public class SecurityTokenService {

    private static final long STEP_SECONDS = 30L;
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCKOUT_SECONDS = 300L;

    @ConfigProperty(
        name = "wallet.security.stoken-master-secret",
        defaultValue = "sw-sandbox-stoken-master-secret-2026"
    )
    String masterSecret;

    private record StepState(long step, int nonce) {}
    private record LockState(int failures, long lockedUntilEpoch) {}

    private final ConcurrentHashMap<UUID, StepState> accountNonces = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Long> consumedTokens = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, LockState> failureStates = new ConcurrentHashMap<>();

    public record STokenPayload(
        String token,
        long expiresInSeconds,
        long periodSeconds,
        long generatedAtEpoch,
        int sequence,
        boolean singleUse
    ) {}

    public STokenPayload generateCurrentToken(UUID accountId) {
        long now = Instant.now().getEpochSecond();
        long step = now / STEP_SECONDS;
        long remaining = STEP_SECONDS - (now % STEP_SECONDS);

        StepState state = accountNonces.compute(accountId, (k, existing) -> {
            if (existing == null || existing.step() != step) {
                return new StepState(step, 0);
            }
            return existing;
        });

        String otp = computeOtp(accountId, step, state.nonce());
        return new STokenPayload(otp, remaining, STEP_SECONDS, now, state.nonce(), true);
    }

    /**
     * Validação estrita (30 segundos exatos + uso único):
     * - Sem tolerância para janela anterior: ao zerar os 30s, o código expira imediatamente.
     * - Ao validar, o código é consumido e a sequência avança, invalidando qualquer reutilização.
     */
    public void verifyAndConsumeSToken(UUID accountId, String provided) {
        long now = Instant.now().getEpochSecond();
        purgeExpiredConsumed(now);

        LockState lock = failureStates.get(accountId);
        if (lock != null && lock.lockedUntilEpoch() > now) {
            long waitSec = lock.lockedUntilEpoch() - now;
            throw new IllegalArgumentException(
                "SToken bloqueado temporariamente após tentativas inválidas. Tente novamente em " + waitSec + "s."
            );
        }

        if (provided == null) {
            registerFailure(accountId, now);
            throw new IllegalArgumentException("Informe o código SToken de 6 dígitos.");
        }
        String clean = provided.replaceAll("\\D", "");
        if (clean.length() != 6) {
            registerFailure(accountId, now);
            throw new IllegalArgumentException("O código SToken deve conter 6 dígitos.");
        }

        long step = now / STEP_SECONDS;
        String replayKey = accountId + ":" + step + ":" + clean;

        if (consumedTokens.containsKey(replayKey)) {
            throw new IllegalArgumentException(
                "Este código SToken já foi utilizado. Aguarde ou gere um novo código."
            );
        }

        synchronized (accountId.toString().intern()) {
            StepState currentState = accountNonces.compute(accountId, (k, existing) ->
                (existing == null || existing.step() != step) ? new StepState(step, 0) : existing
            );

            String expectedCurrent = computeOtp(accountId, step, currentState.nonce());
            boolean matched = MessageDigest.isEqual(
                clean.getBytes(StandardCharsets.UTF_8),
                expectedCurrent.getBytes(StandardCharsets.UTF_8)
            );

            if (!matched) {
                registerFailure(accountId, now);
                throw new IllegalArgumentException("Código SToken inválido ou expirado (validade estrita de 30 segundos).");
            }

            consumedTokens.put(replayKey, now + (STEP_SECONDS * 2));
            accountNonces.put(accountId, new StepState(step, currentState.nonce() + 1));
            failureStates.remove(accountId);
        }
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
        verifyAndConsumeSToken(accountId, stoken);
    }

    private void registerFailure(UUID accountId, long now) {
        failureStates.compute(accountId, (k, existing) -> {
            int nextCount = (existing == null || (existing.lockedUntilEpoch() > 0 && existing.lockedUntilEpoch() <= now))
                ? 1
                : existing.failures() + 1;
            long lockUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_SECONDS : 0L;
            return new LockState(nextCount, lockUntil);
        });
    }

    private void purgeExpiredConsumed(long now) {
        if (consumedTokens.size() < 200) return;
        consumedTokens.entrySet().removeIf(entry -> entry.getValue() < now);
    }

    private String computeOtp(UUID accountId, long step, int nonce) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(masterSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String message = accountId.toString() + ":" + step + ":" + nonce;
            byte[] hash = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
            int offset = hash[hash.length - 1] & 0x0f;
            int binary = ((hash[offset] & 0x7f) << 24)
                | ((hash[offset + 1] & 0xff) << 16)
                | ((hash[offset + 2] & 0xff) << 8)
                | (hash[offset + 3] & 0xff);
            return String.format("%06d", binary % 1_000_000);
        } catch (Exception e) {
            throw new IllegalStateException("Erro ao gerar SToken.", e);
        }
    }
}
