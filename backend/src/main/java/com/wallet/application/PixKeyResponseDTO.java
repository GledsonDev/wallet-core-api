package com.wallet.application;

import java.util.UUID;

public record PixKeyResponseDTO(
    UUID id,
    UUID accountId,
    String keyValue,
    String keyType
) {}