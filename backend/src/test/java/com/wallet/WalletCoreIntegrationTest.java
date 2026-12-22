package com.wallet;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Random;
import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class WalletCoreIntegrationTest {

    private String randomCpf() {
        Random r = new Random();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 11; i++) {
            sb.append(r.nextInt(10));
        }
        return sb.toString();
    }

    private String registerAndLogin(String ownerName, String cpf, String password) {
        // 1. Registrar conta e garantir que passwordHash/documentCpf NÃO vazam
        given()
            .contentType(ContentType.JSON)
            .body(Map.of(
                "ownerName", ownerName,
                "documentCpf", cpf,
                "rawPassword", password
            ))
        .when()
            .post("/api/v1/accounts/register")
        .then()
            .statusCode(201)
            .body("ownerName", equalTo(ownerName))
            .body("status", equalTo("ACTIVE"))
            .body("passwordHash", nullValue())
            .body("documentCpf", nullValue());

        // 2. Autenticar e extrair JWT
        Response loginRes = given()
            .contentType(ContentType.JSON)
            .body(Map.of(
                "documentCpf", cpf,
                "rawPassword", password
            ))
        .when()
            .post("/api/v1/auth/login")
        .then()
            .statusCode(200)
            .extract()
            .response();

        String token = loginRes.jsonPath().getString("token");
        if (token == null || token.isBlank()) {
            token = loginRes.jsonPath().getString("accessToken");
        }
        assertNotNull(token, "Token JWT não retornado no login");
        return token;
    }

    @Test
    void shouldRejectUnauthenticatedAccessToProtectedEndpoints() {
        given().when().get("/api/v1/accounts/me").then().statusCode(401);
        given().when().get("/api/v1/transactions").then().statusCode(401);
        given().when().get("/api/v1/security/audit-logs").then().statusCode(401);
    }

    @Test
    void shouldRunFullBankingFlowDepositIdempotencyPixCardsAndAudit() throws InterruptedException {
        String cpfOrigin = randomCpf();
        String cpfDest = randomCpf();
        String tokenOrigin = registerAndLogin("Origem Teste", cpfOrigin, "senha123");
        String tokenDest = registerAndLogin("Destino Teste", cpfDest, "senha123");

        // 1. Depósito assíncrono via RabbitMQ + teste de idempotência no Redis
        String depositKey = "dep-" + UUID.randomUUID();
        given()
            .auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "amount", new BigDecimal("500.00"),
                "type", "CREDIT",
                "idempotencyKey", depositKey
            ))
        .when()
            .post("/api/v1/transactions")
        .then()
            .statusCode(202);

        // Repetir a mesma chave de idempotência deve retornar 409 Conflict
        given()
            .auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "amount", new BigDecimal("500.00"),
                "type", "CREDIT",
                "idempotencyKey", depositKey
            ))
        .when()
            .post("/api/v1/transactions")
        .then()
            .statusCode(409);

        // Aguarda o TransactionWorker processar a fila do RabbitMQ (até 5s)
        BigDecimal balanceOrigin = BigDecimal.ZERO;
        for (int i = 0; i < 10; i++) {
            Number raw = given()
                .auth().oauth2(tokenOrigin)
            .when()
                .get("/api/v1/accounts/me")
            .then()
                .statusCode(200)
                .body("passwordHash", nullValue())
                .extract()
                .path("balance");

            balanceOrigin = new BigDecimal(raw.toString());
            if (balanceOrigin.compareTo(new BigDecimal("500.00")) >= 0) {
                break;
            }
            Thread.sleep(500);
        }
        assertEquals(0, balanceOrigin.compareTo(new BigDecimal("500.00")),
            "Saldo não foi creditado pelo RabbitMQ dentro do tempo esperado");

        // 2. Cadastrar chave Pix aleatória na conta destino
        String destRandomKey = given()
            .auth().oauth2(tokenDest)
            .contentType(ContentType.JSON)
            .body(Map.of("keyType", "RANDOM", "keyValue", ""))
        .when()
            .post("/api/v1/pix/keys")
        .then()
            .statusCode(201)
            .body("keyType", equalTo("RANDOM"))
            .body("keyValue", not(emptyOrNullString()))
            .extract()
            .path("keyValue");

        // 3. Transferência Pix de R$ 150,00 da origem para o destino
        given()
            .auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "destinationKey", destRandomKey,
                "amount", new BigDecimal("150.00"),
                "idempotencyKey", "pix-" + UUID.randomUUID()
            ))
        .when()
            .post("/api/v1/pix")
        .then()
            .statusCode(201)
            .body("status", equalTo("COMPLETED"));

        // Validar saldos finais (Origem: 350.00 | Destino: 150.00)
        given()
            .auth().oauth2(tokenOrigin)
        .when()
            .get("/api/v1/accounts/me")
        .then()
            .statusCode(200)
            .body("balance", comparesEqualTo(350.0f));

        given()
            .auth().oauth2(tokenDest)
        .when()
            .get("/api/v1/accounts/me")
        .then()
            .statusCode(200)
            .body("balance", comparesEqualTo(150.0f));

        // 4. Ciclo completo de Cartão (Emitir -> SToken + Revelar CVV -> Bloquear -> Desbloquear)
        String cardId = given()
            .auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "tier", "PLATINUM",
                "cardFunction", "CREDIT",
                "dueDay", 10,
                "creditLimit", 8000,
                "rewardProgram", "POINTS"
            ))
        .when()
            .post("/api/v1/cards")
        .then()
            .statusCode(201)
            .body("status", equalTo("ACTIVE"))
            .body("encryptedCvv", nullValue())
            .extract()
            .path("id");

        String stoken = given()
            .auth().oauth2(tokenOrigin)
        .when()
            .get("/api/v1/security/stoken")
        .then()
            .statusCode(200)
            .extract()
            .path("token");

        given()
            .auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "password", "senha123",
                "stoken", stoken
            ))
        .when()
            .post("/api/v1/cards/" + cardId + "/reveal")
        .then()
            .statusCode(200)
            .body("cvv", notNullValue())
            .body("numberComplete", equalTo(false));

        given()
            .auth().oauth2(tokenOrigin)
        .when()
            .patch("/api/v1/cards/" + cardId + "/block")
        .then()
            .statusCode(200)
            .body("status", equalTo("BLOCKED"));

        given()
            .auth().oauth2(tokenOrigin)
        .when()
            .patch("/api/v1/cards/" + cardId + "/unblock")
        .then()
            .statusCode(200)
            .body("status", equalTo("ACTIVE"));

        // 5. Validar Trilha de Auditoria
        given()
            .auth().oauth2(tokenOrigin)
        .when()
            .get("/api/v1/security/audit-logs?limit=50")
        .then()
            .statusCode(200)
            .body("action", hasItems(
                "PIX_TRANSFER_SENT",
                "CARD_ISSUED",
                "CARD_CVV_REVEALED",
                "CARD_BLOCKED",
                "CARD_UNBLOCKED"
            ));
    }
}
