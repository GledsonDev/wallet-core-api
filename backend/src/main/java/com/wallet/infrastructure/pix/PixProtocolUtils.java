package com.wallet.infrastructure.pix;

import com.wallet.domain.PixKey;
import com.wallet.infrastructure.config.InstitutionConfig;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

@ApplicationScoped
public class PixProtocolUtils {

    private static final String ALPHANUM = "abcdefghijklmnopqrstuvwxyz0123456789";
    private static final DateTimeFormatter E2E_TS_FMT =
        DateTimeFormatter.ofPattern("yyyyMMddHHmm").withZone(ZoneOffset.UTC);
    private static final BigInteger ACCOUNT_MOD = BigInteger.valueOf(1_000_000_000L);
    private final SecureRandom random = new SecureRandom();

    @Inject
    InstitutionConfig institutionConfig;

    /** Gera EndToEndId de 32 chars: E + ISPB(8) + yyyyMMddHHmm(12) + random(11) */
    public String generateEndToEndId() {
        String ispb = institutionConfig.ispb;
        String ts = E2E_TS_FMT.format(Instant.now());
        StringBuilder suffix = new StringBuilder(11);
        for (int i = 0; i < 11; i++) {
            suffix.append(ALPHANUM.charAt(random.nextInt(ALPHANUM.length())));
        }
        return "E" + ispb + ts + suffix;
    }

    /** Gera txid alfanumérico de 32 chars (dentro do intervalo 26–35 do BACEN) */
    public String generateTxid() {
        StringBuilder sb = new StringBuilder(32);
        for (int i = 0; i < 32; i++) {
            sb.append(ALPHANUM.charAt(random.nextInt(ALPHANUM.length())));
        }
        return sb.toString();
    }

    /** Sanitiza txid estático: até 25 chars [A-Za-z0-9] ou "***" */
    public String sanitizeStaticTxid(String raw) {
        if (raw == null || raw.isBlank()) {
            return "***";
        }
        String normalized = Normalizer.normalize(raw.trim(), Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .replaceAll("[^A-Za-z0-9]", "");
        if (normalized.isEmpty()) {
            return "***";
        }
        return normalized.length() > 25 ? normalized.substring(0, 25) : normalized;
    }

    /** Gera número de conta determinístico de 9 dígitos a partir do UUID */
    public String formatAccountNumber(UUID accountId) {
        if (accountId == null) {
            return "000000000";
        }
        ByteBuffer buffer = ByteBuffer.allocate(8);
        buffer.putLong(accountId.getLeastSignificantBits());
        BigInteger unsigned = new BigInteger(1, buffer.array());
        long value = unsigned.mod(ACCOUNT_MOD).longValue();
        return String.format("%09d", value);
    }

    /** Mascara CPF conforme padrão visual LGPD: ***.456.789-** */
    public String maskCpf(String rawCpf) {
        if (rawCpf == null) return "***.***.***-**";
        String d = rawCpf.replaceAll("\\D", "");
        if (d.length() != 11) return "***.***.***-**";
        return "***." + d.substring(3, 6) + "." + d.substring(6, 9) + "-**";
    }

    /** Mascara CNPJ numérico: **.845.900/0001-** */
    public String maskCnpj(String rawCnpj) {
        if (rawCnpj == null) return "**.***.***/****-**";
        String d = rawCnpj.replaceAll("\\D", "");
        if (d.length() != 14) return "**.***.***/****-**";
        return "**." + d.substring(2, 5) + "." + d.substring(5, 8) + "/" + d.substring(8, 12) + "-**";
    }

    public String maskDocument(String rawDoc) {
        if (rawDoc == null) return "***.***.***-**";
        String d = rawDoc.replaceAll("\\D", "");
        if (d.length() == 14) return maskCnpj(d);
        return maskCpf(d);
    }

    public String toDictKeyType(PixKey.KeyType type) {
        if (type == null) return "EVP";
        return type == PixKey.KeyType.RANDOM ? "EVP" : type.name();
    }

    public String sanitizeAsciiUpper(String input, int maxLen) {
        if (input == null || input.isBlank()) return "";
        String clean = Normalizer.normalize(input.trim(), Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .replaceAll("[^A-Za-z0-9 ]", "")
            .replaceAll("\\s+", " ")
            .trim()
            .toUpperCase(Locale.ROOT);
        return clean.length() > maxLen ? clean.substring(0, maxLen).trim() : clean;
    }

    public String normalizeKeyForLookup(String rawKey) {
        if (rawKey == null) return "";
        String trimmed = rawKey.trim();
        if (trimmed.contains("@")) {
            return trimmed.toLowerCase(Locale.ROOT);
        }
        if (trimmed.matches("\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}")) {
            return trimmed.replaceAll("\\D", "");
        }
        return trimmed.toLowerCase(Locale.ROOT);
    }

    public String computeHmacSha256(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Erro ao calcular assinatura HMAC-SHA256.", e);
        }
    }

    public boolean verifyHmacSha256(String payload, String signatureHeader, String secret) {
        if (payload == null || signatureHeader == null || signatureHeader.isBlank() || secret == null) {
            return false;
        }
        String cleanSig = signatureHeader.trim().toLowerCase(Locale.ROOT);
        if (cleanSig.startsWith("sha256=")) {
            cleanSig = cleanSig.substring(7);
        }
        String expected = computeHmacSha256(payload, secret);
        return MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8),
            cleanSig.getBytes(StandardCharsets.UTF_8)
        );
    }
}