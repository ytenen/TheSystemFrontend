import type { PlayerStats } from "../../../types/player";
import type { RepeatableMilestoneReward } from "../../../types/quest";
import { STAT_KEYS } from "../../../utils/statExperience";
import { useI18n } from "../../../i18n/i18n";
import { QuestRewardTags } from "../QuestRewardTags/QuestRewardTags";
import "./RepeatableRewardSummary.css";

interface Props {
    grants: RepeatableMilestoneReward[];
    statIncreases: Partial<PlayerStats>;
}

export function RepeatableRewardSummary({ grants, statIncreases }: Props) {
    const { t } = useI18n();
    const statNames: Record<keyof PlayerStats, string> = {
        strength: t("stats.strength"),
        agility: t("stats.agility"),
        vitality: t("stats.vitality"),
        intelligence: t("stats.intelligence"),
        perception: t("stats.perception"),
        will: t("stats.will"),
    };
    const leveledStats = STAT_KEYS.filter(key => (statIncreases[key] ?? 0) > 0);

    return (
        <div className="repeatable-reward-summary">
            {grants.map(grant => (
                <div key={grant.milestone} className="repeatable-reward-summary__entry">
                    <span className="repeatable-reward-summary__title">
                        {t("repeatable.milestone", { number: grant.milestone })}
                    </span>
                    <QuestRewardTags expReward={grant.expGranted} statXpRewards={grant.statXpGranted} />
                </div>
            ))}
            {leveledStats.length > 0 && (
                <div className="repeatable-reward-summary__levels" aria-live="polite">
                    <span className="repeatable-reward-summary__title">{t("reward.statRaised")}</span>
                    {leveledStats.map(key => (
                        <span key={key} className="repeatable-reward-summary__level">
                            {t("reward.statIncreased", { stat: statNames[key], amount: statIncreases[key] ?? 0 })}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
