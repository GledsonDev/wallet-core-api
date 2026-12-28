package com.wallet.modules.campaigns;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "challenge_participations")
public class ChallengeParticipation extends PanacheEntityBase {

    @Id
    public UUID id = UUID.randomUUID();

    @Column(name = "account_id", nullable = false)
    public UUID accountId;

    @Column(name = "campaign_month", nullable = false, length = 10)
    public String campaignMonth;

    /** GOAL_1 | GOAL_2 | GOAL_3 */
    @Column(name = "selected_goal", nullable = false, length = 20)
    public String selectedGoal;

    @Column(name = "target_spend", nullable = false, precision = 15, scale = 2)
    public BigDecimal targetSpend;

    @Column(name = "bonus_points", nullable = false)
    public Integer bonusPoints;

    /** POINTS | CASHBACK */
    @Column(name = "reward_type", nullable = false, length = 20)
    public String rewardType = "POINTS";

    @Column(name = "cashback_bonus", precision = 15, scale = 2)
    public BigDecimal cashbackBonus = BigDecimal.ZERO;

    @Column(name = "claimed", nullable = false)
    public Boolean claimed = false;

    @Column(name = "created_at")
    public Instant createdAt = Instant.now();
}
