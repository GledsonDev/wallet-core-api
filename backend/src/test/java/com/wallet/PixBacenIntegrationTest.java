package com.wallet;

import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Random;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class PixBacenIntegrationTest {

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
        assertNotNull(token, "Token JWT não retornado em /api/v1/auth/login: " + res.asString());
        return token;
    }

    @Test
    void shouldValidateInstitutionDictBrCodeAndWebhookSecurity() {
        // 1. Institution endpoint público (CNPJ numérico apenas)
        given().get("/api/v1/institution")
            .then().statusCode(200)
            .body("compeCode", equalTo("999"))
            .body("ispb", equalTo("99845900"))
            .body("cnpj", equalTo("99.845.900/0001-05"));

        // 2. Webhook externo sem assinatura HMAC válida -> 401
        given().contentType(ContentType.JSON)
            .header("X-Pix-Signature", "sha256=invalida")
            .body("{\"pix\":[]}")
            .post("/api/v1/pix/webhook")
            .then().statusCode(401);

        // 3. Registrar chave EVP e consultar no DICT (mascaramento LGPD)
        String token = registerAndLogin("Maria Samsung", randomCpf());
        String evp = given().auth().oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("keyType", "RANDOM", "keyValue", ""))
            .post("/api/v1/pix/keys")
            .then().statusCode(201).extract().path("keyValue");

        given().auth().oauth2(token)
            .get("/api/v1/dict/entries/" + evp)
            .then().statusCode(200)
            .body("keyType", equalTo("EVP"))
            .body("account.participant", equalTo("99845900"))
            .body("account.accountType", equalTo("CACC"))
            .body("owner.taxIdNumber", startsWith("***"))
            .body("endToEndId.length()", equalTo(32));

        // 4. Gerar BR Code Dinâmico e validar pelo parser TLV/CRC16
        String dynamicBrCode = given().auth().oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("amount", new BigDecimal("149.90"), "infoPagador", "Galaxy Store"))
            .post("/api/v1/pix/brcode/dynamic")
            .then().statusCode(201)
            .body("type", equalTo("DYNAMIC"))
            .body("txid.length()", allOf(greaterThanOrEqualTo(26), lessThanOrEqualTo(35)))
            .extract().path("brCode");

        given().auth().oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("brCode", dynamicBrCode))
            .post("/api/v1/pix/brcode/parse")
            .then().statusCode(200)
            .body("valid", equalTo(true))
            .body("crcValid", equalTo(true))
            .body("type", equalTo("DYNAMIC"))
            .body("amount", equalTo("149.90"));

        // 5. Simular Webhook Pix e conferir crédito no saldo
        given().auth().oauth2(token)
            .contentType(ContentType.JSON)
            .body(Map.of("key", evp, "amount", new BigDecimal("149.90"), "payerName", "Joao Silva"))
            .post("/api/v1/pix/webhook/simulate")
            .then().statusCode(200)
            .body("results[0].status", equalTo("LIQUIDADO"));

        Number bal = given().auth().oauth2(token)
            .get("/api/v1/accounts/me")
            .then().statusCode(200).extract().path("balance");
        assertEquals(0, new BigDecimal(bal.toString()).compareTo(new BigDecimal("149.90")));
    }
}