package com.wallet.modules.profile;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "card_pin_credentials")
public class CardPinCredential extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "card_id", nullable = false, unique = true)
    public UUID cardId;

    @Column(name = "pin_hash", nullable = false, length = 120)
    public String pinHash;

    @Column(name = "updated_at")
    public Instant updatedAt = Instant.now();
}
