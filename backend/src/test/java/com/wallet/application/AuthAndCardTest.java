package com.wallet.application;

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.UUID;

@QuarkusTest
public class AuthAndCardTest {

    @Inject
    CardService cardService;

    @Test
    public void testCardEmissionThrowsExceptionForInvalidAccount() {
        UUID randomAccountId = UUID.randomUUID();

        IllegalArgumentException exception = Assertions.assertThrows(
            IllegalArgumentException.class,
            () -> cardService.issuePhysicalCard(
                randomAccountId,
                "PLATINUM",
                null,
                "CREDIT",
                10,
                new BigDecimal("5000.00"),
                "POINTS"
            )
        );

        Assertions.assertEquals("Conta inválida ou inativa.", exception.getMessage());
    }
}