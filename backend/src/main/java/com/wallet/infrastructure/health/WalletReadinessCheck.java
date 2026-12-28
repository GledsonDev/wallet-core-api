package com.wallet.infrastructure.health;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.health.HealthCheck;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.eclipse.microprofile.health.Readiness;

import javax.sql.DataSource;
import java.sql.Connection;

@Readiness
@ApplicationScoped
public class WalletReadinessCheck implements HealthCheck {

    @Inject
    DataSource dataSource;

    @Override
    public HealthCheckResponse call() {
        try (Connection conn = dataSource.getConnection()) {
            boolean valid = conn.isValid(2);
            if (valid) {
                return HealthCheckResponse.named("wallet-core-db-readiness")
                    .up()
                    .withData("database", "postgresql")
                    .build();
            }
            return HealthCheckResponse.named("wallet-core-db-readiness")
                .down()
                .withData("database", "unreachable")
                .build();
        } catch (Exception e) {
            return HealthCheckResponse.named("wallet-core-db-readiness")
                .down()
                .withData("database", "error")
                .withData("reason", e.getClass().getSimpleName())
                .build();
        }
    }
}
