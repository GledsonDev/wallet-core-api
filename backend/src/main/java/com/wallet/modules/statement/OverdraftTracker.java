package com.wallet.modules.statement;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "overdraft_trackers")
public class OverdraftTracker extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false, unique = true)
    public UUID accountId;

    @Column(name = "started_date")
    public LocalDate startedDate;

    @Column(name = "simulated_extra_days", nullable = false)
    public Integer simulatedExtraDays = 0;
}
