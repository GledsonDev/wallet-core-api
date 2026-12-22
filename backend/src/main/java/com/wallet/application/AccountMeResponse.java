package com.wallet.application;

import java.math.BigDecimal;
import java.util.UUID;

public record AccountMeResponse(
    UUID id,
    String ownerName,
    BigDecimal balance,
    String status,
    String email,
    String phone,
    String documentMasked,
    String accountNumber,
    String branch,
    String institutionName,
    int rewardsPoints
) {}