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
public class ReceiptIntegrationTest {

    private String randomCpf() {
        Random r = new Random();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 11; i++) sb.append(r.nextInt(10));
        return sb.toString();
    }

    private String registerAndLogin(String name, String cpf) {
        given().contentType(ContentType.JSON)
            .body(Map.of("ownerName", name, "documentCpf", cpf, "rawPassword", "senha123"))
            .post("/api/v1/accounts/register")
            .then().statusCode(201);

        Response res = given().contentType(ContentType.JSON)
            .body(Map.of("documentCpf", cpf, "rawPassword", "senha123"))
            .post("/api/v1/auth/login")
            .then().statusCode(200).extract().response();

        String token = res.jsonPath().getString("token");
        if (token == null || token.isBlank()) {
            token = res.jsonPath().getString("accessToken");
        }
        if (token == null || token.isBlank()) {
            token = res.jsonPath().getString("jwt");
        }
        assertNotNull(token, "Token JWT não retornado em /api/v1/auth/login");
        return token;
    }

    @Test
    void shouldGenerateMaskedReceiptsProtectOwnershipAndVerifyHmac() {
        String tokenOrigin = registerAndLogin("Origem Recibo", randomCpf());
        String tokenDest = registerAndLogin("Destino Recibo", randomCpf());

        // Cadastra chave EVP na origem e no destino
        String evpOrigin = given().auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of("keyType", "RANDOM", "keyValue", ""))
            .post("/api/v1/pix/keys")
            .then().statusCode(201).extract().path("keyValue");

        String evpDest = given().auth().oauth2(tokenDest)
            .contentType(ContentType.JSON)
            .body(Map.of("keyType", "RANDOM", "keyValue", ""))
            .post("/api/v1/pix/keys")
            .then().statusCode(201).extract().path("keyValue");

        // Credita a origem instantaneamente via Webhook simulado
        given().auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of("key", evpOrigin, "amount", new BigDecimal("300.00"), "payerName", "Fundo Sandbox"))
            .post("/api/v1/pix/webhook/simulate")
            .then().statusCode(200)
            .body("results[0].status", equalTo("LIQUIDADO"));

        // Executa Pix de R$ 125,50 da origem para o destino
        Response pixRes = given().auth().oauth2(tokenOrigin)
            .contentType(ContentType.JSON)
            .body(Map.of(
                "destinationKey", evpDest,
                "amount", new BigDecimal("125.50"),
                "idempotencyKey", "rcpt-" + UUID.randomUUID(),
                "infoPagador", "Teste comprovante"
            ))
            .post("/api/v1/pix")
            .then().statusCode(201)
            .extract().response();

        String debitTxId = pixRes.jsonPath().getString("id");
        String e2e = pixRes.jsonPath().getString("endToEndId");
        assertNotNull(e2e);
        assertEquals(32, e2e.length());

        // 1. Sem JWT -> 401
        given().get("/api/v1/receipts/" + debitTxId).then().statusCode(401);

        // 2. Comprovante do pagador (OUT)
        Response outReceipt = given().auth().oauth2(tokenOrigin)
            .get("/api/v1/receipts/" + debitTxId)
            .then().statusCode(200)
            .body("direction", equalTo("OUT"))
            .body("operationLabel", equalTo("Pix Enviado"))
            .body("payer.name", equalTo("Origem Recibo"))
            .body("receiver.name", equalTo("Destino Recibo"))
            .body("payer.documentMasked", startsWith("***"))
            .body("receiver.documentMasked", startsWith("***"))
            .body("issuer.cnpj", equalTo("99.845.900/0001-05"))
            .body("endToEndId", equalTo(e2e))
            .body("infoPagador", equalTo("Teste comprovante"))
            .body("authenticationCode", startsWith("SW-"))
            .extract().response();

        assertEquals(0, new BigDecimal(outReceipt.jsonPath().get("amount").toString())
            .compareTo(new BigDecimal("125.50")));
        String authCode = outReceipt.jsonPath().getString("authenticationCode");

        // 3. Conta destino NÃO pode abrir o comprovante de débito da origem -> 404
        given().auth().oauth2(tokenDest)
            .get("/api/v1/receipts/" + debitTxId)
            .then().statusCode(404);

        // 4. Comprovante do recebedor (IN) com mesmo EndToEndId
        String creditTxId = given().auth().oauth2(tokenDest)
            .get("/api/v1/accounts/statement")
            .then().statusCode(200)
            .extract()
            .jsonPath()
            .getString("find { it.endToEndId == '" + e2e + "' }.id");

        assertNotNull(creditTxId, "Lançamento de crédito não encontrado no extrato do destino.");

        given().auth().oauth2(tokenDest)
            .get("/api/v1/receipts/" + creditTxId)
            .then().statusCode(200)
            .body("direction", equalTo("IN"))
            .body("operationLabel", equalTo("Pix Recebido"))
            .body("payer.name", equalTo("Origem Recibo"))
            .body("receiver.name", equalTo("Destino Recibo"))
            .body("endToEndId", equalTo(e2e));

        // 5. Verificação pública HMAC (sem JWT, sem expor PII)
        given()
            .queryParam("code", authCode)
            .get("/api/v1/receipts/verify/" + debitTxId)
            .then().statusCode(200)
            .body("valid", equalTo(true))
            .body("endToEndId", equalTo(e2e))
            .body("payer", nullValue())
            .body("receiver", nullValue());

        given()
            .queryParam("code", "SW-0000-0000-0000-0000")
            .get("/api/v1/receipts/verify/" + debitTxId)
            .then().statusCode(200)
            .body("valid", equalTo(false))
            .body("endToEndId", nullValue());
    }
}