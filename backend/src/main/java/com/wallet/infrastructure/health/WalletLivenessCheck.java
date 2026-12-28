package com.wallet.infrastructure.health;

import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.health.HealthCheck;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.eclipse.microprofile.health.Liveness;

@Liveness
@ApplicationScoped
public class WalletLivenessCheck implements HealthCheck {

    @ConfigProperty(name = "quarkus.application.version", defaultValue = "2.0.0")
    String appVersion;

    @Override
    public HealthCheckResponse call() {
        return HealthCheckResponse.named("wallet-core-api-liveness")
            .up()
            .withData("service", "wallet-core-api")
            .withData("version", appVersion)
            .build();
    }
}
