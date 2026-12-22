package com.wallet.infrastructure.pix;

import com.wallet.application.PixBacenDTOs.BrCodeParseResponse;
import com.wallet.application.PixBacenDTOs.TlvField;
import com.wallet.infrastructure.config.InstitutionConfig;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@ApplicationScoped
public class BrCodeService {

    private static final String PIX_GUI = "br.gov.bcb.pix";
    private static final Map<String, String> TAG_LABELS = Map.ofEntries(
        Map.entry("00", "Payload Format Indicator"),
        Map.entry("01", "Point of Initiation Method"),
        Map.entry("26", "Merchant Account Info (Pix)"),
        Map.entry("26.00", "GUI"),
        Map.entry("26.01", "Chave Pix"),
        Map.entry("26.02", "Descrição"),
        Map.entry("26.25", "URL Cobrança Dinâmica"),
        Map.entry("52", "Merchant Category Code"),
        Map.entry("53", "Moeda (986 = BRL)"),
        Map.entry("54", "Valor"),
        Map.entry("58", "País"),
        Map.entry("59", "Nome do Recebedor"),
        Map.entry("60", "Cidade do Recebedor"),
        Map.entry("62", "Additional Data Field"),
        Map.entry("62.05", "Reference Label (txid)"),
        Map.entry("63", "CRC16-CCITT")
    );

    @Inject
    InstitutionConfig config;

    @Inject
    PixProtocolUtils pixUtils;

    public record GeneratedBrCode(String payload, String crc16, String location, String sanitizedTxid) {}

    /** Gera BR Code Estático (sem tag 01 conforme recomendação do BC) */
    public GeneratedBrCode generateStatic(String key, BigDecimal amount, String description, String txid) {
        if (key == null || key.isBlank()) {
            throw new IllegalArgumentException("Chave Pix obrigatória para gerar BR Code estático.");
        }
        String cleanKey = key.trim();
        String guiField = tlv("00", PIX_GUI);
        String keyField = tlv("01", cleanKey);

        int remaining = 99 - guiField.length() - keyField.length();
        if (remaining < 0) {
            throw new IllegalArgumentException("Chave Pix excede o limite EMV de 99 bytes no campo 26.");
        }

        String descField = "";
        if (description != null && !description.isBlank() && remaining >= 5) {
            String cleanDesc = sanitizeFreeText(description, remaining - 4);
            if (!cleanDesc.isEmpty()) {
                descField = tlv("02", cleanDesc);
            }
        }

        String merchantName = pixUtils.sanitizeAsciiUpper(config.shortName, 25);
        String merchantCity = pixUtils.sanitizeAsciiUpper(config.city, 15);
        String sanitizedTxid = pixUtils.sanitizeStaticTxid(txid);

        StringBuilder body = new StringBuilder();
        body.append(tlv("00", "01"));
        body.append(tlv("26", guiField + keyField + descField));
        body.append(tlv("52", "0000"));
        body.append(tlv("53", "986"));
        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0) {
            body.append(tlv("54", amount.setScale(2, RoundingMode.HALF_UP).toPlainString()));
        }
        body.append(tlv("58", config.countryCode));
        body.append(tlv("59", merchantName));
        body.append(tlv("60", merchantCity));
        body.append(tlv("62", tlv("05", sanitizedTxid)));
        body.append("6304");

        String crc = crc16Ccitt(body.toString());
        return new GeneratedBrCode(body + crc, crc, null, sanitizedTxid);
    }

    /**
     * Gera BR Code Dinâmico (tag 01=12, tag 26.25=URL, tag 62.05=***).
     * Nota: quando amount > 0 é informado, inclui a tag 54 para paridade visual com exemplos EMV;
     * em liquidação PSP real, o valor autoritativo reside no payload obtido pela URL da cobrança.
     */
    public GeneratedBrCode generateDynamic(String txid, BigDecimal amount) {
        if (txid == null || txid.length() < 26 || txid.length() > 35) {
            throw new IllegalArgumentException("O txid dinâmico deve conter entre 26 e 35 caracteres.");
        }
        String location = config.pixDomain + "/qr/v2/" + txid;
        String merchantInfo = tlv("00", PIX_GUI) + tlv("25", location);
        if (merchantInfo.length() > 99) {
            throw new IllegalArgumentException("URL dinâmica excede o limite EMV de 99 caracteres no campo 26.");
        }

        String merchantName = pixUtils.sanitizeAsciiUpper(config.shortName, 25);
        String merchantCity = pixUtils.sanitizeAsciiUpper(config.city, 15);

        StringBuilder body = new StringBuilder();
        body.append(tlv("00", "01"));
        body.append(tlv("01", "12"));
        body.append(tlv("26", merchantInfo));
        body.append(tlv("52", "0000"));
        body.append(tlv("53", "986"));
        if (amount != null && amount.compareTo(BigDecimal.ZERO) > 0) {
            body.append(tlv("54", amount.setScale(2, RoundingMode.HALF_UP).toPlainString()));
        }
        body.append(tlv("58", config.countryCode));
        body.append(tlv("59", merchantName));
        body.append(tlv("60", merchantCity));
        body.append(tlv("62", tlv("05", "***")));
        body.append("6304");

        String crc = crc16Ccitt(body.toString());
        return new GeneratedBrCode(body + crc, crc, location, txid);
    }

    public BrCodeParseResponse parseAndValidate(String raw) {
        List<String> errors = new ArrayList<>();
        List<TlvField> fields = new ArrayList<>();

        if (raw == null || raw.isBlank()) {
            return new BrCodeParseResponse(
                false, false, null, null, "UNKNOWN",
                null, null, null, null, null, null, null, null,
                List.of("Payload BR Code vazio."), fields
            );
        }

        String input = raw.trim();
        String expectedCrc = null;
        String receivedCrc = null;
        boolean crcValid = false;

        if (input.length() >= 8 && input.substring(input.length() - 8, input.length() - 4).equals("6304")) {
            String body = input.substring(0, input.length() - 4);
            receivedCrc = input.substring(input.length() - 4).toUpperCase(Locale.ROOT);
            expectedCrc = crc16Ccitt(body);
            crcValid = expectedCrc.equals(receivedCrc);
            if (!crcValid) {
                errors.add("CRC16 inválido: esperado " + expectedCrc + ", recebido " + receivedCrc + ".");
            }
        } else {
            errors.add("Campo final CRC16 (6304XXXX) ausente ou truncado.");
        }

        List<TlvField> root = parseTlvLevel(input, "", fields, errors);

        String gui = null, pixKey = null, dynamicUrl = null, description = null;
        String amount = null, merchantName = null, merchantCity = null, txid = null;
        String currency = null, country = null, poi = null;

        for (TlvField f : root) {
            switch (f.tag()) {
                case "01" -> poi = f.value();
                case "53" -> currency = f.value();
                case "54" -> amount = f.value();
                case "58" -> country = f.value();
                case "59" -> merchantName = f.value();
                case "60" -> merchantCity = f.value();
                case "26" -> {
                    for (TlvField sub : parseTlvLevel(f.value(), "26.", fields, errors)) {
                        switch (sub.tag()) {
                            case "00" -> gui = sub.value();
                            case "01" -> pixKey = sub.value();
                            case "02" -> description = sub.value();
                            case "25" -> dynamicUrl = sub.value();
                            default -> {}
                        }
                    }
                }
                case "62" -> {
                    for (TlvField sub : parseTlvLevel(f.value(), "62.", fields, errors)) {
                        if ("05".equals(sub.tag())) {
                            txid = sub.value();
                        }
                    }
                }
                default -> {}
            }
        }

        if (!PIX_GUI.equals(gui)) {
            errors.add("GUI Pix inválido (esperado 'br.gov.bcb.pix').");
        }
        if (!"986".equals(currency)) {
            errors.add("Moeda inválida (esperado '986' para BRL).");
        }
        if (!"BR".equals(country)) {
            errors.add("País inválido (esperado 'BR').");
        }
        if (merchantName == null || merchantName.isBlank()) {
            errors.add("Nome do recebedor (tag 59) ausente.");
        }
        if (merchantCity == null || merchantCity.isBlank()) {
            errors.add("Cidade do recebedor (tag 60) ausente.");
        }

        String type = dynamicUrl != null || "12".equals(poi)
            ? "DYNAMIC"
            : (pixKey != null ? "STATIC" : "UNKNOWN");

        boolean valid = crcValid && errors.isEmpty();
        return new BrCodeParseResponse(
            valid, crcValid, expectedCrc, receivedCrc, type,
            gui, pixKey, dynamicUrl, description, amount,
            merchantName, merchantCity, txid, errors, fields
        );
    }

    private List<TlvField> parseTlvLevel(String data, String prefix, List<TlvField> out, List<String> errors) {
        List<TlvField> current = new ArrayList<>();
        int i = 0;
        while (i < data.length()) {
            if (i + 4 > data.length()) {
                errors.add("Estrutura TLV truncada próximo à posição " + i + ".");
                break;
            }
            String tag = data.substring(i, i + 2);
            String lenStr = data.substring(i + 2, i + 4);
            int len;
            try {
                len = Integer.parseInt(lenStr);
            } catch (NumberFormatException ex) {
                errors.add("Tamanho TLV inválido na tag '" + prefix + tag + "': '" + lenStr + "'.");
                break;
            }
            if (i + 4 + len > data.length()) {
                errors.add("Tag '" + prefix + tag + "' declara tamanho " + len + ", mas o payload termina antes.");
                break;
            }
            String val = data.substring(i + 4, i + 4 + len);
            String label = TAG_LABELS.getOrDefault(prefix + tag, "Campo " + prefix + tag);
            TlvField field = new TlvField(tag, len, val, label);
            current.add(field);
            out.add(new TlvField(prefix + tag, len, val, label));
            i += 4 + len;
        }
        return current;
    }

    public String tlv(String tag, String value) {
        return tag + String.format("%02d", value.length()) + value;
    }

    public String crc16Ccitt(String payload) {
        int crc = 0xFFFF;
        for (byte b : payload.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                if ((crc & 0x8000) != 0) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return String.format("%04X", crc);
    }

    private String sanitizeFreeText(String input, int maxLen) {
        String clean = Normalizer.normalize(input.trim(), Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .replaceAll("[^A-Za-z0-9 .,#/-]", "")
            .trim();
        return clean.length() > maxLen ? clean.substring(0, maxLen).trim() : clean;
    }
}