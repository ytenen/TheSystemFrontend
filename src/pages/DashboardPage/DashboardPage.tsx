import { useEffect, useRef, useState } from "react";
import { useI18n, getCurrentLanguage } from "../../i18n/i18n";
import type { TranslationKey } from "../../i18n/i18n";
import { useNavigate } from "react-router-dom";

import { playerApi } from "../../api/playerApi";
import { questApi } from "../../api/questApi";

import type { Player, PlayerStats } from "../../types/player";
import type {
    Quest,
    QuestRewardGrant,
} from "../../types/quest";

import { SystemWindow } from "../../components/ui/SystemWindow/SystemWindow";
import { SystemButton } from "../../components/ui/SystemButton/SystemButton";
import { SystemDrawer } from "../../components/ui/SystemDrawer/SystemDrawer";
import { SystemNotification } from "../../components/ui/SystemNotification/SystemNotification";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher/LanguageSwitcher";

import { HunterProfile } from "../../components/player/HunterProfile/HunterProfile";
import { DailyQuestCard, knownExercises } from "../../components/quest/DailyQuestCard/DailyQuestCard";
import { DailyQuestSettings } from "../../components/quest/DailyQuestSettings/DailyQuestSettings";
import { QuestRewardSummary } from "../../components/quest/QuestRewardTags/QuestRewardSummary";
import { confirmedStatIncreases, usableRewards } from "../../utils/statExperience";

import { localizedResponse } from "./dashboardLocaleState";
import { sameDailyTargets } from "../../utils/dailyLifecycle";
import {
    newProgressRequest,
    readPendingProgress,
    savePendingProgress,
    clearPendingProgress,
    canRetryPending,
} from "../../utils/dailyProgressRequests";
import type { PendingProgressRequest } from "../../utils/dailyProgressRequests";

import { MentorPicker } from "../../components/mentor/MentorPicker";
import { MentorScene } from "../../components/mentor/MentorScene";
import { CapitanoBackground } from "../../components/mentor/CapitanoBackground";
import { TojiBackground } from "../../components/mentor/TojiBackground";
import { isMentorId, readMentorChoice, saveMentorChoice } from "../../utils/mentorPreference";
import type { MentorChoice } from "../../utils/mentorPreference";
import "../../styles/mentorThemes.css";
import "./DashboardPage.css";

export function DashboardPage() {
    const navigate = useNavigate();
    const { language, t } = useI18n();
    const previousLanguage = useRef(language);

    const [player, setPlayer] = useState<Player | null>(null);
    const [dailyQuest, setDailyQuest] = useState<Quest | null>(null);
    const [mentorPreference, setMentorPreference] = useState<{ playerId: number; choice: MentorChoice | null } | null>(null);
    const [mentorPickerOpen, setMentorPickerOpen] = useState(false);
    const mentorChoice = player && mentorPreference?.playerId === player.id ? mentorPreference.choice : null;
    const activeMentor = isMentorId(mentorChoice) ? mentorChoice : null;

    useEffect(() => {
        if (!player?.id) return;
        const choice = readMentorChoice(player.id);
        setMentorPreference({ playerId: player.id, choice });
        setMentorPickerOpen(choice === null);
    }, [player?.id]);

    const [loading, setLoading] = useState(true);
    const [questLoading, setQuestLoading] = useState(false);

    const [error, setError] = useState<TranslationKey | "">("");
    const [questError, setQuestError] = useState<TranslationKey | "">("");

    const [questsOpen, setQuestsOpen] = useState(false);
    const [editingDaily, setEditingDaily] = useState(false);

    const [updatingAction, setUpdatingAction] =
        useState<string | null>(null);

    const [systemMessage, setSystemMessage] =
        useState<{ key?: TranslationKey; server?: string } | null>(null);

    const [grantedRewards, setGrantedRewards] = useState<QuestRewardGrant[] | null>(null);
    const [confirmedStatLevels, setConfirmedStatLevels] = useState<Partial<PlayerStats>>({});
    const [pendingRetry, setPendingRetry] = useState<PendingProgressRequest | null>(null);
    const progressInFlight = useRef(false);

    // Keep an uncertain requestId across restarts in both Web and Tauri.
    // Key by authenticated player ID so another account cannot replay it.
    useEffect(() => {
        if (player?.id) {
            setPendingRetry(readPendingProgress(player.id));
        }
    }, [player?.id]);

    // Only accept localized GET responses for the language that requested them.
    // Successful responses clear errors from earlier attempts.
    useEffect(() => {
        if (previousLanguage.current === language) return;
        previousLanguage.current = language;
        setSystemMessage(null);

        let cancelled = false;
        const requestedLanguage = language;

        void playerApi.getCurrentPlayer()
            .then(value => {
                if (cancelled) return;
                const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
                if (!response) return;
                setPlayer(response.data);
                setError(response.error);
            })
            .catch(() => {
                if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                    setError("dashboard.failedRefreshHunter");
                }
            });

        if (questsOpen) {
            void questApi.getDailyQuest()
                .then(value => {
                    if (cancelled) return;
                    const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
                    if (!response) return;
                    setDailyQuest(response.data);
                    setQuestError(response.error);
                })
                .catch(() => {
                    if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                        setQuestError("dashboard.questConnection");
                    }
                });
        }

        return () => { cancelled = true; };
        // Only react to a language change; the drawer is refreshed on opening.
    }, [language]);

    useEffect(() => {
        let cancelled = false;
        const requestedLanguage = getCurrentLanguage();

        void playerApi.getCurrentPlayer()
            .then(value => {
                if (cancelled) return;
                const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
                if (!response) return;
                setPlayer(response.data);
                setError(response.error);
            })
            .catch(() => {
                if (!cancelled && getCurrentLanguage() === requestedLanguage) {
                    setError("dashboard.failedHunter");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    async function refreshPlayer() {
        const requestedLanguage = getCurrentLanguage();
        try {
            const value = await playerApi.getCurrentPlayer();
            const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
            if (!response) return;
            setPlayer(response.data);
            setError(response.error);
        } catch {
            if (getCurrentLanguage() === requestedLanguage) {
                setError("dashboard.failedRefreshHunter");
            }
        }
    }

    async function refreshDailyQuest(): Promise<boolean> {
        const requestedLanguage = getCurrentLanguage();
        const value = await questApi.getDailyQuest();
        const response = localizedResponse(requestedLanguage, getCurrentLanguage(), value);
        if (!response) return false;
        setDailyQuest(response.data);
        setQuestError(response.error);
        return true;
    }

    async function handleOpenQuests() {
        const requestedLanguage = getCurrentLanguage();
        setQuestsOpen(true);
        setEditingDaily(false);
        setQuestLoading(true);
        setQuestError("");

        try {
            await refreshDailyQuest();
        } catch {
            if (getCurrentLanguage() === requestedLanguage) {
                setQuestError("dashboard.questConnection");
            }
        } finally {
            setQuestLoading(false);
        }
    }

    async function submitProgress(request: PendingProgressRequest) {
        if (progressInFlight.current || editingDaily) return;
        progressInFlight.current = true;
        setUpdatingAction(request.action);
        setQuestError("");

        try {
            // The UUID is immutable. Replays use this exact same payload.
            const result = await questApi.updateDailyProgress({
                action: request.action,
                amount: request.amount,
                requestId: request.requestId,
            });

            // Server confirmed the POST. A later GET failure must never
            // turn this into an uncertain POST or trigger a duplicate write.
            clearPendingProgress(request);
            setPendingRetry(null);

            const actualGrants = usableRewards(result.rewardsGranted);
            if (actualGrants.length > 0) {
                setSystemMessage(null);
                setConfirmedStatLevels({});
                setGrantedRewards(actualGrants);
            }

            // Refresh independently from Backend, not from completion flags.
            // Daily may be incomplete while today's reward is already claimed.
            setQuestLoading(true);
            try {
                const loaded = await refreshDailyQuest();
                if (!loaded && !await refreshDailyQuest()) {
                    throw new Error("Quest language changed during refresh");
                }
            } catch {
                setDailyQuest(null);
                setQuestError("dashboard.questConnection");
            } finally {
                setQuestLoading(false);
            }

            if (actualGrants.length > 0) {
                // Use confirmed player values for stat level-up notifications.
                const beforeStats = player?.stats;
                const refreshLanguage = getCurrentLanguage();
                try {
                    const updatedPlayer = await playerApi.getCurrentPlayer();
                    if (refreshLanguage === getCurrentLanguage()) {
                        setPlayer(updatedPlayer);
                        setError("");
                        if (beforeStats) {
                            setConfirmedStatLevels(
                                confirmedStatIncreases(beforeStats, updatedPlayer.stats)
                            );
                        }
                    }
                } catch {
                    if (refreshLanguage === getCurrentLanguage()) {
                        setError("dashboard.failedRefreshHunter");
                    }
                }
            }
        } catch {
            // No confirmed HTTP response: the action may already have committed.
            // Block new actions and offer *explicit* retry of the SAME UUID.
            setPendingRetry(request);
            setQuestError("dashboard.progressUncertain");
        } finally {
            progressInFlight.current = false;
            setUpdatingAction(null);
        }
    }

    function handleQuestProgress(action: string, amount: number) {
        if (!player || !dailyQuest || editingDaily || progressInFlight.current) return;
        const previous = pendingRetry ?? readPendingProgress(player.id);
        if (previous) {
            setPendingRetry(previous);
            setQuestError("dashboard.progressUncertain");
            return;
        }

        try {
            const request = newProgressRequest(player.id, action, amount);
            savePendingProgress(request);
            setPendingRetry(request);
            void submitProgress(request);
        } catch {
            setQuestError("dashboard.progressIdUnavailable");
        }
    }

    function handleRetryProgress() {
        if (pendingRetry && !progressInFlight.current) {
            if (!canRetryPending(pendingRetry)) {
                setQuestError("dashboard.progressRetryExpired");
                return;
            }
            void submitProgress(pendingRetry);
        }
    }

    function handleDiscardPending() {
        if (!pendingRetry || progressInFlight.current) return;
        // An uncertain POST may already be committed. Never silently
        // discard it or reinterpret another click as its retry.
        if (!window.confirm(t("dashboard.discardPendingWarning"))) return;
        clearPendingProgress(pendingRetry);
        setPendingRetry(null);
        setQuestError("");
        setDailyQuest(null);
        void handleOpenQuests(); // Read authoritative progress before new actions.
    }

    async function handleSaveDailySettings(
        targets: Record<string, number>
    ): Promise<void> {
        if (progressInFlight.current || pendingRetry) {
            throw new Error(t("dashboard.progressUpdating"));
        }

        const unchanged = dailyQuest && sameDailyTargets(dailyQuest.targets, targets);
        setQuestError("");

        // Only targets are sent; successful PUT returns 204 with no body.
        // On PUT failure the editor remains open to show its save error.
        await questApi.updateDailySettings({ targets });

        setEditingDaily(false);
        setQuestLoading(true);
        try {
            const loaded = await refreshDailyQuest();
            if (!loaded && !await refreshDailyQuest()) {
                throw new Error("Quest language changed during refresh");
            }
            setSystemMessage({
                key: unchanged ? "dashboard.settingsUnchanged" : "dashboard.settingsUpdated",
            });
        } catch {
            // PUT already succeeded. Never auto-send it again after GET failure.
            setDailyQuest(null);
            setQuestError("dashboard.settingsRefreshFailed");
        } finally {
            setQuestLoading(false);
        }
    }

    function handleMentorChoice(choice: MentorChoice) {
        if (!player) return;
        const saved = saveMentorChoice(player.id, choice);
        setMentorPreference({ playerId: player.id, choice });
        setMentorPickerOpen(false);
        if (!saved) setSystemMessage({ key: "mentor.storageUnavailable" });
    }

    function handleLogout() {
        localStorage.removeItem("accessToken");
        navigate("/login");
    }

    if (loading) {
        return (
            <main className="dashboard-page">
                <SystemWindow title={t("app.name")}>
                    <p>{t("dashboard.loadingHunter")}</p>
                </SystemWindow>
            </main>
        );
    }

    if (error || !player) {
        return (
            <main className="dashboard-page">
                <SystemWindow
                    title={t("dashboard.systemError")}
                    variant="notification"
                >
                    <div className="dashboard-page__content">
                        <p>
                            {error ? t(error) : t("dashboard.unavailableHunter")}
                        </p>

                        <div className="dashboard-page__actions">
                            <SystemButton onClick={handleLogout}>
                                {t("dashboard.returnLogin")}
                            </SystemButton>
                        </div>
                    </div>
                </SystemWindow>
            </main>
        );
    }

    return (
        <main className="dashboard-page" data-mentor={activeMentor ?? undefined}>
            {activeMentor === "capitano" && <CapitanoBackground />}
            {activeMentor === "toji" && <TojiBackground />}
            <span className="dashboard-page__system-title">
                {t("app.name")}
            </span>

            {!questsOpen && (
                <div className="dashboard-page__quest-button">
                    <LanguageSwitcher />
                    <SystemButton onClick={handleOpenQuests}>
                        {t("dashboard.quests")}
                    </SystemButton>
                </div>
            )}

            <div className="dashboard-page__profile-layout">
                {activeMentor && activeMentor !== "capitano" && activeMentor !== "toji" && <MentorScene key={activeMentor} id={activeMentor} />}
                <SystemWindow title={t("dashboard.hunterStatus")}>
                    <div className="dashboard-page__content">
                        <HunterProfile player={player} onAvatarChanged={refreshPlayer} onAvatarNotice={(key) => setSystemMessage({ key })} />

                        <div className="dashboard-page__actions dashboard-page__actions--profile">
                            <SystemButton onClick={() => setMentorPickerOpen(true)}>
                                {t("mentor.change")}
                            </SystemButton>
                            <SystemButton onClick={handleLogout}>
                                {t("dashboard.logout")}
                            </SystemButton>
                        </div>
                    </div>
                </SystemWindow>
            </div>

            {mentorPickerOpen && mentorPreference?.playerId === player.id && (
                <MentorPicker choice={mentorChoice} onSelect={handleMentorChoice} onCancel={() => setMentorPickerOpen(false)} />
            )}

            <SystemDrawer
                open={questsOpen}
                title={
                    editingDaily
                        ? t("dashboard.questSettings")
                        : t("dashboard.questLog")
                }
                onClose={() => setQuestsOpen(false)}
            >
                <div className="dashboard-page__quest-content">
                    {editingDaily && dailyQuest ? (
                        <DailyQuestSettings
                            targets={dailyQuest.targets}
                            rewardClaimed={dailyQuest.rewardClaimed}
                            onSave={handleSaveDailySettings}
                            onCancel={() =>
                                setEditingDaily(false)
                            }
                        />
                    ) : (
                        <>
                            {questLoading && !dailyQuest && (
                                <div className="dashboard-page__quest-state">
                                    <span>{t("app.system")}</span>
                                    <p>{t("dashboard.loadingQuest")}</p>
                                </div>
                            )}

                            {pendingRetry && !updatingAction && (
                                <div className="dashboard-page__quest-state" role="alert">
                                    <span>{t("dashboard.pendingAction")}</span>
                                    <p>{t("dashboard.pendingActionDetails", {
                                        action: knownExercises[pendingRetry.action]
                                            ? t(knownExercises[pendingRetry.action])
                                            : pendingRetry.action,
                                        amount: pendingRetry.amount,
                                    })}</p>
                                    <div className="dashboard-page__actions">
                                        <SystemButton
                                            disabled={questLoading}
                                            onClick={handleRetryProgress}
                                        >
                                            {t("dashboard.retrySameAction")}
                                        </SystemButton>
                                        <SystemButton
                                            disabled={questLoading}
                                            onClick={handleDiscardPending}
                                        >
                                            {t("dashboard.discardPending")}
                                        </SystemButton>
                                    </div>
                                </div>
                            )}

                            {questError && (
                                <div
                                    className="dashboard-page__quest-state"
                                    role="alert"
                                >
                                    <span>{t("dashboard.systemError")}</span>
                                    <p>{t(questError)}</p>
                                </div>
                            )}

                            {dailyQuest && (
                                <DailyQuestCard
                                    quest={dailyQuest}
                                    updatingAction={updatingAction}
                                    progressBlocked={pendingRetry !== null || updatingAction !== null}
                                    onProgress={handleQuestProgress}
                                    onEdit={() => {
                                        setQuestError("");
                                        setEditingDaily(true);
                                    }}
                                />
                            )}

                            {!questLoading && !dailyQuest && (
                                <SystemButton
                                    onClick={handleOpenQuests}
                                >
                                    {t("dashboard.retry")}
                                </SystemButton>
                            )}
                        </>
                    )}
                </div>
            </SystemDrawer>

            <SystemNotification
                open={systemMessage !== null}
                message={systemMessage?.key ? t(systemMessage.key) : systemMessage?.server ?? ""}
                onClose={() => setSystemMessage(null)}
            />

            <SystemNotification
                open={grantedRewards !== null}
                title={t("reward.granted")}
                message={grantedRewards ? (
                    <QuestRewardSummary grants={grantedRewards} statIncreases={confirmedStatLevels} />
                ) : ""}
                onClose={() => {
                    setGrantedRewards(null);
                    setConfirmedStatLevels({});
                }}
            />

        </main>
    );
}