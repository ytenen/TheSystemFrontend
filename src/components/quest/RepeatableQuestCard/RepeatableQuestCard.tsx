import { useState } from "react";
import type { FormEvent } from "react";
import type { RepeatableQuest } from "../../../types/quest";
import { useI18n } from "../../../i18n/i18n";
import { QuestRewardTags } from "../QuestRewardTags/QuestRewardTags";
import { stepRepeatableAmount } from "../../../utils/repeatableAmount";
import "../DailyQuestSettings/DailyQuestSettings.css";
import "./RepeatableQuestCard.css";

interface Props {
    quest: RepeatableQuest;
    displayTitle?: string;
    updating: boolean;
    progressBlocked: boolean;
    onProgress: (questId: number, amount: number) => Promise<boolean>;
}

export function RepeatableQuestCard({ quest, displayTitle, updating, progressBlocked, onProgress }: Props) {
    const { t, language } = useI18n();
    const [amount, setAmount] = useState("");
    const parsedAmount = Number(amount);
    const validAmount = amount.trim().length > 0 &&
        Number.isSafeInteger(parsedAmount) && parsedAmount >= 1 && parsedAmount <= 1000;
    const busy = updating || progressBlocked;
    const threshold = Number.isFinite(quest.rewardThreshold) && quest.rewardThreshold > 0
        ? quest.rewardThreshold : 1;
    const progress = Number.isFinite(quest.progressInCurrentCycle)
        ? Math.min(100, Math.max(0, (quest.progressInCurrentCycle / threshold) * 100))
        : 0;

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!validAmount || busy) return;
        const accepted = await onProgress(quest.id, parsedAmount);
        if (accepted) setAmount("");
    }

    return (
        <article className="repeatable-quest" aria-busy={updating}>
            <header className="repeatable-quest__header">
                <div className="repeatable-quest__heading">
                    <span className="repeatable-quest__type">{t("repeatable.type")}</span>
                    <h3>{displayTitle ?? quest.title}</h3>
                </div>
                <span className="repeatable-quest__badge" aria-hidden="true"><span>∞</span></span>
            </header>

            {quest.description && <p className="repeatable-quest__description">{quest.description}</p>}

            <div className="repeatable-quest__total">
                <span>{t("repeatable.totalProgress")}</span>
                <strong>
                    {quest.totalProgress.toLocaleString(language)} {t("repeatable.repetitions")}
                </strong>
            </div>

            <div className="repeatable-quest__cycle">
                <div className="repeatable-quest__cycle-label">
                    <span>{t("repeatable.nextReward")}</span>
                    <strong>
                        {quest.progressInCurrentCycle.toLocaleString(language)} / {quest.rewardThreshold.toLocaleString(language)}
                    </strong>
                </div>
                <div
                    className="repeatable-quest__progress"
                    role="progressbar"
                    aria-label={t("repeatable.nextReward")}
                    aria-valuemin={0}
                    aria-valuemax={quest.rewardThreshold}
                    aria-valuenow={quest.progressInCurrentCycle}
                >
                    <span style={{ width: `${progress}%` }} />
                </div>
                <p className="repeatable-quest__remaining">
                    {t("repeatable.remaining", {
                        amount: quest.remainingToNextReward.toLocaleString(language),
                    })}
                </p>
            </div>

            <div className="repeatable-quest__reward">
                <span>{t("repeatable.reward")}</span>
                <QuestRewardTags expReward={quest.expPerReward} statXpRewards={quest.statXpPerReward} />
            </div>

            <div className="repeatable-quest__milestones">
                {t("repeatable.milestonesGranted", {
                    amount: quest.milestonesGranted.toLocaleString(language),
                })}
            </div>

            <form className="repeatable-quest__form" onSubmit={handleSubmit}>
                <label className="repeatable-quest__input-label" htmlFor={`repeatable-amount-${quest.id}`}>
                    {t("repeatable.amountLabel")}
                </label>
                <div className="repeatable-quest__controls">
                    <div className="daily-settings__target-controls repeatable-quest__stepper">
                        <button
                            type="button"
                            className="daily-settings__stepper"
                            aria-label={t("repeatable.decreaseAmount")}
                            disabled={busy || amount.trim() === "" || parsedAmount <= 1}
                            onClick={() => setAmount(current => stepRepeatableAmount(current, -1))}
                        >
                            −
                        </button>
                        <input
                            id={`repeatable-amount-${quest.id}`}
                            className="daily-settings__target-input repeatable-quest__input"
                            type="number"
                            min={1}
                            max={1000}
                            step={1}
                            inputMode="numeric"
                            placeholder={t("repeatable.amountPlaceholder")}
                            value={amount}
                            disabled={busy}
                            aria-invalid={amount.length > 0 && !validAmount}
                            onChange={event => setAmount(event.target.value)}
                        />
                        <button
                            type="button"
                            className="daily-settings__stepper"
                            aria-label={t("repeatable.increaseAmount")}
                            disabled={busy || parsedAmount >= 1000}
                            onClick={() => setAmount(current => stepRepeatableAmount(current, 1))}
                        >
                            +
                        </button>
                    </div>
                    <button className="repeatable-quest__submit" type="submit" disabled={!validAmount || busy}>
                        {updating ? t("repeatable.processing") : t("repeatable.addProgress")}
                    </button>
                </div>
                {amount.length > 0 && !validAmount && (
                    <p className="repeatable-quest__validation" role="alert">{t("repeatable.invalidAmount")}</p>
                )}
            </form>
        </article>
    );
}
