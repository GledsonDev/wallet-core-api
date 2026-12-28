package com.wallet.modules.profile;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.domain.Card;
import com.wallet.infrastructure.security.CryptoUtils;
import com.wallet.infrastructure.security.SecurityTokenService;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.mindrot.jbcrypt.BCrypt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.*;

@ApplicationScoped
public class CustomerProfileService {

    public static final String BANK_CODE = "999";
    public static final String BANK_NAME = "Banco Samsung Brasil S.A.";
    public static final String DEFAULT_BRANCH = "0001";

    @Inject CryptoUtils cryptoUtils;
    @Inject SecurityTokenService stokenService;

    public record OnboardingRequest(
        String ownerName,
        String cpf,
        String birthDate,
        String email,
        String phone,
        String maritalStatus,
        String cep,
        String street,
        String addressNumber,
        String complement,
        String neighborhood,
        String city,
        String stateCode,
        String occupation,
        BigDecimal monthlyIncome,
        String educationLevel,
        String initialAssetType,
        String initialAssetDescription,
        BigDecimal initialAssetValue,
        Boolean scrAuthorized,
        Boolean sicorAuthorized,
        String password,
        String transactionPassword,
        String deviceFingerprint,
        String deviceName,
        String browser,
        String operatingSystem,
        String deviceType
    ) {}

    public record OnboardingResult(
        UUID accountId,
        String ownerName,
        String bankCode,
        String bankName,
        String branchNumber,
        String accountNumber,
        String message
    ) {}

    public record UpdateProfileRequest(
        String ownerName,
        String email,
        String phone,
        String birthDate,
        String maritalStatus,
        String cep,
        String street,
        String addressNumber,
        String complement,
        String neighborhood,
        String city,
        String stateCode,
        String occupation,
        BigDecimal monthlyIncome,
        String educationLevel
    ) {}

    public record AddAssetRequest(
        String assetType,
        String description,
        BigDecimal estimatedValue,
        String details
    ) {}

    public record AuthorizationUpdateRequest(
        Boolean scrAuthorized,
        Boolean sicorAuthorized
    ) {}

    public record RegisterDeviceRequest(
        String deviceFingerprint,
        String deviceName,
        String browser,
        String operatingSystem,
        String deviceType
    ) {}

    public record ChangeInternetPasswordRequest(
        String currentPassword,
        String newPassword,
        String stoken
    ) {}

    public record ChangeTransactionPasswordRequest(
        String currentTransactionPassword,
        String newTransactionPassword,
        String currentPassword,
        String stoken
    ) {}

    public record ChangeCardPinRequest(
        UUID cardId,
        String currentPin,
        String newPin,
        String currentPassword,
        String stoken
    ) {}

    public String formatAccountNumber(UUID accountId) {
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

    public String maskCpf(String rawCpf) {
        if (rawCpf == null) return "***.***.***-**";
        String d = rawCpf.replaceAll("\\D", "");
        if (d.length() != 11) return "***.***.***-**";
        return "***." + d.substring(3, 6) + "." + d.substring(6, 9) + "-**";
    }

    public boolean isValidCpf(String raw) {
        if (raw == null) return false;
        String d = raw.replaceAll("\\D", "");
        if (d.length() != 11 || d.chars().distinct().count() == 1) return false;
        int s1 = 0;
        for (int i = 0; i < 9; i++) s1 += (d.charAt(i) - '0') * (10 - i);
        int d1 = 11 - (s1 % 11);
        if (d1 >= 10) d1 = 0;
        if (d1 != (d.charAt(9) - '0')) return false;
        int s2 = 0;
        for (int i = 0; i < 10; i++) s2 += (d.charAt(i) - '0') * (11 - i);
        int d2 = 11 - (s2 % 11);
        if (d2 >= 10) d2 = 0;
        return d2 == (d.charAt(10) - '0');
    }

    private String composeFormattedAddress(String street, String num, String comp, String neigh, String city, String state, String cep) {
        List<String> parts = new ArrayList<>();
        if (street != null && !street.isBlank()) {
            String s = street.trim();
            if (num != null && !num.isBlank()) s += ", " + num.trim();
            if (comp != null && !comp.isBlank()) s += " (" + comp.trim() + ")";
            parts.add(s);
        }
        if (neigh != null && !neigh.isBlank()) parts.add(neigh.trim());
        if (city != null && !city.isBlank()) {
            parts.add(city.trim() + (state != null && !state.isBlank() ? " - " + state.trim().toUpperCase(Locale.ROOT) : ""));
        }
        if (cep != null && !cep.isBlank()) parts.add("CEP " + cep.trim());
        return String.join(" · ", parts);
    }


    // =========================================================================
    // POLÍTICA BANCÁRIA DE SENHAS (SEM SEQUÊNCIAS, REPETIÇÕES, NASCIMENTO OU CPF)
    // =========================================================================
    private boolean hasNumericSequence(String digits, int minLen) {
        if (digits == null || digits.length() < minLen) return false;
        int inc = 1, dec = 1;
        for (int i = 1; i < digits.length(); i++) {
            char prev = digits.charAt(i - 1);
            char curr = digits.charAt(i);
            if (Character.isDigit(prev) && Character.isDigit(curr)) {
                int diff = curr - prev;
                inc = (diff == 1) ? inc + 1 : 1;
                dec = (diff == -1) ? dec + 1 : 1;
                if (inc >= minLen || dec >= minLen) return true;
            } else {
                inc = 1;
                dec = 1;
            }
        }
        return false;
    }

    private boolean hasAlphaSequence(String lower, int minLen) {
        if (lower == null || lower.length() < minLen) return false;
        int inc = 1, dec = 1;
        for (int i = 1; i < lower.length(); i++) {
            char prev = lower.charAt(i - 1);
            char curr = lower.charAt(i);
            if (prev >= 'a' && prev <= 'z' && curr >= 'a' && curr <= 'z') {
                int diff = curr - prev;
                inc = (diff == 1) ? inc + 1 : 1;
                dec = (diff == -1) ? dec + 1 : 1;
                if (inc >= minLen || dec >= minLen) return true;
            } else {
                inc = 1;
                dec = 1;
            }
        }
        return false;
    }

    private boolean hasRepeatedRun(String s, int minRun) {
        if (s == null || s.length() < minRun) return false;
        int run = 1;
        for (int i = 1; i < s.length(); i++) {
            run = (s.charAt(i) == s.charAt(i - 1)) ? run + 1 : 1;
            if (run >= minRun) return true;
        }
        return false;
    }

    private boolean containsBirthDatePattern(String candidate, LocalDate birth) {
        if (candidate == null || birth == null) return false;
        String dd = String.format("%02d", birth.getDayOfMonth());
        String mm = String.format("%02d", birth.getMonthValue());
        String yyyy = String.valueOf(birth.getYear());
        String yy = yyyy.substring(2);
        List<String> forbidden = List.of(
            dd + mm + yyyy, dd + mm + yy, yyyy + mm + dd,
            dd + mm, mm + dd, mm + yyyy, yyyy, dd + yy, yy + mm + dd
        );
        for (String pat : forbidden) {
            if (pat.length() >= 4 && candidate.contains(pat)) return true;
        }
        return false;
    }

    private boolean containsCpfChunk(String candidate, String cleanCpf) {
        if (candidate == null || cleanCpf == null) return false;
        String cpfDigits = cleanCpf.replaceAll("\\D", "");
        if (cpfDigits.length() < 4) return false;
        for (int i = 0; i <= cpfDigits.length() - 4; i++) {
            if (candidate.contains(cpfDigits.substring(i, i + 4))) return true;
        }
        return false;
    }

    public void validateInternetPasswordPolicy(String rawPassword, String ownerName, String cleanCpf, LocalDate birth) {
        if (rawPassword == null || rawPassword.length() < 8) {
            throw new IllegalArgumentException("A senha do Internet Banking deve ter no mínimo 8 caracteres.");
        }
        boolean hasUpper = rawPassword.chars().anyMatch(Character::isUpperCase);
        boolean hasLower = rawPassword.chars().anyMatch(Character::isLowerCase);
        boolean hasDigit = rawPassword.chars().anyMatch(Character::isDigit);
        boolean hasSpecial = rawPassword.chars().anyMatch(c -> !Character.isLetterOrDigit(c));
        if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
            throw new IllegalArgumentException(
                "A senha do Internet Banking deve combinar letra maiúscula, minúscula, número e caractere especial."
            );
        }
        String lower = rawPassword.toLowerCase(Locale.ROOT);
        if (hasRepeatedRun(lower, 3) || hasNumericSequence(rawPassword, 4) || hasAlphaSequence(lower, 4)) {
            throw new IllegalArgumentException("Evite caracteres repetidos ou sequências óbvias (como 1234 ou abcd) na senha.");
        }
        for (String weak : List.of("senha", "password", "qwerty", "asdf", "samsung", "banco", "wallet", "admin")) {
            if (lower.contains(weak)) {
                throw new IllegalArgumentException("Não utilize palavras comuns ou o nome do banco na sua senha.");
            }
        }
        if (ownerName != null && !ownerName.isBlank()) {
            String first = ownerName.trim().split("\\s+")[0].toLowerCase(Locale.ROOT);
            if (first.length() >= 3 && lower.contains(first)) {
                throw new IllegalArgumentException("Não utilize seu próprio nome na senha de acesso.");
            }
        }
        if (containsBirthDatePattern(rawPassword, birth)) {
            throw new IllegalArgumentException("Não utilize sua data ou ano de nascimento na senha de acesso.");
        }
        if (containsCpfChunk(rawPassword, cleanCpf)) {
            throw new IllegalArgumentException("Não utilize trechos do seu CPF na senha de acesso.");
        }
    }

    public void validateTransactionPinPolicy(String rawPin, String cleanCpf, LocalDate birth) {
        String pin = rawPin == null ? "" : rawPin.replaceAll("\\D", "");
        if (pin.length() != 6) {
            throw new IllegalArgumentException("A senha de transações deve conter exatamente 6 dígitos numéricos.");
        }
        if (pin.chars().distinct().count() < 3 || hasRepeatedRun(pin, 3)) {
            throw new IllegalArgumentException("A senha de transações não pode ter dígitos repetidos em sequência (ex.: 111222).");
        }
        if (hasNumericSequence(pin, 3)) {
            throw new IllegalArgumentException("A senha de transações não pode conter sequências numéricas (ex.: 123, 321, 789).");
        }
        if (containsBirthDatePattern(pin, birth)) {
            throw new IllegalArgumentException("Não utilize sua data ou ano de nascimento na senha de transações.");
        }
        if (containsCpfChunk(pin, cleanCpf)) {
            throw new IllegalArgumentException("Não utilize trechos do seu CPF na senha de transações.");
        }
    }

    public void validateCardPinPolicy(String rawPin, String cleanCpf, LocalDate birth) {
        String pin = rawPin == null ? "" : rawPin.replaceAll("\\D", "");
        if (pin.length() != 4) {
            throw new IllegalArgumentException("A senha do cartão deve conter exatamente 4 dígitos numéricos.");
        }
        if (pin.chars().distinct().count() <= 1 || hasRepeatedRun(pin, 3)) {
            throw new IllegalArgumentException("A senha do cartão não pode conter dígitos repetidos (ex.: 0000 ou 1112).");
        }
        if (hasNumericSequence(pin, 3)) {
            throw new IllegalArgumentException("A senha do cartão não pode conter sequências numéricas (ex.: 1234, 4321, 2345).");
        }
        if (containsBirthDatePattern(pin, birth)) {
            throw new IllegalArgumentException("Não utilize sua data ou ano de nascimento na senha do cartão.");
        }
        if (containsCpfChunk(pin, cleanCpf)) {
            throw new IllegalArgumentException("Não utilize trechos do seu CPF na senha do cartão.");
        }
    }

    private String decryptAccountCpfSafe(Account acc) {
        try {
            return (acc != null && acc.documentCpf != null) ? cryptoUtils.decrypt(acc.documentCpf) : "";
        } catch (Exception e) {
            return "";
        }
    }

    @Transactional
    public OnboardingResult registerFullAccount(OnboardingRequest req) {
        if (req == null) throw new IllegalArgumentException("Preencha os dados para abertura de conta.");
        if (req.ownerName() == null || req.ownerName().trim().split("\\s+").length < 2) {
            throw new IllegalArgumentException("Informe seu nome completo.");
        }
        String cleanCpf = req.cpf() == null ? "" : req.cpf().replaceAll("\\D", "");
        if (!isValidCpf(cleanCpf)) {
            throw new IllegalArgumentException("CPF inválido. Confira os 11 dígitos informados.");
        }
        if (req.email() == null || !req.email().contains("@")) {
            throw new IllegalArgumentException("Informe um e-mail válido.");
        }
        if (req.phone() == null || req.phone().replaceAll("\\D", "").length() < 10) {
            throw new IllegalArgumentException("Informe um telefone celular válido com DDD.");
        }

        LocalDate birth = null;
        if (req.birthDate() != null && req.birthDate().matches("\\d{4}-\\d{2}-\\d{2}")) {
            birth = LocalDate.parse(req.birthDate());
            if (Period.between(birth, LocalDate.now()).getYears() < 18) {
                throw new IllegalArgumentException("A abertura de conta digital é permitida apenas para maiores de 18 anos.");
            }
        } else {
            throw new IllegalArgumentException("Informe sua data de nascimento.");
        }

        if (req.cep() == null || req.cep().replaceAll("\\D", "").length() < 8
            || req.street() == null || req.street().isBlank()
            || req.city() == null || req.city().isBlank()) {
            throw new IllegalArgumentException("Preencha seu endereço residencial completo (CEP, logradouro e cidade).");
        }
        if (req.occupation() == null || req.occupation().isBlank()) {
            throw new IllegalArgumentException("Informe sua profissão ou ocupação.");
        }
        if (req.monthlyIncome() == null || req.monthlyIncome().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Informe sua renda mensal estimada.");
        }
        validateInternetPasswordPolicy(req.password(), req.ownerName(), cleanCpf, birth);
        String txPin = req.transactionPassword() == null ? "" : req.transactionPassword().replaceAll("\\D", "");
        validateTransactionPinPolicy(txPin, cleanCpf, birth);

        // Verifica duplicidade de CPF com segurança
        List<Account> allAccounts = Account.listAll();
        for (Account existing : allAccounts) {
            if (existing.documentCpf != null) {
                try {
                    String dec = cryptoUtils.decrypt(existing.documentCpf);
                    if (cleanCpf.equals(dec.replaceAll("\\D", ""))) {
                        throw new IllegalArgumentException("Já existe uma conta cadastrada com este CPF.");
                    }
                } catch (IllegalArgumentException e) {
                    throw e;
                } catch (Exception ignored) {}
            }
        }

        String formattedAddr = composeFormattedAddress(
            req.street(), req.addressNumber(), req.complement(),
            req.neighborhood(), req.city(), req.stateCode(), req.cep()
        );

        Account account = new Account();
        account.ownerName = req.ownerName().trim();
        account.documentCpf = cryptoUtils.encrypt(cleanCpf);
        account.passwordHash = BCrypt.hashpw(req.password(), BCrypt.gensalt());
        account.balance = BigDecimal.ZERO;
        account.status = Account.AccountStatus.ACTIVE;
        account.address = formattedAddr;
        account.rewardsPoints = 0;
        account.persist();
        Account.flush();

        String accNum = formatAccountNumber(account.id);
        Instant now = Instant.now();

        CustomerProfile profile = new CustomerProfile();
        profile.accountId = account.id;
        profile.branchNumber = DEFAULT_BRANCH;
        profile.accountNumber = accNum;
        profile.email = req.email().trim().toLowerCase(Locale.ROOT);
        profile.phone = req.phone().trim();
        profile.birthDate = birth;
        profile.maritalStatus = req.maritalStatus() != null ? req.maritalStatus().trim() : "Solteiro(a)";
        profile.cep = req.cep().trim();
        profile.street = req.street().trim();
        profile.addressNumber = req.addressNumber() != null ? req.addressNumber().trim() : "S/N";
        profile.complement = req.complement() != null ? req.complement().trim() : null;
        profile.neighborhood = req.neighborhood() != null ? req.neighborhood().trim() : null;
        profile.city = req.city().trim();
        profile.stateCode = req.stateCode() != null ? req.stateCode().trim().toUpperCase(Locale.ROOT) : "SP";
        profile.occupation = req.occupation().trim();
        profile.monthlyIncome = req.monthlyIncome().setScale(2, RoundingMode.HALF_UP);
        profile.educationLevel = req.educationLevel() != null ? req.educationLevel().trim() : "Ensino Médio Completo";
        profile.scrAuthorized = Boolean.TRUE.equals(req.scrAuthorized());
        profile.scrAuthorizedAt = Boolean.TRUE.equals(req.scrAuthorized()) ? now : null;
        profile.sicorAuthorized = Boolean.TRUE.equals(req.sicorAuthorized());
        profile.sicorAuthorizedAt = Boolean.TRUE.equals(req.sicorAuthorized()) ? now : null;
        profile.transactionPasswordHash = BCrypt.hashpw(txPin, BCrypt.gensalt());
        profile.createdAt = now;
        profile.updatedAt = now;
        profile.persist();

        if (req.initialAssetDescription() != null && !req.initialAssetDescription().isBlank()
            && req.initialAssetValue() != null && req.initialAssetValue().compareTo(BigDecimal.ZERO) > 0) {
            CustomerAsset asset = new CustomerAsset();
            asset.accountId = account.id;
            asset.assetType = req.initialAssetType() != null && !req.initialAssetType().isBlank()
                ? req.initialAssetType().trim().toUpperCase(Locale.ROOT) : "OTHER";
            asset.description = req.initialAssetDescription().trim();
            asset.estimatedValue = req.initialAssetValue().setScale(2, RoundingMode.HALF_UP);
            asset.details = "Declarado na abertura de conta";
            asset.persist();
        }

        if (req.deviceFingerprint() != null && !req.deviceFingerprint().isBlank()) {
            UserDevice dev = new UserDevice();
            dev.accountId = account.id;
            dev.deviceFingerprint = req.deviceFingerprint().trim();
            dev.deviceName = req.deviceName() != null && !req.deviceName().isBlank() ? req.deviceName().trim() : "Navegador Web";
            dev.browser = req.browser() != null ? req.browser().trim() : "Navegador";
            dev.operatingSystem = req.operatingSystem() != null ? req.operatingSystem().trim() : "Sistema";
            dev.deviceType = req.deviceType() != null ? req.deviceType().trim().toUpperCase(Locale.ROOT) : "DESKTOP";
            dev.trusted = true;
            dev.revoked = false;
            dev.persist();
        }

        new AuditLog(account.id, "ACCOUNT_OPENED", "Agência " + DEFAULT_BRANCH + " · Conta " + accNum).persist();

        return new OnboardingResult(
            account.id, account.ownerName, BANK_CODE, BANK_NAME, DEFAULT_BRANCH, accNum,
            "Conta aberta com sucesso no Banco Samsung!"
        );
    }

    @Transactional
    public CustomerProfile ensureProfile(Account account) {
        CustomerProfile p = CustomerProfile.find("accountId", account.id).firstResult();
        if (p == null) {
            p = new CustomerProfile();
            p.accountId = account.id;
            p.branchNumber = DEFAULT_BRANCH;
            p.accountNumber = formatAccountNumber(account.id);
            p.street = account.address != null ? account.address : "";
            p.persist();
        }
        return p;
    }

    @Transactional
    public Map<String, Object> getFullProfile(UUID accountId) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");

        CustomerProfile p = ensureProfile(acc);
        List<CustomerAsset> assets = CustomerAsset.find("accountId = ?1 order by createdAt desc", accountId).list();
        List<UserDevice> devices = UserDevice.find("accountId = ?1 and revoked = false order by lastSeenAt desc", accountId).list();
        List<Card> samsungCards = Card.list("accountId = ?1 and parentCardId is null and isExternal = false", accountId);

        String cpfMasked = "***.***.***-**";
        try {
            if (acc.documentCpf != null) cpfMasked = maskCpf(cryptoUtils.decrypt(acc.documentCpf));
        } catch (Exception ignored) {}

        BigDecimal totalAssets = assets.stream()
            .map(a -> a.estimatedValue != null ? a.estimatedValue : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<Map<String, Object>> cardsForPin = new ArrayList<>();
        for (Card c : samsungCards) {
            boolean hasCustomPin = CardPinCredential.count("cardId", c.id) > 0;
            Map<String, Object> cm = new LinkedHashMap<>();
            cm.put("id", c.id);
            cm.put("nickname", c.nickname != null && !c.nickname.isBlank() ? c.nickname : (c.brand + " " + c.tier));
            cm.put("cardNumberMasked", c.cardNumberMasked);
            cm.put("tier", c.tier);
            cm.put("status", c.status != null ? c.status.name() : "ACTIVE");
            cm.put("hasCustomPin", hasCustomPin);
            cardsForPin.add(cm);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("accountId", acc.id);
        out.put("ownerName", acc.ownerName);
        out.put("cpfMasked", cpfMasked);
        out.put("bankCode", BANK_CODE);
        out.put("bankName", BANK_NAME);
        out.put("branchNumber", p.branchNumber);
        out.put("accountNumber", p.accountNumber);
        out.put("status", acc.status != null ? acc.status.name() : "ACTIVE");

        out.put("email", p.email != null ? p.email : "");
        out.put("phone", p.phone != null ? p.phone : "");
        out.put("birthDate", p.birthDate != null ? p.birthDate.toString() : "");
        out.put("maritalStatus", p.maritalStatus != null ? p.maritalStatus : "");
        out.put("formattedAddress", acc.address != null ? acc.address : "");
        out.put("cep", p.cep != null ? p.cep : "");
        out.put("street", p.street != null ? p.street : "");
        out.put("addressNumber", p.addressNumber != null ? p.addressNumber : "");
        out.put("complement", p.complement != null ? p.complement : "");
        out.put("neighborhood", p.neighborhood != null ? p.neighborhood : "");
        out.put("city", p.city != null ? p.city : "");
        out.put("stateCode", p.stateCode != null ? p.stateCode : "");
        out.put("occupation", p.occupation != null ? p.occupation : "");
        out.put("monthlyIncome", p.monthlyIncome != null ? p.monthlyIncome : BigDecimal.ZERO);
        out.put("educationLevel", p.educationLevel != null ? p.educationLevel : "");

        out.put("scrAuthorized", Boolean.TRUE.equals(p.scrAuthorized));
        out.put("scrAuthorizedAt", p.scrAuthorizedAt);
        out.put("sicorAuthorized", Boolean.TRUE.equals(p.sicorAuthorized));
        out.put("sicorAuthorizedAt", p.sicorAuthorizedAt);
        out.put("hasTransactionPassword", p.transactionPasswordHash != null && !p.transactionPasswordHash.isBlank());

        out.put("totalAssetsValue", totalAssets);
        out.put("assets", assets);
        out.put("devices", devices);
        out.put("cards", cardsForPin);
        return out;
    }

    @Transactional
    public Map<String, Object> updateProfile(UUID accountId, UpdateProfileRequest req) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        CustomerProfile p = ensureProfile(acc);

        if (req.ownerName() != null && req.ownerName().trim().split("\\s+").length >= 2) {
            acc.ownerName = req.ownerName().trim();
        }
        if (req.email() != null && !req.email().isBlank()) p.email = req.email().trim().toLowerCase(Locale.ROOT);
        if (req.phone() != null) p.phone = req.phone().trim();
        if (req.birthDate() != null && req.birthDate().matches("\\d{4}-\\d{2}-\\d{2}")) {
            p.birthDate = LocalDate.parse(req.birthDate());
        }
        if (req.maritalStatus() != null) p.maritalStatus = req.maritalStatus().trim();
        if (req.cep() != null) p.cep = req.cep().trim();
        if (req.street() != null) p.street = req.street().trim();
        if (req.addressNumber() != null) p.addressNumber = req.addressNumber().trim();
        if (req.complement() != null) p.complement = req.complement().trim();
        if (req.neighborhood() != null) p.neighborhood = req.neighborhood().trim();
        if (req.city() != null) p.city = req.city().trim();
        if (req.stateCode() != null) p.stateCode = req.stateCode().trim().toUpperCase(Locale.ROOT);
        if (req.occupation() != null) p.occupation = req.occupation().trim();
        if (req.monthlyIncome() != null && req.monthlyIncome().compareTo(BigDecimal.ZERO) >= 0) {
            p.monthlyIncome = req.monthlyIncome().setScale(2, RoundingMode.HALF_UP);
        }
        if (req.educationLevel() != null) p.educationLevel = req.educationLevel().trim();

        String composed = composeFormattedAddress(p.street, p.addressNumber, p.complement, p.neighborhood, p.city, p.stateCode, p.cep);
        if (!composed.isBlank()) acc.address = composed;

        p.updatedAt = Instant.now();
        p.persist();
        acc.persist();

        new AuditLog(accountId, "PROFILE_UPDATED", "Dados cadastrais atualizados").persist();
        return Map.of("message", "Seus dados cadastrais foram atualizados.");
    }

    @Transactional
    public CustomerAsset addAsset(UUID accountId, AddAssetRequest req) {
        if (req == null || req.description() == null || req.description().isBlank()
            || req.estimatedValue() == null || req.estimatedValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Informe descrição e valor estimado do bem.");
        }
        CustomerAsset asset = new CustomerAsset();
        asset.accountId = accountId;
        asset.assetType = req.assetType() != null && !req.assetType().isBlank()
            ? req.assetType().trim().toUpperCase(Locale.ROOT) : "OTHER";
        asset.description = req.description().trim();
        asset.estimatedValue = req.estimatedValue().setScale(2, RoundingMode.HALF_UP);
        asset.details = req.details() != null ? req.details().trim() : null;
        asset.persist();

        new AuditLog(accountId, "ASSET_DECLARED", asset.assetType + " | R$ " + asset.estimatedValue).persist();
        return asset;
    }

    @Transactional
    public void deleteAsset(UUID accountId, UUID assetId) {
        CustomerAsset asset = CustomerAsset.findById(assetId);
        if (asset == null || !asset.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Bem patrimonial não encontrado.");
        }
        asset.delete();
        new AuditLog(accountId, "ASSET_REMOVED", asset.description).persist();
    }

    @Transactional
    public Map<String, Object> updateAuthorizations(UUID accountId, AuthorizationUpdateRequest req) {
        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        CustomerProfile p = ensureProfile(acc);
        Instant now = Instant.now();

        if (req.scrAuthorized() != null) {
            p.scrAuthorized = req.scrAuthorized();
            p.scrAuthorizedAt = now;
        }
        if (req.sicorAuthorized() != null) {
            p.sicorAuthorized = req.sicorAuthorized();
            p.sicorAuthorizedAt = now;
        }
        p.updatedAt = now;
        p.persist();

        new AuditLog(accountId, "BACEN_AUTH_UPDATED", "SCR=" + p.scrAuthorized + " | SICOR=" + p.sicorAuthorized).persist();
        return Map.of(
            "scrAuthorized", p.scrAuthorized,
            "sicorAuthorized", p.sicorAuthorized,
            "message", "Suas autorizações de consulta BACEN foram atualizadas."
        );
    }

    @Transactional
    public UserDevice registerOrTouchDevice(UUID accountId, RegisterDeviceRequest req) {
        if (req == null || req.deviceFingerprint() == null || req.deviceFingerprint().isBlank()) {
            throw new IllegalArgumentException("Identificador do dispositivo inválido.");
        }
        UserDevice existing = UserDevice.find(
            "accountId = ?1 and deviceFingerprint = ?2 and revoked = false",
            accountId, req.deviceFingerprint().trim()
        ).firstResult();

        if (existing != null) {
            existing.lastSeenAt = Instant.now();
            if (req.deviceName() != null && !req.deviceName().isBlank()) existing.deviceName = req.deviceName().trim();
            existing.persist();
            return existing;
        }

        UserDevice dev = new UserDevice();
        dev.accountId = accountId;
        dev.deviceFingerprint = req.deviceFingerprint().trim();
        dev.deviceName = req.deviceName() != null && !req.deviceName().isBlank() ? req.deviceName().trim() : "Dispositivo Web";
        dev.browser = req.browser() != null ? req.browser().trim() : "Navegador";
        dev.operatingSystem = req.operatingSystem() != null ? req.operatingSystem().trim() : "Sistema";
        dev.deviceType = req.deviceType() != null ? req.deviceType().trim().toUpperCase(Locale.ROOT) : "DESKTOP";
        dev.trusted = true;
        dev.revoked = false;
        dev.lastSeenAt = Instant.now();
        dev.persist();

        new AuditLog(accountId, "DEVICE_CONNECTED", dev.deviceName + " (" + dev.operatingSystem + ")").persist();
        return dev;
    }

    @Transactional
    public Map<String, Object> revokeDevice(UUID accountId, UUID deviceId, String password, String stoken) {
        stokenService.requirePasswordAndSToken(accountId, password, stoken);
        UserDevice dev = UserDevice.findById(deviceId);
        if (dev == null || !dev.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Dispositivo não encontrado.");
        }
        dev.revoked = true;
        dev.trusted = false;
        dev.persist();

        new AuditLog(accountId, "DEVICE_REVOKED", dev.deviceName + " (" + dev.operatingSystem + ")").persist();
        return Map.of("message", "Acesso do dispositivo \"" + dev.deviceName + "\" revogado.");
    }

    @Transactional
    public Map<String, Object> changeInternetPassword(UUID accountId, ChangeInternetPasswordRequest req) {
        if (req == null) throw new IllegalArgumentException("Preencha os campos obrigatórios.");
        stokenService.requirePasswordAndSToken(accountId, req.currentPassword(), req.stoken());

        if (req.newPassword() == null || req.newPassword().equals(req.currentPassword())) {
            throw new IllegalArgumentException("A nova senha deve ser diferente da senha atual.");
        }

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        CustomerProfile p = ensureProfile(acc);
        validateInternetPasswordPolicy(req.newPassword(), acc.ownerName, decryptAccountCpfSafe(acc), p.birthDate);
        acc.passwordHash = BCrypt.hashpw(req.newPassword(), BCrypt.gensalt());
        acc.persist();

        new AuditLog(accountId, "INTERNET_PASSWORD_CHANGED", "Senha de acesso ao Internet Banking alterada").persist();
        return Map.of("message", "Senha de acesso alterada com sucesso.");
    }

    @Transactional
    public Map<String, Object> changeTransactionPassword(UUID accountId, ChangeTransactionPasswordRequest req) {
        if (req == null) throw new IllegalArgumentException("Preencha os campos obrigatórios.");
        stokenService.requirePasswordAndSToken(accountId, req.currentPassword(), req.stoken());

        Account acc = Account.findById(accountId);
        if (acc == null) throw new IllegalArgumentException("Conta não encontrada.");
        CustomerProfile p = ensureProfile(acc);

        // Se já possui senha de transações cadastrada, exige validação da senha atual antes de alterar!
        if (p.transactionPasswordHash != null && !p.transactionPasswordHash.isBlank()) {
            String curTx = req.currentTransactionPassword() == null ? "" : req.currentTransactionPassword().replaceAll("\\D", "");
            if (curTx.length() != 6 || !BCrypt.checkpw(curTx, p.transactionPasswordHash)) {
                throw new IllegalArgumentException("Senha de transações atual incorreta.");
            }
            if (curTx.equals(req.newTransactionPassword() == null ? "" : req.newTransactionPassword().replaceAll("\\D", ""))) {
                throw new IllegalArgumentException("A nova senha de transações deve ser diferente da atual.");
            }
        }

        String pin = req.newTransactionPassword() == null ? "" : req.newTransactionPassword().replaceAll("\\D", "");
        validateTransactionPinPolicy(pin, decryptAccountCpfSafe(acc), p.birthDate);

        p.transactionPasswordHash = BCrypt.hashpw(pin, BCrypt.gensalt());
        p.updatedAt = Instant.now();
        p.persist();

        new AuditLog(accountId, "TRANSACTION_PASSWORD_CHANGED", "Senha de transações (6 dígitos) atualizada").persist();
        return Map.of("message", "Senha de transações atualizada com sucesso.");
    }

    @Transactional
    public Map<String, Object> changeCardPin(UUID accountId, ChangeCardPinRequest req) {
        if (req == null || req.cardId() == null) throw new IllegalArgumentException("Selecione o cartão.");
        stokenService.requirePasswordAndSToken(accountId, req.currentPassword(), req.stoken());

        Account acc = Account.findById(accountId);
        CustomerProfile prof = acc != null ? ensureProfile(acc) : null;
        String pin = req.newPin() == null ? "" : req.newPin().replaceAll("\\D", "");
        validateCardPinPolicy(pin, decryptAccountCpfSafe(acc), prof != null ? prof.birthDate : null);

        Card card = Card.findById(req.cardId());
        if (card == null || !card.accountId.equals(accountId) || Boolean.TRUE.equals(card.isExternal)) {
            throw new IllegalArgumentException("Cartão Banco Samsung não encontrado.");
        }

        CardPinCredential cred = CardPinCredential.find("cardId", card.id).firstResult();
        if (cred != null && cred.pinHash != null && !cred.pinHash.isBlank()) {
            String curPin = req.currentPin() == null ? "" : req.currentPin().replaceAll("\\D", "");
            if (curPin.length() != 4 || !BCrypt.checkpw(curPin, cred.pinHash)) {
                throw new IllegalArgumentException("Senha atual do cartão incorreta.");
            }
            if (curPin.equals(pin)) {
                throw new IllegalArgumentException("A nova senha do cartão deve ser diferente da atual.");
            }
        } else {
            cred = new CardPinCredential();
            cred.accountId = accountId;
            cred.cardId = card.id;
        }
        cred.pinHash = BCrypt.hashpw(pin, BCrypt.gensalt());
        cred.updatedAt = Instant.now();
        cred.persist();

        new AuditLog(accountId, "CARD_PIN_CHANGED", "Senha de 4 dígitos alterada · " + card.cardNumberMasked).persist();
        return Map.of("message", "Senha de 4 dígitos do cartão " + card.cardNumberMasked + " atualizada.");
    }
}
