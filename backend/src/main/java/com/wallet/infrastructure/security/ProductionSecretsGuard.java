package com.wallet.infrastructure.security;

import io.quarkus.runtime.Startup;
import io.quarkus.runtime.configuration.ConfigUtils;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/**
 * Fail-fast em produção: impede que a aplicação suba com segredos padrão de sandbox.
 */
@Startup
@ApplicationScoped
public class ProductionSecretsGuard {

    @ConfigProperty(
        name = "wallet.security.stoken-master-secret",
        defaultValue = "sw-sandbox-stoken-master-secret-2026"
    )
    String stokenSecret;

    @PostConstruct
    void validate() {
        boolean isProd = ConfigUtils.getProfiles().contains("prod");
        if (isProd && (stokenSecret == null || stokenSecret.contains("sandbox") || stokenSecret.length() < 32)) {
            throw new IllegalStateException(
                "SEGURANCA CRITICA: Defina wallet.security.stoken-master-secret (>= 32 chars) antes de subir em producao."
            );
        }
    }
}
