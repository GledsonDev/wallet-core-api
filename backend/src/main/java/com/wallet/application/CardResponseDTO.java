package com.wallet.application;

import com.wallet.domain.Card;
import java.time.LocalDate;
import java.util.UUID;

public record CardResponseDTO(
    UUID id,
    String cardNumberMasked,
    String type,
    String status,
    LocalDate expirationDate
) {
    public static CardResponseDTO from(Card card) {
        return new CardResponseDTO(
            card.id,
            card.cardNumberMasked,
            card.type != null ? card.type.name() : null,
            card.status != null ? card.status.name() : null,
            card.expirationDate
        );
    }
}