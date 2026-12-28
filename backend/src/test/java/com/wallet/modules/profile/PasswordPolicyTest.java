package com.wallet.modules.profile;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PasswordPolicyTest {

    private final CustomerProfileService service = new CustomerProfileService();
    private static final String SAMPLE_CPF = "52998224725";
    private static final LocalDate SAMPLE_BIRTH = LocalDate.of(1994, 5, 18);
    private static final String SAMPLE_OWNER = "Marina Duarte";

    @Test
    @DisplayName("Internet Banking: aceita senha forte sem dados pessoais ou sequências")
    void internetPasswordAcceptsStrongPassword() {
        assertDoesNotThrow(() ->
            service.validateInternetPasswordPolicy("K#r9!mP4zX", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
    }

    @Test
    @DisplayName("Internet Banking: rejeita senha curta, sem complexidade, com sequência ou repetição")
    void internetPasswordRejectsWeakPatterns() {
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#r9!a", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("kr9!mp4zx", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#r!mPzXq", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("Kr9mp4zx", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#1234mPz", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#abcd9Pz", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#aaa9!Pz", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("Samsung@99", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
    }

    @Test
    @DisplayName("Internet Banking: rejeita primeiro nome, ano/data de nascimento e trecho do CPF")
    void internetPasswordRejectsPersonalData() {
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("Marina@91!", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#r!1994z", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#r!1805z", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateInternetPasswordPolicy("K#r!5299z", SAMPLE_OWNER, SAMPLE_CPF, SAMPLE_BIRTH)
        );
    }

    @Test
    @DisplayName("Senha de transações (6 dígitos): valida formato, sequências, repetições e dados pessoais")
    void transactionPinValidation() {
        assertDoesNotThrow(() ->
            service.validateTransactionPinPolicy("841692", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("84169", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("111222", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("121212", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("412385", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("432185", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("180592", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateTransactionPinPolicy("845299", SAMPLE_CPF, SAMPLE_BIRTH)
        );
    }

    @Test
    @DisplayName("Senha do cartão (4 dígitos): valida formato, sequências, repetições e dados pessoais")
    void cardPinValidation() {
        assertDoesNotThrow(() ->
            service.validateCardPinPolicy("7294", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("729", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("0000", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("1112", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("1234", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("4321", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("1994", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("1805", SAMPLE_CPF, SAMPLE_BIRTH)
        );
        assertThrows(IllegalArgumentException.class, () ->
            service.validateCardPinPolicy("4725", SAMPLE_CPF, SAMPLE_BIRTH)
        );
    }
}
