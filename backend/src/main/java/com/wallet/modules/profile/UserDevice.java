package com.wallet.modules.profile;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_devices")
public class UserDevice extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "device_fingerprint", nullable = false, length = 120)
    public String deviceFingerprint;

    @Column(name = "device_name", nullable = false, length = 120)
    public String deviceName;

    @Column(length = 80)
    public String browser;

    @Column(name = "operating_system", length = 80)
    public String operatingSystem;

    /** DESKTOP | MOBILE | TABLET */
    @Column(name = "device_type", length = 24)
    public String deviceType = "DESKTOP";

    @Column(nullable = false)
    public Boolean trusted = true;

    @Column(nullable = false)
    public Boolean revoked = false;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();

    @Column(name = "last_seen_at")
    public Instant lastSeenAt = Instant.now();
}
