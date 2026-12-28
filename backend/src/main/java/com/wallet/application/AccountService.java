package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.domain.Card;
import com.wallet.domain.PixCharge;
import com.wallet.domain.PixKey;
import com.wallet.domain.RewardPointEntry;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.config.InstitutionConfig;
import com.wallet.infrastructure.pix.PixProtocolUtils;
import com.wallet.infrastructure.security.CryptoUtils;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.mindrot.jbcrypt.BCrypt;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@ApplicationScoped
public class AccountService {

    @Inject
    CryptoUtils cryptoUtils;

    @Inject
    InstitutionConfig institutionConfig;

    @Inject
    PixProtocolUtils pixUtils;

    @Transactional
    public Account registerAccount(String ownerName, String documentCpf, String rawPassword) {
        String cleanCpf = documentCpf.replaceAll("\\D", "");
        String encryptedCpf = cryptoUtils.encrypt(cleanCpf);
        Account existing = Account.find("documentCpf", encryptedCpf).firstResult();
        if (existing != null) {
            throw new IllegalArgumentException("Já existe uma conta associada a este CPF.");
        }

        String hashedPassword = BCrypt.hashpw(rawPassword, BCrypt.gensalt());

        Account account = new Account();
        account.ownerName = ownerName;
        account.documentCpf = encryptedCpf;
        account.passwordHash = hashedPassword;
        account.persist();

        return account;
    }

    public Account authenticate(String documentCpf, String rawPassword) {
        String cleanCpf = documentCpf.replaceAll("\\D", "");
        String encryptedCpf = cryptoUtils.encrypt(cleanCpf);
        Account account = Account.find("documentCpf", encryptedCpf).firstResult();
        if (account == null) {
            return null;
        }

        boolean matches = BCrypt.checkpw(rawPassword, account.passwordHash);
        if (!matches || account.status != Account.AccountStatus.ACTIVE) {
            return null;
        }

        return account;
    }

    @Transactional
    public PixKeyResponseDTO registerPixKey(UUID accountId, String keyValue, PixKey.KeyType type) {
        if (type == null) {
            throw new IllegalArgumentException("Tipo de chave Pix inválido.");
        }

        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }

        String rawKey;
        if (type == PixKey.KeyType.CPF) {
            String ownerCpf = cryptoUtils.decrypt(account.documentCpf);
            if (keyValue != null && !keyValue.isBlank()) {
                String informedCpf = keyValue.replaceAll("\\D", "");
                if (!informedCpf.equals(ownerCpf)) {
                    throw new IllegalArgumentException("Você só pode cadastrar o CPF do titular da conta como chave Pix.");
                }
            }
            rawKey = ownerCpf;
        } else if (type == PixKey.KeyType.RANDOM) {
            rawKey = UUID.randomUUID().toString();
        } else {
            if (keyValue == null || keyValue.isBlank()) {
                throw new IllegalArgumentException("Informe o valor da chave Pix.");
            }
            rawKey = keyValue.trim().toLowerCase(Locale.ROOT);
        }

        String encryptedKey = cryptoUtils.encrypt(rawKey);
        if (PixKey.find("keyValue", encryptedKey).firstResult() != null) {
            throw new IllegalArgumentException("Esta chave Pix já está cadastrada.");
        }

        PixKey pixKey = new PixKey();
        pixKey.accountId = accountId;
        pixKey.keyValue = encryptedKey;
        pixKey.keyType = type;
        pixKey.createdAt = Instant.now();
        pixKey.persist();

        new AuditLog(accountId, "PIX_KEY_REGISTERED", "Tipo: " + pixUtils.toDictKeyType(type)).persist();

        return new PixKeyResponseDTO(pixKey.id, pixKey.accountId, rawKey, pixKey.keyType.name());
    }

    public List<PixKeyResponseDTO> listPixKeys(UUID accountId) {
        List<PixKey> keys = PixKey.list("accountId", accountId);
        return keys.stream()
            .map(k -> new PixKeyResponseDTO(
                k.id,
                k.accountId,
                cryptoUtils.decrypt(k.keyValue),
                k.keyType != null ? k.keyType.name() : null
            ))
            .toList();
    }

    public PixKey findPixKeyByRawValue(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return null;
        }
        String normalized = pixUtils.normalizeKeyForLookup(rawKey);
        PixKey found = PixKey.find("keyValue", cryptoUtils.encrypt(normalized)).firstResult();
        if (found != null) {
            return found;
        }
        // Fallback para CPF sem máscara ou telefone colado com espaços/hífens
        String digits = rawKey.replaceAll("\\D", "");
        if (digits.length() == 11) {
            found = PixKey.find("keyValue", cryptoUtils.encrypt(digits)).firstResult();
            if (found != null) return found;
        }
        if (digits.length() >= 10 && digits.length() <= 13) {
            String phone = rawKey.trim().startsWith("+") ? "+" + digits : "+55" + digits;
            found = PixKey.find("keyValue", cryptoUtils.encrypt(phone)).firstResult();
        }
        return found;
    }

    @Transactional
    public Transaction executePixTransfer(
        UUID sourceAccountId,
        String destinationKey,
        BigDecimal amount,
        String idempotencyKey
    ) {
        return executePixTransfer(sourceAccountId, destinationKey, amount, idempotencyKey, null, null);
    }

    @Transactional
    public Transaction executePixTransfer(
        UUID sourceAccountId,
        String destinationKey,
        BigDecimal amount,
        String idempotencyKey,
        String infoPagador,
        String txid
    ) {
        if (destinationKey == null || destinationKey.isBlank()) {
            throw new IllegalArgumentException("Informe a chave Pix de destino.");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("O valor da transferência deve ser maior que zero.");
        }

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Transaction existingTx = Transaction.find("idempotencyKey", idempotencyKey).firstResult();
            if (existingTx != null) {
                throw new IllegalArgumentException("Transação já processada anteriormente (Idempotência).");
            }
        }

        Account sourceAccount = Account.findById(sourceAccountId);
        if (sourceAccount == null || sourceAccount.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta de origem inválida ou inativa.");
        }

        if (sourceAccount.balance.compareTo(amount) < 0) {
            throw new IllegalArgumentException("Saldo insuficiente para realizar a transferência.");
        }

        PixKey pixKey = findPixKeyByRawValue(destinationKey);
        if (pixKey == null) {
            throw new IllegalArgumentException("Chave Pix de destino não encontrada no DICT.");
        }

        if (pixKey.accountId.equals(sourceAccountId)) {
            throw new IllegalArgumentException("Não é possível fazer um Pix para a própria conta.");
        }

        Account destinationAccount = Account.findById(pixKey.accountId);
        if (destinationAccount == null || destinationAccount.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta de destino inativa ou bloqueada.");
        }

        String endToEndId = pixUtils.generateEndToEndId();
        String finalTxid = (txid != null && !txid.isBlank() && !"***".equals(txid.trim()))
            ? txid.trim().substring(0, Math.min(txid.trim().length(), 35))
            : null;
        String cleanInfo = (infoPagador != null && !infoPagador.isBlank())
            ? infoPagador.trim().substring(0, Math.min(infoPagador.trim().length(), 140))
            : null;

        String sourceCpfMasked = pixUtils.maskCpf(cryptoUtils.decrypt(sourceAccount.documentCpf));
        String destCpfMasked = pixUtils.maskCpf(cryptoUtils.decrypt(destinationAccount.documentCpf));
        String dictKeyType = pixUtils.toDictKeyType(pixKey.keyType);

        sourceAccount.balance = sourceAccount.balance.subtract(amount);
        destinationAccount.balance = destinationAccount.balance.add(amount);
        sourceAccount.persist();
        destinationAccount.persist();

        Transaction debitTransaction = new Transaction(sourceAccountId, amount, "DEBIT", idempotencyKey);
        debitTransaction.status = "COMPLETED";
        debitTransaction.endToEndId = endToEndId;
        debitTransaction.txid = finalTxid;
        debitTransaction.infoPagador = cleanInfo;
        debitTransaction.pixKeyType = dictKeyType;
        debitTransaction.counterpartyName = destinationAccount.ownerName;
        debitTransaction.counterpartyDocumentMasked = destCpfMasked;
        debitTransaction.counterpartyIspb = institutionConfig.ispb;
        debitTransaction.counterpartyBranch = institutionConfig.defaultBranch;
        debitTransaction.counterpartyAccount = pixUtils.formatAccountNumber(destinationAccount.id);
        debitTransaction.persist();

        Transaction creditTransaction = new Transaction(
            destinationAccount.id,
            amount,
            "CREDIT",
            idempotencyKey != null ? idempotencyKey + "-CREDIT" : null
        );
        creditTransaction.status = "COMPLETED";
        creditTransaction.endToEndId = endToEndId;
        creditTransaction.txid = finalTxid;
        creditTransaction.infoPagador = cleanInfo;
        creditTransaction.pixKeyType = dictKeyType;
        creditTransaction.counterpartyName = sourceAccount.ownerName;
        creditTransaction.counterpartyDocumentMasked = sourceCpfMasked;
        creditTransaction.counterpartyIspb = institutionConfig.ispb;
        creditTransaction.counterpartyBranch = institutionConfig.defaultBranch;
        creditTransaction.counterpartyAccount = pixUtils.formatAccountNumber(sourceAccount.id);
        creditTransaction.persist();

        if (finalTxid != null) {
            PixCharge charge = PixCharge.find("txid = ?1 and accountId = ?2", finalTxid, destinationAccount.id).firstResult();
            if (charge != null && charge.status == PixCharge.ChargeStatus.ATIVA) {
                charge.status = PixCharge.ChargeStatus.CONCLUIDA;
                charge.endToEndId = endToEndId;
                charge.persist();
            }
        }

        new AuditLog(
            sourceAccountId,
            "PIX_TRANSFER_SENT",
            "E2E: " + endToEndId + " | Valor: R$ " + amount + " | Chave: " + dictKeyType
        ).persist();

        new AuditLog(
            destinationAccount.id,
            "PIX_TRANSFER_RECEIVED",
            "E2E: " + endToEndId + " | Valor: R$ " + amount
        ).persist();

        sourceAccount.rewardsPoints = (sourceAccount.rewardsPoints == null ? 0 : sourceAccount.rewardsPoints) + 25;
        sourceAccount.persist();

        RewardPointEntry rewardEntry = new RewardPointEntry();
        rewardEntry.accountId = sourceAccountId;
        rewardEntry.sourceType = "PIX";
        rewardEntry.referenceId = endToEndId;
        rewardEntry.description = "Pix enviado para " + destinationAccount.ownerName;
        rewardEntry.points = 25;
        rewardEntry.amountBrl = amount;
        rewardEntry.balanceAfter = sourceAccount.rewardsPoints;
        rewardEntry.persist();

        return debitTransaction;
    }

    @Transactional
    public Account updateProfile(
        UUID accountId,
        String ownerName,
        String email,
        String phone,
        String currentPassword,
        String newPassword
    ) {
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta inválida ou inativa.");
        }

        if (ownerName != null && !ownerName.isBlank()
            && !ownerName.trim().equalsIgnoreCase(account.ownerName)) {
            throw new IllegalArgumentException(
                "A alteração do nome completo do titular não é permitida por segurança."
            );
        }
        if (email != null) {
            String trimmedEmail = email.trim().toLowerCase(Locale.ROOT);
            if (!trimmedEmail.isEmpty() && !trimmedEmail.contains("@")) {
                throw new IllegalArgumentException("E-mail inválido.");
            }
            account.email = trimmedEmail.isEmpty() ? null : trimmedEmail;
        }
        if (phone != null) {
            String trimmedPhone = phone.trim();
            account.phone = trimmedPhone.isEmpty() ? null : trimmedPhone;
        }

        boolean passwordChanged = false;
        if (newPassword != null && !newPassword.isBlank()) {
            if (currentPassword == null || !BCrypt.checkpw(currentPassword, account.passwordHash)) {
                throw new IllegalArgumentException("Senha atual incorreta.");
            }
            if (newPassword.length() < 6) {
                throw new IllegalArgumentException("A nova senha deve ter pelo menos 6 caracteres.");
            }
            account.passwordHash = BCrypt.hashpw(newPassword, BCrypt.gensalt());
            passwordChanged = true;
        }

        account.persist();
        new AuditLog(
            accountId,
            passwordChanged ? "ACCOUNT_PASSWORD_CHANGED" : "ACCOUNT_PROFILE_UPDATED",
            passwordChanged ? "Dados cadastrais e senha atualizados." : "Dados cadastrais atualizados."
        ).persist();

        return account;
    }

    @Transactional
    public void closeAccount(UUID accountId, String rawPassword, String reason) {
        Account account = Account.findById(accountId);
        if (account == null || account.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta já encerrada ou inativa.");
        }

        if (rawPassword == null || rawPassword.isBlank()
            || !BCrypt.checkpw(rawPassword, account.passwordHash)) {
            throw new IllegalArgumentException("Senha de confirmação incorreta.");
        }

        if (account.balance != null && account.balance.compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalArgumentException(
                "Zere o saldo (R$ " + account.balance + ") via Pix antes de encerrar a conta."
            );
        }

        List<Card> cards = Card.list("accountId", accountId);
        int cancelledCount = 0;
        for (Card card : cards) {
            if (card.status != Card.CardStatus.CANCELLED) {
                card.status = Card.CardStatus.CANCELLED;
                card.persist();
                cancelledCount++;
            }
        }

        List<PixKey> pixKeys = PixKey.list("accountId", accountId);
        for (PixKey k : pixKeys) {
            k.delete();
        }

        account.status = Account.AccountStatus.CLOSED;
        account.closedAt = Instant.now();
        account.closeReason = (reason != null && !reason.isBlank())
            ? reason.trim().substring(0, Math.min(reason.trim().length(), 240))
            : "Solicitado pelo titular";
        account.persist();

        new AuditLog(
            accountId,
            "ACCOUNT_CLOSED",
            "Cartões cancelados: " + cancelledCount + " | Chaves Pix removidas: " + pixKeys.size()
        ).persist();
    }

    @Transactional
    public void deletePixKey(UUID accountId, UUID keyId) {
        PixKey pixKey = PixKey.findById(keyId);
        if (pixKey == null || !pixKey.accountId.equals(accountId)) {
            throw new IllegalArgumentException("Chave Pix não encontrada para esta conta.");
        }
        String dictType = pixUtils.toDictKeyType(pixKey.keyType);
        pixKey.delete();
        new AuditLog(accountId, "PIX_KEY_DELETED", "Tipo: " + dictType).persist();
    }

    public List<Transaction> getStatement(UUID accountId) {
        return Transaction.find("accountId = ?1 order by createdAt desc", accountId).list();
    }

    public Account findById(UUID id) {
        return Account.findById(id);
    }
}
