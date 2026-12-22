package com.wallet.application;

import com.wallet.domain.Account;
import com.wallet.domain.AuditLog;
import com.wallet.domain.PixKey;
import com.wallet.domain.Transaction;
import com.wallet.infrastructure.security.CryptoUtils;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.mindrot.jbcrypt.BCrypt;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@ApplicationScoped
public class AccountService {

    @Inject
    CryptoUtils cryptoUtils;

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
            rawKey = keyValue.trim().toLowerCase();
        }

        String encryptedKey = cryptoUtils.encrypt(rawKey);
        if (PixKey.find("keyValue", encryptedKey).firstResult() != null) {
            throw new IllegalArgumentException("Esta chave Pix já está cadastrada.");
        }

        PixKey pixKey = new PixKey();
        pixKey.accountId = accountId;
        pixKey.keyValue = encryptedKey;
        pixKey.keyType = type;
        pixKey.persist();

        new AuditLog(accountId, "PIX_KEY_REGISTERED", "Tipo: " + type).persist();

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

    @Transactional
    public Transaction executePixTransfer(UUID sourceAccountId, String destinationKey, BigDecimal amount, String idempotencyKey) {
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

        String normalizedKey = destinationKey.trim();
        if (normalizedKey.contains("@")) {
            normalizedKey = normalizedKey.toLowerCase();
        } else if (normalizedKey.matches("\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}")) {
            normalizedKey = normalizedKey.replaceAll("\\D", "");
        }

        String encryptedPixKey = cryptoUtils.encrypt(normalizedKey);
        PixKey pixKey = PixKey.find("keyValue", encryptedPixKey).firstResult();

        if (pixKey == null) {
            throw new IllegalArgumentException("Chave Pix de destino não encontrada.");
        }

        if (pixKey.accountId.equals(sourceAccountId)) {
            throw new IllegalArgumentException("Não é possível fazer um Pix para a própria conta.");
        }

        Account destinationAccount = Account.findById(pixKey.accountId);
        if (destinationAccount == null || destinationAccount.status != Account.AccountStatus.ACTIVE) {
            throw new IllegalArgumentException("Conta de destino inativa ou bloqueada.");
        }

        sourceAccount.balance = sourceAccount.balance.subtract(amount);
        destinationAccount.balance = destinationAccount.balance.add(amount);

        sourceAccount.persist();
        destinationAccount.persist();

        Transaction debitTransaction = new Transaction(sourceAccountId, amount, "DEBIT", idempotencyKey);
        debitTransaction.status = "COMPLETED";
        debitTransaction.persist();

        Transaction creditTransaction = new Transaction(
            destinationAccount.id,
            amount,
            "CREDIT",
            idempotencyKey != null ? idempotencyKey + "-CREDIT" : null
        );
        creditTransaction.status = "COMPLETED";
        creditTransaction.persist();

        new AuditLog(
            sourceAccountId,
            "PIX_TRANSFER_SENT",
            "Valor: R$ " + amount + " | Chave: " + pixKey.keyType
        ).persist();

        new AuditLog(
            destinationAccount.id,
            "PIX_TRANSFER_RECEIVED",
            "Valor: R$ " + amount
        ).persist();

        return debitTransaction;
    }

    public List<Transaction> getStatement(UUID accountId) {
        return Transaction.find("accountId = ?1 order by createdAt desc", accountId).list();
    }

    public Account findById(UUID id) {
        return Account.findById(id);
    }
}