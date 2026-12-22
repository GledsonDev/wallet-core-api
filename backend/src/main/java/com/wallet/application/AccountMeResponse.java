package com.wallet.application;

import com.wallet.domain.Account;
import java.math.BigDecimal;
import java.util.UUID;

public record AccountMeResponse(
    UUID id,
    String ownerName,
    BigDecimal balance,
    String status
) {
    public static AccountMeResponse from(Account account) {
        return new AccountMeResponse(
            account.id,
            account.ownerName,
            account.balance,
            account.status != null ? account.status.name() : null
        );
    }
}